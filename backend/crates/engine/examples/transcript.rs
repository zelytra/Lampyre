//! Records a game, for the web app to check that its animations land on the server's board.
//!
//! `cargo run --example transcript > ../webapp/src/test/transcript.json`

use lampyre_engine::{Action, ActionOption, Difficulty, Event, Game, GameView, Role, Seat};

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
    let roles = [
        Role::Bodyguard,
        Role::Scout,
        Role::Engineer,
        Role::Geologist,
        Role::Diver,
        Role::Leader,
    ];
    let seats: Vec<Seat> = roles
        .into_iter()
        .zip(0..)
        .map(|(role, player)| Seat {
            player,
            name: format!("P{player}"),
            role,
        })
        .collect();
    let mut game = Game::new(&seats, Difficulty::Steady, seed).expect("valid seats");
    let mut steps = vec![Step {
        events: Vec::new(),
        view: Some(board(&game)),
    }];
    while let Some(advice) = game.advice() {
        let action = first_blast(&game).unwrap_or(advice.action);
        let events = game
            .apply(game.active_player(), action)
            .expect("both come from the options");
        let keep = steps.len() % VIEW_EVERY == 0 || game.outcome().is_some();
        let view = keep.then(|| board(&game));
        steps.push(Step { events, view });
    }
    println!("{}", serde_json::to_string(&steps).expect("plain data"));
}

/// The advice never spends a charge, and the web app has to show one going off.
fn first_blast(game: &Game) -> Option<Action> {
    let view = game.view();
    let unused = view.tiles.iter().all(|tile| tile.blasted.0 == 0);
    let blast = |option: &ActionOption| matches!(option.action, Action::Blast { .. });
    let allowed = view.options.into_iter().filter(|o| o.blocked.is_none());
    allowed.filter(|_| unused).find(blast).map(|o| o.action)
}

/// The options, threats and exits are left out: they are the server's alone and weigh the most.
fn board(game: &Game) -> GameView {
    let mut view = game.view();
    view.options.clear();
    view.threats.clear();
    view.exits.clear();
    view
}

const SEED: u64 = 1418;
/// One view in so many is kept: the events alone carry the board from one to the next.
const VIEW_EVERY: usize = 12;
