//! What the explorer whose turn it is may do, and why the rest is refused.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::game::{Action, Game, Role, Spot, Status};
use crate::rules::rules;
use crate::tile::Feature;

/// Why an action is refused. The interface shows the reason next to the greyed-out action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Block {
    GameOver,
    NotYourTurn,
    PlaceRoomFirst,
    NotEnoughActions,
    Rubble,
    StackEmpty,
    NoFreeExit,
    AlreadyBright,
    RoomFlooded,
    ProwlerHere,
    NoLanternLeft,
    NoLanternHere,
    NotOnHearth,
    HearthAlreadyLit,
    NotOnSkylight,
    FullBreath,
    RoomTooDark,
    NoOilLeft,
    OilAlreadyBurned,
    NotOnFault,
    AlreadyShored,
    ProwlerTooFar,
    ProwlerAlreadyDazed,
}

/// Something the player should know before confirming an allowed action.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub enum Risk {
    ProwlerAhead,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub struct ActionOption {
    pub action: Action,
    pub cost: u8,
    pub blocked: Option<Block>,
    pub risk: Option<Risk>,
}

impl Game {
    /// Every action that makes sense in the current position. Those that need a target are only
    /// listed for the targets there are; the others are always listed, blocked or not.
    pub fn options(&self) -> Vec<ActionOption> {
        if self.outcome.is_some() {
            return Vec::new();
        }
        let costs = &rules().costs;
        let talents = &rules().talents;
        let mut options = Vec::new();
        if let Some(pending) = &self.pending {
            for (index, offer) in pending.offers.iter().enumerate() {
                for Spot { at, rotations } in &offer.spots {
                    for &rotation in rotations {
                        let place = Action::Place {
                            offer: index as u8,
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
        let prowler_here = self.prowlers.iter().any(|p| p.pos == me.pos);

        for tile in self.connected(me.pos) {
            let cost = if tile.flooded && me.role != Role::Dowser {
                costs.move_flooded
            } else {
                costs.step
            };
            let to = tile.pos;
            let block = tile.rubble.then_some(Block::Rubble);
            self.offer(&mut options, Action::Move { to }, cost, block);
            if self.prowlers.iter().any(|p| p.pos == to)
                && let Some(option) = options.last_mut()
            {
                option.risk = Some(Risk::ProwlerAhead);
            }
        }

        for path in self.runs() {
            if let Some(&to) = path.last() {
                self.offer(&mut options, Action::Run { to }, costs.run, None);
            }
        }

        let block = first(&[
            (self.stack.is_empty(), Block::StackEmpty),
            (self.free_exits(me.pos).is_empty(), Block::NoFreeExit),
        ]);
        self.offer(&mut options, Action::Explore, costs.explore, block);
        self.offer(&mut options, Action::Reveal, costs.reveal, block);

        let clear_cost = if me.role == Role::Timberer {
            talents.timberer_clear
        } else {
            costs.clear
        };
        for tile in std::iter::once(here).chain(self.connected(me.pos)) {
            if tile.rubble {
                self.offer(
                    &mut options,
                    Action::Clear { at: tile.pos },
                    clear_cost,
                    None,
                );
            }
        }

        for ally in &self.explorers {
            if ally.seat != me.seat && ally.pos == me.pos && ally.status != Status::Ascended {
                let block = (ally.breath == ally.max_breath).then_some(Block::FullBreath);
                self.offer(
                    &mut options,
                    Action::Rescue { seat: ally.seat },
                    costs.rescue,
                    block,
                );
            }
        }

        if me.role == Role::Whistler {
            for prowler in &self.prowlers {
                let block = if prowler.dazed {
                    Some(Block::ProwlerAlreadyDazed)
                } else {
                    (prowler.pos.distance(me.pos) > talents.whistler_reach)
                        .then_some(Block::ProwlerTooFar)
                };
                let action = Action::Whistle {
                    prowler: prowler.id,
                };
                self.offer(&mut options, action, costs.whistle, block);
            }
        }

        let lantern_cost = if me.role == Role::Lamplighter && !self.turn.lantern_placed {
            0
        } else {
            costs.place_lantern
        };
        let block = first(&[
            (here.is_bright(), Block::AlreadyBright),
            (here.flooded, Block::RoomFlooded),
            (here.rubble, Block::Rubble),
            (prowler_here, Block::ProwlerHere),
            (self.lanterns == 0, Block::NoLanternLeft),
        ]);
        self.offer(&mut options, Action::PlaceLantern, lantern_cost, block);

        let block = (!here.lantern).then_some(Block::NoLanternHere);
        self.offer(&mut options, Action::TakeLantern, costs.take_lantern, block);

        let block = first(&[
            (here.feature != Feature::Hearth, Block::NotOnHearth),
            (here.burning, Block::HearthAlreadyLit),
            (prowler_here, Block::ProwlerHere),
        ]);
        self.offer(&mut options, Action::LightHearth, costs.light_hearth, block);

        let block = first(&[
            (me.breath == me.max_breath, Block::FullBreath),
            (!here.is_bright(), Block::RoomTooDark),
        ]);
        self.offer(&mut options, Action::Rest, costs.rest, block);

        if me.role == Role::Timberer {
            let block = first(&[
                (here.feature != Feature::Fault, Block::NotOnFault),
                (here.shored, Block::AlreadyShored),
                (here.rubble, Block::Rubble),
            ]);
            self.offer(&mut options, Action::Shore, costs.shore, block);
        }

        let block = first(&[
            (self.turn.oil_burned, Block::OilAlreadyBurned),
            (self.oil == 0, Block::NoOilLeft),
        ]);
        self.offer(&mut options, Action::BurnOil, 0, block);

        let block = (here.feature != Feature::Skylight).then_some(Block::NotOnSkylight);
        self.offer(&mut options, Action::Ascend, 0, block);
        self.offer(&mut options, Action::EndTurn, 0, None);
        options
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
        });
    }
}

fn first(reasons: &[(bool, Block)]) -> Option<Block> {
    reasons
        .iter()
        .find(|(applies, _)| *applies)
        .map(|(_, block)| *block)
}
