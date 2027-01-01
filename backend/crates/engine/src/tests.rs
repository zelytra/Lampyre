//! Rules checked on hand-built positions, then on many games played at random.

use rand::seq::IndexedRandom;
use rand::{RngExt, SeedableRng};
use rand_chacha::ChaCha8Rng;

use crate::game::*;
use crate::grid::Cell;
use crate::options::{Block, Risk};
use crate::rules::rules;
use crate::tile::{Feature, Openings, Room, Tile, build_stack};

const EAST: Cell = Cell { x: 1, y: 0 };
const FAR_EAST: Cell = Cell { x: 2, y: 0 };

fn game(roles: &[Role]) -> Game {
    let seats: Vec<Seat> = roles
        .iter()
        .enumerate()
        .map(|(index, &role)| Seat {
            id: index as u8,
            name: format!("P{index}"),
            role,
        })
        .collect();
    Game::new(&seats, Difficulty::Calm, 7).expect("valid seats")
}

/// Adds a room open on every side.
fn add(game: &mut Game, pos: Cell, feature: Feature) {
    let room = Room {
        feature,
        openings: Openings::of(&[0, 1, 2, 3]),
    };
    game.tiles.push(Tile::new(pos, room, 0));
}

fn put(game: &mut Game, seat: usize, pos: Cell) {
    game.explorers[seat].pos = pos;
}

/// Ends the turn with `echo` as the only thing the bag can answer.
fn end_turn_on(game: &mut Game, echo: Echo) -> Vec<Event> {
    game.bag = vec![echo];
    game.drawn = vec![Echo::Silence; 5];
    game.apply(game.active_seat(), Action::EndTurn)
        .expect("ending a turn is always allowed")
}

fn blocked(game: &Game, action: Action) -> Option<Block> {
    game.options()
        .into_iter()
        .find(|option| option.action == action)
        .unwrap_or_else(|| panic!("{action:?} should be listed"))
        .blocked
}

fn cost(game: &Game, action: Action) -> u8 {
    game.options()
        .into_iter()
        .find(|option| option.action == action)
        .unwrap_or_else(|| panic!("{action:?} should be listed"))
        .cost
}

#[test]
fn seats_and_roles_are_distinct_and_one_to_six() {
    let seat = |id, role| Seat {
        id,
        name: String::new(),
        role,
    };
    let new = |seats: &[Seat]| Game::new(seats, Difficulty::Calm, 1).err();
    assert_eq!(new(&[]), Some(RuleError::BadSeats));
    let twice = [seat(0, Role::Dowser), seat(1, Role::Dowser)];
    assert_eq!(new(&twice), Some(RuleError::BadSeats));
    let same_id = [seat(0, Role::Dowser), seat(0, Role::Whistler)];
    assert_eq!(new(&same_id), Some(RuleError::BadSeats));
}

#[test]
fn the_same_seed_gives_the_same_game() {
    let (mut a, mut b) = (game(&[Role::Dowser]), game(&[Role::Dowser]));
    for _ in 0..20 {
        let action = a.advice().expect("the game is running").action;
        assert_eq!(a.apply(0, action), b.apply(0, action));
    }
    assert_eq!(a.view(), b.view());
}

#[test]
fn a_saved_game_goes_on_as_the_original_would_have() {
    let mut original = game(&[Role::Surveyor, Role::Whistler]);
    let follow = |game: &mut Game| {
        let advice = game.advice()?;
        Some(game.apply(game.active_seat(), advice.action).unwrap())
    };
    // Stop with a room in hand: the moment a game holds the most.
    while !original.awaits_room() || original.tiles.len() < 12 {
        follow(&mut original).expect("the game is still running");
    }
    let saved = serde_json::to_string(&original).unwrap();
    let mut resumed: Game = serde_json::from_str(&saved).unwrap();
    assert_eq!(resumed.view(), original.view());
    while let Some(events) = follow(&mut original) {
        assert_eq!(follow(&mut resumed), Some(events));
    }
    assert_eq!(resumed.view(), original.view());
}

#[test]
fn only_the_explorer_whose_turn_it_is_can_act() {
    let mut game = game(&[Role::Dowser, Role::Whistler]);
    let refused = Err(RuleError::Blocked(Block::NotYourTurn));
    assert_eq!(game.apply(1, Action::EndTurn), refused);
    game.apply(0, Action::EndTurn).unwrap();
    assert_eq!(game.active_seat(), 1);
}

#[test]
fn an_action_that_is_not_listed_is_impossible() {
    let mut game = game(&[Role::Dowser]);
    let far = Action::Move { to: FAR_EAST };
    assert_eq!(game.apply(0, far), Err(RuleError::Impossible));
}

#[test]
fn actions_run_out_and_oil_buys_a_single_extra_one() {
    let mut game = game(&[Role::Dowser]);
    add(&mut game, EAST, Feature::Gallery);
    let there = Action::Move { to: EAST };
    let back = Action::Move { to: Cell::ORIGIN };
    for action in [there, back] {
        game.apply(0, action).unwrap();
    }
    assert_eq!(blocked(&game, there), Some(Block::NotEnoughActions));
    let oil = game.oil;
    game.apply(0, Action::BurnOil).unwrap();
    assert_eq!(game.oil, oil - 1);
    assert_eq!(
        blocked(&game, Action::BurnOil),
        Some(Block::OilAlreadyBurned)
    );
    game.apply(0, there).unwrap();
}

/// The places offered for the rooms in hand.
fn spots(game: &Game) -> Vec<Cell> {
    let mut spots: Vec<Cell> = game
        .options()
        .iter()
        .map(|option| match option.action {
            Action::Place { at, .. } => at,
            other => panic!("{other:?} while a room is in hand"),
        })
        .collect();
    spots.sort();
    spots.dedup();
    spots
}

/// Puts the room in hand down at `at`, in the first orientation that fits.
fn place(game: &mut Game, spot: Cell) -> Vec<Event> {
    let fits = |action: &Action| matches!(action, Action::Place { at, .. } if *at == spot);
    let mut actions = game.options().into_iter().map(|option| option.action);
    let action = actions.find(fits).expect("the room fits there");
    game.apply(game.active_seat(), action).unwrap()
}

#[test]
fn a_room_in_hand_has_to_be_placed_first() {
    let mut game = game(&[Role::Dowser]);
    game.apply(0, Action::Reveal).unwrap();
    assert!(!spots(&game).is_empty());
    assert_eq!(game.apply(0, Action::EndTurn), Err(RuleError::Impossible));
}

#[test]
fn a_drawn_room_goes_to_any_free_exit_of_the_room() {
    let sides = [0, 1, 2, 3].map(|dir| Cell::ORIGIN.neighbour(dir));
    for taken in sides {
        for chosen in sides.into_iter().filter(|&side| side != taken) {
            let mut game = game(&[Role::Dowser]);
            add(&mut game, taken, Feature::Gallery);
            game.apply(0, Action::Reveal).unwrap();
            let offered = spots(&game);
            assert_eq!(offered.len(), 3);
            assert!(!offered.contains(&taken));
            place(&mut game, chosen);
            assert!(game.tile(chosen).is_some());
            assert_eq!(blocked(&game, Action::Move { to: chosen }), None);
        }
    }
}

#[test]
fn a_room_cannot_be_drawn_without_a_free_exit() {
    let mut game = game(&[Role::Dowser]);
    for dir in 0..4 {
        add(&mut game, Cell::ORIGIN.neighbour(dir), Feature::Gallery);
    }
    for action in [Action::Reveal, Action::Explore] {
        assert_eq!(blocked(&game, action), Some(Block::NoFreeExit));
    }
}

#[test]
fn revealing_stays_outside_and_exploring_steps_in_for_the_same_cost() {
    for (action, enters) in [(Action::Reveal, false), (Action::Explore, true)] {
        let mut game = game(&[Role::Dowser]);
        assert_eq!(cost(&game, action), 1);
        game.apply(0, action).unwrap();
        let events = place(&mut game, EAST);
        let stepped = events.contains(&Event::Moved { seat: 0, to: EAST });
        assert_eq!(stepped, enters);
        let expected = if enters { EAST } else { Cell::ORIGIN };
        assert_eq!(game.explorers[0].pos, expected);
    }
}

#[test]
fn running_crosses_three_clear_rooms_for_two_actions() {
    let (mut game, den) = corridor(&[Role::Whistler]);
    let run = Action::Run { to: den };
    assert_eq!(cost(&game, run), 2);
    let listed = |game: &Game, to| {
        game.options()
            .iter()
            .any(|o| o.action == Action::Run { to })
    };
    assert!(
        !listed(&game, FAR_EAST),
        "two steps are no cheaper at a run"
    );
    let events = game.apply(0, run).unwrap();
    assert_eq!(game.explorers[0].pos, den);
    let steps = [EAST, FAR_EAST, den].map(|to| Event::Moved { seat: 0, to });
    assert_eq!(events, steps);
}

#[test]
fn nobody_runs_through_water_rubble_or_a_prowler() {
    let runs = |role: Role, obstacle: &dyn Fn(&mut Game)| {
        let (mut game, den) = corridor(&[role]);
        obstacle(&mut game);
        let run = Action::Run { to: den };
        game.options().iter().any(|o| o.action == run)
    };
    let water = |game: &mut Game| game.tile_mut(EAST).flooded = true;
    let rubble = |game: &mut Game| game.tile_mut(FAR_EAST).rubble = true;
    let prowler = |game: &mut Game| {
        game.prowlers.push(Prowler {
            id: 0,
            pos: FAR_EAST,
            dazed: false,
        });
    };
    assert!(runs(Role::Whistler, &|_| {}));
    assert!(!runs(Role::Whistler, &water));
    assert!(runs(Role::Dowser, &water), "water does not slow the dowser");
    assert!(!runs(Role::Dowser, &rubble));
    assert!(!runs(Role::Dowser, &prowler));
}

#[test]
fn the_surveyor_chooses_between_two_rooms_and_returns_the_other() {
    let mut game = game(&[Role::Surveyor]);
    let left = game.stack.len();
    game.apply(0, Action::Reveal).unwrap();
    assert_eq!(game.pending.as_ref().unwrap().offers.len(), 2);
    let action = game.options()[0].action;
    game.apply(0, action).unwrap();
    assert_eq!(game.stack.len(), left - 1);
}

#[test]
fn water_slows_everybody_but_the_dowser() {
    for (role, expected) in [(Role::Whistler, 2), (Role::Dowser, 1)] {
        let mut game = game(&[role]);
        add(&mut game, EAST, Feature::Basin);
        game.tile_mut(EAST).flooded = true;
        assert_eq!(cost(&game, Action::Move { to: EAST }), expected);
    }
}

#[test]
fn rubble_blocks_the_way_until_it_is_cleared() {
    let mut game = game(&[Role::Timberer]);
    add(&mut game, EAST, Feature::Fault);
    game.tile_mut(EAST).rubble = true;
    let step = Action::Move { to: EAST };
    assert_eq!(blocked(&game, step), Some(Block::Rubble));
    assert_eq!(cost(&game, Action::Clear { at: EAST }), 1);
    game.apply(0, Action::Clear { at: EAST }).unwrap();
    assert_eq!(blocked(&game, step), None);
}

#[test]
fn an_echo_strikes_within_two_rooms_and_no_further() {
    let mut game = game(&[Role::Whistler]);
    add(&mut game, EAST, Feature::Gallery);
    add(&mut game, FAR_EAST, Feature::Basin);
    let out_of_reach = Cell::new(3, 0);
    add(&mut game, out_of_reach, Feature::Basin);
    let threats = game.view().threats;
    end_turn_on(&mut game, Echo::Flood);
    assert!(game.tile(FAR_EAST).unwrap().flooded);
    assert!(!game.tile(out_of_reach).unwrap().flooded);
    assert_eq!(threats.len(), 1, "the warning names what the echo hits");
    assert_eq!(threats[0].at, FAR_EAST);
}

#[test]
fn a_lantern_takes_the_hit_and_returns_to_the_reserve() {
    for (echo, feature) in [
        (Echo::Flood, Feature::Basin),
        (Echo::Tremor, Feature::Fault),
        (Echo::Spores, Feature::Spores),
    ] {
        let mut game = game(&[Role::Whistler]);
        add(&mut game, EAST, feature);
        put(&mut game, 0, EAST);
        game.apply(0, Action::PlaceLantern).unwrap();
        let reserve = game.lanterns;
        let breath = game.explorers[0].breath;
        let events = end_turn_on(&mut game, echo);
        assert!(events.contains(&Event::LanternSpent { at: EAST }));
        assert_eq!(game.lanterns, reserve + 1);
        assert_eq!(game.explorers[0].breath, breath);
        let tile = game.tile(EAST).unwrap();
        assert!(!tile.lantern && !tile.flooded && !tile.rubble);
    }
}

#[test]
fn a_collapse_hurts_twice_and_a_shored_fault_holds() {
    let mut game = game(&[Role::Timberer]);
    add(&mut game, EAST, Feature::Fault);
    put(&mut game, 0, EAST);
    game.apply(0, Action::Shore).unwrap();
    end_turn_on(&mut game, Echo::Tremor);
    assert!(!game.tile(EAST).unwrap().rubble);
    game.tile_mut(EAST).shored = false;
    end_turn_on(&mut game, Echo::Tremor);
    assert!(game.tile(EAST).unwrap().rubble);
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath - 2);
}

#[test]
fn spores_reach_connected_rooms_and_spare_the_herbalist() {
    let mut game = game(&[Role::Whistler, Role::Herbalist]);
    add(&mut game, EAST, Feature::Spores);
    add(&mut game, FAR_EAST, Feature::Gallery);
    put(&mut game, 0, FAR_EAST);
    put(&mut game, 1, EAST);
    end_turn_on(&mut game, Echo::Spores);
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath - 1);
    assert_eq!(game.explorers[1].breath, game.explorers[1].max_breath);
}

#[test]
fn silence_drains_every_room() {
    let mut game = game(&[Role::Whistler]);
    add(&mut game, EAST, Feature::Basin);
    game.tile_mut(EAST).flooded = true;
    let events = end_turn_on(&mut game, Echo::Silence);
    assert!(events.contains(&Event::Drained));
    assert!(!game.tile(EAST).unwrap().flooded);
}

#[test]
fn the_draft_takes_oil_then_breath() {
    let mut game = game(&[Role::Whistler]);
    game.oil = 1;
    end_turn_on(&mut game, Echo::Draft);
    assert_eq!(game.oil, 0);
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath);
    end_turn_on(&mut game, Echo::Draft);
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath - 1);
}

/// A corridor to the east: lift, gallery, gallery, den.
fn corridor(roles: &[Role]) -> (Game, Cell) {
    let mut game = game(roles);
    add(&mut game, EAST, Feature::Gallery);
    add(&mut game, FAR_EAST, Feature::Gallery);
    let den = Cell::new(3, 0);
    add(&mut game, den, Feature::Den);
    (game, den)
}

#[test]
fn a_prowler_comes_out_then_hunts() {
    let (mut game, den) = corridor(&[Role::Dowser]);
    put(&mut game, 0, EAST);
    end_turn_on(&mut game, Echo::Prowl);
    assert_eq!(game.prowlers.len(), 1);
    assert_eq!(game.prowlers[0].pos, den);
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath);
    let events = end_turn_on(&mut game, Echo::Prowl);
    assert_eq!(game.prowlers.len(), 1, "one prowler per den");
    assert_eq!(game.prowlers[0].pos, EAST);
    assert!(events.contains(&Event::ProwlerStruck { id: 0 }));
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath - 1);
}

#[test]
fn a_lantern_stops_a_prowler_and_a_haven_keeps_it_out() {
    let (mut game, den) = corridor(&[Role::Dowser]);
    game.prowlers.push(Prowler {
        id: 0,
        pos: den,
        dazed: false,
    });
    put(&mut game, 0, EAST);
    game.tile_mut(FAR_EAST).lantern = true;
    end_turn_on(&mut game, Echo::Prowl);
    assert_eq!(game.prowlers[0].pos, den);
    assert!(!game.tile(FAR_EAST).unwrap().lantern);
    put(&mut game, 0, Cell::ORIGIN);
    end_turn_on(&mut game, Echo::Prowl);
    assert_eq!(game.prowlers[0].pos, den, "no way to the lift");
}

#[test]
fn a_whistle_costs_the_prowler_its_next_outing() {
    let (mut game, den) = corridor(&[Role::Whistler]);
    game.prowlers.push(Prowler {
        id: 0,
        pos: den,
        dazed: false,
    });
    let whistle = Action::Whistle { prowler: 0 };
    put(&mut game, 0, EAST);
    game.apply(0, whistle).unwrap();
    assert_eq!(blocked(&game, whistle), Some(Block::ProwlerAlreadyDazed));
    end_turn_on(&mut game, Echo::Prowl);
    assert_eq!(game.prowlers[0].pos, den);
    assert!(!game.prowlers[0].dazed);
}

#[test]
fn walking_into_a_prowler_is_flagged_and_costs_a_breath() {
    let (mut game, _) = corridor(&[Role::Dowser]);
    game.prowlers.push(Prowler {
        id: 0,
        pos: EAST,
        dazed: false,
    });
    let step = Action::Move { to: EAST };
    let option = game.options().into_iter().find(|o| o.action == step);
    assert_eq!(option.unwrap().risk, Some(Risk::ProwlerAhead));
    game.apply(0, step).unwrap();
    assert_eq!(game.explorers[0].breath, game.explorers[0].max_breath - 1);
}

#[test]
fn a_fallen_explorer_is_skipped_until_rescued() {
    let mut game = game(&[Role::Herbalist, Role::Dowser, Role::Whistler]);
    game.hurt(1, 9, Echo::Tremor, &mut Vec::new());
    end_turn_on(&mut game, Echo::Silence);
    assert_eq!(game.active_seat(), 2);
    end_turn_on(&mut game, Echo::Silence);
    assert_eq!(game.active_seat(), 0);
    game.apply(0, Action::Rescue { seat: 1 }).unwrap();
    assert_eq!(game.explorers[1].breath, 3, "the herbalist gives three");
    assert_eq!(game.explorers[1].status, Status::Standing);
}

#[test]
fn falling_during_your_own_turn_ends_it() {
    let (mut game, _) = corridor(&[Role::Dowser, Role::Whistler]);
    game.prowlers.push(Prowler {
        id: 0,
        pos: EAST,
        dazed: false,
    });
    game.explorers[0].breath = 1;
    game.apply(0, Action::Move { to: EAST }).unwrap();
    assert_eq!(game.explorers[0].status, Status::Down);
    assert_eq!(game.active_seat(), 1);
}

#[test]
fn the_team_loses_when_nobody_stands() {
    let mut game = game(&[Role::Dowser]);
    add(&mut game, EAST, Feature::Fault);
    put(&mut game, 0, EAST);
    game.explorers[0].breath = 2;
    end_turn_on(&mut game, Echo::Tremor);
    let cause = Defeat::AllDown;
    assert_eq!(game.outcome(), Some(&Outcome::Defeat { cause }));
    assert!(game.options().is_empty());
    assert!(game.advice().is_none());
    let refused = Err(RuleError::Blocked(Block::GameOver));
    assert_eq!(game.apply(0, Action::EndTurn), refused);
}

#[test]
fn an_empty_bag_passes_the_vigil_and_the_last_one_closes_the_pit() {
    let mut game = game(&[Role::Dowser]);
    let vigils = game.vigils;
    for vigil in 2..=vigils {
        let events = end_turn_on(&mut game, Echo::Silence);
        assert!(events.contains(&Event::VigilPassed { vigil }));
        assert_eq!(game.bag.len(), 7, "what was drawn, and one more prowl");
    }
    end_turn_on(&mut game, Echo::Silence);
    let cause = Defeat::PitClosed;
    assert_eq!(game.outcome(), Some(&Outcome::Defeat { cause }));
}

#[test]
fn a_larger_team_gets_more_vigils() {
    let level = rules().level(Difficulty::Calm);
    let extra = rules().players_per_extra_vigil;
    for players in 1..=6 {
        let vigils = game(&Role::ALL[..players]).vigils;
        assert_eq!(vigils, level.vigils + players as u8 / extra);
    }
}

#[test]
fn everybody_sees_how_deep_the_stack_still_is() {
    let mut game = game(&[Role::Dowser]);
    let start = game.view();
    assert_eq!((start.rooms_left, start.rooms), (64, 64));
    assert_eq!(start.skylight_among_last, 5);
    game.apply(0, Action::Reveal).unwrap();
    let drawn = game.view();
    assert_eq!((drawn.rooms_left, drawn.rooms), (63, 64));
}

#[test]
fn the_last_echo_stays_in_view_until_the_next_one() {
    let mut game = game(&[Role::Dowser, Role::Whistler]);
    assert_eq!(game.view().echo, None);
    end_turn_on(&mut game, Echo::Flood);
    assert_eq!(game.view().echo, Some(Echo::Flood));
    let step = game.advice().unwrap().action;
    game.apply(1, step).unwrap();
    assert_eq!(game.view().echo, Some(Echo::Flood));
    game.drawn.clear();
    game.bag = vec![Echo::Silence];
    game.pending = None;
    game.apply(1, Action::EndTurn).unwrap();
    assert_eq!(game.view().echo, Some(Echo::Silence), "even past a vigil");
}

#[test]
fn a_lit_hearth_becomes_a_haven() {
    let mut game = game(&[Role::Dowser]);
    add(&mut game, EAST, Feature::Hearth);
    put(&mut game, 0, EAST);
    let bag = game.bag.len();
    game.apply(0, Action::LightHearth).unwrap();
    assert_eq!(game.bag.len(), bag);
    assert!(game.tile(EAST).unwrap().is_haven());
    let again = blocked(&game, Action::LightHearth);
    assert_eq!(again, Some(Block::HearthAlreadyLit));
}

/// Brings everybody into the skylight, which is found for the occasion.
fn reach_skylight(game: &mut Game) {
    add(game, EAST, Feature::Skylight);
    for seat in 0..game.explorers.len() {
        put(game, seat, EAST);
    }
}

#[test]
fn the_skylight_hides_in_the_last_rooms_of_the_stack() {
    let among = rules().rooms.skylight_among_last;
    for seed in 0..200 {
        let stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(seed));
        let places: Vec<usize> = (0..stack.len())
            .filter(|&index| stack[index].feature == Feature::Skylight)
            .collect();
        assert_eq!(places.len(), 1);
        assert!(places[0] >= stack.len() - among, "seed {seed}");
    }
}

#[test]
fn the_skylight_stays_among_the_last_rooms_for_the_whole_game() {
    let among = rules().rooms.skylight_among_last;
    for seed in 0..60 {
        let mut game = game(&[Role::Surveyor, Role::Timberer]);
        game.rng = ChaCha8Rng::seed_from_u64(seed);
        game.stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(seed));
        while let Some(advice) = game.advice() {
            game.apply(game.active_seat(), advice.action).unwrap();
            let hidden = |room: &Room| room.feature == Feature::Skylight;
            if let Some(index) = game.stack.iter().position(hidden) {
                let under = game.stack.len() - index;
                assert!(under <= among, "seed {seed}: {under} rooms from the end");
            }
        }
    }
}

#[test]
fn the_only_way_out_is_the_skylight() {
    let mut game = game(&[Role::Dowser]);
    let early = blocked(&game, Action::Ascend);
    assert_eq!(early, Some(Block::NotOnSkylight));
    reach_skylight(&mut game);
    game.apply(0, Action::Ascend).unwrap();
    let outcome = Outcome::Victory {
        ascended: vec![0],
        lost: vec![],
    };
    assert_eq!(game.outcome(), Some(&outcome));
}

#[test]
fn those_left_on_the_ground_are_lost_but_the_rest_win() {
    let mut game = game(&[Role::Dowser, Role::Whistler]);
    reach_skylight(&mut game);
    game.explorers[1].status = Status::Down;
    game.apply(0, Action::Ascend).unwrap();
    let outcome = Outcome::Victory {
        ascended: vec![0],
        lost: vec![1],
    };
    assert_eq!(game.outcome(), Some(&outcome));
}

#[test]
fn ascending_hands_over_to_the_next_explorer() {
    let mut game = game(&[Role::Dowser, Role::Whistler]);
    reach_skylight(&mut game);
    game.apply(0, Action::Ascend).unwrap();
    assert!(game.outcome().is_none());
    assert_eq!(game.active_seat(), 1);
}

/// Random play goes where no careful player would. Whatever happens, the rules never panic,
/// always leave something to do, and never seal the pit before the skylight is found.
#[test]
fn random_games_always_reach_an_end() {
    for seed in 0..300 {
        let mut rng = ChaCha8Rng::seed_from_u64(seed);
        let players = rng.random_range(1..=Role::ALL.len());
        let mut game = game(&Role::ALL[..players]);
        game.rng = ChaCha8Rng::seed_from_u64(seed);
        let lanterns = game.lanterns;
        for step in 0.. {
            assert!(step < 5_000, "seed {seed} never ends");
            if game.outcome().is_some() {
                break;
            }
            let advice = game.advice().expect("a running game has advice").action;
            let playable: Vec<Action> = game
                .options()
                .into_iter()
                .filter(|option| option.blocked.is_none())
                .map(|option| option.action)
                .collect();
            assert!(playable.contains(&advice), "seed {seed}: {advice:?}");
            let action = *playable.choose(&mut rng).expect("something to do");
            game.apply(game.active_seat(), action).unwrap();

            let lit = game.tiles.iter().filter(|tile| tile.lantern).count();
            assert_eq!(usize::from(game.lanterns) + lit, usize::from(lanterns));
            let hidden = game.stack.iter().any(|r| r.feature == Feature::Skylight);
            if hidden && game.pending.is_none() {
                let open = game.tiles.iter().any(|tile| {
                    tile.openings
                        .iter()
                        .any(|dir| game.tile(tile.pos.neighbour(dir)).is_none())
                });
                assert!(open, "seed {seed}: the pit is sealed");
            }
        }
    }
}
