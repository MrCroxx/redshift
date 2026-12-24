// Delaying the armour push by three seconds gives the opposing truck
// time to complete a rescue during a real two-process match.
import { createInterface } from 'node:readline';
import { policy } from '../../agents/policy.js';
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  const orders = policy(view, 'vanguard');
  const hold = (cmd) =>
    view.tick < 140 && cmd.op === 'push' && view.own.some((u) => u.id === cmd.id && u.kind === 'tank');
  console.log(JSON.stringify(orders.filter((cmd) => !hold(cmd))));
}
