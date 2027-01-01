//! A suggestion for the explorer whose turn it is: the action, and the reason in one word.
//!
//! It is what guides a new player, and it doubles as the player of the balance runs
//! (`examples/balance.rs`): advice that loses every game is advice nobody should follow.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::game::{Action, Cause, Explorer, Game, Role, Status, TileOffer};
use crate::grid::{Cell, Dir, SIDES, opposite};
use crate::rules::rules;
use crate::tile::{Feature, Tile};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum AdviceReason {
    ChooseRoom,
    ReachSkylight,
    WaitOutside,
    HealAlly,
    ReachAlly,
    CatchBreath,
    ExploreFurther,
    LookFirst,
    ReachUnexplored,
    ClearTheWay,
    SetRope,
    RepelProwler,
    DrawAgain,
    Dive,
    Surface,
    GiveOrder,
    Hide,
    PushOn,
    Decline,
    EndTurn,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct Advice {
    pub action: Action,
    pub reason: AdviceReason,
}

const ACTION: u32 = 100;
/// What one breath is worth.
const BREATH: u32 = 300;
/// What falling is worth: the turns of whoever comes, if anybody does.
const FALL: u32 = 1000;
/// What one more room on the board is worth.
const NEW_ROOM: i64 = 200;
/// What a room costs when the next turn has to walk into it.
const LATER: i64 = 25;
/// What being cut off from the goal is worth.
const CUT_OFF: i64 = 1500;
/// Actions set aside for each explorer to walk to the way out once it is found.
const WAY_BACK: usize = 7;
/// Rounds set aside to come back with somebody who was on the ground.
const WAY_HOME: usize = 4;

impl Game {
    pub fn advice(&self) -> Option<Advice> {
        if self.outcome.is_some() {
            return None;
        }
        if self.pending.is_some() {
            return self.advise_room();
        }
        let (action, reason) = self
            .surface()
            .or_else(|| self.care())
            .or_else(|| self.call_away())
            .or_else(|| self.set_out())
            .filter(|&(action, _)| self.allows(action))
            .filter(|&(action, _)| action != self.rest())
            .or_else(|| self.call_anybody())
            .unwrap_or_else(|| self.stay());
        Some(Advice { action, reason })
    }

    /// Nothing more to do where the explorer stands.
    fn stay(&self) -> Plan {
        match self.rest() {
            Action::Decline => (Action::Decline, AdviceReason::Decline),
            rest => (rest, AdviceReason::EndTurn),
        }
    }

    /// The basin with the least way to go from, and the least to fear.
    fn surface(&self) -> Option<Plan> {
        let me = self.current();
        let goal = self.destination().map(|(goal, _)| goal);
        let worth = |&at: &Cell| {
            let way = goal.and_then(|goal| self.way(me, Place { at, side: None }, goal));
            let caught = self.prowlers.iter().any(|prowler| prowler.pos == at);
            let risk = if caught { FALL } else { self.peril(me, at) };
            way.map_or(CUT_OFF, |way| i64::from(way.cost)) + i64::from(risk)
        };
        (me.status == Status::Diving)
            .then(|| self.basins().min_by_key(worth))?
            .map(|at| (Action::Surface { at }, AdviceReason::Surface))
    }

    fn basins(&self) -> impl Iterator<Item = Cell> {
        let basins = self.tiles.iter().filter(|t| t.feature == Feature::Basin);
        basins.map(|tile| tile.pos)
    }

    /// Those the leader can call, and the game once they have followed the advice.
    fn orders(&self) -> impl Iterator<Item = (Action, &Explorer, Game)> {
        let others = self.explorers.iter().filter_map(|friend| {
            let order = Action::Order { seat: friend.seat };
            self.allows(order).then_some((order, friend))
        });
        others.filter_map(|(order, friend)| {
            let mut after = self.clone();
            after.apply(self.active_player(), order).ok()?;
            let useful = after.advice()?.action != Action::Decline;
            while after.turn.ordered.is_some() {
                let action = after.advice()?.action;
                after.apply(after.active_player(), action).ok()?;
            }
            useful.then_some((order, friend, after))
        })
    }

    /// Whoever a prowler is about to reach, when one action takes them out of its way.
    fn call_away(&self) -> Option<Plan> {
        if self.current().role != Role::Leader {
            return None;
        }
        self.orders()
            .filter(|(_, friend, _)| self.hunted(friend, friend.pos) >= harm(friend, u8::MAX))
            .find(|(_, friend, after)| {
                let moved = after.explorer(friend.seat);
                moved.is_standing() && after.hunted(moved, moved.pos) < harm(moved, u8::MAX)
            })
            .map(|(order, ..)| (order, AdviceReason::GiveOrder))
    }

    /// Anybody with something to do, once the leader has nothing better to do.
    fn call_anybody(&self) -> Option<Plan> {
        if self.current().role != Role::Leader {
            return None;
        }
        let safe = |friend: &Explorer, after: &Game| {
            let moved = after.explorer(friend.seat);
            moved.breath == friend.breath
                && after.peril(moved, moved.pos) <= self.peril(friend, friend.pos)
        };
        self.orders()
            .find(|(_, friend, after)| safe(friend, after))
            .map(|(order, ..)| (order, AdviceReason::GiveOrder))
    }

    fn allows(&self, action: Action) -> bool {
        self.options()
            .iter()
            .any(|option| option.action == action && option.blocked.is_none())
    }

    /// Somebody on the ground first, then whoever is about to fall when there is time for it. Not
    /// with a prowler at the door.
    fn care(&self) -> Option<Plan> {
        let me = self.current();
        if self.hunted(me, me.pos) > 0 {
            return None;
        }
        let weak = if self.has_time() { 2 } else { 0 };
        let friend = self
            .explorers
            .iter()
            .filter(|friend| friend.pos == me.pos)
            .filter(|friend| matches!(friend.status, Status::Standing | Status::Down))
            .filter(|friend| friend.breath <= weak)
            .min_by_key(|friend| (friend.breath, friend.seat != me.seat))?;
        let reason = if friend.seat == me.seat {
            AdviceReason::CatchBreath
        } else {
            AdviceReason::HealAlly
        };
        let heal = Action::Heal { seat: friend.seat };
        if self.allows(heal) {
            return Some((heal, reason));
        }
        let short = friend.breath == 0 && self.turn.actions + 1 == rules().costs.heal;
        (short && me.breath > 1 && self.allows(Action::Exert)).then_some((Action::Exert, reason))
    }

    /// Whether there are actions to spare once the rooms left are drawn and everybody has walked to
    /// the way out.
    fn has_time(&self) -> bool {
        let standing = self.explorers.iter().filter(|e| e.is_awake()).count();
        let to_draw = if self.way_out().is_some() {
            0
        } else {
            self.stack.len()
        };
        // A draw takes an action and a half, moves included.
        let needed = to_draw * 3 / 2 + standing * WAY_BACK;
        self.pile.len() * standing * usize::from(rules().actions_per_turn) > needed
    }

    fn way_out(&self) -> Option<Cell> {
        let out = |tile: &&Tile| tile.feature == Feature::Skylight;
        self.tiles.iter().find(out).map(|tile| tile.pos)
    }

    /// Heads for what matters the most, without ending the turn where it hurts.
    fn set_out(&self) -> Option<Plan> {
        let me = self.current();
        if self.is_out(me.seat) && self.friend_to_save().is_none() {
            return Some((self.rest(), AdviceReason::WaitOutside));
        }
        let (goal, reason) = self.destination()?;
        self.head_for(goal, reason)
    }

    fn destination(&self) -> Option<(Goal, AdviceReason)> {
        Some(match (self.friend_to_save(), self.way_out()) {
            (Some(friend), _) => (Goal::Room(friend), AdviceReason::ReachAlly),
            (None, Some(out)) => (Goal::Room(out), AdviceReason::ReachSkylight),
            (None, None) => (Goal::Unexplored, AdviceReason::ReachUnexplored),
        })
    }

    /// Somebody on the ground that nobody else would reach sooner, and who can still be saved.
    fn friend_to_save(&self) -> Option<Cell> {
        let me = self.current();
        let far = |from: &Explorer, to: Cell| {
            let place = Place::of(from);
            self.way(from, place, Goal::Room(to)).map(|way| way.cost)
        };
        self.explorers
            .iter()
            .filter(|friend| friend.status == Status::Down)
            .filter_map(|friend| {
                let mine = far(me, friend.pos)?;
                let closer = |other: &Explorer| {
                    other.is_standing()
                        && other.seat != me.seat
                        && far(other, friend.pos)
                            .is_some_and(|theirs| (theirs, other.seat) < (mine, me.seat))
                };
                let rounds = (mine / (2 * ACTION)) as usize + WAY_HOME;
                let worth_it = rounds <= self.pile.len() && !self.explorers.iter().any(closer);
                worth_it.then_some((mine, friend.pos))
            })
            .min()
            .map(|(_, at)| at)
    }

    /// Weighs every room the turn can end in: what is left of the way to `goal` from there, and
    /// what may happen there before the next turn.
    fn head_for(&self, goal: Goal, reason: AdviceReason) -> Option<Plan> {
        let me = self.current();
        let way = self.way(me, Place::of(me), goal);
        let mut plans = self.plans_here(way.as_ref(), goal);
        let ends = self.ends();
        let in_reach = ends.iter().any(|end| Goal::Room(end.place.at) == goal);
        for end in ends {
            let way = self.way(me, end.place, goal);
            let explores = goal == Goal::Unexplored && way.as_ref().is_some_and(|w| w.cost == 0);
            if explores {
                plans.extend(self.plans_to_draw(&end, reason));
            }
            if end.place.at != me.pos {
                let worth = self.worth_of_ending(&end, way.as_ref());
                plans.push((worth, (end.first, reason)));
            }
        }
        let (_, plan) = plans
            .into_iter()
            .filter(|&(_, (action, _))| self.allows(action))
            .max_by_key(|&(worth, _)| worth)?;
        let cornered = self.hunted(me, me.pos) >= FALL && plan.0 == self.rest();
        let pressed = goal != Goal::Unexplored
            && !in_reach
            && way.is_some_and(|way| {
                // One action short of the goal is what pushing oneself is for.
                let short = way.actions == self.actions_left() + 1;
                short || (way.cost / (2 * ACTION)) as usize + 1 >= self.pile.len()
            });
        if (cornered || pressed) && me.breath > 1 && self.allows(Action::Exert) {
            return Some((Action::Exert, AdviceReason::PushOn));
        }
        Some(plan)
    }

    /// What is left to do after a turn that stops at `end`, and what that place may cost.
    fn worth_of_ending(&self, end: &End, way: Option<&Way>) -> i64 {
        let to_go = way.map_or(CUT_OFF, |way| i64::from(way.cost));
        -to_go - i64::from(self.peril(self.current(), end.place.at) + end.risk)
    }

    /// What can be done without leaving the room, besides drawing another one.
    fn plans_here(&self, way: Option<&Way>, goal: Goal) -> Vec<(i64, Plan)> {
        let me = self.current();
        let worth = self.worth_of_ending(&self.end_here(), way);
        let mut plans = vec![(worth, self.stay())];
        let work = match way.and_then(|way| way.first) {
            Some(rope @ Action::Rope) => Some((rope, AdviceReason::SetRope)),
            Some(clear @ Action::Clear { .. }) => Some((clear, AdviceReason::ClearTheWay)),
            _ => None,
        };
        plans.extend(work.map(|work| (worth + i64::from(ACTION), work)));
        let hunted = i64::from(self.hunted(me, me.pos));
        if hunted > 0 {
            let failures = if me.hiding + 1 >= rules().surely_hidden_after {
                0
            } else {
                i64::from(me.role.passes_from()) - 1
            };
            let hide = worth + hunted * (6 - failures) / 6;
            plans.push((hide, (Action::Hide, AdviceReason::Hide)));
        }
        // Nobody else has to run from it afterwards.
        plans.extend(self.prowlers.iter().map(|prowler| {
            let repel = Action::Repel {
                prowler: prowler.id,
            };
            let worth = worth + hunted.max(i64::from(FALL));
            (worth, (repel, AdviceReason::RepelProwler))
        }));
        if self.allows(Action::Dive) {
            // Nothing happens under water, and the way goes on from any basin, a turn later.
            let from = |at| self.way(me, Place { at, side: None }, goal);
            let ways = self.basins().filter_map(from).map(|way| way.cost);
            if let Some(cost) = ways.min() {
                let later = u32::from(rules().actions_per_turn) * ACTION;
                let dive = (Action::Dive, AdviceReason::Dive);
                plans.push((-i64::from(cost + later), dive));
            }
        }
        plans
    }

    /// Drawing rooms with the actions left once at `end`, stepping in or not.
    fn plans_to_draw(&self, end: &End, reason: AdviceReason) -> Vec<(i64, Plan)> {
        let left = self.actions_left() - end.actions;
        if left == 0 {
            return Vec::new();
        }
        let rooms = NEW_ROOM * i64::from(left) - i64::from(end.risk);
        let explore = rooms - i64::from(self.unknown_ahead(end.place.at, left == 1));
        let reveal = rooms - LATER - i64::from(self.peril(self.current(), end.place.at));
        if end.place.at == self.current().pos {
            vec![
                (explore, (Action::Explore, AdviceReason::ExploreFurther)),
                (reveal, (Action::Reveal, AdviceReason::LookFirst)),
            ]
        } else {
            vec![(explore.max(reveal), (end.first, reason))]
        }
    }

    /// The rooms the explorer can be in at the end of their turn, this one included.
    fn ends(&self) -> Vec<End> {
        let me = self.current();
        let left = self.actions_left();
        let mut ends = vec![self.end_here()];
        let mut next = 0;
        while let Some(&End {
            place,
            actions,
            risk,
            first,
        }) = ends.get(next)
        {
            next += 1;
            for step in self.steps(me, place) {
                let end = End {
                    place: step.to,
                    actions: actions + step.actions,
                    risk: risk + step.risk,
                    first: if next == 1 { step.first } else { first },
                };
                let known = ends.iter().any(|e| {
                    e.place == end.place && e.actions <= end.actions && e.risk <= end.risk
                });
                if step.work == 0 && end.actions <= left && !known {
                    ends.push(end);
                }
            }
        }
        for run in self.runs().into_iter().filter(|run| run.cost <= left) {
            if let [.., before, to] = run.path[..] {
                let hurts = |at: &Cell| self.tile(*at).map_or(0, |t| self.entering(t, me));
                ends.push(End {
                    place: Place {
                        at: to,
                        side: to.side_towards(before),
                    },
                    actions: run.cost,
                    risk: run.path.iter().map(hurts).sum(),
                    first: run.action,
                });
            }
        }
        ends
    }

    fn end_here(&self) -> End {
        End {
            place: Place::of(self.current()),
            actions: 0,
            risk: 0,
            first: self.rest(),
        }
    }

    /// The cheapest way from `from` to `goal`, ropes, water, rubble and prowlers included.
    fn way(&self, explorer: &Explorer, from: Place, goal: Goal) -> Option<Way> {
        let mut done: Vec<Place> = Vec::new();
        let mut queue = BinaryHeap::from([Step {
            cost: 0,
            place: from,
            actions: 0,
            first: None,
        }]);
        let rope = rope_work(explorer);
        let mut best: Option<Way> = None;
        while let Some(Step {
            cost,
            place,
            actions,
            first,
        }) = queue.pop()
        {
            if best.as_ref().is_some_and(|best| best.cost <= cost) {
                break;
            }
            if done.contains(&place) {
                continue;
            }
            done.push(place);
            let here = self.tile(place.at)?;
            match goal {
                Goal::Room(at) if at == place.at => {
                    return Some(Way {
                        cost,
                        actions,
                        first,
                    });
                }
                Goal::Room(_) => {}
                Goal::Unexplored => {
                    for exit in self.exits(place.at) {
                        let free = here.lets_through(place.side, exit);
                        let way = Way {
                            cost: if free { cost } else { cost + rope },
                            actions,
                            first: first.or((!free).then_some(Action::Rope)),
                        };
                        if best.as_ref().is_none_or(|best| way.cost < best.cost) {
                            best = Some(way);
                        }
                    }
                }
            }
            for step in self.steps(explorer, place) {
                queue.push(Step {
                    cost: cost + u32::from(step.actions) * ACTION + step.risk + step.work,
                    place: step.to,
                    actions: actions + step.actions + (step.work / ACTION) as u8,
                    first: first.or(Some(step.first)),
                });
            }
        }
        best
    }

    /// The rooms next to `from` an explorer can get into, prowlers aside, with what it takes.
    fn steps(&self, explorer: &Explorer, from: Place) -> Vec<Next> {
        let Some(here) = self.tile(from.at) else {
            return Vec::new();
        };
        let mut steps = Vec::new();
        for tile in self.connected(from.at) {
            let to = tile.pos;
            if self.prowlers.iter().any(|prowler| prowler.pos == to) {
                continue;
            }
            let (enter, actions, rubble) = explorer.role.way_into(tile);
            let (mut first, mut work) = (enter, 0);
            if rubble {
                let clear = if explorer.role == Role::Geologist {
                    rules().talents.geologist_clear
                } else {
                    rules().costs.clear
                };
                work += u32::from(clear) * ACTION;
                first = Action::Clear { at: to };
            }
            let free = from
                .at
                .side_towards(to)
                .is_none_or(|dir| here.lets_through(from.side, dir));
            if !free {
                work += rope_work(explorer);
                first = Action::Rope;
            }
            steps.push(Next {
                to: Place {
                    at: to,
                    side: to.side_towards(from.at),
                },
                actions,
                risk: self.entering(tile, explorer),
                work,
                first,
            });
        }
        steps
    }

    /// How far `at` is from the middle of the team.
    fn astray(&self, at: Cell) -> i64 {
        let standing = || self.explorers.iter().filter(|e| e.is_standing());
        let count = standing().count().max(1) as i32;
        let middle = Cell::new(
            standing().map(|e| e.pos.x).sum::<i32>() / count,
            standing().map(|e| e.pos.y).sum::<i32>() / count,
        );
        i64::from(middle.distance(at))
    }

    /// What stepping into a room nobody has seen costs on average, and staying there for the night
    /// when `to_stay`.
    fn unknown_ahead(&self, from: Cell, to_stay: bool) -> u32 {
        let me = self.current();
        let drawn = |feature: Feature| {
            let rooms = &rules().rooms;
            let groups = rooms.stack.iter().filter(|group| group.feature == feature);
            let count: usize = groups.map(|group| group.count).sum();
            (count * 100 / rooms.total()) as u32
        };
        let mut cost = drawn(Feature::Rough) * harm(me, me.role.toll(Cause::Rough)) / 2;
        if self.spores {
            cost += drawn(Feature::Spores) * harm(me, me.role.toll(Cause::Spores));
        }
        if to_stay {
            for feature in [
                Feature::Basin,
                Feature::Spores,
                Feature::Fault,
                Feature::Den,
            ] {
                let toll = |cause| me.role.toll(cause);
                cost += drawn(feature) * self.card_risk(me, feature, toll);
            }
        }
        // One step further from the prowlers.
        let hunted = match self.closest_prowler(from) {
            Some(0 | 1) if to_stay => harm(me, me.role.toll(Cause::Prowler)) / 5,
            _ => 0,
        };
        cost / 100 + hunted
    }

    /// What standing at `at` until the next card costs `who` on average, in hundredths of an action.
    fn peril(&self, who: &Explorer, at: Cell) -> u32 {
        let Some(tile) = self.tile(at) else { return 0 };
        if tile.feature == Feature::Skylight {
            return 0;
        }
        let card = if tile.feature == Feature::Fault && tile.rubble {
            0
        } else {
            self.card_risk(who, tile.feature, |cause| self.toll(who, at, cause))
        };
        card + self.hunted(who, at)
    }

    /// What the prowlers around cost `who` if they end the round at `at`.
    fn hunted(&self, who: &Explorer, at: Cell) -> u32 {
        let fall = harm(who, who.role.toll(Cause::Prowler));
        match self.closest_prowler(at) {
            _ if who.hidden => 0,
            Some(0 | 1) => fall,
            Some(2) => fall / 5,
            Some(3) => fall / 50,
            _ => 0,
        }
    }

    /// How many rounds the first prowler to reach `at` needs.
    fn closest_prowler(&self, at: Cell) -> Option<usize> {
        let steps = self.prowlers.iter();
        steps.filter_map(|p| self.steps_between(p.pos, at)).min()
    }

    /// What the next card costs `who` on average in such a room, where each cause takes `toll`: one
    /// in five is of each danger, and one fault in three comes down.
    fn card_risk(&self, who: &Explorer, feature: Feature, toll: impl Fn(Cause) -> u8) -> u32 {
        let (cause, odds) = match feature {
            Feature::Basin => (Cause::Flood, 5),
            Feature::Spores => (Cause::Spores, 5),
            Feature::Fault => (Cause::CaveIn, 15),
            Feature::Den if self.prowlers.len() < rules().prowlers.max => (Cause::Prowler, 5),
            _ => return 0,
        };
        harm(who, toll(cause)) / odds
    }

    /// What walking into `tile` right now costs `explorer` on average.
    fn entering(&self, tile: &Tile, explorer: &Explorer) -> u32 {
        let harm = |cause| harm(explorer, self.toll(explorer, tile.pos, cause));
        match tile.feature {
            Feature::Rough => harm(Cause::Rough) / 2,
            Feature::Spores if self.spores => harm(Cause::Spores),
            _ => 0,
        }
    }

    /// How many rooms a prowler at `from` is from `to`, when it can smell that far.
    fn steps_between(&self, from: Cell, to: Cell) -> Option<usize> {
        let mut ring = vec![from];
        let mut seen = vec![from];
        for steps in 0..=3 {
            if ring.contains(&to) {
                return Some(steps);
            }
            ring = ring
                .iter()
                .flat_map(|&at| self.connected(at))
                .map(|tile| tile.pos)
                .filter(|at| !seen.contains(at))
                .collect();
            seen.extend(&ring);
        }
        None
    }

    /// The way out before anything else, then a harmless room, then the place and the orientation
    /// with the most ways on, close to the team.
    fn advise_room(&self) -> Option<Advice> {
        let pending = self.pending.as_ref()?;
        // A room thrown back is one less before the way out.
        let poor = |offer: &TileOffer| rank(offer.room.feature) == 0;
        if pending.offers.iter().all(poor) && self.allows(Action::Redraw) {
            return Some(Advice {
                action: Action::Redraw,
                reason: AdviceReason::DrawAgain,
            });
        }
        let choices = pending.offers.iter().zip(0u8..).flat_map(|(offer, index)| {
            offer.spots.iter().flat_map(move |spot| {
                let turned = move |&rotation: &u8| (index, offer.room, spot.at, rotation);
                spot.rotations.iter().map(turned)
            })
        });
        choices
            .max_by_key(|&(index, room, at, rotation)| {
                let tile = Tile::new(at, room, rotation);
                let ways_on = tile
                    .openings
                    .iter()
                    .filter(|&dir| self.tile(at.neighbour(dir)).is_none())
                    .count();
                let around =
                    || (0..SIDES).filter_map(|dir| Some((dir, self.tile(at.neighbour(dir))?)));
                let links = around()
                    .filter(|(dir, next)| {
                        tile.openings.has(*dir) && next.openings.has(opposite(*dir))
                    })
                    .count();
                let first = Reverse((around().count(), index, at, rotation));
                // A compact pit is a short way back, for everybody.
                let worth = 6 * rank(room.feature) + 4 * ways_on.min(3) as i64 + links as i64
                    - 2 * self.astray(at);
                (worth, first)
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
}

type Plan = (Action, AdviceReason);

/// How much the team wants such a room on the board.
fn rank(feature: Feature) -> i64 {
    match feature {
        Feature::Skylight => 3,
        Feature::Gallery => 2,
        Feature::Ledge | Feature::Slide | Feature::Squeeze | Feature::Den => 0,
        _ => 1,
    }
}

/// What it takes `explorer` to set a rope: two tries on average for most of them.
fn rope_work(explorer: &Explorer) -> u32 {
    let actions = match explorer.role {
        Role::Climber => rules().talents.climber_rope,
        _ => 2 * rules().costs.rope,
    };
    u32::from(actions) * ACTION
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Goal {
    Room(Cell),
    /// Anywhere a room can be drawn from.
    Unexplored,
}

/// A room, and the side it was entered by: it matters on a ledge or a slide.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Place {
    at: Cell,
    side: Option<Dir>,
}

impl Place {
    fn of(explorer: &Explorer) -> Self {
        Self {
            at: explorer.pos,
            side: explorer.side,
        }
    }
}

/// Where a turn can end.
#[derive(Clone, Copy)]
struct End {
    place: Place,
    actions: u8,
    risk: u32,
    first: Action,
}

/// A step into the next room, with what has to be done first.
struct Next {
    to: Place,
    actions: u8,
    risk: u32,
    work: u32,
    first: Action,
}

struct Way {
    cost: u32,
    actions: u8,
    first: Option<Action>,
}

#[derive(PartialEq, Eq)]
struct Step {
    cost: u32,
    place: Place,
    actions: u8,
    first: Option<Action>,
}

/// What losing `amount` breaths is worth to `explorer`.
fn harm(explorer: &Explorer, amount: u8) -> u32 {
    if amount > 0 && amount >= explorer.breath {
        FALL
    } else {
        u32::from(amount) * BREATH
    }
}

// Reversed: `BinaryHeap` pops the greatest, the search wants the cheapest.
impl Ord for Step {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        (other.cost, other.place).cmp(&(self.cost, self.place))
    }
}

impl PartialOrd for Step {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}
