// Delaying the armour push by one second gives the opposing truck
// time to complete a rescue during a real two-process match.
import { createInterface } from 'node:readline';
import { createPolicy } from '../../agents/policy.js';
const decide = createPolicy('vanguard');
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  const orders = decide(view);
  const hold = (cmd) =>
    view.tick < 120 && cmd.op === 'push' && view.own.some((u) => u.id === cmd.id && u.kind === 'tank');
  console.log(JSON.stringify(orders.filter((cmd) => !hold(cmd))));
}
