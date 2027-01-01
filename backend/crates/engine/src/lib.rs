//! Rules of Lampyre, a cooperative cave exploration game.
//!
//! The crate knows nothing of networks, clocks or sessions. A [`Game`] is a value: the same seed
//! and the same actions always give the same game, which is what makes the rules testable.

mod advice;
mod game;
mod grid;
mod options;
mod pit;
mod rules;
mod tile;
mod view;

#[cfg(test)]
mod tests;

pub use advice::{Advice, AdviceReason};
pub use game::{
    Action, Card, Cause, Difficulty, Echo, Event, Explorer, Game, Medal, Outcome, Pending, Prowler,
    Role, RuleError, Seat, Spot, Status, Test, TileOffer, Turn,
};
pub use grid::{Cell, Dir, SIDES, opposite};
pub use options::{ActionOption, Block, Risk};
pub use rules::{check_rules, team_sizes};
pub use tile::{Feature, Openings, Room, Tile};
pub use view::{GameView, Threat};
