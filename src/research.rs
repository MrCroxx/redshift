// Research is a paid, single-level commitment. One active project per
// commander, even if several labs survive on different fronts. Only the
// completed bits belong to the team. Work in progress lives inside a lab.
use super::*;

pub(super) const ORDER: u8 = 22;
pub(super) const PROJECTS: [(i32, i32, u32); 6] = [
    (85, 5, 55 * HZ),
    (85, 5, 60 * HZ),
    (70, 4, 45 * HZ),
    (110, 7, 70 * HZ),
    (70, 3, 45 * HZ),  // sorting
    (125, 8, 65 * HZ), // final design, at a faction workshop
];
const ATTACK: u8 = 1;
const DEFENCE: u8 = 2;
const MOBILITY: u8 = 4;
const SPECIALTY: u8 = 8;
pub(super) const SORTING: u8 = 16;
pub(super) const MASTERY: u8 = 32;

impl Game {
    // Prerequisites are checked at purchase. A paid kit in transit or a
    // hull in the queue survives the loss of its design facility.
    pub(super) fn unlock(&self, team: usize, k: usize) -> i32 {
        if let Some(required) = prerequisite(k) {
            if !self
                .units
                .iter()
                .any(|v| v.team == team && v.kind == required && v.build == 0)
            {
                return if required == LAB { 21 } else { 22 };
            }
        }
        if final_design(k) && self.tech[team] & MASTERY == 0 {
            return 23;
        }
        0
    }

    pub(super) fn research(&mut self, i: usize, project: usize) -> i32 {
        let lab = &self.units[i];
        let team = lab.team;
        let Some(&(cost, rare, duration)) = PROJECTS.get(project.wrapping_sub(1)) else {
            return 1;
        };
        let final_study = project == PROJECTS.len();
        let host = if final_study {
            facility(lab.faction)
        } else {
            LAB
        };
        if !self.expedition || lab.kind != host {
            return 1;
        }
        if final_study && self.tech[team] == 0 {
            return 24;
        }
        if self.tech[team] & (1 << (project - 1)) != 0 {
            return 18;
        }
        if self.units.iter().any(|u| u.team == team && u.project != 0) {
            return 19;
        }
        if self.mats[team] < cost || self.fine[team] < rare {
            return 5;
        }
        self.mats[team] -= cost;
        self.fine[team] -= rare;
        self.units[i].project = project;
        self.units[i].study = duration;
        0
    }

    // Resolve after the volley. A lab destroyed on its last tick never
    // broadcasts its upgrade. Future spawns inherit the same completed bits.
    pub(super) fn study(&mut self) {
        let mut changed = false;
        for lab in self.units.iter_mut().filter(|u| u.study > 0) {
            lab.study -= 1;
            if lab.study == 0 {
                self.tech[lab.team] |= 1 << (lab.project - 1);
                self.events
                    .push(Event::new(Change::Researched, lab, lab.project as i32));
                lab.project = 0;
                changed = true;
            }
        }
        if changed {
            for u in &mut self.units {
                u.tech = self.tech[u.team];
            }
        }
    }
}

impl Entity {
    pub(super) fn speed(&self) -> f32 {
        let multiplier = if self.tech & MOBILITY != 0
            && !flying(self.kind)
            && !matches!(self.kind, TRUCK | PILOT)
        {
            1.08
        } else {
            1.
        };
        profile(self.faction, self.kind).speed * multiplier
    }
    pub(super) fn strike(&self) -> i32 {
        i32::from(self.tech & ATTACK != 0 && mobile(self.kind) && !self.siege)
    }
    pub(super) fn penetration(&self) -> i32 {
        i32::from(
            self.tech & SPECIALTY != 0
                && self.faction == HUMAN
                && matches!(self.kind, GUARD | FLAK),
        )
    }
    pub(super) fn defence(&self, angle: f32) -> i32 {
        let shield = frontline_shield(self.kind, angle);
        profile(self.faction, self.kind).armour
            + i32::from(self.tech & DEFENCE != 0 && mobile(self.kind))
            + shield
            + if shield > 0 && self.tech & SPECIALTY != 0 {
                2
            } else {
                0
            }
    }
    pub(super) fn fix_bonus(&self) -> f32 {
        if self.tech & SPECIALTY != 0 {
            3.6
        } else {
            3.
        }
    }
    pub(super) fn resin_ticks(&self) -> u32 {
        if self.tech & SPECIALTY != 0 {
            30
        } else {
            25
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture() -> Game {
        let mut g = Game::caldera([HUMAN, SHELL, ARRAY]);
        g.units.clear();
        g.map = Map::caldera();
        g.spawn(0, LAB, (14., 31.), false);
        g.spawn(0, LAB, (16., 31.), false);
        g.spawn(0, GUARD, (16., 28.), false);
        g
    }

    #[test]
    fn projects_are_serial_paid_and_apply_to_current_and_future_units() {
        let mut g = fixture();
        let (lab, spare) = (g.units[0].id, g.units[1].id);
        let old = g.mats[0];
        assert_eq!(g.order(0, lab, ORDER, HOME, 0), 1);
        assert_eq!(g.order(0, lab, ORDER, HOME, u32::MAX), 1);
        assert_eq!(g.order(0, g.units[2].id, ORDER, HOME, 1), 1);
        assert_eq!(g.order(0, lab, ORDER, HOME, 1), 0);
        assert_eq!(g.order(0, spare, ORDER, HOME, 2), 19);
        assert_eq!(g.mats[0], old - PROJECTS[0].0);
        for _ in 1..PROJECTS[0].2 {
            g.step();
        }
        assert_eq!(g.units[2].strike(), 0);
        assert_eq!(g.units[0].study, 1);
        g.step();
        assert_eq!(g.tech, [1, 0, 0]);
        assert_eq!(g.order(0, spare, ORDER, HOME, 1), 18);
        assert_eq!(g.units[2].strike(), 1);
        assert_eq!(g.units[0].strike(), 0);
        assert_eq!(g.events[0].change, Change::Researched);
        g.spawn(0, FLAK, (16., 27.), false);
        assert_eq!(g.units[3].strike(), 1);
        assert_eq!(g.order(0, spare, ORDER, HOME, 2), 0);
    }

    #[test]
    fn last_tick_lab_destruction_cancels_work_and_keeps_the_cost() {
        let mut g = fixture();
        let old = g.mats[0];
        let id = g.units[0].id;
        assert_eq!(g.order(0, id, ORDER, HOME, 3), 0);
        g.units[0].study = 1;
        g.units[0].hp = 1;
        g.spawn(1, TANK, (12., 31.), false);
        g.see();
        g.step();
        assert!(!g.units.iter().any(|u| u.id == id));
        assert_eq!(g.tech[0], 0);
        assert_eq!(g.mats[0], old - PROJECTS[2].0);
        assert_eq!(g.order(0, g.units[0].id, ORDER, HOME, 3), 0);
        assert_eq!(g.units[0].study, 450);
    }

    #[test]
    fn speed_is_applied_to_real_motion_and_does_not_buff_the_ore_loop() {
        for (team, kind) in [
            (0, GUARD),
            (0, TANK),
            (0, FLAK),
            (1, BULWARK),
            (1, WARDEN),
            (2, LANCE),
            (0, DRONE),
            (0, TRUCK),
        ] {
            let mut g = fixture();
            g.units.clear();
            g.map = Map::caldera();
            g.tech[team] = MOBILITY;
            g.spawn(team, kind, (24., 15.), false);
            let u = &mut g.units[0];
            u.face = 0.;
            u.drive_speed = 1.;
            u.command(MOVE, (24., 15.), 0);
            let factor = if matches!(kind, TRUCK | DRONE) {
                1.
            } else {
                1.08
            };
            let step = profile(u.faction, kind).speed * factor / HZ as f32;
            u.walk(&g.map, (29., 15.), &[], false);
            assert!(
                (u.p.0 - 24. - step).abs() < 1e-4,
                "{kind}: {:?} {step}",
                u.p
            );
        }
    }

    #[test]
    fn specialties_require_the_right_carrier_or_facing() {
        let mut g = fixture();
        g.tech.fill(DEFENCE | SPECIALTY);
        for (team, k) in [(0, GUARD), (0, TANK), (1, BULWARK), (1, TANK), (2, LANCE)] {
            g.spawn(team, k, (10., 30.), false);
        }
        assert_eq!(g.units[3].penetration(), 1);
        assert_eq!(g.units[4].penetration(), 0);
        assert_eq!(g.units[5].defence(1.), 10);
        assert_eq!(g.units[5].defence(-1.), 4);
        assert_eq!(g.units[6].resin_ticks(), 30);
        assert_eq!(g.units[7].fix_bonus(), 3.6);
    }
}
