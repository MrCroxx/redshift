// A single tick of read-only spectator evidence. Never include these rows
// in a controller observation. A pilot entering a shell is not a casualty,
// and a delivery can happen on the same tick as the vehicle's destruction.
use super::*;

#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u8)]
pub enum Change {
    Lost,
    Delivery,
    Trained,
    Built,
    Disabled,
    Repaired,
    Converted,
    Boarded,
    Exited,
    Withdrawn,
    Salvaged,
    Researched,
}

pub struct Event {
    pub change: Change,
    pub team: usize,
    pub kind: usize,
    pub id: u32,
    pub pos: P,
    pub amount: i32,
}

impl Event {
    pub fn new(change: Change, u: &Entity, amount: i32) -> Self {
        Self {
            change,
            team: u.team,
            kind: u.kind,
            id: u.id,
            pos: u.p,
            amount,
        }
    }
}

// The first shell in a run and a subsequent prepaid shell can have different
// work budgets. At a blocked exit the final tick is retried until a bay opens.
#[derive(Clone, Default)]
pub(super) struct Job {
    pub duration: u32,
    pub blocked: bool,
}

impl Entity {
    pub fn production(&self) -> (u32, bool) {
        (self.job.duration, self.job.blocked)
    }

    pub(super) fn start_job(&mut self, ticks: u32) {
        self.left = ticks;
        self.job = Job {
            duration: ticks,
            blocked: false,
        };
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paid_jobs_keep_their_own_clock_including_held_outputs() {
        let mut game = Game::configured([SHELL, HUMAN], true, false);
        game.units.clear();
        game.map = Map::new();
        game.spawn(0, FACTORY, (10., 13.), false);
        let id = game.units[0].id;
        for k in [GUARD, TANK] {
            assert_eq!(game.order(0, id, 5, HOME, k as u32), 0);
        }
        assert_eq!(game.units[0].production(), (TIME[GUARD], false));
        game.map.block.fill(true);
        for _ in 0..TIME[GUARD] {
            game.step();
        }
        assert_eq!(game.units[0].production(), (TIME[GUARD], true));
        assert!(game.events.is_empty());
        game.map = Map::new();
        game.map.mark((10., 13.), 1, true);
        game.step();
        assert_eq!(game.events[0].change, Change::Trained);
        assert_eq!(game.events[0].kind, GUARD);
        assert_eq!(
            game.units[0].production(),
            ((TIME[TANK] * 3).div_ceil(4), false)
        );
        assert_eq!(game.order(0, id, 11, HOME, 0), 0);
        assert_eq!(game.units[0].production(), (0, false));
        game.step();
        assert!(game.events.is_empty());
    }

    #[test]
    fn credit_a_final_ore_delivery_once_excluding_the_refunded_kit() {
        let mut game = Game::new();
        game.units.clear();
        game.map = Map::new();
        game.spawn(0, TRUCK, (HOME.0 + 2.2, HOME.1), false);
        game.spawn(1, TANK, (HOME.0 + 5.1, HOME.1), false);
        game.spawn(0, HQ, HOME, false);
        let truck = &mut game.units[0];
        truck.hp = 1;
        truck.kit = true;
        truck.cargo = 5;
        truck.work = mining::DISCHARGE - 1;
        game.see();
        let old = game.mats[0];
        game.step();
        assert_eq!(game.mats[0], old + KIT_PRICE + 5);
        let events: Vec<_> = game
            .events
            .iter()
            .map(|e| (e.change, e.kind, e.amount))
            .collect();
        assert_eq!(
            events,
            vec![(Change::Delivery, TRUCK, 5), (Change::Lost, TRUCK, 0)]
        );
        game.step();
        assert!(game.events.is_empty());
    }
}
