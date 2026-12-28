// Keep the vanguard tanks back while a scout shadows the enemy ore line.
// This alternate opening gives the defenders time to complete a real rescue.
import { createInterface } from 'node:readline';
import { createPolicy } from '../../agents/policy.js';
const decide = createPolicy('vanguard');
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  const orders = decide(view);
  const hold = (cmd) =>
    view.tick < 1200 && cmd.op === 'push' && view.own.some((u) => u.id === cmd.id && u.kind === 'tank');
  for (const cmd of orders) {
    if (cmd.op === 'move' && view.own.some((u) => u.id === cmd.id && u.kind === 'drone')) {
      cmd.x = 18;
      cmd.y = 16;
    }
  }
  console.log(JSON.stringify(orders.filter((cmd) => !hold(cmd))));
}
