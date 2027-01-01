//! The numbers of the game, kept in `rules.json` so that tuning one never touches the code.

use std::sync::LazyLock;

use serde::Deserialize;

use crate::game::Difficulty;
use crate::grid::{Dir, SIDES};
use crate::tile::{Feature, Openings};

static RULES: LazyLock<Rules> = LazyLock::new(|| {
    Rules::parse(include_str!("../rules.json")).unwrap_or_else(|why| panic!("rules.json: {why}"))
});

pub(crate) fn rules() -> &'static Rules {
    &RULES
}

/// Panics when `rules.json` cannot be played: better at startup than in the middle of a game.
pub fn check_rules() {
    LazyLock::force(&RULES);
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Rules {
    pub actions_per_turn: u8,
    /// How far around the explorer who just played an echo strikes.
    pub echo_reach: u32,
    pub prowl_steps: usize,
    pub run_steps: u8,
    /// Everybody has to walk to the way out: a larger team gets more time.
    pub players_per_extra_vigil: u8,
    pub costs: Costs,
    pub gains: Gains,
    pub damage: Damage,
    pub talents: Talents,
    pub rooms: Rooms,
    pub bag: Bag,
    difficulties: Difficulties,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Costs {
    #[serde(rename = "move")]
    pub step: u8,
    pub move_flooded: u8,
    pub run: u8,
    pub reveal: u8,
    pub explore: u8,
    pub place_lantern: u8,
    pub take_lantern: u8,
    pub light_hearth: u8,
    pub clear: u8,
    pub rescue: u8,
    pub rest: u8,
    pub shore: u8,
    pub whistle: u8,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Gains {
    pub rescue: u8,
    pub rest: u8,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Damage {
    pub flood: u8,
    pub tremor: u8,
    pub spores: u8,
    pub prowl: u8,
    pub draft: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Talents {
    pub surveyor_rooms: usize,
    pub herbalist_rescue: u8,
    pub timberer_clear: u8,
    pub whistler_reach: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Rooms {
    pub stack: Vec<RoomCount>,
    /// The open sides of the rooms, dealt in turn over `stack`.
    pub shapes: Vec<Vec<Dir>>,
    pub hearths: usize,
    pub hearth_shape: Vec<Dir>,
    /// The skylight is one of this many rooms at the bottom of the stack.
    pub skylight_among_last: usize,
    pub skylight_shape: Vec<Dir>,
}

impl Rooms {
    /// How many rooms the stack holds when a game begins.
    pub(crate) fn total(&self) -> usize {
        let drawn: usize = self.stack.iter().map(|room| room.count).sum();
        drawn + self.hearths + 1
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct RoomCount {
    pub feature: Feature,
    pub count: usize,
}

/// The echoes that do not depend on the difficulty.
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Bag {
    pub flood: usize,
    pub tremor: usize,
    pub spores: usize,
    pub draft: usize,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
struct Difficulties {
    calm: Level,
    steady: Level,
    ruthless: Level,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Level {
    pub breath: u8,
    pub vigils: u8,
    pub oil: u8,
    pub lanterns: u8,
    pub silences: usize,
    pub prowls: usize,
}

impl Rules {
    fn parse(text: &str) -> Result<Self, String> {
        let rules: Self = serde_json::from_str(text).map_err(|error| error.to_string())?;
        rules.check()?;
        Ok(rules)
    }

    /// Refuses the numbers that would block a game rather than merely unbalance it.
    fn check(&self) -> Result<(), String> {
        let Costs {
            step,
            move_flooded,
            run,
            reveal,
            explore,
            place_lantern,
            take_lantern,
            light_hearth,
            clear,
            rescue,
            rest,
            shore,
            whistle,
        } = self.costs;
        let affordable = [
            step,
            move_flooded,
            run,
            reveal,
            explore,
            place_lantern,
            take_lantern,
            light_hearth,
            clear,
            rescue,
            rest,
            shore,
            whistle,
            self.talents.timberer_clear,
        ]
        .iter()
        .all(|cost| (1..=self.actions_per_turn).contains(cost));
        let passable = |shape: &Vec<Dir>| {
            shape.iter().all(|&dir| dir < SIDES) && Openings::of(shape).iter().count() >= 2
        };
        let Rooms {
            stack,
            shapes,
            hearths,
            hearth_shape,
            skylight_among_last,
            skylight_shape,
        } = &self.rooms;
        let rooms: usize = stack.iter().map(|room| room.count).sum();
        let drawable = |room: &RoomCount| {
            !matches!(
                room.feature,
                Feature::Lift | Feature::Hearth | Feature::Skylight
            )
        };
        let Difficulties {
            calm,
            steady,
            ruthless,
        } = &self.difficulties;

        let checks = [
            (affordable, "costs must be between 1 and actionsPerTurn"),
            (
                self.players_per_extra_vigil > 0,
                "playersPerExtraVigil must be at least 1",
            ),
            (
                self.talents.surveyor_rooms > 0,
                "surveyorRooms must be at least 1",
            ),
            (
                !shapes.is_empty() && shapes.iter().chain([hearth_shape]).all(passable),
                "shapes need two different sides at least, numbered 0 to 3",
            ),
            (
                stack.iter().all(drawable),
                "the stack holds neither the lift, the hearths nor the skylight",
            ),
            (
                rooms + hearths < usize::from(u8::MAX),
                "the stack holds 255 rooms at most, hearths and skylight included",
            ),
            (
                (1..=rooms).contains(hearths),
                "hearths must be at least 1, with a room each in the stack",
            ),
            (
                (1..=rooms + hearths + 1).contains(skylight_among_last),
                "skylightAmongLast must be at least 1, and fit in the stack",
            ),
            (
                !skylight_shape.is_empty() && skylight_shape.iter().all(|&dir| dir < SIDES),
                "skylightShape needs a side at least, numbered 0 to 3",
            ),
            (
                [calm, steady, ruthless]
                    .iter()
                    .all(|level| level.breath > 0 && level.vigils > 0 && level.prowls > 0),
                "difficulties need at least 1 breath, vigil and prowl",
            ),
        ];
        match checks.iter().find(|(holds, _)| !holds) {
            Some((_, reason)) => Err((*reason).to_string()),
            None => Ok(()),
        }
    }

    pub(crate) fn level(&self, difficulty: Difficulty) -> &Level {
        match difficulty {
            Difficulty::Calm => &self.difficulties.calm,
            Difficulty::Steady => &self.difficulties.steady,
            Difficulty::Ruthless => &self.difficulties.ruthless,
        }
    }
}

#[cfg(test)]
mod tests {
    use rand::SeedableRng;
    use rand_chacha::ChaCha8Rng;
    use serde_json::{Value, json};

    use super::*;
    use crate::tile::build_stack;

    /// The shipped file with one value replaced.
    fn with(path: &str, value: Value) -> Result<Rules, String> {
        let mut file: Value = serde_json::from_str(include_str!("../rules.json")).unwrap();
        *file.pointer_mut(path).expect("a path of rules.json") = value;
        Rules::parse(&file.to_string())
    }

    #[test]
    fn the_shipped_file_is_playable() {
        check_rules();
    }

    #[test]
    fn a_file_that_cannot_be_played_is_refused() {
        let cases = [
            ("/costs/rest", json!(4), "costs"),
            ("/costs/move", json!(0), "costs"),
            ("/talents/timbererClear", json!(9), "costs"),
            ("/talents/surveyorRooms", json!(0), "surveyorRooms"),
            ("/playersPerExtraVigil", json!(0), "playersPerExtraVigil"),
            ("/rooms/shapes", json!([]), "shapes"),
            ("/rooms/shapes/0", json!([0, 4]), "shapes"),
            ("/rooms/shapes/0", json!([2, 2]), "shapes"),
            ("/rooms/hearthShape", json!([0]), "shapes"),
            ("/rooms/stack/0/feature", json!("lift"), "stack"),
            ("/rooms/stack/0/feature", json!("hearth"), "stack"),
            ("/rooms/stack/0/count", json!(300), "stack"),
            ("/rooms/skylightAmongLast", json!(0), "skylightAmongLast"),
            ("/rooms/skylightAmongLast", json!(99), "skylightAmongLast"),
            ("/rooms/skylightShape", json!([]), "skylightShape"),
            ("/rooms/hearths", json!(0), "hearths"),
            ("/rooms/hearths", json!(99), "hearths"),
            ("/difficulties/calm/breath", json!(0), "difficulties"),
            ("/difficulties/ruthless/vigils", json!(0), "difficulties"),
            ("/difficulties/steady/prowls", json!(0), "difficulties"),
        ];
        for (path, value, reason) in cases {
            let refusal = with(path, value.clone()).err();
            let refusal = refusal.unwrap_or_else(|| panic!("{path} = {value} was accepted"));
            assert!(refusal.contains(reason), "{path} = {value}: {refusal}");
        }
    }

    #[test]
    fn the_shipped_pit_has_64_rooms_with_the_way_out_among_the_last_five() {
        for seed in 0..200 {
            let stack = build_stack(&rules().rooms, &mut ChaCha8Rng::seed_from_u64(seed));
            assert_eq!(stack.len(), 64);
            let way_out = stack.iter().position(|r| r.feature == Feature::Skylight);
            assert!(way_out.is_some_and(|index| index >= 59), "seed {seed}");
        }
    }

    #[test]
    fn a_misspelt_or_missing_number_is_refused() {
        let text = include_str!("../rules.json");
        assert!(Rules::parse(&text.replace("echoReach", "echoRange")).is_err());
    }

    #[test]
    fn every_hearth_is_in_the_stack_whatever_the_number_of_rooms() {
        for count in 8..14 {
            for hearths in 1..6 {
                let mut rules = with("/rooms/stack/0/count", json!(count)).unwrap();
                let rooms: usize = rules.rooms.stack.iter().map(|group| group.count).sum();
                rules.rooms.hearths = hearths;
                let stack = build_stack(&rules.rooms, &mut ChaCha8Rng::seed_from_u64(1));
                let found = stack.iter().filter(|r| r.feature == Feature::Hearth);
                assert_eq!(found.count(), hearths, "{count} galleries");
                assert_eq!(stack.len(), rooms + hearths + 1);
            }
        }
    }
}
