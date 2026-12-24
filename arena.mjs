import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { engine, INTERVAL } from './engine.js';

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
  let firstShot, firstVolley;
  while (frame.result < 0) {
    const commands = await Promise.all(
      agents.map((agent, t) => agent.act(game.observe(t, frame, replies[t]))),
    );
    const turn = game.resolve(frame, commands);
    replies = turn.replies;
    if (turn.accepted.length) orders.push([frame.tick, turn.accepted]);
    for (let n = 0; n < INTERVAL; n++) {
      game.step();
      if (!firstVolley) {
        const { tick, shots } = game.state();
        const tanks = shots.filter((s) => s.k === 6 || s.k === 8);
        const hit = tanks[0] ?? shots[0];
        if (hit) {
          const cue = { tick, x: (hit.x + hit.bx) / 2, y: (hit.y + hit.by) / 2 };
          firstShot ??= cue;
          if (tanks.length >= 2) firstVolley = cue;
        }
      }
    }
    frame = game.state();
  }
  const log = {
    combat: firstVolley ?? firstShot,
    names: agents.map((a) => a.name),
    orders,
    result: frame.result,
    tick: frame.tick,
    kills: frame.kills,
  };
  const output = process.env.REPLAY || (share ? 'Redshift.html' : 'match.html');
  const page = share && log.combat ? template.replace('<main>', '<main data-cue="combat">') : template;
  writeFileSync(
    output,
    page.replace('id="record">null', () => 'id="record">' + JSON.stringify(log).replaceAll('<', '\\u003c')),
  );
  console.log(JSON.stringify({ ...log, orders: orders.length, output }));
} finally {
  for (const a of agents) a.stop();
}
