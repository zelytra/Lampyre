//! What the pit does between two rounds: the prowlers hunt, then a card is drawn.

use std::collections::{HashMap, VecDeque};

use rand::RngExt;

use crate::game::{Card, Cause, Echo, Event, Game, Prowler, Status, Test, Turn};
use crate::grid::Cell;
use crate::rules::rules;
use crate::tile::{Feature, Tile};

impl Game {
    /// Prowlers, danger, and the marker goes to the next explorer.
    pub(crate) fn finish_round(&mut self, events: &mut Vec<Event>) {
        self.prowlers_hunt(events);
        self.settle(events);
        if self.outcome.is_some() {
            return;
        }
        self.draw_danger(events);
        self.settle(events);
        if self.outcome.is_some() {
            return;
        }
        for explorer in &mut self.explorers {
            explorer.hidden = false;
        }
        let round = self.turn.round.saturating_add(1);
        let first = (self.turn.first + 1) % self.explorers.len() as u8;
        events.push(Event::RoundStarted { round, first });
        // `settle` has ended the game when nobody can play, so there is always somebody.
        if let Some(seat) = self.next_awake(first, 0) {
            self.start_turn(Turn::of(round, first, seat), events);
        }
    }

    fn draw_danger(&mut self, events: &mut Vec<Event>) {
        if std::mem::take(&mut self.spores) {
            events.push(Event::SporesSettled);
        }
        let dark = Card {
            echo: Echo::Dark,
            twice: false,
        };
        let card = self.pile.pop().unwrap_or(dark);
        self.card = Some(card);
        events.push(Event::EchoDrawn { card });
        let times = if card.twice { 2 } else { 1 };
        if card.echo == Echo::Prowl {
            (0..times).for_each(|_| self.prowlers_hunt(events));
            (0..times).for_each(|_| self.spawn_prowler(events));
            return;
        }
        for _ in 0..times {
            match card.echo {
                Echo::Tremor => self.shake(events),
                Echo::Flood => self.flood(events),
                Echo::Spores => self.release_spores(events),
                Echo::CaveIn => self.cave_in(events),
                Echo::Dark => self.swallow(events),
                Echo::Prowl => {}
            }
        }
    }

    fn shake(&mut self, events: &mut Vec<Event>) {
        let shaken = self.struck(Cause::Tremor, |_| true);
        for (seat, toll) in shaken {
            if !self.is_out(seat) && !self.roll(seat, Test::Tremor, events) {
                self.hurt(seat, toll, Cause::Tremor, events);
            }
        }
    }

    fn flood(&mut self, events: &mut Vec<Event>) {
        for tile in &mut self.tiles {
            if tile.feature == Feature::Basin && !tile.flooded {
                tile.flooded = true;
                events.push(Event::Flooded { at: tile.pos });
            }
        }
        self.hurt_in(|tile| tile.flooded, Cause::Flood, events);
    }

    fn release_spores(&mut self, events: &mut Vec<Event>) {
        self.spores = true;
        events.push(Event::SporesReleased);
        let full = |tile: &Tile| tile.feature == Feature::Spores;
        self.hurt_in(full, Cause::Spores, events);
    }

    pub(crate) fn cave_in(&mut self, events: &mut Vec<Event>) {
        let die = self.rng.random_range(1..=6);
        events.push(Event::Rumbled { die });
        let mut fallen = Vec::new();
        for tile in &mut self.tiles {
            if !tile.rubble && tile.breaks.is_some_and(|faces| faces.contains(&die)) {
                tile.rubble = true;
                fallen.push(tile.pos);
                events.push(Event::Collapsed { at: tile.pos });
            }
        }
        let under = |tile: &Tile| fallen.contains(&tile.pos);
        self.hurt_in(under, Cause::CaveIn, events);
    }

    /// The lamps are dead: whoever is still in there may be taken, on their feet or not.
    fn swallow(&mut self, events: &mut Vec<Event>) {
        let inside =
            |game: &Game, seat| !game.is_out(seat) && game.explorer(seat).status != Status::Taken;
        for seat in self.seats(inside) {
            if !self.roll(seat, Test::Dark, events) {
                self.explorer_mut(seat).status = Status::Taken;
                events.push(Event::Taken { seat });
            }
        }
    }

    fn hurt_in(&mut self, strikes: impl Fn(&Tile) -> bool, cause: Cause, events: &mut Vec<Event>) {
        for (seat, toll) in self.struck(cause, strikes) {
            self.hurt(seat, toll, cause, events);
        }
    }

    /// Those `cause` hurts in the rooms it strikes, and how much. All of it is counted before
    /// anybody is hurt: the bodyguard shelters the others to the end.
    fn struck(&self, cause: Cause, strikes: impl Fn(&Tile) -> bool) -> Vec<(u8, u8)> {
        let there = self.explorers.iter().filter(|explorer| {
            explorer.is_standing() && self.tile(explorer.pos).is_some_and(&strikes)
        });
        there
            .map(|explorer| (explorer.seat, self.toll(explorer, explorer.pos, cause)))
            .filter(|&(_, toll)| toll > 0)
            .collect()
    }

    fn seats(&self, wanted: impl Fn(&Game, u8) -> bool) -> Vec<u8> {
        (0..self.explorers.len() as u8)
            .filter(|&seat| wanted(self, seat))
            .collect()
    }

    /// Every prowler takes a step towards its prey, or leaves when there is none to smell.
    fn prowlers_hunt(&mut self, events: &mut Vec<Event>) {
        for id in self.prowlers.iter().map(|p| p.id).collect::<Vec<_>>() {
            let Some(index) = self.prowlers.iter().position(|p| p.id == id) else {
                continue;
            };
            match self.path_to_prey(self.prowlers[index].pos) {
                None => {
                    self.prowlers.remove(index);
                    events.push(Event::ProwlerLeft { id });
                }
                Some(path) => {
                    if let Some(&to) = path.first() {
                        self.prowlers[index].pos = to;
                        events.push(Event::ProwlerMoved { id, to });
                    }
                    self.maul(self.prowlers[index].pos, events);
                }
            }
        }
    }

    /// One more prowler, out of the free den that is the closest to somebody.
    fn spawn_prowler(&mut self, events: &mut Vec<Event>) {
        if self.prowlers.len() >= rules().prowlers.max {
            return;
        }
        let den = self
            .tiles
            .iter()
            .filter(|tile| tile.feature == Feature::Den)
            .filter(|tile| self.prowlers.iter().all(|p| p.pos != tile.pos))
            .filter_map(|tile| Some((self.path_to_prey(tile.pos)?.len(), tile.pos)))
            .min();
        let Some((_, pos)) = den else { return };
        let prowler = Prowler {
            id: self.next_prowler,
            pos,
        };
        self.next_prowler = self.next_prowler.wrapping_add(1);
        self.prowlers.push(prowler.clone());
        events.push(Event::ProwlerSpawned { prowler });
        self.maul(pos, events);
    }

    /// Whoever shares a room with a prowler loses all their breath, hidden or not.
    pub(crate) fn maul(&mut self, at: Cell, events: &mut Vec<Event>) {
        if self.prowlers.iter().any(|prowler| prowler.pos == at) {
            self.hurt_in(|tile| tile.pos == at, Cause::Prowler, events);
        }
    }

    /// The steps from `from` to the closest explorer a prowler can smell: nothing stops it but
    /// walls and distance. Of two as close, the one with the lowest rank.
    pub(crate) fn path_to_prey(&self, from: Cell) -> Option<Vec<Cell>> {
        let mut came_from: HashMap<Cell, Cell> = HashMap::new();
        let mut distance: HashMap<Cell, usize> = HashMap::from([(from, 0)]);
        let mut queue = VecDeque::from([from]);
        while let Some(at) = queue.pop_front() {
            if distance[&at] == rules().prowlers.reach {
                continue;
            }
            for tile in self.connected(at) {
                if !distance.contains_key(&tile.pos) {
                    distance.insert(tile.pos, distance[&at] + 1);
                    came_from.insert(tile.pos, at);
                    queue.push_back(tile.pos);
                }
            }
        }
        let (_, _, prey) = self
            .explorers
            .iter()
            .filter(|e| e.is_standing() && !e.hidden && !self.is_out(e.seat))
            .filter(|e| e.role.toll(Cause::Prowler) > 0)
            .filter_map(|e| Some((*distance.get(&e.pos)?, e.role, e.pos)))
            .min()?;
        let mut path = vec![prey];
        while let Some(&before) = path.last().and_then(|at| came_from.get(at)) {
            path.push(before);
        }
        path.pop();
        path.reverse();
        Some(path)
    }
}
