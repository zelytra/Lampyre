//! Records a game, for the web app to check that its animations land on the server's board.
//!
//! `cargo run --example transcript > ../webapp/src/test/transcript.json`

use lampyre_engine::{Difficulty, Event, Game, GameView, Role, Seat};

#[derive(serde::Serialize)]
struct Step {
    events: Vec<Event>,
    view: Option<GameView>,
}

fn main() {
    // Seed chosen for its variety: see `playback.test.ts` for the events it has to contain.
    let seed = std::env::args()
        .nth(1)
        .and_then(|n| n.parse().ok())
        .unwrap_or(SEED);
    let roles = [Role::Whistler, Role::Herbalist, Role::Timberer];
    let seats: Vec<Seat> = roles
        .into_iter()
        .enumerate()
        .map(|(id, role)| Seat {
            id: id as u8,
            name: format!("P{id}"),
            role,
        })
        .collect();
    let mut game = Game::new(&seats, Difficulty::Steady, seed).expect("valid seats");
    let mut steps = vec![Step {
        events: Vec::new(),
        view: Some(board(&game)),
    }];
    while let Some(advice) = game.advice() {
        let events = game
            .apply(game.active_seat(), advice.action)
            .expect("the advice is always allowed");
        let keep = steps.len() % VIEW_EVERY == 0 || game.outcome().is_some();
        let view = keep.then(|| board(&game));
        steps.push(Step { events, view });
    }
    println!("{}", serde_json::to_string(&steps).expect("plain data"));
}

/// The options and threats are left out: they are the server's alone and weigh the most.
fn board(game: &Game) -> GameView {
    let mut view = game.view();
    view.options.clear();
    view.threats.clear();
    view
}

const SEED: u64 = 201;
/// One view in so many is kept: the events alone carry the board from one to the next.
const VIEW_EVERY: usize = 12;
