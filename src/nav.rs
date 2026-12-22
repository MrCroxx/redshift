use std::cmp::Reverse;
use std::collections::BinaryHeap;
pub const W: usize = 48;
pub const H: usize = 30;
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
pub fn flip(p: P) -> P {
    (W as f32 - 1. - p.0, H as f32 - 1. - p.1)
}
pub const HOME: P = (6., 17.);
pub const SITES: [P; 6] = [
    (4., 10.),
    (14., 6.),
    (17., 24.),
    (43., 19.),
    (33., 23.),
    (30., 5.),
];
pub struct Map {
    // 0 basin, 1 rock, 2 ridge, 3 ore, 4 expansion pad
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
        let mut m = Self {
            ground: [0; N],
            block: [false; N],
            revision: 0,
        };
        for i in 0..N / 2 {
            let (x, y) = pos(i);
            let (x, y) = if x > 23. { flip((x, y)) } else { (x, y) };
            let oval = |a: f32, b: f32, w: f32, h: f32| {
                ((x - a) / w).powi(2) + ((y - b) / h).powi(2) < 1.0
            };
            let cliff = oval(21., 10., 4.2, 3.2)
                || oval(17., 11., 3., 2.)
                || oval(23., 1., 3., 3.4)
                || oval(21., 20., 2.4, 2.5)
                || oval(8., 24., 4., 1.8)
                || oval(2., 26., 3., 4.1)
                || oval(8., 3., 3., 2.)
                || oval(0., 0., 4., 6.)
                || oval(13., 18., 1.4, 2.4);
            let h = if cliff {
                1
            } else if oval(17., 14., 3.6, 2.8) || oval(12., 25., 3.5, 2.7) || oval(18., 4., 3., 2.)
            {
                2
            } else {
                0
            };
            for j in [i, N - 1 - i] {
                m.ground[j] = h;
                m.block[j] = h == 1;
            }
        }
        for (n, s) in SITES.iter().enumerate() {
            let home = n % 3 == 0;
            for i in 0..N {
                if dist(pos(i), *s) < 2.2 {
                    m.ground[i] = 0;
                    m.block[i] = false;
                }
            }
            m.ground[cell(*s)] = if home { 3 } else { 4 };
            m.block[cell(*s)] = home;
        }
        m
    }
    pub fn mark(&mut self, p: P, r: i32, on: bool) {
        for y in -r..=r {
            for x in -r..=r {
                self.block[cell((p.0 + x as f32, p.1 + y as f32))] = on;
            }
        }
        self.revision += 1;
    }
    pub fn free(&self, p: P) -> bool {
        p.0 >= -0.24
            && p.1 >= -0.24
            && p.0 < W as f32 - 0.76
            && p.1 < H as f32 - 0.76
            && [-0.21, 0.21].iter().all(|&x| {
                [-0.21, 0.21]
                    .iter()
                    .all(|&y| !self.block[cell((p.0 + x, p.1 + y))])
            })
    }
    // Traversal visits both side cells at exact grid corners.
    fn trace(&self, a: P, b: P, sight: bool) -> bool {
        let mut i = cell(a) as isize;
        let end = cell(b) as isize;
        let open = |k: isize| {
            k >= 0
                && (k as usize) < N
                && if sight {
                    self.ground[k as usize] != 1
                } else {
                    !self.block[k as usize]
                }
        };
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
    pub fn los(&self, a: P, b: P) -> bool {
        self.trace(a, b, true)
    }
    pub fn clear(&self, a: P, b: P) -> bool {
        self.free(a)
            && self.free(b)
            && [-0.21, 0.21].iter().all(|&x| {
                [-0.21, 0.21]
                    .iter()
                    .all(|&y| self.trace((a.0 + x, a.1 + y), (b.0 + x, b.1 + y), false))
            })
    }
    pub fn nearby(&self, p: P) -> P {
        if self.free(p) {
            return p;
        }
        let mut best = f32::MAX;
        let mut q = p;
        for (i, blocked) in self.block.iter().enumerate() {
            if !blocked {
                let d = dist(pos(i), p);
                if d < best {
                    best = d;
                    q = pos(i)
                }
            }
        }
        q
    }
    // Octile A*; return a stack of visible waypoints. Use the closest
    // reachable cell if the clicked tile is cut off by construction.
    pub fn path(&self, a: P, b: P) -> Vec<P> {
        let b = self.nearby(b);
        if self.clear(a, b) {
            return vec![b];
        }
        let start = cell(a);
        let goal = cell(b);
        let heuristic = |i: usize| {
            let x = (i % W).abs_diff(goal % W);
            let y = (i / W).abs_diff(goal / W);
            10 * x.max(y) + 4 * x.min(y)
        };
        let mut cost = [usize::MAX; N];
        let mut parent = [N; N];
        cost[start] = 0;
        let mut q = BinaryHeap::new();
        q.push(Reverse((heuristic(start), 0, start)));
        let mut best = start;
        while let Some(Reverse((_, g, i))) = q.pop() {
            if g != cost[i] {
                continue;
            }
            if heuristic(i) < heuristic(best) {
                best = i;
            }
            if i == goal {
                break;
            }
            for dy in -1isize..=1 {
                for dx in -1isize..=1 {
                    let x = i as isize % W as isize + dx;
                    let y = i as isize / W as isize + dy;
                    if x < 0 || y < 0 || x >= W as isize || y >= H as isize {
                        continue;
                    }
                    let j = x as usize + y as usize * W;
                    if self.block[j]
                        || self.block[i / W * W + x as usize]
                        || self.block[y as usize * W + i % W]
                    {
                        continue;
                    }
                    let n = g + if dx * dy == 0 { 10 } else { 14 };
                    if n < cost[j] {
                        cost[j] = n;
                        parent[j] = i;
                        q.push(Reverse((n + heuristic(j), n, j)))
                    }
                }
            }
        }
        let mut rev = vec![if best == goal { b } else { pos(best) }];
        while best != start {
            rev.push(pos(best));
            best = parent[best];
        }
        rev.push(pos(start));
        let mut out = Vec::new();
        let mut last = a;
        while !rev.is_empty() {
            if let Some(n) = rev.iter().position(|&p| self.clear(last, p)) {
                last = rev[n];
                out.push(last);
                rev.truncate(n)
            } else {
                break;
            }
        }
        out.reverse();
        out
    }
}
