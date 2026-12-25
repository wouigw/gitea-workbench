import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyStatusChange,
  applyStatusTopic,
  computeAutoStatus,
  detectManualStatus,
  isStaleProject,
  statusFromTopic,
  type AutoStatusInput,
} from '../status';
import { buildSummary } from '../summary-template';
import type { Project } from '../types';

const baseAuto: AutoStatusInput = {
  archived: false,
  empty: false,
  totalCommits: 10,
  commitsKnown: true,
  daysSinceCreation: 100,
  daysSinceLastCommit: 3,
  todo: null,
};

test('自动规则 1：已归档优先级最高，直接 done', () => {
  assert.equal(
    computeAutoStatus({ ...baseAuto, archived: true, daysSinceLastCommit: 100, empty: true }),
    'done',
  );
});

test('自动规则 2：Todo 总任务数 > 0 且全部完成 -> done', () => {
  assert.equal(
    computeAutoStatus({ ...baseAuto, todo: { completed: 5, total: 5 }, daysSinceLastCommit: 0 }),
    'done',
  );

  assert.notEqual(
    computeAutoStatus({ ...baseAuto, todo: { completed: 4, total: 5 }, daysSinceLastCommit: 0 }),
    'done',
  );

  // 总任务数为 0 不算“清单全部完成”
  assert.notEqual(
    computeAutoStatus({ ...baseAuto, todo: { completed: 0, total: 0 }, daysSinceLastCommit: 0 }),
    'done',
  );
});

test('自动规则 3：仓库为空 -> idea（无论创建多久）', () => {
  assert.equal(
    computeAutoStatus({
      ...baseAuto,
      empty: true,
      totalCommits: 0,
      daysSinceCreation: 400,
      daysSinceLastCommit: null,
    }),
    'idea',
  );
});

test('自动规则 3：提交数 <= 2 且创建 30 天内 -> idea，边界 30/31 天', () => {
  assert.equal(
    computeAutoStatus({ ...baseAuto, totalCommits: 2, daysSinceCreation: 30 }),
    'idea',
  );
  assert.equal(
    computeAutoStatus({ ...baseAuto, totalCommits: 2, daysSinceCreation: 31 }),
    'active',
  );
  assert.equal(
    computeAutoStatus({ ...baseAuto, totalCommits: 3, daysSinceCreation: 5 }),
    'active',
  );
  assert.equal(
    computeAutoStatus({ ...baseAuto, totalCommits: 2, daysSinceCreation: null }),
    'active',
  );
});

test('自动规则 4/5：最近提交 14 天内 -> active，超过 14 天 -> paused', () => {
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: 14 }), 'active');
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: 15 }), 'paused');
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: 0 }), 'active');
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: null }), 'paused');
});

test('提交记录读取失败（commitsKnown=false）时不贸然按“提交数 <= 2”判为 idea', () => {
  assert.equal(
    computeAutoStatus({
      ...baseAuto,
      commitsKnown: false,
      totalCommits: 0,
      daysSinceCreation: 3,
      daysSinceLastCommit: 1,
    }),
    'active',
  );
});

test('status-* 标签识别：合法、非法与大小写', () => {
  assert.equal(statusFromTopic('status-active'), 'active');
  assert.equal(statusFromTopic(' Status-DONE '), 'done');
  assert.equal(statusFromTopic('status-unknown'), null);
  assert.equal(statusFromTopic('status-'), null);
  assert.equal(statusFromTopic('topic-active'), null);
});

test('detectManualStatus：无合法标签返回 null，多个标签按固定顺序取第一个', () => {
  assert.equal(detectManualStatus(['web', 'status-unknown', 'react']), null);
  assert.equal(detectManualStatus(['web', 'status-paused']), 'paused');
  assert.equal(detectManualStatus(['status-done', 'status-paused']), 'paused');
  assert.equal(detectManualStatus(['status-done', 'status-idea']), 'idea');
});

test('applyStatusTopic：移除旧 status-*，保留其他标签并去重，追加新标签', () => {
  assert.deepEqual(
    applyStatusTopic(['web', 'status-active', 'react', 'status-legacy', 'web'], 'done'),
    ['web', 'react', 'status-done'],
  );

  assert.deepEqual(
    applyStatusTopic(['status-paused', 'cli'], 'active'),
    ['cli', 'status-active'],
  );

  assert.deepEqual(applyStatusTopic(['web', 'status-active', 'cli'], null), ['web', 'cli']);
  assert.deepEqual(applyStatusTopic([], 'idea'), ['status-idea']);
  assert.deepEqual(applyStatusTopic([], null), []);
});

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 1,
    owner: 'alice',
    name: 'demo',
    fullName: 'alice/demo',
    description: '',
    htmlUrl: 'http://gitea.local/alice/demo',
    defaultBranch: 'main',
    language: 'TypeScript',
    topics: ['web', 'status-active', 'cli'],
    status: 'active',
    manual: true,
    autoStatus: 'paused',
    manualStatus: 'active',
    archived: false,
    empty: false,
    stars: 0,
    forks: 0,
    openIssues: 0,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    totalCommits: 10,
    daysSinceLastCommit: 1,
    commitsLast7d: 3,
    commitsLast30d: 8,
    lastCommitAt: '2026-12-24T00:00:00Z',
    lastCommitDate: '2026-12-24',
    lastCommitMessage: 'feat: demo',
    todo: null,
    summary: '',
    commits: [],
    readme: null,
    warning: null,
    ...overrides,
  };
}

test('applyStatusChange：手动改为 done，保留非状态标签并重算总结', () => {
  const project = makeProject();
  const updated = applyStatusChange(project, 'done');

  assert.equal(updated.status, 'done');
  assert.equal(updated.manual, true);
  assert.equal(updated.manualStatus, 'done');
  assert.deepEqual(updated.topics, ['web', 'cli', 'status-done']);
  assert.equal(
    updated.summary,
    '项目已完结，最后更新于 2026-12-24；最新动态：「feat: demo」。',
  );
});

test('applyStatusChange：恢复自动识别，状态回落到 autoStatus 并删除状态标签', () => {
  const project = makeProject({ status: 'done', manualStatus: 'done', topics: ['web', 'cli', 'status-done'] });
  const restored = applyStatusChange(project, null);

  assert.equal(restored.status, 'paused');
  assert.equal(restored.manual, false);
  assert.equal(restored.manualStatus, null);
  assert.deepEqual(restored.topics, ['web', 'cli']);
  assert.equal(
    restored.summary,
    '已搁置 1 天；最新动态：「feat: demo」。',
  );
});

test('applyStatusChange：自动状态可手动锁定为当前同一状态', () => {
  const project = makeProject({
    status: 'active',
    manual: false,
    autoStatus: 'active',
    manualStatus: null,
    topics: ['web'],
    summary: buildSummary({
      status: 'active',
      daysSinceLastCommit: 1,
      commitsLast7d: 3,
      commitsLast30d: 8,
      lastCommitMessage: 'feat: demo',
      todo: null,
      totalCommits: 10,
      lastCommitDate: '2026-12-24',
    }),
  });

  const pinned = applyStatusChange(project, 'active');

  assert.equal(pinned.status, 'active');
  assert.equal(pinned.manual, true);
  assert.equal(pinned.manualStatus, 'active');
  assert.deepEqual(pinned.topics, ['web', 'status-active']);
  assert.equal(pinned.summary, project.summary);
});

test('isStaleProject：仅 active 且超过 14 天未提交时为真', () => {
  assert.equal(isStaleProject({ status: 'active', daysSinceLastCommit: 15 }), true);
  assert.equal(isStaleProject({ status: 'active', daysSinceLastCommit: 14 }), false);
  assert.equal(isStaleProject({ status: 'active', daysSinceLastCommit: null }), false);
  assert.equal(isStaleProject({ status: 'paused', daysSinceLastCommit: 30 }), false);
  assert.equal(isStaleProject({ status: 'done', daysSinceLastCommit: 30 }), false);
});
