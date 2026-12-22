import { createInterface } from 'node:readline';
import { policy } from './policy.js';
for await (const line of createInterface({ input: process.stdin })) {
  const view = JSON.parse(line);
  console.log(JSON.stringify(policy(view, process.argv[2] || 'foundry')));
}
