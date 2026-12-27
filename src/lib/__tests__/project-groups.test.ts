import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupProjects, memberKey } from '../project-groups';
import type { CommitInfo, Project } from '../types';

function makeCommit(sha: string, date = '2026-12-25T00:00:00Z'): CommitInfo {
  return {
    sha,
    shortSha: sha.slice(0, 7),
    message: `commit ${sha}`,
    date,
    author: 'alice',
    htmlUrl: `http://example.com/commit/${sha}`,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 1,
    instanceId: 'inst-gitea',
    instanceLabel: 'Gitea',
    owner: 'alice',
    name: 'demo',
    displayName: 'Demo',
    fullName: 'alice/demo',
    description: '',
    htmlUrl: 'http://gitea.example.com/alice/demo',
    cloneUrl: 'http://gitea.example.com/alice/demo.git',
    sshUrl: 'git@gitea.example.com:alice/demo.git',
    defaultBranch: 'main',
    language: 'TypeScript',
    topics: [],
    status: 'active',
    manual: false,
    autoStatus: 'active',
    manualStatus: null,
    archived: false,
    empty: false,
    stars: 0,
    forks: 0,
    openIssues: 0,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-25T00:00:00Z',
    totalCommits: 5,
    daysSinceLastCommit: 1,
    commitsLast7d: 2,
    commitsLast30d: 5,
    lastCommitAt: '2026-12-25T00:00:00Z',
    lastCommitDate: '2026-12-25',
    lastCommitMessage: 'feat: init',
    todo: null,
    summary: '近况良好',
    commits: [makeCommit('aaaaaaa1111111111111111111111111111111111')],
    readme: '# Demo',
    warning: null,
    ...overrides,
  };
}

function githubProject(overrides: Partial<Project> = {}): Project {
  return makeProject({
    id: 2,
    instanceId: 'inst-github',
    instanceLabel: 'GitHub',
    owner: 'alice-gh',
    htmlUrl: 'https://github.com/alice-gh/demo',
    cloneUrl: 'https://github.com/alice-gh/demo.git',
    sshUrl: 'git@github.com:alice-gh/demo.git',
    ...overrides,
  });
}

test('groupProjects：按仓库名（忽略大小写）跨平台合并，并按实例顺序选主平台', () => {
  const groups = groupProjects(
    [
      makeProject({ name: 'Demo', fullName: 'alice/Demo' }),
      githubProject({ name: 'demo', fullName: 'alice-gh/demo' }),
      makeProject({ id: 3, instanceId: 'inst-gitea', name: 'other', fullName: 'alice/other' }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  assert.equal(groups.length, 2);
  const demo = groups.find((group) => group.key === 'demo');
  assert.ok(demo);
  assert.equal(demo.members.length, 2);
  assert.equal(demo.primary.instanceId, 'inst-gitea');
  assert.equal(demo.relation, 'same');
  assert.deepEqual(demo.differences, []);
});

test('groupProjects：共享提交 SHA 判定为同一仓库，并列出差异', () => {
  const shared = makeCommit('bbbbbbb2222222222222222222222222222222222', '2026-12-26T00:00:00Z');
  const groups = groupProjects(
    [
      makeProject({
        commits: [makeCommit('aaaaaaa1111111111111111111111111111111111'), shared],
        totalCommits: 6,
        readme: '# Demo\n\nnew',
        lastCommitAt: '2026-12-26T00:00:00Z',
      }),
      githubProject({
        commits: [shared],
        totalCommits: 5,
        readme: '# Demo',
        lastCommitAt: '2026-12-26T00:00:00Z',
      }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  const group = groups[0];
  assert.equal(group.relation, 'same-with-differences');
  assert.ok(group.differences.some((item) => item.includes('提交数不同')));
  assert.ok(group.differences.includes('README 有差异'));
});

test('groupProjects：最新提交不同且时间更新时标明哪个平台更新', () => {
  const groups = groupProjects(
    [
      makeProject({
        commits: [makeCommit('aaaaaaa1111111111111111111111111111111111'), makeCommit('shared111111111111111111111111111111111111')],
        lastCommitAt: '2026-12-27T00:00:00Z',
        totalCommits: 5,
      }),
      githubProject({
        commits: [makeCommit('shared111111111111111111111111111111111111')],
        lastCommitAt: '2026-12-25T00:00:00Z',
        totalCommits: 5,
      }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  const group = groups[0];
  assert.equal(group.relation, 'same-with-differences');
  assert.ok(group.differences.includes('Gitea 最新提交更新'));
});

test('groupProjects：提交记录无交集判定为不同仓库', () => {
  const groups = groupProjects(
    [
      makeProject({ commits: [makeCommit('1111111111111111111111111111111111111111')] }),
      githubProject({ commits: [makeCommit('2222222222222222222222222222222222222222')] }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  assert.equal(groups[0].relation, 'different');
  assert.deepEqual(groups[0].differences, []);
});

test('groupProjects：双方都无提交记录且 README 不同时无法确认', () => {
  const groups = groupProjects(
    [
      makeProject({ commits: [], readme: null, totalCommits: 0 }),
      githubProject({ commits: [], readme: null, totalCommits: 0 }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  assert.equal(groups[0].relation, 'unknown');
});

test('groupProjects：双方无提交记录时无法确认（即使 README 一致）', () => {
  const groups = groupProjects(
    [
      makeProject({ commits: [], readme: '# Demo\n', totalCommits: 0 }),
      githubProject({ commits: [], readme: '# Demo\n', totalCommits: 0 }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  assert.equal(groups[0].relation, 'unknown');
});

test('groupProjects：描述、Topics、语言等元数据不同不影响同一仓库判定，也不列为差异', () => {
  const groups = groupProjects(
    [
      makeProject({
        topics: ['Docker', 'status-done'],
        description: '旧描述',
        language: 'TypeScript',
      }),
      githubProject({
        topics: ['nextjs'],
        description: '新描述',
        language: 'JavaScript',
      }),
    ],
    ['inst-gitea', 'inst-github'],
  );
  assert.equal(groups[0].relation, 'same');
  assert.deepEqual(groups[0].differences, []);
});

test('memberKey：包含实例 id，区分同平台多实例同名仓库', () => {
  const a = makeProject({ instanceId: 'inst-1', fullName: 'alice/demo' });
  const b = makeProject({ instanceId: 'inst-2', fullName: 'alice/demo' });
  assert.notEqual(memberKey(a), memberKey(b));
});
