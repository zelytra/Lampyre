//! The state of a game and what each action does to it.

use rand::seq::SliceRandom;
use rand::{RngExt, SeedableRng};
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::grid::{Cell, Dir, opposite};
use crate::options::Block;
use crate::rules::{Level, Rules, rules, team_sizes};
use crate::tile::{Feature, Room, Tile, build_stack};

/// In order of rank: of two explorers as close, a prowler goes for the first one. The aliases read
/// the games saved when there were six classes, with other names.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Role {
    #[serde(alias = "dowser")]
    Diver,
    Scout,
    #[serde(alias = "surveyor")]
    Geologist,
    #[serde(alias = "timberer")]
    Engineer,
    Climber,
    #[serde(alias = "herbalist", alias = "rescuer")]
    Medic,
    #[serde(alias = "whistler", alias = "biologist")]
    Bodyguard,
    #[serde(alias = "lamplighter", alias = "guide")]
    Leader,
}

impl Role {
    pub const ALL: [Role; 8] = [
        Role::Diver,
        Role::Scout,
        Role::Geologist,
        Role::Engineer,
        Role::Climber,
        Role::Medic,
        Role::Bodyguard,
        Role::Leader,
    ];

    /// The breaths they start with, and never go over.
    fn breath(self) -> u8 {
        match self {
            Role::Bodyguard => rules().talents.bodyguard_breath,
            _ => rules().breath,
        }
    }

    /// The breaths `cause` takes from them when nobody shelters them.
    pub(crate) fn toll(self, cause: Cause) -> u8 {
        let damage = &rules().damage;
        match (cause, self) {
            (Cause::Flood, Role::Diver) | (Cause::Prowler, Role::Scout) => 0,
            (Cause::CaveIn, Role::Engineer) => rules().talents.engineer_cave_in,
            (Cause::Tremor, _) => damage.tremor,
            (Cause::Flood, _) => damage.flood,
            (Cause::Spores, _) => damage.spores,
            (Cause::CaveIn, _) => damage.cave_in,
            (Cause::Rough, _) => damage.rough,
            (Cause::Exertion, _) => damage.exertion,
            // All of them.
            (Cause::Prowler, _) => u8::MAX,
        }
    }

    /// The lowest face of the die that passes their checks.
    pub(crate) fn passes_from(self) -> u8 {
        match self {
            Role::Leader => rules().talents.leader_passes,
            _ => rules().check_passes,
        }
    }

    /// What it takes to get into `tile` from next door: the action, its cost, and whether rubble is
    /// in the way.
    pub(crate) fn way_into(self, tile: &Tile) -> (Action, u8, bool) {
        let costs = &rules().costs;
        let to = tile.pos;
        let climber = self == Role::Climber;
        let (action, cost) = if tile.flooded && self != Role::Diver {
            (Action::Swim { to }, costs.swim)
        } else if tile.feature == Feature::Squeeze && !climber {
            (Action::Squeeze { to }, costs.squeeze)
        } else {
            (Action::Move { to }, costs.step)
        };
        (action, cost, tile.rubble && !climber)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Difficulty {
    Calm,
    #[default]
    Steady,
    Ruthless,
}

/// What the pit answers at the end of a round.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Echo {
    Tremor,
    Flood,
    Spores,
    CaveIn,
    Prowl,
    /// The pile is empty: the lamps die, and every round may be the last.
    Dark,
}

impl Echo {
    /// The dangers of the pile. The dark waits under it.
    pub const DRAWN: [Echo; 5] = [
        Echo::Tremor,
        Echo::Flood,
        Echo::Spores,
        Echo::CaveIn,
        Echo::Prowl,
    ];
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Card {
    pub echo: Echo,
    /// The danger strikes two times in a row.
    pub twice: bool,
}

/// What took an explorer's breath away.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Cause {
    Tremor,
    Flood,
    Spores,
    CaveIn,
    Prowler,
    Rough,
    Exertion,
}

/// Why a die is rolled for an explorer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Test {
    Exertion,
    Rope,
    Hide,
    Rough,
    Tremor,
    Dark,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Status {
    Standing,
    /// Under water, off the board until their next turn.
    Diving,
    Down,
    /// Lost in the dark for good.
    Taken,
}

/// An explorer and the player they answer to. A player of a small team has several.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Seat {
    pub player: u8,
    pub name: String,
    pub role: Role,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Explorer {
    /// Their place around the table.
    pub seat: u8,
    /// Who plays them.
    pub player: u8,
    pub name: String,
    pub role: Role,
    pub pos: Cell,
    /// The side of the room they came in by.
    pub side: Option<Dir>,
    pub breath: u8,
    pub max_breath: u8,
    pub status: Status,
    /// Out of the prowlers' sight until the end of the round.
    pub hidden: bool,
    /// Rounds in a row they have tried to hide.
    pub hiding: u8,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Prowler {
    pub id: u8,
    pub pos: Cell,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Turn {
    pub round: u8,
    /// Who opens the round: the marker goes around the table.
    pub first: u8,
    pub seat: u8,
    pub actions: u8,
    /// Whether the explorer has pushed themselves for a third action.
    pub exerted: bool,
    /// Whether they have tried to hide.
    pub hid: bool,
    /// Who plays one action for the leader, in the middle of the leader's turn.
    #[serde(default)]
    pub ordered: Option<u8>,
    /// Whether the leader has given their order of the turn.
    #[serde(default)]
    pub led: bool,
}

/// A free exit, and the orientations that connect a drawn room to it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Spot {
    pub at: Cell,
    pub rotations: Vec<u8>,
}

/// A drawn room and the places it can go to.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct TileOffer {
    pub room: Room,
    pub spots: Vec<Spot>,
}

/// A draw waiting for the player to choose a room, where it goes and its orientation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Pending {
    /// Whether the explorer steps in as soon as the room is placed.
    pub enter: bool,
    pub offers: Vec<TileOffer>,
    /// Whether the scout has thrown another one back: this one has to do.
    #[serde(default)]
    pub redrawn: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum Action {
    /// Draws a room, then places it at a free exit.
    Reveal,
    Move {
        to: Cell,
    },
    /// Draws a room, places it, and steps in at once.
    Explore,
    Run {
        to: Cell,
    },
    Heal {
        seat: u8,
    },
    Swim {
        to: Cell,
    },
    Squeeze {
        to: Cell,
    },
    Clear {
        at: Cell,
    },
    Rope,
    Hide,
    /// One more action, paid for with a check at the end of the turn.
    Exert,
    Place {
        offer: u8,
        at: Cell,
        rotation: u8,
    },
    /// The scout throws the room in hand back and takes the next one.
    Redraw,
    /// The engineer opens a wall with a charge, which brings faults down.
    Blast {
        side: Dir,
    },
    /// The diver goes under, off the board until their next turn.
    Dive,
    /// The diver comes back up, which is all they do that turn.
    Surface {
        at: Cell,
    },
    /// The medic crosses two rooms.
    Sprint {
        to: Cell,
    },
    /// The bodyguard drives a prowler next door out of the pit.
    Repel {
        prowler: u8,
    },
    /// The leader lets somebody else play one action.
    Order {
        seat: u8,
    },
    /// Whoever the leader has called leaves it at that.
    Decline,
    EndTurn,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Medal {
    Gold,
    Silver,
    Bronze,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum Outcome {
    Victory {
        medal: Medal,
        out: Vec<u8>,
        lost: Vec<u8>,
    },
    Defeat {
        out: Vec<u8>,
        lost: Vec<u8>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum Event {
    RoundStarted {
        round: u8,
        first: u8,
    },
    TurnStarted {
        seat: u8,
    },
    Moved {
        seat: u8,
        to: Cell,
    },
    Rolled {
        seat: u8,
        test: Test,
        die: u8,
        passed: bool,
    },
    BreathLost {
        seat: u8,
        breath: u8,
        cause: Cause,
    },
    BreathGained {
        seat: u8,
        breath: u8,
    },
    Downed {
        seat: u8,
    },
    Taken {
        seat: u8,
    },
    Exerted {
        seat: u8,
    },
    Ordered {
        seat: u8,
    },
    /// The turn goes back to the leader.
    OrderOver {
        seat: u8,
    },
    Dived {
        seat: u8,
    },
    Surfaced {
        seat: u8,
        at: Cell,
    },
    Hidden {
        seat: u8,
    },
    TileDrawn,
    /// It would have closed the pit for good.
    TileDiscarded {
        room: Room,
    },
    /// The scout would rather have another one.
    TileRefused {
        room: Room,
    },
    TilePlaced {
        tile: Tile,
    },
    /// The geologist keeps it for later, face up.
    TileKept {
        room: Room,
    },
    Cleared {
        at: Cell,
    },
    Roped {
        at: Cell,
    },
    Blasted {
        at: Cell,
        side: Dir,
    },
    EchoDrawn {
        card: Card,
    },
    Flooded {
        at: Cell,
    },
    /// The die that says which faults come down.
    Rumbled {
        die: u8,
    },
    Collapsed {
        at: Cell,
    },
    SporesReleased,
    SporesSettled,
    ProwlerSpawned {
        prowler: Prowler,
    },
    ProwlerMoved {
        id: u8,
        to: Cell,
    },
    ProwlerLeft {
        id: u8,
    },
    ProwlerRepelled {
        id: u8,
        at: Cell,
    },
    Ended {
        outcome: Outcome,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum RuleError {
    #[error("the action is blocked: {0:?}")]
    Blocked(Block),
    #[error("the action does not exist in this position")]
    Impossible,
    #[error("a team is four to six explorers with distinct roles")]
    BadSeats,
}

/// Serialized whole, secrets included: for keeping a game, never for showing it. Players are sent
/// the [view](Game::view).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub(crate) rng: ChaCha8Rng,
    pub(crate) tiles: Vec<Tile>,
    pub(crate) stack: Vec<Room>,
    /// The room the geologist keeps face up, to choose between two at each draw.
    pub(crate) kept: Option<Room>,
    pub(crate) explorers: Vec<Explorer>,
    pub(crate) prowlers: Vec<Prowler>,
    pub(crate) next_prowler: u8,
    pub(crate) turn: Turn,
    pub(crate) pending: Option<Pending>,
    pub(crate) pile: Vec<Card>,
    /// The last card drawn: it stays in view for the whole round.
    pub(crate) card: Option<Card>,
    /// Spores hang in the air until the next card.
    pub(crate) spores: bool,
    pub(crate) charges: u8,
    /// The rooms the scout may still throw back.
    #[serde(default)]
    pub(crate) redraws: u8,
    pub(crate) outcome: Option<Outcome>,
}

impl Game {
    pub fn new(seats: &[Seat], difficulty: Difficulty, seed: u64) -> Result<Self, RuleError> {
        let distinct = |i: usize| seats[..i].iter().all(|s| s.role != seats[i].role);
        if !team_sizes().contains(&seats.len()) || !(0..seats.len()).all(distinct) {
            return Err(RuleError::BadSeats);
        }
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let mut stack = build_stack(&rules().rooms, &mut rng);
        let pile = build_pile(rules().level(difficulty), seats.len(), &mut rng);
        let explorers: Vec<Explorer> = seats
            .iter()
            .zip(0..)
            .map(|(seat, index)| Explorer {
                seat: index,
                player: seat.player,
                name: seat.name.clone(),
                role: seat.role,
                pos: Cell::ORIGIN,
                side: None,
                breath: seat.role.breath(),
                max_breath: seat.role.breath(),
                status: Status::Standing,
                hidden: false,
                hiding: 0,
            })
            .collect();
        let has = |role| explorers.iter().any(|explorer| explorer.role == role);
        let kept = has(Role::Geologist).then(|| stack.remove(0));
        let talents = &rules().talents;
        let uses = |role, times| if has(role) { times } else { 0 };
        let charges = uses(Role::Engineer, talents.engineer_charges);
        let redraws = uses(Role::Scout, talents.scout_redraws);
        Ok(Self {
            rng,
            tiles: vec![Tile::lift()],
            stack,
            kept,
            explorers,
            prowlers: Vec::new(),
            next_prowler: 0,
            turn: Turn::of(1, 0, 0),
            pending: None,
            pile,
            card: None,
            spores: false,
            charges,
            redraws,
            outcome: None,
        })
    }

    /// Whether `player` may play `action` now, and what it costs.
    ///
    /// The list of options is the only authority on what is allowed: what the interface offers
    /// and what the rules accept cannot drift apart.
    pub fn check(&self, player: u8, action: Action) -> Result<u8, RuleError> {
        if self.outcome.is_some() {
            return Err(RuleError::Blocked(Block::GameOver));
        }
        if player != self.active_player() {
            return Err(RuleError::Blocked(Block::NotYourTurn));
        }
        let option = self
            .options()
            .into_iter()
            .find(|option| option.action == action)
            .ok_or(RuleError::Impossible)?;
        match option.blocked {
            Some(block) => Err(RuleError::Blocked(block)),
            None => Ok(option.cost),
        }
    }

    /// Plays `action` for the explorer whose turn it is.
    pub fn apply(&mut self, player: u8, action: Action) -> Result<Vec<Event>, RuleError> {
        let cost = self.check(player, action)?;
        // The leader has paid for the action they ask of somebody else.
        let ordered = self.turn.ordered;
        if ordered.is_none() {
            self.turn.actions -= cost;
        }
        let mut events = Vec::new();
        self.perform(action, &mut events);
        if let Some(seat) = ordered
            && self.pending.is_none()
        {
            self.turn.ordered = None;
            events.push(Event::OrderOver { seat });
        }
        self.settle(&mut events);
        // Whoever falls in the middle of their turn loses the rest of it.
        if self.outcome.is_none() && !self.current().is_awake() {
            self.finish_turn(&mut events);
        }
        Ok(events)
    }

    fn perform(&mut self, action: Action, events: &mut Vec<Event>) {
        let Explorer {
            seat,
            role,
            pos: here,
            ..
        } = *self.current();
        match action {
            Action::Move { to } | Action::Swim { to } | Action::Squeeze { to } => {
                self.enter(seat, to, events);
            }
            Action::Run { .. } | Action::Sprint { .. } => {
                let run = self.runs().into_iter().find(|run| run.action == action);
                for to in run.map(|run| run.path).unwrap_or_default() {
                    if self.current().is_standing() {
                        self.enter(seat, to, events);
                    }
                }
            }
            Action::Reveal => self.draw_rooms(false, events),
            Action::Explore => self.draw_rooms(true, events),
            Action::Place {
                offer,
                at,
                rotation,
            } => self.place_room(offer, at, rotation, events),
            Action::Heal { seat } => {
                let explorer = self.explorer_mut(seat);
                explorer.breath = (explorer.breath + rules().heal).min(explorer.max_breath);
                explorer.status = Status::Standing;
                let breath = explorer.breath;
                events.push(Event::BreathGained { seat, breath });
            }
            Action::Clear { at } => {
                self.tile_mut(at).rubble = false;
                events.push(Event::Cleared { at });
            }
            Action::Rope => {
                if role == Role::Climber || self.roll(seat, Test::Rope, events) {
                    self.tile_mut(here).roped = true;
                    events.push(Event::Roped { at: here });
                }
            }
            Action::Hide => {
                self.turn.hid = true;
                let explorer = self.explorer_mut(seat);
                explorer.hiding += 1;
                let surely = explorer.hiding >= rules().surely_hidden_after;
                if surely || self.roll(seat, Test::Hide, events) {
                    self.explorer_mut(seat).hidden = true;
                    events.push(Event::Hidden { seat });
                }
            }
            Action::Exert => {
                self.turn.exerted = true;
                self.turn.actions += 1;
                events.push(Event::Exerted { seat });
            }
            Action::Blast { side } => {
                self.charges -= 1;
                self.tile_mut(here).blast(side);
                let beyond = here.neighbour(side);
                if let Some(tile) = self.tiles.iter_mut().find(|tile| tile.pos == beyond) {
                    tile.blast(opposite(side));
                }
                events.push(Event::Blasted { at: here, side });
                self.cave_in(events);
            }
            Action::Redraw => {
                let Some(Pending { enter, offers, .. }) = self.pending.take() else {
                    return;
                };
                self.redraws -= 1;
                let refused = offers.into_iter().map(|TileOffer { room, .. }| room);
                events.extend(refused.map(|room| Event::TileRefused { room }));
                self.draw_rooms(enter, events);
                if let Some(pending) = &mut self.pending {
                    pending.redrawn = true;
                }
            }
            Action::Dive => {
                self.explorer_mut(seat).status = Status::Diving;
                events.push(Event::Dived { seat });
                self.finish_turn(events);
            }
            Action::Surface { at } => {
                let diver = self.explorer_mut(seat);
                (diver.pos, diver.side, diver.status) = (at, None, Status::Standing);
                events.push(Event::Surfaced { seat, at });
                self.maul(at, events);
                self.finish_turn(events);
            }
            Action::Repel { prowler } => {
                if let Some(index) = self.prowlers.iter().position(|p| p.id == prowler) {
                    let Prowler { id, pos } = self.prowlers.remove(index);
                    events.push(Event::ProwlerRepelled { id, at: pos });
                }
            }
            Action::Order { seat } => {
                self.turn.led = true;
                self.turn.ordered = Some(seat);
                events.push(Event::Ordered { seat });
            }
            // `apply` gives the turn back to the leader.
            Action::Decline => {}
            Action::EndTurn => self.finish_turn(events),
        }
    }

    /// Brings `seat` into the room at `to`, with what waits for them there.
    fn enter(&mut self, seat: u8, to: Cell, events: &mut Vec<Event>) {
        let explorer = self.explorer_mut(seat);
        explorer.side = to.side_towards(explorer.pos);
        explorer.pos = to;
        events.push(Event::Moved { seat, to });
        self.maul(to, events);
        match self.tile(to).map(|tile| tile.feature) {
            Some(Feature::Rough)
                if self.explorer(seat).is_standing() && !self.roll(seat, Test::Rough, events) =>
            {
                self.strike(seat, Cause::Rough, events);
            }
            Some(Feature::Spores) if self.spores => self.strike(seat, Cause::Spores, events),
            _ => {}
        }
    }

    /// Rolls the die for `seat`.
    pub(crate) fn roll(&mut self, seat: u8, test: Test, events: &mut Vec<Event>) -> bool {
        let die = self.rng.random_range(1..=6);
        let passed = die >= self.explorer(seat).role.passes_from();
        events.push(Event::Rolled {
            seat,
            test,
            die,
            passed,
        });
        passed
    }

    /// Hands over to the next explorer of the round, or lets the pit answer.
    pub(crate) fn finish_turn(&mut self, events: &mut Vec<Event>) {
        let seat = self.turn.seat;
        if self.turn.exerted
            && self.current().is_awake()
            && !self.is_out(seat)
            && !self.roll(seat, Test::Exertion, events)
        {
            self.strike(seat, Cause::Exertion, events);
        }
        if !self.turn.hid {
            self.explorer_mut(seat).hiding = 0;
        }
        self.settle(events);
        if self.outcome.is_some() {
            return;
        }
        let Turn { round, first, .. } = self.turn;
        let count = self.explorers.len() as u8;
        let played = (seat + count - first) % count + 1;
        match self.next_awake(first, played) {
            Some(seat) => self.start_turn(Turn::of(round, first, seat), events),
            None => self.finish_round(events),
        }
    }

    /// The first explorer who can play, going around the table from `first` after `played` seats.
    pub(crate) fn next_awake(&self, first: u8, played: u8) -> Option<u8> {
        let count = self.explorers.len() as u8;
        (played..count)
            .map(|step| (first + step) % count)
            .find(|&seat| self.explorer(seat).is_awake())
    }

    pub(crate) fn start_turn(&mut self, turn: Turn, events: &mut Vec<Event>) {
        events.push(Event::TurnStarted { seat: turn.seat });
        self.turn = turn;
    }

    /// Ends the game once nobody can play in the pit: the others are out, or lost.
    pub(crate) fn settle(&mut self, events: &mut Vec<Event>) {
        let playing = |e: &Explorer| e.is_awake() && !self.is_out(e.seat);
        if self.outcome.is_some() || self.pending.is_some() || self.explorers.iter().any(playing) {
            return;
        }
        let (out, lost): (Vec<u8>, Vec<u8>) = self
            .explorers
            .iter()
            .map(|explorer| explorer.seat)
            .partition(|&seat| self.is_out(seat));
        let outcome = match lost.len() {
            left if left >= rules().lost_for_defeat => Outcome::Defeat { out, lost },
            left => Outcome::Victory {
                medal: [Medal::Gold, Medal::Silver, Medal::Bronze][left.min(2)],
                out,
                lost,
            },
        };
        self.outcome = Some(outcome.clone());
        events.push(Event::Ended { outcome });
    }

    /// Whether `seat` is on the way out, where nothing can happen to them any more.
    pub(crate) fn is_out(&self, seat: u8) -> bool {
        let explorer = self.explorer(seat);
        explorer.status != Status::Taken
            && self
                .tile(explorer.pos)
                .is_some_and(|tile| tile.feature == Feature::Skylight)
    }

    /// The sides of the room at `from` that open on the unknown, rope or no rope.
    pub(crate) fn exits(&self, from: Cell) -> Vec<Dir> {
        let open = |dir: &Dir| self.tile(from.neighbour(*dir)).is_none();
        self.tile(from)
            .map(|tile| tile.openings.iter().filter(open).collect())
            .unwrap_or_default()
    }

    /// Those the explorer whose turn it is can get to.
    pub(crate) fn free_exits(&self) -> Vec<Dir> {
        let Explorer { pos, side, .. } = *self.current();
        let Some(here) = self.tile(pos) else {
            return Vec::new();
        };
        let mut exits = self.exits(pos);
        exits.retain(|&dir| here.lets_through(side, dir));
        exits
    }

    /// The choice to step in is made before the draw, where the room goes after it.
    fn draw_rooms(&mut self, enter: bool, events: &mut Vec<Event>) {
        events.push(Event::TileDrawn);
        let geologist = self.current().role == Role::Geologist;
        let exits = self.free_exits();
        loop {
            let drawn = (!self.stack.is_empty()).then(|| self.stack.remove(0));
            let kept = if geologist { self.kept.take() } else { None };
            let (offers, left): (Vec<_>, Vec<_>) = drawn
                .into_iter()
                .chain(kept)
                .map(|room| {
                    let spots = self.spots_for(room, &exits);
                    TileOffer { room, spots }
                })
                .partition(|offer| !offer.spots.is_empty());
            if !offers.is_empty() {
                if let Some(offer) = left.first() {
                    self.keep(offer.room, events);
                }
                self.pending = Some(Pending {
                    enter,
                    offers,
                    redrawn: false,
                });
                return;
            }
            self.kept = kept.or(self.kept);
            // A room that would close the pit for good is thrown away, and the next one drawn.
            match drawn {
                Some(room) => events.push(Event::TileDiscarded { room }),
                None => return,
            }
        }
    }

    fn keep(&mut self, room: Room, events: &mut Vec<Event>) {
        self.kept = Some(room);
        events.push(Event::TileKept { room });
    }

    /// Where `room` can go among `exits` of the current room, and how. It always leaves the pit an
    /// unexplored exit, unless it is the way out or the way out is found.
    fn spots_for(&self, room: Room, exits: &[Dir]) -> Vec<Spot> {
        let found = |tile: &Tile| tile.feature == Feature::Skylight;
        let may_close = room.feature == Feature::Skylight || self.tiles.iter().any(found);
        let from = self.current().pos;
        exits
            .iter()
            .map(|&dir| {
                let at = from.neighbour(dir);
                let mut rotations = room.turns_towards(opposite(dir));
                rotations.retain(|&turns| {
                    let placed = Tile::new(at, room, turns);
                    may_close
                        || self.leads_on(&placed, at)
                        || self.tiles.iter().any(|tile| self.leads_on(tile, at))
                });
                Spot { at, rotations }
            })
            .filter(|spot| !spot.rotations.is_empty())
            .collect()
    }

    /// Whether `tile` opens on a place that is neither explored nor `filled`.
    fn leads_on(&self, tile: &Tile, filled: Cell) -> bool {
        tile.openings.iter().any(|dir| {
            let beyond = tile.pos.neighbour(dir);
            beyond != filled && self.tile(beyond).is_none()
        })
    }

    fn place_room(&mut self, chosen: u8, at: Cell, rotation: u8, events: &mut Vec<Event>) {
        let Some(pending) = self.pending.take() else {
            return;
        };
        for (offer, index) in pending.offers.into_iter().zip(0..) {
            if index == chosen {
                let tile = Tile::new(at, offer.room, rotation);
                self.tiles.push(tile.clone());
                events.push(Event::TilePlaced { tile });
            } else {
                self.keep(offer.room, events);
            }
        }
        if pending.enter {
            self.enter(self.current().seat, at, events);
        }
    }

    /// The runs worth their cost, the medic's sprint included: the steps to each room further than
    /// walking would take the explorer. They keep away from what hurts when there is another way,
    /// and from prowlers whatever happens.
    pub(crate) fn runs(&self) -> Vec<Run> {
        let me = self.current();
        let Rules { costs, talents, .. } = rules();
        let sprints = me.role == Role::Medic;
        let run: Pace = (rules().run_steps, costs.run, |to| Action::Run { to });
        let sprint: Pace = (talents.medic_sprint_steps, costs.sprint, |to| {
            Action::Sprint { to }
        });
        let hurts = |tile: &Tile| match tile.feature {
            Feature::Rough => true,
            Feature::Spores => self.spores && self.toll(me, tile.pos, Cause::Spores) > 0,
            _ => false,
        };
        let mut runs: Vec<Run> = Vec::new();
        for pace in [Some(run), sprints.then_some(sprint)].into_iter().flatten() {
            let safe = self.runs_through(pace, &|tile| !hurts(tile));
            for run in safe.into_iter().chain(self.runs_through(pace, &|_| true)) {
                if runs.iter().all(|known| known.action != run.action) {
                    runs.push(run);
                }
            }
        }
        runs
    }

    fn runs_through(&self, pace: Pace, accepts: &dyn Fn(&Tile) -> bool) -> Vec<Run> {
        let (steps, cost, towards) = pace;
        let Explorer {
            pos, side, role, ..
        } = *self.current();
        let mut seen = vec![pos];
        let mut paths: Vec<(Vec<Cell>, Option<Dir>)> = vec![(Vec::new(), side)];
        let mut runs = Vec::new();
        for step in 1..=steps {
            let mut longer = Vec::new();
            for (path, side) in &paths {
                let from = *path.last().unwrap_or(&pos);
                for tile in self.ways_from(from, *side) {
                    let walkable = matches!(role.way_into(tile), (Action::Move { .. }, _, false))
                        && self.prowlers.iter().all(|prowler| prowler.pos != tile.pos);
                    if walkable && accepts(tile) && !seen.contains(&tile.pos) {
                        seen.push(tile.pos);
                        let path = [path.as_slice(), &[tile.pos]].concat();
                        longer.push((path, tile.pos.side_towards(from)));
                    }
                }
            }
            if step * rules().costs.step > cost {
                let worth_it = longer.iter().filter_map(|(path, _)| {
                    let action = towards(*path.last()?);
                    let path = path.clone();
                    Some(Run { action, cost, path })
                });
                runs.extend(worth_it);
            }
            paths = longer;
        }
        runs
    }

    /// The rooms an explorer who came into `from` by `side` can leave for, whatever is in there.
    pub(crate) fn ways_from(&self, from: Cell, side: Option<Dir>) -> Vec<&Tile> {
        let Some(here) = self.tile(from) else {
            return Vec::new();
        };
        let mut ways = self.connected(from);
        ways.retain(|tile| {
            from.side_towards(tile.pos)
                .is_some_and(|dir| here.lets_through(side, dir))
        });
        ways
    }

    /// The breaths `cause` would take from `explorer` in the room at `at`. The bodyguard shelters
    /// the others from all the pit does, prowlers aside.
    pub(crate) fn toll(&self, explorer: &Explorer, at: Cell, cause: Cause) -> u8 {
        let sheltered = matches!(
            cause,
            Cause::Tremor | Cause::Flood | Cause::Spores | Cause::CaveIn
        ) && self.explorers.iter().any(|other| {
            other.role == Role::Bodyguard
                && other.seat != explorer.seat
                && other.is_standing()
                && other.pos == at
        });
        if sheltered {
            0
        } else {
            explorer.role.toll(cause)
        }
    }

    /// Takes from `seat` what `cause` costs them where they are.
    pub(crate) fn strike(&mut self, seat: u8, cause: Cause, events: &mut Vec<Event>) {
        let explorer = self.explorer(seat);
        let toll = self.toll(explorer, explorer.pos, cause);
        self.hurt(seat, toll, cause, events);
    }

    pub(crate) fn hurt(&mut self, seat: u8, amount: u8, cause: Cause, events: &mut Vec<Event>) {
        if amount == 0 || self.is_out(seat) || !self.explorer(seat).is_awake() {
            return;
        }
        let explorer = self.explorer_mut(seat);
        explorer.breath = explorer.breath.saturating_sub(amount);
        let breath = explorer.breath;
        events.push(Event::BreathLost {
            seat,
            breath,
            cause,
        });
        if breath == 0 {
            explorer.status = Status::Down;
            explorer.hidden = false;
            explorer.hiding = 0;
            events.push(Event::Downed { seat });
        }
    }

    pub fn outcome(&self) -> Option<&Outcome> {
        self.outcome.as_ref()
    }

    /// The player whose explorer acts.
    pub fn active_player(&self) -> u8 {
        self.current().player
    }

    pub fn turn(&self) -> &Turn {
        &self.turn
    }

    /// Whether a drawn room is waiting to be placed before anything else.
    pub fn awaits_room(&self) -> bool {
        self.pending.is_some()
    }

    /// Whose turn it is, or whoever the leader has called in the middle of theirs.
    pub(crate) fn current(&self) -> &Explorer {
        self.explorer(self.turn.ordered.unwrap_or(self.turn.seat))
    }

    /// The actions [`current`](Self::current) has left: an order is worth one.
    pub(crate) fn actions_left(&self) -> u8 {
        self.turn.ordered.map_or(self.turn.actions, |_| 1)
    }

    /// What ends the part of [`current`](Self::current), without playing anything.
    pub(crate) fn rest(&self) -> Action {
        self.turn
            .ordered
            .map_or(Action::EndTurn, |_| Action::Decline)
    }

    /// The next step towards handing over, for somebody who is not there to play: what has to be
    /// done first when something has.
    pub fn pass(&self) -> Option<Action> {
        let busy = self.awaits_room() || self.current().status == Status::Diving;
        if busy || self.outcome.is_some() {
            return self.advice().map(|advice| advice.action);
        }
        Some(self.rest())
    }

    pub(crate) fn explorer(&self, seat: u8) -> &Explorer {
        &self.explorers[usize::from(seat)]
    }

    pub(crate) fn explorer_mut(&mut self, seat: u8) -> &mut Explorer {
        &mut self.explorers[usize::from(seat)]
    }

    pub(crate) fn tile(&self, pos: Cell) -> Option<&Tile> {
        self.tiles.iter().find(|tile| tile.pos == pos)
    }

    pub(crate) fn tile_mut(&mut self, pos: Cell) -> &mut Tile {
        self.tiles
            .iter_mut()
            .find(|tile| tile.pos == pos)
            .expect("callers only name tiles of the board")
    }

    /// Rooms that share an open side with the one at `pos`, whatever is in the way.
    pub(crate) fn connected(&self, pos: Cell) -> Vec<&Tile> {
        let Some(from) = self.tile(pos) else {
            return Vec::new();
        };
        from.openings
            .iter()
            .filter_map(|dir| {
                self.tile(pos.neighbour(dir))
                    .filter(|tile| tile.openings.has(opposite(dir)))
            })
            .collect()
    }
}

/// A way to cross several rooms in one go.
pub(crate) struct Run {
    pub action: Action,
    pub cost: u8,
    pub path: Vec<Cell>,
}

/// How many rooms at most, for how many actions, and the action it makes.
type Pace = (u8, u8, fn(Cell) -> Action);

impl Explorer {
    /// On their feet, and on the board: where things can happen to them.
    pub(crate) fn is_standing(&self) -> bool {
        self.status == Status::Standing
    }

    /// Able to play, under water or not.
    pub(crate) fn is_awake(&self) -> bool {
        matches!(self.status, Status::Standing | Status::Diving)
    }
}

impl Turn {
    pub(crate) fn of(round: u8, first: u8, seat: u8) -> Self {
        Self {
            round,
            first,
            seat,
            actions: rules().actions_per_turn,
            exerted: false,
            hid: false,
            ordered: None,
            led: false,
        }
    }
}

/// Shuffles the dangers of the difficulty and keeps as many as the size of the team allows time.
fn build_pile(level: &Level, team: usize, rng: &mut impl RngExt) -> Vec<Card> {
    let mut pile: Vec<Card> = Echo::DRAWN
        .into_iter()
        .flat_map(|echo| {
            let copies = move |count, twice| std::iter::repeat_n(Card { echo, twice }, count);
            let once = level.each.get(&echo).copied().unwrap_or(0);
            copies(once, false).chain(copies(level.twice, true))
        })
        .collect();
    pile.shuffle(rng);
    pile.truncate(level.cards[team - rules().explorers.min]);
    pile
}
