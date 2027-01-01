//! What the players are allowed to see: everything but the order of the stack and of the pile.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::advice::Advice;
use crate::game::{Card, Cause, Echo, Explorer, Game, Outcome, Pending, Prowler, Turn};
use crate::grid::Cell;
use crate::options::ActionOption;
use crate::rules::rules;
use crate::tile::{Feature, Room, Tile};

/// Something that would strike the explorers in a room at the end of the round.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Threat {
    pub at: Cell,
    pub echo: Echo,
    /// A prowler gets there whatever card is drawn.
    pub certain: bool,
    /// Those it would strike, as they stand.
    pub seats: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GameView {
    pub tiles: Vec<Tile>,
    pub rooms_left: u8,
    /// Rooms in the stack when the game began, the way out included.
    pub rooms: u8,
    /// The way out is one of this many rooms at the bottom of the stack.
    pub skylight_among_last: u8,
    /// The room the geologist keeps face up.
    pub kept: Option<Room>,
    pub explorers: Vec<Explorer>,
    pub prowlers: Vec<Prowler>,
    pub turn: Turn,
    pub pending: Option<Pending>,
    /// The last card drawn: it is in force for the whole round.
    pub card: Option<Card>,
    /// Cards left before the lamps die, which is when rounds may take somebody.
    pub cards_left: u8,
    /// Spores hang in the air until the next card.
    pub spores: bool,
    pub charges: u8,
    /// The rooms the scout may still throw back.
    pub redraws: u8,
    /// The unexplored places the explorer whose turn it is can get to.
    pub exits: Vec<Cell>,
    pub outcome: Option<Outcome>,
    pub options: Vec<ActionOption>,
    pub threats: Vec<Threat>,
    pub advice: Option<Advice>,
}

impl Game {
    pub fn view(&self) -> GameView {
        GameView {
            tiles: self.tiles.clone(),
            rooms_left: self.stack.len() as u8,
            rooms: rules().rooms.total() as u8,
            skylight_among_last: rules().rooms.skylight_among_last as u8,
            kept: self.kept,
            explorers: self.explorers.clone(),
            prowlers: self.prowlers.clone(),
            turn: self.turn.clone(),
            pending: self.pending.clone(),
            card: self.card,
            cards_left: self.pile.len() as u8,
            spores: self.spores,
            charges: self.charges,
            redraws: self.redraws,
            exits: self.ways_out(),
            outcome: self.outcome.clone(),
            options: self.options(),
            threats: self.threats(),
            advice: self.advice(),
        }
    }

    fn ways_out(&self) -> Vec<Cell> {
        if !self.current().is_standing() {
            return Vec::new();
        }
        let here = self.current().pos;
        let exits = self.free_exits().into_iter();
        exits.map(|dir| here.neighbour(dir)).collect()
    }

    /// What hangs over the explorers where they stand, and where the prowlers are about to go.
    pub(crate) fn threats(&self) -> Vec<Threat> {
        if self.outcome.is_some() {
            return Vec::new();
        }
        let standing = || self.explorers.iter().filter(|e| e.is_standing());
        let mut threats: Vec<Threat> = Vec::new();
        for prowler in &self.prowlers {
            let Some(path) = self.path_to_prey(prowler.pos) else {
                continue;
            };
            let at = path.first().copied().unwrap_or(prowler.pos);
            if threats.iter().all(|threat| threat.at != at) {
                let under =
                    standing().filter(|e| e.pos == at && self.toll(e, at, Cause::Prowler) > 0);
                threats.push(Threat {
                    at,
                    echo: Echo::Prowl,
                    certain: true,
                    seats: under.map(|e| e.seat).collect(),
                });
            }
        }
        for explorer in standing() {
            let Explorer { seat, pos, .. } = explorer;
            let Some(echo) = self.tile(*pos).and_then(|t| self.danger_in(t, explorer)) else {
                continue;
            };
            let known = threats
                .iter_mut()
                .find(|threat| (threat.at, threat.echo, threat.certain) == (*pos, echo, false));
            match known {
                Some(threat) => threat.seats.push(*seat),
                None => threats.push(Threat {
                    at: *pos,
                    echo,
                    certain: false,
                    seats: vec![*seat],
                }),
            }
        }
        threats
    }

    /// The card that would hurt `explorer` in `tile`, besides the tremor, which finds everybody.
    fn danger_in(&self, tile: &Tile, explorer: &Explorer) -> Option<Echo> {
        let (echo, cause) = match tile.feature {
            Feature::Basin => (Echo::Flood, Cause::Flood),
            Feature::Spores => (Echo::Spores, Cause::Spores),
            Feature::Fault if !tile.rubble => (Echo::CaveIn, Cause::CaveIn),
            Feature::Den if self.prowlers.len() < rules().prowlers.max => {
                (Echo::Prowl, Cause::Prowler)
            }
            _ => return None,
        };
        (self.toll(explorer, tile.pos, cause) > 0).then_some(echo)
    }
}
