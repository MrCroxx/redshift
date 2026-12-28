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
pub const MORTAR: usize = 32;
pub const GUNSHIP: usize = 33;
pub const URCHIN: usize = 34;
pub const BORER: usize = 35;
pub const KITE: usize = 36;
pub const DRIVER: usize = 37;
pub const ARMORY: usize = 38;
pub const SPIRE: usize = 39;
pub const RING: usize = 40;
pub const COUNT: usize = 41;

pub fn flying(k: usize) -> bool {
    matches!(k, DRONE | GUNSHIP | KITE)
}
pub fn facility(f: usize) -> usize {
    [ARMORY, SPIRE, RING][f]
}
pub fn workshop(k: usize) -> bool {
    matches!(k, ARMORY | SPIRE | RING)
}
pub fn final_design(k: usize) -> bool {
    matches!(k, GUNSHIP | BORER | DRIVER)
}
pub fn prerequisite(k: usize) -> Option<usize> {
    match k {
        MORTAR | GUNSHIP => Some(ARMORY),
        URCHIN | BORER => Some(SPIRE),
        KITE | DRIVER => Some(RING),
        _ if advanced(k) || workshop(k) => Some(LAB),
        _ => None,
    }
}

pub fn advanced(k: usize) -> bool {
    matches!(k, BREAKER | SPITTER | ARC)
}
pub fn min_range(kind: usize) -> f32 {
    match kind {
        BASTION => 2.75,
        MORTAR => 3.1,
        DRIVER => 3.6,
        _ => 0.,
    }
}
pub fn moves_firing(f: usize, k: usize) -> bool {
    (k == GUARD && f != SHELL) || matches!(k, FLAK | OUTRIDER | KITE)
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
        // Small arms still kill workers. The casing on a fixed installation
        // absorbs much of their fire. A committed column needs breaching tools.
        GUARD | NEEDLE | OUTRIDER | KITE if !mobile(target) => -3,
        FLAK | WARDEN | SKITTER if !mobile(target) => -5,
        BREAKER if !mobile(target) => 24,
        GUNSHIP if !mobile(target) => 15,
        BORER if !mobile(target) => 39,
        DRIVER if !mobile(target) => 22,
        SKITTER if matches!(target, TRUCK | LISTENER | AUGUR | FAN) => 5,
        _ => 0,
    }
}
pub const MORTAR_RADIUS: f32 = 2.1;
pub const MORTAR_DAMAGE: i32 = 21;
pub const BORER_PATCH: i32 = 14;
pub const DRIVER_LOCK: i32 = 26;
pub const ARC_RADIUS: f32 = 2.8;
pub const ARC_DAMAGE: i32 = 10;
pub const BURST_RADIUS: f32 = 1.85;
pub const BURST_DAMAGE: i32 = 10;
pub const SNARE_TICKS: u32 = 35;

pub fn allowed(faction: usize, k: usize) -> bool {
    match k {
        HQ | FACTORY | LAB | GUN..=DRONE => true,
        LISTENER | FLAK | MICROPHONE | JAMMER | OUTRIDER | BREAKER | BASTION | MORTAR | GUNSHIP
        | ARMORY => faction == HUMAN,
        AUGUR | BULWARK | WARDEN | WELL | REEF | PILOT | SKITTER | SPITTER | SNARE | URCHIN
        | BORER | SPIRE => faction == SHELL,
        FAN | LANCE | BEACON | PRISM | NEEDLE | ARC | LENS | KITE | DRIVER | RING => {
            faction == ARRAY
        }
        _ => false,
    }
}
pub fn mobile(k: usize) -> bool {
    (TRUCK..=WARDEN).contains(&k)
        || k == PILOT
        || (OUTRIDER..=ARC).contains(&k)
        || (MORTAR..=DRIVER).contains(&k)
}
pub fn constructible(k: usize) -> bool {
    matches!(
        k,
        HQ | FACTORY | GUN | LAB | MICROPHONE
            ..=PRISM | BASTION | SNARE | LENS | ARMORY | SPIRE | RING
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
        MORTAR => 0.505,
        GUNSHIP | DRIVER => 0.585,
        URCHIN => 0.48,
        BORER => 0.60,
        KITE => 0.43,
        _ => 0.,
    }
}
// All queues use simulation ticks. Warden is the same worker while armed.
pub const PRICE: [i32; COUNT] = [
    165, 120, 0, 70, 50, 45, 90, 50, 45, 72, 40, 84, 50, 85, 18, 44, 67, 45, 70, 45, 70, 18, 95,
    55, 110, 40, 88, 52, 92, 98, 76, 91, 98, 165, 72, 160, 76, 168, 110, 100, 105,
];
pub const RARE: [i32; COUNT] = [
    0, 10, 0, 3, 0, 0, 5, 5, 3, 4, 2, 4, 3, 5, 0, 2, 5, 2, 5, 2, 5, 0, 4, 1, 6, 0, 5, 1, 5, 5, 3,
    4, 5, 10, 3, 9, 4, 10, 5, 5, 5,
];
pub const TIME: [u32; COUNT] = [
    150, 120, 0, 60, 55, 45, 90, 55, 45, 65, 42, 80, 48, 76, 60, 45, 65, 45, 65, 45, 45, 65, 130,
    53, 110, 43, 85, 49, 88, 90, 68, 84, 90, 150, 65, 145, 68, 155, 145, 150, 140,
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
        (_, GUN) => (315, 2, 0., 7.5),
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
        (_, MORTAR) => (116, 1, 2.05, 5.25),
        (_, GUNSHIP) => (218, 2, 3.68, 7.),
        (_, URCHIN) => (132, 2, 2.36, 7.),
        (_, BORER) => (398, 5, 2.12, 5.25),
        (_, KITE) => (92, 0, 4.1, 7.5),
        (_, DRIVER) => (196, 2, 1.73, 5.75),
        (_, ARMORY | SPIRE | RING) => (355, 2, 0., 5.),
        (_, LANCE) => (126, 1, 2.12, 6.),
        (_, MICROPHONE | WELL | BEACON) => (155, 1, 0., if k == BEACON { 8.5 } else { 6. }),
        (_, JAMMER | REEF | PRISM) => (220, 2, 0., 5.),
        _ => (0, 0, 0., 0.),
    };
    let (range, damage, pen, cycle, air) = match (f, k) {
        (_, HQ) => (6., 10, 0, 10, true),
        (_, GUN) => (7.35, 19, 2, 8, true),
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
        (_, MORTAR) => (7.8, 32, 1, 25, false),
        (_, GUNSHIP) => (5.1, 41, 3, 14, false),
        (_, URCHIN) => (4.6, 10, 1, 9, true),
        (_, BORER) => (1.66, 51, 4, 14, false),
        (_, KITE) => (4.3, 7, 1, 7, true),
        (_, DRIVER) => (7.25, 59, 5, 25, false),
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
pub fn anti_air(k: usize) -> Option<(f32, i32, i32, u32)> {
    match k {
        FLAK => Some((8.5, 22, 1, 5)),
        URCHIN => Some((8.1, 31, 2, 8)),
        KITE => Some((6.7, 15, 1, 7)),
        _ => None,
    }
}
pub fn frontline_shield(kind: usize, forward: f32) -> i32 {
    if kind == BULWARK && forward > 0.5 {
        4
    } else {
        0
    }
}
