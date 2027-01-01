//! The numbers of the game, kept in `rules.json` so that tuning one never touches the code.

use std::collections::HashMap;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::game::{Difficulty, Echo};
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

/// How many explorers go down, at least and at most, however many players there are.
pub fn team_sizes() -> std::ops::RangeInclusive<usize> {
    rules().explorers.min..=rules().explorers.max
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Rules {
    pub explorers: Team,
    pub breath: u8,
    pub actions_per_turn: u8,
    pub run_steps: u8,
    /// The lowest face of the die that passes a check.
    pub check_passes: u8,
    pub heal: u8,
    /// Hiding for this many rounds in a row always works.
    pub surely_hidden_after: u8,
    /// Explorers left behind, from which nobody celebrates.
    pub lost_for_defeat: usize,
    pub costs: Costs,
    pub damage: Damage,
    pub prowlers: Prowlers,
    pub talents: Talents,
    pub rooms: Rooms,
    difficulties: Difficulties,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Team {
    pub min: usize,
    pub max: usize,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Costs {
    #[serde(rename = "move")]
    pub step: u8,
    pub reveal: u8,
    pub explore: u8,
    pub run: u8,
    pub heal: u8,
    pub swim: u8,
    pub squeeze: u8,
    pub clear: u8,
    pub rope: u8,
    pub hide: u8,
    pub blast: u8,
    pub dive: u8,
    pub sprint: u8,
    pub repel: u8,
    pub order: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Damage {
    pub tremor: u8,
    pub flood: u8,
    pub spores: u8,
    pub cave_in: u8,
    pub rough: u8,
    pub exertion: u8,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Prowlers {
    pub max: usize,
    /// How many rooms away they smell somebody.
    pub reach: usize,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Talents {
    /// Rooms the scout may throw back in a game.
    pub scout_redraws: u8,
    pub geologist_clear: u8,
    pub engineer_charges: u8,
    /// What a cave-in takes from the engineer.
    pub engineer_cave_in: u8,
    pub climber_rope: u8,
    /// What it costs the medic to heal somebody else.
    pub medic_heal: u8,
    pub medic_sprint_steps: u8,
    pub bodyguard_breath: u8,
    /// The lowest face of the die that passes the leader's checks.
    pub leader_passes: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Rooms {
    pub stack: Vec<RoomCount>,
    /// The open sides of the rooms that do not set their own, dealt in turn over `stack`.
    pub shapes: Vec<Vec<Dir>>,
    /// The skylight is one of this many rooms at the bottom of the stack.
    pub skylight_among_last: usize,
    pub skylight_shape: Vec<Dir>,
}

impl Rooms {
    /// How many rooms the stack holds when a game begins, the way out included.
    pub(crate) fn total(&self) -> usize {
        self.stack.iter().map(|room| room.count).sum::<usize>() + 1
    }
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct RoomCount {
    pub feature: Feature,
    pub count: usize,
    pub shape: Option<Vec<Dir>>,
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
    /// Cards of each danger to draw the pile from.
    pub each: HashMap<Echo, usize>,
    /// Cards of each danger that strike twice.
    pub twice: usize,
    /// How many cards the pile holds, from the smallest team to the largest.
    pub cards: Vec<usize>,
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
            reveal,
            explore,
            run,
            heal,
            swim,
            squeeze,
            clear,
            rope,
            hide,
            blast,
            dive,
            sprint,
            repel,
            order,
        } = self.costs;
        let Talents {
            geologist_clear,
            climber_rope,
            medic_heal,
            bodyguard_breath,
            leader_passes,
            ..
        } = self.talents;
        let affordable = [
            step,
            reveal,
            explore,
            run,
            heal,
            swim,
            squeeze,
            clear,
            rope,
            hide,
            blast,
            dive,
            sprint,
            repel,
            order,
            geologist_clear,
            climber_rope,
            medic_heal,
        ]
        .iter()
        .all(|cost| (1..=self.actions_per_turn).contains(cost));
        let sides = |shape: &Vec<Dir>| shape.iter().all(|&dir| dir < SIDES) && !shape.is_empty();
        let passable = |shape: &Vec<Dir>| sides(shape) && Openings::of(shape).iter().count() >= 2;
        let Rooms {
            stack,
            shapes,
            skylight_among_last,
            skylight_shape,
        } = &self.rooms;
        let rooms = self.rooms.total();
        let drawable =
            |room: &RoomCount| !matches!(room.feature, Feature::Lift | Feature::Skylight);
        // Only an ordinary room may be a dead end.
        let shaped = |room: &RoomCount| {
            let ordinary = room.feature == Feature::Gallery;
            let fits = |shape| passable(shape) || (ordinary && sides(shape));
            room.shape.as_ref().is_none_or(fits)
        };
        let straight = |room: &RoomCount| {
            !matches!(room.feature, Feature::Ledge | Feature::Slide)
                || room.shape.as_deref() == Some(&[0, 2])
        };
        let Team { min, max } = self.explorers;
        let Difficulties {
            calm,
            steady,
            ruthless,
        } = &self.difficulties;
        let dealt =
            |level: &Level| level.each.values().sum::<usize>() + Echo::DRAWN.len() * level.twice;
        let enough = |level: &Level| {
            level.cards.len() == (max + 1).saturating_sub(min)
                && level
                    .cards
                    .iter()
                    .all(|cards| (1..=dealt(level)).contains(cards))
                && !level.each.contains_key(&Echo::Dark)
        };
        let checks = [
            (affordable, "costs must be between 1 and actionsPerTurn"),
            (
                (1..=max).contains(&min) && max <= crate::game::Role::ALL.len(),
                "explorers need a min, and a max no greater than the number of roles",
            ),
            (
                self.breath > 0 && bodyguard_breath > 0,
                "breath must be at least 1, the bodyguard's too",
            ),
            (
                [self.check_passes, leader_passes]
                    .iter()
                    .all(|face| (2..=6).contains(face)),
                "a check passes on a face between 2 and 6",
            ),
            (
                !shapes.is_empty() && shapes.iter().all(passable) && stack.iter().all(shaped),
                "shapes need two different sides at least, but for a gallery, numbered 0 to 3",
            ),
            (
                stack.iter().all(straight),
                "ledges and slides go straight: their shape is [0, 2]",
            ),
            (
                stack.iter().all(drawable),
                "the stack holds neither the lift nor the skylight",
            ),
            (
                rooms < usize::from(u8::MAX),
                "the stack holds 254 rooms at most, skylight included",
            ),
            (
                (1..=rooms).contains(skylight_among_last),
                "skylightAmongLast must be at least 1, and fit in the stack",
            ),
            (
                sides(skylight_shape),
                "skylightShape needs a side at least, numbered 0 to 3",
            ),
            (
                [calm, steady, ruthless].into_iter().all(enough),
                "difficulties need a number of cards for each team size, and that many to draw from",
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
    use serde_json::{Value, json};

    use super::*;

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
            ("/costs/heal", json!(4), "costs"),
            ("/costs/move", json!(0), "costs"),
            ("/talents/geologistClear", json!(9), "costs"),
            ("/talents/leaderPasses", json!(7), "check"),
            ("/checkPasses", json!(1), "check"),
            ("/explorers/max", json!(9), "explorers"),
            ("/explorers/min", json!(0), "explorers"),
            ("/breath", json!(0), "breath"),
            ("/talents/bodyguardBreath", json!(0), "breath"),
            ("/rooms/shapes", json!([]), "shapes"),
            ("/rooms/shapes/0", json!([0, 4]), "shapes"),
            ("/rooms/shapes/0", json!([2, 2]), "shapes"),
            ("/rooms/stack/5/shape", json!([1]), "shapes"),
            ("/rooms/stack/9/shape", json!([4]), "shapes"),
            ("/rooms/stack/9/shape", json!([]), "shapes"),
            ("/rooms/stack/6/shape", json!([0, 1]), "ledges"),
            ("/rooms/stack/0/feature", json!("lift"), "stack"),
            ("/rooms/stack/0/count", json!(300), "stack"),
            ("/rooms/skylightAmongLast", json!(0), "skylightAmongLast"),
            ("/rooms/skylightAmongLast", json!(99), "skylightAmongLast"),
            ("/rooms/skylightShape", json!([]), "skylightShape"),
            ("/difficulties/calm/cards", json!([22, 19]), "difficulties"),
            ("/difficulties/calm/cards/0", json!(26), "difficulties"),
            (
                "/difficulties/calm/each",
                json!({ "dark": 30 }),
                "difficulties",
            ),
        ];
        for (path, value, reason) in cases {
            let refusal = with(path, value.clone()).err();
            let refusal = refusal.unwrap_or_else(|| panic!("{path} = {value} was accepted"));
            assert!(refusal.contains(reason), "{path} = {value}: {refusal}");
        }
    }

    #[test]
    fn a_misspelt_or_missing_number_is_refused() {
        let text = include_str!("../rules.json");
        assert!(Rules::parse(&text.replace("checkPasses", "checkFaces")).is_err());
    }
}
