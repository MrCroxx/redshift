use std::cmp::Reverse;
use std::collections::BinaryHeap;
pub const W: usize = 60;
pub const H: usize = 38;
pub const N: usize = W * H;
pub type P = (f32, f32);
pub fn dist(a: P, b: P) -> f32 {
    ((a.0 - b.0).powi(2) + (a.1 - b.1).powi(2)).sqrt()
}
pub fn pos(i: usize) -> P {
    ((i % W) as f32, (i / W) as f32)
}
pub fn cell(p: P) -> usize {
    (p.0.round() as usize).min(W - 1) + (p.1.round() as usize).min(H - 1) * W
}
pub const fn flip(p: P) -> P {
    (W as f32 - 1. - p.0, H as f32 - 1. - p.1)
}
pub const HOME: P = (7., 21.);
const DUEL_HOMES: [P; 2] = [HOME, flip(HOME)];
// Independent ore faces in three irregular belts. Their bedrock remains
// impassable after exhaustion. Keep the other half of the map rotationally fair.
const BELTS: [P; 16] = [
    (3., 14.),
    (7., 14.),
    (11., 14.),
    (4., 10.),
    (16., 7.),
    (14., 4.),
    (18., 3.),
    (19., 33.),
    (17., 35.),
    (23., 34.),
    (6., 35.),
    (10., 34.),
    (14., 35.),
    (19., 1.),
    (22., 2.),
    (25., 1.),
];
pub const SEAMS: [P; BELTS.len() * 2] = {
    let mut a = [(0., 0.); BELTS.len() * 2];
    let mut i = 0;
    while i < BELTS.len() {
        a[i] = BELTS[i];
        a[i + BELTS.len()] = flip(BELTS[i]);
        i += 1;
    }
    a
};
// The three HQs form an almost equilateral triangle (28, 27.78, 27.78).
// Each rear apron is the same local layout, rotated with its approach.
const CALDERA_HOMES: [P; 3] = [(16., 32.), (44., 32.), (30., 8.)];
pub const CALDERA_SEAMS: [P; 36] = [
    (9., 29.),
    (9., 32.),
    (9., 35.),
    (51., 35.),
    (51., 32.),
    (51., 29.),
    (33., 1.),
    (30., 1.),
    (27., 1.),
    // Second workings on the sheltered outer slopes.
    (5., 30.),
    (5., 34.),
    (12., 24.),
    (55., 34.),
    (55., 30.),
    (48., 24.),
    (22., 4.),
    (38., 4.),
    (24., 2.),
    // Exposed expansion sites between the armies.
    (14., 13.),
    (18., 12.),
    (46., 13.),
    (42., 12.),
    (28., 35.),
    (32., 35.),
    (6., 17.),
    (9., 19.),
    (54., 17.),
    (51., 19.),
    (27., 27.),
    (33., 27.),
    (12., 16.),
    (16., 16.),
    (48., 16.),
    (44., 16.),
    (26., 32.),
    (34., 32.),
];
pub struct Map {
    pub homes: &'static [P],
    pub seams: &'static [P],
    // 0 basin, 1 rock, 2 ridge, 3 ore-bearing rock
    pub ground: [u8; N],
    pub block: [bool; N],
    pub revision: u32,
}
impl Default for Map {
    fn default() -> Self {
        Self::new()
    }
}
impl Map {
    pub fn new() -> Self {
        Self::battlefield(false)
    }
    pub fn battlefield(rift: bool) -> Self {
        let mut m = Self {
            homes: &DUEL_HOMES,
            seams: &SEAMS,
            ground: [0; N],
            block: [false; N],
            revision: 0,
        };
        for i in 0..N / 2 {
            let (x, y) = pos(i);
            let (x, y) = if x >= W as f32 * 0.5 {
                flip((x, y))
            } else {
                (x, y)
            };
            let oval = |a: f32, b: f32, w: f32, h: f32| {
                ((x - a) / w).powi(2) + ((y - b) / h).powi(2) < 1.0
            };
            // Both armies have a clear deployment apron, three independent
            // approach lanes and a continuous central road. Keep the rock
            // on the flanks of the road, not in the middle of the exit.
            let edge = oval(0., 0., 5.2, 6.4)
                || oval(9., 4., 3.4, 2.7)
                || oval(2., 33., 3.4, 5.1)
                || oval(10., 30., 4., 2.2)
                || oval(29., 0., 4., 2.7);
            let (rock, ridge) = if rift {
                // Shorter staggered spurs and a pair of long sight ridges.
                (
                    oval(23., 11., 2.75, 4.4)
                        || oval(27.5, 13., 2.4, 2.6)
                        || oval(27.5, 25., 1.9, 3.)
                        || oval(18., 25.5, 1.85, 3.1)
                        || oval(15., 12., 1.7, 2.8),
                    oval(21., 17., 5.1, 2.8)
                        || oval(25., 5.4, 4.4, 1.95)
                        || oval(22.5, 28.4, 2.95, 2.55)
                        || oval(13.5, 25., 2.5, 1.7),
                )
            } else {
                // Basin: a broad, low centre and sheltered traverses
                // behind the two plateaux on the approaches.
                (
                    oval(26., 12., 4.6, 3.5)
                        || oval(20., 13., 3.7, 2.25)
                        || oval(26., 25., 2.65, 2.8)
                        || oval(15., 26., 1.85, 2.4),
                    oval(20., 17.5, 4.2, 3.2)
                        || oval(15., 30., 3.8, 2.6)
                        || oval(23., 5.5, 3.8, 2.4)
                        || oval(21., 24., 2.95, 2.4),
                )
            };
            // Keep both shoulders of a two-wide stationary screen passable,
            // including the half-cell lattice points used by armour.
            let pass = x >= 21. && !(10.0..=27.0).contains(&y);
            let h = if edge || (rock && !pass) {
                1
            } else if ridge {
                2
            } else {
                0
            };
            for j in [i, N - 1 - i] {
                m.ground[j] = h;
                m.block[j] = h == 1;
            }
        }
        m.place_ore();
        m
    }
    pub fn caldera() -> Self {
        let mut m = Self {
            homes: &CALDERA_HOMES,
            seams: &CALDERA_SEAMS,
            ground: [0; N],
            block: [false; N],
            revision: 0,
        };
        // Three basalt spurs surround a clear central floor. Each approach
        // has a shoulder with long sight lines and a route around its back.
        for i in 0..N {
            let (x, y) = pos(i);
            let dx = (x - 30.).abs();
            let oval = |a: f32, b: f32, w: f32, h: f32| {
                ((dx - a) / w).powi(2) + ((y - b) / h).powi(2) < 1.
            };
            let rock = oval(29., 1., 9., 8.)
                || oval(22., 11., 3.7, 3.3)
                || oval(11., 2., 1.4, 3.)
                || oval(27., 23., 5.3, 2.8)
                || oval(11.7, 19.6, 2.4, 2.4)
                || oval(7.2, 21., 1.7, 2.1)
                || oval(0., 30., 2.5, 1.95)
                || oval(8., 37., 2.1, 1.4);
            let ridge = oval(16., 16., 3.1, 1.9)
                || oval(5.6, 17.7, 3.3, 1.6)
                || oval(9.2, 25., 2.7, 2.2)
                || oval(4.7, 30.2, 2.6, 2.1)
                || oval(0., 23.3, 2.5, 2.)
                || oval(22., 20., 2.6, 2.3);
            m.ground[i] = if rock {
                1
            } else if ridge {
                2
            } else {
                0
            };
            m.block[i] = rock;
        }
        m.place_ore();
        m
    }
    pub fn rich(&self, i: usize) -> bool {
        if self.homes.len() == 3 {
            (18..24).contains(&i) || i >= 30
        } else {
            i % BELTS.len() >= 10
        }
    }
    pub fn local(&self, team: usize, (x, y): P) -> P {
        let (dx, dy) = match team {
            0 => (x, y),
            1 => (-x, -y),
            _ => (-y, x),
        };
        let p = self.homes[team];
        (p.0 + dx, p.1 + dy)
    }
    fn place_ore(&mut self) {
        for &p in self.seams {
            self.ground[cell(p)] = 3;
            self.block[cell(p)] = true;
        }
    }
    pub fn optical(&self, from: P, to: P, base: f32) -> bool {
        let level = self.ground[cell(from)] == 2;
        let r = if level {
            base + 2.5
        } else if self.ground[cell(to)] == 2 {
            base - 1.75
        } else {
            base
        };
        dist(from, to) <= r && self.los(from, to)
    }
    pub fn mark(&mut self, p: P, r: i32, on: bool) {
        for y in -r..=r {
            for x in -r..=r {
                self.block[cell((p.0 + x as f32, p.1 + y as f32))] = on;
            }
        }
        self.revision += 1;
    }
    // Traversal visits both side cells at exact grid corners.
    pub fn los(&self, a: P, b: P) -> bool {
        let mut i = cell(a) as isize;
        let end = cell(b) as isize;
        let open = |k: isize| k >= 0 && (k as usize) < N && self.ground[k as usize] != 1;
        let (x, y) = pos(i as usize);
        let sx = if b.0 > a.0 { 1 } else { -1 };
        let sy = if b.1 > a.1 { 1 } else { -1 };
        let dx = 1. / (a.0 - b.0).abs().max(0.000001);
        let dy = 1. / (a.1 - b.1).abs().max(0.000001);
        let mut tx = (0.5 + (x - a.0) * sx as f32) * dx;
        let mut ty = (0.5 + (y - a.1) * sy as f32) * dy;
        let sy = sy * W as isize;
        while i != end {
            if i % W as isize == end % W as isize {
                i += sy;
                ty += dy;
            } else if i / W as isize == end / W as isize || tx + 0.00001 < ty {
                i += sx;
                tx += dx;
            } else if ty + 0.00001 < tx {
                i += sy;
                ty += dy;
            } else {
                if !open(i + sx) || !open(i + sy) {
                    return false;
                }
                i += sx + sy;
                tx += dx;
                ty += dy;
            }
            if !open(i) {
                return false;
            }
        }
        true
    }

    // Slab intersection in configuration space. Expand every blocked tile
    // by the hull half-width, then sweep the centre for the entire segment.
    pub fn traversable(&self, a: P, b: P, r: f32) -> bool {
        let (xmin, xmax) = (a.0.min(b.0) - r, a.0.max(b.0) + r);
        let (ymin, ymax) = (a.1.min(b.1) - r, a.1.max(b.1) + r);
        if xmin < -0.5 || ymin < -0.5 || xmax >= W as f32 - 0.5 || ymax >= H as f32 - 0.5 {
            return false;
        }
        let half = 0.5 + r;
        for y in ymin.round().max(0.) as usize..=ymax.round() as usize {
            for x in xmin.round().max(0.) as usize..=xmax.round() as usize {
                if !self.block[y * W + x] {
                    continue;
                }
                let mut enter = 0f32;
                let mut leave = 1f32;
                for (offset, delta) in [(x as f32 - a.0, b.0 - a.0), (y as f32 - a.1, b.1 - a.1)] {
                    if delta.abs() < 0.000001 {
                        if offset.abs() > half {
                            leave = -1.;
                        }
                    } else {
                        let t0 = (offset - half) / delta;
                        let t1 = (offset + half) / delta;
                        enter = enter.max(t0.min(t1));
                        leave = leave.min(t0.max(t1));
                    }
                }
                if enter <= leave {
                    return false;
                }
            }
        }
        true
    }
    pub fn fits(&self, p: P, r: f32) -> bool {
        self.traversable(p, p, r)
    }
    // A half-cell lattice lets wide vehicles centre themselves in a
    // two-cell pass. Entry, exit, diagonal edges and string pulling all
    // use the exact same hull as the movement step.
    pub fn route(&self, a: P, b: P, r: f32) -> Vec<P> {
        self.around(a, b, r, &[])
    }
    pub fn around(&self, a: P, b: P, r: f32, obstacles: &[(P, f32)]) -> Vec<P> {
        self.path(a, b, r, obstacles, false)
    }
    pub(super) fn path(&self, a: P, b: P, r: f32, obstacles: &[(P, f32)], forming: bool) -> Vec<P> {
        let clear = |p: P, q: P| {
            let v = (q.0 - p.0, q.1 - p.1);
            let vv = (v.0 * v.0 + v.1 * v.1).max(1e-9);
            self.traversable(p, q, r)
                && obstacles.iter().all(|&(e, gap)| {
                    let d = (e.0 - p.0, e.1 - p.1);
                    let t = ((v.0 * d.0 + v.1 * d.1) / vv).clamp(0., 1.);
                    (d.0 - v.0 * t).powi(2) + (d.1 - v.1 * t).powi(2) >= gap * gap - 0.00001
                })
        };
        if clear(a, b) {
            return vec![b];
        }
        const ROW: usize = 2 * W - 1;
        const COUNT: usize = ROW * (2 * H - 1);
        let point = |i: usize| ((i % ROW) as f32 * 0.5, (i / ROW) as f32 * 0.5);
        let heuristic = |p: P| {
            let x = (p.0 - b.0).abs() * 2.;
            let y = (p.1 - b.1).abs() * 2.;
            (10. * x.max(y) + 4. * x.min(y)) as u32
        };
        let mut cost = vec![u32::MAX; COUNT];
        let mut parent = vec![COUNT; COUNT];
        let mut heap = BinaryHeap::new();
        let index = |x: i32, y: i32| {
            if x >= 0 && y >= 0 && x < ROW as i32 && y < (H * 2 - 1) as i32 {
                Some(x as usize + y as usize * ROW)
            } else {
                None
            }
        };
        for y in -1..=1 {
            for x in -1..=1 {
                let Some(i) = index((a.0 * 2.).round() as i32 + x, (a.1 * 2.).round() as i32 + y)
                else {
                    continue;
                };
                if clear(a, point(i)) {
                    cost[i] = (dist(a, point(i)) * 20.).round() as u32;
                    heap.push(Reverse((cost[i] + heuristic(point(i)), cost[i], i)));
                }
            }
        }
        let mut best = COUNT;
        let mut near = dist(a, b);
        let mut exact = false;
        let goal_free = clear(b, b);
        let mut limit = 0.;
        if !goal_free {
            let center = ((b.0 * 2.).round() as i32, (b.1 * 2.).round() as i32);
            limit = f32::MAX;
            for y in -6..=6 {
                for x in -6..=6 {
                    if let Some(i) = index(center.0 + x, center.1 + y) {
                        let q = point(i);
                        if dist(q, b) < limit && clear(q, q) {
                            limit = dist(q, b);
                        }
                    }
                }
            }
            limit = limit.min(3.) + 0.01;
        }
        let mut shoulder = None;
        while let Some(Reverse((bound, g, i))) = heap.pop() {
            if cost[i] != g {
                continue;
            }
            // For a group push, accept a nearby position on this side of
            // the pass if reaching a more precise one would mean a long
            // detour. The priority queue bounds all remaining route costs.
            if let Some((price, site)) = shoulder {
                if bound >= price {
                    best = site;
                    break;
                }
            }
            let p = point(i);
            let d = dist(p, b);
            if forming && d <= 3.65 && self.los(p, b) {
                let price = g + 25 + (60. * d).ceil() as u32;
                if shoulder.is_none_or(|(old, _)| price < old) {
                    shoulder = Some((price, i));
                }
            }
            if d < near {
                near = d;
                best = i;
            }
            if d < 0.76 && goal_free && clear(p, b) {
                best = i;
                exact = true;
                break;
            }
            // A blocked destination (e.g. attacking a factory) needs only
            // the nearest reachable perimeter, never a path inside it.
            if !goal_free && d <= limit {
                break;
            }
            for dy in -1..=1 {
                for dx in -1..=1 {
                    let Some(j) = index((i % ROW) as i32 + dx, (i / ROW) as i32 + dy) else {
                        continue;
                    };
                    let n = g + if dx * dy == 0 { 10 } else { 14 };
                    if n < cost[j] && clear(p, point(j)) {
                        cost[j] = n;
                        parent[j] = i;
                        heap.push(Reverse((n + heuristic(point(j)), n, j)));
                    }
                }
            }
        }
        let mut rev = Vec::new();
        if exact {
            rev.push(b)
        }
        while best != COUNT {
            rev.push(point(best));
            best = parent[best];
        }
        let mut out = Vec::new();
        let mut last = a;
        while let Some(i) = rev.iter().position(|&p| clear(last, p)) {
            last = rev[i];
            out.push(last);
            rev.truncate(i);
        }
        out.reverse();
        out
    }
}
