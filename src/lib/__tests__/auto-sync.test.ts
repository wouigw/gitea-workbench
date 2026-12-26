import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeNextDueMs, isAutoSyncDue } from '../auto-sync';

test('auto-sync 排期：按间隔秒数计算下次到期时间', () => {
  assert.equal(computeNextDueMs(10_000, 300), 310_000);
  assert.equal(computeNextDueMs(10_000, 0), 10_000);
});

test('auto-sync 到期判断：未设置到期时间视为立即到期', () => {
  assert.equal(isAutoSyncDue(undefined, 1000), true);
  assert.equal(isAutoSyncDue(1000, 1000), true);
  assert.equal(isAutoSyncDue(1001, 1000), false);
});
