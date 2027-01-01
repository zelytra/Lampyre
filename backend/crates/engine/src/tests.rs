//! Rules checked on hand-built positions, then on many games played at random.

use rand::seq::IndexedRandom;
use rand::{RngExt, SeedableRng};
use rand_chacha::ChaCha8Rng;

use crate::game::*;
use crate::grid::{Cell, SIDES};
use crate::options::{Block, Risk};
use crate::rules::rules;
use crate::tile::{Feature, Room, Tile, build_stack};

const EAST: Cell = Cell { x: 1, y: 0 };
const FAR_EAST: Cell = Cell { x: 2, y: 0 };
const SOUTH: Cell = Cell { x: 0, y: 1 };
const LIFT: Cell = Cell::ORIGIN;
/// Connected to nothing: where the explorers a test has no use for wait.
const OUTSIDE: Cell = Cell { x: 50, y: 50 };

/// One player per explorer, with `roles` first and others to make four of them.
fn game(roles: &[Role]) -> Game {
    let others = Role::ALL.into_iter().filter(|role| !roles.contains(role));
    let team: Vec<Role> = roles.iter().copied().chain(others).collect();
    Game::new(&seats(&team[..roles.len().max(4)]), Difficulty::Calm, 7).expect("valid seats")
}

/// The same, with the explorers that were not asked for already out.
fn only(roles: &[Role]) -> Game {
    let mut game = game(roles);
    add(&mut game, OUTSIDE, Feature::Skylight);
    for explorer in &mut game.explorers[roles.len()..] {
        explorer.pos = OUTSIDE;
    }
    game
}

fn seats(roles: &[Role]) -> Vec<Seat> {
    roles
        .iter()
        .zip(0..)
        .map(|(&role, player)| Seat {
            player,
            name: format!("P{player}"),
            role,
        })
        .collect()
}

/// Adds a room open on every side.
fn add(game: &mut Game, pos: Cell, feature: Feature) {
    let room = Room::new(feature, &[0, 1, 2, 3]);
    game.tiles.push(Tile::new(pos, room, 0));
}

/// Adds a corridor from west to east, that goes down to the east when it goes down.
fn add_straight(game: &mut Game, pos: Cell, feature: Feature) {
    game.tiles
        .push(Tile::new(pos, Room::new(feature, &[0, 2]), 0));
}

/// Adds a corridor of ordinary rooms from the lift to `length` rooms further east.
fn corridor(game: &mut Game, length: i32) -> Cell {
    for x in 1..=length {
        add_straight(game, Cell::new(x, 0), Feature::Gallery);
    }
    Cell::new(length, 0)
}

fn add_prowler(game: &mut Game, pos: Cell) -> u8 {
    let id = game.next_prowler;
    game.next_prowler += 1;
    game.prowlers.push(Prowler { id, pos });
    id
}

fn act(game: &mut Game, action: Action) -> Vec<Event> {
    game.apply(game.active_player(), action)
        .unwrap_or_else(|why| panic!("{action:?}: {why}"))
}

/// Makes the die fall on `faces`, in that order.
fn load_die(game: &mut Game, faces: &[u8]) {
    let falls = |seed: &u64| {
        let mut rng = ChaCha8Rng::seed_from_u64(*seed);
        faces.iter().all(|&face| rng.random_range(1..=6) == face)
    };
    let seed = (0..).find(falls).expect("every sequence comes up");
    game.rng = ChaCha8Rng::seed_from_u64(seed);
}

/// Ends the round with `echo` as the card on top of the pile.
fn end_round_on(game: &mut Game, echo: Echo, twice: bool) -> Vec<Event> {
    game.pile.push(Card { echo, twice });
    end_round(game)
}

fn end_round(game: &mut Game) -> Vec<Event> {
    let round = game.turn.round;
    let mut events = Vec::new();
    while game.turn.round == round && game.outcome.is_none() {
        events.extend(act(game, Action::EndTurn));
    }
    events
}

fn breath(game: &Game) -> Vec<u8> {
    game.explorers.iter().map(|e| e.breath).collect()
}

fn listed(game: &Game, action: Action) -> Option<(u8, Option<Block>)> {
    game.options()
        .into_iter()
        .find(|option| option.action == action)
        .map(|option| (option.cost, option.blocked))
}

fn cost(game: &Game, action: Action) -> u8 {
    listed(game, action).expect("a listed action").0
}

fn blocked(game: &Game, action: Action) -> Option<Block> {
    listed(game, action).expect("a listed action").1
}

// ---- The team

#[test]
fn a_team_is_four_to_six_explorers_with_distinct_roles() {
    let new = |seats: &[Seat]| Game::new(seats, Difficulty::Calm, 1).err();
    for size in 0..=6 {
        let refused = (size < 4).then_some(RuleError::BadSeats);
        assert_eq!(new(&seats(&Role::ALL[..size])), refused, "{size} explorers");
    }
    let mut twins = seats(&Role::ALL[..4]);
    twins[3].role = twins[0].role;
    assert_eq!(new(&twins), Some(RuleError::BadSeats));
}

#[test]
fn a_player_plays_each_of_their_explorers_in_turn() {
    let mut team = seats(&Role::ALL[..4]);
    for (seat, player) in team.iter_mut().zip([0, 1, 0, 1]) {
        seat.player = player;
    }
    let mut game = Game::new(&team, Difficulty::Calm, 7).unwrap();
    for (seat, player) in [(0, 0), (1, 1), (2, 0), (3, 1)] {
        assert_eq!((game.turn.seat, game.active_player()), (seat, player));
        let refused = Err(RuleError::Blocked(Block::NotYourTurn));
        assert_eq!(game.apply(1 - player, Action::EndTurn), refused);
        game.apply(player, Action::EndTurn).unwrap();
    }
}

#[test]
fn everybody_starts_in_the_lift_with_three_breaths_and_the_bodyguard_with_five() {
    let game = game(&[Role::Medic, Role::Bodyguard]);
    assert!(game.explorers.iter().all(|explorer| explorer.pos == LIFT));
    assert_eq!(breath(&game), [3, 5, 3, 3]);
    assert_eq!(game.explorers[1].max_breath, 5);
}

#[test]
fn the_same_seed_gives_the_same_game() {
    let (mut a, mut b) = (game(&[]), game(&[]));
    while let Some(advice) = a.advice() {
        assert_eq!(act(&mut a, advice.action), act(&mut b, advice.action));
    }
    assert_eq!(a.view(), b.view());
}

#[test]
fn a_saved_game_goes_on_as_the_original_would_have() {
    let mut original = game(&[Role::Geologist, Role::Medic]);
    let follow = |game: &mut Game| Some(act(game, game.advice()?.action));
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

// ---- The round

#[test]
fn a_round_goes_around_the_table_then_the_marker_passes_on() {
    let mut game = game(&[]);
    let mut order = Vec::new();
    for _ in 0..3 {
        for event in end_round_on(&mut game, Echo::Flood, false) {
            if let Event::TurnStarted { seat } = event {
                order.push(seat);
            }
        }
    }
    // The first turn of the game starts without an event.
    assert_eq!(order, [1, 2, 3, 1, 2, 3, 0, 2, 3, 0, 1, 3]);
    assert_eq!((game.turn.round, game.turn.first), (4, 3));
}

#[test]
fn prowlers_hunt_before_the_card_is_drawn() {
    let mut game = only(&[Role::Diver]);
    let far = corridor(&mut game, 5);
    let id = add_prowler(&mut game, far);
    let events = end_round_on(&mut game, Echo::Flood, false);
    let at = |wanted: &dyn Fn(&Event) -> bool| events.iter().position(wanted).unwrap();
    let hunt = at(&|e| matches!(e, Event::ProwlerMoved { id: moved, .. } if *moved == id));
    let card = at(&|e| matches!(e, Event::EchoDrawn { .. }));
    let next = at(&|e| matches!(e, Event::RoundStarted { .. }));
    assert!(hunt < card && card < next);
    assert_eq!(game.prowlers[0].pos, Cell::new(4, 0));
}

#[test]
fn the_card_stays_in_view_until_the_next_one() {
    let mut game = game(&[]);
    assert_eq!(game.view().card, None);
    end_round_on(&mut game, Echo::Flood, false);
    let card = Some(Card {
        echo: Echo::Flood,
        twice: false,
    });
    for _ in 0..3 {
        assert_eq!(game.view().card, card);
        act(&mut game, Action::EndTurn);
    }
    assert_eq!(game.view().card, card);
}

#[test]
fn an_explorer_on_the_ground_is_skipped_marker_or_not() {
    let mut game = game(&[]);
    game.explorers[1].breath = 1;
    game.hurt(1, 1, Cause::Tremor, &mut Vec::new());
    act(&mut game, Action::EndTurn);
    assert_eq!(game.turn.seat, 2);
    end_round_on(&mut game, Echo::Flood, false);
    assert_eq!((game.turn.first, game.turn.seat), (1, 2));
}

// ---- Actions

#[test]
fn an_explorer_has_two_actions() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Gallery);
    act(&mut game, Action::Move { to: EAST });
    act(&mut game, Action::Move { to: LIFT });
    let refused = Some(Block::NotEnoughActions);
    assert_eq!(blocked(&game, Action::Move { to: EAST }), refused);
}

#[test]
fn an_action_that_is_not_listed_is_impossible() {
    let mut game = game(&[]);
    let far = Action::Move { to: FAR_EAST };
    assert_eq!(game.apply(0, far), Err(RuleError::Impossible));
}

#[test]
fn every_action_costs_what_the_rules_say() {
    let mut game = game(&[Role::Diver, Role::Leader]);
    game.turn.seat = 1;
    game.explorers[1].breath = 1;
    add(&mut game, EAST, Feature::Basin);
    game.tile_mut(EAST).flooded = true;
    add(&mut game, SOUTH, Feature::Squeeze);
    let west = Cell::new(-1, 0);
    add(&mut game, west, Feature::Fault);
    game.tile_mut(west).rubble = true;
    for (action, price) in [
        (Action::Reveal, 1),
        (Action::Explore, 1),
        (Action::Heal { seat: 1 }, 2),
        (Action::Swim { to: EAST }, 2),
        (Action::Squeeze { to: SOUTH }, 2),
        (Action::Clear { at: west }, 2),
        (Action::Hide, 2),
        (Action::Exert, 0),
        (Action::EndTurn, 0),
    ] {
        assert_eq!(listed(&game, action), Some((price, None)), "{action:?}");
    }
    for to in [EAST, SOUTH] {
        assert_eq!(listed(&game, Action::Move { to }), None);
    }
}

#[test]
fn exerting_gives_one_more_action_once_and_a_check_at_the_end() {
    for (die, left) in [(3, 2), (4, 3)] {
        let mut game = game(&[Role::Diver, Role::Medic, Role::Climber, Role::Engineer]);
        act(&mut game, Action::Exert);
        assert_eq!(game.turn.actions, 3);
        assert_eq!(blocked(&game, Action::Exert), Some(Block::AlreadyExerted));
        load_die(&mut game, &[die]);
        let events = act(&mut game, Action::EndTurn);
        let rolled = Event::Rolled {
            seat: 0,
            test: Test::Exertion,
            die,
            passed: left == 3,
        };
        assert_eq!(events[0], rolled);
        assert_eq!(game.explorers[0].breath, left);
    }
}

#[test]
fn nobody_rolls_for_a_turn_without_exertion() {
    let events = act(&mut game(&[]), Action::EndTurn);
    assert!(!events.iter().any(|e| matches!(e, Event::Rolled { .. })));
}

#[test]
fn healing_reaches_anybody_in_the_room_and_stops_at_the_maximum() {
    let mut game = game(&[Role::Diver]);
    assert_eq!(
        blocked(&game, Action::Heal { seat: 1 }),
        Some(Block::FullBreath)
    );
    game.explorers[1].breath = 1;
    game.explorers[2].breath = 1;
    game.explorers[2].pos = EAST;
    assert_eq!(listed(&game, Action::Heal { seat: 2 }), None);
    act(&mut game, Action::Heal { seat: 1 });
    assert_eq!(breath(&game), [3, 2, 1, 3]);
}

#[test]
fn healing_an_explorer_on_the_ground_puts_them_back_on_their_feet() {
    let mut game = game(&[Role::Diver]);
    game.hurt(1, 3, Cause::CaveIn, &mut Vec::new());
    assert_eq!(game.explorers[1].status, Status::Down);
    act(&mut game, Action::Heal { seat: 1 });
    let friend = &game.explorers[1];
    assert_eq!((friend.status, friend.breath), (Status::Standing, 1));
    act(&mut game, Action::EndTurn);
    assert_eq!(game.turn.seat, 1);
}

#[test]
fn the_medic_heals_the_others_for_one_action_and_themself_for_two() {
    let mut game = game(&[Role::Medic]);
    game.explorers[0].breath = 1;
    game.explorers[1].breath = 1;
    assert_eq!(cost(&game, Action::Heal { seat: 0 }), 2);
    assert_eq!(cost(&game, Action::Heal { seat: 1 }), 1);
    act(&mut game, Action::Heal { seat: 1 });
    act(&mut game, Action::Heal { seat: 1 });
    assert_eq!(breath(&game), [1, 3, 3, 3], "one breath at a time");
}

#[test]
fn the_medic_sprints_through_two_rooms_for_one_action() {
    let sprint = |x| Action::Sprint {
        to: Cell::new(x, 0),
    };
    let mut game = game(&[Role::Medic]);
    corridor(&mut game, 4);
    assert_eq!(listed(&game, sprint(1)), None, "walking does it");
    assert_eq!(listed(&game, sprint(3)), None, "too far");
    assert_eq!(cost(&game, sprint(2)), 1);
    let events = act(&mut game, sprint(2));
    let steps = [EAST, FAR_EAST].map(|to| Event::Moved { seat: 0, to });
    assert_eq!(events, steps);
    assert_eq!(game.turn.actions, 1);
    let mut game = self::game(&[Role::Diver]);
    corridor(&mut game, 2);
    assert_eq!(listed(&game, sprint(2)), None, "nobody else does");
}

#[test]
fn hiding_takes_a_check_twice_then_always_works() {
    let mut game = only(&[Role::Diver]);
    let wait = |game: &mut Game| {
        while game.turn.seat != 0 {
            act(game, Action::EndTurn);
        }
    };
    for die in [1, 3] {
        wait(&mut game);
        load_die(&mut game, &[die]);
        act(&mut game, Action::Hide);
        assert!(!game.explorers[0].hidden);
        end_round_on(&mut game, Echo::Flood, false);
    }
    wait(&mut game);
    let events = act(&mut game, Action::Hide);
    assert_eq!(events, [Event::Hidden { seat: 0 }]);
    assert!(game.explorers[0].hidden);
    end_round_on(&mut game, Echo::Flood, false);
    assert!(!game.explorers[0].hidden, "only until the end of the round");
}

#[test]
fn a_round_without_hiding_starts_the_count_again() {
    let mut game = only(&[Role::Diver]);
    game.explorers[0].hiding = 2;
    act(&mut game, Action::EndTurn);
    assert_eq!(game.explorers[0].hiding, 0);
}

// ---- Drawing and placing rooms

/// Where the room in hand can go, whatever its orientation.
fn spots(game: &Game) -> Vec<Cell> {
    let offers = &game.pending.as_ref().expect("a room in hand").offers;
    let mut spots: Vec<Cell> = offers
        .iter()
        .flat_map(|offer| offer.spots.iter().map(|spot| spot.at))
        .collect();
    spots.sort_unstable();
    spots.dedup();
    spots
}

/// Puts the first room in hand at `at`, in the first orientation it allows.
fn place(game: &mut Game, at: Cell) -> Vec<Event> {
    let offers = &game.pending.as_ref().expect("a room in hand").offers;
    let spot = offers[0].spots.iter().find(|spot| spot.at == at);
    let rotation = spot.expect("a place it can go").rotations[0];
    let offer = 0;
    act(
        game,
        Action::Place {
            offer,
            at,
            rotation,
        },
    )
}

#[test]
fn a_room_in_hand_has_to_be_placed_first() {
    let mut game = game(&[Role::Diver]);
    act(&mut game, Action::Reveal);
    let places = |game: &Game| {
        let options = game.options();
        !options.is_empty()
            && options
                .iter()
                .all(|o| matches!(o.action, Action::Place { .. }))
    };
    assert!(places(&game));
}

#[test]
fn a_drawn_room_goes_to_any_free_exit_of_the_room() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Gallery);
    act(&mut game, Action::Reveal);
    let free = [Cell::new(-1, 0), Cell::new(0, -1), SOUTH];
    assert_eq!(spots(&game), free);
    place(&mut game, SOUTH);
    assert!(game.tile(SOUTH).is_some());
}

#[test]
fn revealing_stays_outside_and_exploring_steps_in() {
    for (draw, end) in [(Action::Reveal, LIFT), (Action::Explore, EAST)] {
        let mut game = game(&[Role::Diver]);
        game.stack[0] = Room::new(Feature::Gallery, &[0, 2]);
        act(&mut game, draw);
        place(&mut game, EAST);
        assert_eq!(game.current().pos, end);
        assert_eq!(game.turn.actions, 1);
    }
}

#[test]
fn a_room_cannot_be_drawn_without_a_free_exit() {
    let mut game = game(&[Role::Diver]);
    for dir in 0..SIDES {
        add(&mut game, LIFT.neighbour(dir), Feature::Gallery);
    }
    assert_eq!(blocked(&game, Action::Reveal), Some(Block::NoFreeExit));
    assert_eq!(blocked(&game, Action::Explore), Some(Block::NoFreeExit));
}

#[test]
fn a_room_that_would_close_the_pit_is_thrown_away_for_the_next_one() {
    let mut game = game(&[Role::Diver]);
    // One free exit left in the whole pit, and a dead end on top of the stack.
    for dir in 1..SIDES {
        let wall = Tile::new(
            LIFT.neighbour(dir),
            Room::new(Feature::Gallery, &[dir + 2]),
            0,
        );
        game.tiles.push(wall);
    }
    let dead_end = Room::new(Feature::Gallery, &[0]);
    game.stack[0] = dead_end;
    game.stack[1] = Room::new(Feature::Gallery, &[0, 2]);
    let left = game.stack.len();
    let events = act(&mut game, Action::Explore);
    let thrown = Event::TileDiscarded { room: dead_end };
    assert_eq!(events, [Event::TileDrawn, thrown]);
    assert_eq!(game.stack.len(), left - 2);
    place(&mut game, EAST);
    assert_eq!(game.current().pos, EAST);
}

#[test]
fn the_geologist_keeps_a_room_face_up_and_chooses_between_two() {
    let mut game = game(&[Role::Diver, Role::Geologist]);
    let kept = game.view().kept.expect("a room face up from the start");
    let total = rules().rooms.total();
    assert_eq!(game.stack.len(), total - 1);
    act(&mut game, Action::Reveal);
    let offers = |game: &Game| game.pending.as_ref().unwrap().offers.len();
    assert_eq!(offers(&game), 1, "the talent is the geologist's alone");
    place(&mut game, EAST);
    act(&mut game, Action::EndTurn);
    let drawn = game.stack[0];
    act(&mut game, Action::Reveal);
    let rooms: Vec<Room> = game
        .pending
        .as_ref()
        .unwrap()
        .offers
        .iter()
        .map(|o| o.room)
        .collect();
    assert_eq!(rooms, [drawn, kept]);
    let at = spots(&game)[0];
    place(&mut game, at);
    assert_eq!(game.view().kept, Some(kept));
    assert_eq!(
        self::game(&[Role::Diver, Role::Medic, Role::Engineer, Role::Climber]).kept,
        None
    );
}

#[test]
fn the_stack_holds_sixty_four_rooms_and_the_way_out() {
    use Feature::*;
    let stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(1));
    let count = |feature| stack.iter().filter(|room| room.feature == feature).count();
    let counts = [
        (Gallery, 16),
        (Basin, 8),
        (Spores, 8),
        (Fault, 12),
        (Den, 8),
        (Squeeze, 3),
        (Ledge, 3),
        (Slide, 3),
        (Rough, 3),
        (Skylight, 1),
    ];
    for (feature, expected) in counts {
        assert_eq!(count(feature), expected, "{feature:?}");
    }
    assert_eq!(stack.len(), 65);
    // One chance in three for each fault, and as many faults on each face.
    for die in 1..=6 {
        let breaking = |room: &&Room| room.breaks.is_some_and(|faces| faces.contains(&die));
        assert_eq!(stack.iter().filter(breaking).count(), 4, "on a {die}");
    }
}

#[test]
fn ordinary_rooms_are_crossroads_corridors_and_dead_ends() {
    let stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(1));
    let exits = |wanted: bool, count: usize| {
        let same = |room: &&Room| {
            (room.feature == Feature::Gallery) == wanted && room.openings.iter().count() == count
        };
        stack.iter().filter(same).count()
    };
    assert_eq!(exits(true, 1), 3);
    for count in 2..=4 {
        assert!(exits(true, count) > 0, "{count} exits");
    }
    // The way out is the only other one with a single way in.
    assert_eq!(exits(false, 1), 1);
}

#[test]
fn the_way_out_is_one_of_the_last_six_rooms() {
    let mut depths = [0; 6];
    for seed in 0..600 {
        let stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(seed));
        let out = stack
            .iter()
            .rposition(|room| room.feature == Feature::Skylight);
        depths[stack.len() - 1 - out.expect("a way out")] += 1;
    }
    assert!(depths.iter().all(|&times| times > 50), "{depths:?}");
}

// ---- Moving

#[test]
fn the_scout_may_throw_a_room_back_and_has_to_take_the_next_one() {
    let mut game = game(&[Role::Scout, Role::Medic, Role::Engineer, Role::Climber]);
    assert_eq!(game.view().redraws, 3);
    for left in (0..3).rev() {
        game.turn.actions = 2;
        let (first, second) = (game.stack[0], game.stack[1]);
        act(&mut game, Action::Reveal);
        assert_eq!(cost(&game, Action::Redraw), 0);
        let events = act(&mut game, Action::Redraw);
        assert_eq!(events[0], Event::TileRefused { room: first });
        assert_eq!(game.pending.as_ref().unwrap().offers[0].room, second);
        assert_eq!(listed(&game, Action::Redraw), None, "once for each draw");
        assert_eq!((game.view().redraws, game.turn.actions), (left, 1));
        let at = spots(&game)[0];
        place(&mut game, at);
    }
    game.turn.actions = 2;
    act(&mut game, Action::Reveal);
    assert_eq!(blocked(&game, Action::Redraw), Some(Block::NoRedrawLeft));
    let mut game = self::game(&[Role::Medic, Role::Scout]);
    act(&mut game, Action::Reveal);
    assert_eq!(
        listed(&game, Action::Redraw),
        None,
        "the talent is the scout's alone"
    );
}

#[test]
fn the_scout_cannot_throw_the_way_out_back() {
    let mut game = game(&[Role::Scout]);
    let out = |room: &Room| room.feature == Feature::Skylight;
    let at = game.stack.iter().position(out).unwrap();
    game.stack.swap(0, at);
    act(&mut game, Action::Reveal);
    assert_eq!(listed(&game, Action::Redraw), None);
}

#[test]
fn running_crosses_three_rooms_for_two_actions() {
    let mut game = game(&[Role::Diver]);
    let end = corridor(&mut game, 4);
    let run = |x| Action::Run {
        to: Cell::new(x, 0),
    };
    assert_eq!(listed(&game, run(2)), None, "walking does it");
    assert_eq!(listed(&game, run(4)), None, "too far");
    assert_eq!(cost(&game, run(3)), 2);
    act(&mut game, run(3));
    assert_eq!(game.current().pos, Cell::new(3, 0));
    assert_eq!(game.turn.actions, 0);
    assert_ne!(game.current().pos, end);
}

#[test]
fn nobody_runs_through_water_a_squeeze_rubble_or_a_prowler() {
    let run = Action::Run {
        to: Cell::new(3, 0),
    };
    let obstacles: [fn(&mut Game); 4] = [
        |game| game.tile_mut(FAR_EAST).flooded = true,
        |game| game.tile_mut(FAR_EAST).feature = Feature::Squeeze,
        |game| game.tile_mut(FAR_EAST).rubble = true,
        |game| {
            add_prowler(game, FAR_EAST);
        },
    ];
    for block in obstacles {
        let mut game = game(&[Role::Engineer]);
        corridor(&mut game, 3);
        assert!(listed(&game, run).is_some());
        block(&mut game);
        assert_eq!(listed(&game, run), None);
    }
}

#[test]
fn only_swimming_enters_a_flooded_room_and_anybody_walks_out() {
    let mut game = game(&[Role::Engineer]);
    add(&mut game, EAST, Feature::Basin);
    assert_eq!(cost(&game, Action::Move { to: EAST }), 1, "dry");
    game.tile_mut(EAST).flooded = true;
    assert_eq!(listed(&game, Action::Move { to: EAST }), None);
    assert_eq!(cost(&game, Action::Swim { to: EAST }), 2);
    act(&mut game, Action::Swim { to: EAST });
    assert_eq!(game.current().pos, EAST);
    assert_eq!(cost(&game, Action::Move { to: LIFT }), 1);
}

/// What stands in the way of everybody is an ordinary step for the one whose trade it is, in a run
/// too.
#[test]
fn the_diver_walks_through_water_and_the_climber_through_squeezes_and_rubble() {
    let run = Action::Run {
        to: Cell::new(3, 0),
    };
    type Obstacle = (Role, fn(&mut Tile));
    let obstacles: [Obstacle; 3] = [
        (Role::Diver, |tile| tile.flooded = true),
        (Role::Climber, |tile| tile.feature = Feature::Squeeze),
        (Role::Climber, |tile| tile.rubble = true),
    ];
    for (trade, obstacle) in obstacles {
        for role in [Role::Diver, Role::Climber, Role::Medic] {
            let mut game = game(&[role]);
            corridor(&mut game, 3);
            obstacle(game.tile_mut(EAST));
            let at_ease = (role == trade).then_some((1, None));
            let walk = listed(&game, Action::Move { to: EAST });
            assert_eq!(
                walk.filter(|(_, block)| block.is_none()),
                at_ease,
                "{role:?}"
            );
            assert_eq!(listed(&game, run).is_some(), role == trade, "{role:?}");
        }
    }
}

// ---- The diver under water

/// A diver who has just gone under at `EAST`, with another basin at the far end of the corridor.
fn under_water() -> (Game, Cell) {
    let mut game = game(&[Role::Diver, Role::Medic, Role::Engineer, Role::Climber]);
    let far = corridor(&mut game, 5);
    for at in [EAST, far] {
        game.tile_mut(at).feature = Feature::Basin;
    }
    assert_eq!(listed(&game, Action::Dive), None, "not from the lift");
    game.explorers[0].pos = EAST;
    assert_eq!(cost(&game, Action::Dive), 2);
    let events = act(&mut game, Action::Dive);
    assert_eq!(events[0], Event::Dived { seat: 0 });
    assert_eq!(
        (game.explorers[0].status, game.turn.seat),
        (Status::Diving, 1)
    );
    (game, far)
}

#[test]
fn the_diver_goes_under_and_comes_back_up_in_any_basin_as_their_whole_turn() {
    let (mut game, far) = under_water();
    end_round_on(&mut game, Echo::CaveIn, false);
    while game.turn.seat != 0 {
        act(&mut game, Action::EndTurn);
    }
    let surface = |at| (Action::Surface { at }, (2, None));
    let mut options = game.options().into_iter();
    assert_eq!(
        options
            .by_ref()
            .map(|o| (o.action, (o.cost, o.blocked)))
            .collect::<Vec<_>>(),
        [surface(EAST), surface(far)],
        "nothing else to do"
    );
    act(&mut game, Action::Surface { at: far });
    let diver = &game.explorers[0];
    assert_eq!((diver.pos, diver.status), (far, Status::Standing));
    assert_ne!(game.turn.seat, 0, "it was the only action of the turn");
}

#[test]
fn nothing_reaches_the_diver_under_water() {
    let (mut game, _) = under_water();
    game.explorers[1].pos = EAST;
    assert_eq!(listed(&game, Action::Heal { seat: 0 }), None);
    add_prowler(&mut game, EAST);
    game.explorers[1].pos = LIFT;
    load_die(&mut game, &[4, 4, 4]);
    let events = end_round_on(&mut game, Echo::Tremor, false);
    let hunted = |e: &&Event| matches!(e, Event::ProwlerMoved { to: LIFT, .. });
    assert!(events.iter().any(|e| hunted(&e)), "it goes for the others");
    assert_eq!(game.explorers[0].breath, 3);
}

#[test]
fn the_dark_finds_the_diver_under_water() {
    let (mut game, _) = under_water();
    game.pile.clear();
    load_die(&mut game, &[1, 6, 6, 6]);
    let events = end_round(&mut game);
    assert!(events.contains(&Event::Taken { seat: 0 }));
}

#[test]
fn a_dive_does_not_dodge_the_check_of_an_exertion() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Basin);
    game.explorers[0].pos = EAST;
    act(&mut game, Action::Exert);
    load_die(&mut game, &[1]);
    act(&mut game, Action::Dive);
    assert_eq!(game.explorers[0].breath, 2);
    assert_eq!(game.explorers[0].status, Status::Diving);
}

#[test]
fn the_game_goes_on_while_the_diver_is_under_water() {
    let mut game = only(&[Role::Diver]);
    add(&mut game, EAST, Feature::Basin);
    game.explorers[0].pos = EAST;
    act(&mut game, Action::Dive);
    assert_eq!(game.outcome, None);
    assert_eq!(game.turn.round, 1, "those outside still have their turn");
    while game.turn.round == 1 {
        act(&mut game, Action::EndTurn);
    }
    while game.turn.seat != 0 {
        act(&mut game, Action::EndTurn);
    }
    act(&mut game, Action::Surface { at: EAST });
    assert_eq!(game.outcome, None);
}

#[test]
fn surfacing_next_to_a_prowler_is_flagged() {
    let (mut game, far) = under_water();
    while game.turn.seat != 0 {
        act(&mut game, Action::EndTurn);
    }
    add_prowler(&mut game, far);
    let options = game.options();
    assert_eq!(
        options.iter().map(|o| o.risk).collect::<Vec<_>>(),
        [None, Some(Risk::ProwlerAhead)]
    );
    act(&mut game, Action::Surface { at: far });
    assert_eq!(game.explorers[0].status, Status::Down);
}

#[test]
fn exploring_goes_through_a_squeeze_for_free() {
    let mut game = game(&[Role::Diver]);
    game.stack[0] = Room::new(Feature::Squeeze, &[0, 2]);
    act(&mut game, Action::Explore);
    place(&mut game, EAST);
    assert_eq!(game.current().pos, EAST);
    assert_eq!(game.turn.actions, 1);
    act(&mut game, Action::Move { to: LIFT });
    assert_eq!(cost(&game, Action::Squeeze { to: EAST }), 2);
}

#[test]
fn rubble_can_be_left_but_not_entered_until_it_is_cleared() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Fault);
    game.tile_mut(EAST).rubble = true;
    let enter = Action::Move { to: EAST };
    assert_eq!(blocked(&game, enter), Some(Block::Rubble));
    act(&mut game, Action::Clear { at: EAST });
    game.turn.actions = 1;
    act(&mut game, enter);
    game.tile_mut(EAST).rubble = true;
    game.turn.actions = 2;
    assert_eq!(cost(&game, Action::Clear { at: EAST }), 2, "from inside");
    act(&mut game, Action::Move { to: LIFT });
}

#[test]
fn the_geologist_clears_for_one_action_even_behind_a_wall() {
    for (role, expected) in [(Role::Geologist, Some((1, None))), (Role::Diver, None)] {
        let mut game = game(&[role]);
        let walled = Room::new(Feature::Fault, &[0, 1]);
        game.tiles.push(Tile::new(EAST, walled, 0));
        game.tile_mut(EAST).rubble = true;
        assert_eq!(listed(&game, Action::Clear { at: EAST }), expected);
    }
}

/// Somebody who has just walked into the corridor at `EAST`, by the side of `from`.
fn inside(feature: Feature, from: Cell) -> Game {
    let mut game = game(&[Role::Diver]);
    add_straight(&mut game, EAST, feature);
    add(&mut game, FAR_EAST, Feature::Gallery);
    game.explorers[0].pos = from;
    act(&mut game, Action::Move { to: EAST });
    game.turn.actions = 2;
    game
}

#[test]
fn a_ledge_is_entered_from_both_sides_but_crossed_only_with_a_rope() {
    for (from, across) in [(LIFT, FAR_EAST), (FAR_EAST, LIFT)] {
        let mut game = inside(Feature::Ledge, from);
        assert_eq!(blocked(&game, Action::Move { to: from }), None);
        let cross = Action::Move { to: across };
        assert_eq!(blocked(&game, cross), Some(Block::NoRope));
        load_die(&mut game, &[3]);
        act(&mut game, Action::Rope);
        game.turn.actions = 2;
        assert_eq!(blocked(&game, cross), Some(Block::NoRope), "a failed check");
        load_die(&mut game, &[4]);
        act(&mut game, Action::Rope);
        game.turn.actions = 1;
        assert_eq!(blocked(&game, Action::Rope), Some(Block::AlreadyRoped));
        act(&mut game, cross);
        assert_eq!(game.current().pos, across);
    }
}

#[test]
fn the_climber_sets_a_rope_for_one_action_without_a_check() {
    let mut game = game(&[Role::Climber]);
    add_straight(&mut game, EAST, Feature::Ledge);
    act(&mut game, Action::Move { to: EAST });
    let rope = game
        .options()
        .into_iter()
        .find(|o| o.action == Action::Rope);
    assert_eq!(
        rope.map(|o| (o.cost, o.blocked, o.check)),
        Some((1, None, None))
    );
    assert_eq!(act(&mut game, Action::Rope), [Event::Roped { at: EAST }]);
}

#[test]
fn a_slide_goes_down_freely_and_up_only_with_a_rope() {
    let (up, down) = (Action::Move { to: LIFT }, Action::Move { to: FAR_EAST });
    // Whoever steps in from the top is at the bottom already: they cannot go back either.
    for from in [LIFT, FAR_EAST] {
        let mut game = inside(Feature::Slide, from);
        assert_eq!(blocked(&game, down), None);
        assert_eq!(blocked(&game, up), Some(Block::NoRope));
        game.tile_mut(EAST).roped = true;
        act(&mut game, up);
    }
}

#[test]
fn nobody_runs_or_draws_across_a_ledge() {
    let mut game = inside(Feature::Ledge, LIFT);
    game.tiles.retain(|tile| tile.pos != FAR_EAST);
    assert_eq!(blocked(&game, Action::Explore), Some(Block::NoRope));
    assert_eq!(blocked(&game, Action::Reveal), Some(Block::NoRope));
    let mut game = self::game(&[Role::Diver]);
    corridor(&mut game, 3);
    game.tile_mut(FAR_EAST).feature = Feature::Ledge;
    game.tile_mut(FAR_EAST).slope = Some(0);
    assert_eq!(
        listed(
            &game,
            Action::Run {
                to: Cell::new(3, 0)
            }
        ),
        None
    );
}

#[test]
fn a_rope_is_only_for_ledges_and_slides() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Gallery);
    act(&mut game, Action::Move { to: EAST });
    assert_eq!(listed(&game, Action::Rope), None);
}

#[test]
fn ledges_and_slides_go_away_from_whoever_places_them() {
    for feature in [Feature::Ledge, Feature::Slide] {
        let mut game = game(&[Role::Diver]);
        game.stack[0] = Room::new(feature, &[0, 2]);
        act(&mut game, Action::Reveal);
        let offer = game.pending.as_ref().unwrap().offers[0].clone();
        assert_eq!(offer.spots.len(), 4);
        for (spot, dir) in offer.spots.iter().zip(0..) {
            assert_eq!(spot.at, LIFT.neighbour(dir));
            assert_eq!(spot.rotations.len(), 1);
            let tile = Tile::new(spot.at, offer.room, spot.rotations[0]);
            assert_eq!(tile.slope, Some(dir));
        }
    }
}

#[test]
fn rough_ground_takes_a_check_or_a_breath() {
    for (die, left) in [(3, 2), (4, 3)] {
        let mut game = game(&[Role::Diver]);
        add(&mut game, EAST, Feature::Rough);
        game.explorers[1].pos = Cell::new(-5, 0);
        load_die(&mut game, &[die]);
        act(&mut game, Action::Move { to: EAST });
        assert_eq!(game.explorers[0].breath, left);
        act(&mut game, Action::Move { to: LIFT });
        assert_eq!(game.explorers[0].breath, left, "leaving is free");
    }
}

// ---- Dangers

#[test]
fn a_tremor_tests_everybody_on_their_feet() {
    let mut game = game(&[Role::Diver, Role::Medic, Role::Engineer, Role::Climber]);
    game.hurt(3, 3, Cause::CaveIn, &mut Vec::new());
    load_die(&mut game, &[3, 4, 1]);
    end_round_on(&mut game, Echo::Tremor, false);
    assert_eq!(breath(&game), [2, 3, 2, 0]);
}

#[test]
fn a_danger_marked_twice_strikes_twice() {
    let mut game = game(&[Role::Diver, Role::Medic, Role::Engineer, Role::Climber]);
    load_die(&mut game, &[1, 4, 1, 4, 1, 4, 4, 1]);
    end_round_on(&mut game, Echo::Tremor, true);
    assert_eq!(breath(&game), [1, 3, 2, 2]);
}

#[test]
fn the_leader_passes_their_own_checks_on_a_three_and_nobody_else_does() {
    let mut game = game(&[Role::Leader, Role::Medic, Role::Engineer, Role::Climber]);
    load_die(&mut game, &[3, 3, 4, 2]);
    end_round_on(&mut game, Echo::Tremor, false);
    assert_eq!(breath(&game), [3, 2, 3, 2]);
}

#[test]
fn a_flood_fills_every_basin_and_stays() {
    let mut game = game(&[Role::Engineer, Role::Diver]);
    add(&mut game, EAST, Feature::Basin);
    add(&mut game, SOUTH, Feature::Basin);
    game.explorers[0].pos = EAST;
    game.explorers[1].pos = EAST;
    let events = end_round_on(&mut game, Echo::Flood, false);
    let floods = |events: &[Event]| {
        let flooded = |e: &&Event| matches!(e, Event::Flooded { .. });
        events.iter().filter(flooded).count()
    };
    assert_eq!(floods(&events), 2);
    assert_eq!(breath(&game), [2, 3, 3, 3], "the diver is at home in water");
    let events = end_round_on(&mut game, Echo::Flood, false);
    assert_eq!(floods(&events), 0);
    assert_eq!(breath(&game), [1, 3, 3, 3]);
    end_round_on(&mut game, Echo::CaveIn, false);
    assert!(game.tile(EAST).unwrap().flooded && game.tile(SOUTH).unwrap().flooded);
}

#[test]
fn spores_hurt_at_once_and_whoever_walks_in_until_the_next_card() {
    let mut game = game(&[Role::Diver, Role::Scout, Role::Engineer, Role::Medic]);
    add(&mut game, EAST, Feature::Spores);
    for seat in [0, 1] {
        game.explorers[seat].pos = EAST;
    }
    end_round_on(&mut game, Echo::Spores, false);
    assert_eq!(breath(&game), [1, 1, 3, 3]);
    act(&mut game, Action::EndTurn);
    let walk = Action::Move { to: EAST };
    let risk = game.options().into_iter().find(|o| o.action == walk);
    assert_eq!(risk.unwrap().risk, Some(Risk::SporesAhead));
    act(&mut game, walk);
    assert_eq!(game.explorers[2].breath, 1);
    act(&mut game, Action::EndTurn);
    game.stack[0] = Room::new(Feature::Spores, &[0, 2]);
    act(&mut game, Action::Explore);
    place(&mut game, SOUTH);
    assert_eq!(game.explorers[3].breath, 1, "a new room is no better");
    end_round_on(&mut game, Echo::Flood, false);
    assert!(!game.view().spores);
}

#[test]
fn a_cave_in_takes_the_faults_of_the_die_and_three_breaths() {
    let mut game = game(&[Role::Diver]);
    for (pos, faces) in [(EAST, [1, 2]), (SOUTH, [3, 4])] {
        add(&mut game, pos, Feature::Fault);
        game.tile_mut(pos).breaks = Some(faces);
    }
    game.explorers[0].pos = EAST;
    game.explorers[1].pos = SOUTH;
    load_die(&mut game, &[2]);
    let events = end_round_on(&mut game, Echo::CaveIn, false);
    assert!(events.contains(&Event::Rumbled { die: 2 }));
    assert_eq!(breath(&game), [0, 3, 3, 3]);
    assert!(game.tile(EAST).unwrap().rubble && !game.tile(SOUTH).unwrap().rubble);
}

#[test]
fn a_room_that_has_already_fallen_does_not_fall_again() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Fault);
    game.tile_mut(EAST).breaks = Some([1, 2]);
    game.tile_mut(EAST).rubble = true;
    game.explorers[0].pos = EAST;
    load_die(&mut game, &[2, 2]);
    end_round_on(&mut game, Echo::CaveIn, true);
    assert_eq!(breath(&game), [3; 4]);
}

// ---- Prowlers

#[test]
fn a_prowler_comes_out_of_the_free_den_closest_to_somebody() {
    let mut game = only(&[Role::Diver]);
    corridor(&mut game, 6);
    for x in [4, 6] {
        game.tile_mut(Cell::new(x, 0)).feature = Feature::Den;
    }
    end_round_on(&mut game, Echo::Prowl, false);
    let places = |game: &Game| game.prowlers.iter().map(|p| p.pos.x).collect::<Vec<_>>();
    assert_eq!(places(&game), [4]);
    game.prowlers[0].pos = Cell::new(5, 0);
    end_round_on(&mut game, Echo::Prowl, false);
    assert_eq!(
        places(&game),
        [3, 4],
        "a step to hunt, one for the card, then a new one"
    );
}

#[test]
fn a_double_prowl_moves_them_twice_then_brings_two() {
    let mut game = only(&[Role::Diver]);
    corridor(&mut game, 7);
    for x in [6, 7] {
        game.tile_mut(Cell::new(x, 0)).feature = Feature::Den;
    }
    add_prowler(&mut game, Cell::new(5, 0));
    end_round_on(&mut game, Echo::Prowl, true);
    let places: Vec<i32> = game.prowlers.iter().map(|p| p.pos.x).collect();
    assert_eq!(places, [2, 6, 7]);
}

#[test]
fn there_are_never_more_than_three_prowlers() {
    let mut game = only(&[Role::Diver]);
    corridor(&mut game, 7);
    game.tile_mut(Cell::new(7, 0)).feature = Feature::Den;
    for x in [6, 6, 6] {
        add_prowler(&mut game, Cell::new(x, 0));
    }
    end_round_on(&mut game, Echo::Prowl, true);
    assert_eq!(game.prowlers.len(), 3);
}

#[test]
fn prowlers_smell_seven_rooms_away_and_leave_beyond() {
    for (length, stays) in [(7, true), (8, false)] {
        let mut game = only(&[Role::Diver]);
        let end = corridor(&mut game, length);
        game.tile_mut(end).feature = Feature::Den;
        assert_eq!(
            game.path_to_prey(end).map(|path| path.len()),
            stays.then_some(7)
        );
        let id = add_prowler(&mut game, end);
        let events = end_round_on(&mut game, Echo::Prowl, false);
        assert_eq!(events.contains(&Event::ProwlerLeft { id }), !stays);
        let spawned = events
            .iter()
            .any(|e| matches!(e, Event::ProwlerSpawned { .. }));
        assert_eq!(spawned, stays);
    }
}

#[test]
fn nothing_but_walls_stops_a_prowler() {
    let mut game = only(&[Role::Diver]);
    let end = corridor(&mut game, 6);
    game.tile_mut(Cell::new(5, 0)).flooded = true;
    game.tile_mut(Cell::new(4, 0)).rubble = true;
    for (x, feature) in [
        (3, Feature::Squeeze),
        (2, Feature::Ledge),
        (1, Feature::Slide),
    ] {
        let tile = game.tile_mut(Cell::new(x, 0));
        tile.feature = feature;
        tile.slope = Some(0);
    }
    assert_eq!(game.path_to_prey(end).unwrap().len(), 6);
    game.tile_mut(EAST).openings = crate::tile::Openings::of(&[0]);
    assert_eq!(game.path_to_prey(end), None);
}

#[test]
fn a_prowler_hunts_the_closest_then_the_lowest_rank() {
    let mut game = only(&[Role::Medic, Role::Diver]);
    corridor(&mut game, 5);
    let middle = Cell::new(3, 0);
    game.explorers[0].pos = Cell::new(5, 0);
    game.explorers[1].pos = EAST;
    let goes_to = |game: &Game| game.path_to_prey(middle).unwrap().last().copied();
    assert_eq!(
        goes_to(&game),
        Some(EAST),
        "as close, and the diver ranks lower"
    );
    game.explorers[0].pos = Cell::new(4, 0);
    assert_eq!(goes_to(&game), Some(Cell::new(4, 0)));
}

#[test]
fn a_prowler_ignores_the_hidden_the_fallen_and_those_outside() {
    let prepare: [fn(&mut Game); 3] = [
        |game| game.explorers[0].hidden = true,
        |game| game.hurt(0, 3, Cause::CaveIn, &mut Vec::new()),
        |game| game.tile_mut(EAST).feature = Feature::Skylight,
    ];
    for out_of_reach in prepare {
        let mut game = only(&[Role::Diver]);
        corridor(&mut game, 3);
        game.explorers[0].pos = EAST;
        assert!(game.path_to_prey(FAR_EAST).is_some());
        out_of_reach(&mut game);
        assert_eq!(game.path_to_prey(FAR_EAST), None);
    }
}

#[test]
fn whoever_shares_a_room_with_a_prowler_falls() {
    let mut game = game(&[Role::Diver, Role::Medic]);
    corridor(&mut game, 2);
    game.explorers[0].pos = EAST;
    game.explorers[1].pos = EAST;
    add_prowler(&mut game, FAR_EAST);
    end_round_on(&mut game, Echo::Flood, false);
    assert_eq!(breath(&game), [0, 0, 3, 3]);
    assert_eq!(game.explorers[0].status, Status::Down);
}

#[test]
fn walking_into_a_prowler_is_flagged_and_ends_the_turn() {
    let mut game = game(&[Role::Diver]);
    corridor(&mut game, 1);
    add_prowler(&mut game, EAST);
    let walk = Action::Move { to: EAST };
    let option = game.options().into_iter().find(|o| o.action == walk);
    assert_eq!(option.unwrap().risk, Some(Risk::ProwlerAhead));
    act(&mut game, walk);
    assert_eq!(game.explorers[0].status, Status::Down);
    assert_eq!(game.turn.seat, 1);
}

#[test]
fn the_bodyguard_drives_a_prowler_next_door_away() {
    let mut game = only(&[Role::Bodyguard]);
    corridor(&mut game, 2);
    let far = add_prowler(&mut game, FAR_EAST);
    // Behind a wall: next door all the same.
    game.tiles
        .push(Tile::new(SOUTH, Room::new(Feature::Den, &[1]), 0));
    let near = add_prowler(&mut game, SOUTH);
    let repel = |prowler| Action::Repel { prowler };
    assert_eq!(listed(&game, repel(far)), None, "too far");
    assert_eq!(cost(&game, repel(near)), 1);
    let events = act(&mut game, repel(near));
    assert_eq!(
        events,
        [Event::ProwlerRepelled {
            id: near,
            at: SOUTH
        }]
    );
    assert_eq!(
        game.prowlers.iter().map(|p| p.id).collect::<Vec<_>>(),
        [far]
    );
    let mut game = self::game(&[Role::Medic]);
    add(&mut game, EAST, Feature::Gallery);
    let near = add_prowler(&mut game, EAST);
    assert_eq!(listed(&game, repel(near)), None, "nobody else does");
}

#[test]
fn prowlers_neither_hunt_nor_hurt_the_scout() {
    let mut game = only(&[Role::Scout, Role::Medic]);
    corridor(&mut game, 5);
    let middle = Cell::new(3, 0);
    game.explorers[0].pos = FAR_EAST;
    game.explorers[1].pos = Cell::new(5, 0);
    let goes_to = |game: &Game| Some(*game.path_to_prey(middle)?.last().unwrap());
    assert_eq!(goes_to(&game), Some(Cell::new(5, 0)), "past the scout");
    game.explorers[1].pos = OUTSIDE;
    assert_eq!(goes_to(&game), None);
    add_prowler(&mut game, middle);
    let walk = Action::Move { to: middle };
    let option = game.options().into_iter().find(|o| o.action == walk);
    assert_eq!(option.unwrap().risk, None);
    act(&mut game, walk);
    assert_eq!((game.explorers[0].breath, game.turn.seat), (3, 0));
}

// ---- The bodyguard's shelter

#[test]
fn the_others_in_the_room_of_the_bodyguard_lose_no_breath_to_the_pit() {
    for (echo, left) in [
        (Echo::Tremor, 4),
        (Echo::Flood, 4),
        (Echo::Spores, 3),
        (Echo::CaveIn, 2),
    ] {
        for shelters in [true, false] {
            let mut game = game(&[Role::Bodyguard, Role::Medic, Role::Scout, Role::Climber]);
            add(&mut game, EAST, Feature::Basin);
            for explorer in &mut game.explorers[..2] {
                explorer.pos = EAST;
            }
            let room = game.tile_mut(EAST);
            match echo {
                Echo::Spores => room.feature = Feature::Spores,
                Echo::CaveIn => room.breaks = Some([1, 2]),
                _ => {}
            }
            if !shelters {
                game.explorers[0].status = Status::Down;
            }
            load_die(&mut game, &[1, 1, 1, 1]);
            end_round_on(&mut game, echo, false);
            let kept = if shelters { 3 } else { 3 - (5 - left) };
            assert_eq!(game.explorers[1].breath, kept, "{echo:?}, {shelters}");
            if shelters {
                assert_eq!(game.explorers[0].breath, left, "{echo:?}: not themself");
            }
        }
    }
}

#[test]
fn nobody_rolls_for_what_cannot_hurt_them() {
    let mut game = game(&[Role::Bodyguard, Role::Medic, Role::Scout, Role::Climber]);
    let events = end_round_on(&mut game, Echo::Tremor, false);
    let rolls = events.iter().filter(|e| matches!(e, Event::Rolled { .. }));
    assert_eq!(rolls.count(), 1, "all in the lift: only the bodyguard");
}

#[test]
fn the_bodyguard_shelters_whoever_walks_into_the_spores_but_not_from_a_prowler() {
    let mut game = game(&[Role::Medic, Role::Bodyguard]);
    add(&mut game, EAST, Feature::Spores);
    game.spores = true;
    game.explorers[1].pos = EAST;
    let walk = Action::Move { to: EAST };
    let risk = |game: &Game| {
        let option = game.options().into_iter().find(|o| o.action == walk);
        option.unwrap().risk
    };
    assert_eq!(risk(&game), None);
    add_prowler(&mut game, EAST);
    assert_eq!(risk(&game), Some(Risk::ProwlerAhead));
    act(&mut game, walk);
    assert_eq!(game.explorers[0].breath, 0);
}

// ---- The leader's order

/// The leader in the lift with two actions, and a medic at the end of a corridor of three rooms.
fn leading() -> Game {
    let mut game = game(&[Role::Leader, Role::Medic, Role::Engineer, Role::Scout]);
    let end = corridor(&mut game, 3);
    game.explorers[1].pos = end;
    game
}

#[test]
fn the_leader_lets_somebody_else_play_one_action_at_once() {
    let mut game = leading();
    let order = Action::Order { seat: 1 };
    assert_eq!(cost(&game, order), 1);
    assert_eq!(act(&mut game, order), [Event::Ordered { seat: 1 }]);
    assert_eq!((game.turn.seat, game.active_player()), (0, 1));
    let refused = Err(RuleError::Blocked(Block::NotYourTurn));
    assert_eq!(game.apply(0, Action::EndTurn), refused);
    assert_eq!(blocked(&game, Action::Hide), Some(Block::NotEnoughActions));
    for never in [Action::Exert, Action::EndTurn] {
        assert_eq!(listed(&game, never), None, "{never:?}");
    }
    act(&mut game, Action::Sprint { to: EAST });
    assert_eq!(game.explorers[1].pos, EAST);
    assert_eq!((game.active_player(), game.turn.actions), (0, 1));
    assert_eq!(blocked(&game, order), Some(Block::AlreadyOrdered));
    act(&mut game, Action::EndTurn);
    assert_eq!(
        (game.turn.seat, game.turn.actions),
        (1, 2),
        "their own turn is whole"
    );
}

#[test]
fn an_order_covers_the_room_it_makes_somebody_draw() {
    let mut game = leading();
    act(&mut game, Action::Order { seat: 2 });
    act(&mut game, Action::Explore);
    assert_eq!(game.active_player(), 2);
    let at = spots(&game)[0];
    place(&mut game, at);
    assert_eq!((game.explorers[2].pos, game.explorers[0].pos), (at, LIFT));
    assert_eq!((game.active_player(), game.turn.actions), (0, 1));
}

#[test]
fn an_order_can_be_declined_or_end_badly_without_costing_the_leader_their_turn() {
    let mut game = leading();
    act(&mut game, Action::Order { seat: 1 });
    let events = act(&mut game, Action::Decline);
    assert_eq!(events, [Event::OrderOver { seat: 1 }]);
    assert_eq!((game.active_player(), game.turn.actions), (0, 1));
    let mut game = leading();
    act(&mut game, Action::Order { seat: 1 });
    add_prowler(&mut game, FAR_EAST);
    act(&mut game, Action::Move { to: FAR_EAST });
    assert_eq!(game.explorers[1].status, Status::Down);
    assert_eq!((game.active_player(), game.turn.actions), (0, 1));
}

#[test]
fn the_leader_only_orders_those_who_can_act_in_the_pit() {
    let mut game = leading();
    game.explorers[1].status = Status::Down;
    game.explorers[2].status = Status::Diving;
    add(&mut game, OUTSIDE, Feature::Skylight);
    game.explorers[3].pos = OUTSIDE;
    for seat in 0..4 {
        assert_eq!(listed(&game, Action::Order { seat }), None, "{seat}");
    }
    let game = self::game(&[Role::Medic]);
    assert_eq!(listed(&game, Action::Order { seat: 1 }), None);
}

// ---- Charges

#[test]
fn a_charge_opens_a_wall_on_both_sides_for_good() {
    let mut game = game(&[Role::Engineer]);
    let walled = Room::new(Feature::Gallery, &[0]);
    game.tiles.push(Tile::new(EAST, walled, 0));
    assert_eq!(listed(&game, Action::Move { to: EAST }), None);
    assert_eq!(cost(&game, Action::Blast { side: 0 }), 2);
    act(&mut game, Action::Blast { side: 0 });
    assert_eq!(game.view().charges, 2);
    game.turn.actions = 2;
    act(&mut game, Action::Move { to: EAST });
    assert_eq!(cost(&game, Action::Move { to: LIFT }), 1);
    // A wall that leads nowhere yet gives one more way to explore.
    game.turn.actions = 2;
    act(&mut game, Action::Blast { side: 1 });
    game.turn.actions = 1;
    act(&mut game, Action::Reveal);
    assert!(spots(&game).contains(&Cell::new(1, 1)));
}

#[test]
fn a_charge_brings_faults_down_and_the_engineer_loses_one_breath_to_it() {
    let mut game = game(&[Role::Engineer, Role::Medic, Role::Scout, Role::Climber]);
    for (pos, faces) in [(EAST, [1, 2]), (SOUTH, [3, 4])] {
        game.tiles
            .push(Tile::new(pos, Room::new(Feature::Fault, &[0, 1, 3]), 0));
        game.tile_mut(pos).breaks = Some(faces);
    }
    game.explorers[0].pos = EAST;
    game.explorers[1].pos = EAST;
    game.explorers[2].pos = SOUTH;
    load_die(&mut game, &[2]);
    let blast = Action::Blast { side: 2 };
    let option = game.options().into_iter().find(|o| o.action == blast);
    assert_eq!(option.unwrap().risk, Some(Risk::CaveIn));
    let events = act(&mut game, blast);
    assert_eq!(events[0], Event::Blasted { at: EAST, side: 2 });
    assert_eq!(events[1], Event::Rumbled { die: 2 });
    assert_eq!(breath(&game), [2, 0, 3, 3]);
    assert!(game.tile(EAST).unwrap().rubble && !game.tile(SOUTH).unwrap().rubble);
    assert_eq!(game.turn.seat, 0);
}

#[test]
fn only_the_engineer_has_charges_and_only_three() {
    let charges = |roles: &[Role]| game(roles).view().charges;
    assert_eq!(charges(&[Role::Engineer]), 3);
    assert_eq!(
        charges(&[Role::Diver, Role::Medic, Role::Geologist, Role::Climber]),
        0
    );
    let mut game = game(&[Role::Engineer]);
    game.tiles[0].openings = crate::tile::Openings::of(&[1, 2, 3]);
    game.charges = 0;
    let blast = Action::Blast { side: 0 };
    assert_eq!(blocked(&game, blast), Some(Block::NoChargeLeft));
    game.charges = 1;
    game.turn.seat = 1;
    assert_eq!(listed(&game, blast), None);
}

// ---- The dark, and the end

#[test]
fn the_pile_gives_less_time_to_larger_teams_and_harder_games() {
    let cards = [
        (Difficulty::Calm, [22, 19, 17]),
        (Difficulty::Steady, [20, 17, 15]),
        (Difficulty::Ruthless, [18, 15, 13]),
    ];
    for (difficulty, sizes) in cards {
        for (team, expected) in (4..).zip(sizes) {
            let game = Game::new(&seats(&Role::ALL[..team]), difficulty, 3).unwrap();
            assert_eq!(game.view().cards_left, expected);
            let twice = game.pile.iter().any(|card| card.twice);
            assert!(!twice || difficulty != Difficulty::Calm);
        }
    }
}

#[test]
fn harder_games_hold_dangers_that_strike_twice() {
    for difficulty in [Difficulty::Steady, Difficulty::Ruthless] {
        let doubles = |seed| {
            let game = Game::new(&seats(&Role::ALL[..4]), difficulty, seed).unwrap();
            game.pile.iter().filter(|card| card.twice).count()
        };
        assert!((0..50).map(doubles).sum::<usize>() > 100);
    }
}

#[test]
fn once_the_pile_is_empty_every_round_may_take_somebody() {
    let mut game = game(&[Role::Diver, Role::Medic, Role::Engineer, Role::Climber]);
    add(&mut game, EAST, Feature::Skylight);
    game.explorers[3].pos = EAST;
    game.hurt(1, 3, Cause::CaveIn, &mut Vec::new());
    game.pile.clear();
    load_die(&mut game, &[4, 3, 5]);
    let events = end_round(&mut game);
    let dark = Card {
        echo: Echo::Dark,
        twice: false,
    };
    assert!(events.contains(&Event::EchoDrawn { card: dark }));
    assert!(
        events.contains(&Event::Taken { seat: 1 }),
        "on the ground or not"
    );
    assert_eq!(breath(&game)[0], 3, "a check, not a breath");
    load_die(&mut game, &[1, 1]);
    let events = end_round(&mut game);
    assert!(events.contains(&Event::EchoDrawn { card: dark }));
    let (out, lost) = (vec![3], vec![0, 1, 2]);
    assert_eq!(game.outcome, Some(Outcome::Defeat { out, lost }));
}

#[test]
fn a_taken_explorer_cannot_be_healed_any_more() {
    let mut game = game(&[Role::Diver]);
    game.explorers[1].status = Status::Taken;
    game.explorers[1].breath = 1;
    assert_eq!(listed(&game, Action::Heal { seat: 1 }), None);
}

#[test]
fn nothing_hurts_on_the_way_out() {
    let mut game = game(&[Role::Diver]);
    add(&mut game, EAST, Feature::Skylight);
    game.explorers[0].pos = EAST;
    act(&mut game, Action::Exert);
    load_die(&mut game, &[1, 1, 1]);
    end_round_on(&mut game, Echo::Tremor, false);
    assert_eq!(game.explorers[0].breath, 3);
    assert_eq!(breath(&game)[1..], [2, 2, 2]);
}

#[test]
fn the_medal_counts_those_left_behind() {
    let medal = |left: usize| {
        let mut game = game(&[Role::Diver]);
        add(&mut game, EAST, Feature::Skylight);
        for (index, explorer) in game.explorers.iter_mut().enumerate().skip(1) {
            explorer.pos = EAST;
            if index <= left {
                explorer.pos = LIFT;
                explorer.status = Status::Down;
            }
        }
        act(&mut game, Action::Move { to: EAST });
        match game.outcome.expect("nobody left to play") {
            Outcome::Victory { medal, lost, .. } => (Some(medal), lost.len()),
            Outcome::Defeat { lost, .. } => (None, lost.len()),
        }
    };
    assert_eq!(medal(0), (Some(Medal::Gold), 0));
    assert_eq!(medal(1), (Some(Medal::Silver), 1));
    assert_eq!(medal(2), (Some(Medal::Bronze), 2));
    assert_eq!(medal(3), (None, 3));
}

#[test]
fn the_game_goes_on_while_somebody_stands_in_the_pit() {
    let mut game = only(&[Role::Diver, Role::Medic]);
    game.hurt(0, 3, Cause::CaveIn, &mut Vec::new());
    act(&mut game, Action::EndTurn);
    assert_eq!(game.outcome, None);
    while game.turn.seat != 1 {
        act(&mut game, Action::EndTurn);
    }
    add_prowler(&mut game, EAST);
    add(&mut game, EAST, Feature::Gallery);
    act(&mut game, Action::Move { to: EAST });
    let bronze = Outcome::Victory {
        medal: Medal::Bronze,
        out: vec![2, 3],
        lost: vec![0, 1],
    };
    assert_eq!(game.outcome, Some(bronze));
    assert_eq!(
        game.apply(1, Action::EndTurn),
        Err(RuleError::Blocked(Block::GameOver))
    );
}

// ---- The advice

fn advised(game: &Game) -> (Action, crate::AdviceReason) {
    let advice = game.advice().expect("a running game has advice");
    (advice.action, advice.reason)
}

#[test]
fn the_advice_helps_somebody_on_the_ground_first() {
    let mut game = game(&[Role::Diver]);
    corridor(&mut game, 2);
    game.hurt(1, 3, Cause::CaveIn, &mut Vec::new());
    let heal = (Action::Heal { seat: 1 }, crate::AdviceReason::HealAlly);
    assert_eq!(advised(&game), heal);
    for explorer in &mut game.explorers[1..] {
        explorer.pos = FAR_EAST;
        explorer.status = Status::Down;
        explorer.breath = 0;
    }
    let walk = (Action::Move { to: EAST }, crate::AdviceReason::ReachAlly);
    assert_eq!(advised(&game), walk);
}

#[test]
fn the_advice_never_waits_next_to_a_prowler() {
    let mut game = only(&[Role::Diver]);
    corridor(&mut game, 2);
    game.tile_mut(EAST).openings = crate::tile::Openings::of(&[0]);
    game.explorers[0].pos = EAST;
    add_prowler(&mut game, FAR_EAST);
    let hide = (Action::Hide, crate::AdviceReason::Hide);
    assert_eq!(advised(&game), hide, "nowhere to go");
    game.tile_mut(EAST).openings = crate::tile::Openings::of(&[0, 2]);
    let (action, _) = advised(&game);
    assert!(matches!(action, Action::Move { .. }), "{action:?}");
}

#[test]
fn the_advice_heads_for_the_way_out_and_pushes_for_the_last_step() {
    let mut game = game(&[Role::Diver]);
    corridor(&mut game, 3);
    add(&mut game, Cell::new(4, 0), Feature::Skylight);
    let run = Action::Run {
        to: Cell::new(3, 0),
    };
    assert_eq!(advised(&game), (run, crate::AdviceReason::ReachSkylight));
    game.explorers[0].pos = EAST;
    assert_eq!(
        advised(&game).0,
        Action::Run {
            to: Cell::new(4, 0)
        }
    );
    game.turn.actions = 1;
    game.explorers[0].pos = FAR_EAST;
    assert_eq!(advised(&game), (Action::Exert, crate::AdviceReason::PushOn));
}

#[test]
fn the_advice_puts_the_talent_of_each_class_to_use() {
    use crate::AdviceReason as Reason;
    // The leader calls back somebody who has played already, before the prowler gets there.
    let mut game = game(&[Role::Medic, Role::Leader]);
    corridor(&mut game, 6);
    game.explorers[0].pos = Cell::new(3, 0);
    add_prowler(&mut game, Cell::new(4, 0));
    act(&mut game, Action::EndTurn);
    let order = (Action::Order { seat: 0 }, Reason::GiveOrder);
    assert_eq!(advised(&game), order);

    let mut game = only(&[Role::Bodyguard]);
    corridor(&mut game, 2);
    let prowler = add_prowler(&mut game, EAST);
    let repel = (Action::Repel { prowler }, Reason::RepelProwler);
    assert_eq!(advised(&game), repel);

    let mut game = self::game(&[Role::Diver]);
    corridor(&mut game, 9);
    for x in [0, 8] {
        game.tile_mut(Cell::new(x, 0)).feature = Feature::Basin;
    }
    game.tile_mut(LIFT).openings = crate::tile::Openings::of(&[0]);
    add(&mut game, Cell::new(10, 0), Feature::Skylight);
    assert_eq!(advised(&game), (Action::Dive, Reason::Dive));
    act(&mut game, Action::Dive);
    while game.turn.seat != 0 {
        act(&mut game, Action::EndTurn);
    }
    let near = Cell::new(8, 0);
    assert_eq!(
        advised(&game),
        (Action::Surface { at: near }, Reason::Surface)
    );

    let mut game = self::game(&[Role::Scout]);
    game.stack[0] = Room::new(Feature::Den, &[0, 2]);
    act(&mut game, Action::Reveal);
    assert_eq!(advised(&game), (Action::Redraw, Reason::DrawAgain));
}

#[test]
fn nobody_is_hurt_on_the_way_out_not_even_by_a_prowler() {
    let mut game = game(&[Role::Climber]);
    add(&mut game, EAST, Feature::Skylight);
    add_prowler(&mut game, EAST);
    act(&mut game, Action::Move { to: EAST });
    assert_eq!(game.explorers[0].pos, EAST);
    assert_eq!(breath(&game), [3, 3, 3, 3]);
}

// ---- What the players see

#[test]
fn threats_show_where_a_prowler_goes_and_what_a_card_would_do() {
    let mut game = game(&[Role::Engineer, Role::Diver]);
    corridor(&mut game, 5);
    game.tile_mut(EAST).feature = Feature::Basin;
    game.explorers[0].pos = EAST;
    game.explorers[1].pos = Cell::new(2, 0);
    game.tile_mut(Cell::new(2, 0)).feature = Feature::Basin;
    let prowler = add_prowler(&mut game, Cell::new(5, 0));
    let threats = |game: &Game| -> Vec<(i32, Echo, bool)> {
        let plain = |t: crate::Threat| (t.at.x, t.echo, t.certain);
        game.threats().into_iter().map(plain).collect()
    };
    let hunt = (4, Echo::Prowl, true);
    let flood = (1, Echo::Flood, false);
    assert_eq!(
        threats(&game),
        [hunt, flood],
        "water does not scare the diver"
    );
    game.prowlers.retain(|p| p.id != prowler);
    assert_eq!(threats(&game), [flood]);
}

#[test]
fn the_exits_shown_are_those_that_can_be_taken() {
    let mut game = only(&[Role::Engineer]);
    add_straight(&mut game, EAST, Feature::Ledge);
    act(&mut game, Action::Move { to: EAST });
    assert_eq!(game.view().exits, [], "the ledge is in the way");
    game.turn.actions = 2;
    act(&mut game, Action::Blast { side: 1 });
    assert_eq!(game.view().exits, [Cell::new(1, 1)]);
}

#[test]
fn threats_name_those_they_would_strike() {
    let mut game = game(&[Role::Engineer, Role::Diver, Role::Climber]);
    corridor(&mut game, 5);
    game.tile_mut(EAST).feature = Feature::Basin;
    for explorer in game.explorers.iter_mut().take(3) {
        explorer.pos = EAST;
    }
    let seats = |game: &Game, echo| {
        let threats = game.threats().into_iter();
        threats.filter(|t| t.echo == echo).map(|t| t.seats).next()
    };
    assert_eq!(seats(&game, Echo::Flood), Some(vec![0, 2]));
    add_prowler(&mut game, FAR_EAST);
    assert_eq!(seats(&game, Echo::Prowl), Some(vec![0, 1, 2]));
    game.explorers[1].status = Status::Down;
    assert_eq!(seats(&game, Echo::Prowl), Some(vec![0, 2]));
}

#[test]
fn an_option_says_which_face_of_the_die_it_needs() {
    let mut game = only(&[Role::Medic, Role::Leader]);
    add(&mut game, EAST, Feature::Rough);
    add(&mut game, SOUTH, Feature::Gallery);
    add_straight(&mut game, FAR_EAST, Feature::Ledge);
    let check = |game: &Game, action| {
        let mut options = game.options().into_iter();
        options.find(|o| o.action == action).map(|o| o.check)
    };
    for (seat, face) in [(0, 4), (1, 3)] {
        game.turn = Turn::of(1, 0, seat);
        let me = usize::from(seat);
        assert_eq!(check(&game, Action::Hide), Some(Some(face)));
        assert_eq!(check(&game, Action::Move { to: EAST }), Some(Some(face)));
        assert_eq!(check(&game, Action::Move { to: SOUTH }), Some(None));
        assert_eq!(check(&game, Action::EndTurn), Some(None));
        game.explorers[me].hiding = 2;
        assert_eq!(check(&game, Action::Hide), Some(None), "the third is sure");
        act(&mut game, Action::Exert);
        assert_eq!(check(&game, Action::EndTurn), Some(Some(face)));
        game.explorers[me].pos = FAR_EAST;
        assert_eq!(check(&game, Action::Rope), Some(Some(face)));
    }
}

/// Plays at random, or by the advice, and checks at every step what must always hold.
fn play_out(seed: u64, team: usize, follow_advice: bool) -> usize {
    let mut dice = ChaCha8Rng::seed_from_u64(seed);
    let difficulty =
        [Difficulty::Calm, Difficulty::Steady, Difficulty::Ruthless][seed as usize % 3];
    // Rotated with the seed, so that every talent is played.
    let roles = Role::ALL
        .iter()
        .cycle()
        .skip(seed as usize % Role::ALL.len());
    let roles: Vec<Role> = roles.take(team).copied().collect();
    let mut game = Game::new(&seats(&roles), difficulty, seed).unwrap();
    for step in 0..6000 {
        if game.outcome.is_some() {
            return step;
        }
        let allowed: Vec<Action> = game
            .options()
            .into_iter()
            .filter(|option| option.blocked.is_none())
            .map(|option| option.action)
            .collect();
        let advice = game.advice().expect("a running game has advice").action;
        assert!(allowed.contains(&advice), "{advice:?} is not allowed");
        let action = if follow_advice {
            advice
        } else {
            *allowed.choose(&mut dice).expect("there is always a way on")
        };
        act(&mut game, action);
        assert!(game.prowlers.len() <= rules().prowlers.max);
        assert!(game.turn.actions <= rules().actions_per_turn + 1);
        for explorer in &game.explorers {
            assert!(explorer.breath <= explorer.max_breath);
            assert_eq!(
                explorer.status == Status::Down,
                explorer.breath == 0 && explorer.status != Status::Taken
            );
            assert!(game.tile(explorer.pos).is_some());
        }
        let mut places: Vec<Cell> = game.tiles.iter().map(|tile| tile.pos).collect();
        places.sort_unstable();
        places.dedup();
        assert_eq!(places.len(), game.tiles.len(), "one room per place");
        let found = game.tiles.iter().any(|t| t.feature == Feature::Skylight);
        if !found && !game.awaits_room() {
            let open = game
                .tiles
                .iter()
                .any(|tile| !game.exits(tile.pos).is_empty());
            assert!(open, "seed {seed}: closed in before the way out is found");
        }
    }
    panic!("seed {seed}: the game never ends");
}

/// One test for each size of team: they run side by side.
fn every_game_ends(team: usize) {
    for seed in 0..60 {
        play_out(seed, team, false);
        play_out(seed, team, true);
    }
}

#[test]
fn every_game_of_four_reaches_an_end() {
    every_game_ends(4);
}

#[test]
fn every_game_of_five_reaches_an_end() {
    every_game_ends(5);
}

#[test]
fn every_game_of_six_reaches_an_end() {
    every_game_ends(6);
}

#[test]
fn a_game_saved_under_the_former_names_of_the_classes_still_opens() {
    for (names, role) in [
        (["lamplighter", "guide"], Role::Leader),
        (["surveyor", "geologist"], Role::Geologist),
        (["dowser", "diver"], Role::Diver),
        (["timberer", "engineer"], Role::Engineer),
        (["herbalist", "rescuer"], Role::Medic),
        (["whistler", "biologist"], Role::Bodyguard),
    ] {
        for name in names {
            let read = serde_json::from_value::<Role>(name.into()).ok();
            assert_eq!(read, Some(role), "{name}");
        }
    }
}

#[test]
fn a_game_saved_before_the_eight_classes_still_opens() {
    let mut game = game(&[Role::Medic]);
    act(&mut game, Action::Reveal);
    add_prowler(&mut game, EAST);
    let mut saved = serde_json::to_value(&game).unwrap();
    saved.as_object_mut().unwrap().remove("redraws");
    saved["pending"].as_object_mut().unwrap().remove("redrawn");
    saved["prowlers"][0]["dazed"] = false.into();
    for field in ["ordered", "led"] {
        saved["turn"].as_object_mut().unwrap().remove(field);
    }
    let opened: Game = serde_json::from_value(saved).unwrap();
    assert_eq!(opened.options(), game.options());
}
