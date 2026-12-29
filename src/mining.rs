use super::*;

pub(super) const CAPACITY: i32 = 240;
pub(super) const SHALLOW: i32 = 200;
pub(super) const PAYLOAD: i32 = 20;
pub(super) const RICH_PAYLOAD: i32 = PAYLOAD * 3 / 2;
pub(super) const CUT: u32 = 30;
pub(super) const SORTED_CUT: u32 = 20;
pub(super) const FINE_INTERVAL: u32 = 15 * HZ;
pub(super) const LOCAL_RADIUS: f32 = 9.;

impl Entity {
    fn cut_time(&self) -> u32 {
        if self.tech & research::SORTING != 0 {
            SORTED_CUT
        } else {
            CUT
        }
    }

    // Full rich loads only. A short haul preserves the extra concentrate.
    // Both the ore face and unloading truck must be local to the *same*
    // working depot. Neighbouring depots can never double-count a load.
    pub(super) fn unload_concentrate(&mut self, peers: &[Entity]) -> i32 {
        let Some(seam) = self.concentrate.take() else {
            return 0;
        };
        let local = peers.iter().any(|d| {
            d.team == self.team
                && d.depot()
                && distance(self.p, d.p, d.kind) < 1.65
                && dist(seam, d.p) <= LOCAL_RADIUS
        });
        1 + i32::from(local)
    }
}
pub(super) const DISCHARGE: u32 = 6;
const TURN: f32 = 0.32; // radians per tick, independent wheel motors

pub(super) struct Ore {
    pub remaining: Vec<i32>,
    pub capacity: Vec<i32>,
    spent: Vec<Vec<bool>>,
}

impl Ore {
    pub fn new(map: &Map, teams: usize, expedition: bool) -> Self {
        let capacity: Vec<_> = (0..map.seams.len())
            // The three closest faces give a fast start but only ten trips.
            // Taking a new belt before they empty is a real economic decision.
            .map(|i| {
                if map.rich(i) {
                    CAPACITY * 2
                } else if expedition && map.homes.iter().any(|&h| dist(map.seams[i], h) <= 8.2) {
                    SHALLOW
                } else {
                    CAPACITY
                }
            })
            .collect();
        Self {
            remaining: capacity.clone(),
            capacity,
            spent: vec![vec![false; map.seams.len()]; teams],
        }
    }
    pub(super) fn haul(
        &mut self,
        u: &mut Entity,
        map: &Map,
        peers: &[Entity],
        materials: &mut i32,
    ) {
        let loaded = u.loaded();
        let dest = u.bay;
        // The apron can receive a load along its whole perimeter. A berth
        // guides traffic but the truck need not cross another to reach a pin.
        let docked = loaded
            && peers
                .iter()
                .any(|d| d.team == u.team && d.depot() && distance(u.p, d.p, d.kind) < 1.65);
        if !docked && !dest.is_some_and(|p| !loaded && dist(u.p, p) < 0.09) {
            u.work = 0;
            if let Some(goal) = dest {
                if u.walk(map, goal, peers, false) {
                    u.reset_path();
                }
            }
            return;
        }
        u.drive_speed = 0.;
        if !loaded && !u.turn_to(u.goal) {
            return;
        }
        u.work += 1;
        if loaded && u.work >= DISCHARGE {
            // A cancelled recovery kit is still worth its original deposit.
            *materials += u.cargo + if u.kit { KIT_PRICE } else { 0 };
            u.kit = false;
            u.cargo = 0;
        } else if !loaded && u.work >= u.cut_time() {
            let seam = (u.target - 1) as usize;
            u.cargo = (if self.capacity[seam] > CAPACITY {
                RICH_PAYLOAD
            } else {
                PAYLOAD
            })
            .min(self.remaining[seam]);
            self.remaining[seam] -= u.cargo;
        } else {
            return;
        }
        u.work = 0;
        u.bay = None;
        u.reset_path();
    }
}

fn parked(v: &Entity, p: P) -> bool {
    mobile(v.kind)
        && !flying(v.kind)
        && (v.order == IDLE || v.down || v.siege)
        && dist(v.p, p) < radius(v.kind) + radius(TRUCK) + 0.04
}

// Work from the nearest accessible side. An idle vehicle or deployed tank
// can deny one face without blocking the entire deposit.
fn cutting_face(map: &Map, p: P, base: P, open: impl Fn(P) -> bool) -> Option<P> {
    [(0., 1.), (0., -1.), (1., 0.), (-1., 0.)]
        .into_iter()
        .map(|(x, y)| (p.0 + 1.2 * x, p.1 + 1.2 * y))
        .filter(|&q| map.fits(q, radius(TRUCK)) && open(q))
        .min_by(|&a, &b| dist(a, base).total_cmp(&dist(b, base)))
}

impl Game {
    // An explicit order is checked against public terrain and friendly
    // assignments only. It must not probe hidden depletion or enemy miners.
    pub(super) fn assign_seam(&mut self, i: usize, p: P, explicit: bool) -> i32 {
        let u = &self.units[i];
        let (goal, target) = if explicit {
            let Some(n) = self.map.seams.iter().position(|&q| q == pos(cell(p))) else {
                return 3;
            };
            let target = n as u32 + 1;
            if self.units.iter().any(|v| {
                v.team == u.team && v.id != u.id && v.order == HARVEST && v.target == target
            }) {
                return 13;
            }
            (self.map.seams[n], target)
        } else {
            (u.p, 0)
        };
        if u.order != HARVEST || (explicit && u.target != target) {
            self.units[i].command(HARVEST, goal, target);
        }
        0
    }

    pub(super) fn dispatch(&mut self) {
        self.relay_depots();
        let mut depots: [Vec<(P, usize)>; 3] = std::array::from_fn(|_| Vec::new());
        for u in self.units.iter().filter(|u| u.depot()) {
            depots[u.team].push((u.p, u.kind));
        }
        let closest = |team: usize, p: P| {
            depots[team]
                .iter()
                .map(|d| d.0)
                .min_by(|&a, &b| dist(a, p).total_cmp(&dist(b, p)))
                .unwrap_or(self.map.homes[team])
        };
        // Resolve faces before assigning haulers so existing and new jobs
        // use the same snapshot. Hidden blockers cannot cancel a reservation.
        let mut faces = [[None; CALDERA_SEAMS.len()]; 3];
        for (team, slots) in faces[..self.factions.len()].iter_mut().enumerate() {
            let fog = &self.fog[team];
            for (i, &p) in self.map.seams.iter().enumerate() {
                let visible = fog[cell(p)] == 2;
                if visible && self.ore.remaining[i] == 0 {
                    self.ore.spent[team][i] = true;
                }
                if self.ore.spent[team][i] {
                    continue;
                }
                slots[i] = cutting_face(&self.map, p, closest(team, p), |q| {
                    !visible
                        || !self
                            .units
                            .iter()
                            .any(|v| (v.team == team || fog[cell(v.p)] == 2) && parked(v, q))
                })
                .or_else(|| (!visible).then_some(p));
            }
        }
        let mut claimed = [[false; CALDERA_SEAMS.len()]; 3];
        for u in &mut self.units {
            if u.order != HARVEST || u.target == 0 {
                continue;
            }
            let i = (u.target - 1) as usize;
            if faces[u.team][i].is_none() {
                u.target = 0;
                if !u.loaded() {
                    u.bay = None;
                    u.reset_path();
                    u.work = 0;
                }
            } else {
                claimed[u.team][i] = true;
            }
        }
        // Reserve an unloading berth only for the loaded leg. Extra trucks
        // can work other rocks instead of waiting behind a global lane cap.
        for i in 0..self.units.len() {
            let u = &self.units[i];
            if u.order != HARVEST {
                continue;
            }
            let team = u.team;
            if u.loaded() {
                let open = |p: P| {
                    self.map.fits(p, radius(TRUCK))
                        && !self.units.iter().any(|v| {
                            v.id != u.id
                                && (v.team == team || self.fog[team][cell(v.p)] == 2)
                                && ((v.team == team && v.loaded() && v.bay == Some(p))
                                    || parked(v, p))
                        })
                };
                let ready = &depots[team];
                if u.work > 0 && ready.iter().any(|&(p, k)| distance(u.p, p, k) < 1.65) {
                    continue;
                }
                if u.bay.is_some_and(|q| {
                    open(q)
                        && ready
                            .iter()
                            .any(|&(p, k)| dist(p, q) < if k == HQ { 2.9 } else { 1.65 })
                }) {
                    continue;
                }
                // A load belongs to the truck. Find an accessible berth at the
                // nearest operational depot, retrying if a relay was cut.
                let mut bays = vec![];
                for &(base, k) in ready {
                    let r = if k == HQ { 1. } else { 0.52 };
                    for (x, y) in [
                        (-1.3, -2.45),
                        (1.3, -2.45),
                        (-2.45, -0.9),
                        (-2.45, 1.),
                        (2.45, -0.9),
                        (2.45, 1.),
                        (-1.3, 2.45),
                        (1.3, 2.45),
                    ] {
                        let q = if self.factions.len() == 2 && base == self.map.homes[team] {
                            let p = (HOME.0 + x, HOME.1 + y);
                            if team == 0 {
                                p
                            } else {
                                flip(p)
                            }
                        } else {
                            let q = self.map.local(team, (x * r, y * r));
                            (
                                q.0 - self.map.homes[team].0 + base.0,
                                q.1 - self.map.homes[team].1 + base.1,
                            )
                        };
                        if open(q) {
                            bays.push(q);
                        }
                    }
                }
                // A truck may still deliver if the launch side is the only
                // accessible wall. Prefer an open cargo bay off the ramp.
                let score = |q: P| {
                    let ramp = self.units.iter().any(|v| {
                        v.team == u.team
                            && v.kind == HQ
                            && !v.queue.is_empty()
                            && v.crosses_gate(q, radius(TRUCK))
                    });
                    dist(q, u.p) + if ramp { 4.0 } else { 0. }
                };
                bays.sort_by(|&a, &b| score(a).total_cmp(&score(b)));
                let bay = bays.into_iter().find(|&q| {
                    self.map.traversable(u.p, q, radius(TRUCK))
                        || self.map.route(u.p, q, radius(TRUCK)).first() == Some(&q)
                });
                if bay != u.bay {
                    self.units[i].reset_path();
                    self.units[i].work = 0;
                    self.units[i].bay = bay;
                }
            } else if u.target == 0 {
                let rank = |p| dist(u.p, p) + 0.7 * dist(closest(team, p), p);
                let best = self
                    .map
                    .seams
                    .iter()
                    .enumerate()
                    .filter(|&(n, _)| !claimed[team][n] && faces[team][n].is_some())
                    .min_by(|(_, a), (_, b)| rank(**a).total_cmp(&rank(**b)));
                if let Some((n, &p)) = best {
                    claimed[team][n] = true;
                    self.units[i].command(HARVEST, p, n as u32 + 1);
                }
            }
            let u = &mut self.units[i];
            if !u.loaded() && u.target > 0 {
                let face = faces[team][u.target as usize - 1];
                if u.bay != face {
                    u.bay = face;
                    u.work = 0;
                    u.reset_path();
                }
            }
        }
    }
}

impl Entity {
    // The recovery kit is carried on the service arm. Calling a loaded
    // hauler away to repair a tank must not discard its finite ore.
    pub(super) fn loaded(&self) -> bool {
        self.cargo > 0 || self.kit
    }

    // Direct mine runs use opposite sides of a curved haul road. Retain the
    // A* path for detours and whenever either swept half intersects terrain.
    pub(super) fn haul_curve(&mut self, map: &Map) {
        let d = dist(self.p, self.dest);
        if self.path.len() != 1 || d < 2.45 || self.path[0] != self.dest {
            return;
        }
        let seam = if self.team == 0 {
            self.goal
        } else {
            flip(self.goal)
        };
        let left = if map.homes.len() == 3 {
            if self.team == 2 {
                self.goal.0 > map.homes[2].0
            } else {
                (self.goal.1 < map.homes[self.team].1) == (self.team == 0)
            }
        } else {
            seam.0 < HOME.0
        };
        let offset = if left { 0.83 } else { -0.83 } / d;
        let (x, y) = self.p;
        let (dx, dy) = (self.dest.0 - x, self.dest.1 - y);
        let r = radius(TRUCK);
        for scale in [1., 0.8, 0.55] {
            let bend = (
                x + dx * 0.5 - dy * offset * scale,
                y + dy * 0.5 + dx * offset * scale,
            );
            if map.traversable(self.p, bend, r) && map.traversable(bend, self.dest, r) {
                self.path.push(bend);
                break;
            }
        }
    }

    pub(super) fn turn_to(&mut self, p: P) -> bool {
        let delta = (p.1 - self.p.1).atan2(p.0 - self.p.0) - self.face;
        let angle = delta.sin().atan2(delta.cos());
        self.face += angle.clamp(-TURN, TURN);
        self.aim = self.face;
        angle.abs() <= TURN
    }

    // A truck may steer at rest. Every nonzero displacement is along its
    // current forward axis, including when avoiding another moving hull.
    pub(super) fn drive(&mut self, map: &Map, q: P, best: Option<P>, step: f32) {
        let Some(p) = best else {
            self.drive_speed = 0.;
            self.stalled += 1;
            return;
        };
        let aligned = self.turn_to(p);
        let (s, c) = self.face.sin_cos();
        let forward = ((p.0 - self.p.0) * c + (p.1 - self.p.1) * s) / step;
        let brake = if self.path.len() == 1 {
            (dist(self.p, q) * 0.10).sqrt()
        } else {
            step
        };
        let speed = step.min(self.drive_speed + 0.065).min(brake) * forward.clamp(0., 1.).powi(2);
        let next = (self.p.0 + c * speed, self.p.1 + s * speed);
        if speed < 0.018
            || !map.traversable(self.p, next, radius(TRUCK))
            || (!aligned && !map.traversable(next, q, radius(TRUCK)))
        {
            self.drive_speed = 0.;
            if aligned {
                self.stalled += 1;
            }
            return;
        }
        self.drive_speed = speed;
        if dist(next, q) > dist(self.p, q) - speed * 0.15 {
            self.stalled += 1;
        } else {
            self.stalled = 0;
        }
        self.p = next;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rich_concentrate_must_be_mined_then_delivered_once() {
        let mut g = Game::configured([HUMAN; 2], true, false);
        let id = g.units[1].id;
        let p = g.map.seams[10];
        for i in [2, 3, 5, 6, 7] {
            g.units[i].command(IDLE, HOME, 0);
        }
        assert_eq!(g.order(0, id, HARVEST, p, 1), 0);
        let mut loaded = false;
        for _ in 0..450 {
            g.step();
            let u = &g.units[1];
            if u.concentrate.is_some() {
                assert_eq!(u.cargo, RICH_PAYLOAD);
                assert_eq!(g.fine[0], g.fine[1]);
                loaded = true;
            } else if loaded {
                assert_eq!(u.cargo, 0);
                break;
            }
        }
        assert!(loaded);
        assert_eq!(g.fine[0], g.fine[1] + 1);
        for _ in 0..6 {
            g.step();
        }
        assert_eq!(g.fine[0], g.fine[1] + 1);
    }
    #[test]
    fn shallow_faces_are_symmetric_but_the_next_belt_is_deep() {
        for g in [
            Game::configured([HUMAN, ARRAY], true, false),
            Game::configured([SHELL, HUMAN], true, true),
            Game::caldera([ARRAY, SHELL, HUMAN]),
        ] {
            for &home in g.map.homes {
                let shallow = g
                    .map
                    .seams
                    .iter()
                    .enumerate()
                    .filter(|(i, p)| dist(**p, home) <= 10. && g.ore.capacity[*i] == SHALLOW)
                    .count();
                assert_eq!(shallow, 3);
            }
            assert_eq!(
                g.ore.capacity.iter().filter(|&&n| n == SHALLOW).count(),
                3 * g.factions.len()
            );
            assert_eq!(
                g.ore.capacity.iter().filter(|&&n| n > CAPACITY).count(),
                if g.factions.len() == 3 { 18 } else { 16 }
            );
        }
        assert!(!Game::new().ore.capacity.contains(&SHALLOW));
    }

    #[test]
    fn the_receiving_depot_must_be_operational_and_local_to_the_actual_cut() {
        let mut g = Game::caldera([HUMAN, ARRAY, SHELL]);
        let mut miner = g.units[1].clone();
        let hq = g.units[0].p;
        miner.p = (hq.0 + 2.4, hq.1);
        let local = (hq.0 + LOCAL_RADIUS, hq.1);
        miner.concentrate = Some(local);
        miner.command(MOVE, (4., 13.), 0);
        assert_eq!(miner.unload_concentrate(&g.units), 2);
        assert_eq!(miner.unload_concentrate(&g.units), 0);
        miner.concentrate = Some((local.0 + 0.1, local.1));
        miner.goal = local;
        assert_eq!(miner.unload_concentrate(&g.units), 1);
        let mut duplicate = g.units[0].clone();
        duplicate.id += 200;
        let mut remote = duplicate.clone();
        remote.p = local;
        let mut cut = |a: &[Entity]| {
            miner.concentrate = Some(local);
            miner.unload_concentrate(a)
        };
        assert_eq!(cut(&[g.units[0].clone(), duplicate.clone()]), 2);
        g.units[0].build = 1;
        assert_eq!(cut(&[g.units[0].clone()]), 1);
        assert_eq!(cut(&[remote]), 1);
        duplicate.team = 1;
        assert_eq!(cut(&[duplicate.clone()]), 1);
        duplicate.team = 0;
        duplicate.kind = BEACON;
        duplicate.p = (hq.0 + 1., hq.1);
        assert_eq!(cut(&[duplicate.clone()]), 1);
        duplicate.sources[0] = 4;
        assert_eq!(cut(&[duplicate]), 2);
    }

    #[test]
    fn sorting_speeds_the_cut_without_creating_ore_or_speeding_delivery() {
        let mut g = Game::configured([ARRAY, HUMAN], true, false);
        let mut truck = g.units[1].clone();
        let seam = g.map.seams[0];
        truck.p = (seam.0 - 1.2, seam.1);
        truck.face = 0.;
        truck.bay = Some(truck.p);
        truck.target = 1;
        let before = g.ore.remaining[0];
        let mut cash = 0;
        for _ in 0..SORTED_CUT - 1 {
            g.ore.haul(&mut truck, &g.map, &[], &mut cash);
        }
        truck.tech = research::SORTING;
        assert_eq!(truck.cargo, 0);
        g.ore.haul(&mut truck, &g.map, &[], &mut cash);
        assert_eq!(truck.cargo, PAYLOAD);
        assert_eq!(g.ore.remaining[0], before - PAYLOAD);
        assert_eq!(cash, 0);
        truck.p = (HOME.0 + 2.4, HOME.1);
        for _ in 0..DISCHARGE - 1 {
            g.ore.haul(&mut truck, &g.map, &g.units, &mut cash);
        }
        assert_eq!(cash, 0);
        g.ore.haul(&mut truck, &g.map, &g.units, &mut cash);
        assert_eq!(cash, PAYLOAD);
        assert!(truck.concentrate.is_none());
    }

    #[test]
    fn every_face_is_reachable_from_either_apron_on_all_battlefields() {
        for (name, g) in [
            ("basin", Game::configured([SHELL, ARRAY], true, false)),
            ("rift", Game::configured([SHELL, ARRAY], true, true)),
            ("caldera", Game::caldera([HUMAN, SHELL, ARRAY])),
        ] {
            let r = radius(TRUCK);
            for (team, &base) in g.map.homes.iter().enumerate() {
                let apron = g.map.local(team, (-1.3, -2.45));
                assert!(g.map.fits(apron, r));
                for &p in g.map.seams {
                    let face = cutting_face(&g.map, p, base, |_| true)
                        .unwrap_or_else(|| panic!("inaccessible {name} {p:?}"));
                    // An A* fallback may stop on the nearest reachable cell.
                    // Only a route ending at the cutting or unloading face counts.
                    for (from, to) in [(apron, face), (face, apron)] {
                        let mut last = from;
                        for point in g.map.route(from, to, r).into_iter().rev() {
                            assert!(g.map.traversable(last, point, r));
                            last = point;
                        }
                        assert_eq!(last, to, "{name} team={team} ore={p:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn ore_replaces_pads_and_is_not_buildable() {
        let mut g = Game::new();
        let start = g.mats.clone();
        assert_eq!(g.order(0, 0, 6, SEAMS[0], 2), 1);
        assert_eq!(g.place(0, GUN, SEAMS[0]), 2);
        assert_eq!(g.mats, start);
        for p in SEAMS {
            assert_eq!(g.map.ground[cell(flip(p))], 3);
            assert!(g.map.block[cell(p)]);
            assert!(cutting_face(&g.map, p, HOME, |_| true).is_some(), "{p:?}");
        }
    }

    #[test]
    fn every_displacement_is_forward_and_return_tracks_have_a_separate_bend() {
        let mut g = Game::new();
        let mut outbound = [0.; 2];
        let mut inbound = [0.; 2];
        let mut turning = 0;
        for _ in 0..130 {
            let before = g.units.clone();
            g.step();
            for (u, prev) in g.units.iter().zip(before).filter(|(u, _)| u.kind == TRUCK) {
                let (x, y) = (u.p.0 - prev.p.0, u.p.1 - prev.p.1);
                let (s, c) = u.face.sin_cos();
                assert!((u.face - prev.face).abs() <= TURN + 1e-5);
                assert!(x * c + y * s >= -1e-5 && (x * s - y * c).abs() < 1e-5);
                assert!(g.map.traversable(prev.p, u.p, radius(TRUCK)));
                if u.cargo > 0 && (u.face - prev.face).abs() > 0.1 {
                    turning += 1;
                }
                if u.team == 0 && u.goal.0 != HOME.0 && (16.21..16.53).contains(&u.p.1) {
                    let lane = if u.cargo > 0 {
                        &mut inbound
                    } else {
                        &mut outbound
                    };
                    let side = usize::from(u.goal.0 > HOME.0);
                    if lane[side] == 0. {
                        lane[side] = u.p.0;
                    }
                }
            }
        }
        for (a, b) in outbound.into_iter().zip(inbound) {
            assert!(
                a > 0. && b > 0. && (a - b).abs() > 0.65,
                "outbound {a} inbound {b}"
            );
        }
        assert!(turning > 12);
        assert_eq!(g.mats, [215 + 26 + 3 * PAYLOAD; 2]);
    }

    #[test]
    fn drill_reserves_once_and_a_partial_last_load_only_pays_at_base() {
        let mut g = Game::new();
        let start = g.mats[0];
        g.ore.remaining[0] = 5;
        assert_eq!(g.order(0, 3, 4, HOME, 0), 0);
        let id = g.units[1].id;
        let other = g.units[3].id;
        assert_eq!(g.order(0, other, HARVEST, SEAMS[0], 1), 13);
        assert_eq!(g.order(0, id, HARVEST, HOME, 1), 3);
        assert_eq!(g.order(0, other, 4, HOME, 0), 0);
        let mut loaded = false;
        for _ in 0..120 {
            g.step();
            let truck = &g.units[1];
            if truck.cargo > 0 {
                assert_eq!(truck.cargo, 5);
                assert_eq!(g.ore.remaining[0], 0);
                loaded = true;
            }
            if loaded && truck.cargo == 0 {
                break;
            }
            assert_eq!(g.mats[0], start + (g.tick / 5) as i32);
        }
        assert!(loaded);
        assert_eq!(g.mats[0], start + (g.tick / 5) as i32 + 5);
        g.step();
        assert_ne!(g.units[1].goal, SEAMS[0]);
        assert_eq!(g.order(0, id, HARVEST, SEAMS[3], 1), 0);
        assert_eq!(g.units[1].goal, SEAMS[3]);
        for _ in 0..200 {
            g.step();
        }
        assert!(g.ore.remaining[3] < CAPACITY);
        assert_eq!(g.ore.remaining[0], 0);
    }

    #[test]
    fn six_miners_find_distinct_rocks_and_get_past_a_parked_tank() {
        let mut g = Game::new();
        g.spawn(0, TANK, (5.3, 18.4), false);
        let mut delivered = std::collections::BTreeSet::new();
        for tick in 0..900 {
            if tick < 210 && tick % 70 == 0 {
                assert_eq!(g.order(0, 1, 5, HOME, TRUCK as u32), 0);
            }
            let before = g.units.clone();
            g.step();
            let mut claims = std::collections::BTreeSet::new();
            for (u, v) in g
                .units
                .iter()
                .zip(before)
                .filter(|(u, _)| u.team == 0 && u.kind == TRUCK)
            {
                if u.target > 0 {
                    assert!(claims.insert(u.target));
                }
                if v.cargo > 0 && u.cargo == 0 {
                    delivered.insert(u.id);
                }
            }
        }
        assert_eq!(delivered.len(), 6);
    }

    #[test]
    fn parked_truck_blocks_one_face_but_not_the_entire_rock() {
        let mut g = Game::new();
        let seam = SEAMS[0];
        g.order(0, 3, 4, HOME, 0);
        let initial = g.units[1].bay.unwrap();
        g.order(0, 4, 4, HOME, 0);
        g.units[3].p = initial;
        g.see();
        g.step();
        assert_ne!(g.units[1].bay, Some(initial));
        let mut cut = false;
        for _ in 0..180 {
            g.step();
            if g.units[1].cargo > 0 {
                assert_eq!(g.units[1].goal, seam);
                cut = true;
            } else if cut {
                break;
            }
        }
        assert!(cut && !g.units[1].loaded());
        assert_eq!(g.mats[0], 215 + PAYLOAD + (g.tick / 5) as i32);
    }

    #[test]
    fn diverting_a_full_hauler_keeps_ore_and_refunds_only_unused_kits() {
        for cancel in [false, true] {
            let mut g = Game::new();
            g.order(0, 4, 4, HOME, 0);
            g.order(0, 2, 4, HOME, 0);
            let dead = g.units.len();
            g.spawn(0, TANK, (11., 20.), false);
            for _ in 0..50 {
                g.step();
            }
            assert_eq!(g.units[2].cargo, PAYLOAD);
            g.units[dead].down = true;
            g.units[dead].saved = true;
            let id = g.units[dead].id;
            assert_eq!(g.order(0, 3, REPAIR, HOME, id), 0);
            assert!(g.units[2].kit);
            assert_eq!(g.units[2].cargo, PAYLOAD);
            if cancel {
                assert_eq!(g.order(0, 3, HARVEST, HOME, 0), 0);
            }
            for _ in 0..300 {
                g.step();
                if g.units[2].cargo == 0 {
                    break;
                }
            }
            assert_eq!(g.units[2].cargo, 0);
            assert!(!g.units[2].kit);
            assert_eq!(g.units[dead].down, cancel);
            assert_eq!(
                g.mats[0],
                215 + (g.tick / 5) as i32 + PAYLOAD - if cancel { 0 } else { KIT_PRICE }
            );
        }
    }

    #[test]
    fn dispatch_cannot_reveal_exhaustion_on_the_far_side_of_the_map() {
        let mut g = Game::new();
        let n = SEAMS.len() - 1;
        let p = SEAMS[n];
        g.ore.remaining[n] = 0;
        assert_eq!(g.fog[0][cell(p)], 0);
        assert_eq!(g.order(0, 3, HARVEST, p, 1), 0);
        g.step();
        assert_eq!(g.units[2].goal, p);
        assert!(!g.ore.spent[0][n]);
    }
}
