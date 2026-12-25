import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DAY_MS,
  elapsedDays,
  formatClock,
  formatDateKey,
  formatDateTime,
  formatRelativeTime,
} from '../format';

test('formatDateKey / formatDateTime / formatClock 使用 Asia/Shanghai 时区', () => {
  assert.equal(formatDateKey('2026-12-25T10:00:00Z'), '2026-12-25');
  assert.equal(formatDateKey('2026-12-25T15:59:59Z'), '2026-12-25');
  assert.equal(formatDateKey('2026-12-25T16:00:00Z'), '2026-12-26');
  assert.equal(formatDateKey('2026-12-25T17:00:00Z'), '2026-12-26');
  assert.equal(formatDateKey(null), '');
  assert.equal(formatDateKey('not-a-date'), '');

  assert.equal(formatDateTime('2026-12-25T11:49:23Z'), '2026-12-25 19:49');
  assert.equal(formatDateTime('2026-12-25T16:05:00Z'), '2026-12-26 00:05');
  assert.equal(formatClock('2026-12-25T11:49:23Z'), '19:49:23');
});

test('elapsedDays：按 24 小时向下取整，未来时间与无效值', () => {
  const now = Date.parse('2026-12-25T10:00:00Z');

  assert.equal(elapsedDays('2026-12-25T10:00:00Z', now), 0);
  assert.equal(elapsedDays('2026-12-25T09:59:59Z', now), 0);
  assert.equal(elapsedDays('2026-12-24T10:00:00Z', now), 1);
  assert.equal(elapsedDays('2026-12-24T10:00:01Z', now), 0);
  assert.equal(elapsedDays('2026-12-22T10:00:00Z', now), 3);
  assert.equal(elapsedDays('2026-12-26T10:00:00Z', now), 0);
  assert.equal(elapsedDays(null, now), null);
  assert.equal(elapsedDays('bad', now), null);
});

test('formatRelativeTime：刚刚 / 分钟 / 小时 / 天 / 月 / 年', () => {
  const now = Date.parse('2026-12-25T10:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  assert.equal(formatRelativeTime(ago(30 * 1000), now), '刚刚');
  assert.equal(formatRelativeTime(ago(5 * 60 * 1000), now), '5 分钟前');
  assert.equal(formatRelativeTime(ago(2 * 60 * 60 * 1000), now), '2 小时前');
  assert.equal(formatRelativeTime(ago(3 * DAY_MS), now), '3 天前');
  assert.equal(formatRelativeTime(ago(29 * DAY_MS), now), '29 天前');
  assert.equal(formatRelativeTime(ago(45 * DAY_MS), now), '1 个月前');
  assert.equal(formatRelativeTime(ago(400 * DAY_MS), now), '1 年前');
  assert.equal(formatRelativeTime(new Date(now + 60_000).toISOString(), now), '刚刚');
  assert.equal(formatRelativeTime(null, now), '—');
});
