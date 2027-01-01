//! What the explorer whose turn it is may do, and why the rest is refused.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::game::{Action, Cause, Explorer, Game, Role, Spot, Status, TileOffer};
use crate::grid::{Cell, SIDES, opposite};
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
    NoRedrawLeft,
    AlreadyOrdered,
}

/// Something the player should know before confirming an allowed action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Risk {
    ProwlerAhead,
    SporesAhead,
    RoughAhead,
    /// A charge brings faults down.
    CaveIn,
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
            // The way out is the one room nobody can do without.
            let out = |offer: &TileOffer| offer.room.feature == Feature::Skylight;
            let scout = self.current().role == Role::Scout;
            let another = !pending.redrawn && !self.stack.is_empty();
            if scout && another && !pending.offers.iter().any(out) {
                let block = (self.redraws == 0).then_some(Block::NoRedrawLeft);
                self.offer(&mut options, Action::Redraw, 0, block);
            }
            return options;
        }
        let me = self.current();
        if me.status == Status::Diving {
            self.offer_basins(&mut options, me);
            return options;
        }
        let Some(here) = self.tile(me.pos) else {
            return options;
        };
        self.offer_ways(&mut options, me, here);
        self.offer_draws(&mut options, me);
        self.offer_care(&mut options, me, here);
        self.offer_talents(&mut options, me, here);
        self.offer(&mut options, self.rest(), 0, None);
        for option in &mut options {
            option.check = self.check_of(option, me);
        }
        options
    }

    /// Coming back up is the only action of the turn: it takes them all.
    fn offer_basins(&self, options: &mut Vec<ActionOption>, me: &Explorer) {
        let basins = self.tiles.iter().filter(|t| t.feature == Feature::Basin);
        for tile in basins {
            let surface = Action::Surface { at: tile.pos };
            self.offer(options, surface, self.turn.actions, None);
            if let Some(option) = options.last_mut() {
                option.risk = self.risk_in(tile, me);
            }
        }
    }

    /// The face to roll for `option`, when it is not free of any chance.
    fn check_of(&self, option: &ActionOption, me: &Explorer) -> Option<u8> {
        let rolls = match option.action {
            Action::Move { .. } | Action::Run { .. } | Action::Sprint { .. } => {
                option.risk == Some(Risk::RoughAhead)
            }
            Action::Rope => me.role != Role::Climber,
            Action::Hide => me.hiding + 1 < rules().surely_hidden_after,
            Action::EndTurn => self.turn.exerted,
            _ => false,
        };
        rolls.then(|| me.role.passes_from())
    }

    fn offer_ways(&self, options: &mut Vec<ActionOption>, me: &Explorer, here: &Tile) {
        for tile in self.connected(me.pos) {
            let to = tile.pos;
            let (action, cost, rubble) = me.role.way_into(tile);
            let way = me.pos.side_towards(to);
            let block = first(&[
                (rubble, Block::Rubble),
                (
                    way.is_some_and(|dir| !here.lets_through(me.side, dir)),
                    Block::NoRope,
                ),
            ]);
            self.offer(options, action, cost, block);
            if let Some(option) = options.last_mut() {
                option.risk = self.risk_in(tile, me);
            }
        }
        for run in self.runs() {
            self.offer(options, run.action, run.cost, None);
            let crossed = run.path.iter().filter_map(|&at| self.tile(at));
            if let Some(option) = options.last_mut() {
                option.risk = crossed.filter_map(|t| self.risk_in(t, me)).next();
            }
        }
    }

    /// What walking into `tile` right now may cost.
    fn risk_in(&self, tile: &Tile, me: &Explorer) -> Option<Risk> {
        if tile.feature == Feature::Skylight {
            return None;
        }
        let hurts = |cause| self.toll(me, tile.pos, cause) > 0;
        let prowler = self.prowlers.iter().any(|p| p.pos == tile.pos) && hurts(Cause::Prowler);
        let spores = self.spores && tile.feature == Feature::Spores && hurts(Cause::Spores);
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
        let kept = me.role == Role::Geologist && self.kept.is_some();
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
            let here = matches!(friend.status, Status::Standing | Status::Down);
            if here && friend.pos == me.pos {
                let medic = me.role == Role::Medic && friend.seat != me.seat;
                let cost = if medic {
                    rules().talents.medic_heal
                } else {
                    costs.heal
                };
                let block = (friend.breath == friend.max_breath).then_some(Block::FullBreath);
                let heal = Action::Heal { seat: friend.seat };
                self.offer(options, heal, cost, block);
            }
        }
        // The geologist digs through walls: an adjacent room will do, connected or not.
        let digs = me.role == Role::Geologist;
        let clear = if digs {
            rules().talents.geologist_clear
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
            let rope = match me.role {
                Role::Climber => rules().talents.climber_rope,
                _ => costs.rope,
            };
            self.offer(options, Action::Rope, rope, block);
        }
        let block = me.hidden.then_some(Block::AlreadyHidden);
        self.offer(options, Action::Hide, costs.hide, block);
        // Somebody else's turn is not theirs to make longer.
        if self.turn.ordered.is_none() {
            let block = self.turn.exerted.then_some(Block::AlreadyExerted);
            self.offer(options, Action::Exert, 0, block);
        }
    }

    /// What each trade does that the others cannot, besides what it does better.
    fn offer_talents(&self, options: &mut Vec<ActionOption>, me: &Explorer, here: &Tile) {
        let costs = &rules().costs;
        match me.role {
            Role::Diver if here.feature == Feature::Basin => {
                self.offer(options, Action::Dive, costs.dive, None);
            }
            Role::Engineer => {
                let wall = |side: u8| {
                    let beyond = self.tile(me.pos.neighbour(side));
                    !here.openings.has(side)
                        || beyond.is_some_and(|tile| !tile.openings.has(opposite(side)))
                };
                for side in (0..SIDES).filter(|&side| wall(side)) {
                    let block = (self.charges == 0).then_some(Block::NoChargeLeft);
                    self.offer(options, Action::Blast { side }, costs.blast, block);
                    if let Some(option) = options.last_mut() {
                        option.risk = Some(Risk::CaveIn);
                    }
                }
            }
            Role::Bodyguard => {
                let next_door = |at: Cell| at.distance(me.pos) == 1;
                for prowler in self.prowlers.iter().filter(|p| next_door(p.pos)) {
                    let repel = Action::Repel {
                        prowler: prowler.id,
                    };
                    self.offer(options, repel, costs.repel, None);
                }
            }
            Role::Leader => {
                let others = self.explorers.iter().filter(|other| {
                    other.seat != me.seat && other.is_standing() && !self.is_out(other.seat)
                });
                let block = self.turn.led.then_some(Block::AlreadyOrdered);
                for Explorer { seat, .. } in others {
                    self.offer(options, Action::Order { seat: *seat }, costs.order, block);
                }
            }
            _ => {}
        }
    }

    fn offer(
        &self,
        options: &mut Vec<ActionOption>,
        action: Action,
        cost: u8,
        block: Option<Block>,
    ) {
        let blocked = block.or((cost > self.actions_left()).then_some(Block::NotEnoughActions));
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
