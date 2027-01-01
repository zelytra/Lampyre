//! The state of a game and what each action does to it.

use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::grid::{Cell, Dir, SIDES, opposite};
use crate::options::Block;
use crate::rules::{Level, rules};
use crate::tile::{Feature, Openings, Room, Tile, build_stack};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Role {
    Lamplighter,
    Surveyor,
    Dowser,
    Timberer,
    Herbalist,
    Whistler,
}

impl Role {
    pub const ALL: [Role; 6] = [
        Role::Lamplighter,
        Role::Surveyor,
        Role::Dowser,
        Role::Timberer,
        Role::Herbalist,
        Role::Whistler,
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

/// What the pit answers at the end of a turn.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Echo {
    Silence,
    Flood,
    Tremor,
    Spores,
    Prowl,
    Draft,
}

impl Echo {
    pub const ALL: [Echo; 6] = [
        Echo::Silence,
        Echo::Flood,
        Echo::Tremor,
        Echo::Spores,
        Echo::Prowl,
        Echo::Draft,
    ];
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Status {
    Standing,
    Down,
    Ascended,
}

/// Who plays, in turn order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Seat {
    pub id: u8,
    pub name: String,
    pub role: Role,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Explorer {
    pub seat: u8,
    pub name: String,
    pub role: Role,
    pub pos: Cell,
    pub breath: u8,
    pub max_breath: u8,
    pub status: Status,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Prowler {
    pub id: u8,
    pub pos: Cell,
    pub dazed: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct Turn {
    pub seat: u8,
    pub actions: u8,
    pub oil_burned: bool,
    pub lantern_placed: bool,
}

impl Turn {
    fn of(seat: u8) -> Self {
        Self {
            seat,
            actions: rules().actions_per_turn,
            oil_burned: false,
            lantern_placed: false,
        }
    }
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
    Move {
        to: Cell,
    },
    /// Several steps at once, as long as nothing stands in the way.
    Run {
        to: Cell,
    },
    /// Draws a room without going in.
    Reveal,
    /// Draws a room and steps in.
    Explore,
    Place {
        offer: u8,
        at: Cell,
        rotation: u8,
    },
    PlaceLantern,
    TakeLantern,
    LightHearth,
    Clear {
        at: Cell,
    },
    Rescue {
        seat: u8,
    },
    Rest,
    Shore,
    Whistle {
        prowler: u8,
    },
    BurnOil,
    Ascend,
    EndTurn,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Defeat {
    /// Nobody is left standing.
    AllDown,
    /// The last vigil ended and the pit closed.
    PitClosed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum Outcome {
    Victory { ascended: Vec<u8>, lost: Vec<u8> },
    Defeat { cause: Defeat },
}

/// What happened, in order. A client replays these on the previous state to animate the way to
/// the next one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "type", rename_all = "camelCase")]
#[ts(export)]
pub enum Event {
    TurnStarted { seat: u8 },
    Moved { seat: u8, to: Cell },
    TileDrawn,
    TilePlaced { tile: Tile },
    LanternPlaced { at: Cell },
    LanternTaken { at: Cell },
    LanternSpent { at: Cell },
    HearthLit { at: Cell },
    Cleared { at: Cell },
    Shored { at: Cell },
    BreathGained { seat: u8, breath: u8 },
    BreathLost { seat: u8, breath: u8, cause: Echo },
    Downed { seat: u8 },
    OilBurned { oil: u8 },
    OilLost { oil: u8 },
    Ascended { seat: u8 },
    EchoDrawn { echo: Echo },
    Drained,
    Flooded { at: Cell },
    Collapsed { at: Cell },
    SporesReleased { at: Cell },
    ProwlerSpawned { id: u8, at: Cell },
    ProwlerMoved { id: u8, to: Cell },
    ProwlerStruck { id: u8 },
    ProwlerDazed { id: u8 },
    ProwlerRecovered { id: u8 },
    VigilPassed { vigil: u8 },
    Ended { outcome: Outcome },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum RuleError {
    #[error("the action is blocked: {0:?}")]
    Blocked(Block),
    #[error("the action does not exist in this position")]
    Impossible,
    #[error("a game needs one to six players with distinct seats and roles")]
    BadSeats,
}

/// Serialized whole, secrets included: for keeping a game, never for showing it. Players are sent
/// the [view](Game::view).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub(crate) rng: ChaCha8Rng,
    pub(crate) tiles: Vec<Tile>,
    pub(crate) stack: Vec<Room>,
    pub(crate) explorers: Vec<Explorer>,
    pub(crate) prowlers: Vec<Prowler>,
    pub(crate) turn: Turn,
    pub(crate) pending: Option<Pending>,
    pub(crate) bag: Vec<Echo>,
    pub(crate) drawn: Vec<Echo>,
    /// The last echo drawn: it stays in view until the next one.
    pub(crate) echo: Option<Echo>,
    pub(crate) vigil: u8,
    pub(crate) vigils: u8,
    pub(crate) oil: u8,
    pub(crate) lanterns: u8,
    pub(crate) outcome: Option<Outcome>,
}

impl Game {
    pub fn new(seats: &[Seat], difficulty: Difficulty, seed: u64) -> Result<Self, RuleError> {
        let distinct = |i: usize| {
            seats[..i]
                .iter()
                .all(|s| s.id != seats[i].id && s.role != seats[i].role)
        };
        if seats.is_empty() || seats.len() > Role::ALL.len() || !(0..seats.len()).all(distinct) {
            return Err(RuleError::BadSeats);
        }

        let level = rules().level(difficulty);
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let stack = build_stack(&rules().rooms, &mut rng);
        let explorers = seats
            .iter()
            .map(|seat| Explorer {
                seat: seat.id,
                name: seat.name.clone(),
                role: seat.role,
                pos: Cell::ORIGIN,
                breath: level.breath,
                max_breath: level.breath,
                status: Status::Standing,
            })
            .collect();

        Ok(Self {
            rng,
            tiles: vec![Tile::lift()],
            stack,
            explorers,
            prowlers: Vec::new(),
            turn: Turn::of(seats[0].id),
            pending: None,
            bag: first_bag(level, seats.len()),
            drawn: Vec::new(),
            echo: None,
            vigil: 1,
            vigils: level.vigils + seats.len() as u8 / rules().players_per_extra_vigil,
            oil: level.oil,
            lanterns: level.lanterns,
            outcome: None,
        })
    }

    /// Whether `seat` may play `action` now, and what it costs.
    ///
    /// The list of options is the only authority on what is allowed: what the interface offers
    /// and what the rules accept cannot drift apart.
    pub fn check(&self, seat: u8, action: Action) -> Result<u8, RuleError> {
        if self.outcome.is_some() {
            return Err(RuleError::Blocked(Block::GameOver));
        }
        if seat != self.turn.seat {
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
    pub fn apply(&mut self, seat: u8, action: Action) -> Result<Vec<Event>, RuleError> {
        self.turn.actions -= self.check(seat, action)?;
        let mut events = Vec::new();
        self.perform(action, &mut events);
        if self.outcome.is_none() && !self.current_is_standing() {
            self.finish_turn(&mut events);
        }
        Ok(events)
    }

    fn perform(&mut self, action: Action, events: &mut Vec<Event>) {
        let seat = self.turn.seat;
        let here = self.current().pos;
        match action {
            Action::Move { to } => {
                self.explorer_mut(seat).pos = to;
                events.push(Event::Moved { seat, to });
                if self.prowlers.iter().any(|p| p.pos == to) {
                    self.hurt(seat, rules().damage.prowl, Echo::Prowl, events);
                }
            }
            Action::Run { to } => {
                let path = self
                    .runs()
                    .into_iter()
                    .find(|path| path.last() == Some(&to));
                for to in path.unwrap_or_default() {
                    self.explorer_mut(seat).pos = to;
                    events.push(Event::Moved { seat, to });
                }
            }
            Action::Reveal => self.draw_rooms(here, false, events),
            Action::Explore => self.draw_rooms(here, true, events),
            Action::Place {
                offer,
                at,
                rotation,
            } => self.place_room(offer, at, rotation, events),
            Action::PlaceLantern => {
                self.lanterns -= 1;
                self.turn.lantern_placed = true;
                self.tile_mut(here).lantern = true;
                events.push(Event::LanternPlaced { at: here });
            }
            Action::TakeLantern => {
                self.lanterns += 1;
                self.tile_mut(here).lantern = false;
                events.push(Event::LanternTaken { at: here });
            }
            Action::LightHearth => {
                let tile = self.tile_mut(here);
                tile.burning = true;
                if std::mem::take(&mut tile.lantern) {
                    self.lanterns += 1;
                }
                events.push(Event::HearthLit { at: here });
            }
            Action::Clear { at } => {
                self.tile_mut(at).rubble = false;
                events.push(Event::Cleared { at });
            }
            Action::Rescue { seat: ally } => {
                let gain = if self.current().role == Role::Herbalist {
                    rules().talents.herbalist_rescue
                } else {
                    rules().gains.rescue
                };
                self.heal(ally, gain, events);
            }
            Action::Rest => self.heal(seat, rules().gains.rest, events),
            Action::Shore => {
                self.tile_mut(here).shored = true;
                events.push(Event::Shored { at: here });
            }
            Action::Whistle { prowler } => {
                if let Some(target) = self.prowlers.iter_mut().find(|p| p.id == prowler) {
                    target.dazed = true;
                    events.push(Event::ProwlerDazed { id: prowler });
                }
            }
            Action::BurnOil => {
                self.oil -= 1;
                self.turn.oil_burned = true;
                self.turn.actions += 1;
                events.push(Event::OilBurned { oil: self.oil });
            }
            Action::Ascend => {
                self.explorer_mut(seat).status = Status::Ascended;
                events.push(Event::Ascended { seat });
                self.settle(events);
            }
            Action::EndTurn => self.finish_turn(events),
        }
    }

    /// Lets the pit answer, then hands over to the next explorer still standing.
    fn finish_turn(&mut self, events: &mut Vec<Event>) {
        self.settle(events);
        if self.outcome.is_some() {
            return;
        }
        self.answer(events);
        if self.outcome.is_some() {
            return;
        }
        let from = self.index_of(self.turn.seat);
        let count = self.explorers.len();
        let next = (1..=count)
            .map(|step| &self.explorers[(from + step) % count])
            .find(|explorer| explorer.status == Status::Standing)
            .map(|explorer| explorer.seat);
        // `settle` has ended the game when nobody stands, so there is always a next one.
        if let Some(seat) = next {
            self.turn = Turn::of(seat);
            events.push(Event::TurnStarted { seat });
        }
    }

    /// Ends the game when no explorer is left to play.
    pub(crate) fn settle(&mut self, events: &mut Vec<Event>) {
        if self.outcome.is_none()
            && self
                .explorers
                .iter()
                .all(|explorer| explorer.status != Status::Standing)
        {
            self.end(Defeat::AllDown, events);
        }
    }

    /// Closes the game: a victory if anybody made it out, `cause` otherwise.
    pub(crate) fn end(&mut self, cause: Defeat, events: &mut Vec<Event>) {
        let (ascended, lost): (Vec<_>, Vec<_>) = self
            .explorers
            .iter()
            .partition(|explorer| explorer.status == Status::Ascended);
        let seats = |list: Vec<&Explorer>| list.iter().map(|e| e.seat).collect();
        let outcome = if ascended.is_empty() {
            Outcome::Defeat { cause }
        } else {
            Outcome::Victory {
                ascended: seats(ascended),
                lost: seats(lost),
            }
        };
        self.outcome = Some(outcome.clone());
        events.push(Event::Ended { outcome });
    }

    /// The sides of the room at `from` that open on the unknown.
    pub(crate) fn free_exits(&self, from: Cell) -> Vec<Dir> {
        let open = |dir: &Dir| self.tile(from.neighbour(*dir)).is_none();
        self.tile(from)
            .map(|tile| tile.openings.iter().filter(open).collect())
            .unwrap_or_default()
    }

    /// The choice to step in is made before the draw, where the room goes after it.
    fn draw_rooms(&mut self, from: Cell, enter: bool, events: &mut Vec<Event>) {
        let exits = self.free_exits(from);
        let spots = |rotations: &dyn Fn(Cell, Dir) -> Vec<u8>| -> Vec<Spot> {
            exits
                .iter()
                .map(|&dir| Spot {
                    at: from.neighbour(dir),
                    rotations: rotations(from.neighbour(dir), opposite(dir)),
                })
                .filter(|spot| !spot.rotations.is_empty())
                .collect()
        };
        let wanted = if self.current().role == Role::Surveyor {
            rules().talents.surveyor_rooms
        } else {
            1
        };
        let mut offers = Vec::new();
        // A room that would seal the pit stays in the stack: the team can always go on.
        let mut next = 0;
        while offers.len() < wanted && next < self.stack.len() {
            let room = self.stack.remove(next);
            let spots = spots(&|at, side| self.rotations_for(room, at, side));
            if spots.is_empty() {
                self.stack.insert(next, room);
                next += 1;
            } else {
                offers.push(TileOffer { room, spots });
            }
        }
        if offers.is_empty() {
            // Every room left would seal the pit: take the first one as it comes.
            let room = self.stack.remove(0);
            let spots = spots(&|_, side| connecting_rotations(room.openings, side));
            offers.push(TileOffer { room, spots });
        }
        self.pending = Some(Pending { enter, offers });
        events.push(Event::TileDrawn);
    }

    /// Orientations that connect to `side` and leave the pit at least one unexplored exit,
    /// unless this is the last room, or the way out itself.
    fn rotations_for(&self, room: Room, at: Cell, side: Dir) -> Vec<u8> {
        let last = self.stack.is_empty() || room.feature == Feature::Skylight;
        connecting_rotations(room.openings, side)
            .into_iter()
            .filter(|&turns| {
                let placed = Tile::new(at, room, turns);
                last || self.has_exit(&placed, at)
                    || self.tiles.iter().any(|tile| self.has_exit(tile, at))
            })
            .collect()
    }

    /// Whether `tile` opens on a place that is neither explored nor `filled`.
    fn has_exit(&self, tile: &Tile, filled: Cell) -> bool {
        tile.openings.iter().any(|dir| {
            let beyond = tile.pos.neighbour(dir);
            beyond != filled && self.tile(beyond).is_none()
        })
    }

    fn place_room(&mut self, chosen: u8, at: Cell, rotation: u8, events: &mut Vec<Event>) {
        let Some(pending) = self.pending.take() else {
            return;
        };
        for (index, offer) in pending.offers.into_iter().enumerate() {
            if index == usize::from(chosen) {
                let tile = Tile::new(at, offer.room, rotation);
                self.tiles.push(tile.clone());
                events.push(Event::TilePlaced { tile });
            } else {
                self.put_back(offer.room);
            }
        }
        if pending.enter {
            let seat = self.turn.seat;
            self.explorer_mut(seat).pos = at;
            events.push(Event::Moved { seat, to: at });
        }
    }

    /// Puts a room that was not chosen deep in the stack, but above the last ones: whoever plays,
    /// the way out is still among them.
    fn put_back(&mut self, room: Room) {
        let last = rules().rooms.skylight_among_last;
        let at = match self.stack.len().checked_sub(last) {
            Some(above) if room.feature != Feature::Skylight => above,
            _ => self.stack.len(),
        };
        self.stack.insert(at, room);
    }

    /// The runs worth their cost: the steps to each room further than walking would take the
    /// explorer. Water, rubble and prowlers are in the way of a run.
    pub(crate) fn runs(&self) -> Vec<Vec<Cell>> {
        let me = self.current();
        let clear = |tile: &Tile| {
            !tile.rubble
                && (!tile.flooded || me.role == Role::Dowser)
                && self.prowlers.iter().all(|prowler| prowler.pos != tile.pos)
        };
        let costs = &rules().costs;
        let mut seen = vec![me.pos];
        let mut paths: Vec<Vec<Cell>> = vec![Vec::new()];
        let mut runs = Vec::new();
        for steps in 1..=rules().run_steps {
            let mut longer = Vec::new();
            for path in &paths {
                for tile in self.connected(*path.last().unwrap_or(&me.pos)) {
                    if clear(tile) && !seen.contains(&tile.pos) {
                        seen.push(tile.pos);
                        longer.push([path.as_slice(), &[tile.pos]].concat());
                    }
                }
            }
            if steps * costs.step > costs.run {
                runs.extend(longer.iter().cloned());
            }
            paths = longer;
        }
        runs
    }

    pub(crate) fn hurt(&mut self, seat: u8, amount: u8, cause: Echo, events: &mut Vec<Event>) {
        let explorer = self.explorer_mut(seat);
        if explorer.status != Status::Standing {
            return;
        }
        explorer.breath = explorer.breath.saturating_sub(amount);
        let breath = explorer.breath;
        events.push(Event::BreathLost {
            seat,
            breath,
            cause,
        });
        if breath == 0 {
            explorer.status = Status::Down;
            events.push(Event::Downed { seat });
        }
    }

    fn heal(&mut self, seat: u8, gain: u8, events: &mut Vec<Event>) {
        let explorer = self.explorer_mut(seat);
        explorer.breath = (explorer.breath + gain).min(explorer.max_breath);
        explorer.status = Status::Standing;
        let breath = explorer.breath;
        events.push(Event::BreathGained { seat, breath });
    }

    pub fn outcome(&self) -> Option<&Outcome> {
        self.outcome.as_ref()
    }

    /// The seat whose turn it is.
    pub fn active_seat(&self) -> u8 {
        self.turn.seat
    }

    /// Whether a drawn room is waiting to be placed before anything else.
    pub fn awaits_room(&self) -> bool {
        self.pending.is_some()
    }

    pub(crate) fn current(&self) -> &Explorer {
        &self.explorers[self.index_of(self.turn.seat)]
    }

    fn current_is_standing(&self) -> bool {
        self.current().status == Status::Standing
    }

    fn index_of(&self, seat: u8) -> usize {
        self.explorers
            .iter()
            .position(|explorer| explorer.seat == seat)
            .expect("seats come from the explorers themselves")
    }

    fn explorer_mut(&mut self, seat: u8) -> &mut Explorer {
        let index = self.index_of(seat);
        &mut self.explorers[index]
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

    /// Rooms reachable in one step from `pos`, rubble included.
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

fn connecting_rotations(openings: Openings, side: Dir) -> Vec<u8> {
    (0..SIDES)
        .filter(|&turns| openings.rotated(turns).has(side))
        .collect()
}

fn first_bag(level: &Level, players: usize) -> Vec<Echo> {
    let bag = &rules().bag;
    // Everybody has to walk back: a larger team gets more turns, all of them quiet.
    let silences = level.silences + players / 2;
    [
        (Echo::Silence, silences),
        (Echo::Flood, bag.flood),
        (Echo::Tremor, bag.tremor),
        (Echo::Spores, bag.spores),
        (Echo::Prowl, level.prowls),
        (Echo::Draft, bag.draft),
    ]
    .into_iter()
    .flat_map(|(echo, count)| std::iter::repeat_n(echo, count))
    .collect()
}
