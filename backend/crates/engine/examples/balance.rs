//! Plays many games by following the in-game advice, and prints how they end.
//!
//! `cargo run --release --example balance -- 500`

use lampyre_engine::{
    Action, Difficulty, Feature, Game, Medal, Outcome, Role, Seat, Tile, team_sizes,
};

fn main() {
    let games: u64 = std::env::args()
        .nth(1)
        .and_then(|n| n.parse().ok())
        .unwrap_or(500);
    println!("difficulty  explorers  gold silver bronze defeat  found the way out  rounds  turns");
    std::thread::scope(|scope| {
        let lines: Vec<_> = [Difficulty::Calm, Difficulty::Steady, Difficulty::Ruthless]
            .into_iter()
            .flat_map(|difficulty| team_sizes().map(move |team| (difficulty, team)))
            .map(|(difficulty, team)| scope.spawn(move || measure(difficulty, team, games)))
            .collect();
        for line in lines {
            println!("{}", line.join().expect("no game panics"));
        }
    });
}

fn measure(difficulty: Difficulty, team: usize, games: u64) -> String {
    let mut ends = [0; 4];
    let (mut found, mut rounds, mut turns) = (0, 0, 0);
    for seed in 0..games {
        let (game, played) = play(team, difficulty, seed);
        let view = game.view();
        turns += played;
        rounds += u64::from(view.turn.round);
        let out = |tile: &Tile| tile.feature == Feature::Skylight;
        found += u64::from(view.tiles.iter().any(out));
        ends[match view.outcome {
            Some(Outcome::Victory { medal, .. }) => match medal {
                Medal::Gold => 0,
                Medal::Silver => 1,
                Medal::Bronze => 2,
            },
            _ => 3,
        }] += 1;
    }
    let [gold, silver, bronze, defeat] = ends.map(|n| n * 100 / games);
    format!(
        "{:<10}  {team:>9}  {gold:>3}%  {silver:>4}%  {bronze:>4}%  {defeat:>4}%  {:>16}%  {:>6}  {:>5}",
        format!("{difficulty:?}"),
        found * 100 / games,
        rounds / games,
        turns / games,
    )
}

fn play(team: usize, difficulty: Difficulty, seed: u64) -> (Game, u64) {
    let seats: Vec<Seat> = (0..team)
        .map(|index| Seat {
            player: index as u8,
            name: format!("P{index}"),
            // Rotated with the seed, so that every team is sampled.
            role: Role::ALL[(index + seed as usize) % Role::ALL.len()],
        })
        .collect();
    let mut game = Game::new(&seats, difficulty, seed).expect("valid seats");
    let mut turns = 0;
    while let Some(advice) = game.advice() {
        turns += u64::from(advice.action == Action::EndTurn);
        game.apply(game.active_player(), advice.action)
            .expect("the advice is always allowed");
    }
    (game, turns)
}
