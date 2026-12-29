use super::*;

impl Entity {
    pub(super) fn depot(&self) -> bool {
        self.build == 0
            && (matches!(self.kind, HQ | DEPOT) || (self.kind == BEACON && self.sources[0] != 0))
    }
}

impl Game {
    // A living worker can become a permanent nursery. Rooting uses the
    // existing shell and crew, with no new combatant or free set of hit points.
    pub(super) fn root_colony(&mut self, i: usize) -> i32 {
        let u = &self.units[i];
        if u.kind != TRUCK || u.faction != SHELL {
            return 1;
        }
        if u.cargo > 0 {
            return 15;
        }
        let (id, team, p, hp) = (u.id, u.team, pos(cell(u.p)), u.hp);
        let err = self.site(team, HQ, p, Some(id));
        if err != 0 {
            return err;
        }
        self.mats[team] -= ROOT_COST;
        self.units.remove(i);
        self.insert(team, HQ, p, true, id);
        let h = self.units.last_mut().unwrap();
        h.growing = true;
        h.hp = (h.hp * hp / profile(SHELL, TRUCK).hp).max(1);
        0
    }

    // A receiving beacon needs a continuous line of deployed workers back
    // to a completed hub. Rebuild from the actual graph on each dispatch.
    pub(super) fn relay_depots(&mut self) {
        if !self.units.iter().any(|u| u.kind == BEACON) {
            return;
        }
        for v in &mut self.units {
            if v.kind == BEACON {
                v.sources = [0; 2];
            }
        }
        for (team, f) in self.factions.iter().enumerate() {
            if *f != ARRAY {
                continue;
            }
            let mut linked: Vec<_> = self
                .units
                .iter()
                .filter(|u| u.team == team && u.kind == HQ && u.build == 0)
                .map(|u| (u.id, u.p))
                .collect();
            let hubs = linked.len();
            let mut next = 0;
            while next < linked.len() {
                let (_, from) = linked[next];
                next += 1;
                for u in &self.units {
                    if u.team == team
                        && u.kind == TRUCK
                        && u.station
                        && u.deploy == 0
                        && !linked.iter().any(|v| v.0 == u.id)
                        && dist(from, u.p) <= 10.
                        && self.map.los(from, u.p)
                    {
                        linked.push((u.id, u.p));
                    }
                }
            }
            for u in self
                .units
                .iter_mut()
                .filter(|u| u.team == team && u.kind == BEACON && u.build == 0)
            {
                if let Some(&(id, _)) = linked[hubs..]
                    .iter()
                    .find(|&&(_, q)| dist(q, u.p) <= 9. && self.map.los(q, u.p))
                {
                    u.sources[0] = id;
                }
            }
        }
    }

    // Engineers must leave the ore line to recover a nearby wreck. Only
    // one stationed vehicle gets the load, and it must still drive it home.
    pub(super) fn recover_wrecks(&mut self) {
        if !self.units.iter().any(|u| u.order == SALVAGE) {
            return;
        }
        for n in 0..self.events.len() {
            let e = &self.events[n];
            if e.change != Change::Lost || !mobile(e.kind) || e.kind == PILOT {
                continue;
            }
            let Some(truck) = self
                .units
                .iter_mut()
                .filter(|u| {
                    u.order == SALVAGE
                        && u.cargo == 0
                        && self.fog[u.team][cell(e.pos)] == 2
                        && dist(u.p, e.pos) <= 4.
                        && self.map.los(u.p, e.pos)
                })
                .min_by(|a, b| dist(a.p, e.pos).total_cmp(&dist(b.p, e.pos)))
            else {
                continue;
            };
            let value = (PRICE[e.kind] / 3).clamp(6, 30);
            truck.command(HARVEST, truck.p, 0);
            truck.cargo = value;
            self.events.push(Event::new(Change::Salvaged, truck, value));
        }
    }

    // Only actual production losses start an elimination check. Resolve the
    // whole volley before awarding a win, including simultaneous last bases.
    pub(super) fn resolve_defeats(&mut self, damaged: u8) {
        let mut defeated = 0u8;
        for t in 0..self.factions.len() {
            if self.active & (1 << t) == 0 || (damaged & (1 << t) == 0 && self.rescue[t] == 0) {
                continue;
            }
            // An abandoned foundation cannot hold a team in the match forever.
            // A self-growing colony and a site that can still be serviced
            // both keep the line of production alive.
            let worker = self.units.iter().any(|u| u.team == t && u.kind == TRUCK);
            if self.units.iter().any(|u| {
                u.team == t && u.kind <= FACTORY && (u.build == 0 || worker || u.autonomous())
            }) {
                self.rescue[t] = 0;
                continue;
            }
            let funds = self.afford(t, HQ) || self.afford(t, FACTORY);
            let can_build = self.units.iter().any(|u| {
                u.team == t
                    && u.kind == TRUCK
                    && u.refit == 0
                    && (funds
                        || (u.order == BUILD && u.target == 0 && u.blueprint <= FACTORY)
                        || (u.faction == SHELL && u.cargo == 0 && self.mats[t] >= ROOT_COST))
            });
            let left = if !can_build {
                0
            } else if self.rescue[t] == 0 {
                20 * HZ
            } else {
                self.rescue[t] - 1
            };
            self.rescue[t] = left;
            if left == 0 {
                defeated |= 1 << t;
            }
        }
        if defeated == 0 {
            return;
        }
        self.active &= !defeated;
        if self.active.count_ones() <= 1 {
            return;
        }
        self.units.retain(|u| {
            if defeated & (1 << u.team) == 0 {
                return true;
            }
            if !mobile(u.kind) {
                self.map.mark(u.p, size(u.kind), false);
            }
            self.events.push(Event::new(Change::Withdrawn, u, 0));
            false
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn triple() -> Game {
        let mut g = Game::caldera([HUMAN, SHELL, ARRAY]);
        g.units.retain(|u| u.kind == HQ);
        g
    }

    #[test]
    fn a_second_base_and_a_factory_both_prevent_elimination() {
        let mut g = triple();
        g.mats[0] = 800;
        g.see();
        g.spawn(0, HQ, (20., 60.), false);
        g.units[0].hp = 0;
        g.step();
        assert_eq!(g.active, 7);
        assert_eq!(g.rescue[0], 0);
        g.spawn(0, FACTORY, (17., 26.), false);
        g.units[2].hp = -100;
        g.step();
        assert_eq!(g.active, 7);
        g.spawn(0, GUN, (17., 32.), false);
        g.units[2].hp = -100;
        g.step();
        assert_eq!(g.active, 6);
        assert_eq!(g.result, -1);
        assert!(g.units.iter().all(|u| u.team != 0));
        assert!(!g.map.block[cell((17., 32.))]);
        assert!(g
            .events
            .iter()
            .any(|e| e.change == Change::Withdrawn && e.kind == GUN));
        assert_eq!(g.order(0, 0, 6, (17., 32.), HQ as u32), 1);
        g.units[0].hp = 0;
        g.step();
        assert_eq!(g.result, 2);
    }

    #[test]
    fn stranded_scaffolding_does_not_prevent_defeat_but_living_shells_do() {
        let mut g = triple();
        g.spawn(0, TRUCK, (21., 31.), false);
        g.spawn(0, FACTORY, (23., 30.), true);
        g.spawn(1, FACTORY, (39., 30.), true);
        g.units[5].build = 20;
        g.units[0].hp = 0;
        g.units[1].hp = 0;
        g.step();
        assert_eq!(g.active, 7);
        g.units
            .iter_mut()
            .find(|u| u.team == 0 && u.kind == TRUCK)
            .unwrap()
            .hp = 0;
        g.step();
        assert_eq!(g.active, 6);
        assert!(g.units.iter().any(|u| u.team == 1 && u.growing));
        assert!(g.units.iter().all(|u| u.team != 0));
    }

    #[test]
    fn simultaneous_losses_draw_and_no_phantom_depot_remains() {
        let mut g = triple();
        g.spawn(0, TRUCK, (13.6, 32.), false);
        g.units[3].cargo = 20;
        g.mats[0] = 0;
        for u in &mut g.units[..3] {
            u.hp = 0;
        }
        g.step();
        assert_eq!(g.active, 0);
        assert_eq!(g.result, 3);
        assert_eq!(g.mats[0], 0);
    }

    #[test]
    fn stranded_cargo_can_only_build_industry_and_is_paid_on_actual_delivery() {
        let mut g = triple();
        let at = (20., 60.);
        g.spawn(0, TRUCK, (17.5, 60.), false);
        let worker = g.units[3].id;
        g.units[3].cargo = 30;
        g.units[3].command(IDLE, (17.5, 60.), 0);
        g.see();
        assert_eq!(g.order(0, worker, BUILD, at, HQ as u32), 15);

        g.units[0].hp = 0;
        g.step();
        assert_eq!(g.rescue[0], 20 * HZ);
        assert_eq!(g.order(0, worker, BUILD, at, GUN as u32), 15);
        g.mats[0] = PRICE[HQ] - 1;
        assert_eq!(g.order(0, worker, BUILD, at, HQ as u32), 5);
        g.mats[0] = PRICE[HQ];
        assert_eq!(g.order(0, worker, BUILD, at, HQ as u32), 0);
        assert_eq!(g.order(0, worker, 11, at, 0), 0);
        assert_eq!(g.mats[0], PRICE[HQ]);
        assert_eq!(g.order(0, worker, BUILD, at, HQ as u32), 0);
        let mut resumed = false;
        let mut completed = false;
        for _ in 0..400 {
            g.step();
            let truck = g.units.iter().find(|u| u.id == worker).unwrap();
            let site = g.units.iter().find(|u| u.kind == HQ && u.team == 0);
            if let Some(site) = site {
                if !resumed && site.build != 0 {
                    let id = site.id;
                    assert_eq!(g.order(0, worker, 11, at, 0), 0);
                    assert_eq!(g.order(0, worker, RESUME, at, id), 0);
                    resumed = true;
                    continue;
                }
                completed |= site.build == 0;
            }
            if !completed {
                assert_eq!(g.mats[0], 0);
                assert_eq!(truck.cargo, 30);
            } else if truck.cargo == 0 {
                assert!(resumed);
                assert!(g.mats[0] >= 30);
                assert_eq!(g.rescue[0], 0);
                assert_eq!(g.active, 7);
                return;
            }
        }
        panic!("the surviving hauler never unloaded at its new base");
    }

    #[test]
    fn a_funded_truck_has_twenty_seconds_to_rebuild() {
        let mut g = triple();
        g.spawn(1, TRUCK, (48., 31.), false);
        let id = g.units[3].id;
        g.units[3].command(IDLE, (48., 31.), 0);
        g.units[1].hp = 0;
        g.step();
        assert_eq!(g.rescue[1], 200);
        for _ in 0..199 {
            g.step();
        }
        assert_eq!(g.rescue[1], 1);
        assert_eq!(g.active, 7);
        assert_eq!(g.order(1, id, ROOT, HOME, 0), 0);
        assert_eq!(g.units.last().unwrap().id, id);
        assert_eq!(g.units.last().unwrap().kind, HQ);
        g.step();
        assert_eq!(g.rescue[1], 0);
        assert_eq!(g.active, 7);
        g.spawn(1, TRUCK, (45., 30.), false);
        g.units[2].hp = -100;
        g.units[3].command(IDLE, (45., 30.), 0);
        g.mats[1] = 400;
        for _ in 0..201 {
            g.step();
        }
        assert_eq!(g.active, 5);
    }

    #[test]
    fn no_free_income_per_expansion_and_delivery_requires_a_finished_base() {
        let mut g = triple();
        g.spawn(0, HQ, (17., 13.), true);
        g.spawn(0, TRUCK, (19.3, 13.), false);
        g.units[4].cargo = 30;
        let depot = g.units[3].clone();
        assert!(!depot.depot());
        g.units[3].build = 0;
        for _ in 0..50 {
            g.step();
        }
        assert_eq!(g.mats[0] - g.mats[1], 30);
        assert_eq!(g.fine[0], g.fine[1]);
    }

    #[test]
    fn relay_chains_break_and_reconnect_when_a_worker_packs() {
        let mut g = triple();
        for x in [54., 61.] {
            g.spawn(2, TRUCK, (x, 8.), false);
            let u = g.units.last_mut().unwrap();
            u.command(IDLE, u.p, 0);
            u.station = true;
        }
        g.spawn(2, BEACON, (67., 8.), false);
        g.relay_depots();
        assert!(g.units[5].depot());
        assert_eq!(g.units[5].sources[0], g.units[4].id);
        g.units[3].station = false;
        g.relay_depots();
        assert!(!g.units[5].depot());
        g.units[3].station = true;
        g.relay_depots();
        assert!(g.units[5].depot());
    }

    #[test]
    fn a_wreck_is_one_physical_load_not_instant_income() {
        let mut g = triple();
        for x in [14., 16.] {
            g.spawn(0, TRUCK, (x, g.map.homes[0].1 - 4.), false);
            assert_eq!(g.order(0, g.units.last().unwrap().id, SALVAGE, HOME, 0), 0);
        }
        g.spawn(1, TANK, (14., g.map.homes[0].1 - 5.), false);
        g.units.last_mut().unwrap().hp = 1;
        g.see();
        let money = g.mats[0];
        g.step();
        assert_eq!(g.units[3].cargo, 30);
        assert_eq!(g.units[4].cargo, 0);
        assert_eq!(g.mats[0], money);
        assert!(g
            .events
            .iter()
            .any(|e| e.change == Change::Salvaged && e.amount == 30));
        for _ in 0..50 {
            g.step();
        }
        assert_eq!(g.mats[0] - g.mats[1], 30);
        assert_eq!(g.fine[0], g.fine[1], "salvage is not a rich cut");
    }
}
