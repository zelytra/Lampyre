//! A suggestion for the explorer whose turn it is: the action, and the reason in one word.
//!
//! It is what guides a new player, and it doubles as the player of the balance runs
//! (`examples/balance.rs`): advice that loses every game is advice nobody should follow.

use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::game::{Action, Echo, Game, Role, Status};
use crate::grid::{Cell, SIDES, opposite};
use crate::tile::{Feature, Tile};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum AdviceReason {
    ChooseRoom,
    Ascend,
    LightHearth,
    RescueAlly,
    ReachAlly,
    CatchBreath,
    ReachSkylight,
    ExploreFurther,
    ReachUnexplored,
    ClearTheWay,
    DazeProwler,
    ShieldRoom,
    LeaveDanger,
    EndTurn,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Advice {
    pub action: Action,
    pub reason: AdviceReason,
}

impl Game {
    pub fn advice(&self) -> Option<Advice> {
        if self.outcome.is_some() {
            return None;
        }
        if self.pending.is_some() {
            return self.advise_room();
        }
        let advice = |action, reason| Some(Advice { action, reason });
        let me = self.current();

        if self.allows(Action::Ascend) && !self.can_save_someone() {
            return advice(Action::Ascend, AdviceReason::Ascend);
        }
        if let Some(ally) = self.explorers.iter().find(|ally| {
            ally.status == Status::Down && self.allows(Action::Rescue { seat: ally.seat })
        }) {
            let action = Action::Rescue { seat: ally.seat };
            return advice(action, AdviceReason::RescueAlly);
        }
        if let Some(prowler) = self.prowlers.iter().find(|prowler| {
            prowler.pos.distance(me.pos) <= 2
                && self.allows(Action::Whistle {
                    prowler: prowler.id,
                })
        }) {
            let action = Action::Whistle {
                prowler: prowler.id,
            };
            return advice(action, AdviceReason::DazeProwler);
        }
        if me.breath <= 2 && self.allows(Action::Rest) {
            return advice(Action::Rest, AdviceReason::CatchBreath);
        }
        if me.breath <= 2 && self.allows(Action::LightHearth) {
            return advice(Action::LightHearth, AdviceReason::LightHearth);
        }
        if self.turn.actions <= 1 && self.standing_in_danger() {
            if self.allows(Action::Shore) {
                return advice(Action::Shore, AdviceReason::ShieldRoom);
            }
            if self.allows(Action::PlaceLantern) {
                return advice(Action::PlaceLantern, AdviceReason::ShieldRoom);
            }
            if let Some(action) = self.step_to_safety() {
                return advice(action, AdviceReason::LeaveDanger);
            }
        }
        if let Some((action, reason)) = self.next_step() {
            let reason = match action {
                Action::Clear { .. } => AdviceReason::ClearTheWay,
                _ => reason,
            };
            if self.allows(action) {
                return advice(action, reason);
            }
            // One action short of the goal is what the oil is for.
            if self.turn.actions > 0 && self.allows(Action::BurnOil) {
                return advice(Action::BurnOil, reason);
            }
        }
        advice(Action::EndTurn, AdviceReason::EndTurn)
    }

    fn allows(&self, action: Action) -> bool {
        self.options()
            .iter()
            .any(|option| option.action == action && option.blocked.is_none())
    }

    /// The first step towards the most useful goal the explorer can reach.
    fn next_step(&self) -> Option<(Action, AdviceReason)> {
        let me = self.current();
        let routes = self.routes(me.pos);
        let step = |goal: &dyn Fn(&Tile) -> bool, reason: AdviceReason| {
            self.tiles
                .iter()
                .filter(|tile| tile.pos != me.pos && goal(tile))
                .filter_map(|tile| routes.get(&tile.pos).map(|route| (tile.pos, route)))
                .min_by_key(|(_, route)| (route.cost, route.first))
                .map(|(goal, route)| (self.hurry(goal, route), reason))
        };

        let someone_down = |tile: &Tile| {
            self.explorers
                .iter()
                .any(|e| e.status == Status::Down && e.pos == tile.pos)
        };
        if self.can_save_someone()
            && let Some(found) = step(&someone_down, AdviceReason::ReachAlly)
        {
            return Some(found);
        }
        if let Some(found) = step(
            &|t| t.feature == Feature::Skylight,
            AdviceReason::ReachSkylight,
        ) {
            return Some(found);
        }
        if let Some(action) = self.best_exploration() {
            return Some((action, AdviceReason::ExploreFurther));
        }
        let has_exit = |tile: &Tile| !self.stack.is_empty() && self.exits(tile).next().is_some();
        step(&has_exit, AdviceReason::ReachUnexplored)
    }

    /// Runs when that leads straight towards `goal`, takes a single step otherwise.
    fn hurry(&self, goal: Cell, route: &Route) -> Action {
        let shortcut = self.runs().into_iter().find(|path| {
            path.last().is_some_and(|&to| {
                let steps = path.len() as u32;
                let left = if to == goal {
                    Some(0)
                } else {
                    self.routes(to).get(&goal).map(|rest| rest.cost)
                };
                left.is_some_and(|left| left + steps <= route.cost)
            })
        });
        match shortcut.and_then(|path| path.last().copied()) {
            Some(to) if self.allows(Action::Run { to }) => Action::Run { to },
            _ => self.step_onto(route.first),
        }
    }

    fn step_onto(&self, to: Cell) -> Action {
        if self.tile(to).is_some_and(|tile| tile.rubble) {
            Action::Clear { at: to }
        } else {
            Action::Move { to }
        }
    }

    /// Whether somebody lies within reach before the pit closes, as far as one can tell.
    fn can_save_someone(&self) -> bool {
        let left = self.bag.len();
        let last_vigil = self.vigil == self.vigils;
        let routes = self.routes(self.current().pos);
        self.explorers.iter().any(|ally| {
            ally.status == Status::Down
                && (ally.pos == self.current().pos || routes.contains_key(&ally.pos))
                && !(last_vigil && left < 6 * self.standing())
        })
    }

    fn standing(&self) -> usize {
        self.explorers
            .iter()
            .filter(|e| e.status == Status::Standing)
            .count()
    }

    fn exits<'a>(&'a self, tile: &'a Tile) -> impl Iterator<Item = u8> + 'a {
        tile.openings
            .iter()
            .filter(|&dir| self.tile(tile.pos.neighbour(dir)).is_none())
    }

    fn best_exploration(&self) -> Option<Action> {
        if self.stack.is_empty() || self.free_exits(self.current().pos).is_empty() {
            return None;
        }
        // Short of breath, with no action left to react: look before going in.
        if self.turn.actions == 1 && self.current().breath <= 2 {
            Some(Action::Reveal)
        } else {
            Some(Action::Explore)
        }
    }

    /// Whether the room the explorer stands in could hurt them at the end of the turn.
    fn standing_in_danger(&self) -> bool {
        let me = self.current();
        self.threats().iter().any(|threat| {
            let spares_me = matches!(
                (threat.echo, me.role),
                (Echo::Flood, Role::Dowser) | (Echo::Spores, Role::Herbalist)
            );
            !threat.shielded && !spares_me && threat.at == me.pos
        })
    }

    fn step_to_safety(&self) -> Option<Action> {
        self.connected(self.current().pos)
            .into_iter()
            .filter(|tile| {
                tile.is_bright() || matches!(tile.feature, Feature::Gallery | Feature::Hearth)
            })
            .map(|tile| Action::Move { to: tile.pos })
            .find(|&action| {
                self.options().iter().any(|option| {
                    option.action == action && option.blocked.is_none() && option.risk.is_none()
                })
            })
    }

    /// The way out before anything else, then the place and the orientation with the most ways on,
    /// outwards rather than around the lift, where rooms soon have no place left.
    fn advise_room(&self) -> Option<Advice> {
        let offers = &self.pending.as_ref()?.offers;
        let choices = offers.iter().zip(0u8..).flat_map(|(offer, index)| {
            offer.spots.iter().flat_map(move |spot| {
                let turned = move |&rotation: &u8| (index, offer.room, spot.at, rotation);
                spot.rotations.iter().map(turned)
            })
        });
        choices
            .max_by_key(|&(index, room, at, rotation)| {
                let tile = Tile::new(at, room, rotation);
                let ways_on = self.exits(&tile).count();
                let around =
                    || (0..SIDES).filter_map(|dir| Some((dir, self.tile(at.neighbour(dir))?)));
                let links = around()
                    .filter(|(dir, next)| {
                        tile.openings.has(*dir) && next.openings.has(opposite(*dir))
                    })
                    .count();
                let rank = match room.feature {
                    Feature::Skylight => 2,
                    Feature::Gallery | Feature::Hearth => 1,
                    _ => 0,
                };
                let first = Reverse((around().count(), index, at, rotation));
                (rank, ways_on, links, first)
            })
            .map(|(offer, _, at, rotation)| Advice {
                action: Action::Place {
                    offer,
                    at,
                    rotation,
                },
                reason: AdviceReason::ChooseRoom,
            })
    }

    /// Cheapest way from `from` to every room, counting water, rubble and prowlers.
    fn routes(&self, from: Cell) -> HashMap<Cell, Route> {
        let mut best: HashMap<Cell, Route> = HashMap::new();
        let mut queue = BinaryHeap::from([Step {
            cost: 0,
            at: from,
            first: None,
        }]);
        while let Some(Step { cost, at, first }) = queue.pop() {
            if let Some(first) = first {
                if at == from || best.contains_key(&at) {
                    continue;
                }
                best.insert(at, Route { cost, first });
            }
            for tile in self.connected(at) {
                if best.contains_key(&tile.pos) {
                    continue;
                }
                let toll = u32::from(tile.flooded)
                    + 2 * u32::from(tile.rubble)
                    + 3 * u32::from(self.prowlers.iter().any(|p| p.pos == tile.pos));
                queue.push(Step {
                    cost: cost + 1 + toll,
                    at: tile.pos,
                    first: first.or(Some(tile.pos)),
                });
            }
        }
        best
    }
}

struct Route {
    cost: u32,
    first: Cell,
}

#[derive(PartialEq, Eq)]
struct Step {
    cost: u32,
    at: Cell,
    first: Option<Cell>,
}

// Reversed on cost: `BinaryHeap` pops the greatest, the search wants the cheapest.
impl Ord for Step {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        other
            .cost
            .cmp(&self.cost)
            .then_with(|| other.at.cmp(&self.at))
            .then_with(|| other.first.cmp(&self.first))
    }
}

impl PartialOrd for Step {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
