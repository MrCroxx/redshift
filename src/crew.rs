// A shell and its pilot share one entity while crewed. Keep the shell's ID,
// armour, health and cooldown throughout a transfer. Life outside the shell
// has its own collision circle and health, including on subsequent exits.
use super::*;

const OPEN_TICKS: u32 = 3 * HZ;
const SEAL_TICKS: u32 = 5 * HZ;
const HATCH: f32 = 1.45;
pub(super) const CAPACITY: usize = 55;

impl Entity {
    fn wearable(&self) -> bool {
        self.faction == SHELL
            && matches!(
                self.kind,
                GUARD | WARDEN | BULWARK | TANK | SKITTER | SPITTER | URCHIN | BORER
            )
    }
    pub(super) fn vacant(&self) -> bool {
        self.wearable() && self.crew_hp == 0
    }
    pub(super) fn transfer_step(&mut self, units: &[Entity], map: &Map) {
        self.cd = self.cd.saturating_sub(1);
        if self.order == LEAVE {
            self.work = (self.work + 1).min(OPEN_TICKS);
        } else if let Some(hull) = units.iter().find(|v| v.id == self.target && v.vacant()) {
            if dist(self.p, hull.p) <= HATCH && map.los(self.p, hull.p) {
                self.work += 1;
                self.turn_to(hull.p);
            } else {
                self.work = 0;
                self.walk(map, hull.p, units, false);
            }
        } else {
            self.command(IDLE, self.p, 0);
        }
    }
}

impl Game {
    pub(super) fn at_cap(&self, team: usize) -> bool {
        self.units
            .iter()
            .filter(|u| u.team == team)
            .map(|u| u.queue.len() + mobile(u.kind) as usize + (u.order == LEAVE) as usize)
            .sum::<usize>()
            >= CAPACITY
    }

    pub(super) fn transfer_order(&mut self, i: usize, op: u8, id: u32) -> i32 {
        let u = &self.units[i];
        if u.faction != SHELL {
            return 1;
        }
        if op == LEAVE {
            if !u.wearable() {
                return 1;
            }
            if u.siege || u.deploy > 0 {
                return 8;
            }
            if u.order == LEAVE {
                return 0;
            }
            if self.at_cap(u.team) {
                return 7;
            }
            let u = &mut self.units[i];
            u.silent = false;
            u.command(LEAVE, u.p, 0);
        } else {
            if u.kind != PILOT {
                return 1;
            }
            let Some(shell) = self
                .units
                .iter()
                .find(|v| v.id == id && v.team == u.team && v.vacant())
            else {
                return 1;
            };
            if u.order == BOARD && u.target == id {
                return 0;
            }
            if self
                .units
                .iter()
                .any(|v| v.order == BOARD && v.target == id)
            {
                return 17;
            }
            let p = shell.p;
            self.units[i].command(BOARD, p, id);
        }
        0
    }

    fn exit_point(&self, shell: &Entity) -> Option<P> {
        // Prefer the protected side of the shell. Check the entire route
        // out through the hatch, including newly spawned and moving units.
        let r = radius(PILOT);
        let base = self.map.homes[shell.team];
        let theta = (base.1 - shell.p.1).atan2(base.0 - shell.p.0);
        [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]
            .into_iter()
            .find_map(|i| {
                let a = theta + std::f32::consts::PI * i as f32 / 8.;
                let len = radius(shell.kind) + r + 0.105;
                let v = (a.cos(), a.sin());
                let p = (shell.p.0 + len * v.0, shell.p.1 + len * v.1);
                if !self.map.traversable(shell.p, p, r) {
                    return None;
                }
                let clear = self
                    .units
                    .iter()
                    .filter(|u| u.hp > 0 && u.id != shell.id && mobile(u.kind) && !flying(u.kind))
                    .all(|u| {
                        let t =
                            ((u.p.0 - shell.p.0) * v.0 + (u.p.1 - shell.p.1) * v.1).clamp(0., len);
                        dist(u.p, (shell.p.0 + v.0 * t, shell.p.1 + v.1 * t))
                            >= radius(u.kind) + r + 0.01
                    });
                clear.then_some(p)
            })
    }

    pub(super) fn finish_transfers(&mut self) {
        // Damage and factory deliveries have already resolved. An incoming
        // round on the final tick can still kill a pilot or destroy the hull.
        let mut merged = false;
        for i in 0..self.units.len() {
            let u = &self.units[i];
            if u.order == LEAVE && u.work == OPEN_TICKS {
                // A blocked hatch waits for free space, and can be cancelled.
                let Some(p) = self.exit_point(u) else {
                    continue;
                };
                let (team, hp, returning) = (u.team, u.crew_hp, u.crew_id);
                let u = &mut self.units[i];
                u.crew_hp = 0;
                u.crew_id = 0;
                u.command(IDLE, u.p, 0);
                self.insert(team, PILOT, p, false, returning);
                self.units.last_mut().unwrap().hp = hp;
                self.units[i].sources[0] = self.units.last().unwrap().id;
                self.events.push(Event::new(
                    Change::Exited,
                    &self.units[i],
                    self.units[i].sources[0] as i32,
                ));
            } else if u.order == BOARD {
                let Some(j) = self
                    .units
                    .iter()
                    .position(|v| v.id == u.target && v.vacant())
                else {
                    let u = &mut self.units[i];
                    u.command(IDLE, u.p, 0);
                    continue;
                };
                if u.work < SEAL_TICKS {
                    continue;
                }
                let (hp, id) = (u.hp, u.id);
                self.units[j].crew_hp = hp;
                self.units[j].crew_id = id;
                self.units[j].boarded = id;
                self.events
                    .push(Event::new(Change::Boarded, &self.units[j], id as i32));
                self.units[i].hp = 0;
                merged = true;
            }
        }
        if merged {
            self.units.retain(|u| u.hp > 0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    const WHERE: P = (18., 15.);

    fn field() -> Game {
        let mut g = Game::configured([SHELL, SHELL], true, false);
        g.units.clear();
        g.map.ground.fill(0);
        g.map.block.fill(false);
        g.spawn(0, TANK, WHERE, false);
        g.units[0].hp = 103;
        g.see();
        g
    }
    fn run(g: &mut Game, count: u32) {
        for _ in 0..count {
            g.step();
        }
    }
    fn dismount(g: &mut Game) {
        let id = g.units[0].id;
        assert_eq!(g.order(0, id, LEAVE, WHERE, 0), 0);
        run(g, OPEN_TICKS - 1);
        assert_eq!(g.units.len(), 1);
        assert_eq!(g.order(0, id, LEAVE, WHERE, 0), 0);
        g.step();
        assert_eq!(g.units.len(), 2);
        assert!(g.units[0].vacant());
        assert_eq!(g.units[1].kind, PILOT);
    }

    #[test]
    fn transfers_preserve_both_health_pools_and_are_not_casualties() {
        let mut g = field();
        dismount(&mut g);
        let hull = g.units[0].id;
        let pilot = g.units[1].id;
        g.units[1].hp = 11;
        assert!(dist(g.units[0].p, g.units[1].p) > radius(TANK) + radius(PILOT));
        assert_eq!(g.order(0, hull, MOVE, HOME, 0), 1);
        assert_eq!(g.order(0, pilot, BOARD, HOME, hull), 0);
        run(&mut g, SEAL_TICKS - 1);
        assert!(g.units[0].vacant());
        assert_eq!(g.order(0, pilot, BOARD, HOME, hull), 0);
        g.step();
        assert_eq!(g.units.len(), 1);
        assert_eq!(g.units[0].hp, 103);
        assert_eq!(g.units[0].crew_hp, 11);
        assert_eq!(g.units[0].boarded, pilot);
        assert_eq!(g.units[0].id, hull);
        assert_eq!(g.kills, [0, 0]);
        assert_eq!(g.order(0, hull, 8, WHERE, 0), 0);
        assert_eq!(g.order(0, hull, LEAVE, WHERE, 0), 8);
        run(&mut g, 35);
        assert_eq!(g.order(0, hull, LEAVE, WHERE, 0), 8);
        assert_eq!(g.order(0, hull, 8, WHERE, 0), 0);
        run(&mut g, 12);
        dismount(&mut g);
        assert_eq!(g.units[1].hp, 11);
        assert_eq!(g.units[0].boarded, 0);
        assert_eq!(g.units[1].id, pilot);
    }

    #[test]
    fn blocked_exit_waits_for_clearance_and_stop_cancels_without_cloning() {
        let mut g = field();
        let hull = g.units[0].id;
        assert_eq!(g.order(0, hull, LEAVE, WHERE, 0), 0);
        for n in 0..6 {
            let a = std::f32::consts::TAU * n as f32 / 6.;
            g.spawn(
                0,
                GUARD,
                (WHERE.0 + 1.14 * a.cos(), WHERE.1 + 1.14 * a.sin()),
                false,
            );
        }
        run(&mut g, OPEN_TICKS + 3);
        assert_eq!(g.units.len(), 7);
        assert!(!g.units[0].vacant());
        assert_eq!(g.order(0, hull, 4, WHERE, 0), 0);
        g.units.truncate(1);
        g.step();
        dismount(&mut g);
    }

    #[test]
    fn only_one_friendly_pilot_can_claim_a_hull_and_walking_is_not_sealing() {
        let mut g = field();
        dismount(&mut g);
        let hull = g.units[0].id;
        let pilot = g.units[1].id;
        g.units[1].p = (11., 15.);
        g.spawn(0, PILOT, (18., 18.), false);
        g.spawn(1, PILOT, (19., 19.), false);
        assert_eq!(g.order(1, g.units[3].id, BOARD, WHERE, hull), 1);
        assert_eq!(g.order(0, pilot, BOARD, WHERE, hull), 0);
        let other = g.units[2].id;
        assert_eq!(g.order(0, other, BOARD, WHERE, hull), 17);
        run(&mut g, SEAL_TICKS);
        assert!(g.units[0].vacant());
        assert!(g.units[1].work < SEAL_TICKS);
        assert_eq!(g.order(0, pilot, 4, WHERE, 0), 0);
        assert_eq!(g.order(0, other, BOARD, WHERE, hull), 0);
        run(&mut g, 90);
        assert!(!g.units[0].vacant());
        assert!(g.units.iter().all(|u| u.id != other));
        assert!(g.units.iter().any(|u| u.id == pilot));
    }

    #[test]
    fn a_fatal_hit_in_the_last_tick_precedes_either_transfer() {
        for leaving in [true, false] {
            let mut g = field();
            let hull = g.units[0].id;
            if leaving {
                assert_eq!(g.order(0, hull, LEAVE, WHERE, 0), 0);
                run(&mut g, OPEN_TICKS - 1);
            } else {
                dismount(&mut g);
                assert_eq!(g.order(0, g.units[1].id, BOARD, WHERE, hull), 0);
                run(&mut g, SEAL_TICKS - 1);
            }
            g.units[0].hp = 1;
            g.spawn(1, TANK, (22., 15.), false);
            g.see();
            let gun = g.units.last().unwrap().id;
            assert_eq!(g.order(1, gun, FOCUS, WHERE, hull), 0);
            g.step();
            assert!(g.units.iter().all(|u| u.id != hull));
            assert_eq!(g.kills, [0, 1]);
            let pilots: Vec<_> = g.units.iter().filter(|u| u.kind == PILOT).collect();
            assert_eq!(pilots.len(), (!leaving) as usize);
            if !leaving {
                assert_eq!(pilots[0].order, IDLE);
            }
        }
    }

    #[test]
    fn vacant_armour_neither_observes_nor_fires_and_a_bed_can_reline_it() {
        let mut g = field();
        dismount(&mut g);
        g.units.truncate(1);
        g.spawn(1, GUARD, (21., 15.), false);
        g.see();
        assert_ne!(g.fog[0][cell((21., 15.))], 2);
        g.units[1].silent = true;
        run(&mut g, 10);
        assert!(g.shots.is_empty());
        g.spawn(0, REEF, (18., 12.), false);
        let bank = g.mats[0];
        run(&mut g, 10);
        assert_eq!(g.units[0].hp, 115);
        assert_eq!(g.mats[0], bank - 1);
        assert_eq!(g.units[2].sources[0], g.units[0].id);
    }
}
