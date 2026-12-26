import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyStatusChange,
  computeAutoStatus,
  isStatusTopic,
  type AutoStatusInput,
} from '../status';
import { generateProjectSummary } from '../summary-template';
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

test('自动规则 1：已归档 或 Todo 总任务数 > 0 且全部完成 -> done（最高优先级）', () => {
  assert.equal(
    computeAutoStatus({ ...baseAuto, archived: true, daysSinceLastCommit: 100, empty: true }),
    'done',
  );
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

test('自动规则 3/4：最近提交 7 天内 -> active，超过 7 天 -> paused', () => {
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: 7 }), 'active');
  assert.equal(computeAutoStatus({ ...baseAuto, daysSinceLastCommit: 8 }), 'paused');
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

test('isStatusTopic：仅用于隐藏历史 status-* 标签', () => {
  assert.equal(isStatusTopic('status-active'), true);
  assert.equal(isStatusTopic(' Status-DONE '), true);
  assert.equal(isStatusTopic('status-unknown'), true);
  assert.equal(isStatusTopic('topic-active'), false);
});

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 1,
    instanceId: 'env-default',
    instanceLabel: '默认实例 (.env)',
    owner: 'alice',
    name: 'demo',
    displayName: null,
    fullName: 'alice/demo',
    description: '',
    htmlUrl: 'http://gitea.local/alice/demo',
    cloneUrl: 'http://gitea.local/alice/demo.git',
    sshUrl: 'git@gitea.local:alice/demo.git',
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

test('applyStatusChange：手动改为 done，不改动仓库 topics 并重算总结', () => {
  const project = makeProject();
  const originalTopics = [...project.topics];
  const updated = applyStatusChange(project, 'done');

  assert.equal(updated.status, 'done');
  assert.equal(updated.manual, true);
  assert.equal(updated.manualStatus, 'done');
  assert.deepEqual(updated.topics, originalTopics);
  assert.equal(
    updated.summary,
    '项目已完结，最后更新于 2026-12-24；最新动态：「feat: demo」。',
  );
});

test('applyStatusChange：恢复自动识别，状态回落到 autoStatus 且不改动 topics', () => {
  const project = makeProject({ status: 'done', manualStatus: 'done', topics: ['web', 'cli', 'status-done'] });
  const originalTopics = [...project.topics];
  const restored = applyStatusChange(project, null);

  assert.equal(restored.status, 'paused');
  assert.equal(restored.manual, false);
  assert.equal(restored.manualStatus, null);
  assert.deepEqual(restored.topics, originalTopics);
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
    summary: generateProjectSummary({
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
  assert.deepEqual(pinned.topics, ['web']);
  assert.equal(pinned.summary, project.summary);
});
