import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { createQueue } from '../src/imports/queue.js';

const file = (name, size = 1) => ({ name, bytes: Buffer.alloc(size) });

test('files are loaded one at a time, in order, even after a failure', async () => {
  const events = [];
  const add = createQueue(async ({ name }) => {
    events.push(`start ${name}`);
    await wait(5);
    events.push(`end ${name}`);
    if (name === 'b') throw new Error('bad file');
    return name;
  });
  const results = await Promise.allSettled(['a', 'b', 'c'].map((name) => add(file(name))));
  assert.deepEqual(events, ['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  assert.deepEqual(results.map((r) => r.value ?? r.reason.message), ['a', 'bad file', 'c']);
});

test('a full queue answers "busy" and accepts files again later', async () => {
  const add = createQueue(() => wait(5), { maxBytes: 100 });
  const first = add(file('a', 80));
  assert.throws(() => add(file('b', 30)), { status: 503, message: /Try again/ });
  await first;
  await add(file('b', 30));
});

test('the number of waiting files is limited too', async () => {
  const add = createQueue(() => wait(5), { maxFiles: 2 });
  const jobs = [add(file('a')), add(file('b'))];
  assert.throws(() => add(file('c')), { status: 503 });
  await Promise.all(jobs);
  await add(file('c'));
});
