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
// Flight decks have a separate queue. These IDs are also used by archived replays.
pub const PICKET: usize = 41;
pub const FALCON: usize = 42;
pub const CONDOR: usize = 43;
pub const MANTA: usize = 44;
pub const WASP: usize = 45;
pub const MEDUSA: usize = 46;
pub const IRIS: usize = 47;
pub const RAZOR: usize = 48;
pub const ECLIPSE: usize = 49;
pub const MARKSMAN: usize = 50;
pub const RAM: usize = 51;
pub const TENDER: usize = 52;
pub const HOWLER: usize = 53;
pub const LEECH: usize = 54;
pub const SLUG: usize = 55;
pub const AEGIS: usize = 56;
pub const GEYSER: usize = 57;
pub const DART: usize = 58;
pub const FUSE: usize = 59;
pub const WEAVER: usize = 60;
pub const OBELISK: usize = 61;
pub const HANGAR: usize = 62;
pub const ROOST: usize = 63;
pub const GANTRY: usize = 64;
pub const SPECTRUM: usize = 65;
pub const HOLLOW: usize = 66;
pub const TRIPOD: usize = 67;
pub const FLAKPOST: usize = 68;
pub const ANEMONE: usize = 69;
pub const HALO: usize = 70;
pub const DEPOT: usize = 71;
pub const MANTLE: usize = 72;
pub const VEIL: usize = 73;
pub const WORKS: usize = 74;
pub const VENT: usize = 75;
pub const MATRIX: usize = 76;
pub const COUNT: usize = 77;

pub fn airfield(k: usize) -> bool {
    matches!(k, HANGAR | ROOST | GANTRY)
}
pub fn deck_wing(k: usize) -> bool {
    (PICKET..=ECLIPSE).contains(&k)
}
pub fn scout(k: usize) -> bool {
    matches!(
        k,
        OUTRIDER | SKITTER | NEEDLE | LISTENER | AUGUR | FAN | DRONE | PICKET | MANTA | IRIS
    )
}
pub fn indirect(k: usize) -> bool {
    matches!(k, MORTAR | HOWLER | GEYSER)
}
pub fn spotter(k: usize) -> bool {
    matches!(k, BEACON | NEEDLE | LENS | IRIS | TRIPOD)
}
pub fn coordinated(k: usize) -> bool {
    matches!(k, LANCE | LENS | DRIVER | OBELISK | ECLIPSE)
}
pub fn crewed(k: usize) -> bool {
    matches!(
        k,
        GUARD
            | WARDEN
            | BULWARK
            | TANK
            | SKITTER
            | SPITTER
            | URCHIN
            | BORER
            | LEECH
            | SLUG
            | AEGIS
            | GEYSER
    )
}
pub fn producer(k: usize) -> Option<usize> {
    match k {
        TRUCK | PILOT => Some(HQ),
        PICKET..=CONDOR => Some(HANGAR),
        MANTA..=MEDUSA => Some(ROOST),
        IRIS..=ECLIPSE => Some(GANTRY),
        _ if mobile(k) && k != WARDEN => Some(FACTORY),
        _ => None,
    }
}

pub fn flying(k: usize) -> bool {
    matches!(k, DRONE | GUNSHIP | KITE) || deck_wing(k)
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
        HANGAR | ROOST | GANTRY => Some(FACTORY),
        RAM | HOWLER => Some(WORKS),
        AEGIS | GEYSER => Some(VENT),
        FUSE | OBELISK => Some(MATRIX),
        TENDER | SLUG | WEAVER | WORKS | VENT | MATRIX => Some(LAB),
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
        MARKSMAN | SLUG => 1.75,
        HOWLER => 4.,
        GEYSER => 3.25,
        OBELISK => 3.5,
        _ => 0.,
    }
}
pub fn moves_firing(f: usize, k: usize) -> bool {
    (k == GUARD && f != SHELL) || matches!(k, FLAK | OUTRIDER | KITE | FALCON | WASP | RAZOR | DART)
}
pub fn scans(k: usize) -> u32 {
    match k {
        TRIPOD => 85,
        PICKET | IRIS => 105,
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
        MARKSMAN | FALCON | WASP | RAZOR | DART | LEECH if !mobile(target) => -5,
        MARKSMAN if matches!(target, TRUCK | LISTENER | AUGUR | FAN) => 9,
        CONDOR if !mobile(target) => 23,
        ECLIPSE if !mobile(target) => 12,
        HOWLER if !mobile(target) => 35,
        GEYSER | OBELISK if !mobile(target) => 18,
        BREAKER if !mobile(target) => 24,
        GUNSHIP if !mobile(target) => 15,
        BORER if !mobile(target) => 39,
        DRIVER if !mobile(target) => 22,
        SKITTER if matches!(target, TRUCK | LISTENER | AUGUR | FAN) => 5,
        _ => 0,
    }
}
// Radius, secondary damage and whether allies are in danger. Air strikes
// and artillery resolve on the same tick as the primary impact.
pub fn burst(k: usize) -> Option<(f32, i32, bool)> {
    match k {
        MORTAR => Some((MORTAR_RADIUS, MORTAR_DAMAGE, true)),
        SPITTER => Some((BURST_RADIUS, BURST_DAMAGE, false)),
        CONDOR => Some((2.25, 31, true)),
        MEDUSA => Some((1.95, 16, false)),
        RAM => Some((1.52, 11, false)),
        GEYSER => Some((2.15, 17, false)),
        OBELISK => Some((1.75, 19, false)),
        _ => None,
    }
}
pub fn chain(k: usize) -> Option<(f32, i32)> {
    match k {
        ARC => Some((ARC_RADIUS, ARC_DAMAGE)),
        FUSE => Some((2.25, 14)),
        _ => None,
    }
}
pub fn coating(k: usize) -> u32 {
    match k {
        SNARE => SNARE_TICKS,
        SLUG => 19,
        WASP => 12,
        MEDUSA => 22,
        _ => 0,
    }
}
pub fn lock_damage(k: usize) -> i32 {
    match k {
        DRIVER => DRIVER_LOCK,
        ECLIPSE => 18,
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
        PICKET | FALCON | CONDOR | MARKSMAN | RAM | TENDER | HOWLER | HANGAR | SPECTRUM
        | FLAKPOST | DEPOT | WORKS => faction == HUMAN,
        MANTA | WASP | MEDUSA | LEECH | SLUG | AEGIS | GEYSER | ROOST | HOLLOW | ANEMONE
        | MANTLE | VENT => faction == SHELL,
        IRIS | RAZOR | ECLIPSE | DART | FUSE | WEAVER | OBELISK | GANTRY | TRIPOD | HALO | VEIL
        | MATRIX => faction == ARRAY,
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
        || (PICKET..=OBELISK).contains(&k)
}
pub fn constructible(k: usize) -> bool {
    (HANGAR..=MATRIX).contains(&k)
        || matches!(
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
        PICKET => 0.46,
        FALCON => 0.49,
        CONDOR => 0.635,
        MANTA => 0.465,
        WASP => 0.46,
        MEDUSA => 0.64,
        IRIS => 0.45,
        RAZOR => 0.465,
        ECLIPSE => 0.605,
        MARKSMAN => 0.34,
        RAM => 0.565,
        TENDER => 0.475,
        HOWLER => 0.56,
        LEECH => 0.38,
        SLUG => 0.47,
        AEGIS => 0.583,
        GEYSER => 0.596,
        DART => 0.37,
        FUSE => 0.495,
        WEAVER => 0.432,
        OBELISK => 0.578,
        _ => 0.,
    }
}
// All queues use simulation ticks. Warden is the same worker while armed.
pub const PRICE: [i32; COUNT] = [
    165, 120, 0, 70, 50, 45, 90, 50, 45, 72, 40, 84, 50, 85, 18, 44, 67, 45, 70, 45, 70, 18, 95,
    55, 110, 40, 88, 52, 92, 98, 76, 91, 98, 165, 72, 160, 76, 168, 110, 100, 105, 55, 91, 172, 48,
    85, 155, 53, 89, 164, 58, 114, 68, 153, 51, 82, 110, 142, 60, 86, 69, 153, 125, 118, 120, 50,
    45, 52, 52, 48, 53, 87, 62, 69, 91, 87, 94,
];
pub const RARE: [i32; COUNT] = [
    0, 10, 0, 3, 0, 0, 5, 5, 3, 4, 2, 4, 3, 5, 0, 2, 5, 2, 5, 2, 5, 0, 4, 1, 6, 0, 5, 1, 5, 5, 3,
    4, 5, 10, 3, 9, 4, 10, 5, 5, 5, 2, 5, 10, 2, 4, 9, 3, 5, 10, 1, 5, 3, 9, 1, 3, 5, 8, 1, 4, 3,
    9, 5, 5, 5, 2, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4,
];
pub const TIME: [u32; COUNT] = [
    150, 120, 0, 60, 55, 45, 90, 55, 45, 65, 42, 80, 48, 76, 60, 45, 65, 45, 65, 45, 45, 65, 130,
    53, 110, 43, 85, 49, 88, 90, 68, 84, 90, 150, 65, 145, 68, 155, 145, 150, 140, 60, 83, 154, 54,
    76, 148, 55, 79, 150, 57, 103, 72, 146, 51, 78, 108, 136, 56, 86, 64, 143, 131, 128, 125, 58,
    53, 56, 65, 64, 62, 79, 66, 66, 109, 105, 107,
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
        (_, PICKET) => (76, 0, 5.25, 9.75),
        (_, FALCON) => (137, 2, 5.15, 7.5),
        (_, CONDOR) => (242, 3, 3.12, 6.25),
        (_, MANTA) => (94, 1, 4.7, 9.5),
        (_, WASP) => (148, 1, 4.86, 7.5),
        (_, MEDUSA) => (264, 2, 2.86, 6.),
        (_, IRIS) => (68, 0, 5.18, 10.),
        (_, RAZOR) => (109, 1, 5.6, 7.75),
        (_, ECLIPSE) => (188, 2, 3.65, 6.5),
        (_, MARKSMAN) => (64, 0, 2.76, 7.6),
        (_, RAM) => (293, 4, 2.5, 5.5),
        (_, TENDER) => (135, 2, 2.78, 6.),
        (_, HOWLER) => (157, 2, 1.68, 5.),
        (_, LEECH) => (118, 1, 3.47, 6.1),
        (_, SLUG) => (145, 1, 2.38, 6.35),
        (_, AEGIS) => (264, 4, 2.1, 5.6),
        (_, GEYSER) => (201, 2, 1.69, 5.25),
        (_, DART) => (76, 0, 3.48, 6.75),
        (_, FUSE) => (192, 2, 2.75, 5.6),
        (_, WEAVER) => (120, 1, 2.98, 7.85),
        (_, OBELISK) => (164, 2, 1.78, 5.5),
        (_, HANGAR) => (435, 2, 0., 5.5),
        (_, ROOST) => (450, 2, 0., 5.25),
        (_, GANTRY) => (398, 2, 0., 6.),
        (_, SPECTRUM) => (174, 1, 0., 6.),
        (_, HOLLOW) => (203, 1, 0., 5.5),
        (_, TRIPOD) => (159, 1, 0., 7.75),
        (_, FLAKPOST) => (238, 2, 0., 8.5),
        (_, ANEMONE) => (246, 1, 0., 8.),
        (_, HALO) => (202, 1, 0., 8.5),
        (_, DEPOT) => (238, 1, 0., 4.5),
        (_, MANTLE) => (211, 1, 0., 5.),
        (_, VEIL) => (191, 1, 0., 5.25),
        (_, WORKS) => (326, 2, 0., 5.),
        (_, VENT) => (346, 2, 0., 5.),
        (_, MATRIX) => (312, 2, 0., 5.),
        (_, HQ) => (1150, 3, 0., 8.),
        (_, FACTORY) => (540, 2, 0., 5.),
        (_, GUN) => (315, 2, 0., 7.5),
        (_, LAB) => (340, 1, 0., 5.),
        (_, TRUCK) => (90, 1, 2.45, 5.25),
        (_, WARDEN) => (90, 1, 2.76, 4.),
        (SHELL, GUARD) => (97, 1, 2.5, 6.5),
        (ARRAY, GUARD) => (82, 0, 2.95, 7.5),
        (_, GUARD) => (84, 0, 2.65, 7.),
        (SHELL, TANK) => (238, 4, 1.88, 5.5),
        (ARRAY, TANK) => (204, 2, 2.23, 6.5),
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
        (_, NEEDLE) => (72, 0, 3.92, 8.75),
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
        (_, LANCE) => (134, 1, 2.12, 6.5),
        (_, MICROPHONE | WELL | BEACON) => (155, 1, 0., if k == BEACON { 8.5 } else { 6. }),
        (_, JAMMER | REEF | PRISM) => (220, 2, 0., 5.),
        _ => (0, 0, 0., 0.),
    };
    let (range, damage, pen, cycle, air) = match (f, k) {
        (_, FALCON) => (4.2, 8, 0, 6, true),
        (_, CONDOR) => (5.85, 51, 3, 24, false),
        (_, WASP) => (3.9, 8, 1, 7, true),
        (_, MEDUSA) => (5.35, 36, 2, 18, false),
        (_, RAZOR) => (4.4, 6, 0, 5, true),
        (_, ECLIPSE) => (6.15, 41, 4, 20, false),
        (_, MARKSMAN) => (6.55, 18, 1, 17, false),
        (_, RAM) => (3.05, 25, 2, 11, false),
        (_, HOWLER) => (10.15, 42, 3, 26, false),
        (_, LEECH) => (1.46, 17, 2, 8, false),
        (_, SLUG) => (6.55, 17, 1, 13, false),
        (_, AEGIS) => (3.55, 15, 1, 12, false),
        (_, GEYSER) => (8.85, 37, 2, 23, false),
        (_, DART) => (4.95, 12, 4, 8, false),
        (_, FUSE) => (3.6, 17, 2, 9, false),
        (_, WEAVER) => (5., 9, 0, 9, false),
        (_, OBELISK) => (7.45, 41, 4, 21, false),
        (_, FLAKPOST) => (3.65, 6, 0, 9, true),
        (_, ANEMONE) => (3.5, 9, 1, 10, true),
        (_, HALO) => (3.85, 8, 1, 10, true),
        (_, HQ) => (6., 10, 0, 10, true),
        (_, GUN) => (7.35, 19, 2, 8, true),
        (SHELL, GUARD) => (4.35, 12, 1, 8, true),
        (ARRAY, GUARD) => (4.65, 9, 0, 7, true),
        (_, GUARD) => (4.25, 9, 0, 6, true),
        (SHELL, TANK) => (5.35, 38, 2, 17, false),
        (ARRAY, TANK) => (5.95, 33, 2, 15, false),
        (_, TANK) => (5.5, 34, 2, 16, false),
        (_, FLAK) => (4.85, 9, 0, 6, true),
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
        FALCON => Some((7.25, 22, 2, 6)),
        WASP => Some((6.75, 22, 1, 7)),
        RAZOR => Some((7.55, 16, 2, 5)),
        FLAKPOST => Some((9.35, 31, 2, 7)),
        ANEMONE => Some((8.75, 36, 2, 8)),
        HALO => Some((9.65, 24, 2, 6)),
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
