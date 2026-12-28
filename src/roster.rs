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
pub const LAB: usize = 22;
// New wire ids are appended so a stored command never changes meaning.
pub const OUTRIDER: usize = 23;
pub const BREAKER: usize = 24;
pub const SKITTER: usize = 25;
pub const SPITTER: usize = 26;
pub const NEEDLE: usize = 27;
pub const ARC: usize = 28;
pub const BASTION: usize = 29;
pub const SNARE: usize = 30;
pub const LENS: usize = 31;
pub const COUNT: usize = 32;

pub fn advanced(k: usize) -> bool {
    matches!(k, BREAKER | SPITTER | ARC)
}
pub fn min_range(kind: usize) -> f32 {
    if kind == BASTION {
        2.75
    } else {
        0.
    }
}
pub fn moves_firing(f: usize, k: usize) -> bool {
    (k == GUARD && f != SHELL) || matches!(k, FLAK | OUTRIDER)
}
pub fn scans(k: usize) -> u32 {
    match k {
        PRISM => 90,
        FAN => 110,
        OUTRIDER => 150,
        DRONE => 120,
        _ => 0,
    }
}
pub fn impact_bonus(weapon: usize, target: usize) -> i32 {
    match weapon {
        BREAKER if !mobile(target) => 24,
        SKITTER if matches!(target, TRUCK | LISTENER | AUGUR | FAN) => 5,
        _ => 0,
    }
}
pub const ARC_RADIUS: f32 = 2.8;
pub const ARC_DAMAGE: i32 = 10;
pub const BURST_RADIUS: f32 = 1.85;
pub const BURST_DAMAGE: i32 = 10;
pub const SNARE_TICKS: u32 = 35;

pub fn allowed(faction: usize, k: usize) -> bool {
    match k {
        HQ | FACTORY | LAB | GUN..=DRONE => true,
        LISTENER | FLAK | MICROPHONE | JAMMER | OUTRIDER | BREAKER | BASTION => faction == HUMAN,
        AUGUR | BULWARK | WARDEN | WELL | REEF | PILOT | SKITTER | SPITTER | SNARE => {
            faction == SHELL
        }
        FAN | LANCE | BEACON | PRISM | NEEDLE | ARC | LENS => faction == ARRAY,
        _ => false,
    }
}
pub fn mobile(k: usize) -> bool {
    (TRUCK..=WARDEN).contains(&k) || k == PILOT || (OUTRIDER..=ARC).contains(&k)
}
pub fn constructible(k: usize) -> bool {
    matches!(
        k,
        HQ | FACTORY | GUN | LAB | MICROPHONE..=PRISM | BASTION | SNARE | LENS
    )
}
pub fn radius(kind: usize) -> f32 {
    match kind {
        TANK | DRONE => 0.55,
        TRUCK | WARDEN => 0.51,
        GUARD => 0.33,
        LISTENER | AUGUR => 0.38,
        FLAK | FAN | LANCE => 0.505,
        BULWARK => 0.60,
        PILOT => 0.23,
        OUTRIDER => 0.43,
        BREAKER => 0.59,
        SKITTER => 0.35,
        SPITTER => 0.53,
        NEEDLE => 0.39,
        ARC => 0.52,
        _ => 0.,
    }
}
// All queues use simulation ticks. Warden is the same worker while armed.
pub const PRICE: [i32; COUNT] = [
    165, 120, 0, 85, 50, 45, 90, 50, 45, 72, 40, 84, 50, 85, 18, 44, 67, 45, 70, 45, 70, 18, 95,
    55, 110, 40, 88, 52, 92, 98, 76, 91,
];
pub const RARE: [i32; COUNT] = [
    0, 10, 0, 5, 0, 0, 5, 5, 3, 4, 2, 4, 3, 5, 0, 2, 5, 2, 5, 2, 5, 0, 4, 1, 6, 0, 5, 1, 5, 5, 3, 4,
];
pub const TIME: [u32; COUNT] = [
    150, 120, 0, 70, 55, 45, 90, 55, 45, 65, 42, 80, 48, 76, 60, 45, 65, 45, 65, 45, 45, 65, 130,
    53, 110, 43, 85, 49, 88, 90, 68, 84,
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
        (_, LAB) => (340, 1, 0., 5.),
        (_, TRUCK) => (90, 1, 2.45, 5.25),
        (_, WARDEN) => (90, 1, 2.76, 4.),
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
        (_, FLAK) => (145, 2, 3.05, 6.5),
        (_, AUGUR) => (74, 1, 2.58, 5.),
        (_, BULWARK) => (245, 3, 2.85, 5.),
        (_, FAN) => (82, 1, 2.62, 5.),
        (_, PILOT) => (32, 0, 1.76, 4.5),
        (_, OUTRIDER) => (78, 0, 3.95, 8.5),
        (_, BREAKER) => (225, 3, 1.78, 5.25),
        (_, SKITTER) => (74, 1, 4.2, 7.75),
        (_, SPITTER) => (142, 1, 2.26, 6.),
        (_, NEEDLE) => (66, 0, 3.92, 8.75),
        (_, ARC) => (158, 2, 2.53, 5.5),
        (_, BASTION) => (255, 3, 0., 5.25),
        (_, SNARE) => (224, 1, 0., 6.5),
        (_, LENS) => (188, 1, 0., 9.),
        (_, LANCE) => (126, 1, 2.12, 6.),
        (_, MICROPHONE | WELL | BEACON) => (155, 1, 0., if k == BEACON { 8.5 } else { 6. }),
        (_, JAMMER | REEF | PRISM) => (220, 2, 0., 5.),
        _ => (0, 0, 0., 0.),
    };
    let (range, damage, pen, cycle, air) = match (f, k) {
        (_, HQ) => (6., 10, 0, 10, true),
        (_, GUN) => (6.6, 16, 1, 9, true),
        (SHELL, GUARD) => (4.35, 12, 1, 8, true),
        (ARRAY, GUARD) => (4.65, 9, 0, 7, true),
        (_, GUARD) => (4.25, 9, 0, 6, true),
        (SHELL, TANK) => (5.35, 38, 2, 17, false),
        (ARRAY, TANK) => (5.95, 33, 2, 15, false),
        (_, TANK) => (5.5, 34, 2, 16, false),
        (_, FLAK) => (5.45, 9, 0, 5, true),
        (_, BULWARK) => (1.48, 32, 3, 9, false),
        (_, LANCE) => (6.6, 37, 3, 19, false),
        (_, WARDEN) => (3.75, 13, 1, 8, false),
        (_, OUTRIDER) => (4.5, 8, 0, 7, true),
        (_, BREAKER) => (6.35, 30, 4, 20, false),
        (_, SKITTER) => (1.34, 13, 1, 7, false),
        (_, SPITTER) => (5.25, 19, 1, 15, false),
        (_, NEEDLE) => (4.05, 7, 0, 7, true),
        (_, ARC) => (4.65, 17, 1, 10, false),
        (_, BASTION) => (8.9, 39, 4, 20, false),
        (_, SNARE) => (5.65, 11, 1, 10, false),
        (_, LENS) => (4.8, 13, 1, 11, true),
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
