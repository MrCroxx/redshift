pub mod nav;
use nav::*;
pub const HQ: usize = 0;
pub const FACTORY: usize = 1;
pub const MINE: usize = 2;
pub const GUN: usize = 3;
pub const TRUCK: usize = 4;
pub const GUARD: usize = 5;
pub const TANK: usize = 6;
pub const DRONE: usize = 7;
pub const PRICE: [i32; 8] = [0, 120, 145, 85, 50, 45, 90, 50];
pub const RARE: [i32; 8] = [0, 10, 15, 5, 0, 0, 5, 5];
pub const TIME: [u32; 8] = [0, 120, 110, 70, 55, 45, 90, 55];
const HP: [i32; 8] = [1150, 540, 440, 260, 90, 84, 210, 70];
const ARM: [i32; 8] = [3, 2, 2, 2, 1, 0, 3, 0];
const SPEED: [f32; 8] = [0., 0., 0., 0., 2.45, 2.65, 2.05, 4.4];
const RANGE: [f32; 8] = [6., 0., 0., 6.6, 0., 4.25, 5.5, 0.];
const SIGHT: [f32; 8] = [10., 7., 8., 8., 5., 6., 6., 10.];
const IDLE: u8 = 0;
const MOVE: u8 = 1;
const PUSH: u8 = 2;
const FOCUS: u8 = 3;
const HARVEST: u8 = 7;
const REPAIR: u8 = 9;
pub const HZ: u32 = 10;
pub fn home(t: usize) -> P {
    if t == 0 {
        HOME
    } else {
        flip(HOME)
    }
}
fn size(k: usize) -> i32 {
    if k <= MINE {
        1
    } else {
        0
    }
}
fn distance(a: P, b: P, k: usize) -> f32 {
    let r = size(k) as f32;
    dist(((a.0 - b.0).abs().max(r), (a.1 - b.1).abs().max(r)), (r, r))
}
#[derive(Clone)]
pub struct Entity {
    pub id: u32,
    pub team: usize,
    pub kind: usize,
    pub p: P,
    hp: i32,
    build: u32,
    queue: Vec<usize>,
    left: u32,
    rally: Option<P>,
    order: u8,
    goal: P,
    target: u32,
    path: Vec<P>,
    dest: P,
    revision: u32,
    cd: u32,
    face: f32,
    aim: f32,
    work: u32,
    cargo: i32,
    down: bool,
    saved: bool,
    siege: bool,
    deploy: u32,
}
impl Entity {
    fn command(&mut self, order: u8, p: P, target: u32) {
        self.order = order;
        self.goal = p;
        self.target = target;
        self.reset_path();
        self.work = 0;
    }
    fn reset_path(&mut self) {
        self.path.clear();
        self.revision = u32::MAX;
    }
    fn walk(&mut self, map: &Map, to: P, others: &[Entity]) -> bool {
        let air = self.kind == DRONE;
        if self.revision != map.revision || dist(to, self.dest) > 0.65 {
            self.dest = to;
            self.path = if air { vec![to] } else { map.path(self.p, to) };
            self.revision = map.revision;
        }
        while self.path.last().is_some_and(|&p| dist(p, self.p) < 0.06) {
            self.path.pop();
        }
        let Some(&q) = self.path.last() else {
            return true;
        };
        let d = dist(q, self.p);
        let step = (SPEED[self.kind] / HZ as f32).min(d);
        let (x, y) = (self.p.0, self.p.1);
        let v = ((q.0 - x) / d, (q.1 - y) / d);
        let mut drift = (0., 0.);
        for e in others {
            if e.id == self.id
                || e.kind < TRUCK
                || e.kind == TRUCK
                || self.kind == TRUCK
                || (e.kind == DRONE) != air
            {
                continue;
            }
            let r = if e.kind == TANK || self.kind == TANK {
                0.94
            } else {
                0.68
            };
            let gap = dist(self.p, e.p);
            if gap < r && gap > 0.001 {
                let f = (r - gap) / gap;
                drift.0 += (x - e.p.0) * f;
                drift.1 += (y - e.p.1) * f;
            }
        }
        let straight = (x + v.0 * step, y + v.1 * step);
        let offset = (
            straight.0 + drift.0.clamp(-0.09, 0.09),
            straight.1 + drift.1.clamp(-0.09, 0.09),
        );
        let safe = |p: P| {
            if air {
                p.0 >= 0. && p.1 >= 0. && p.0 <= W as f32 - 1. && p.1 <= H as f32 - 1.
            } else {
                map.free(p) && map.clear(self.p, p)
            }
        };
        if d > 0.5 && safe(offset) && (air || map.clear(offset, q)) {
            self.p = offset;
        } else if safe(straight) {
            self.p = straight;
        } else {
            self.reset_path();
            return false;
        }
        self.face = v.1.atan2(v.0);
        self.aim = self.face;
        false
    }
}
#[derive(Clone, Copy)]
pub struct Shot {
    pub src: P,
    pub end: P,
    pub kind: usize,
    pub team: usize,
}
pub struct Game {
    pub map: Map,
    pub units: Vec<Entity>,
    pub tick: u32,
    pub result: i32,
    pub mats: [i32; 2],
    pub fine: [i32; 2],
    pub fog: [[u8; N]; 2],
    pub shots: Vec<Shot>,
    pub kills: [i32; 2],
    next: u32,
}
impl Default for Game {
    fn default() -> Self {
        Self::new()
    }
}
impl Game {
    pub fn new() -> Self {
        let mut g = Self {
            map: Map::new(),
            units: vec![],
            tick: 0,
            result: -1,
            mats: [215; 2],
            fine: [30; 2],
            fog: [[0; N]; 2],
            shots: vec![],
            kills: [0; 2],
            next: 1,
        };
        for t in 0..2 {
            for (k, p) in [
                (HQ, HOME),
                (FACTORY, (10., 13.)),
                (TRUCK, (4., 14.)),
                (TRUCK, (6., 12.)),
                (GUARD, (10.7, 18.35)),
                (GUARD, (9.36, 19.07)),
                (GUARD, (10.52, 19.68)),
                (TANK, (9.79, 15.46)),
                (TANK, (10.17, 16.81)),
                (TANK, (9.11, 18.12)),
                (DRONE, (8., 15.)),
            ] {
                g.spawn(t, k, if t == 0 { p } else { flip(p) }, false);
            }
        }
        g.see();
        g
    }
    fn spawn(&mut self, t: usize, k: usize, p: P, building: bool) {
        if k < TRUCK {
            self.map.mark(p, size(k), true)
        }
        let face = if t == 0 { 0. } else { std::f32::consts::PI };
        let mut u = Entity {
            id: self.next,
            team: t,
            kind: k,
            p,
            hp: if building { HP[k] / 4 } else { HP[k] },
            build: if building { TIME[k] } else { 0 },
            queue: vec![],
            left: 0,
            rally: None,
            order: IDLE,
            goal: p,
            target: 0,
            path: vec![],
            dest: p,
            revision: 0,
            cd: 0,
            face,
            aim: face,
            work: 0,
            cargo: 0,
            down: false,
            saved: false,
            siege: false,
            deploy: 0,
        };
        if k == TRUCK {
            u.order = HARVEST;
        }
        self.next += 1;
        self.units.push(u);
    }
    fn see(&mut self) {
        for fog in &mut self.fog {
            for v in fog {
                *v = (*v).min(1);
            }
        }
        for u in &self.units {
            if u.down || u.hp <= 0 {
                continue;
            }
            let r = if u.build > 0 {
                3.
            } else {
                SIGHT[u.kind]
                    + if self.map.ground[cell(u.p)] == 2 && u.kind != DRONE {
                        2.5
                    } else {
                        0.
                    }
            };
            let center = cell(u.p);
            let n = r.ceil() as usize;
            let fog = &mut self.fog[u.team];
            for y in (center / W).saturating_sub(n)..=(center / W + n).min(H - 1) {
                for x in (center % W).saturating_sub(n)..=(center % W + n).min(W - 1) {
                    let i = x + y * W;
                    if fog[i] < 2
                        && dist(pos(i), u.p) <= r
                        && (u.kind == DRONE || self.map.ground[i] == 1 || self.map.los(u.p, pos(i)))
                    {
                        fog[i] = 2;
                    }
                }
            }
        }
    }
    fn afford(&self, t: usize, k: usize) -> bool {
        self.mats[t] >= PRICE[k] && self.fine[t] >= RARE[k]
    }
    fn charge(&mut self, t: usize, k: usize) {
        self.mats[t] -= PRICE[k];
        self.fine[t] -= RARE[k];
    }
    pub fn place(&self, t: usize, k: usize, p: P) -> i32 {
        if !(FACTORY..=GUN).contains(&k) {
            return 1;
        }
        let r = size(k);
        let pad = self.map.ground[cell(p)] == 4;
        if k == MINE && !pad {
            return 3;
        }
        if !self.units.iter().any(|u| {
            u.team == t
                && !u.down
                && u.build == 0
                && ((u.kind <= MINE && dist(p, u.p) <= 9.5)
                    || (u.kind == TRUCK && dist(p, u.p) < 5.))
        }) {
            return 4;
        }
        for y in -r..=r {
            for x in -r..=r {
                let pt = (p.0 + x as f32, p.1 + y as f32);
                let i = cell(pt);
                if pt != pos(i) || self.map.block[i] || self.map.ground[i] == 4 && k != MINE {
                    return 2;
                }
                if self.fog[t][i] != 2 {
                    return 4;
                }
            }
        }
        if self.units.iter().any(|u| {
            u.kind != DRONE
                && (p.0 - u.p.0).abs() < r as f32 + 0.74
                && (p.1 - u.p.1).abs() < r as f32 + 0.74
        }) {
            return 2;
        }
        if !self.afford(t, k) {
            return 5;
        }
        0
    }
    pub fn order(&mut self, t: usize, id: u32, op: u8, p: P, arg: u32) -> i32 {
        if t > 1 || self.result >= 0 || !p.0.is_finite() || !p.1.is_finite() {
            return 1;
        }
        let p = (p.0.clamp(0., W as f32 - 1.), p.1.clamp(0., H as f32 - 1.));
        let k = arg as usize;
        if op == 6 {
            let p = pos(cell(p));
            let r = self.place(t, k, p);
            if r != 0 {
                return r;
            }
            self.charge(t, k);
            self.spawn(t, k, p, true);
            return 0;
        }
        let Some(i) = self
            .units
            .iter()
            .position(|u| u.team == t && u.id == id && !u.down && u.build == 0)
        else {
            return 1;
        };
        let kind = self.units[i].kind;
        if op == 5 {
            if !((kind == HQ && k == TRUCK) || (kind == FACTORY && (GUARD..=DRONE).contains(&k))) {
                return 1;
            }
            if self.units[i].queue.len() >= 5 {
                return 6;
            }
            if self
                .units
                .iter()
                .filter(|u| u.team == t)
                .map(|u| u.queue.len() + (u.kind >= TRUCK) as usize)
                .sum::<usize>()
                >= 55
            {
                return 7;
            }
            if !self.afford(t, k) {
                return 5;
            }
            self.charge(t, k);
            let u = &mut self.units[i];
            if u.queue.is_empty() {
                u.left = TIME[k]
            }
            u.queue.push(k);
            return 0;
        }
        if op == 11 {
            let u = &mut self.units[i];
            if let Some(k) = u.queue.pop() {
                self.mats[t] += PRICE[k];
                self.fine[t] += RARE[k];
                if u.queue.is_empty() {
                    u.left = 0;
                }
                return 0;
            }
            return 1;
        }
        if op == 10 && kind == FACTORY {
            self.units[i].rally = Some(p);
            return 0;
        }
        if kind < TRUCK {
            return 1;
        }
        if op == 8 && kind == TANK {
            let u = &mut self.units[i];
            if u.deploy > 0 {
                return 8;
            }
            u.command(IDLE, u.p, 0);
            u.deploy = if u.siege { 12 } else { 35 };
            return 0;
        }
        if self.units[i].deploy > 0 || self.units[i].siege {
            return 8;
        }
        let mut dest = p;
        match op {
            MOVE | PUSH | 4 => {}
            FOCUS => {
                if RANGE[kind] == 0. {
                    return 1;
                }
                let Some(e) = self
                    .units
                    .iter()
                    .find(|u| u.id == arg && u.team != t && self.fog[t][cell(u.p)] == 2)
                else {
                    return 1;
                };
                if kind == TANK && e.kind == DRONE {
                    return 9;
                }
                dest = e.p;
            }
            HARVEST if kind == TRUCK => {}
            REPAIR if kind == TRUCK => {
                if !self
                    .units
                    .iter()
                    .any(|u| u.id == arg && u.team == t && u.down)
                {
                    return 1;
                }
                if self
                    .units
                    .iter()
                    .any(|u| u.order == REPAIR && u.target == arg)
                {
                    return 10;
                }
                if self.units[i].cargo >= 0 {
                    if self.mats[t] < 24 {
                        return 5;
                    }
                    self.mats[t] -= 24;
                    self.units[i].cargo = -1;
                }
            }
            _ => return 1,
        }
        self.units[i].command(if op == 4 { IDLE } else { op }, dest, arg);
        0
    }
    pub fn step(&mut self) {
        if self.result >= 0 {
            return;
        }
        self.tick += 1;
        self.shots.clear();
        if self.tick.is_multiple_of(2) {
            self.see();
        }
        let snapshot = self.units.clone();
        let mut dmg = vec![0; snapshot.len()];
        let mut repairs = vec![];
        let mut births = vec![];
        for u in &mut self.units {
            let t = u.team;
            let k = u.kind;
            if u.build > 0 {
                let part = |n| HP[k] * 3 * n / (4 * TIME[k] as i32);
                u.hp += part(u.build as i32) - part(u.build as i32 - 1);
                u.build -= 1;
                continue;
            }
            if u.down {
                continue;
            }
            if u.deploy > 0 {
                u.deploy -= 1;
                if u.deploy == 0 {
                    u.siege = !u.siege;
                }
                continue;
            }
            if k == HQ || k == MINE {
                if self.tick.is_multiple_of(5) {
                    self.mats[t] += 1
                }
                if self.tick.is_multiple_of(50) {
                    self.fine[t] += 1
                }
            }
            if u.left > 0 {
                u.left -= 1;
                if u.left == 0 {
                    let p = (u.p.0 + if t == 0 { 2. } else { -2. }, u.p.1);
                    let next = u.queue[0];
                    let mut best = None;
                    let mut score = f32::MAX;
                    for y in -3..=3 {
                        for x in -3..=3 {
                            let q = (u.p.0 + x as f32, u.p.1 + y as f32);
                            if self.map.free(q) {
                                let mut sc = dist(p, q);
                                for e in &snapshot {
                                    if dist(e.p, q) < 0.8 {
                                        sc += 5.
                                    }
                                }
                                if sc < score {
                                    score = sc;
                                    best = Some(q)
                                }
                            }
                        }
                    }
                    if let Some(q) = best {
                        births.push((t, next, q, u.rally));
                        u.queue.remove(0);
                        if !u.queue.is_empty() {
                            u.left = TIME[u.queue[0]];
                        }
                    } else {
                        u.left = 1;
                    }
                }
            }
            if k == TRUCK && u.order == HARVEST {
                // Give the miners distinct approach lanes. If a building blocks
                // the dock, route to the nearest accessible edge of the site.
                let loaded = u.cargo != 0;
                let site = if loaded { home(t) } else { SITES[t * 3] };
                let lane = snapshot
                    .iter()
                    .filter(|v| v.team == t && v.order == HARVEST && v.id < u.id)
                    .count();
                if lane >= 2 && !loaded {
                    u.work = 0;
                    continue;
                }
                let lane = lane.min(1) as f32 * 2. - 1.;
                let dock = if loaded {
                    (HOME.0 + lane, HOME.1 - 2.)
                } else {
                    (SITES[0].0 + lane, SITES[0].1 + 1.)
                };
                let dock = if t == 0 { dock } else { flip(dock) };
                let to = if self.map.free(dock) { dock } else { site };
                let range = if loaded { 2.85 } else { 1.48 };
                if dist(u.p, dock) < 0.18 || (to == site && dist(u.p, site) <= range) {
                    u.work += 1;
                    if u.work >= if u.cargo == 0 { 37 } else { 6 } {
                        if u.cargo == 0 {
                            u.cargo = 12
                        } else {
                            self.mats[t] += if u.cargo < 0 { 24 } else { u.cargo };
                            u.cargo = 0;
                        }
                        u.work = 0;
                        u.reset_path();
                    }
                } else {
                    u.walk(&self.map, to, &snapshot);
                }
                continue;
            }
            if k == TRUCK && u.order == REPAIR {
                if let Some(e) = snapshot.iter().find(|e| e.id == u.target && e.down) {
                    if dist(u.p, e.p) < 1.5 && self.map.los(u.p, e.p) {
                        u.work += 1;
                        if u.work == 80 {
                            repairs.push(e.id);
                            u.cargo = 0;
                            u.command(HARVEST, home(t), 0);
                        }
                    } else {
                        u.walk(&self.map, e.p, &snapshot);
                    }
                } else {
                    u.command(HARVEST, home(t), 0);
                }
                continue;
            }
            u.cd = u.cd.saturating_sub(1);
            let mut chosen = None;
            let mut min = f32::MAX;
            let range = if u.siege { 9.5 } else { RANGE[k] };
            if range > 0. && (u.order != MOVE || k == GUARD) {
                for (i, e) in snapshot.iter().enumerate() {
                    if e.team == t || (k == TANK && e.kind == DRONE) || self.fog[t][cell(e.p)] < 2 {
                        continue;
                    }
                    let d = distance(u.p, e.p, e.kind);
                    if u.order == FOCUS && e.id == u.target {
                        u.goal = e.p;
                    }
                    // Indirect fire can use a spotter on the other side of a ridge.
                    if d > range
                        || u.siege && d < 2.5
                        || !u.siege && e.kind != DRONE && !self.map.los(u.p, e.p)
                    {
                        continue;
                    }
                    let score = if u.order == FOCUS && e.id == u.target {
                        -100.
                    } else {
                        d + if e.down {
                            12.
                        } else if e.kind < 3 {
                            5.
                        } else if e.kind == DRONE {
                            2.
                        } else {
                            0.
                        }
                    };
                    if score < min {
                        min = score;
                        chosen = Some(i);
                    }
                }
            }
            if u.order == FOCUS
                && !snapshot
                    .iter()
                    .any(|e| e.id == u.target && self.fog[t][cell(e.p)] == 2)
            {
                u.order = PUSH;
            }
            if let Some(i) = chosen {
                let e = &snapshot[i];
                let firing = (e.p.1 - u.p.1).atan2(e.p.0 - u.p.0);
                u.aim = firing;
                if u.cd == 0 {
                    let (amount, pen, cool) = match k {
                        HQ => (10, 0, 10),
                        GUN => (16, 1, 9),
                        GUARD => (8, 0, 6),
                        _ if u.siege => (56, 2, 26),
                        _ => (34, 2, 16),
                    };
                    let hit = |k: usize, n: i32| (n - (ARM[k] - pen).max(0)).max(1);
                    dmg[i] += hit(e.kind, amount);
                    if u.siege {
                        for (j, v) in snapshot.iter().enumerate() {
                            if j != i && v.kind != DRONE && dist(v.p, e.p) < 1.8 {
                                dmg[j] += hit(v.kind, 25);
                            }
                        }
                    }
                    self.shots.push(Shot {
                        src: u.p,
                        end: e.p,
                        kind: if u.siege { 8 } else { k },
                        team: t,
                    });
                    u.cd = cool;
                }
                if u.order != MOVE && (u.order != FOCUS || e.id == u.target) {
                    continue;
                }
            }
            if matches!(u.order, MOVE | PUSH | FOCUS) && u.walk(&self.map, u.goal, &snapshot) {
                u.order = IDLE;
            }
        }
        for (t, k, p, rally) in births {
            self.spawn(t, k, p, false);
            if let Some(r) = rally {
                self.units.last_mut().unwrap().command(PUSH, r, 0);
            }
        }
        let mut dead = [false; 2];
        for (u, damage) in self.units.iter_mut().zip(dmg) {
            u.hp -= damage;
            if u.hp <= 0 {
                if u.kind == TANK && !u.saved {
                    u.down = true;
                    u.saved = true;
                    u.hp = HP[TANK] / 5;
                    u.siege = false;
                    u.deploy = 0;
                    u.command(IDLE, u.p, 0);
                } else {
                    self.kills[1 - u.team] += 1;
                    if u.kind < TRUCK {
                        self.map.mark(u.p, size(u.kind), false)
                    }
                    if u.kind == HQ {
                        dead[u.team] = true;
                    }
                }
            } else if u.down && repairs.contains(&u.id) {
                u.down = false;
                u.hp = HP[TANK] * 3 / 5;
            }
        }
        self.units.retain(|u| u.hp > 0);
        self.result = match dead {
            [true, true] => 2,
            [true, false] => 1,
            [false, true] => 0,
            _ => -1,
        };
    }
}
#[cfg(target_arch = "wasm32")]
mod wasm;
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn building_snaps_charges_once_and_forces_detour() {
        let mut g = Game::new();
        let target = (11.2, 20.1);
        let tank = 7;
        g.units[tank].p = (6., 20.);
        assert_eq!(g.order(0, g.units[tank].id, MOVE, target, 0), 0);
        g.step();
        assert_eq!(g.units[tank].path, vec![target]);
        let cost = g.mats[0];
        let request = (9.34, 19.8);
        assert_eq!(g.order(0, 0, 6, request, GUN as u32), 0);
        assert_eq!(g.units.last().unwrap().p, (9., 20.));
        assert_ne!(g.order(0, 0, 6, request, GUN as u32), 0);
        assert_eq!(g.mats[0], cost - PRICE[GUN]);
        for _ in 0..50 {
            let prev = g.units[tank].p;
            g.step();
            assert!(g.map.clear(prev, g.units[tank].p));
        }
        assert!(dist(g.units[tank].p, target) < 0.06);
    }
    #[test]
    fn no_diagonal_leak_or_dead_end_loop() {
        let mut m = Map::new();
        let a = (6., 6.);
        let b = (7., 7.);
        for p in [(6., 5.), (5., 6.), (7., 6.), (6., 7.)] {
            m.mark(p, 0, true);
        }
        assert!(!m.clear(a, b));
        assert_eq!(m.path(a, b), vec![a]);
        m.mark((7., 6.), 0, false);
        assert_eq!(m.path(a, b), vec![b, (7., 6.)]);
    }
    #[test]
    fn cliff_detour_ends_on_clicked_subtile() {
        let m = Map::new();
        let mut p = (10., 18.);
        let b = (16.2, 18.1);
        assert!(!m.clear(p, b));
        for q in m.path(p, b).into_iter().rev() {
            assert!(m.clear(p, q));
            p = q;
        }
        assert_eq!(p, b);
    }
    #[test]
    fn mineral_income_capped_at_two_lanes() {
        let mut g = Game::new();
        let start = g.mats[0];
        g.spawn(0, TRUCK, (8., 20.), false);
        for _ in 0..40 {
            g.step();
        }
        assert!(dist(g.units[2].p, g.units[3].p) > 1.);
        for _ in 40..100 {
            g.step();
        }
        assert_eq!(g.mats[0], start + 20 + 24);
    }
    #[test]
    fn indirect_fire_needs_sight_and_hits_nearby_friend() {
        let mut g = Game::new();
        g.units.clear();
        g.spawn(0, TANK, (10., 18.), false);
        g.units[0].siege = true;
        g.spawn(1, TRUCK, (16., 18.), false);
        g.units[1].order = IDLE;
        g.see();
        assert!(!g.map.los(g.units[0].p, g.units[1].p));
        assert_ne!(g.fog[0][cell(g.units[1].p)], 2);
        g.step();
        assert!(g.shots.is_empty());
        g.spawn(0, DRONE, (13., 18.), false);
        g.step();
        assert_eq!(g.shots[0].kind, 8);
        assert_eq!(g.units[2].hp, HP[DRONE]);
        g.units[0].cd = 0;
        g.spawn(0, TRUCK, (16., 19.), false);
        g.step();
        let friendly = g.units.last().unwrap();
        assert_eq!(
            (friendly.team, friendly.kind, friendly.hp),
            (0, TRUCK, HP[TRUCK] - 25)
        );
    }
    #[test]
    fn only_one_truck_can_recover_a_tank() {
        let mut g = Game::new();
        g.units[7].down = true;
        g.units[7].saved = true;
        let id = g.units[7].id;
        assert_eq!(g.order(0, 3, REPAIR, HOME, id), 0);
        assert_eq!(g.order(0, 4, REPAIR, HOME, id), 10);
        assert_eq!(g.mats[0], 215 - 24);
        for _ in 0..150 {
            g.step();
        }
        assert!(!g.units[7].down);
        assert_eq!(g.units[7].hp, HP[TANK] * 3 / 5);
    }

    #[test]
    fn expansion_needs_a_pad_and_visibility_then_pays_out() {
        let mut g = Game::new();
        let pad = SITES[1];
        assert_eq!(g.place(0, MINE, (7., 21.)), 3);
        assert_eq!(g.place(0, MINE, pad), 4);
        assert_eq!(g.order(0, 3, MOVE, (12., 7.), 0), 0);
        for _ in 0..60 {
            g.step();
        }
        assert_eq!(g.order(0, 0, 6, pad, MINE as u32), 0);
        for _ in 0..TIME[MINE] {
            g.step();
        }
        let start = g.fine[0];
        for _ in 0..50 {
            g.step();
        }
        assert_eq!(g.fine[0], start + 2);
    }
    #[test]
    fn production_refund_preserves_first_order_and_rally() {
        let mut g = Game::new();
        let start = g.mats[0];
        let rally = (16., 18.);
        assert_eq!(g.order(0, 2, 10, rally, 0), 0);
        assert_eq!(g.order(0, 2, 5, HOME, GUARD as u32), 0);
        g.step();
        assert_eq!(g.order(0, 2, 5, HOME, TANK as u32), 0);
        assert_eq!(g.order(0, 2, 11, HOME, 0), 0);
        assert_eq!(g.mats[0], start - PRICE[GUARD]);
        assert_eq!(g.units[1].left, TIME[GUARD] - 1);
        for _ in 1..TIME[GUARD] {
            g.step();
        }
        let u = g.units.last().unwrap();
        assert_eq!((u.kind, u.goal, u.order), (GUARD, rally, PUSH));
    }
}
