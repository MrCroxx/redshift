// Public ids are stable across match logs. Slot 2 was the retired mine.
pub const HUMAN: usize = 0;
pub const SHELL: usize = 1;
pub const ARRAY: usize = 2;
pub const HQ: usize = 0;
pub const FACTORY: usize = 1;
pub const GUN: usize = 3;
pub const TRUCK: usize = 4;
pub const GUARD: usize = 5;
pub const TANK: usize = 6;
pub const DRONE: usize = 7;
pub const LISTENER: usize = 8;
pub const FLAK: usize = 9;
pub const AUGUR: usize = 10;
pub const BULWARK: usize = 11;
pub const FAN: usize = 12;
pub const LANCE: usize = 13;
pub const WARDEN: usize = 14;
pub const MICROPHONE: usize = 15;
pub const JAMMER: usize = 16;
pub const WELL: usize = 17;
pub const REEF: usize = 18;
pub const BEACON: usize = 19;
pub const PRISM: usize = 20;
pub const PILOT: usize = 21;
pub const COUNT: usize = 22;

pub fn allowed(faction: usize, k: usize) -> bool {
    match k {
        HQ | FACTORY | GUN..=DRONE => true,
        LISTENER | FLAK | MICROPHONE | JAMMER => faction == HUMAN,
        AUGUR | BULWARK | WARDEN | WELL | REEF | PILOT => faction == SHELL,
        FAN | LANCE | BEACON | PRISM => faction == ARRAY,
        _ => false,
    }
}
pub fn mobile(k: usize) -> bool {
    (TRUCK..=WARDEN).contains(&k) || k == PILOT
}
pub fn constructible(k: usize) -> bool {
    matches!(k, FACTORY | GUN | MICROPHONE..=PRISM)
}
pub fn radius(kind: usize) -> f32 {
    match kind {
        TANK | DRONE => 0.68,
        TRUCK | WARDEN => 0.56,
        GUARD => 0.405,
        LISTENER | AUGUR => 0.46,
        FLAK | FAN | LANCE => 0.61,
        BULWARK => 0.73,
        PILOT => 0.275,
        _ => 0.,
    }
}
// All queues use simulation ticks. Warden is the same worker while armed.
pub const PRICE: [i32; COUNT] = [
    0, 120, 0, 85, 50, 45, 90, 50, 45, 72, 40, 84, 50, 85, 18, 44, 67, 45, 70, 45, 70, 18,
];
pub const RARE: [i32; COUNT] = [
    0, 10, 0, 5, 0, 0, 5, 5, 3, 4, 2, 4, 3, 5, 0, 2, 5, 2, 5, 2, 5, 0,
];
pub const TIME: [u32; COUNT] = [
    0, 120, 0, 70, 55, 45, 90, 55, 45, 65, 42, 80, 48, 76, 60, 45, 65, 45, 65, 45, 45, 65,
];

#[derive(Clone, Copy)]
pub struct Profile {
    pub hp: i32,
    pub armour: i32,
    pub speed: f32,
    pub sight: f32,
    pub range: f32,
    pub damage: i32,
    pub pen: i32,
    pub cycle: u32,
    pub air: bool,
}
pub fn profile(f: usize, k: usize) -> Profile {
    // Structure, armour, mobility and optical radius. Footprints are independent
    // of the skin and never change during a worker's field conversion.
    let (hp, armour, speed, sight) = match (f, k) {
        (_, HQ) => (1150, 3, 0., 8.),
        (_, FACTORY) => (540, 2, 0., 5.),
        (_, GUN) => (260, 2, 0., 7.),
        (_, TRUCK | WARDEN) => (90, 1, 2.45, 4.),
        (SHELL, GUARD) => (97, 1, 2.5, 6.5),
        (ARRAY, GUARD) => (78, 0, 2.95, 7.5),
        (_, GUARD) => (84, 0, 2.65, 7.),
        (SHELL, TANK) => (238, 4, 1.88, 5.5),
        (ARRAY, TANK) => (194, 2, 2.23, 6.5),
        (_, TANK) => (210, 3, 2.05, 6.),
        (SHELL, DRONE) => (88, 1, 3.98, 7.5),
        (ARRAY, DRONE) => (60, 0, 4.65, 8.),
        (_, DRONE) => (70, 0, 4.4, 8.),
        (_, LISTENER) => (68, 1, 3.15, 6.),
        (_, FLAK) => (145, 2, 2.45, 6.5),
        (_, AUGUR) => (74, 1, 2.58, 5.),
        (_, BULWARK) => (245, 3, 1.98, 5.),
        (_, FAN) => (82, 1, 2.62, 5.),
        (_, PILOT) => (32, 0, 1.76, 4.5),
        (_, LANCE) => (126, 1, 2.12, 6.),
        (_, MICROPHONE | WELL | BEACON) => (155, 1, 0., if k == BEACON { 8.5 } else { 6. }),
        (_, JAMMER | REEF | PRISM) => (220, 2, 0., 5.),
        _ => (0, 0, 0., 0.),
    };
    let (range, damage, pen, cycle, air) = match (f, k) {
        (_, HQ) => (6., 10, 0, 10, true),
        (_, GUN) => (6.6, 16, 1, 9, true),
        (SHELL, GUARD) => (4., 12, 1, 8, true),
        (ARRAY, GUARD) => (4.65, 10, 0, 7, true),
        (_, GUARD) => (4.25, 8, 0, 6, true),
        (SHELL, TANK) => (5.35, 38, 2, 17, false),
        (ARRAY, TANK) => (5.95, 33, 2, 15, false),
        (_, TANK) => (5.5, 34, 2, 16, false),
        (_, FLAK) => (5.1, 9, 0, 5, true),
        (_, BULWARK) => (2.75, 23, 2, 10, false),
        (_, LANCE) => (6.6, 40, 3, 18, false),
        (_, WARDEN) => (3.75, 13, 1, 8, false),
        _ => (0., 0, 0, 0, false),
    };
    Profile {
        hp,
        armour,
        speed,
        sight,
        range,
        damage,
        pen,
        cycle,
        air,
    }
}
pub fn frontline_shield(kind: usize, forward: f32) -> i32 {
    if kind == BULWARK && forward > 0.5 {
        4
    } else {
        0
    }
}
