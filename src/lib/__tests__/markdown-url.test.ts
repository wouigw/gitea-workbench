import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveMarkdownUrl } from '../markdown-url';

test('resolveMarkdownUrl：相对图片走只读代理，兼容 Gitea 与 GitHub 私有仓库', () => {
  const resolved = resolveMarkdownUrl('./docs/arch.png', 'image', {
    htmlUrl: 'https://github.com/alice/demo',
    defaultBranch: 'main',
    instanceId: 'gh-1',
    owner: 'alice',
    name: 'demo',
    platform: 'github',
  });
  assert.equal(
    resolved,
    '/api/projects/alice/demo/asset?instanceId=gh-1&ref=main&path=docs%2Farch.png',
  );
});

test('resolveMarkdownUrl：相对链接区分 GitHub (/blob/) 与 Gitea (/src/branch/)', () => {
  const githubLink = resolveMarkdownUrl('docs/guide.md', 'link', {
    htmlUrl: 'https://github.com/alice/demo',
    defaultBranch: 'main',
    instanceId: 'gh-1',
    owner: 'alice',
    name: 'demo',
    platform: 'github',
  });
  assert.equal(githubLink, 'https://github.com/alice/demo/blob/main/docs/guide.md');

  const giteaLink = resolveMarkdownUrl('docs/guide.md', 'link', {
    htmlUrl: 'http://gitea.example.com/alice/demo',
    defaultBranch: 'dev',
    instanceId: 'gt-1',
    owner: 'alice',
    name: 'demo',
    platform: 'gitea',
  });
  assert.equal(giteaLink, 'http://gitea.example.com/alice/demo/src/branch/dev/docs/guide.md');
});

test('resolveMarkdownUrl：拒绝 javascript: 等危险协议', () => {
  assert.equal(
    resolveMarkdownUrl('javascript:alert(1)', 'link', {
      htmlUrl: 'https://github.com/alice/demo',
      defaultBranch: 'main',
      instanceId: 'gh-1',
      owner: 'alice',
      name: 'demo',
    }),
    undefined,
  );
  assert.equal(
    resolveMarkdownUrl('data:text/html,<script>', 'image', {
      htmlUrl: 'https://github.com/alice/demo',
      defaultBranch: 'main',
      instanceId: 'gh-1',
      owner: 'alice',
      name: 'demo',
    }),
    undefined,
  );
});
