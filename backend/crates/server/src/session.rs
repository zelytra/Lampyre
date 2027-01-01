//! One session: its players, its game, and who is told about what.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use lampyre_engine::{
    Action, Difficulty, Event, Game, GameView, Role, RuleError, Seat, team_sizes,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::broadcast;

use crate::protocol::{
    ClientMessage, Hold, JoinError, Lobby, Phase, Player, Refusal, RolesEach, ServerMessage, Ticket,
};

const MAX_NAME: usize = 20;
/// Messages a slow connection may lag behind before it is sent a fresh snapshot instead.
const BACKLOG: usize = 64;
/// A session nobody is connected to is kept this long: the time to come back after a cut.
const IDLE_LOBBY: Duration = Duration::from_secs(10 * 60);
const IDLE_GAME: Duration = Duration::from_secs(2 * 60 * 60);

#[derive(Debug, Clone)]
pub enum Signal {
    /// A serialized [`ServerMessage`], the same for the whole session: the game is cooperative
    /// and played in the open.
    Everyone(Arc<str>),
    Removed(u8),
}

#[derive(Serialize, Deserialize)]
struct Member {
    seat: u8,
    name: String,
    roles: Vec<Role>,
    token: String,
    /// More than one when the same player has several tabs open.
    #[serde(skip)]
    connections: usize,
}

/// What outlives a restart, but for the connections and the clock.
#[derive(Serialize, Deserialize)]
struct State {
    members: Vec<Member>,
    host: u8,
    difficulty: Difficulty,
    game: Option<Game>,
    #[serde(skip, default = "Instant::now")]
    touched: Instant,
}

pub struct Session {
    code: String,
    state: Mutex<State>,
    signals: broadcast::Sender<Signal>,
}

/// What a connection starts from.
pub struct Attached {
    pub seat: u8,
    pub welcome: ServerMessage,
    pub signals: broadcast::Receiver<Signal>,
}

impl Session {
    pub fn new(code: String) -> Self {
        let state = State {
            members: Vec::new(),
            host: 0,
            difficulty: Difficulty::default(),
            game: None,
            touched: Instant::now(),
        };
        Self::with(code, state)
    }

    fn with(code: String, state: State) -> Self {
        Self {
            code,
            state: Mutex::new(state),
            signals: broadcast::channel(BACKLOG).0,
        }
    }

    /// Everything [`Session::restore`] needs, seat tokens included.
    pub fn save(&self) -> serde_json::Result<Value> {
        serde_json::to_value(&*self.lock())
    }

    pub fn restore(code: String, saved: Value) -> serde_json::Result<Self> {
        Ok(Self::with(code, serde_json::from_value(saved)?))
    }

    // A panic while the lock is held poisons it. The state is only ever replaced by whole, valid
    // values, so the session is still good for the other players.
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn join(&self, name: &str) -> Result<Ticket, JoinError> {
        let name = clean_name(name)?;
        let mut state = self.lock();
        if state.game.is_some() {
            return Err(JoinError::GameRunning);
        }
        let free_seat = (0..*team_sizes().end() as u8).find(|seat| state.member(*seat).is_none());
        let seat = free_seat.ok_or(JoinError::SessionFull)?;
        let token = new_token();
        if state.members.is_empty() {
            state.host = seat;
        }
        state.members.push(Member {
            seat,
            name,
            roles: Vec::new(),
            token: token.clone(),
            connections: 0,
        });
        state.share_roles();
        state.touched = Instant::now();
        self.publish_lobby(&state);
        Ok(Ticket {
            code: self.code.clone(),
            seat,
            token,
        })
    }

    pub fn lobby(&self) -> Lobby {
        self.describe(&self.lock())
    }

    /// Opens a connection for whoever holds `token`. Subscribing and taking the snapshot happen
    /// under one lock: no update can fall between the two.
    pub fn attach(&self, token: &str) -> Option<Attached> {
        let mut state = self.lock();
        let member = state.members.iter_mut().find(|m| m.token == token)?;
        member.connections += 1;
        let seat = member.seat;
        state.touched = Instant::now();
        self.publish_lobby(&state);
        Some(Attached {
            seat,
            welcome: self.welcome(&state, seat),
            signals: self.signals.subscribe(),
        })
    }

    pub fn detach(&self, seat: u8) {
        let mut state = self.lock();
        if let Some(member) = state.members.iter_mut().find(|m| m.seat == seat) {
            member.connections = member.connections.saturating_sub(1);
        }
        state.touched = Instant::now();
        self.publish_lobby(&state);
    }

    pub fn snapshot(&self, seat: u8) -> ServerMessage {
        self.welcome(&self.lock(), seat)
    }

    pub fn handle(&self, seat: u8, message: ClientMessage) -> Result<(), Refusal> {
        let mut state = self.lock();
        state.touched = Instant::now();
        match message {
            ClientMessage::Hello { .. } => return Err(Refusal::Malformed),
            ClientMessage::PickRole { role } => {
                state.expect_phase(Phase::Gathering)?;
                state.pick(seat, role)?;
            }
            ClientMessage::SetDifficulty { difficulty } => {
                state.expect_host(seat)?;
                state.expect_phase(Phase::Gathering)?;
                state.difficulty = difficulty;
            }
            ClientMessage::Remove { seat: target } => {
                state.expect_host(seat)?;
                state.expect_phase(Phase::Gathering)?;
                if target == seat {
                    return Err(Refusal::Impossible);
                }
                self.remove(&mut state, target);
            }
            ClientMessage::Leave => {
                state.expect_phase(Phase::Gathering)?;
                self.remove(&mut state, seat);
            }
            ClientMessage::Start => {
                state.expect_host(seat)?;
                state.expect_phase(Phase::Gathering)?;
                let game = state.deal().map_err(refuse)?;
                let view = game.view();
                state.game = Some(game);
                self.publish_lobby(&state);
                self.publish_update(Vec::new(), view);
                return Ok(());
            }
            ClientMessage::PlayAgain => {
                state.expect_host(seat)?;
                state.expect_phase(Phase::Finished)?;
                state.game = None;
            }
            ClientMessage::Act { action } => {
                return self.play(&mut state, |game| game.apply(seat, action));
            }
            ClientMessage::Hold { hold } => {
                let Hold {
                    offer,
                    at,
                    rotation,
                } = hold;
                let place = Action::Place {
                    offer,
                    at,
                    rotation,
                };
                let game = state.game.as_ref().ok_or(Refusal::WrongPhase)?;
                game.check(seat, place).map_err(refuse)?;
                self.publish(&ServerMessage::Held { hold });
                return Ok(());
            }
            ClientMessage::SkipAbsent => {
                let active = state
                    .game
                    .as_ref()
                    .map(Game::active_player)
                    .ok_or(Refusal::WrongPhase)?;
                if state.member(active).is_some_and(|m| m.connections > 0) {
                    return Err(Refusal::NotAbsent);
                }
                return self.play(&mut state, skip_turn);
            }
        }
        self.publish_lobby(&state);
        Ok(())
    }

    fn play(
        &self,
        state: &mut State,
        turn: impl FnOnce(&mut Game) -> Result<Vec<Event>, RuleError>,
    ) -> Result<(), Refusal> {
        let game = state.game.as_mut().ok_or(Refusal::WrongPhase)?;
        let events = turn(game).map_err(refuse)?;
        let view = game.view();
        let finished = view.outcome.is_some();
        self.publish_update(events, view);
        if finished {
            self.publish_lobby(state);
        }
        Ok(())
    }

    fn remove(&self, state: &mut State, seat: u8) {
        state.members.retain(|m| m.seat != seat);
        state.share_roles();
        if state.host == seat
            && let Some(next) = state.members.first()
        {
            state.host = next.seat;
        }
        // Nobody listening is not an error: the connection may have closed first.
        let _ = self.signals.send(Signal::Removed(seat));
    }

    pub fn is_stale(&self, now: Instant) -> bool {
        let state = self.lock();
        let limit = if state.game.is_some() {
            IDLE_GAME
        } else {
            IDLE_LOBBY
        };
        state.members.is_empty() && now.duration_since(state.touched) > Duration::from_secs(60)
            || state.members.iter().all(|m| m.connections == 0)
                && now.duration_since(state.touched) > limit
    }

    fn describe(&self, state: &State) -> Lobby {
        Lobby {
            code: self.code.clone(),
            phase: state.phase(),
            difficulty: state.difficulty,
            host: state.host,
            players: state
                .members
                .iter()
                .map(|m| Player {
                    seat: m.seat,
                    name: m.name.clone(),
                    roles: m.roles.clone(),
                    connected: m.connections > 0,
                })
                .collect(),
            roles_each: state.roles_each(),
        }
    }

    fn welcome(&self, state: &State, seat: u8) -> ServerMessage {
        ServerMessage::Welcome {
            seat,
            lobby: self.describe(state),
            game: state.game.as_ref().map(Game::view),
        }
    }

    fn publish_lobby(&self, state: &State) {
        self.publish(&ServerMessage::Lobby {
            lobby: self.describe(state),
        });
    }

    fn publish_update(&self, events: Vec<Event>, view: GameView) {
        self.publish(&ServerMessage::Update { events, view });
    }

    fn publish(&self, message: &ServerMessage) {
        // Nobody listening is not an error: the first player joins before connecting.
        let _ = self.signals.send(Signal::Everyone(encode(message)));
    }
}

impl State {
    fn member(&self, seat: u8) -> Option<&Member> {
        self.members.iter().find(|m| m.seat == seat)
    }

    fn phase(&self) -> Phase {
        match &self.game {
            None => Phase::Gathering,
            Some(game) if game.outcome().is_some() => Phase::Finished,
            Some(_) => Phase::Playing,
        }
    }

    fn expect_phase(&self, phase: Phase) -> Result<(), Refusal> {
        (self.phase() == phase)
            .then_some(())
            .ok_or(Refusal::WrongPhase)
    }

    fn expect_host(&self, seat: u8) -> Result<(), Refusal> {
        (self.host == seat).then_some(()).ok_or(Refusal::NotHost)
    }

    /// A team is four to six explorers, whoever plays them: alone, one chooses how many; two or
    /// three players have two each.
    fn roles_each(&self) -> RolesEach {
        let team = team_sizes();
        let players = self.members.len().max(1);
        let min = team.start().div_ceil(players);
        let max = if players == 1 { *team.end() } else { min };
        RolesEach {
            min: min as u8,
            max: max as u8,
        }
    }

    /// Gives everybody the number of roles the size of the group asks for, keeping their choices.
    fn share_roles(&mut self) {
        let RolesEach { min, max } = self.roles_each();
        for member in &mut self.members {
            member.roles.truncate(usize::from(max));
        }
        for index in 0..self.members.len() {
            while self.members[index].roles.len() < usize::from(min) {
                let free = Role::ALL
                    .into_iter()
                    .find(|&role| self.holder(role).is_none());
                let Some(role) = free else { break };
                self.members[index].roles.push(role);
            }
        }
    }

    fn holder(&self, role: Role) -> Option<u8> {
        let holds = |m: &&Member| m.roles.contains(&role);
        self.members.iter().find(holds).map(|m| m.seat)
    }

    fn pick(&mut self, seat: u8, role: Role) -> Result<(), Refusal> {
        let RolesEach { min, max } = self.roles_each();
        if self.holder(role).is_some_and(|holder| holder != seat) {
            return Err(Refusal::RoleTaken);
        }
        let member = self.members.iter_mut().find(|m| m.seat == seat);
        let roles = &mut member.ok_or(Refusal::Impossible)?.roles;
        if roles.contains(&role) {
            if roles.len() <= usize::from(min) {
                return Err(Refusal::Impossible);
            }
            roles.retain(|mine| *mine != role);
            return Ok(());
        }
        if roles.len() == usize::from(max) {
            roles.remove(0);
        }
        roles.push(role);
        Ok(())
    }

    /// Everybody's first explorer around the table, then everybody's second one.
    fn deal(&self) -> Result<Game, RuleError> {
        let seats: Vec<Seat> = (0..Role::ALL.len())
            .flat_map(|nth| {
                self.members.iter().filter_map(move |member| {
                    Some(Seat {
                        player: member.seat,
                        name: member.name.clone(),
                        role: *member.roles.get(nth)?,
                    })
                })
            })
            .collect();
        Game::new(&seats, self.difficulty, rand::random())
    }
}

/// Hands over for an explorer whose player is not there, after settling what they may have left in
/// the air: a room in hand, a dive, or an order of the leader's, which leaves the leader their turn.
fn skip_turn(game: &mut Game) -> Result<Vec<Event>, RuleError> {
    let acting = |game: &Game| (game.turn().round, game.turn().seat, game.turn().ordered);
    let mut events = Vec::new();
    let absent = acting(game);
    // One step may have ended the turn already, or the game.
    while acting(game) == absent
        && let Some(action) = game.pass()
    {
        events.extend(game.apply(game.active_player(), action)?);
    }
    Ok(events)
}

fn refuse(error: RuleError) -> Refusal {
    match error {
        RuleError::Blocked(block) => Refusal::Rule { block },
        RuleError::Impossible | RuleError::BadSeats => Refusal::Impossible,
    }
}

pub fn encode(message: &ServerMessage) -> Arc<str> {
    serde_json::to_string(message)
        .expect("protocol messages have string keys and finite numbers only")
        .into()
}

fn clean_name(name: &str) -> Result<String, JoinError> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let length = name.chars().count();
    if length == 0 || length > MAX_NAME || name.chars().any(char::is_control) {
        return Err(JoinError::BadName);
    }
    Ok(name)
}

/// 128 bits from the thread's cryptographically secure generator.
fn new_token() -> String {
    format!("{:032x}", rand::random::<u128>())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Settling what is in the air may already end the turn: nobody else's has to go with it.
    #[test]
    fn skipping_ends_one_turn_and_no_more() {
        let [mut rooms, mut dives, mut orders] = [0; 3];
        for seed in 0..40 {
            let team = Role::ALL.into_iter().cycle().skip(seed as usize % 8);
            let seats: Vec<Seat> = (0..6)
                .zip(team)
                .map(|(player, role)| Seat {
                    player,
                    name: String::new(),
                    role,
                })
                .collect();
            let mut game = Game::new(&seats, Difficulty::Steady, seed).unwrap();
            while let Some(advice) = game.advice() {
                let ordered = game.turn().ordered.is_some();
                let dive = matches!(advice.action, Action::Surface { .. });
                if game.awaits_room() || dive || ordered {
                    let mut skipped = game.clone();
                    let events = skip_turn(&mut skipped).unwrap();
                    let over = |event: &&Event| {
                        matches!(event, Event::TurnStarted { .. } | Event::Ended { .. })
                    };
                    let turns = events.iter().filter(over).count();
                    assert_eq!(turns, usize::from(!ordered), "seed {seed}");
                    assert_eq!(skipped.turn().ordered, None);
                    rooms += u32::from(game.awaits_room());
                    dives += u32::from(dive);
                    orders += u32::from(ordered);
                }
                game.apply(game.active_player(), advice.action).unwrap();
            }
        }
        assert!(
            rooms > 0 && dives > 0 && orders > 0,
            "{rooms} {dives} {orders}"
        );
    }
}
