//! The pit's answer at the end of a turn.

use std::collections::{HashMap, VecDeque};

use rand::RngExt;

use crate::game::{Defeat, Echo, Event, Game, Prowler, Role, Status};
use crate::grid::Cell;
use crate::rules::rules;
use crate::tile::{Feature, Tile};

impl Game {
    pub(crate) fn answer(&mut self, events: &mut Vec<Event>) {
        let index = self.rng.random_range(0..self.bag.len());
        let echo = self.bag.swap_remove(index);
        self.drawn.push(echo);
        self.echo = Some(echo);
        events.push(Event::EchoDrawn { echo });
        match echo {
            Echo::Silence => self.drain(events),
            Echo::Flood => self.flood(events),
            Echo::Tremor => self.quake(events),
            Echo::Spores => self.release_spores(events),
            Echo::Prowl => self.prowl(events),
            Echo::Draft => self.draft(events),
        }
        self.settle(events);
        if self.outcome.is_none() && self.bag.is_empty() {
            self.pass_vigil(events);
        }
    }

    /// Rooms an echo would strike if the turn ended now, whether or not a lantern shields them.
    pub(crate) fn exposed_to(&self, echo: Echo) -> Vec<&Tile> {
        let feature = match echo {
            Echo::Flood => Feature::Basin,
            Echo::Tremor => Feature::Fault,
            Echo::Spores => Feature::Spores,
            Echo::Silence | Echo::Prowl | Echo::Draft => return Vec::new(),
        };
        let from = self.current().pos;
        self.tiles
            .iter()
            .filter(|tile| tile.feature == feature && tile.pos.distance(from) <= rules().echo_reach)
            .filter(|tile| !(echo == Echo::Tremor && (tile.shored || tile.rubble)))
            .collect()
    }

    /// The rooms `echo` really strikes, once the lanterns in its way have been spent.
    fn struck_by(&mut self, echo: Echo, events: &mut Vec<Event>) -> Vec<Cell> {
        let exposed: Vec<Cell> = self.exposed_to(echo).iter().map(|tile| tile.pos).collect();
        exposed
            .into_iter()
            .filter(|&at| !self.spend_lantern(at, events))
            .collect()
    }

    /// Puts out the lantern at `at`, if any, and says whether there was one.
    fn spend_lantern(&mut self, at: Cell, events: &mut Vec<Event>) -> bool {
        let spent = std::mem::take(&mut self.tile_mut(at).lantern);
        if spent {
            self.lanterns += 1;
            events.push(Event::LanternSpent { at });
        }
        spent
    }

    fn drain(&mut self, events: &mut Vec<Event>) {
        let mut drained = false;
        for tile in &mut self.tiles {
            drained |= std::mem::take(&mut tile.flooded);
        }
        if drained {
            events.push(Event::Drained);
        }
    }

    fn flood(&mut self, events: &mut Vec<Event>) {
        for at in self.struck_by(Echo::Flood, events) {
            self.tile_mut(at).flooded = true;
            events.push(Event::Flooded { at });
            self.hurt_all(
                &[at],
                rules().damage.flood,
                Echo::Flood,
                Some(Role::Dowser),
                events,
            );
        }
    }

    fn quake(&mut self, events: &mut Vec<Event>) {
        for at in self.struck_by(Echo::Tremor, events) {
            self.tile_mut(at).rubble = true;
            events.push(Event::Collapsed { at });
            self.hurt_all(&[at], rules().damage.tremor, Echo::Tremor, None, events);
        }
    }

    fn release_spores(&mut self, events: &mut Vec<Event>) {
        for at in self.struck_by(Echo::Spores, events) {
            events.push(Event::SporesReleased { at });
            let mut cloud: Vec<Cell> = self.connected(at).iter().map(|tile| tile.pos).collect();
            cloud.push(at);
            self.hurt_all(
                &cloud,
                rules().damage.spores,
                Echo::Spores,
                Some(Role::Herbalist),
                events,
            );
        }
    }

    fn draft(&mut self, events: &mut Vec<Event>) {
        if self.oil > 0 {
            self.oil -= 1;
            events.push(Event::OilLost { oil: self.oil });
        } else {
            self.hurt(self.turn.seat, rules().damage.draft, Echo::Draft, events);
        }
    }

    fn prowl(&mut self, events: &mut Vec<Event>) {
        let awake: Vec<u8> = self.prowlers.iter().map(|prowler| prowler.id).collect();
        self.spawn_prowler(events);
        for id in awake {
            self.advance_prowler(id, events);
        }
    }

    /// One prowler per den at most, out of the empty den closest to whoever just played.
    fn spawn_prowler(&mut self, events: &mut Vec<Event>) {
        let from = self.current().pos;
        let dens = self.tiles.iter().filter(|t| t.feature == Feature::Den);
        if self.prowlers.len() >= dens.clone().count() {
            return;
        }
        let den = dens
            .filter(|t| !t.lantern && !t.rubble && self.prowlers.iter().all(|p| p.pos != t.pos))
            .map(|t| t.pos)
            .min_by_key(|pos| (pos.distance(from), *pos));
        if let Some(at) = den {
            let id = self.prowlers.len() as u8;
            self.prowlers.push(Prowler {
                id,
                pos: at,
                dazed: false,
            });
            events.push(Event::ProwlerSpawned { id, at });
        }
    }

    fn advance_prowler(&mut self, id: u8, events: &mut Vec<Event>) {
        let index = usize::from(id);
        if std::mem::take(&mut self.prowlers[index].dazed) {
            events.push(Event::ProwlerRecovered { id });
            return;
        }
        let path = self.path_to_prey(self.prowlers[index].pos);
        for to in path.into_iter().take(rules().prowl_steps) {
            if self.spend_lantern(to, events) {
                break;
            }
            self.prowlers[index].pos = to;
            events.push(Event::ProwlerMoved { id, to });
        }
        let at = self.prowlers[index].pos;
        if self
            .explorers
            .iter()
            .any(|e| e.pos == at && e.status == Status::Standing)
        {
            events.push(Event::ProwlerStruck { id });
            self.hurt_all(&[at], rules().damage.prowl, Echo::Prowl, None, events);
        }
    }

    /// Steps to the closest standing explorer. Empty when one is already here, or when rubble
    /// and safe rooms leave no way to any of them.
    fn path_to_prey(&self, from: Cell) -> Vec<Cell> {
        let mut came_from: HashMap<Cell, Cell> = HashMap::new();
        let mut queue = VecDeque::from([from]);
        while let Some(at) = queue.pop_front() {
            if self
                .explorers
                .iter()
                .any(|e| e.pos == at && e.status == Status::Standing)
            {
                let mut path = Vec::new();
                let mut step = at;
                while step != from {
                    path.push(step);
                    step = came_from[&step];
                }
                path.reverse();
                return path;
            }
            for next in self.connected(at) {
                let open = !next.rubble && !next.is_haven();
                if open && next.pos != from && !came_from.contains_key(&next.pos) {
                    came_from.insert(next.pos, at);
                    queue.push_back(next.pos);
                }
            }
        }
        Vec::new()
    }

    fn hurt_all(
        &mut self,
        places: &[Cell],
        amount: u8,
        cause: Echo,
        immune: Option<Role>,
        events: &mut Vec<Event>,
    ) {
        let seats: Vec<u8> = self
            .explorers
            .iter()
            .filter(|e| places.contains(&e.pos) && Some(e.role) != immune)
            .map(|e| e.seat)
            .collect();
        for seat in seats {
            self.hurt(seat, amount, cause, events);
        }
    }

    fn pass_vigil(&mut self, events: &mut Vec<Event>) {
        if self.vigil == self.vigils {
            self.end(Defeat::PitClosed, events);
            return;
        }
        self.vigil += 1;
        self.bag = std::mem::take(&mut self.drawn);
        self.bag.push(Echo::Prowl);
        events.push(Event::VigilPassed { vigil: self.vigil });
    }
}
