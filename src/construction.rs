// Sites are physical. Before groundbreaking the worker carries the paid
// kit, reserves no terrain and can be intercepted. After it, progress and
// damage live on the structure. A replacement worker can resume for free.
use super::*;
pub(super) const BUILD: u8 = 6;
pub(super) const RESUME: u8 = 23;
const BUSY: i32 = 20;
const MAX_WAIT: u32 = 18 * HZ;

impl Entity {
    fn in_reach(&self, map: &Map) -> bool {
        let r = size(self.blueprint) as f32;
        let extent = (self.p.0 - self.goal.0)
            .abs()
            .max((self.p.1 - self.goal.1).abs());
        extent >= r + 0.5 + radius(TRUCK)
            && distance(self.p, self.goal, self.blueprint)
                <= if self.faction == ARRAY { 4.75 } else { 1.85 }
            && map.los(self.p, self.goal)
    }
    fn building(&self, map: &Map) -> bool {
        self.in_reach(map)
            && (self.face - (self.goal.1 - self.p.1).atan2(self.goal.0 - self.p.0)).cos() > 0.97
    }
    pub(super) fn approach(&mut self, map: &Map, snapshot: &[Entity]) {
        if self.in_reach(map) {
            self.drive_speed = 0.;
            self.turn_to(self.goal);
            self.work += 1;
            return;
        }
        if self.bay.is_none() || self.still > 20 && self.still.is_multiple_of(10) {
            let r = size(self.blueprint) as f32 + 1.22;
            let mut positions = vec![];
            for dx in -2i32..=2 {
                for dy in -2i32..=2 {
                    if dx.abs().max(dy.abs()) != 2 {
                        continue;
                    }
                    let q = (
                        self.goal.0 + dx as f32 * r / 2.,
                        self.goal.1 + dy as f32 * r / 2.,
                    );
                    if !map.fits(q, radius(TRUCK)) || !map.los(q, self.goal) {
                        continue;
                    }
                    let crowded = snapshot.iter().any(|v| {
                        v.id != self.id
                            && mobile(v.kind)
                            && v.kind != DRONE
                            && dist(q, v.p) < radius(TRUCK) + radius(v.kind) + 0.05
                    });
                    positions.push((dist(q, self.p) + if crowded { 10. } else { 0. }, q));
                }
            }
            positions.sort_by(|a, b| a.0.total_cmp(&b.0));
            self.bay = positions.into_iter().map(|v| v.1).find(|&q| {
                map.traversable(self.p, q, radius(TRUCK))
                    || map.route(self.p, q, radius(TRUCK)).first() == Some(&q)
            });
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
            .find(|u| u.order == BUILD && u.target == self.id && u.building(map))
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
                        .any(|v| v.id == b.builder && v.order == BUILD && v.target == b.id))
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
            if f == ARRAY {
                assert!(distance(worker.p, SITE, FACTORY) > 1.85);
            }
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
