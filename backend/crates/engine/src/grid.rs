//! The square grid of the board.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// One of the four sides of a room, in rotational order: adding one is a quarter turn.
pub type Dir = u8;

pub const SIDES: u8 = 4;

/// East, south, west, north: `y` grows towards the player.
const STEPS: [(i32, i32); SIDES as usize] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Default, Serialize, Deserialize, TS,
)]
#[ts(export)]
pub struct Cell {
    pub x: i32,
    pub y: i32,
}

impl Cell {
    pub const ORIGIN: Cell = Cell { x: 0, y: 0 };

    pub fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }

    pub fn neighbour(self, dir: Dir) -> Cell {
        let (x, y) = STEPS[usize::from(dir % SIDES)];
        Cell::new(self.x + x, self.y + y)
    }

    /// The side of `self` that touches `other`, when the two are adjacent.
    pub fn side_towards(self, other: Cell) -> Option<Dir> {
        (0..SIDES).find(|&dir| self.neighbour(dir) == other)
    }

    /// Steps from one to the other, never diagonally.
    pub fn distance(self, other: Cell) -> u32 {
        self.x.abs_diff(other.x) + self.y.abs_diff(other.y)
    }
}

pub fn opposite(dir: Dir) -> Dir {
    (dir + SIDES / 2) % SIDES
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_step_and_its_opposite_cancel_out() {
        for dir in 0..SIDES {
            let there = Cell::ORIGIN.neighbour(dir);
            assert_eq!(there.neighbour(opposite(dir)), Cell::ORIGIN);
            assert_eq!(Cell::ORIGIN.side_towards(there), Some(dir));
            assert_eq!(Cell::ORIGIN.distance(there), 1);
        }
    }

    #[test]
    fn a_diagonal_is_two_steps_away_and_shares_no_side() {
        assert_eq!(Cell::ORIGIN.distance(Cell::new(1, -1)), 2);
        assert_eq!(Cell::ORIGIN.distance(Cell::new(-2, 1)), 3);
        assert_eq!(Cell::ORIGIN.side_towards(Cell::new(1, 1)), None);
    }
}
