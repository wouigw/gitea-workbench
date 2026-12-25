import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLimiter, mapWithConcurrency } from '../concurrency';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

test('createLimiter 严格限制并发数，所有任务都能完成', async () => {
  const limit = createLimiter(5);
  let active = 0;
  let peak = 0;

  const results = await Promise.all(
    Array.from({ length: 23 }, (_, index) =>
      limit(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await sleep(8 + (index % 4));
        active -= 1;
        return index;
      }),
    ),
  );

  assert.equal(peak, 5);
  assert.deepEqual(results, Array.from({ length: 23 }, (_, index) => index));
});

test('createLimiter 在任务抛错时也会释放槽位', async () => {
  const limit = createLimiter(1);
  let active = 0;

  await assert.rejects(
    limit(async () => {
      active += 1;
      throw new Error('boom');
    }),
    /boom/,
  );
  active -= 1;

  const result = await limit(async () => {
    active += 1;
    await sleep(2);
    active -= 1;
    return 'ok';
  });

  assert.equal(result, 'ok');
  assert.equal(active, 0);
});

test('mapWithConcurrency 保持结果顺序且并发不超过上限', async () => {
  let active = 0;
  let peak = 0;
  const items = [30, 5, 20, 10, 25, 1, 15, 2];

  const results = await mapWithConcurrency(items, 3, async (ms) => {
    active += 1;
    peak = Math.max(peak, active);
    await sleep(ms);
    active -= 1;
    return ms * 2;
  });

  assert.equal(peak, 3);
  assert.deepEqual(results, items.map((value) => value * 2));
  assert.deepEqual(await mapWithConcurrency([], 5, async (value: number) => value), []);
});
