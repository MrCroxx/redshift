use super::*;
use std::cell::RefCell;
thread_local! {
 static GAME:RefCell<Game>=RefCell::new(Game::new());
 static OUT:RefCell<Vec<f32>>=const { RefCell::new(Vec::new()) };
}
#[no_mangle]
pub extern "C" fn reset() {
    GAME.with(|c| *c.borrow_mut() = Game::new());
}
#[no_mangle]
pub extern "C" fn clock() -> u32 {
    GAME.with(|c| c.borrow().tick)
}
#[no_mangle]
pub extern "C" fn step() {
    GAME.with(|c| c.borrow_mut().step())
}
#[no_mangle]
pub extern "C" fn order(team: usize, id: u32, op: u8, x: f32, y: f32, arg: u32) -> i32 {
    GAME.with(|c| c.borrow_mut().order(team, id, op, (x, y), arg))
}
#[no_mangle]
pub extern "C" fn board_width() -> usize {
    W
}
#[no_mangle]
pub extern "C" fn board_height() -> usize {
    H
}
#[no_mangle]
pub extern "C" fn ground() -> *const u8 {
    GAME.with(|c| c.borrow().map.ground.as_ptr())
}
#[no_mangle]
pub extern "C" fn fog(team: usize) -> *const u8 {
    GAME.with(|c| c.borrow().fog[team].as_ptr())
}
#[no_mangle]
pub extern "C" fn price(k: usize) -> i32 {
    PRICE[k]
}
#[no_mangle]
pub extern "C" fn rare(k: usize) -> i32 {
    RARE[k]
}
#[no_mangle]
pub extern "C" fn duration(k: usize) -> u32 {
    TIME[k]
}
#[no_mangle]
pub extern "C" fn tool_reach() -> f32 {
    construction::TOOL_REACH
}
#[no_mangle]
pub extern "C" fn dock_ticks() -> u32 {
    construction::DOCK_TICKS
}
#[no_mangle]
pub extern "C" fn cut_ticks() -> u32 {
    mining::CUT
}
#[no_mangle]
pub extern "C" fn unload_ticks() -> u32 {
    mining::DISCHARGE
}
#[no_mangle]
pub extern "C" fn payload() -> i32 {
    mining::PAYLOAD
}
#[no_mangle]
pub extern "C" fn view() -> *const f32 {
    GAME.with(|c| {
        OUT.with(|o| {
            let g = c.borrow();
            let mut a = o.borrow_mut();
            a.clear();
            a.extend([
                g.tick as f32,
                g.result as f32,
                g.mats[0] as f32,
                g.fine[0] as f32,
                g.mats[1] as f32,
                g.fine[1] as f32,
                g.units.len() as f32,
                g.shots.len() as f32,
                g.kills[0] as f32,
                g.kills[1] as f32,
                g.map.seams.len() as f32,
            ]);
            if g.factions.len() == 3 {
                a.extend([g.mats[2] as f32, g.fine[2] as f32, g.kills[2] as f32]);
            }
            a.push(g.active as f32);
            a.extend(g.rescue.iter().map(|&v| v as f32));
            a.extend(g.tech.iter().map(|&v| v as f32));
            for u in &g.units {
                let rally = u.rally.unwrap_or((-1., -1.));
                let q = |n: usize| u.queue.get(n).copied().unwrap_or(0) as f32;

                a.extend([
                    u.id as f32,
                    u.team as f32,
                    u.kind as f32,
                    u.p.0,
                    u.p.1,
                    u.hp as f32,
                    profile(u.faction, u.kind).hp as f32,
                    u.face,
                    u.aim,
                    u.order as f32,
                    u.goal.0,
                    u.goal.1,
                    u.cd as f32,
                    u.build as f32,
                    u.left as f32,
                    u.cargo as f32,
                    u.work as f32,
                    u.down as u8 as f32,
                    u.siege as u8 as f32,
                    u.deploy as f32,
                    rally.0,
                    rally.1,
                    q(0),
                    q(1),
                    q(2),
                    q(3),
                    q(4),
                    u.silent as u8 as f32,
                    u.pulse as f32,
                    u.mimic as f32,
                    u.recovery as f32,
                    u.sight(),
                    u.kit as u8 as f32,
                    u.station as u8 as f32,
                    u.still as f32,
                    u.refit as f32,
                    u.sources[0] as f32,
                    u.sources[1] as f32,
                    if u.order == LINK { u.target as f32 } else { 0. },
                    u.relays[0] as f32,
                    u.relays[1] as f32,
                    u.crew_hp as f32,
                    u.vacant() as u8 as f32,
                    u.boarded as f32,
                    if u.order == BOARD {
                        u.target as f32
                    } else {
                        0.
                    },
                    u.resin as f32,
                    u.project as f32,
                    u.study as f32,
                    u.blueprint as f32,
                    if u.order == BUILD {
                        u.target as f32
                    } else {
                        u.builder as f32
                    },
                    u.growing as u8 as f32,
                    u.concentrate.map_or(0., |p| (cell(p) + 1) as f32),
                    u.job.incubation as f32,
                    u.job.right as u8 as f32,
                    u.job.blocked as u8 as f32,
                    u.saved as u8 as f32,
                    u.job.expedited as u8 as f32,
                ]);
            }
            for s in &g.shots {
                let (chain, end) = s.bounce.unwrap_or((0, (0., 0.)));
                a.extend([
                    s.src.0,
                    s.src.1,
                    s.end.0,
                    s.end.1,
                    s.kind as f32,
                    s.team as f32,
                    s.source as f32,
                    s.target as f32,
                    s.salvo as f32,
                    chain as f32,
                    end.0,
                    end.1,
                ]);
            }
            for (i, &(x, y)) in g.map.seams.iter().enumerate() {
                a.extend([x, y, g.ore.remaining[i] as f32, g.ore.capacity[i] as f32]);
            }
            a.as_ptr()
        })
    })
}

#[no_mangle]
pub extern "C" fn configure(a: usize, b: usize, rift: bool) {
    if a <= ARRAY && b <= ARRAY {
        GAME.with(|c| *c.borrow_mut() = Game::configured([a, b], true, rift));
    }
}

#[no_mangle]
pub extern "C" fn caldera(a: usize, b: usize, c: usize) {
    if a <= ARRAY && b <= ARRAY && c <= ARRAY {
        GAME.with(|g| *g.borrow_mut() = Game::caldera([a, b, c]));
    }
}

// A lightweight stream for the sensor layer. Keep pulses between decision
// ticks, even if the source vanishes before the next observation.
#[no_mangle]
pub extern "C" fn impulses() -> *const f32 {
    GAME.with(|c| {
        let g = c.borrow();
        if g.shots.is_empty() || g.pickups.is_empty() {
            return std::ptr::null();
        }
        OUT.with(|o| {
            let mut a = o.borrow_mut();
            a.clear();
            a.extend([g.pickups.len() as f32, g.shots.len() as f32]);
            for v in &g.pickups {
                a.extend([v.p.0, v.p.1, v.kind as f32, v.team as f32, v.still as f32]);
            }
            for s in &g.shots {
                a.extend([s.src.0, s.src.1, s.kind as f32, s.team as f32]);
            }
            a.as_ptr()
        })
    })
}

#[no_mangle]
pub extern "C" fn expedite_price() -> i32 {
    production::EXPRESS_COST
}
#[no_mangle]
pub extern "C" fn sorted_cut_ticks() -> u32 {
    mining::SORTED_CUT
}
#[no_mangle]
pub extern "C" fn local_radius() -> f32 {
    mining::LOCAL_RADIUS
}
#[no_mangle]
pub extern "C" fn fine_interval() -> u32 {
    mining::FINE_INTERVAL
}
#[no_mangle]
pub extern "C" fn projects() -> *const f32 {
    OUT.with(|o| {
        let mut a = o.borrow_mut();
        a.clear();
        for (index, (cost, rare, time)) in research::PROJECTS.into_iter().enumerate() {
            a.extend([cost as f32, rare as f32, time as f32]);
            for f in [HUMAN, SHELL, ARRAY] {
                a.push(research::host(f, index + 1) as f32);
            }
        }
        a.as_ptr()
    })
}

#[no_mangle]
pub extern "C" fn catalog(f: usize) -> *const f32 {
    OUT.with(|o| {
        let mut a = o.borrow_mut();
        a.clear();
        for k in 0..COUNT {
            let d = profile(f, k);
            let (radius2, damage, friendly) = burst(k)
                .or_else(|| chain(k).map(|(r, d)| (r, d, false)))
                .unwrap_or_default();
            let design = research::required_design(k);
            a.extend([
                allowed(f, k) as u8 as f32,
                d.hp as f32,
                d.armour as f32,
                d.speed,
                d.sight,
                d.range,
                d.damage as f32,
                d.pen as f32,
                d.cycle as f32,
                d.air as u8 as f32,
                radius(k),
                PRICE[k] as f32,
                RARE[k] as f32,
                TIME[k] as f32,
                min_range(k),
                prerequisite(k).unwrap_or(0) as f32,
                moves_firing(f, k) as u8 as f32,
                scans(k) as f32,
                impact_bonus(k, HQ) as f32,
                impact_bonus(k, TRUCK) as f32,
                radius2,
                damage as f32,
                coating(k) as f32,
                if design == 0 {
                    0.
                } else {
                    (design.trailing_zeros() + 1) as f32
                },
                if k == BORER { BORER_PATCH as f32 } else { 0. },
                lock_damage(k) as f32,
            ]);
            let (range, hit, pen, cycle) = anti_air(k).unwrap_or_default();
            a.extend([
                range,
                hit as f32,
                pen as f32,
                cycle as f32,
                friendly as u8 as f32,
                indirect(k) as u8 as f32,
                chain(k).is_some() as u8 as f32,
                producer(k).map_or(-1., |p| p as f32),
            ]);
        }
        a.as_ptr()
    })
}
#[no_mangle]
pub extern "C" fn clear(x: f32, y: f32, a: f32, b: f32) -> bool {
    GAME.with(|c| c.borrow().map.los((x, y), (a, b)))
}

#[no_mangle]
pub extern "C" fn capacity() -> usize {
    crew::CAPACITY
}

// Separate from view() to keep the controller ABI and the observation
// boundary unchanged. Copy out before the next call using OUT.
#[no_mangle]
pub extern "C" fn spectator() -> *const f32 {
    GAME.with(|cell| {
        let game = cell.borrow();
        OUT.with(|out| {
            let mut buf = out.borrow_mut();
            buf.clear();
            buf.extend([game.events.len() as f32, 0.]);
            for e in &game.events {
                buf.extend([
                    e.change as u8 as f32,
                    e.team as f32,
                    e.kind as f32,
                    e.id as f32,
                    e.pos.0,
                    e.pos.1,
                    e.amount as f32,
                    e.precision as f32,
                ]);
            }
            for u in &game.units {
                if !u.queue.is_empty() {
                    let (duration, blocked) = u.production();
                    buf[1] += 1.;
                    buf.extend([u.id as f32, duration as f32, blocked as u8 as f32]);
                }
            }
            buf.as_ptr()
        })
    })
}
