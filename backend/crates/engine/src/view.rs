//! What the players are allowed to see: everything but the stack and the bag.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::advice::Advice;
use crate::game::{Echo, Explorer, Game, Outcome, Pending, Prowler, Turn};
use crate::grid::Cell;
use crate::options::ActionOption;
use crate::rules::rules;
use crate::tile::Tile;

/// A room that `echo` would strike if it was drawn at the end of this turn.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Threat {
    pub at: Cell,
    pub echo: Echo,
    pub shielded: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct GameView {
    pub tiles: Vec<Tile>,
    pub rooms_left: u8,
    /// Rooms in the stack when the game began.
    pub rooms: u8,
    /// The way out is one of this many rooms at the bottom of the stack.
    pub skylight_among_last: u8,
    pub explorers: Vec<Explorer>,
    pub prowlers: Vec<Prowler>,
    pub turn: Turn,
    pub pending: Option<Pending>,
    /// The last echo drawn.
    pub echo: Option<Echo>,
    pub echoes_left: u8,
    pub vigil: u8,
    pub vigils: u8,
    pub oil: u8,
    pub lanterns: u8,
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
            explorers: self.explorers.clone(),
            prowlers: self.prowlers.clone(),
            turn: self.turn.clone(),
            pending: self.pending.clone(),
            echo: self.echo,
            echoes_left: self.bag.len() as u8,
            vigil: self.vigil,
            vigils: self.vigils,
            oil: self.oil,
            lanterns: self.lanterns,
            outcome: self.outcome.clone(),
            options: self.options(),
            threats: self.threats(),
            advice: self.advice(),
        }
    }

    pub(crate) fn threats(&self) -> Vec<Threat> {
        if self.outcome.is_some() {
            return Vec::new();
        }
        [Echo::Flood, Echo::Tremor, Echo::Spores]
            .into_iter()
            .flat_map(|echo| {
                self.exposed_to(echo).into_iter().map(move |tile| Threat {
                    at: tile.pos,
                    echo,
                    shielded: tile.lantern,
                })
            })
            .collect()
    }
}
