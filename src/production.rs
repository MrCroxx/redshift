use super::*;

// Work on the paid order behind the active one belongs to that specific
// chamber. Count half ticks so the overlap never depends on global tick parity.
#[derive(Clone, Default)]
pub(super) struct Job {
    pub duration: u32,
    pub blocked: bool,
    pub incubation: u32,
    pub right: bool,
}

// The frontage is chosen once when the foundations are laid. A cardinal
// face keeps both the entrance and vehicle tracks aligned to the grid.
fn port(p: P, face: f32, depth: f32, lateral: f32) -> P {
    let (s, c) = face.sin_cos();
    (p.0 + c * depth + s * lateral, p.1 + s * depth - c * lateral)
}

// A wide shelf can look like a perfect ramp and still be sealed on all
// sides by one-cell cracks. Compare actual routes into the interior using
// the producer's hull. Navigation returns a partial path for blocked goals.
fn leads_out(map: &Map, base: P, face: f32, r: f32) -> bool {
    let gate = port(base, face, 1.54 + r, 0.);
    let interior = ((W - 1) as f32 * 0.5, (H - 1) as f32 * 0.5);
    map.fits(gate, r)
        && map
            .route(gate, interior, r)
            .first()
            .is_some_and(|p| dist(*p, interior) < 8.)
}

pub(super) fn frontage(game: &Game, team: usize, p: P, kind: usize) -> f32 {
    // Long apron checks must not make the facing an oracle for buildings
    // beyond friendly sight. Terrain and our own bases are always known.
    let mut map = game.map.clone();
    for v in &game.units {
        if v.team != team && !mobile(v.kind) && game.fog[team][cell(v.p)] != 2 {
            map.mark(v.p, size(v.kind), false);
        }
    }
    use std::f32::consts::{FRAC_PI_2, PI};
    let mut best = (f32::MIN, 0.);
    for face in [0., PI, FRAC_PI_2, -FRAC_PI_2] {
        // Prefer an unobstructed acceleration lane for the heaviest chassis.
        // Units standing in the doorway never rotate a building.
        let r = if kind == HQ {
            radius(TRUCK)
        } else {
            radius(BULWARK)
        };
        let mut grade = if leads_out(&map, p, face, r) { 40. } else { 0. };
        for offset in [0., -0.72, 0.72] {
            let q = port(p, face, 2.14, offset);
            if map.fits(q, 0.60) {
                grade += if offset == 0. { 10. } else { 4. };
                // A ramp that ends in a cul-de-sac can accept the first
                // vehicle but traps every reinforcement behind it.
                for depth in [3.54, 5., 6.5] {
                    if !map.traversable(q, port(p, face, depth, offset), 0.6) {
                        break;
                    }
                    grade += 1.;
                }
            }
        }
        let score = grade * 128.
            - dist(
                port(p, face, 1., 0.),
                ((W - 1) as f32 * 0.5, (H - 1) as f32 * 0.5),
            );
        if score > best.0 {
            best = (score, face);
        }
    }
    best.1
}

pub(super) struct Release {
    pub producer: u32,
    pub team: usize,
    pub kind: usize,
    pub pos: P,
    pub face: f32,
    pub rally: Option<P>,
}

impl Entity {
    pub fn production(&self) -> (u32, bool) {
        (self.job.duration, self.job.blocked)
    }

    pub(super) fn start_job(&mut self, ticks: u32) {
        self.left = ticks;
        self.job = Job {
            duration: ticks,
            right: self.job.right,
            ..Job::default()
        };
    }

    fn chamber(&self) -> bool {
        self.faction == SHELL && self.kind == FACTORY
    }

    pub(super) fn crosses_gate(&self, q: P, r: f32) -> bool {
        let (s, c) = self.face.sin_cos();
        let dx = q.0 - self.p.0;
        let dy = q.1 - self.p.1;
        let along = dx * c + dy * s;
        let across = (dy * c - dx * s).abs();
        along > 1.5 - r && along < 3.33 + r && across < r + if self.chamber() { 1.38 } else { 0.93 }
    }

    fn release(
        &self,
        kind: usize,
        snapshot: &[Entity],
        births: &[Release],
        map: &Map,
    ) -> Option<Release> {
        let r = radius(kind);
        // An incubator has two separate mouths. Its occupant cannot
        // escape through the other one. A ramp admits a single file.
        let side = if self.chamber() {
            if self.job.right {
                0.7
            } else {
                -0.7
            }
        } else {
            0.
        };
        let clearance = if self.chamber() { 0.145 } else { 0.42 };
        for shift in [0., -clearance, clearance] {
            let q = port(self.p, self.face, 1.54 + r, side + shift);
            let overlaps =
                |k, p| (kind == DRONE) == (k == DRONE) && dist(p, q) < radius(k) + r + 0.04;
            if !map.fits(q, r)
                || snapshot
                    .iter()
                    .any(|v| mobile(v.kind) && overlaps(v.kind, v.p))
                || births.iter().any(|v| overlaps(v.kind, v.pos))
            {
                continue;
            }
            // Give unattended reinforcements room to clear the threshold.
            // A player rally has priority and trucks already have a mining order.
            let clear = port(q, self.face, 1.63, 0.);
            let rally = self
                .rally
                .or_else(|| (kind != TRUCK && map.traversable(q, clear, r)).then_some(clear));
            return Some(Release {
                producer: self.id,
                team: self.team,
                kind,
                pos: q,
                face: self.face,
                rally,
            });
        }
        None
    }

    pub(super) fn manufacture(
        &mut self,
        tick: u32,
        snapshot: &[Entity],
        births: &mut Vec<Release>,
        map: &Map,
    ) {
        if self.left == 0 {
            return;
        }
        if self.chamber() && !self.job.blocked && self.queue.len() >= 2 {
            // The second mould works at half rate up to half the normal
            // work. Neither a jammed ramp nor a third order gets free ticks.
            self.job.incubation = (self.job.incubation + 1).min(TIME[self.queue[1]]);
        }
        let boost = if self.faction == ARRAY && self.kind == FACTORY && tick.is_multiple_of(3) {
            snapshot
                .iter()
                .filter(|v| v.connected(self, map))
                .take(2)
                .count() as u32
        } else {
            0
        };
        self.left = self.left.saturating_sub(1 + boost);
        if self.left > 0 {
            return;
        }
        let Some(release) = self.release(self.queue[0], snapshot, births, map) else {
            self.job.blocked = true;
            self.left = 1;
            return;
        };
        births.push(release);
        self.queue.remove(0);
        if self.chamber() {
            self.job.right = !self.job.right;
        }
        let next = self
            .queue
            .first()
            .map_or(0, |&k| TIME[k] - self.job.incubation / 2);
        self.start_job(next);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const GATE: P = (10., 34.);

    fn yard(faction: usize) -> Game {
        let mut g = Game::configured([faction, HUMAN], true, false);
        g.units.clear();
        g.map.ground.fill(0);
        g.map.block.fill(false);
        g.mats[0] = 1000;
        g.fine[0] = 100;
        g.spawn(0, FACTORY, GATE, false);
        g
    }
    fn pay(g: &mut Game, k: usize) {
        assert_eq!(g.order(0, g.units[0].id, 5, HOME, k as u32), 0);
    }
    fn advance(g: &mut Game, ticks: u32) {
        for _ in 0..ticks {
            g.step();
        }
    }

    #[test]
    fn troops_leave_the_authored_front_and_wait_if_an_enemy_blocks_it() {
        for faction in [HUMAN, SHELL, ARRAY] {
            let mut g = yard(faction);
            // Block the entire ramp, leaving the rest of the perimeter open.
            let facing = g.units[0].face;
            assert_eq!(facing, 0.);
            let q = port(
                GATE,
                facing,
                1.54 + radius(GUARD),
                if faction == SHELL { -0.7 } else { 0. },
            );
            g.spawn(
                1,
                TRUCK,
                port(GATE, facing, 2.13, if faction == SHELL { -0.7 } else { 0. }),
                false,
            );
            g.units[1].order = IDLE;
            pay(&mut g, GUARD);
            if faction == SHELL {
                pay(&mut g, TANK);
            }
            advance(&mut g, TIME[GUARD] + 18);
            assert!(g.units[0].job.blocked);
            assert_eq!(g.units.len(), 2);
            if faction == SHELL {
                assert_eq!(g.units[0].job.incubation, TIME[GUARD]);
            }
            g.units.pop();
            g.step();
            let created = &g.units[1];
            assert_eq!(created.p, q);
            assert_eq!(created.face, facing);
            assert_eq!(created.kind, GUARD);
            assert!(g.map.fits(q, radius(GUARD)));
            assert!(!g.units[0].job.blocked);
        }
    }

    #[test]
    fn rotate_away_from_solid_rock_at_foundation_and_never_spawn_through_it() {
        let mut g = yard(HUMAN);
        g.units.clear();
        for y in 31..=37 {
            g.map.block[y * W + 12] = true;
        }
        g.spawn(0, FACTORY, GATE, false);
        let facing = g.units[0].face;
        assert!(facing.cos().abs() < 0.01);
        pay(&mut g, TANK);
        advance(&mut g, TIME[TANK]);
        assert_eq!(g.units[1].face, facing);
        assert!(dist(g.units[1].p, port(GATE, facing, 1.54 + radius(TANK), 0.)) < 0.001);
    }

    #[test]
    fn frontage_cannot_reveal_a_hidden_enemy_wall() {
        let mut g = yard(HUMAN);
        let site = (13., 34.);
        let open = frontage(&g, 0, GATE, FACTORY);
        assert_eq!(open, 0.);
        g.spawn(1, FACTORY, site, false);
        for fog in [0, 1] {
            g.fog[0][cell(site)] = fog;
            assert_eq!(frontage(&g, 0, GATE, FACTORY), open);
        }
        g.fog[0][cell(site)] = 2;
        assert_ne!(frontage(&g, 0, GATE, FACTORY), open);
        assert_eq!(g.units[0].face, open);
    }

    #[test]
    fn an_escort_carries_the_firing_bearing_through_its_drive_step() {
        let mut g = yard(HUMAN);
        let start = (18., 34.);
        let target = (18., 37.);
        g.spawn(0, FLAK, start, false);
        g.spawn(1, GUARD, target, false);
        g.fog[0][cell(target)] = 2;
        g.units[1].command(MOVE, (23., 34.), 0);
        g.step();
        let u = &g.units[1];
        assert!(u.p.0 > start.0 && u.salvo > 0);
        assert!(u.face.cos() > 0.9);
        assert!(u.aim.sin() > 0.99);
    }

    #[test]
    fn a_wide_trapped_apron_is_worse_than_a_turning_exit() {
        let mut g = yard(ARRAY);
        // The preferred side faces the centre of the map but ends in a
        // cul-de-sac, with a one-cell gap only a foot soldier can cross.
        for y in 31..=37 {
            if y != 34 {
                g.map.block[y * W + 16] = true;
            }
        }
        for x in 11..=16 {
            for y in [31, 37] {
                g.map.block[y * W + x] = true;
            }
        }
        assert!(!leads_out(&g.map, GATE, 0., radius(TRUCK)));
        assert!(leads_out(&g.map, GATE, 0., radius(GUARD)));
        let face = frontage(&g, 0, GATE, FACTORY);
        assert!(face.cos() < 0.);
        assert!(leads_out(&g.map, GATE, face, radius(BULWARK)));
    }

    #[test]
    fn the_rift_shelf_opens_toward_the_ore_belt_not_the_sealed_ledge() {
        let mut g = Game::configured([ARRAY, HUMAN], true, true);
        let hub = (88., 30.);
        g.spawn(1, HQ, hub, false);
        let face = g.units.last().unwrap().face;
        assert!(!leads_out(&g.map, hub, 0., radius(TRUCK)));
        assert!(leads_out(&g.map, hub, face, radius(TRUCK)));
        let q = port(hub, face, 2.05, 0.);
        assert_eq!(
            g.map.route(q, (78., 39.), radius(TRUCK)).first(),
            Some(&(78., 39.))
        );
    }

    #[test]
    fn only_paid_overlap_counts_and_cancel_never_transfers_it_to_another_egg() {
        let mut g = yard(SHELL);
        let id = g.units[0].id;
        pay(&mut g, GUARD);
        advance(&mut g, 20);
        pay(&mut g, TANK);
        advance(&mut g, 13);
        pay(&mut g, GUARD);
        assert_eq!(g.order(0, id, 11, HOME, 0), 0);
        assert_eq!(g.units[0].job.incubation, 13);
        assert_eq!(g.order(0, id, 11, HOME, 0), 0);
        assert_eq!(g.units[0].job.incubation, 0);
        advance(&mut g, 2);
        pay(&mut g, GUARD);
        advance(&mut g, 10);
        assert_eq!(g.units[0].left, TIME[GUARD] - 5);
        assert!(g.units[0].job.right);
        assert!(g.units[1].p.1 > GATE.1);
        advance(&mut g, TIME[GUARD] - 5);
        assert!(g.units[2].p.1 < GATE.1);
        assert!(!g.units[0].job.right);
    }

    #[test]
    fn armour_keeps_its_identity_and_can_only_be_rebuilt_once() {
        for k in [TANK, BREAKER, FLAK, OUTRIDER] {
            let mut g = yard(HUMAN);
            g.spawn(0, k, (17., 30.), false);
            g.units[1].hp = 0;
            let id = g.units[1].id;
            g.step();
            if k == OUTRIDER {
                assert_eq!(g.units.len(), 1);
                continue;
            }
            assert_eq!(g.units[1].hp, profile(HUMAN, k).hp / 5);
            assert!(g.units[1].down);
            g.spawn(0, TRUCK, (15.85, 30.), false);
            g.units[2].face = std::f32::consts::PI;
            assert_eq!(g.order(0, g.units[2].id, REPAIR, HOME, id), 0);
            g.step();
            assert_eq!(g.units[2].work, 0, "wait for the tool to face the hull");
            advance(&mut g, 100);
            let hull = &g.units[1];
            assert!(!hull.down);
            assert_eq!(hull.id, id);
            assert_eq!(hull.hp, profile(HUMAN, k).hp * 3 / 5);
            g.units[1].hp = 0;
            g.step();
            assert!(g.units.iter().all(|v| v.id != id));
        }
    }
}
