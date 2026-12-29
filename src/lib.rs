mod construction;
mod detachments;
use construction::{BUILD, RESUME};
mod industry;
mod mining;
pub mod nav;
use mining::Ore;
use nav::*;
mod research;
mod roster;
pub use roster::*;
mod crew;
mod expedition;
mod production;
mod spectator;
use production::Job;
use spectator::{Change, Event};
const SALVAGE: u8 = 20;
const ROOT: u8 = 21;
const ROOT_COST: i32 = 105;
const LEAVE: u8 = 18;
const BOARD: u8 = 19;
const REFIT: u8 = 16;
const LINK: u8 = 17;
const IDLE: u8 = 0;
const MOVE: u8 = 1;
const PUSH: u8 = 2;
const FOCUS: u8 = 3;
const HARVEST: u8 = 7;
const REPAIR: u8 = 9;
const KIT_PRICE: i32 = 24;
pub const HZ: u32 = 10;
pub fn home(t: usize) -> P {
    if t == 0 {
        HOME
    } else {
        flip(HOME)
    }
}
fn size(k: usize) -> i32 {
    if k <= FACTORY || airfield(k) {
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
    pub faction: usize,
    pub p: P,
    hp: i32,
    build: u32,
    blueprint: usize,
    builder: u32,
    growing: bool,
    queue: Vec<usize>,
    job: Job,
    project: usize,
    study: u32,
    tech: u16,
    left: u32,
    rally: Option<P>,
    order: u8,
    goal: P,
    target: u32,
    path: Vec<P>,
    dest: P,
    stalled: u8,
    revision: u32,
    cd: u32,
    resin: u32,
    salvo: u32,
    face: f32,
    aim: f32,
    work: u32,
    cargo: i32,
    // Keep the cut site with the cargo across detours and new orders.
    concentrate: Option<P>,
    kit: bool,
    drive_speed: f32,
    bay: Option<P>,
    down: bool,
    saved: bool,
    siege: bool,
    deploy: u32,
    silent: bool,
    pulse: u32,
    mimic: u32,
    recovery: u32,
    station: bool,
    refit: u32,
    still: u32,
    sources: [u32; 2],
    relays: [u32; 2],
    crew_hp: i32,
    crew_id: u32,
    boarded: u32,
}
impl Entity {
    fn command(&mut self, order: u8, p: P, target: u32) {
        self.order = order;
        self.goal = p;
        self.bay = None;
        self.target = target;
        self.reset_path();
        self.work = 0;
    }
    fn reset_path(&mut self) {
        self.path.clear();
        self.revision = u32::MAX;
    }
    fn walk(&mut self, map: &Map, to: P, others: &[Entity], group: bool) -> bool {
        let air = flying(self.kind);
        if self.stalled >= 4 || self.revision != map.revision || dist(to, self.dest) > 0.65 {
            let detour = self.stalled >= 4;
            self.stalled = 0;
            self.dest = to;
            self.path = if air {
                vec![to]
            } else {
                let r = radius(self.kind);
                let obstacles = others
                    .iter()
                    .filter(|e| {
                        e.id != self.id
                            && mobile(e.kind)
                            && !flying(e.kind)
                            && dist(self.p, e.p) < 5.
                            && (detour || e.order == IDLE || e.down || e.siege)
                    })
                    .map(|e| (e.p, (r + radius(e.kind) + 0.025).min(dist(self.p, e.p))))
                    .collect::<Vec<_>>();
                let forming = group
                    && dist(self.p, to) < 10.
                    && others.iter().any(|v| {
                        v.id != self.id
                            && v.team == self.team
                            && !flying(v.kind)
                            && mobile(v.kind)
                            && dist(v.p, to) < 3.
                    });
                let path = map.path(self.p, to, r, &obstacles, forming);
                if path.is_empty() && !obstacles.is_empty() {
                    map.route(self.p, to, r)
                } else {
                    path
                }
            };
            if self.kind == TRUCK && self.order == HARVEST && !detour {
                self.haul_curve(map);
            }
            self.revision = map.revision;
        }
        // Roll through a bend once there is room to steer into the next leg.
        if self.kind == TRUCK
            && self.path.len() > 1
            && dist(*self.path.last().unwrap(), self.p) < 0.52
            && map.traversable(self.p, self.path[self.path.len() - 2], radius(TRUCK))
        {
            self.path.pop();
        }
        while self.path.last().is_some_and(|&p| dist(p, self.p) < 0.06) {
            self.path.pop();
        }
        let Some(&q) = self.path.last() else {
            return true;
        };
        let d = dist(q, self.p);
        let traction = if self.resin > 0 { 0.65 } else { 1. };
        let step =
            (self.speed() * traction * if self.silent { 0.55 } else { 1. } / HZ as f32).min(d);
        let (x, y) = (self.p.0, self.p.1);
        let v = ((q.0 - x) / d, (q.1 - y) / d);
        let r = radius(self.kind);
        let safe = |p: P| {
            if air {
                p.0 >= 0. && p.1 >= 0. && p.0 <= W as f32 - 1. && p.1 <= H as f32 - 1.
            } else {
                map.traversable(self.p, p, r)
            }
        };
        // Rank collision-free velocities. Prefer going straight and pass on
        // the right on a head-on approach. Never add speed to avoid a peer.
        let mut best = None;
        let mut score = -1.;
        for theta in [0f32, 0.42, -0.42, 0.84, -0.84, 1.22, -1.22, 1.56, -1.56] {
            let (s, c) = theta.sin_cos();
            let dir = (v.0 * c - v.1 * s, v.1 * c + v.0 * s);
            let next = (x + dir.0 * step, y + dir.1 * step);
            if !safe(next) || (!air && theta != 0. && !map.traversable(next, q, r)) {
                continue;
            }
            let mut rank = c;
            for e in others {
                if e.id == self.id || !mobile(e.kind) || flying(e.kind) != air {
                    continue;
                }
                let gap = r + radius(e.kind);
                let delta = (e.p.0 - x, e.p.1 - y);
                let t = (delta.0 * dir.0 + delta.1 * dir.1).clamp(0., step + 0.47);
                let sep = dist((x + t * dir.0, y + t * dir.1), e.p);
                if sep < gap + 0.075 {
                    if dist(next, e.p) < gap.min(dist(self.p, e.p)) - 0.0001 {
                        rank = -2.;
                        break;
                    }
                    rank -= (gap + 0.075 - sep) * 1.8;
                }
            }
            if rank > score {
                score = rank;
                best = Some(next)
            }
            if score > 0.999 {
                break;
            }
        }
        if self.kind == TRUCK {
            self.drive(map, q, best, step);
            return false;
        }
        if let Some(p) = best {
            self.p = p;
        }
        if dist(self.p, q) > d - step * 0.22 {
            self.stalled += 1
        } else {
            self.stalled = 0
        }
        self.face = v.1.atan2(v.0);
        self.aim = self.face;
        false
    }
}
#[derive(Clone, Copy)]
pub struct Shot {
    pub source: u32,
    pub target: u32,
    pub salvo: u32,
    pub bounce: Option<(u32, P)>,
    pub src: P,
    pub end: P,
    pub kind: usize,
    pub team: usize,
}
#[derive(Clone, Copy)]
pub struct Pickup {
    pub p: P,
    pub team: usize,
    pub kind: usize,
    pub still: u32,
}
pub struct Game {
    pub map: Map,
    ore: Ore,
    pub units: Vec<Entity>,
    pub tick: u32,
    pub result: i32,
    pub mats: Vec<i32>,
    pub fine: Vec<i32>,
    pub fog: Vec<[u8; N]>,
    pub shots: Vec<Shot>,
    pub events: Vec<Event>,
    pub pickups: Vec<Pickup>,
    pub kills: Vec<i32>,
    pub factions: Vec<usize>,
    pub expedition: bool,
    next: Vec<u32>,
    active: u8,
    rescue: Vec<u32>,
    tech: Vec<u16>,
}
impl Default for Game {
    fn default() -> Self {
        Self::new()
    }
}
impl Game {
    pub fn new() -> Self {
        Self::configured([HUMAN; 2], false, false)
    }
    pub fn configured(factions: [usize; 2], expedition: bool, rift: bool) -> Self {
        Self::start(&factions, expedition, Map::battlefield(rift))
    }
    pub fn caldera(factions: [usize; 3]) -> Self {
        Self::start(&factions, true, Map::caldera())
    }
    fn start(factions: &[usize], expedition: bool, map: Map) -> Self {
        let n = factions.len();
        let mut g = Self {
            factions: factions.to_vec(),
            expedition,
            ore: Ore::new(&map, n, expedition),
            map,
            units: vec![],
            tick: 0,
            result: -1,
            mats: vec![215; n],
            fine: vec![30; n],
            fog: vec![[0; N]; n],
            shots: vec![],
            events: vec![],
            pickups: vec![],
            kills: vec![0; n],
            next: (1..=n as u32).collect(),
            active: (1 << n) - 1,
            rescue: vec![0; n],
            tech: vec![0; n],
        };
        for t in 0..n {
            g.spawn(t, HQ, g.map.homes[t], false);
            let apron = if n == 3 {
                [(-3., -3.), (-4., 0.), (-3., 3.)]
            } else {
                [(-3., -3.), (0., -4.), (3., -3.)]
            };
            for p in apron {
                g.spawn(t, TRUCK, g.map.local(t, p), false);
            }
        }
        g.see();
        g.dispatch();
        g
    }
    fn spawn(&mut self, t: usize, k: usize, p: P, building: bool) {
        self.insert(t, k, p, building, 0);
    }
    fn insert(&mut self, t: usize, k: usize, p: P, building: bool, returning: u32) {
        if !mobile(k) {
            self.map.mark(p, size(k), true)
        }
        let mut face = match t {
            0 => 0.,
            1 => std::f32::consts::PI,
            _ => std::f32::consts::FRAC_PI_2,
        };
        if matches!(k, HQ | FACTORY) {
            face = production::frontage(self, t, p, k);
        } else if k == TRUCK {
            face -= if self.factions.len() == 3 {
                std::f32::consts::PI
            } else {
                std::f32::consts::FRAC_PI_2
            };
        }
        let faction = self.factions[t];
        let spec = profile(faction, k);
        // Own serials must not skip a number when the opponent queues or
        // constructs something in fog. Keep classic recordings on their
        // original counter and use a separate stream per expedition commander.
        let id = if returning != 0 {
            returning
        } else {
            let stream = if self.expedition { t } else { 0 };
            let id = self.next[stream];
            self.next[stream] += if self.expedition {
                self.factions.len() as u32
            } else {
                1
            };
            id
        };
        let mut u = Entity {
            faction,
            station: false,
            refit: 0,
            still: 0,
            sources: [0; 2],
            relays: [0; 2],
            crew_hp: if faction == SHELL && (k == TRUCK || crewed(k)) {
                profile(SHELL, PILOT).hp
            } else {
                0
            },
            boarded: 0,
            crew_id: 0,
            id,
            team: t,
            kind: k,
            p,
            hp: if building {
                spec.hp - spec.hp * 3 / 4
            } else {
                spec.hp
            },
            blueprint: 0,
            builder: 0,
            growing: false,
            build: if building { TIME[k] } else { 0 },
            queue: vec![],
            job: Job::default(),
            tech: self.tech[t],
            project: 0,
            study: 0,
            left: 0,
            rally: None,
            order: IDLE,
            goal: p,
            target: 0,
            path: vec![],
            dest: p,
            stalled: 0,
            revision: 0,
            cd: 0,
            resin: 0,
            salvo: 0,
            face,
            aim: face,
            work: 0,
            cargo: 0,
            concentrate: None,
            kit: false,
            drive_speed: 0.,
            bay: None,
            down: false,
            saved: false,
            siege: false,
            deploy: 0,
            silent: false,
            pulse: 0,
            mimic: 0,
            recovery: 0,
        };
        if k == TRUCK {
            u.order = HARVEST;
        }
        self.units.push(u);
    }
    fn see(&mut self) {
        for fog in &mut self.fog {
            for v in fog {
                *v = (*v).min(1);
            }
        }
        for u in &self.units {
            if u.down || u.vacant() || u.hp <= 0 {
                continue;
            }
            let r = if u.build > 0 {
                3.
            } else {
                u.sight()
                    + if self.map.ground[cell(u.p)] == 2 && !flying(u.kind) {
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
                        && dist(pos(i), u.p)
                            <= if self.expedition
                                && self.map.ground[center] != 2
                                && !flying(u.kind)
                                && self.map.ground[i] == 2
                            {
                                (r - 1.75).max(2.)
                            } else {
                                r
                            }
                        && (flying(u.kind) || self.map.ground[i] == 1 || self.map.los(u.p, pos(i)))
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
        self.site(t, k, p, None)
    }
    fn site(&self, t: usize, k: usize, p: P, root: Option<u32>) -> i32 {
        if t >= self.factions.len()
            || self.active & (1 << t) == 0
            || !constructible(k)
            || (!self.expedition && k > DRONE)
            || !allowed(self.factions[t], k)
        {
            return 1;
        }
        let required = self.unlock(t, k);
        if required != 0 {
            return required;
        }
        let r = size(k);
        if !self.units.iter().any(|u| {
            u.team == t
                && !u.down
                && u.build == 0
                && ((u.kind <= FACTORY && dist(p, u.p) <= 9.5)
                    || (u.kind == TRUCK && dist(p, u.p) < 5.))
        }) {
            return 4;
        }
        // Ask for sight before consulting dynamic occupancy. Even a hull
        // centred just outside the footprint can overlap it. Reject the
        // whole request uniformly when a centre could be in fog.
        if self.expedition {
            for y in -r - 1..=r + 1 {
                for x in -r - 1..=r + 1 {
                    let i = cell((p.0 + x as f32, p.1 + y as f32));
                    if self.fog[t][i] != 2 && matches!(self.map.ground[i], 0 | 2) {
                        return 4;
                    }
                }
            }
        }
        for y in -r..=r {
            for x in -r..=r {
                let pt = (p.0 + x as f32, p.1 + y as f32);
                let i = cell(pt);
                if pt != pos(i) || self.map.block[i] {
                    return 2;
                }
                if self.fog[t][i] != 2 {
                    return 4;
                }
            }
        }
        if self.units.iter().any(|u| {
            Some(u.id) != root
                && !flying(u.kind)
                && (p.0 - u.p.0).abs() < r as f32 + 0.5 + radius(u.kind)
                && (p.1 - u.p.1).abs() < r as f32 + 0.5 + radius(u.kind)
        }) {
            return 2;
        }
        let funded = if root.is_some() {
            self.mats[t] >= ROOT_COST
        } else {
            self.afford(t, k)
        };
        if !funded {
            return 5;
        }
        0
    }
    pub fn order(&mut self, t: usize, id: u32, op: u8, p: P, arg: u32) -> i32 {
        if t >= self.factions.len()
            || self.active & (1 << t) == 0
            || self.result >= 0
            || !p.0.is_finite()
            || !p.1.is_finite()
        {
            return 1;
        }
        let p = (p.0.clamp(0., W as f32 - 1.), p.1.clamp(0., H as f32 - 1.));
        let k = arg as usize;
        let Some(i) = self
            .units
            .iter()
            .position(|u| u.team == t && u.id == id && !u.down && !u.vacant() && u.build == 0)
        else {
            return 1;
        };
        let kind = self.units[i].kind;
        let faction = self.factions[t];
        if self.units[i].refit > 0 {
            return 14;
        }
        if self.units[i].order == BUILD {
            if !matches!(op, MOVE | 4 | 11) && !(op == HARVEST && arg == 0) {
                return 20;
            }
            self.drop_project(i);
            if op == 11 || op == HARVEST {
                return 0;
            }
        }
        if op == BUILD {
            return self.commission(i, k, p, 0);
        }
        if op == RESUME && arg > 0 {
            return self.commission(i, 0, p, arg);
        }
        if op == production::EXPEDITE {
            return self.expedite(i);
        }
        if op == research::ORDER {
            return self.research(i, k);
        }
        if op == ROOT {
            return self.root_colony(i);
        }
        if op == SALVAGE {
            if !self.expedition || faction != HUMAN || kind != TRUCK {
                return 1;
            }
            if self.units[i].cargo > 0 || self.units[i].kit {
                return 15;
            }
            let at = self.units[i].p;
            self.units[i].command(SALVAGE, at, 0);
            return 0;
        }
        if matches!(op, LEAVE | BOARD) {
            return self.transfer_order(i, op, arg);
        }
        if self.units[i].order == LEAVE && op != 4 {
            return 14;
        }
        if op == 5 {
            if (!self.expedition && k > DRONE) || !allowed(faction, k) || producer(k) != Some(kind)
            {
                return 1;
            }
            let required = self.unlock(t, k);
            if required != 0 {
                return required;
            }
            if self.units[i].queue.len() >= 5 {
                return 6;
            }
            if self.at_cap(t) {
                return 7;
            }
            if !self.afford(t, k) {
                return 5;
            }
            self.charge(t, k);
            let u = &mut self.units[i];
            if u.queue.is_empty() {
                u.start_job(TIME[k]);
            }
            u.queue.push(k);
            return 0;
        }
        if op == 11 {
            let u = &mut self.units[i];
            if let Some(k) = u.queue.pop() {
                self.mats[t] += PRICE[k];
                self.fine[t] += RARE[k];
                if u.queue.len() < 2 {
                    u.job.incubation = 0;
                }
                if u.queue.is_empty() {
                    u.start_job(0);
                }
                return 0;
            }
            return 1;
        }
        if op == 10 && (kind == FACTORY || airfield(kind)) {
            self.units[i].rally = Some(p);
            return 0;
        }
        if op == REFIT {
            return self.convert(i);
        }
        if op == LINK {
            return self.connect(i, arg);
        }
        if op == 14
            && scans(kind) != 0
            && (kind != FAN || (self.units[i].station && self.units[i].deploy == 0))
        {
            let u = &mut self.units[i];
            if u.recovery > 0 {
                return 11;
            }
            u.recovery = scans(kind);
            u.pulse = 11;
            return 0;
        }
        if !mobile(kind) {
            return 1;
        }
        if matches!(op, 12 | 13)
            && matches!(kind, GUARD | TANK | LISTENER | AUGUR | LANCE | SKITTER)
        {
            let u = &mut self.units[i];
            if u.deploy > 0 || u.siege {
                return 8;
            }
            u.silent = op == 12;
            if u.silent && matches!(u.order, PUSH | FOCUS) {
                u.command(MOVE, u.goal, 0);
            }
            return 0;
        }
        if op == 15 && kind == DRONE {
            let u = &mut self.units[i];
            if u.recovery > 0 {
                return 11;
            }
            u.recovery = scans(kind);
            u.mimic = 61;
            return 0;
        }
        if self.units[i].silent && matches!(op, PUSH | FOCUS | 8) {
            return 12;
        }
        if op == 8 && (kind == FAN || (kind == TRUCK && faction == ARRAY)) {
            let u = &mut self.units[i];
            if u.deploy > 0 {
                return 8;
            }
            if u.cargo > 0 {
                return 15;
            }
            u.command(IDLE, u.p, 0);
            u.deploy = if u.station { 10 } else { 40 };
            return 0;
        }
        if op == 8 && kind == TANK && faction != ARRAY {
            let u = &mut self.units[i];
            if u.deploy > 0 {
                return 8;
            }
            u.command(IDLE, u.p, 0);
            u.deploy = if u.siege { 12 } else { 35 };
            return 0;
        }
        if self.units[i].deploy > 0 || self.units[i].siege || self.units[i].station {
            return 8;
        }
        let mut dest = p;
        match op {
            MOVE | PUSH | 4 => {}
            FOCUS => {
                if profile(faction, kind).range == 0. {
                    return 1;
                }
                let Some(e) = self
                    .units
                    .iter()
                    .find(|u| u.id == arg && u.team != t && self.fog[t][cell(u.p)] == 2)
                else {
                    return 1;
                };
                if !profile(faction, kind).air && flying(e.kind) {
                    return 9;
                }
                dest = e.p;
            }
            HARVEST if kind == TRUCK => return self.assign_seam(i, p, arg != 0),
            REPAIR if kind == TRUCK && faction == HUMAN => {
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
                if !self.units[i].kit {
                    if self.mats[t] < KIT_PRICE {
                        return 5;
                    }
                    self.mats[t] -= KIT_PRICE;
                    self.units[i].kit = true;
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
        self.events.clear();
        self.dispatch();
        let snapshot = self.units.clone();
        let mut dmg = vec![[0; 3]; snapshot.len()];
        let mut patch = vec![0; snapshot.len()];
        let mut coated = vec![0u32; snapshot.len()];
        let mut repairs = vec![];
        let cover = detachments::shell_cover(&snapshot, &self.map);
        let mut births = vec![];
        let mut paid = [false; 3];
        for (index, u) in self.units.iter_mut().enumerate() {
            let t = u.team;
            let k = u.kind;
            let spec = profile(u.faction, k);
            if k != BEACON {
                u.sources = [0; 2];
            }
            u.relays = [0; 2];
            u.boarded = 0;
            if u.build > 0 {
                if !u.supplied(&snapshot, &self.map) {
                    continue;
                }
                let part = |n| spec.hp * 3 * n / (4 * TIME[k] as i32);
                u.hp += part(u.build as i32) - part(u.build as i32 - 1);
                u.build -= 1;
                // Expose the handoff on the very tick resume becomes
                // invalid, even when the seed carrier dies on that tick.
                if u.faction == SHELL && u.autonomous() {
                    u.growing = true;
                    u.builder = 0;
                }
                if u.build == 0 {
                    self.events.push(Event::new(Change::Built, u, 0));
                }
                continue;
            }
            if u.down || u.vacant() {
                continue;
            }
            if matches!(u.order, LEAVE | BOARD) {
                u.transfer_step(&snapshot, &self.map);
                continue;
            }
            u.recovery = u.recovery.saturating_sub(1);
            u.pulse = u.pulse.saturating_sub(1);
            u.mimic = u.mimic.saturating_sub(1);
            if u.refit > 0 {
                u.refit -= 1;
                if u.refit == 0 {
                    u.kind = if k == TRUCK { WARDEN } else { TRUCK };
                    self.events.push(Event::new(Change::Converted, u, 0));
                    u.command(if u.kind == TRUCK { HARVEST } else { IDLE }, u.p, 0);
                }
                continue;
            }
            if u.deploy > 0 {
                u.deploy -= 1;
                if u.deploy == 0 {
                    if k == TANK {
                        u.siege = !u.siege;
                    } else {
                        u.station = !u.station;
                    }
                }
                continue;
            }
            if k == HQ && !paid[t] {
                paid[t] = true;
                if self.tick.is_multiple_of(5) {
                    self.mats[t] += 1
                }
                if self.tick.is_multiple_of(if self.expedition {
                    mining::FINE_INTERVAL
                } else {
                    50
                }) {
                    self.fine[t] += 1
                }
            }
            u.manufacture(self.tick, &snapshot, &mut births, &self.map);
            if u.order == LINK {
                if let Some(factory) = snapshot
                    .iter()
                    .find(|v| v.id == u.target && v.kind == FACTORY)
                {
                    if !u.connected(factory, &self.map) {
                        u.approach(&self.map, &snapshot);
                    } else {
                        u.sources[0] = factory.id;
                    }
                } else {
                    u.command(HARVEST, u.p, 0);
                }
                continue;
            }
            if k == TENDER && self.tick.is_multiple_of(HZ) && self.mats[t] > 0 {
                if let Some((patient, id)) = u.maintenance(&snapshot, &self.map, &patch) {
                    self.mats[t] -= 1;
                    patch[patient] += if u.adapted() { 13 } else { 8 };
                    u.sources[0] = id;
                }
            }
            if k == REEF && self.tick.is_multiple_of(10) && self.mats[t] > 0 {
                if let Some((index, target)) = u.restoration(&snapshot, &self.map) {
                    self.mats[t] -= 1;
                    // The bed can reline a shell from both sides while empty.
                    patch[index] += if snapshot[index].vacant() { 12 } else { 5 };
                    u.sources[0] = target;
                }
            }
            if u.order == BUILD {
                u.approach(&self.map, &snapshot);
                continue;
            }
            if k == TRUCK && u.order == HARVEST {
                let load = u.cargo;
                self.ore.haul(u, &self.map, &snapshot, &mut self.mats[t]);
                // Only a completed rich cut carries concentrate. A wreck
                // worth the same amount or a refund is not a mineral load.
                if self.expedition && load == 0 && u.cargo == mining::RICH_PAYLOAD {
                    u.concentrate = Some(self.map.seams[(u.target - 1) as usize]);
                }
                if load > 0 && u.cargo == 0 {
                    let precision = u.unload_concentrate(&snapshot);
                    self.fine[t] += precision;
                    self.events.push(Event {
                        precision,
                        ..Event::new(Change::Delivery, u, load)
                    });
                }
                continue;
            }
            if k == TRUCK && u.order == REPAIR {
                if let Some(e) = snapshot.iter().find(|e| e.id == u.target && e.down) {
                    if dist(u.p, e.p) <= radius(e.kind) + radius(TRUCK) + 0.23
                        && self.map.los(u.p, e.p)
                    {
                        u.drive_speed = 0.;
                        if !u.turn_to(e.p) {
                            u.work = 0;
                            continue;
                        }
                        u.work += 1;
                        if u.work == 80 {
                            repairs.push(e.id);
                            u.kit = false;
                            u.command(HARVEST, self.map.homes[t], 0);
                        }
                    } else {
                        u.work = 0;
                        u.walk(&self.map, e.p, &snapshot, false);
                    }
                } else {
                    u.command(HARVEST, self.map.homes[t], 0);
                }
                continue;
            }
            u.cd = u.cd.saturating_sub(1);
            let mut chosen = None;
            let mut min = f32::MAX;
            let range = if u.siege { 9.5 } else { spec.range };
            let aa = u.anti_air();
            let mut lock = None;
            if !u.silent && range > 0. && (u.order != MOVE || moves_firing(u.faction, k)) {
                for (i, e) in snapshot.iter().enumerate() {
                    if e.team == t || (!spec.air && flying(e.kind)) || self.fog[t][cell(e.p)] < 2 {
                        continue;
                    }
                    let d = distance(u.p, e.p, e.kind);
                    if u.order == FOCUS && e.id == u.target {
                        u.goal = e.p;
                    }
                    // Indirect fire can use a spotter on the other side of a ridge.
                    let cross = if (coordinated(k) || (k == TANK && u.faction == ARRAY))
                        && d <= range + u.fix_bonus()
                    {
                        u.crossfix(e, &snapshot, &self.map)
                    } else {
                        None
                    };
                    let reach = if cross.is_some() {
                        range + u.fix_bonus()
                    } else if flying(e.kind) {
                        aa.map_or(range, |gun| gun.0)
                    } else {
                        range
                    };
                    if d > reach
                        || d < min_range(k)
                        || u.siege && d < 2.5
                        || !u.siege
                            && !indirect(k)
                            && !flying(k)
                            && !flying(e.kind)
                            && !self.map.los(u.p, e.p)
                    {
                        continue;
                    }
                    let score = if u.order == FOCUS && e.id == u.target {
                        -100.
                    } else if aa.is_some() && flying(e.kind) {
                        -10. + d
                    } else {
                        d + if e.down || e.vacant() {
                            12.
                        } else if e.kind < 3 {
                            5.
                        } else if flying(e.kind) {
                            2.
                        } else {
                            0.
                        }
                    };
                    if score < min {
                        min = score;
                        chosen = Some(i);
                        lock = cross;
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
                if let Some(pair) = lock {
                    u.sources = pair.observers;
                    u.relays = pair.relays;
                }
                let firing = (e.p.1 - u.p.1).atan2(e.p.0 - u.p.0);
                u.aim = firing;
                if u.cd == 0 {
                    let (amount, pen, cool) = if u.siege {
                        (56, 2, 26)
                    } else if let Some((_, n, p, c)) = aa.filter(|_| flying(e.kind)) {
                        (n, p, c)
                    } else {
                        (
                            spec.damage,
                            spec.pen,
                            if lock.is_some() {
                                spec.cycle.saturating_sub(4)
                            } else {
                                spec.cycle
                            },
                        )
                    };
                    let pen = pen + u.penetration();
                    let hit = |v: &Entity, n: i32| {
                        let f = (u.p.1 - v.p.1).atan2(u.p.0 - v.p.0);
                        let arm = v.defence((f - v.aim).cos());
                        (n - (arm - pen).max(0)).max(1)
                    };
                    let bonus = if self.expedition {
                        impact_bonus(k, e.kind)
                    } else {
                        0
                    };
                    let calibrated = if lock.is_some() { lock_damage(k) } else { 0 };
                    let dealt =
                        (hit(e, amount + u.strike() + bonus + calibrated) - cover[i]).max(1);
                    dmg[i][t] += dealt;
                    if k == LEECH && mobile(e.kind) && !e.vacant() && !e.down {
                        patch[index] += dealt.min(e.hp).min(if u.adapted() { 9 } else { 5 });
                    }
                    if k == BORER && !mobile(e.kind) {
                        patch[index] += BORER_PATCH.min(e.hp).min(dealt);
                    }
                    let mut bounce = None;
                    if let Some((reach, secondary)) = chain(k) {
                        // A single targeted discharge can only hop to another
                        // visible ground contact. Keep the exact endpoint on
                        // the spectator tape even if both targets die.
                        if let Some((j, v)) = snapshot
                            .iter()
                            .enumerate()
                            .filter(|(j, v)| {
                                *j != i
                                    && v.team != t
                                    && !flying(v.kind)
                                    && self.fog[t][cell(v.p)] == 2
                                    && dist(v.p, e.p) <= reach
                                    && self.map.los(e.p, v.p)
                            })
                            .min_by(|(_, a), (_, b)| dist(a.p, e.p).total_cmp(&dist(b.p, e.p)))
                        {
                            dmg[j][t] += v.splash(hit(v, secondary));
                            bounce = Some((v.id, v.p));
                        }
                    }
                    if mobile(e.kind) && (flying(e.kind) == (k == WASP)) {
                        coated[i] = coated[i].max(coating(k));
                    }
                    // A direct hit from a coiled shell gums up ground locomotion.
                    // Apply it after both sides move, so turn order cannot
                    // change the duration. Further hits refresh the coating.
                    if k == TANK
                        && u.faction == SHELL
                        && !u.siege
                        && mobile(e.kind)
                        && !flying(e.kind)
                    {
                        coated[i] = coated[i].max(u.resin_ticks());
                    }
                    // An unguided tower round has no secondary effect. Physical
                    // splash cannot be used to identify unseen targets.
                    let area = if u.siege {
                        Some((1.8, 25, true))
                    } else if k == OBELISK && lock.is_none() {
                        None
                    } else {
                        burst(k)
                    };
                    if let Some((radius, splash, friendly)) = area {
                        for (j, v) in snapshot.iter().enumerate() {
                            if j != i
                                && !flying(v.kind)
                                && dist(v.p, e.p) < radius
                                && (friendly || (v.team != t && self.map.los(e.p, v.p)))
                            {
                                dmg[j][t] += v.splash(hit(v, splash));
                            }
                        }
                    }
                    self.shots.push(Shot {
                        source: u.id,
                        bounce,
                        target: e.id,
                        salvo: u.salvo,
                        src: u.p,
                        end: e.p,
                        kind: if u.siege { 8 } else { k },
                        team: t,
                    });
                    u.cd = cool;
                    u.salvo += 1;
                }
                if u.order != MOVE && (u.order != FOCUS || e.id == u.target) {
                    continue;
                }
            }
            let firing_aim = chosen.map(|_| u.aim);
            if matches!(u.order, MOVE | PUSH | FOCUS)
                && u.walk(
                    &self.map,
                    u.goal,
                    &snapshot,
                    self.expedition && u.order == PUSH,
                )
            {
                u.order = IDLE;
            }
            // Steering updates the hull. A mobile weapon retains its
            // real firing bearing through the step.
            if let Some(aim) = firing_aim {
                u.aim = aim;
            }
        }
        // Store acoustics at the instant of firing. A station built later
        // in this decision interval cannot retrospectively hear a shot.
        self.pickups.clear();
        if self.expedition && !self.shots.is_empty() {
            self.pickups.extend(
                snapshot
                    .iter()
                    .filter(|v| {
                        matches!(
                            v.kind,
                            LISTENER | MICROPHONE | AUGUR | WELL | PILOT | SNARE | HOLLOW
                        ) && v.build == 0
                            && !v.down
                    })
                    .map(|v| Pickup {
                        p: v.p,
                        team: v.team,
                        kind: v.kind,
                        still: v.still,
                    }),
            );
        }
        // Resolve simultaneous steps in rotating priority order. The
        // accepted centres also reserve every new unit's spawn location.
        let mut occupied: Vec<_> = snapshot.iter().map(|e| (e.kind, e.p)).collect();
        occupied.extend(births.iter().map(|v| (v.kind, v.pos)));
        let n = self.units.len();
        for pass in 0..n {
            let i = (pass + self.tick as usize) % n;
            let u = &mut self.units[i];
            let prev = snapshot[i].p;
            if !mobile(u.kind) || prev == u.p {
                continue;
            }
            let mut limit = 1f32;
            let v = (u.p.0 - prev.0, u.p.1 - prev.1);
            let vv = v.0 * v.0 + v.1 * v.1;
            for (j, &(k, p)) in occupied.iter().enumerate() {
                if j == i || !mobile(k) || flying(k) != flying(u.kind) {
                    continue;
                }
                let delta = (p.0 - prev.0, p.1 - prev.1);
                let along = delta.0 * v.0 + delta.1 * v.1;
                if along <= 0. {
                    continue;
                }
                let gap = radius(k) + radius(u.kind);
                let c = delta.0 * delta.0 + delta.1 * delta.1 - gap * gap;
                let disc = along * along - vv * c;
                if disc > 0. {
                    limit = limit.min(((along - disc.sqrt()) / vv - 0.0001).max(0.))
                }
            }
            u.p = (prev.0 + v.0 * limit, prev.1 + v.1 * limit);
            if limit < 0.1 {
                u.drive_speed = 0.;
                u.stalled = 4;
            }
            occupied[i].1 = u.p;
        }
        for release in births {
            self.spawn(release.team, release.kind, release.pos, false);
            let u = self.units.last_mut().unwrap();
            u.face = release.face;
            u.aim = release.face;
            // The training receipt identifies the exact gate. Two neighbouring
            // factories can finish the same chassis on the same tick.
            self.events
                .push(Event::new(Change::Trained, u, release.producer as i32));
            if let Some(r) = release.rally {
                u.command(PUSH, r, 0);
            }
        }
        let mut lost = 0u8;
        for (i, (u, damage)) in self.units.iter_mut().zip(dmg).enumerate() {
            u.resin = coated[i].max(u.resin.saturating_sub(1));
            if u.p == snapshot[i].p {
                u.still = u.still.saturating_add(1);
            } else {
                u.still = 0;
            }
            u.hp =
                (u.hp + patch[i]).min(profile(u.faction, u.kind).hp) - damage.iter().sum::<i32>();
            if u.hp <= 0 {
                if matches!(u.kind, TANK | BREAKER | FLAK | RAM | HOWLER)
                    && u.faction == HUMAN
                    && !u.saved
                {
                    u.down = true;
                    u.silent = false;
                    u.saved = true;
                    self.events.push(Event::new(Change::Disabled, u, 0));
                    u.hp = profile(HUMAN, u.kind).hp / 5;
                    u.siege = false;
                    u.deploy = 0;
                    u.command(IDLE, u.p, 0);
                } else {
                    // Duels keep the historical opponent-loss score. In a
                    // three-way exchange credit the greatest hostile damage
                    // this tick, counting indirect splash but not self-kills.
                    if self.factions.len() == 2 {
                        self.kills[1 - u.team] += 1;
                    } else if let Some(winner) = (0..3)
                        .filter(|&t| t != u.team && damage[t] > 0)
                        .max_by_key(|&t| (damage[t], (t + self.tick as usize) % 3))
                    {
                        self.kills[winner] += 1;
                    }
                    self.events.push(Event::new(Change::Lost, u, 0));
                    if !mobile(u.kind) {
                        self.map.mark(u.p, size(u.kind), false)
                    }
                    if u.kind <= FACTORY || u.kind == TRUCK {
                        lost |= 1 << u.team;
                    }
                }
            } else if u.down && repairs.contains(&u.id) {
                u.down = false;
                u.hp = profile(HUMAN, u.kind).hp * 3 / 5;
                self.events.push(Event::new(Change::Repaired, u, 0));
            }
        }
        self.units.retain(|u| u.hp > 0);
        self.ground_projects();
        self.recover_wrecks();
        self.resolve_defeats(lost);
        if self.expedition {
            self.finish_transfers();
            self.study();
        }
        self.see();
        // Draw is the first unused team index. Team 2 can win a free-for-all.
        self.result = match self.active.count_ones() {
            0 => self.factions.len() as i32,
            1 => self.active.trailing_zeros() as i32,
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
    fn hull_clearance_distinguishes_infantry_and_vehicle_passes() {
        let mut map = Map::new();
        map.block.fill(false);
        for x in [7, 9] {
            for y in 0..H {
                map.block[x + y * W] = true;
            }
        }
        let a = (8., 3.);
        let b = (8., 23.);
        assert_eq!(map.route(a, b, radius(GUARD)), vec![b]);
        for kind in [TANK, TRUCK] {
            assert!(!map.fits(a, radius(kind)));
            assert!(map.route(a, b, radius(kind)).is_empty());
        }
        for y in 0..H {
            map.block[9 + y * W] = false;
            map.block[10 + y * W] = true;
        }
        let r = radius(TANK);
        assert!(map.traversable((8.5, 3.), (8.5, 23.), r));
        assert!(!map.traversable((8.5, 3.), b, r));
    }
    #[test]
    fn each_faction_starts_with_only_a_base_and_three_independent_miners() {
        for (expedition, rift) in [(false, false), (true, false), (true, true)] {
            for faction in [HUMAN, SHELL, ARRAY] {
                let mut g = Game::configured([faction; 2], expedition, rift);
                for t in 0..2 {
                    let own: Vec<_> = g.units.iter().filter(|u| u.team == t).collect();
                    assert_eq!(
                        own.iter().map(|u| u.kind).collect::<Vec<_>>(),
                        [HQ, TRUCK, TRUCK, TRUCK]
                    );
                    assert_eq!(own[0].p, home(t));
                    let mut claims = std::collections::BTreeSet::new();
                    for u in &own[1..] {
                        assert_eq!(u.order, HARVEST);
                        assert!(u.target > 0 && claims.insert(u.target));
                        assert!(g.map.fits(u.p, radius(u.kind)));
                    }
                    assert!(own.iter().all(|u| u.queue.is_empty() && u.build == 0));
                    let id = own[0].id;
                    assert_ne!(g.order(t, id, 5, HOME, TANK as u32), 0);
                }
                for _ in 0..160 {
                    g.step()
                }
                assert_eq!(g.units.len(), 8);
                assert_eq!(g.mats[0], g.mats[1]);
            }
        }
    }

    #[test]
    fn columns_pass_two_parked_tanks_on_all_three_approaches() {
        for rift in [false, true] {
            for lane in [6., 18.5, 31.] {
                let mut g = Game::configured([HUMAN; 2], true, rift);
                g.units.clear();
                let r = radius(TANK);
                let mut add = |p: P| {
                    assert!(g.map.fits(p, r), "bad test fixture {p:?}");
                    g.spawn(0, TANK, p, false);
                };
                for dy in [-0.61, 0.61] {
                    add((29.5, lane + dy));
                }
                for col in 0..3 {
                    for dy in [-0.68, 0.68] {
                        add((25. - col as f32 * 1.45, lane + dy));
                    }
                }
                let start = g.units.clone();
                for (i, u) in start[2..].iter().enumerate() {
                    let to = (37.5 - (i / 2) as f32 * 1.55, u.p.1);
                    assert_eq!(g.order(0, u.id, MOVE, to, 0), 0);
                }
                for _ in 0..162 {
                    let before = g.units.clone();
                    g.step();
                    for (i, u) in g.units.iter().enumerate() {
                        assert!(g.map.traversable(before[i].p, u.p, r));
                        assert!(g.units[..i].iter().all(|v| dist(u.p, v.p) >= 2. * r - 1e-4));
                        if i < 2 {
                            assert_eq!(u.p, start[i].p);
                        }
                    }
                }
                for u in &g.units[2..] {
                    assert!(
                        u.p.0 > 32.,
                        "rift {rift}, lane {lane}, stopped at {:?}",
                        u.p
                    );
                }
            }
        }
    }
    #[test]
    fn moving_around_a_parked_vehicle_keeps_clearance_on_smoothed_segments() {
        let mut map = Map::new();
        map.block.fill(false);
        let r = radius(TANK);
        let gap = r + radius(TRUCK);
        let parked = (8., 9.);
        let mut a = (4., 9.);
        let goal = (13., 9.);
        let path = map.around(a, goal, r, &[(parked, gap)]);
        assert!(path.len() > 1);
        for b in path.into_iter().rev() {
            for i in 0..=100 {
                let t = i as f32 / 100.;
                assert!(
                    dist((a.0 + t * (b.0 - a.0), a.1 + t * (b.1 - a.1)), parked) >= gap - 0.0001
                );
            }
            a = b;
        }
        assert_eq!(a, goal);
    }
    #[test]
    fn building_snaps_charges_once_and_forces_detour() {
        let mut g = Game::new();
        let target = (12.6, 24.35);
        let tank = g.units.len();
        g.spawn(0, TANK, (6., 24.), false);
        assert_eq!(g.order(0, g.units[tank].id, MOVE, target, 0), 0);
        g.step();
        assert_eq!(g.units[tank].path, vec![target]);
        g.spawn(0, TRUCK, (9., 25.3), false);
        let i = g.units.len() - 1;
        g.units[i].face = -std::f32::consts::FRAC_PI_2;
        let worker = g.units[i].id;
        let cost = g.mats[0];
        let request = (9.34, 23.8);
        assert_eq!(g.order(0, worker, 6, request, GUN as u32), 0);
        assert_eq!(g.mats[0], cost - PRICE[GUN]);
        // The worker starts outside the coupling range. The tank's path
        // remains valid until the truck parks and locks the foundation.
        g.step();
        assert!(!g.map.block[cell((9., 24.))]);
        for _ in 0..8 {
            g.step();
            if g.map.block[cell((9., 24.))] {
                break;
            }
        }
        assert_eq!(g.units.last().unwrap().p, (9., 24.));
        let paid = g.mats[0];
        assert_ne!(g.order(0, g.units[1].id, 6, request, GUN as u32), 0);
        assert_eq!(g.mats[0], paid);
        for _ in 0..50 {
            let prev = g.units[tank].p;
            g.step();
            assert!(g.map.traversable(prev, g.units[tank].p, radius(TANK)));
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
        assert!(!m.traversable(a, b, radius(GUARD)));
        assert!(m.route(a, b, radius(GUARD)).is_empty());
        m.mark((7., 6.), 0, false);
        assert_eq!(m.route(a, b, radius(GUARD)), vec![b, (7., 6.)]);
    }
    #[test]
    fn cliff_detour_ends_on_clicked_subtile() {
        let m = Map::new();
        let mut p = (11., 26.);
        let b = (19.2, 26.1);
        assert!(!m.traversable(p, b, radius(TANK)));
        for q in m.route(p, b, radius(TANK)).into_iter().rev() {
            assert!(m.traversable(p, q, radius(TANK)));
            p = q;
        }
        assert_eq!(p, b);
    }
    #[test]
    fn indirect_fire_needs_sight_and_hits_nearby_friend() {
        let mut g = Game::new();
        g.units.clear();
        g.spawn(0, TANK, (11., 26.), false);
        g.units[0].siege = true;
        g.spawn(1, TRUCK, (19., 26.), false);
        g.units[1].order = IDLE;
        g.see();
        assert!(!g.map.los(g.units[0].p, g.units[1].p));
        assert_ne!(g.fog[0][cell(g.units[1].p)], 2);
        g.step();
        assert!(g.shots.is_empty());
        g.spawn(0, DRONE, (15., 26.), false);
        g.see();
        g.step();
        assert_eq!(g.shots[0].kind, 8);
        assert_eq!(g.units[2].hp, profile(HUMAN, DRONE).hp);
        g.units[0].cd = 0;
        g.spawn(0, TRUCK, (19., 27.), false);
        g.step();
        let friendly = g.units.last().unwrap();
        assert_eq!(
            (friendly.team, friendly.kind, friendly.hp),
            (0, TRUCK, profile(HUMAN, TRUCK).hp - 25)
        );
    }
    #[test]
    fn only_one_truck_can_recover_a_tank() {
        let mut g = Game::new();
        let dead = g.units.len();
        g.spawn(0, TANK, (11., 20.), false);
        g.units[dead].down = true;
        g.units[dead].saved = true;
        let id = g.units[dead].id;
        assert_eq!(g.order(0, 3, REPAIR, HOME, id), 0);
        assert_eq!(g.order(0, 4, REPAIR, HOME, id), 10);
        assert_eq!(g.mats[0], 215 - 24);
        for _ in 0..150 {
            g.step();
        }
        assert!(!g.units[dead].down);
        assert_eq!(g.units[dead].hp, profile(HUMAN, TANK).hp * 3 / 5);
    }

    #[test]
    fn production_refund_preserves_first_order_and_rally() {
        let mut g = Game::new();
        let factory = g.units.len();
        g.spawn(0, FACTORY, (12., 21.), false);
        let id = g.units[factory].id;
        let start = g.mats[0];
        let rally = (16., 18.);
        assert_eq!(g.order(0, id, 10, rally, 0), 0);
        assert_eq!(g.order(0, id, 5, HOME, GUARD as u32), 0);
        g.step();
        assert_eq!(g.order(0, id, 5, HOME, TANK as u32), 0);
        assert_eq!(g.order(0, id, 11, HOME, 0), 0);
        assert_eq!(g.mats[0], start - PRICE[GUARD]);
        assert_eq!(g.units[factory].left, TIME[GUARD] - 1);
        for _ in 1..TIME[GUARD] {
            g.step();
        }
        let u = g.units.last().unwrap();
        assert_eq!((u.kind, u.goal, u.order), (GUARD, rally, PUSH));
    }
}
