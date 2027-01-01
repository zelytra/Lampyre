//! The state of a game and what each action does to it.

use rand::seq::SliceRandom;
use rand::{RngExt, SeedableRng};
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::grid::{Cell, Dir, opposite};
use crate::options::Block;
use crate::rules::{Level, rules, team_sizes};
use crate::tile::{Feature, Room, Tile, build_stack};

/// In order of rank: of two explorers as close, a prowler goes for the first one. The aliases read
/// the games saved before the classes took the names of modern trades.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Role {
    #[serde(alias = "lamplighter")]
    Guide,
    #[serde(alias = "surveyor")]
    Geologist,
    #[serde(alias = "dowser")]
    Diver,
    #[serde(alias = "timberer")]
    Engineer,
    #[serde(alias = "herbalist")]
    Rescuer,
    #[serde(alias = "whistler")]
    Biologist,
}

impl Role {
    pub const ALL: [Role; 6] = [
        Role::Guide,
        Role::Geologist,
        Role::Diver,
        Role::Engineer,
        Role::Rescuer,
        Role::Biologist,
    ];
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
    /// Stunned by the biologist: it does not move again this round.
    pub dazed: bool,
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
    /// The engineer opens a wall with a charge.
    Blast {
        side: Dir,
    },
    /// The biologist stuns a prowler until the end of the round.
    Stun {
        prowler: u8,
    },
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
    Hidden {
        seat: u8,
    },
    TileDrawn,
    /// It would have closed the pit for good.
    TileDiscarded {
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
    ProwlerDazed {
        id: u8,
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
        let breath = rules().breath;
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
                breath,
                max_breath: breath,
                status: Status::Standing,
                hidden: false,
                hiding: 0,
            })
            .collect();
        let has = |role| explorers.iter().any(|explorer| explorer.role == role);
        let kept = has(Role::Geologist).then(|| stack.remove(0));
        let charges = if has(Role::Engineer) {
            rules().talents.engineer_charges
        } else {
            0
        };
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
        self.turn.actions -= self.check(player, action)?;
        let mut events = Vec::new();
        self.perform(action, &mut events);
        self.settle(&mut events);
        // Whoever falls in the middle of their turn loses the rest of it.
        if self.outcome.is_none() && !self.current().is_standing() {
            self.finish_turn(&mut events);
        }
        Ok(events)
    }

    fn perform(&mut self, action: Action, events: &mut Vec<Event>) {
        let seat = self.turn.seat;
        let here = self.current().pos;
        match action {
            Action::Move { to } | Action::Swim { to } | Action::Squeeze { to } => {
                self.enter(seat, to, events);
            }
            Action::Run { to } => {
                let path = self
                    .runs()
                    .into_iter()
                    .find(|path| path.last() == Some(&to));
                for to in path.unwrap_or_default() {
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
                let gain = if self.current().role == Role::Rescuer {
                    rules().talents.rescuer_heal
                } else {
                    rules().heal
                };
                let explorer = self.explorer_mut(seat);
                explorer.breath = (explorer.breath + gain).min(explorer.max_breath);
                explorer.status = Status::Standing;
                let breath = explorer.breath;
                events.push(Event::BreathGained { seat, breath });
            }
            Action::Clear { at } => {
                self.tile_mut(at).rubble = false;
                events.push(Event::Cleared { at });
            }
            Action::Rope => {
                if self.roll(seat, Test::Rope, events) {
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
            }
            Action::Stun { prowler } => {
                if let Some(target) = self.prowlers.iter_mut().find(|p| p.id == prowler) {
                    target.dazed = true;
                    events.push(Event::ProwlerDazed { id: prowler });
                }
            }
            Action::EndTurn => self.finish_turn(events),
        }
    }

    /// Brings `seat` into the room at `to`, with what waits for them there.
    fn enter(&mut self, seat: u8, to: Cell, events: &mut Vec<Event>) {
        let explorer = self.explorer_mut(seat);
        explorer.side = to.side_towards(explorer.pos);
        explorer.pos = to;
        events.push(Event::Moved { seat, to });
        if self.prowlers.iter().any(|prowler| prowler.pos == to) {
            self.maul(to, events);
        }
        match self.tile(to).map(|tile| tile.feature) {
            Some(Feature::Rough)
                if self.explorer(seat).is_standing() && !self.roll(seat, Test::Rough, events) =>
            {
                self.hurt(seat, rules().damage.rough, Cause::Rough, events);
            }
            Some(Feature::Spores) if self.spores => {
                self.hurt(seat, rules().damage.spores, Cause::Spores, events);
            }
            _ => {}
        }
    }

    /// Rolls the die for `seat`.
    pub(crate) fn roll(&mut self, seat: u8, test: Test, events: &mut Vec<Event>) -> bool {
        let die = self.rng.random_range(1..=6);
        let passed = die >= self.passes_from(self.explorer(seat).pos);
        events.push(Event::Rolled {
            seat,
            test,
            die,
            passed,
        });
        passed
    }

    /// The lowest face that passes a check in the room at `pos`.
    pub(crate) fn passes_from(&self, pos: Cell) -> u8 {
        let lit = self
            .explorers
            .iter()
            .any(|e| e.role == Role::Guide && e.is_standing() && e.pos == pos);
        if lit {
            rules().talents.guide_passes
        } else {
            rules().check_passes
        }
    }

    /// Hands over to the next explorer of the round, or lets the pit answer.
    pub(crate) fn finish_turn(&mut self, events: &mut Vec<Event>) {
        let seat = self.turn.seat;
        if self.turn.exerted
            && self.current().is_standing()
            && !self.is_out(seat)
            && !self.roll(seat, Test::Exertion, events)
        {
            self.hurt(seat, rules().damage.exertion, Cause::Exertion, events);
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
        match self.next_standing(first, played) {
            Some(seat) => self.start_turn(Turn::of(round, first, seat), events),
            None => self.finish_round(events),
        }
    }

    /// The first explorer on their feet, going around the table from `first` after `played` seats.
    pub(crate) fn next_standing(&self, first: u8, played: u8) -> Option<u8> {
        let count = self.explorers.len() as u8;
        (played..count)
            .map(|step| (first + step) % count)
            .find(|&seat| self.explorer(seat).is_standing())
    }

    pub(crate) fn start_turn(&mut self, turn: Turn, events: &mut Vec<Event>) {
        events.push(Event::TurnStarted { seat: turn.seat });
        self.turn = turn;
    }

    /// Ends the game once nobody is on their feet in the pit: the others are out, or lost.
    pub(crate) fn settle(&mut self, events: &mut Vec<Event>) {
        let playing = |e: &Explorer| e.is_standing() && !self.is_out(e.seat);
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
                self.pending = Some(Pending { enter, offers });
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
            self.enter(self.turn.seat, at, events);
        }
    }

    /// The runs worth their cost: the steps to each room further than walking would take the
    /// explorer. A run keeps away from what hurts when there is another way, and from prowlers
    /// whatever happens.
    pub(crate) fn runs(&self) -> Vec<Vec<Cell>> {
        let me = self.current();
        let hurts = |tile: &Tile| match tile.feature {
            Feature::Rough => true,
            Feature::Spores => self.spores && me.role != Role::Rescuer,
            _ => false,
        };
        let mut runs = self.runs_through(&|tile| !hurts(tile));
        for path in self.runs_through(&|_| true) {
            if runs.iter().all(|known| known.last() != path.last()) {
                runs.push(path);
            }
        }
        runs
    }

    fn runs_through(&self, accepts: &dyn Fn(&Tile) -> bool) -> Vec<Vec<Cell>> {
        let costs = &rules().costs;
        let Explorer { pos, side, .. } = *self.current();
        let mut seen = vec![pos];
        let mut paths: Vec<(Vec<Cell>, Option<Dir>)> = vec![(Vec::new(), side)];
        let mut runs = Vec::new();
        for steps in 1..=rules().run_steps {
            let mut longer = Vec::new();
            for (path, side) in &paths {
                let from = *path.last().unwrap_or(&pos);
                for tile in self.ways_from(from, *side) {
                    let walkable = !tile.rubble
                        && !tile.flooded
                        && tile.feature != Feature::Squeeze
                        && self.prowlers.iter().all(|prowler| prowler.pos != tile.pos);
                    if walkable && accepts(tile) && !seen.contains(&tile.pos) {
                        seen.push(tile.pos);
                        let path = [path.as_slice(), &[tile.pos]].concat();
                        longer.push((path, tile.pos.side_towards(from)));
                    }
                }
            }
            if steps * costs.step > costs.run {
                runs.extend(longer.iter().map(|(path, _)| path.clone()));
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

    pub(crate) fn hurt(&mut self, seat: u8, amount: u8, cause: Cause, events: &mut Vec<Event>) {
        let role = self.explorer(seat).role;
        let spared = matches!(
            (cause, role),
            (Cause::Flood, Role::Diver) | (Cause::Spores, Role::Rescuer)
        );
        if spared || self.is_out(seat) || !self.explorer(seat).is_standing() {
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

    pub(crate) fn current(&self) -> &Explorer {
        self.explorer(self.turn.seat)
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

impl Explorer {
    pub(crate) fn is_standing(&self) -> bool {
        self.status == Status::Standing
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
