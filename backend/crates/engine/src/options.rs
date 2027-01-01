//! What the explorer whose turn it is may do, and why the rest is refused.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::game::{Action, Explorer, Game, Role, Spot, Status};
use crate::grid::{SIDES, opposite};
use crate::rules::rules;
use crate::tile::{Feature, Tile};

/// Why an action is refused. The interface shows the reason next to the greyed-out action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Block {
    GameOver,
    NotYourTurn,
    NotEnoughActions,
    Rubble,
    NoRope,
    AlreadyRoped,
    StackEmpty,
    NoFreeExit,
    FullBreath,
    AlreadyHidden,
    AlreadyExerted,
    NoChargeLeft,
    ProwlerTooFar,
    ProwlerAlreadyDazed,
}

/// Something the player should know before confirming an allowed action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Risk {
    ProwlerAhead,
    SporesAhead,
    RoughAhead,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionOption {
    pub action: Action,
    pub cost: u8,
    pub blocked: Option<Block>,
    pub risk: Option<Risk>,
    /// The lowest face of the die that passes the check it calls for.
    pub check: Option<u8>,
}

impl Game {
    /// Every action that makes sense in the current position. Those that need a target or a place
    /// are only listed where there is one; the others are always listed, blocked or not.
    pub fn options(&self) -> Vec<ActionOption> {
        if self.outcome.is_some() {
            return Vec::new();
        }
        let mut options = Vec::new();
        if let Some(pending) = &self.pending {
            for (offer, index) in pending.offers.iter().zip(0..) {
                for Spot { at, rotations } in &offer.spots {
                    for &rotation in rotations {
                        let place = Action::Place {
                            offer: index,
                            at: *at,
                            rotation,
                        };
                        self.offer(&mut options, place, 0, None);
                    }
                }
            }
            return options;
        }
        let me = self.current();
        let Some(here) = self.tile(me.pos) else {
            return options;
        };
        self.offer_ways(&mut options, me, here);
        self.offer_draws(&mut options, me);
        self.offer_care(&mut options, me, here);
        self.offer_talents(&mut options, me, here);
        self.offer(&mut options, Action::EndTurn, 0, None);
        for option in &mut options {
            option.check = self.check_of(option, me, here);
        }
        options
    }

    /// The face to roll for `option`, when it is not free of any chance.
    fn check_of(&self, option: &ActionOption, me: &Explorer, here: &Tile) -> Option<u8> {
        let at = match option.action {
            Action::Move { to } | Action::Run { to } if option.risk == Some(Risk::RoughAhead) => to,
            Action::Rope => here.pos,
            Action::Hide if me.hiding + 1 < rules().surely_hidden_after => here.pos,
            Action::EndTurn if self.turn.exerted => here.pos,
            _ => return None,
        };
        Some(self.passes_from(at))
    }

    fn offer_ways(&self, options: &mut Vec<ActionOption>, me: &Explorer, here: &Tile) {
        let costs = &rules().costs;
        for tile in self.connected(me.pos) {
            let to = tile.pos;
            let (action, cost) = if tile.flooded {
                let dowser = me.role == Role::Dowser;
                let strokes = rules().talents.dowser_swim;
                (
                    Action::Swim { to },
                    if dowser { strokes } else { costs.swim },
                )
            } else if tile.feature == Feature::Squeeze {
                (Action::Squeeze { to }, costs.squeeze)
            } else {
                (Action::Move { to }, costs.step)
            };
            let way = me.pos.side_towards(to);
            let block = first(&[
                (tile.rubble, Block::Rubble),
                (
                    way.is_some_and(|dir| !here.lets_through(me.side, dir)),
                    Block::NoRope,
                ),
            ]);
            self.offer(options, action, cost, block);
            if let Some(option) = options.last_mut() {
                option.risk = self.risk_in(tile, me.role);
            }
        }
        for path in self.runs() {
            if let Some(&to) = path.last() {
                self.offer(options, Action::Run { to }, costs.run, None);
                let risks = path.iter().filter_map(|&at| self.tile(at));
                if let Some(option) = options.last_mut() {
                    option.risk = risks.filter_map(|t| self.risk_in(t, me.role)).next();
                }
            }
        }
    }

    /// What walking into `tile` right now may cost.
    fn risk_in(&self, tile: &Tile, role: Role) -> Option<Risk> {
        if tile.feature == Feature::Skylight {
            return None;
        }
        let prowler = self.prowlers.iter().any(|prowler| prowler.pos == tile.pos);
        let spores = self.spores && tile.feature == Feature::Spores && role != Role::Herbalist;
        if prowler {
            Some(Risk::ProwlerAhead)
        } else if spores {
            Some(Risk::SporesAhead)
        } else {
            (tile.feature == Feature::Rough).then_some(Risk::RoughAhead)
        }
    }

    fn offer_draws(&self, options: &mut Vec<ActionOption>, me: &Explorer) {
        let costs = &rules().costs;
        let kept = me.role == Role::Surveyor && self.kept.is_some();
        let block = first(&[
            (self.stack.is_empty() && !kept, Block::StackEmpty),
            (self.exits(me.pos).is_empty(), Block::NoFreeExit),
            (self.free_exits().is_empty(), Block::NoRope),
        ]);
        self.offer(options, Action::Reveal, costs.reveal, block);
        self.offer(options, Action::Explore, costs.explore, block);
    }

    fn offer_care(&self, options: &mut Vec<ActionOption>, me: &Explorer, here: &Tile) {
        let costs = &rules().costs;
        for friend in &self.explorers {
            if friend.pos == me.pos && friend.status != Status::Taken {
                let block = (friend.breath == friend.max_breath).then_some(Block::FullBreath);
                let heal = Action::Heal { seat: friend.seat };
                self.offer(options, heal, costs.heal, block);
            }
        }
        // The surveyor digs through walls: an adjacent room will do, connected or not.
        let digs = me.role == Role::Surveyor;
        let clear = if digs {
            rules().talents.surveyor_clear
        } else {
            costs.clear
        };
        let connected = self.connected(me.pos);
        for tile in self.tiles.iter().filter(|tile| tile.rubble) {
            let in_reach = tile.pos == me.pos
                || connected.contains(&tile)
                || digs && tile.pos.distance(me.pos) == 1;
            if in_reach {
                self.offer(options, Action::Clear { at: tile.pos }, clear, None);
            }
        }
        if here.slope.is_some() {
            let block = here.roped.then_some(Block::AlreadyRoped);
            self.offer(options, Action::Rope, costs.rope, block);
        }
        let block = me.hidden.then_some(Block::AlreadyHidden);
        self.offer(options, Action::Hide, costs.hide, block);
        let block = self.turn.exerted.then_some(Block::AlreadyExerted);
        self.offer(options, Action::Exert, 0, block);
    }

    fn offer_talents(&self, options: &mut Vec<ActionOption>, me: &Explorer, here: &Tile) {
        let costs = &rules().costs;
        if me.role == Role::Timberer {
            let wall = |side: u8| {
                let beyond = self.tile(me.pos.neighbour(side));
                !here.openings.has(side)
                    || beyond.is_some_and(|tile| !tile.openings.has(opposite(side)))
            };
            for side in (0..SIDES).filter(|&side| wall(side)) {
                let block = (self.charges == 0).then_some(Block::NoChargeLeft);
                self.offer(options, Action::Blast { side }, costs.blast, block);
            }
        }
        if me.role == Role::Whistler {
            for prowler in &self.prowlers {
                let far = prowler.pos.distance(me.pos) > rules().talents.whistler_reach;
                let block = first(&[
                    (prowler.dazed, Block::ProwlerAlreadyDazed),
                    (far, Block::ProwlerTooFar),
                ]);
                let whistle = Action::Whistle {
                    prowler: prowler.id,
                };
                self.offer(options, whistle, costs.whistle, block);
            }
        }
    }

    fn offer(
        &self,
        options: &mut Vec<ActionOption>,
        action: Action,
        cost: u8,
        block: Option<Block>,
    ) {
        let blocked = block.or((cost > self.turn.actions).then_some(Block::NotEnoughActions));
        options.push(ActionOption {
            action,
            cost,
            blocked,
            risk: None,
            check: None,
        });
    }
}

fn first(reasons: &[(bool, Block)]) -> Option<Block> {
    reasons
        .iter()
        .find(|(applies, _)| *applies)
        .map(|(_, block)| *block)
}
