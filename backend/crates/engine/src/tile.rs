//! The rooms of the pit and the stack they are drawn from.

use rand::RngExt;
use rand::seq::SliceRandom;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::grid::{Cell, Dir, SIDES, opposite};
use crate::rules::Rooms;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Feature {
    Lift,
    Gallery,
    Basin,
    Spores,
    Fault,
    Den,
    /// Entered by squeezing in, never by walking.
    Squeeze,
    /// A drop in the middle: nobody crosses it without a rope.
    Ledge,
    /// Goes down, never up without a rope.
    Slide,
    Rough,
    /// The way out.
    Skylight,
}

/// A set of open sides, one bit per direction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Openings(pub u8);

impl Openings {
    pub fn of(dirs: &[Dir]) -> Self {
        Self(dirs.iter().fold(0, |bits, dir| bits | 1 << (dir % SIDES)))
    }

    pub fn has(self, dir: Dir) -> bool {
        self.0 & (1 << (dir % SIDES)) != 0
    }

    pub fn iter(self) -> impl Iterator<Item = Dir> {
        (0..SIDES).filter(move |&dir| self.has(dir))
    }

    pub fn rotated(self, turns: u8) -> Self {
        Self::of(&self.iter().map(|dir| dir + turns).collect::<Vec<_>>())
    }

    pub fn with(self, dir: Dir) -> Self {
        Self(self.0 | 1 << (dir % SIDES))
    }
}

/// A room still in the stack: no place, no orientation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Room {
    pub feature: Feature,
    pub openings: Openings,
    /// The faces of the die that bring it down, for a fault.
    pub breaks: Option<[u8; 2]>,
}

impl Room {
    pub fn new(feature: Feature, sides: &[Dir]) -> Self {
        Self {
            feature,
            openings: Openings::of(sides),
            breaks: None,
        }
    }

    /// The way a ledge or a slide goes, before it is turned: up the wall of one, down the other.
    fn slope(&self) -> Option<Dir> {
        matches!(self.feature, Feature::Ledge | Feature::Slide).then_some(0)
    }

    /// The quarter turns that open it on `side`, where the explorer who places it stands. A ledge
    /// always goes up away from them, and a slide down.
    pub(crate) fn turns_towards(&self, side: Dir) -> Vec<u8> {
        (0..SIDES)
            .filter(|&turns| {
                self.openings.rotated(turns).has(side)
                    && self
                        .slope()
                        .is_none_or(|slope| opposite(slope + turns) == side)
            })
            .collect()
    }
}

/// A room on the board.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Tile {
    pub pos: Cell,
    pub feature: Feature,
    /// Every open side, those opened by a charge included.
    pub openings: Openings,
    /// The sides opened by a charge.
    pub blasted: Openings,
    /// The side a slide goes down to, or the one over the wall of a ledge.
    pub slope: Option<Dir>,
    pub breaks: Option<[u8; 2]>,
    pub flooded: bool,
    pub rubble: bool,
    pub roped: bool,
}

impl Tile {
    pub fn new(pos: Cell, room: Room, turns: u8) -> Self {
        Self {
            pos,
            feature: room.feature,
            openings: room.openings.rotated(turns),
            blasted: Openings::default(),
            slope: room.slope().map(|slope| (slope + turns) % SIDES),
            breaks: room.breaks,
            flooded: false,
            rubble: false,
            roped: false,
        }
    }

    pub fn lift() -> Self {
        Self::new(Cell::ORIGIN, Room::new(Feature::Lift, &[0, 1, 2, 3]), 0)
    }

    pub(crate) fn blast(&mut self, side: Dir) {
        self.openings = self.openings.with(side);
        self.blasted = self.blasted.with(side);
    }

    /// Whether an explorer who came in by `from` can leave by `to` without a rope.
    pub(crate) fn lets_through(&self, from: Option<Dir>, to: Dir) -> bool {
        if self.roped || self.blasted.has(to) {
            return true;
        }
        match self.feature {
            Feature::Ledge => from.is_none_or(|side| side == to),
            // Whoever steps in slides to the bottom at once, and cannot even go back.
            Feature::Slide => self.slope == Some(to),
            _ => true,
        }
    }
}

/// Shuffles the rooms, then hides the skylight among the last ones.
pub(crate) fn build_stack(rules: &Rooms, rng: &mut impl RngExt) -> Vec<Room> {
    let mut stack: Vec<Room> = Vec::new();
    for group in &rules.stack {
        for nth in 0..group.count {
            let dealt = &rules.shapes[stack.len() % rules.shapes.len()];
            let mut room = Room::new(group.feature, group.shape.as_ref().unwrap_or(dealt));
            if group.feature == Feature::Fault {
                // One fault in three comes down, whatever the die says.
                let face = (nth % 3) as u8 * 2 + 1;
                room.breaks = Some([face, face + 1]);
            }
            stack.push(room);
        }
    }
    stack.shuffle(rng);
    let skylight = Room::new(Feature::Skylight, &rules.skylight_shape);
    let first = stack.len() + 1 - rules.skylight_among_last;
    stack.insert(rng.random_range(first..=stack.len()), skylight);
    stack
}
