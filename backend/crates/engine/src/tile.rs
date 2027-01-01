//! The rooms of the pit and the stack they are drawn from.

use rand::RngExt;
use rand::seq::SliceRandom;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::grid::{Cell, Dir, SIDES};
use crate::rules::Rooms;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Feature {
    Lift,
    Gallery,
    Basin,
    Fault,
    Spores,
    Den,
    Hearth,
    /// The way out.
    Skylight,
}

/// A set of open sides, one bit per direction.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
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
}

/// A room still in the stack: no place, no orientation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Room {
    pub feature: Feature,
    pub openings: Openings,
}

/// A room on the board.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Tile {
    pub pos: Cell,
    pub feature: Feature,
    pub openings: Openings,
    pub lantern: bool,
    pub flooded: bool,
    pub rubble: bool,
    pub shored: bool,
    pub burning: bool,
}

impl Tile {
    pub fn new(pos: Cell, room: Room, turns: u8) -> Self {
        Self {
            pos,
            feature: room.feature,
            openings: room.openings.rotated(turns),
            lantern: false,
            flooded: false,
            rubble: false,
            shored: false,
            burning: false,
        }
    }

    pub fn lift() -> Self {
        let room = Room {
            feature: Feature::Lift,
            openings: Openings::of(&[0, 1, 2, 3]),
        };
        Self::new(Cell::ORIGIN, room, 0)
    }

    /// Out of reach of the pit for good, unlike a lantern that is spent by the first hit.
    pub fn is_haven(&self) -> bool {
        matches!(self.feature, Feature::Lift | Feature::Skylight) || self.burning
    }

    pub fn is_bright(&self) -> bool {
        self.lantern || self.is_haven()
    }
}

/// Shuffles the rooms, hides one hearth in each equal share of the stack so that they cannot come
/// out together, and the skylight among the last rooms.
pub(crate) fn build_stack(rules: &Rooms, rng: &mut impl RngExt) -> Vec<Room> {
    let mut rooms: Vec<Room> = rules
        .stack
        .iter()
        .flat_map(|room| std::iter::repeat_n(room.feature, room.count))
        .enumerate()
        .map(|(index, feature)| Room {
            feature,
            openings: Openings::of(&rules.shapes[index % rules.shapes.len()]),
        })
        .collect();
    rooms.shuffle(rng);

    let hearth = Room {
        feature: Feature::Hearth,
        openings: Openings::of(&rules.hearth_shape),
    };
    let mut stack = Vec::with_capacity(rooms.len() + rules.hearths);
    let start = |share: usize| share * rooms.len() / rules.hearths;
    for share in 0..rules.hearths {
        let mut pile = rooms[start(share)..start(share + 1)].to_vec();
        // In the second half of its pile: a hearth next to the lift would cost nothing to reach.
        pile.insert(rng.random_range(pile.len() / 2..=pile.len()), hearth);
        stack.extend(pile);
    }

    let skylight = Room {
        feature: Feature::Skylight,
        openings: Openings::of(&rules.skylight_shape),
    };
    let first = stack.len() + 1 - rules.skylight_among_last;
    stack.insert(rng.random_range(first..=stack.len()), skylight);
    stack
}
