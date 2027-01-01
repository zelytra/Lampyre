//! Plays many games by following the in-game advice, and prints how they end.
//!
//! `cargo run --release --example balance -- 500`

use lampyre_engine::{Defeat, Difficulty, Game, Outcome, Role, Seat};

fn main() {
    let games: u64 = std::env::args()
        .nth(1)
        .and_then(|n| n.parse().ok())
        .unwrap_or(500);
    println!("difficulty  players  won  everyone out  all down closed  turns");
    for difficulty in [Difficulty::Calm, Difficulty::Steady, Difficulty::Ruthless] {
        for players in 1..=6 {
            let (mut won, mut whole, mut down, mut closed, mut turns) = (0, 0, 0, 0, 0);
            for seed in 0..games {
                let (outcome, played) = play(players, difficulty, seed);
                turns += played;
                match outcome {
                    Outcome::Victory { lost, .. } => {
                        won += 1;
                        whole += u64::from(lost.is_empty());
                    }
                    Outcome::Defeat { cause } => match cause {
                        Defeat::AllDown => down += 1,
                        Defeat::PitClosed => closed += 1,
                    },
                }
            }
            let percent = |n: u64| n * 100 / games;
            println!(
                "{:<10}  {players:>7}  {:>2}%  {:>11}%  {:>7}%  {:>4}%  {:>5}",
                format!("{difficulty:?}"),
                percent(won),
                percent(whole),
                percent(down),
                percent(closed),
                turns / games,
            );
        }
    }
}

fn play(players: u8, difficulty: Difficulty, seed: u64) -> (Outcome, u64) {
    let seats: Vec<Seat> = (0..players)
        .map(|id| Seat {
            id,
            name: format!("P{id}"),
            // Rotated with the seed, so that every small team is sampled.
            role: Role::ALL[(usize::from(id) + seed as usize) % Role::ALL.len()],
        })
        .collect();
    let mut game = Game::new(&seats, difficulty, seed).expect("valid seats");
    let mut turns = 0;
    loop {
        if let Some(outcome) = game.outcome() {
            return (outcome.clone(), turns);
        }
        let advice = game.advice().expect("a running game always has advice");
        turns += u64::from(advice.action == lampyre_engine::Action::EndTurn);
        game.apply(game.active_seat(), advice.action)
            .expect("the advice is always allowed");
    }
}
