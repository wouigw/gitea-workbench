import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeProjectsSignature } from '../project-signature';
import type { Project } from '../types';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 1,
    instanceId: 'inst-1',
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
    commits: [],
    readme: null,
    warning: null,
    ...overrides,
  };
}

test('computeProjectsSignature：相同内容产生相同指纹', () => {
  const a = [makeProject(), makeProject({ id: 2, fullName: 'alice/other', name: 'other' })];
  const b = [makeProject(), makeProject({ id: 2, fullName: 'alice/other', name: 'other' })];
  assert.equal(computeProjectsSignature(a), computeProjectsSignature(b));
});

test('computeProjectsSignature：状态、提交数、说明或增删仓库变化时指纹改变', () => {
  const base = [makeProject()];
  const sig = computeProjectsSignature(base);
  assert.notEqual(computeProjectsSignature([makeProject({ status: 'paused' })]), sig);
  assert.notEqual(computeProjectsSignature([makeProject({ totalCommits: 6 })]), sig);
  assert.notEqual(computeProjectsSignature([makeProject({ summary: '新总结' })]), sig);
  assert.notEqual(computeProjectsSignature([...base, makeProject({ id: 2, name: 'b' })]), sig);
  assert.equal(computeProjectsSignature([]), computeProjectsSignature([]));
});
