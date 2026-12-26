import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCommitUrl,
  buildRepoCommitsUrl,
  buildRepoFileUrl,
  encodeRepoRef,
  httpCloneUrl,
  repoBaseUrl,
  resolveCloneUrl,
  sshCloneUrl,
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

test('httpCloneUrl 优先使用平台返回地址，缺失时追加 .git', () => {
  assert.equal(
    httpCloneUrl({
      htmlUrl: 'http://gitea.example.com:3000/alice/demo',
      cloneUrl: 'http://gitea.example.com:3000/alice/demo.git',
    }),
    'http://gitea.example.com:3000/alice/demo.git',
  );
  assert.equal(
    httpCloneUrl({ htmlUrl: 'http://gitea.local/alice/demo/' }),
    'http://gitea.local/alice/demo.git',
  );
});

test('sshCloneUrl 优先使用平台返回地址，缺失时按端口与主机推导', () => {
  assert.equal(
    sshCloneUrl({
      htmlUrl: 'http://gitea.example.com:3000/alice/demo',
      fullName: 'alice/demo',
      sshUrl: 'ssh://git@gitea.example.com:2222/alice/demo.git',
    }),
    'ssh://git@gitea.example.com:2222/alice/demo.git',
  );
  assert.equal(
    sshCloneUrl({ htmlUrl: 'https://gitea.example.com/alice/demo', fullName: 'alice/demo' }),
    'git@gitea.example.com:alice/demo.git',
  );
  assert.equal(
    sshCloneUrl({ htmlUrl: 'http://gitea.local:3000/alice/demo', fullName: 'alice/demo' }),
    'ssh://git@gitea.local:3000/alice/demo.git',
  );
});

test('resolveCloneUrl 按协议切换返回对应克隆链接', () => {
  const item = {
    htmlUrl: 'http://gitea.example.com/alice/demo',
    fullName: 'alice/demo',
    cloneUrl: 'http://gitea.example.com/alice/demo.git',
    sshUrl: 'git@gitea.example.com:alice/demo.git',
  };
  assert.equal(resolveCloneUrl(item, 'http'), item.cloneUrl);
  assert.equal(resolveCloneUrl(item, 'ssh'), item.sshUrl);
});
