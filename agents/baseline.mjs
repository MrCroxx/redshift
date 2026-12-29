import { createInterface } from 'node:readline';
import { createPolicy } from './policy.js';
const decide = createPolicy(process.argv[2] || 'foundry');
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  console.log(JSON.stringify(decide(view)));
}
