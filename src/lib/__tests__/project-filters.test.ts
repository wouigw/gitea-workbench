import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  collectLanguages,
  filterRepoGroups,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
  sortRepoGroups,
} from '../project-filters';
import type { RepoGroup } from '../project-groups';
import type { Project, ProjectStatus } from '../types';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    instanceId: 'gitea-1',
    instanceLabel: 'Gitea',
    id: 1,
    owner: 'alice',
    name: 'demo',
    displayName: 'Demo',
    fullName: 'alice/demo',
    description: 'test project',
    htmlUrl: 'http://gitea.example.com/alice/demo',
    cloneUrl: 'http://gitea.example.com/alice/demo.git',
    sshUrl: 'git@gitea.example.com:alice/demo.git',
    defaultBranch: 'main',
    archived: false,
    empty: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
    daysSinceLastCommit: 9,
    lastCommitAt: '2026-12-20T00:00:00Z',
    lastCommitDate: '2026-12-20',
    lastCommitMessage: 'chore: init',
    totalCommits: 10,
    commitsLast7d: 2,
    commitsLast30d: 5,
    stars: 3,
    forks: 0,
    openIssues: 0,
    language: 'TypeScript',
    topics: [],
    commits: [],
    todo: null,
    readme: null,
    status: 'active',
    autoStatus: 'active',
    manualStatus: null,
    manual: false,
    summary: 'active',
    warning: null,
    ...overrides,
  };
}

function makeGroup(project: Project, extraMembers: Project[] = []): RepoGroup {
  return {
    key: project.name.toLowerCase(),
    name: project.name,
    primary: project,
    members: [project, ...extraMembers],
    relation: 'same',
    differences: [],
  };
}

test('collectLanguages：去重并按字母排序', () => {
  const groups = [
    makeGroup(makeProject({ name: 'a', language: 'TypeScript' })),
    makeGroup(makeProject({ name: 'b', language: 'Go' })),
    makeGroup(makeProject({ name: 'c', language: 'TypeScript' })),
    makeGroup(makeProject({ name: 'd', language: '' })),
  ];
  assert.deepEqual(collectLanguages(groups), ['Go', 'TypeScript']);
});

test('filterRepoGroups：支持平台、语言、Todo 与关键词组合筛选', () => {
  const g1 = makeGroup(
    makeProject({
      name: 'alpha',
      instanceId: 'g1',
      language: 'TypeScript',
      todo: { source: 'TODO.md', completed: 1, total: 2, progress: 50, items: [] },
    }),
  );
  const g2 = makeGroup(
    makeProject({
      name: 'beta',
      instanceId: 'g2',
      language: 'Go',
      todo: { source: 'TODO.md', completed: 2, total: 2, progress: 100, items: [] },
    }),
  );
  const g3 = makeGroup(makeProject({ name: 'gamma', instanceId: 'g1', language: 'Go', todo: null }));

  const emptyHidden = new Set<ProjectStatus>();
  assert.deepEqual(
    filterRepoGroups([g1, g2, g3], emptyHidden, {
      query: '',
      platformFilter: 'g1',
      languageFilter: 'all',
      todoFilter: 'incomplete',
      sortMode: 'recent',
    }).map((g) => g.name),
    ['alpha'],
  );

  assert.deepEqual(
    filterRepoGroups([g1, g2, g3], emptyHidden, {
      query: '',
      platformFilter: 'all',
      languageFilter: 'go',
      todoFilter: 'completed',
      sortMode: 'recent',
    }).map((g) => g.name),
    ['beta'],
  );

  assert.deepEqual(
    filterRepoGroups([g1, g2, g3], emptyHidden, {
      query: '',
      platformFilter: 'all',
      languageFilter: 'all',
      todoFilter: 'none',
      sortMode: 'recent',
    }).map((g) => g.name),
    ['gamma'],
  );
});

test('sortRepoGroups：支持 recent / name / todo / stars', () => {
  const g1 = makeGroup(
    makeProject({
      name: 'zeta',
      lastCommitAt: '2026-12-25T00:00:00Z',
      stars: 2,
      todo: { source: 'TODO.md', completed: 1, total: 4, progress: 25, items: [] },
    }),
  );
  const g2 = makeGroup(
    makeProject({
      name: 'alpha',
      lastCommitAt: '2026-12-10T00:00:00Z',
      stars: 10,
      todo: null,
    }),
  );
  const g3 = makeGroup(
    makeProject({
      name: 'mid',
      lastCommitAt: '2026-12-20T00:00:00Z',
      stars: 5,
      todo: { source: 'TODO.md', completed: 3, total: 3, progress: 100, items: [] },
    }),
  );

  assert.deepEqual(sortRepoGroups([g1, g2, g3], 'recent').map((g) => g.name), ['zeta', 'mid', 'alpha']);
  assert.deepEqual(sortRepoGroups([g1, g2, g3], 'name').map((g) => g.name), ['alpha', 'mid', 'zeta']);
  assert.deepEqual(sortRepoGroups([g1, g2, g3], 'stars').map((g) => g.name), ['alpha', 'mid', 'zeta']);
  assert.deepEqual(sortRepoGroups([g1, g2, g3], 'todo').map((g) => g.name), ['mid', 'zeta', 'alpha']);
});

test('URL SearchParams 解析与序列化（省略默认值）', () => {
  const params = serializeFiltersToSearchParams({
    query: 'demo',
    platformFilter: 'all',
    languageFilter: 'TypeScript',
    todoFilter: 'incomplete',
    sortMode: 'stars',
    view: 'list',
    statusFilter: 'active',
  });
  assert.equal(params.get('platform'), null);
  assert.equal(params.get('q'), 'demo');
  assert.equal(params.get('lang'), 'TypeScript');
  assert.equal(params.get('todo'), 'incomplete');
  assert.equal(params.get('sort'), 'stars');
  assert.equal(params.get('view'), 'list');
  assert.equal(params.get('status'), 'active');

  const parsed = parseFiltersFromSearchParams(params);
  assert.equal(parsed.query, 'demo');
  assert.equal(parsed.languageFilter, 'TypeScript');
  assert.equal(parsed.todoFilter, 'incomplete');
  assert.equal(parsed.sortMode, 'stars');
  assert.equal(parsed.view, 'list');
  assert.equal(parsed.statusFilter, 'active');
  assert.equal(parsed.platformFilter, undefined);
});
