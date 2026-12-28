// A scout shadows the ore line while the opposing armour advances.
// The exposed defenders can counterattack, then recover a disabled hull.
import { createInterface } from 'node:readline';
import { createPolicy } from '../../agents/policy.js';
const decide = createPolicy('vanguard');
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  const orders = decide(view);
  for (const cmd of orders) {
    if (cmd.op === 'move' && view.own.some((u) => u.id === cmd.id && u.kind === 'drone')) {
      cmd.x = 18;
      cmd.y = 16;
    }
  }
  console.log(JSON.stringify(orders));
}
