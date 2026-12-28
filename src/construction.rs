// Sites are physical. Before groundbreaking the worker carries the paid
// kit, reserves no terrain and can be intercepted. After it, progress and
// damage live on the structure. A replacement worker can resume for free.
use super::*;
pub(super) const BUILD: u8 = 6;
pub(super) const RESUME: u8 = 23;
const BUSY: i32 = 20;
const MAX_WAIT: u32 = 18 * HZ;

// The chassis parks parallel to a cardinal axis. Its tool can bridge a
// small clearance from a flat face, never the diagonal beyond a corner.
pub(super) const TOOL_REACH: f32 = 0.14;
pub(super) const DOCK_TICKS: u32 = 3;

impl Entity {
    // An array node uses the same driver, footprint, and coupler as a
    // construction crew. The output ramp is never a service socket.
    fn service_size(&self) -> i32 {
        if self.order == LINK {
            size(FACTORY)
        } else {
            size(self.blueprint)
        }
    }
    pub(super) fn service_side(&self, p: P, face: f32) -> bool {
        let (s, c) = face.sin_cos();
        (p.0 - self.goal.0) * c + (p.1 - self.goal.1) * s < 1.5
    }
    fn socket(&self, map: &Map) -> Option<P> {
        let (x, y) = self.p;
        let (dx, dy) = ((x - self.goal.0).abs(), (y - self.goal.1).abs());
        let half = self.service_size() as f32 + 0.5;
        let edge = half + radius(TRUCK);
        if !(edge..=edge + TOOL_REACH).contains(&dx.max(dy))
            || dx.min(dy) > half - 0.1
            || self.bay.is_some_and(|q| dist(self.p, q) > 0.13)
        {
            return None;
        }
        let contact = if dx > dy {
            (self.goal.0, y)
        } else {
            (x, self.goal.1)
        };
        map.los(self.p, contact).then_some(contact)
    }

    pub(super) fn building(&self, map: &Map) -> bool {
        self.drive_speed == 0.
            && self.work >= DOCK_TICKS
            && self
                .socket(map)
                .is_some_and(|p| (self.face - (p.1 - self.p.1).atan2(p.0 - self.p.0)).cos() > 0.999)
    }

    fn feeds(&self, site: &Entity, map: &Map) -> bool {
        self.order == BUILD
            && self.target == site.id
            && self.kind == TRUCK
            && self.team == site.team
            && self.goal == site.p
            && self.blueprint == site.kind
            && self.hp > 0
            && self.building(map)
    }

    pub(super) fn approach(&mut self, map: &Map, snapshot: &[Entity]) {
        let front = if self.order == LINK {
            snapshot
                .iter()
                .find(|v| v.id == self.target)
                .map(|v| v.face)
        } else {
            None
        };
        let valid = |p| {
            front.is_none_or(|face| {
                self.service_side(p, face)
                    && !snapshot.iter().any(|v| {
                        v.id != self.target
                            && v.team == self.team
                            && matches!(v.kind, HQ | FACTORY)
                            && v.crosses_gate(p, radius(TRUCK))
                    })
            })
        };
        if let Some(socket) = self.socket(map).filter(|_| valid(self.p)) {
            self.drive_speed = 0.;
            self.work = if self.turn_to(socket) {
                self.work + 1
            } else {
                0
            };
            return;
        }
        // Find a service lane that will still exist once the walls close.
        // Only this driver treats the future foundation as solid. A kit in
        // transit must not reserve the ground for anybody else.
        let mut preview;
        let map = if self.target == 0 {
            preview = map.clone();
            preview.mark(self.goal, size(self.blueprint), true);
            if preview.fits(self.p, radius(TRUCK)) {
                &preview
            } else {
                map
            }
        } else {
            map
        };
        if self.bay.map_or_else(
            || self.work.is_multiple_of(HZ),
            |p| !map.fits(p, radius(TRUCK)) || self.still > 20 && self.still.is_multiple_of(HZ),
        ) {
            // Leave room for the navigation tolerance on both sides.
            let r = self.service_size();
            let offset = r as f32 + 0.5 + radius(TRUCK) + TOOL_REACH * 0.5;
            let mut positions = vec![];
            for (dx, dy) in [(1., 0.), (0., 1.), (-1., 0.), (0., -1.)] {
                for slot in -(r + 1)..=r + 1 {
                    let side = slot as f32 * if r == 0 { 0.32 } else { 0.62 };
                    let q = (
                        self.goal.0 + dx * offset - dy * side,
                        self.goal.1 + dy * offset + dx * side,
                    );
                    if !valid(q) || !map.fits(q, radius(TRUCK)) || !map.los(q, self.goal) {
                        continue;
                    }
                    let crowded = snapshot.iter().any(|v| {
                        v.id != self.id
                            && mobile(v.kind)
                            && v.kind != DRONE
                            && (dist(q, v.p) < radius(TRUCK) + radius(v.kind) + 0.05
                                || (self.order == LINK
                                    && v.order == LINK
                                    && v.target == self.target
                                    && v.bay.is_some_and(|bay| {
                                        dist(q, bay) < radius(TRUCK) * 2. + 0.04
                                    })))
                    });
                    // Prefer a central socket to a long diagonal run along a
                    // wall. A parked vehicle or blocked lane takes priority.
                    let clear = map.traversable(self.p, q, radius(TRUCK));
                    let score = dist(q, self.p)
                        + side.abs() * 1.35
                        + if clear { 0. } else { 1.5 }
                        + if crowded { 10. } else { 0. };
                    positions.push((score, q));
                }
            }
            positions.sort_by(|a, b| a.0.total_cmp(&b.0));
            self.bay = positions.into_iter().map(|v| v.1).find(|&q| {
                map.traversable(self.p, q, radius(TRUCK))
                    || map.route(self.p, q, radius(TRUCK)).first() == Some(&q)
            });
            self.reset_path();
        }
        let at = self.p;
        if let Some(p) = self.bay {
            self.walk(map, p, snapshot, false);
        }
        self.work = if dist(at, self.p) < 0.015 {
            self.work + 1
        } else {
            0
        };
    }

    pub(super) fn autonomous(&self) -> bool {
        self.growing || (self.faction == SHELL && self.build * 100 <= TIME[self.kind] * 65)
    }

    pub(super) fn supplied(&mut self, snapshot: &[Entity], map: &Map) -> bool {
        if self.autonomous() {
            self.growing = true;
            self.builder = 0;
            return true;
        }
        self.builder = snapshot
            .iter()
            .find(|u| u.feeds(self, map))
            .map_or(0, |u| u.id);
        self.builder != 0
    }
}

impl Game {
    pub(super) fn commission(&mut self, i: usize, k: usize, p: P, resume: u32) -> i32 {
        let u = &self.units[i];
        if u.kind != TRUCK || u.station || u.deploy > 0 {
            return 1;
        }
        let t = u.team;
        // A stranded load cannot return home. Keep it on the truck while it
        // restores a production site. Neither ordering nor cancelling the
        // foundation can credit cargo or a kit to the team's balance.
        let can_supply = |kind| {
            !u.loaded()
                || (matches!(kind, HQ | FACTORY)
                    && !self.units.iter().any(|v| v.team == t && v.depot()))
        };
        let (kind, site) = if resume != 0 {
            let Some(b) = self
                .units
                .iter()
                .find(|b| b.team == t && b.id == resume && b.build != 0 && !b.autonomous())
            else {
                return 1;
            };
            if !can_supply(b.kind) {
                return 15;
            }
            if self
                .units
                .iter()
                .any(|v| v.order == BUILD && v.target == resume)
            {
                return BUSY;
            }
            (b.kind, b.p)
        } else {
            if !can_supply(k) {
                return 15;
            }
            let at = pos(cell(p));
            let status = self.place(t, k, at);
            if status != 0 {
                return status;
            }
            if self.units.iter().any(|v| {
                v.team == t
                    && v.order == BUILD
                    && v.target == 0
                    && (v.goal.0 - at.0).abs().max((v.goal.1 - at.1).abs())
                        <= (size(v.blueprint) + size(k)) as f32
            }) {
                return 2;
            }
            self.charge(t, k);
            (k, at)
        };
        let worker = &mut self.units[i];
        worker.command(BUILD, site, resume);
        worker.blueprint = kind;
        0
    }

    pub(super) fn drop_project(&mut self, i: usize) {
        let u = &self.units[i];
        let team = u.team;
        let target = u.target;
        if target == 0 {
            self.mats[team] += PRICE[u.blueprint];
            self.fine[team] += RARE[u.blueprint];
        } else if let Some(site) = self.units.iter_mut().find(|s| s.id == target) {
            site.builder = 0;
        }
        let pos = self.units[i].p;
        self.units[i].command(HARVEST, pos, 0);
    }

    // Run after collisions, births and deaths. Neither a moving unit nor
    // a freshly trained one can be trapped inside a new footprint.
    pub(super) fn ground_projects(&mut self) {
        let n = self.units.len();
        for j in 0..n {
            let i = (j + self.tick as usize) % n;
            if self.units[i].order != BUILD {
                continue;
            }
            let u = &self.units[i];
            let (team, id, at, k, target) = (u.team, u.id, u.goal, u.blueprint, u.target);
            if target != 0 {
                let Some(site) = self
                    .units
                    .iter_mut()
                    .find(|s| s.id == target && s.build > 0)
                else {
                    self.units[i].command(HARVEST, at, 0);
                    continue;
                };
                if site.autonomous() {
                    site.builder = 0;
                    site.growing = true;
                    self.units[i].command(HARVEST, at, 0);
                } else if self.units[i].work >= MAX_WAIT && !self.units[i].building(&self.map) {
                    self.drop_project(i);
                }
                continue;
            }
            if u.work >= MAX_WAIT {
                self.drop_project(i);
                continue;
            }
            if !u.building(&self.map) {
                continue;
            }
            let half = size(k) as f32 + 0.5;
            if self.units.iter().any(|v| {
                v.kind != DRONE
                    && (at.0 - v.p.0).abs().max((at.1 - v.p.1).abs())
                        < if mobile(v.kind) {
                            half + radius(v.kind)
                        } else {
                            half + 0.5 + size(v.kind) as f32
                        }
            }) {
                continue;
            }
            self.spawn(team, k, at, true);
            let site = self.units.last_mut().unwrap();
            site.builder = id;
            self.units[i].target = site.id;
        }
        // If a worker died in this volley, make the interrupted state
        // observable immediately, including on the final replay frame.
        for i in 0..self.units.len() {
            let b = &self.units[i];
            if b.builder != 0
                && (b.build == 0
                    || !self
                        .units
                        .iter()
                        .any(|v| v.id == b.builder && v.feeds(b, &self.map)))
            {
                self.units[i].builder = 0;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const SITE: P = (20., 60.);
    fn ordered(faction: usize) -> (Game, u32) {
        let mut g = Game::caldera([faction, HUMAN, ARRAY]);
        let worker = g.units[1].id;
        assert_eq!(g.order(0, 0, BUILD, SITE, FACTORY as u32), 1);
        assert_eq!(g.order(0, g.units[0].id, BUILD, SITE, FACTORY as u32), 1);
        assert_eq!(g.order(0, g.units[5].id, BUILD, SITE, FACTORY as u32), 1);
        let initial = g.mats[0];
        assert_eq!(g.order(0, worker, BUILD, SITE, FACTORY as u32), 0);
        assert_eq!(g.mats[0], initial - PRICE[FACTORY]);
        assert_eq!(g.units[1].order, BUILD);
        assert!(!g.map.block[cell(SITE)]);
        assert!(g.units.iter().all(|u| u.kind != FACTORY));
        (g, worker)
    }
    #[test]
    fn en_route_orders_are_recallable_but_interception_destroys_the_kit() {
        let (mut g, id) = ordered(HUMAN);
        assert_eq!(g.order(0, id, 11, HOME, 0), 0);
        assert_eq!(g.mats[0], g.mats[1]);
        assert_eq!(g.fine[0], g.fine[1]);
        assert_eq!(g.order(0, id, BUILD, SITE, FACTORY as u32), 0);
        g.units[1].hp = 0;
        for _ in 0..180 {
            g.step();
        }
        assert!(!g.map.block[cell(SITE)]);
        assert!(g.units.iter().all(|u| u.kind != FACTORY));
    }

    #[test]
    fn abandoned_work_can_be_resumed_but_never_stacked_or_completed_for_free() {
        for f in [HUMAN, SHELL, ARRAY] {
            let (mut g, id) = ordered(f);
            for _ in 0..36 {
                g.step();
            }
            let site = g.units.iter().find(|u| u.kind == FACTORY).unwrap().id;
            assert!(g.map.block[cell(SITE)]);
            let remaining = |g: &Game| g.units.iter().find(|u| u.id == site).unwrap().build;
            assert!((1..TIME[FACTORY]).contains(&remaining(&g)));
            let worker = g.units.iter_mut().find(|u| u.id == id).unwrap();
            assert!(worker.building(&g.map));
            let dx = (worker.p.0 - SITE.0).abs();
            let dy = (worker.p.1 - SITE.1).abs();
            assert!((2.01..=2.15).contains(&dx.max(dy)) && dx.min(dy) <= 1.4);
            worker.hp = 0;
            g.step();
            let left = remaining(&g);
            for _ in 0..150 {
                g.step();
            }
            assert_eq!(left, remaining(&g));
            assert_eq!(g.units.iter().find(|u| u.id == site).unwrap().builder, 0);
            for x in [21., 23.] {
                g.spawn(0, TRUCK, (x, SITE.1 - 4.), false);
            }
            let n = g.units.len();
            let cost = g.mats[0];
            assert_eq!(g.order(0, g.units[n - 1].id, RESUME, HOME, site), 0);
            assert_eq!(g.order(0, g.units[n - 2].id, RESUME, HOME, site), BUSY);
            assert_eq!(cost, g.mats[0]);
            for _ in 0..180 {
                g.step();
            }
            assert_eq!(remaining(&g), 0);
        }
    }

    #[test]
    fn every_faction_needs_a_stopped_chassis_facing_a_flat_edge() {
        for f in [HUMAN, SHELL, ARRAY] {
            let (mut g, _) = ordered(f);
            let u = &mut g.units[1];
            for kind in [FACTORY, GUN] {
                u.blueprint = kind;
                let half = size(kind) as f32 + 0.5;
                let reach = half + radius(TRUCK);
                u.face = 0.;
                u.drive_speed = 0.;
                u.work = DOCK_TICKS;
                for (d, side) in [
                    (reach - 0.01, 0.),
                    (reach + TOOL_REACH + 0.01, 0.),
                    (reach + 0.07, half + 0.02),
                    (reach + 0.07, reach + 0.07),
                    (reach + 2., 0.),
                ] {
                    u.p = (SITE.0 - d, SITE.1 + side);
                    assert!(!u.building(&g.map));
                }
                u.p = (SITE.0 - reach - 0.07, SITE.1 + half - 0.2);
                assert!(u.building(&g.map));
                u.drive_speed = 0.05;
                assert!(!u.building(&g.map));
                u.drive_speed = 0.;
                u.face = 0.1;
                assert!(!u.building(&g.map));
                u.face = 0.;
                u.work = DOCK_TICKS - 1;
                assert!(!u.building(&g.map));
            }
        }
    }

    #[test]
    fn a_replacement_must_drive_up_and_latch_before_work_continues() {
        for f in [HUMAN, SHELL, ARRAY] {
            let (mut g, first) = ordered(f);
            for _ in 0..60 {
                g.step();
                if g.units.iter().any(|v| v.builder == first) {
                    break;
                }
            }
            let id = g.units.iter().find(|v| v.builder == first).unwrap().id;
            let site = |g: &Game| {
                let u = g.units.iter().find(|v| v.id == id).unwrap();
                (u.build, u.builder)
            };
            assert_eq!(g.order(0, first, MOVE, HOME, 0), 0);
            let before = site(&g);
            assert_eq!(before, (TIME[FACTORY], 0));
            g.spawn(0, TRUCK, (SITE.0 + 4.4, SITE.1), false);
            let i = g.units.len() - 1;
            let id2 = g.units[i].id;
            g.units[i].face = std::f32::consts::PI;
            assert_eq!(g.order(0, id2, RESUME, HOME, id), 0);
            for ticks in 1..=80 {
                let docked = g.units[i].building(&g.map);
                g.step();
                if docked {
                    assert!(ticks > DOCK_TICKS);
                    assert_eq!(site(&g), (before.0 - 1, id2));
                    break;
                }
                assert_eq!(site(&g), before);
            }
            assert_eq!(site(&g).1, id2);
            // A standing build order does not grant remote supply.
            g.units[i].p = (SITE.0 + 4.4, SITE.1);
            g.step();
            assert_eq!(site(&g), (before.0 - 1, 0));
        }
    }

    #[test]
    fn the_approach_stays_open_after_building_between_a_cliff_and_a_factory() {
        let mut g = Game::configured([HUMAN, ARRAY], true, false);
        g.units.clear();
        g.map.block.fill(false);
        g.map.ground.fill(0);
        // The west side of this one-cell post becomes a cul-de-sac.
        for x in 79..=81 {
            for y in 41..=45 {
                g.map.mark((x as f32, y as f32), 0, true);
            }
        }
        for x in 82..=86 {
            g.map.mark((x as f32, 40.), 0, true);
        }
        g.map.mark((84., 41.), 0, true);
        g.spawn(1, FACTORY, (83., 46.), false);
        let start = (83.5, 49.25);
        let site = (84., 43.);
        g.spawn(1, TRUCK, start, false);
        let id = g.units[1].id;
        g.see();
        assert_eq!(g.order(1, id, BUILD, site, PRISM as u32), 0);
        for _ in 0..130 {
            g.step();
            if g.map.block[cell(site)] {
                break;
            }
        }
        assert!(g.map.block[cell(site)]);
        let dock = g.units[1].p;
        assert_eq!(
            g.map.route(dock, start, radius(TRUCK)).first(),
            Some(&start)
        );
    }

    #[test]
    fn shell_bed_grows_alone_only_after_a_real_inoculation_period() {
        let (mut g, id) = ordered(SHELL);
        for _ in 0..100 {
            g.step();
            if let Some(site) = g.units.iter().find(|u| u.p == SITE) {
                let worker = g.units.iter().find(|u| u.id == id).unwrap();
                if site.growing {
                    assert_eq!(site.build, 78);
                    assert_eq!(worker.order, HARVEST);
                    assert_eq!(site.builder, 0);
                    return;
                }
                assert_eq!(worker.order, BUILD);
            }
        }
        panic!("bed never took root");
    }
}
