use super::*;

#[derive(Clone, Copy)]
pub(super) struct FireSolution {
    pub observers: [u32; 2],
    // Zero is a direct radio link. Retain the actual relay ids, since an
    // aircraft can move or be shot down in the same tick as the volley.
    pub relays: [u32; 2],
}

impl Game {
    pub(super) fn convert(&mut self, i: usize) -> i32 {
        let u = &self.units[i];
        if u.faction != SHELL || !matches!(u.kind, TRUCK | WARDEN) {
            return 1;
        }
        if u.cargo > 0 {
            return 15;
        }
        let on = u.kind == TRUCK;
        let t = u.team;
        if on {
            if !self.afford(t, WARDEN) {
                return 5;
            }
            self.charge(t, WARDEN);
        } else if !self.units.iter().any(|v| {
            v.kind == FACTORY
                && v.team == t
                && v.build == 0
                && dist(v.p, u.p) <= 3.25
                && self.map.los(v.p, u.p)
        }) {
            return 4;
        }
        let u = &mut self.units[i];
        u.command(IDLE, u.p, 0);
        u.refit = if on { TIME[WARDEN] } else { 80 };
        0
    }
    pub(super) fn connect(&mut self, i: usize, id: u32) -> i32 {
        let u = &self.units[i];
        if u.faction != ARRAY || u.kind != TRUCK {
            return 1;
        }
        if u.cargo > 0 {
            return 15;
        }
        if u.station || u.deploy > 0 {
            return 8;
        }
        let Some(f) = self
            .units
            .iter()
            .find(|f| f.team == u.team && f.kind == FACTORY && f.id == id && f.build == 0)
        else {
            return 1;
        };
        if u.order == LINK && u.target == id {
            return 0;
        }
        if self
            .units
            .iter()
            .filter(|v| v.order == LINK && v.target == id)
            .count()
            >= 2
        {
            return 16;
        }
        let p = f.p;
        self.units[i].command(LINK, p, id);
        0
    }
}

impl Entity {
    pub fn sight(&self) -> f32 {
        self.optics()
            + match (self.kind, self.station) {
                (FAN, true) => 10.,
                (TRUCK, true) => 8.,
                _ => profile(self.faction, self.kind).sight,
            }
    }
    pub(super) fn connected(&self, f: &Entity, map: &Map) -> bool {
        self.order == LINK
            && self.target == f.id
            && self.team == f.team
            && self.goal == f.p
            && self.service_side(self.p, f.face)
            && self.building(map)
    }
    pub(super) fn restoration(&self, snapshot: &[Entity], map: &Map) -> Option<(usize, u32)> {
        snapshot
            .iter()
            .enumerate()
            .filter(|(_, v)| {
                v.team == self.team
                    && mobile(v.kind)
                    && !flying(v.kind)
                    && v.kind != PILOT
                    && v.hp < profile(v.faction, v.kind).hp
                    && dist(v.p, self.p) <= 4.5
                    && v.still >= 10
                    && map.los(self.p, v.p)
            })
            .min_by_key(|(_, v)| v.hp * 100 / profile(v.faction, v.kind).hp)
            .map(|(i, v)| (i, v.id))
    }
    // Two independent optical baselines. A flying relay can bridge a broken
    // radio path, but never counts as a second observation or clears a shot.
    pub(super) fn crossfix(
        &self,
        target: &Entity,
        units: &[Entity],
        map: &Map,
    ) -> Option<FireSolution> {
        if flying(target.kind) {
            return None;
        }
        let uplink = |v: &Entity| {
            if v.id == self.id
                || v.team != self.team
                || v.silent
                // Adhesive obscures the precision baseline, but not ordinary
                // sight, weapons or an overhead radio relay.
                || v.resin > 0
                || v.deploy > 0
                || v.build > 0
                || !(v.station
                    || spotter(v.kind)
                    || (matches!(v.kind, GUARD | KITE | WEAVER) && (v.still >= 10 || v.adapted())))
            {
                return None;
            }
            let sees = if flying(v.kind) {
                dist(v.p, target.p) <= v.sight()
            } else {
                map.optical(v.p, target.p, v.sight())
            };
            if !sees {
                return None;
            }
            if dist(v.p, self.p) <= 7. && map.los(v.p, self.p) {
                return Some(0);
            }
            units
                .iter()
                .find(|d| {
                    matches!(d.kind, DRONE | IRIS | WEAVER)
                        && d.id != v.id
                        && (d.kind != WEAVER
                            || (d.resin == 0 && map.los(v.p, d.p) && map.los(d.p, self.p)))
                        && d.team == self.team
                        && dist(v.p, d.p) <= 11.
                        && dist(d.p, self.p) <= 11.
                })
                .map(|d| d.id)
        };
        let mut sites: Vec<(&Entity, u32)> = vec![];
        for node in units {
            let Some(relay) = uplink(node) else {
                continue;
            };
            for &(peer, through) in &sites {
                let a = dist(node.p, target.p);
                let b = dist(peer.p, target.p);
                let c = dist(node.p, peer.p);
                // Independent bearings separated by at least 30 degrees.
                if c >= 3. && a * a + b * b - c * c <= 3f32.sqrt() * a * b {
                    return Some(FireSolution {
                        observers: [peer.id, node.id],
                        relays: [through, relay],
                    });
                }
            }
            sites.push((node, relay));
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn open(side: usize) -> Game {
        let mut game = Game::configured([side, HUMAN], true, false);
        game.units.clear();
        game.map.ground.fill(0);
        game.map.block.fill(false);
        game.fog.fill([0; N]);
        game
    }

    #[test]
    fn specialist_parts_require_a_finished_lab_at_payment_only() {
        for (side, scout, heavy, fort) in [
            (HUMAN, OUTRIDER, BREAKER, BASTION),
            (SHELL, SKITTER, SPITTER, SNARE),
            (ARRAY, NEEDLE, ARC, LENS),
        ] {
            let mut g = open(side);
            g.spawn(0, FACTORY, (10., 10.), false);
            g.spawn(0, LAB, (15., 10.), true);
            let (plant, cash) = (g.units[0].id, g.mats[0]);
            assert_eq!(g.order(0, plant, 5, HOME, heavy as u32), 21);
            assert_eq!(g.order(0, plant, 5, HOME, fort as u32), 1);
            assert_eq!(g.mats[0], cash);
            assert_eq!(g.order(0, plant, 5, HOME, scout as u32), 0);
            g.units[1].build = 0;
            assert_eq!(g.order(0, plant, 5, HOME, heavy as u32), 0);
            g.units[1].hp = 0;
            for _ in 0..TIME[scout] + TIME[heavy] + 10 {
                g.step();
            }
            assert!(g.units.iter().any(|u| u.kind == scout));
            assert!(g.units.iter().any(|u| u.kind == heavy));
            assert_eq!(g.order(0, plant, 5, HOME, heavy as u32), 21);
        }
    }
    #[test]
    fn weapons_can_harry_a_worker_before_they_can_breach_the_plating() {
        for (faction, weapon, building, worker) in [
            (HUMAN, GUARD, 4, 8),
            (SHELL, GUARD, 8, 12),
            (ARRAY, NEEDLE, 2, 6),
            (HUMAN, FLAK, 2, 8),
            (HUMAN, GUNSHIP, 56, 41),
        ] {
            for (target, expected) in [(FACTORY, building), (TRUCK, worker)] {
                let mut g = open(faction);
                g.spawn(0, weapon, (10., 10.), false);
                g.spawn(1, target, (14., 10.), false);
                let before = g.units[1].hp;
                g.see();
                g.step();
                assert_eq!(g.units[1].hp, before - expected, "{weapon} vs {target}");
            }
        }
    }

    #[test]
    fn mortar_arcs_require_sight_have_a_blind_zone_and_splash_both_ground_teams() {
        let mut g = open(HUMAN);
        g.spawn(0, MORTAR, (10., 10.), false);
        g.spawn(1, TRUCK, (17., 10.), false);
        g.spawn(1, TRUCK, (12., 10.), false);
        for u in &mut g.units[1..] {
            u.command(IDLE, u.p, 0);
        }
        let wall = cell((14., 10.));
        g.map.ground[wall] = 1;
        g.map.block[wall] = true;
        g.see();
        g.step();
        assert!(g.shots.is_empty());
        g.spawn(0, TRUCK, (17., 11.4), false);
        g.spawn(0, GUNSHIP, (17., 10.1), false);
        g.spawn(1, GUNSHIP, (18., 10.), false);
        for u in &mut g.units[3..] {
            u.command(IDLE, u.p, 0);
            u.cd = 100;
        }
        g.see();
        g.step();
        assert_eq!(g.shots.len(), 1);
        assert_eq!(g.shots[0].target, g.units[1].id);
        assert_eq!(g.units[1].hp, 90 - 32);
        assert_eq!(g.units[2].hp, 90);
        assert_eq!(g.units[3].hp, 90 - MORTAR_DAMAGE);
        for u in &g.units[4..] {
            assert_eq!(u.hp, profile(HUMAN, GUNSHIP).hp);
        }
    }

    #[test]
    fn armoured_borer_only_recovers_health_from_hostile_buildings() {
        for (kind, patch, damage) in [(TRUCK, 0, 51), (LAB, BORER_PATCH, 90)] {
            let mut g = open(SHELL);
            g.spawn(0, BORER, (10., 10.), false);
            g.spawn(1, kind, (11.56, 10.), false);
            assert!(!g.units[0].vacant());
            g.units[0].hp = 170;
            g.see();
            g.step();
            assert_eq!(g.units[0].hp, 170 + patch);
            assert_eq!(g.units[1].hp, profile(HUMAN, kind).hp - damage);
            assert_eq!(g.order(0, g.units[0].id, LEAVE, HOME, 0), 0);
        }
    }

    #[test]
    fn a_kite_needs_a_second_to_take_a_bearing_and_a_live_baseline_for_each_shot() {
        let mut g = open(ARRAY);
        g.spawn(0, DRIVER, (10., 10.), false);
        g.spawn(0, KITE, (14., 7.), false);
        g.spawn(0, NEEDLE, (14., 13.), false);
        g.spawn(1, FACTORY, (20., 10.), false);
        g.units[1].still = 8;
        g.see();
        g.step();
        assert!(g.shots.is_empty());
        for _ in 0..2 {
            g.step();
        }
        assert_eq!(g.units[3].hp, 540 - 59 - 22 - DRIVER_LOCK);
        assert!(g.units[0].cd <= 21);
        g.units[0].cd = 0;
        g.units[2].resin = 9;
        g.step();
        assert!(g.shots.is_empty());
        assert_eq!(g.units[0].sources, [0; 2]);
    }

    #[test]
    fn airborne_attackers_ignore_ground_obstacles_and_draw_actual_anti_air_fire() {
        for (team, k, amount) in [(HUMAN, FLAK, 21), (SHELL, URCHIN, 31), (ARRAY, KITE, 14)] {
            let mut g = open(team);
            g.spawn(0, k, (10., 10.), false);
            g.spawn(1, GUNSHIP, (16., 10.), false);
            g.spawn(0, TANK, (16., 10.), false);
            g.spawn(0, DRONE, (14., 11.), false);
            let wall = cell((13., 10.));
            g.map.ground[wall] = 1;
            g.map.block[wall] = true;
            g.see();
            let plane = g.units[1].id;
            assert_eq!(g.order(0, g.units[2].id, FOCUS, HOME, plane), 9);
            assert_eq!(g.order(0, g.units[2].id, FOCUS, HOME, plane + 1000), 1);
            assert_eq!(g.order(1, plane, MOVE, (9., 10.), 0), 0);
            g.step();
            assert_eq!(g.units[1].hp, profile(HUMAN, GUNSHIP).hp - amount);
            g.units[0].cd = 100;
            for _ in 0..24 {
                g.step();
            }
            assert!(g.units[1].p.0 < 12.);
        }
    }
    #[test]
    fn close_raiders_can_get_under_a_bastion_and_a_spotter_opens_the_outer_ring() {
        let mut g = open(HUMAN);
        g.spawn(0, BASTION, (10., 10.), false);
        g.spawn(1, GUARD, (12., 10.), false);
        g.spawn(1, TANK, (18., 10.), false);
        g.see();
        g.step();
        assert_eq!(g.units[1].hp, profile(HUMAN, GUARD).hp);
        assert_eq!(g.units[2].hp, profile(HUMAN, TANK).hp);
        g.spawn(0, OUTRIDER, (11., 14.), false);
        g.see();
        let scout = g.units[3].id;
        assert_eq!(g.order(0, scout, 14, HOME, 0), 0);
        assert_eq!(g.order(0, scout, 14, HOME, 0), 11);
        assert_eq!(g.order(0, scout, 15, HOME, 0), 1);
        g.step();
        assert_eq!(g.units[2].hp, profile(HUMAN, TANK).hp - 39);
        assert_eq!(g.units[3].recovery, 149);
    }
    #[test]
    fn bunker_breaker_and_shell_raider_apply_only_their_matching_bonus() {
        for (side, attacker, target, damage) in [
            (HUMAN, BREAKER, FACTORY, 54),
            (HUMAN, BREAKER, TANK, 30),
            (SHELL, SKITTER, TRUCK, 18),
            (SHELL, SKITTER, GUARD, 13),
        ] {
            let mut g = open(side);
            g.spawn(0, attacker, (10., 10.), false);
            g.spawn(
                1,
                target,
                (if attacker == BREAKER { 14. } else { 11.2 }, 10.),
                false,
            );
            let before = g.units[1].hp;
            g.see();
            g.step();
            assert_eq!(g.units[1].hp, before - damage);
        }
    }
    #[test]
    fn scatter_and_single_arc_resolve_in_one_volley_and_ignore_friends_and_aircraft() {
        for (side, attacker) in [(ARRAY, ARC), (SHELL, SPITTER)] {
            let mut g = open(side);
            g.spawn(0, attacker, (10., 10.), false);
            g.spawn(1, GUARD, (14., 10.), false);
            g.spawn(1, GUARD, (14., 11.), false);
            g.spawn(1, GUARD, (14., 8.4), false);
            g.spawn(0, GUARD, (15., 10.), false);
            g.spawn(1, DRONE, (14., 10.), false);
            // Exclude damage by the independent guards.
            for u in &mut g.units[1..] {
                u.cd = 100;
            }
            g.see();
            let hp = g.units.iter().map(|u| u.hp).collect::<Vec<_>>();
            g.step();
            assert_eq!(g.shots.len(), 1);
            assert_eq!(hp[2] - g.units[2].hp, 10);
            assert_eq!(hp[3] - g.units[3].hp, if attacker == ARC { 0 } else { 10 });
            assert_eq!(g.units[4].hp, hp[4]);
            assert_eq!(g.units[5].hp, hp[5]);
            let bounced = g.shots[0].bounce;
            if attacker == ARC {
                assert_eq!(bounced.unwrap().0, g.units[2].id)
            } else {
                assert!(bounced.is_none())
            }
        }
    }
    #[test]
    fn the_discharge_cannot_jump_to_a_hidden_enemy_or_track_it_on_the_tape() {
        let mut g = open(ARRAY);
        g.spawn(0, ARC, (10., 10.), false);
        g.spawn(1, GUARD, (14., 10.), false);
        g.spawn(1, GUARD, (16., 10.), false);
        g.see();
        assert_ne!(g.fog[0][cell(g.units[2].p)], 2);
        g.step();
        assert!(g
            .shots
            .iter()
            .find(|s| s.kind == ARC)
            .unwrap()
            .bounce
            .is_none());
        assert_eq!(g.units[2].hp, profile(HUMAN, GUARD).hp);
    }
    #[test]
    fn snare_coats_ground_and_listens_for_the_next_volley() {
        let mut g = open(SHELL);
        g.spawn(0, SNARE, (10., 10.), false);
        g.spawn(1, GUARD, (14., 10.), false);
        g.spawn(1, DRONE, (12., 10.), false);
        g.see();
        g.step();
        assert_eq!(g.units[1].resin, SNARE_TICKS);
        assert_eq!(g.units[2].resin, 0);
        assert!(g.pickups.iter().any(|u| u.kind == SNARE));
    }
    #[test]
    fn lens_needs_two_other_observers_and_a_moving_needle_is_one_of_them() {
        let mut g = open(ARRAY);
        g.spawn(0, LENS, (10., 10.), false);
        g.spawn(1, GUARD, (17., 10.), false);
        g.spawn(0, NEEDLE, (14., 13.), false);
        g.units[2].cd = 100;
        g.see();
        g.step();
        assert_eq!(g.units[1].hp, profile(HUMAN, GUARD).hp);
        g.spawn(0, NEEDLE, (14., 7.), false);
        for i in [2, 3] {
            g.units[i].still = 0;
            g.units[i].cd = 100;
            g.units[i].command(MOVE, (15., 10.), 0);
        }
        g.step();
        assert_eq!(g.units[0].sources, [g.units[2].id, g.units[3].id]);
        assert_eq!(g.units[0].cd, 7);
        assert_eq!(g.units[1].hp, profile(HUMAN, GUARD).hp - 13);
    }

    #[test]
    fn resin_interrupts_an_optical_bearing_but_not_normal_vision_or_fire() {
        let mut g = open(ARRAY);
        g.spawn(0, LANCE, (10., 10.), false);
        g.spawn(1, GUARD, (18., 10.), false);
        g.spawn(0, NEEDLE, (14., 13.), false);
        g.spawn(0, NEEDLE, (14., 7.), false);
        g.units[2].resin = 2;
        g.see();
        for _ in 0..2 {
            g.step();
            assert_eq!(g.fog[0][cell(g.units[1].p)], 2);
            assert_eq!(g.units[0].sources, [0; 2]);
            assert!(g.shots.iter().all(|s| s.source != g.units[0].id));
        }
        g.step();
        assert_eq!(g.units[0].sources, [g.units[2].id, g.units[3].id]);
        assert!(g.shots.iter().any(|s| s.source == g.units[0].id));
        g.units[0].cd = 0;
        g.units[3].resin = 3;
        g.units[1].p = (15., 10.);
        g.step();
        assert_eq!(g.units[0].sources, [0; 2]);
        assert!(g.shots.iter().any(|s| s.source == g.units[0].id));
    }
    #[test]
    fn low_ground_high_ground_and_flying_observers_have_distinct_visibility() {
        let mut g = open(HUMAN);
        let high = (16., 10.);
        g.map.ground[cell(high)] = 2;
        g.spawn(0, GUARD, (10., 10.), false);
        g.spawn(1, GUARD, high, false);
        g.see();
        assert_ne!(g.fog[0][cell(high)], 2);
        assert_eq!(g.fog[1][cell((7., 10.))], 2);
        assert_eq!(g.order(0, g.units[0].id, FOCUS, HOME, g.units[1].id), 1);
        g.map.ground[cell((13., 10.))] = 1;
        g.see();
        assert_eq!(g.fog[1][cell((10., 10.))], 1);
        g.spawn(0, DRONE, (10., 10.), false);
        g.see();
        assert_eq!(g.fog[0][cell(high)], 2);
        assert!(g.map.optical(high, (8., 12.), 7.));
        assert!(!g.map.optical((10., 10.), high, 7.));
    }

    #[test]
    fn a_group_can_settle_near_its_goal_without_rounding_a_blocked_pass() {
        let mut g = open(SHELL);
        let from = (8., 11.);
        let to = (11.5, 11.);
        let r = radius(TANK);
        // A line of stationary allies runs almost to the edge. The other
        // side is visible but forcing an exact slot would be a 20-tile trip.
        let crowd: Vec<_> = (1..=22)
            .map(|y| ((10., y as f32), r + radius(GUARD)))
            .collect();
        let hold = g.map.path(from, to, r, &crowd, true);
        assert!(!hold.is_empty());
        assert!(hold.iter().all(|p| p.0 < 10. && dist(from, *p) < 2.));
        assert_eq!(g.map.around(from, to, r, &crowd).first(), Some(&to));
        // When a cliff separates the lanes, short Euclidean distance is
        // insufficient. A unit must still cross the pass.
        for y in 1..=22 {
            g.map.block[10 + W * y] = true;
            g.map.ground[10 + W * y] = 1;
        }
        let destination = (12., 11.);
        let way = g.map.path(from, destination, r, &[], true);
        assert!(way.iter().any(|p| p.0 > 10.));
        assert!(way.iter().any(|p| p.1 > 22.));
    }

    #[test]
    fn acoustic_receivers_are_sampled_before_the_volley() {
        let mut g = open(HUMAN);
        g.spawn(0, GUARD, (9., 10.), false);
        g.spawn(1, GUARD, (11., 10.), false);
        g.spawn(0, LISTENER, (9., 12.), false);
        g.spawn(0, MICROPHONE, (8., 14.), true);
        g.units[3].build = 1;
        g.spawn(0, TRUCK, (8., 15.08), false);
        let id = g.units[3].id;
        g.units[4].face = -std::f32::consts::FRAC_PI_2;
        assert_eq!(g.order(0, g.units[4].id, RESUME, HOME, id), 0);
        // Dock first so the last construction tick coincides with the volley.
        for _ in 0..construction::DOCK_TICKS {
            g.units[4].approach(&g.map, &[]);
        }
        let p = g.units[2].p;
        g.order(0, g.units[2].id, MOVE, (5., 12.), 0);
        g.see();
        g.step();
        assert_eq!(g.shots.len(), 2);
        assert_eq!(g.units[3].build, 0);
        assert_ne!(g.units[2].p, p);
        assert_eq!(g.pickups.len(), 1);
        assert_eq!(g.pickups[0].p, p);
        assert_eq!(g.pickups[0].kind, LISTENER);
        assert_eq!(g.pickups[0].team, 0);
        assert_eq!(g.pickups[0].still, 0);
        g.step();
        assert!(g.pickups.is_empty());
    }

    #[test]
    fn placement_cannot_probe_hidden_buildings_or_the_edge_of_a_mobile_hull() {
        let mut g = open(HUMAN);
        let p = (13., 10.);
        g.spawn(0, FACTORY, (8., 10.), false);
        g.see();
        assert_eq!(g.fog[0][cell(p)], 2);
        assert_eq!(g.place(0, GUN, p), 4);
        g.spawn(1, TANK, (14.03, 10.), false);
        assert_eq!(g.place(0, GUN, p), 4);
        let q = (14., 11.);
        assert_eq!(g.place(0, MICROPHONE, q), 4);
        g.spawn(1, GUN, q, false);
        assert_eq!(g.place(0, MICROPHONE, q), 4);
        g.spawn(0, DRONE, (13., 11.), false);
        g.see();
        assert_eq!(g.place(0, GUN, p), 2);
        assert_eq!(g.place(0, MICROPHONE, q), 2);
        assert_eq!(g.place(0, MICROPHONE, (12., 10.)), 0);
    }

    #[test]
    fn warden_requires_an_unloaded_worker_and_preserves_id_and_damage_in_both_directions() {
        let mut g = open(SHELL);
        g.spawn(0, TRUCK, (9., 9.), false);
        g.spawn(0, FACTORY, (12., 9.), false);
        let id = g.units[0].id;
        g.units[0].hp = 47;
        g.units[0].cargo = 1;
        let budget = g.mats[0];
        assert_eq!(g.order(0, id, REFIT, HOME, 0), 15);
        g.units[0].cargo = 0;
        assert_eq!(g.order(0, id, REFIT, HOME, 0), 0);
        assert_eq!(g.order(0, id, HARVEST, HOME, 0), 14);
        assert_eq!(g.order(0, id, REFIT, HOME, 0), 14);
        assert_eq!(g.mats[0], budget - PRICE[WARDEN]);
        for _ in 0..TIME[WARDEN] - 1 {
            g.step();
        }
        assert_eq!(g.units[0].kind, TRUCK);
        g.step();
        assert_eq!(g.units[0].kind, WARDEN);
        assert_eq!(g.units[0].hp, 47);
        assert_eq!(g.order(0, id, HARVEST, HOME, 0), 1);
        g.units[0].p = (8., 9.);
        assert_eq!(g.order(0, id, REFIT, HOME, 0), 4);
        g.units[0].p = (9., 9.);
        assert_eq!(g.order(0, id, REFIT, HOME, 0), 0);
        for _ in 0..80 {
            g.step();
        }
        let u = &g.units[0];
        assert_eq!((u.id, u.order, u.kind, u.hp), (id, HARVEST, TRUCK, 47));
        assert_eq!(g.mats[0], budget - PRICE[WARDEN]);
    }
    #[test]
    fn mould_bonus_only_applies_to_a_paid_follower() {
        for faction in [SHELL, HUMAN] {
            let mut g = open(faction);
            g.spawn(0, FACTORY, (10., 10.), false);
            let id = g.units[0].id;
            assert_eq!(g.order(0, id, 5, HOME, WARDEN as u32), 1);
            for _ in 0..2 {
                assert_eq!(g.order(0, id, 5, HOME, GUARD as u32), 0);
            }
            assert_eq!(g.units[0].left, TIME[GUARD]);
            for _ in 0..TIME[GUARD] {
                g.step();
            }
            assert_eq!(g.units[0].left, if faction == SHELL { 23 } else { 45 });
            assert_eq!(g.units.len(), 2);
            assert_eq!(g.order(0, id, 11, HOME, 0), 0);
            assert_eq!(g.order(0, id, 5, HOME, GUARD as u32), 0);
            assert_eq!(g.units[0].left, 45);
        }
    }
    #[test]
    fn reef_respects_terrain_materials_and_motion() {
        let mut g = open(SHELL);
        g.spawn(0, REEF, (10., 10.), false);
        g.spawn(0, GUARD, (14., 10.), false);
        g.spawn(0, DRONE, (11., 10.), false);
        g.units[1].hp = 46;
        g.units[2].hp = 1;
        g.mats[0] = 1;
        g.map.ground[cell((12., 10.))] = 1;
        for _ in 0..10 {
            g.step();
        }
        assert_eq!(g.mats[0], 1);
        g.map.ground[cell((12., 10.))] = 0;
        for _ in 0..20 {
            g.step();
        }
        assert_eq!(g.mats[0], 0);
        assert_eq!(g.units[1].hp, 51);
        assert_eq!(g.units[2].hp, 1);
        g.tick = 39;
        g.mats[0] = 5;
        g.units[1].still = 0;
        g.step();
        assert_eq!(g.mats[0], 5);
    }
    #[test]
    fn array_links_use_physical_workers_and_release_immediately() {
        let mut g = open(ARRAY);
        g.spawn(0, FACTORY, (10., 10.), false);
        let id = g.units[0].id;
        assert_eq!(g.order(0, id, 5, HOME, LANCE as u32), 0);
        for (i, p) in [(7., 10.), (10., 7.), (13., 10.)].into_iter().enumerate() {
            g.spawn(0, TRUCK, p, false);
            let truck = g.units.last().unwrap().id;
            assert_eq!(
                g.order(0, truck, LINK, HOME, id),
                if i == 2 { 16 } else { 0 }
            );
        }
        for _ in 0..3 {
            g.step();
        }
        assert_eq!(g.units[0].left, TIME[LANCE] - 3);
        for _ in 0..50 {
            if g.units[1].sources[0] == id && g.units[2].sources[0] == id {
                break;
            }
            g.step();
        }
        let before = g.units[0].left;
        for _ in 0..3 {
            g.step();
        }
        assert_eq!(g.units[0].left, before - 5);
        assert_eq!(g.units[1].sources[0], id);
        assert_eq!(g.order(0, g.units[1].id, HARVEST, HOME, 0), 0);
        assert!(g.units[2].connected(&g.units[0], &g.map));
        g.units[2].p = (10., 7.);
        for _ in 0..3 {
            g.step();
        }
        assert_eq!(g.units[0].left, before - 8);
        assert_eq!(g.units[1].sources[0], 0);
        assert_eq!(g.units[2].sources[0], 0);
    }
    #[test]
    fn crossfire_requires_independent_observations_and_a_clear_firing_lane() {
        let mut g = open(ARRAY);
        g.spawn(0, LANCE, (10., 10.), false);
        g.spawn(1, GUARD, (19., 10.), false);
        g.spawn(0, BEACON, (15., 14.), false);
        g.spawn(0, GUARD, (15., 13.), false);
        g.spawn(0, DRONE, (14., 11.), false);
        g.see();
        g.step();
        assert!(!g.shots.iter().any(|s| s.kind == LANCE));
        g.units[3].still = 12;
        g.step();
        assert_eq!(g.units[0].sources, [0, 0]);
        g.units[3].p = (15., 6.);
        g.units[3].still = 0;
        g.step();
        assert_eq!(g.units[0].sources, [0, 0]);
        g.units[3].still = 10;
        g.map.ground[cell((14., 10.))] = 1;
        g.step();
        assert_eq!(g.units[0].sources, [0, 0]);
        g.map.ground[cell((14., 10.))] = 0;
        g.step();
        assert!(g.shots.iter().any(|s| s.kind == LANCE));
        assert_eq!(g.units[0].sources, [g.units[2].id, g.units[3].id]);
        assert_eq!(g.units[0].cd, profile(ARRAY, LANCE).cycle - 4);
        g.units[2].build = 3;
        g.step();
        assert_eq!(g.units[0].sources, [0, 0]);
    }
    #[test]
    fn relay_can_bridge_an_obscured_link_but_never_a_missing_eye() {
        let mut g = open(ARRAY);
        for (t, k, p) in [
            (0, LANCE, (10., 10.)),
            (1, TRUCK, (18., 10.)),
            (0, BEACON, (15., 5.)),
            (0, BEACON, (15., 14.)),
        ] {
            g.spawn(t, k, p, false);
        }
        g.map.ground[cell((12., 8.))] = 1;
        let linked = |g: &Game| g.units[0].crossfix(&g.units[1], &g.units, &g.map).is_some();
        assert!(!linked(&g));
        g.spawn(0, DRONE, (10., 14.), false);
        assert!(linked(&g));
        g.see();
        g.step();
        assert_eq!(g.units[0].relays, [g.units[4].id, 0]);
        g.map.ground[cell((16., 7.))] = 1;
        assert!(!linked(&g));
        g.step();
        assert_eq!(g.units[0].relays, [0, 0]);
    }
    #[test]
    fn deployed_sensors_cannot_move_or_mine_and_must_pack_first() {
        for k in [TRUCK, FAN] {
            let mut g = open(ARRAY);
            g.spawn(0, k, (7., 9.), false);
            let id = g.units[0].id;
            assert_eq!(g.order(0, id, 14, HOME, 0), 1);
            assert_eq!(g.order(0, id, 8, HOME, 0), 0);
            for _ in 0..40 {
                g.step();
            }
            assert!(g.units[0].station);
            assert!(g.units[0].sight() >= 8.);
            assert_eq!(g.order(0, id, MOVE, HOME, 0), 8);
            assert_eq!(g.order(0, id, HARVEST, HOME, 0), 8);
            if k == FAN {
                assert_eq!(g.order(0, id, 14, HOME, 0), 0);
                assert_eq!(g.order(0, id, 14, HOME, 0), 11);
            }
            assert_eq!(g.order(0, id, 8, HOME, 0), 0);
            for _ in 0..10 {
                g.step();
            }
            assert_eq!(g.order(0, id, MOVE, HOME, 0), 0);
        }
    }
    #[test]
    fn mandibles_must_close_to_contact_and_cannot_hit_air() {
        let mut g = open(SHELL);
        g.spawn(0, BULWARK, (10., 10.), false);
        g.spawn(1, DRONE, (10.8, 10.), false);
        g.spawn(1, TRUCK, (12., 10.), false);
        g.units[2].order = IDLE;
        g.see();
        g.step();
        assert!(g.shots.is_empty());
        g.units[2].p = (11.4, 10.);
        g.step();
        let shot = g.shots[0];
        assert_eq!(
            (shot.source, shot.target, shot.salvo),
            (g.units[0].id, g.units[2].id, 0)
        );
        assert_eq!(g.units[2].hp, profile(HUMAN, TRUCK).hp - 32);
        for _ in 0..profile(SHELL, BULWARK).cycle {
            g.step();
        }
        assert_eq!(g.shots[0].salvo, 1);
    }

    #[test]
    fn resin_reduces_ground_speed_for_exactly_twenty_five_steps_and_never_stacks() {
        let mut g = open(SHELL);
        g.spawn(0, TANK, (10., 10.), false);
        g.spawn(1, GUARD, (14., 10.), false);
        g.see();
        g.step();
        assert_eq!(g.units[1].resin, 25);
        g.units[0].cd = 0;
        g.step();
        assert_eq!(g.units[1].resin, 25);
        g.units[0].silent = true;
        let id = g.units[1].id;
        assert_eq!(g.order(1, id, MOVE, (25., 10.), 0), 0);
        let speed = profile(HUMAN, GUARD).speed / HZ as f32;
        for n in 0..26 {
            let p = g.units[1].p;
            g.step();
            assert!((dist(g.units[1].p, p) - speed * if n < 25 { 0.65 } else { 1. }).abs() < 1e-5);
        }
    }

    #[test]
    fn flak_tracks_aircraft_and_shields_have_a_real_flank() {
        let mut g = open(HUMAN);
        g.spawn(0, FLAK, (8., 8.), false);
        g.spawn(1, GUARD, (12., 8.), false);
        g.spawn(1, DRONE, (16., 8.), false);
        g.spawn(0, DRONE, (10., 9.), false);
        g.see();
        g.step();
        assert_eq!(g.units[2].hp, profile(HUMAN, DRONE).hp - 22);
        assert_eq!(g.units[1].hp, profile(HUMAN, GUARD).hp);
        for (x, damage) in [(14., 2), (6., 6)] {
            let mut g = open(SHELL);
            g.spawn(0, BULWARK, (10., 10.), false);
            g.spawn(1, GUARD, (x, 10.), false);
            g.see();
            g.step();
            assert_eq!(g.units[0].hp, profile(SHELL, BULWARK).hp - damage);
        }
    }
}
