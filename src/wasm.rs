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
                SEAMS.len() as f32,
            ]);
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
                    HP[u.kind] as f32,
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
                    SIGHT[u.kind],
                    u.kit as u8 as f32,
                ]);
            }
            for s in &g.shots {
                a.extend([
                    s.src.0,
                    s.src.1,
                    s.end.0,
                    s.end.1,
                    s.kind as f32,
                    s.team as f32,
                ]);
            }
            for (i, &(x, y)) in SEAMS.iter().enumerate() {
                a.extend([x, y, g.ore.remaining[i] as f32, mining::CAPACITY as f32]);
            }
            a.as_ptr()
        })
    })
}
