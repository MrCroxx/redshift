use super::*;

// Compute before the volley. A dying shield still covers that tick. Two
// overlapping shields never stack and the heavy shells cannot cover each other.
pub(super) fn shell_cover(snapshot: &[Entity], map: &Map) -> Vec<i32> {
    let mut protected = vec![0; snapshot.len()];
    for guard in snapshot
        .iter()
        .filter(|u| u.kind == AEGIS && !u.vacant() && u.order != LEAVE)
    {
        let range = if guard.adapted() { 4.2 } else { 3.2 };
        for (i, v) in snapshot.iter().enumerate() {
            if v.team == guard.team
                && v.kind != AEGIS
                && mobile(v.kind)
                && !flying(v.kind)
                && !v.vacant()
                && dist(v.p, guard.p) <= range
                && map.los(v.p, guard.p)
            {
                protected[i] = 3;
            }
        }
    }
    protected
}

impl Entity {
    // One active vehicle per bay and tick. Never use a material on a
    // second claim, a wreck or an infantryman. Restarting disabled armour
    // remains a decision for the hauler carrying a repair kit.
    pub(super) fn maintenance(
        &self,
        snapshot: &[Entity],
        map: &Map,
        claimed: &[i32],
    ) -> Option<(usize, u32)> {
        snapshot
            .iter()
            .enumerate()
            .filter(|(i, v)| {
                v.team == self.team
                    && matches!(
                        v.kind,
                        TRUCK | FLAK | TANK | OUTRIDER | BREAKER | MORTAR | RAM | HOWLER
                    )
                    && !v.down
                    && claimed[*i] == 0
                    && v.hp < profile(v.faction, v.kind).hp
                    && dist(self.p, v.p) <= 3.
                    && map.los(self.p, v.p)
            })
            .min_by_key(|(_, v)| v.hp * 100 / profile(v.faction, v.kind).hp)
            .map(|(i, v)| (i, v.id))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn field(a: usize, b: usize) -> Game {
        let mut g = Game::configured([a, b], true, false);
        g.units.clear();
        g.map.ground.fill(0);
        g.map.block.fill(false);
        g.fog.fill([0; N]);
        g.mats.fill(10_000);
        g.fine.fill(2_000);
        g
    }
    fn advance(g: &mut Game, n: u32) {
        for _ in 0..n {
            g.step();
        }
    }

    #[test]
    fn every_new_production_branch_is_payable_by_exactly_one_valid_faction() {
        for (k, &duration) in TIME.iter().enumerate().skip(PICKET) {
            let valid: Vec<_> = (0..3).filter(|&f| allowed(f, k)).collect();
            assert_eq!(valid.len(), 1, "{k}");
            let f = valid[0];
            let mut g = field(f, HUMAN);
            g.tech[0] = u16::MAX;
            for structure in [HQ, FACTORY, LAB, ARMORY + f, HANGAR + f, WORKS + f] {
                g.spawn(0, structure, (5. + g.units.len() as f32 * 7., 16.), false);
            }
            if mobile(k) {
                let producer = producer(k).unwrap();
                assert!(allowed(f, producer));
                let exact = g.units.iter().find(|v| v.kind == producer).unwrap().id;
                let wrong = g
                    .units
                    .iter()
                    .find(|v| {
                        v.kind
                            == if producer == FACTORY {
                                HANGAR + f
                            } else {
                                FACTORY
                            }
                    })
                    .unwrap()
                    .id;
                assert_eq!(g.order(0, wrong, 5, HOME, k as u32), 1);
                assert_eq!(g.order(0, exact, 5, HOME, k as u32), 0, "{k}");
                advance(&mut g, duration);
                assert!(g.units.iter().any(|v| v.kind == k && !v.vacant()), "{k}");
                assert_eq!(g.events.last().unwrap().amount, exact as i32);
            } else {
                g.see();
                assert_eq!(g.place(0, k, (6., 21.)), 0, "{k}");
                assert_eq!(size(k), i32::from(airfield(k)));
            }
        }
    }
    #[test]
    fn decks_launch_vertically_and_only_aircraft_can_block_them() {
        for f in [HUMAN, SHELL, ARRAY] {
            let mut g = field(f, HUMAN);
            let p = (8., 9.);
            g.spawn(0, FACTORY, (19., 14.), false);
            g.spawn(0, HANGAR + f, p, false);
            let deck = g.units[1].id;
            let eye = PICKET + 3 * f;
            assert_eq!(g.order(0, deck, 5, p, (eye + 2) as u32), 23);
            assert_eq!(g.order(0, deck, 5, p, eye as u32), 0);
            assert_eq!(g.order(0, deck, production::EXPEDITE, p, 0), 1);
            assert_eq!(g.order(0, deck, research::ORDER, p, 8), 0);
            assert_eq!(g.order(0, g.units[0].id, 5, p, GUARD as u32), 0);
            g.spawn(0, DRONE, p, false);
            advance(&mut g, TIME[eye]);
            assert!(g.units[1].job.blocked);
            assert!(g.units.iter().any(|v| v.kind == GUARD));
            assert!(g.units[1].study > 0);
            g.units[2].p = (p.0 + 3., p.1);
            g.step();
            let launched = g.units.last().unwrap();
            assert_eq!((launched.kind, launched.p), (eye, p));
            assert!(!g.units[1].job.blocked);
            g.units[1].study = 1;
            g.step();
            assert_eq!(g.order(0, deck, 5, p, (eye + 2) as u32), 0);
        }
    }
    #[test]
    fn all_sixteen_research_bits_have_a_host_and_respect_the_dependency() {
        for f in [HUMAN, SHELL, ARRAY] {
            let mut g = field(f, HUMAN);
            g.spawn(0, HQ, (10., 28.), false);
            for (i, k) in [
                LAB,
                ARMORY + f,
                HANGAR + f,
                SPECTRUM + f,
                DEPOT + f,
                WORKS + f,
            ]
            .into_iter()
            .enumerate()
            {
                g.spawn(0, k, (12. + 3. * i as f32, 20.), false);
            }
            let id = |g: &Game, project| {
                g.units
                    .iter()
                    .find(|u| u.kind == research::host(f, project))
                    .unwrap()
                    .id
            };
            for p in [6, 11, 16] {
                assert_eq!(g.order(0, id(&g, p), research::ORDER, HOME, p as u32), 24);
            }
            for p in [9, 6, 11] {
                let result = g.order(0, id(&g, p), research::ORDER, HOME, p as u32);
                if p == 9 {
                    assert_eq!(result, 0);
                    g.units.iter_mut().find(|u| u.project == 9).unwrap().study = 1;
                    g.step();
                } else {
                    assert_eq!(result, 24, "a field sensor is not a lab");
                }
            }
            for p in 1..=16 {
                if p == 9 {
                    continue;
                }
                let who = id(&g, p);
                assert_eq!(g.order(0, who, research::ORDER, HOME, p as u32), 0);
                let host = g.units.iter_mut().find(|u| u.id == who).unwrap();
                assert_eq!(host.study, research::PROJECTS[p - 1].2);
                host.study = 1;
                g.step();
                assert_eq!(g.order(0, who, research::ORDER, HOME, p as u32), 18);
            }
            assert_eq!(g.tech[0], u16::MAX);
            assert_eq!(g.tech[1], 0);
            assert_eq!(g.units[0].defence(1.), 4);
            g.spawn(0, PICKET + f * 3, (28., 28.), false);
            let u = g.units.last().unwrap();
            assert_eq!(u.sight(), profile(f, u.kind).sight + 1.5);
            assert_eq!(u.speed(), profile(f, u.kind).speed * 1.10);
            assert_eq!(u.splash(21), 14);
            g.spawn(0, TRUCK, (31., 20.), false);
            let u = g.units.last_mut().unwrap();
            assert_eq!(u.speed(), profile(f, TRUCK).speed);
            u.cargo = 20;
            assert_eq!(u.speed(), profile(f, TRUCK).speed * 1.18);
        }
    }
    #[test]
    fn interceptors_prefer_air_and_research_extends_actual_reach() {
        for f in [HUMAN, SHELL, ARRAY] {
            let k = FALCON + 3 * f;
            let mut g = field(f, HUMAN);
            let (range, damage, _, _) = anti_air(k).unwrap();
            g.tech[0] = 1 << 13;
            g.spawn(0, k, (10., 10.), false);
            g.spawn(0, DRONE, (14., 12.), false);
            g.spawn(1, TRUCK, (11., 10.), false);
            g.spawn(1, DRONE, (10. + range + 0.68, 10.), false);
            g.map.ground[cell((12., 10.))] = 1;
            g.see();
            g.step();
            assert_eq!(g.shots[0].target, g.units[3].id);
            assert_eq!(g.units[3].hp, profile(HUMAN, DRONE).hp - damage - 2);
            assert_eq!(g.units[3].resin, if f == SHELL { 12 } else { 0 });
        }
    }
    #[test]
    fn flying_payloads_do_not_splash_air_and_only_glide_bombs_hit_allies() {
        for f in [HUMAN, SHELL] {
            let mut g = field(f, HUMAN);
            let k = CONDOR + 3 * f;
            g.spawn(0, k, (10., 10.), false);
            g.spawn(1, TRUCK, (14., 10.), false);
            g.spawn(0, TRUCK, (14., 11.25), false);
            g.spawn(0, DRONE, (14., 10.), false);
            g.spawn(1, TRUCK, (14., 8.8), false);
            g.see();
            g.step();
            assert!(g.units[1].hp < 90 && g.units[4].hp < 90);
            assert_eq!(g.units[1].resin, if f == SHELL { 22 } else { 0 });
            assert_eq!(g.units[2].hp < 90, f == HUMAN);
            assert_eq!(g.units[3].hp, profile(f, DRONE).hp);
        }
    }
    #[test]
    fn armoured_screens_exclude_themselves_and_damage_does_not_stack() {
        let mut g = field(SHELL, HUMAN);
        for (k, y) in [
            (AEGIS, 8.),
            (AEGIS, 10.),
            (GUARD, 11.),
            (GUARD, 13.7),
            (MANTA, 10.),
        ] {
            g.spawn(0, k, (8., y), false);
        }
        assert_eq!(shell_cover(&g.units, &g.map), [0, 0, 3, 0, 0]);
        g.units[1].tech = research::ADAPTATION;
        assert_eq!(shell_cover(&g.units, &g.map), [0, 0, 3, 3, 0]);
        g.units[1].crew_hp = 0;
        assert_eq!(shell_cover(&g.units, &g.map), [0, 0, 3, 0, 0]);
    }
    #[test]
    fn field_repairs_are_paid_once_and_leave_disabled_armour_for_a_hauler() {
        let mut g = field(HUMAN, SHELL);
        for (k, y) in [(TENDER, 8.), (TENDER, 10.), (TANK, 9.), (FLAK, 11.)] {
            g.spawn(0, k, (8., y), false);
        }
        g.units[2].hp = 100;
        g.units[3].hp = 1;
        g.units[3].down = true;
        advance(&mut g, HZ);
        assert_eq!(g.units[2].hp, 108);
        assert_eq!(g.units[3].hp, 1);
        assert_eq!(g.mats[0], 9999);
        g.mats[0] = 0;
        advance(&mut g, HZ);
        assert_eq!(g.units[2].hp, 108);
    }
}
