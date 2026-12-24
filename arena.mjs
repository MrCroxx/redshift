import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { engine, HZ, INTERVAL } from './engine.js';
import { writeTimestampedHtml } from './html-export.mjs';
import { findCooperation } from './tactics-replay.mjs';

const baseline = fileURLToPath(new URL('./agents/baseline.mjs', import.meta.url));
const template = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const args = process.argv.slice(2);
const share = args[0] === '--share';
if (share) args.shift();
const game = engine(Buffer.from(template.match(/id="core">([^<]+)/)[1], 'base64'));
function connect(spec, team) {
  const cmd = spec ? JSON.parse(spec) : [process.execPath, baseline, team ? 'vanguard' : 'foundry'];
  if (!Array.isArray(cmd) || !cmd.length || !cmd.every((v) => typeof v === 'string'))
    throw Error('Expected a command array');
  const proc = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  let fault;
  proc.on('error', (e) => (fault = e));
  proc.stdin.on('error', (e) => (fault = e));
  return {
    name: spec ? 'Agent ' + (team + 1) : team ? 'Vanguard' : 'Foundry',
    async act(view) {
      if (fault) throw fault;
      proc.stdin.write(JSON.stringify(view) + '\n');
      let timer;
      try {
        const response = await Promise.race([
          lines.next(),
          new Promise((_, fail) => {
            timer = setTimeout(() => fail(Error('timeout')), Number(process.env.AGENT_TIMEOUT_MS || 5000));
          }),
        ]);
        if (response.done) throw fault || Error('agent disconnected');
        const result = JSON.parse(response.value);
        if (!Array.isArray(result) || result.length > 64) throw Error('expected up to 64 commands');
        return result;
      } catch (e) {
        throw Error('team ' + team + ', tick ' + view.tick + ' — ' + e.message);
      } finally {
        clearTimeout(timer);
      }
    },
    stop() {
      proc.stdin.end();
      proc.kill('SIGKILL');
    },
  };
}

const agents = [],
  orders = [];
let replies = [[], []];
try {
  for (let t = 0; t < 2; t++) agents.push(connect(args[t], t));
  let frame = game.state();
  let firstShot, firstVolley, damage, repair, mining, tactics;
  const cooperation = findCooperation();
  const runs = new Map();
  const disabled = new Map(),
    mechanics = new Map();
  while (frame.result < 0) {
    const commands = await Promise.all(
      agents.map((agent, t) => agent.act(game.observe(t, frame, replies[t]))),
    );
    const turn = game.resolve(frame, commands);
    replies = turn.replies;
    if (turn.accepted.length) orders.push([frame.tick, turn.accepted]);
    tactics ??= cooperation(frame, turn.accepted);
    for (const [, cmd] of turn.accepted) if (cmd.op === 'repair') mechanics.set(cmd.target, cmd.id);
    for (let n = 0; n < INTERVAL && frame.result < 0; n++) {
      const previous = frame;
      game.step();
      frame = game.state();
      const { tick, shots, units } = frame;
      // Bookmark an uninterrupted trip only after ore reaches the apron.
      if (!mining || tick < mining.end + 2 * HZ) {
        for (const u of units) {
          if (u.kind !== 'truck' || (mining && u.id >= mining.id)) continue;
          if (u.order !== 'mine') {
            runs.delete(u.id);
            continue;
          }
          if (!u.cargo && !u.kit && u.work === 1) {
            runs.set(u.id, { id: u.id, team: u.team, tick, x: u.gx, y: u.gy });
          }
          const from = previous.units.find((v) => v.id === u.id);
          const run = runs.get(u.id);
          if (run && from?.cargo > 0 && !u.cargo) {
            mining = { ...run, end: tick, amount: from.cargo };
            break;
          }
        }
      }
      if (!firstVolley) {
        const tanks = shots.filter((s) => s.k === 6 || s.k === 8);
        const hit = tanks[0] ?? shots[0];
        if (hit) {
          const cue = { tick, x: (hit.x + hit.bx) / 2, y: (hit.y + hit.by) / 2 };
          firstShot ??= cue;
          if (tanks.length >= 2) firstVolley = cue;
        }
      }
      // Bookmark an actual disable followed by destruction. Prefer the
      // engagement already featured at the start of the shared replay.
      for (const { id, team, kind, down, x, y } of units) {
        if (kind === 'tank' && down && !disabled.has(id)) disabled.set(id, { id, team, tick, x, y });
      }
      for (const [id, entry] of disabled) {
        const survivor = units.find((u) => u.id === id);
        if (survivor?.down) continue;
        disabled.delete(id);
        if (survivor) {
          const truck = previous.units.find((u) => u.id === mechanics.get(id));
          if (truck && !repair)
            repair = {
              ...entry,
              tick: tick - truck.work,
              end: tick,
              x: (truck.x + entry.x) / 2,
              y: (truck.y + entry.y) / 2,
            };
          continue;
        }
        if (tick - entry.tick > 6 * HZ) continue;
        const distance = ({ x, y }) => (firstVolley ? Math.hypot(firstVolley.x - x, firstVolley.y - y) : 0);
        if (!damage || (distance(damage) > 4 && distance(entry) <= 4)) damage = { ...entry, end: tick };
      }
    }
  }
  const log = {
    combat: firstVolley ?? firstShot,
    damage,
    repair,
    mining,
    tactics,
    names: agents.map((a) => a.name),
    orders,
    result: frame.result,
    tick: frame.tick,
    kills: frame.kills,
  };
  const cue = process.env.REPLAY_CUE || 'combat';
  if (!['combat', 'mining', 'repair', 'damage', 'tactics'].includes(cue))
    throw Error('Unknown replay cue: ' + cue);
  const page = share && log[cue] ? template.replace('<main>', '<main data-cue="' + cue + '">') : template;
  const output = writeTimestampedHtml(
    process.env.REPLAY || (share ? 'Redshift' : 'match'),
    page.replace('id="record">null', () => 'id="record">' + JSON.stringify(log).replaceAll('<', '\\u003c')),
  );
  console.log(JSON.stringify({ ...log, orders: orders.length, output }));
} finally {
  for (const a of agents) a.stop();
}
