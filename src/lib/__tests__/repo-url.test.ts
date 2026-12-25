import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCommitUrl,
  buildRepoCommitsUrl,
  buildRepoFileUrl,
  encodeRepoRef,
  repoBaseUrl,
} from '../repo-url';

const repo = {
  htmlUrl: 'http://gitea.example.com/alice/kanban-flow',
  defaultBranch: 'main',
};

test('repoBaseUrl 去除末尾斜杠', () => {
  assert.equal(repoBaseUrl('http://gitea.local/alice/demo/'), 'http://gitea.local/alice/demo');
  assert.equal(repoBaseUrl('http://gitea.local/alice/demo///'), 'http://gitea.local/alice/demo');
});

test('encodeRepoRef 逐段编码分支名', () => {
  assert.equal(encodeRepoRef('main'), 'main');
  assert.equal(encodeRepoRef('feature/kanban'), 'feature/kanban');
  assert.equal(encodeRepoRef('release/2.0 预览'), 'release/2.0%20%E9%A2%84%E8%A7%88');
  assert.equal(encodeRepoRef(''), 'main');
  assert.equal(encodeRepoRef('/'), 'main');
});

test('buildCommitUrl 生成 Gitea 提交详情直链', () => {
  const sha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
  assert.equal(
    buildCommitUrl(repo, sha),
    `http://gitea.example.com/alice/kanban-flow/commit/${sha}`,
  );
  assert.equal(
    buildCommitUrl({ htmlUrl: 'http://gitea.local/alice/demo/' }, 'abc1234'),
    'http://gitea.local/alice/demo/commit/abc1234',
  );
});

test('buildRepoFileUrl 生成 README 等文件的 Gitea 直达链接', () => {
  assert.equal(
    buildRepoFileUrl(repo, 'README.md'),
    'http://gitea.example.com/alice/kanban-flow/src/branch/main/README.md',
  );
  assert.equal(
    buildRepoFileUrl({ htmlUrl: 'http://gitea.local/alice/demo/', defaultBranch: 'feature/docs' }, 'docs/设计 文档.md'),
    'http://gitea.local/alice/demo/src/branch/feature/docs/docs/%E8%AE%BE%E8%AE%A1%20%E6%96%87%E6%A1%A3.md',
  );
  assert.equal(
    buildRepoFileUrl({ htmlUrl: 'http://gitea.local/alice/demo', defaultBranch: '' }, 'README.md'),
    'http://gitea.local/alice/demo/src/branch/main/README.md',
  );
});

test('buildRepoCommitsUrl 生成 Gitea 提交历史页链接', () => {
  assert.equal(
    buildRepoCommitsUrl(repo),
    'http://gitea.example.com/alice/kanban-flow/commits/branch/main',
  );
  assert.equal(
    buildRepoCommitsUrl({ htmlUrl: 'http://gitea.local/alice/demo/', defaultBranch: 'dev/v2' }),
    'http://gitea.local/alice/demo/commits/branch/dev/v2',
  );
});
