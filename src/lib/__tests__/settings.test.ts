import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {
  DEFAULT_SETTINGS,
  normalizeAutoRefreshSeconds,
  normalizeExcludedRepos,
  normalizeSettings,
  readSettings,
  resolveInstances,
  sealInstanceToken,
  writeSettings,
} from '../settings';
import { decryptToken, encryptToken, maskToken } from '../token-crypto';
import { getPlatformAdapter } from '../platform';

test('normalizeAutoRefreshSeconds：仅接受预设间隔，否则回退默认', () => {
  assert.equal(normalizeAutoRefreshSeconds(0), 0);
  assert.equal(normalizeAutoRefreshSeconds(60), 60);
  assert.equal(normalizeAutoRefreshSeconds(300), 300);
  assert.equal(normalizeAutoRefreshSeconds(3600), 3600);
  assert.equal(normalizeAutoRefreshSeconds('900'), 900);
  assert.equal(normalizeAutoRefreshSeconds(123), DEFAULT_SETTINGS.autoRefreshSeconds);
  assert.equal(normalizeAutoRefreshSeconds(-5), DEFAULT_SETTINGS.autoRefreshSeconds);
  assert.equal(normalizeAutoRefreshSeconds('abc'), DEFAULT_SETTINGS.autoRefreshSeconds);
});

test('normalizeExcludedRepos：小写归一化、去重、排序并过滤非法项', () => {
  assert.deepEqual(
    normalizeExcludedRepos([' Alice/Repo ', 'bob/b', 'ALICE/REPO', 'invalid', 42, '']),
    ['alice/repo', 'bob/b'],
  );
  assert.deepEqual(normalizeExcludedRepos('not-array'), []);
});

test('normalizeSettings：兼容多实例与旧版单实例格式', () => {
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings({ autoRefreshSeconds: 0 }), {
    autoRefreshSeconds: 0,
    activeInstanceId: null,
    instances: [],
  });

  const multi = normalizeSettings({
    autoRefreshSeconds: 900,
    instances: [
      { id: 'a', label: '我的 Gitea', platform: 'gitea', baseUrl: 'http://gitea.example.com', tokenEncrypted: 'enc:v1:x', source: 'settings', excludedRepos: ['a/b'] },
      { id: 'b', label: 'GitHub', platform: 'github', baseUrl: 'https://api.github.com', tokenEncrypted: 'enc:v1:y', source: 'settings' },
    ],
  });
  assert.equal(multi.instances.length, 2);
  assert.equal(multi.instances[0].label, '我的 Gitea');
  assert.equal(multi.instances[1].platform, 'github');
  assert.deepEqual(multi.instances[0].excludedRepos, ['a/b']);
});

test('token 加密：AES-256-GCM 可正确加解密，掩码不泄露明文', () => {
  const key = Buffer.alloc(32, 7);
  const token = 'ghp_super_secret_token_123456';
  const encrypted = encryptToken(token, key);
  assert.ok(encrypted.startsWith('enc:v1:'));
  assert.ok(!encrypted.includes(token));
  assert.equal(decryptToken(encrypted, key), token);
  assert.equal(decryptToken(encrypted, Buffer.alloc(32, 9)), '');
  assert.equal(decryptToken('plaintext', key), '');
  assert.equal(maskToken(token).endsWith('3456'), true);
  assert.equal(maskToken(token).includes('super'), false);
});

test('sealInstanceToken：仅加密 settings 来源实例，env 来源保持空', () => {
  const base = {
    id: 'a',
    label: 'Gitea',
    platform: 'gitea' as const,
    baseUrl: 'http://gitea.example.com',
    tokenEncrypted: '',
    source: 'settings' as const,
    excludedRepos: [],
  };
  const sealed = sealInstanceToken(base, 'my-token');
  assert.notEqual(sealed.tokenEncrypted, '');
  assert.equal(decryptToken(sealed.tokenEncrypted), 'my-token');

  const envInstance = { ...base, source: 'env' as const };
  assert.equal(sealInstanceToken(envInstance, 'my-token').tokenEncrypted, '');
});

test('平台适配器：Gitea 与 GitHub 的地址、鉴权、Topics 差异', () => {
  const gitea = getPlatformAdapter('gitea');
  const github = getPlatformAdapter('github');
  assert.equal(gitea.apiRoot('http://gitea.example.com'), 'http://gitea.example.com/api/v1');
  assert.equal(gitea.authHeader('t'), 'token t');
  assert.equal(gitea.parseTopics({ topics: ['a'] })[0], 'a');
  assert.equal(gitea.updateTopicsBody(['a']), '{"topics":["a"]}');

  assert.equal(github.normalizeBaseUrl('https://github.com'), 'https://api.github.com');
  assert.equal(github.normalizeBaseUrl('https://ghe.example.com'), 'https://ghe.example.com/api/v3');
  assert.equal(github.authHeader('t'), 'Bearer t');
  assert.equal(github.parseTopics({ names: ['b'] })[0], 'b');
  assert.equal(github.updateTopicsBody(['b']), '{"names":["b"]}');
  assert.ok(github.repoListPath(1).includes('per_page=100'));
});

test('readSettings / writeSettings / resolveInstances：数据目录隔离与 .env 兜底', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-settings-'));
  const prevDir = process.env.WORKBENCH_DATA_DIR;
  const prevKey = process.env.WORKBENCH_ENCRYPTION_KEY;
  const prevUrl = process.env.GITEA_URL;
  const prevToken = process.env.GITEA_TOKEN;
  process.env.WORKBENCH_DATA_DIR = dir;
  process.env.WORKBENCH_ENCRYPTION_KEY = 'test-master-key';
  try {
    delete process.env.GITEA_URL;
    delete process.env.GITEA_TOKEN;
    assert.deepEqual(readSettings(), DEFAULT_SETTINGS);
    assert.deepEqual(resolveInstances(), []);

    // .env 无 token 时，settings 有实例则以其为准
    const saved = writeSettings({
      autoRefreshSeconds: 900,
      activeInstanceId: 'a',
      instances: [
        {
          id: 'a',
          label: '我的 GitHub',
          platform: 'github',
          baseUrl: 'https://api.github.com',
          tokenEncrypted: encryptToken('ghp_xyz'),
          source: 'settings',
          excludedRepos: ['owner/repo'],
        },
      ],
    });
    assert.deepEqual(readSettings(), saved);
    const resolved = resolveInstances();
    assert.equal(resolved.length, 1);
    assert.equal(resolved[0].token, 'ghp_xyz');
    assert.equal(resolved[0].label, '我的 GitHub');
    assert.equal(resolved[0].platform, 'github');

    // 清空 settings，仅 .env 有凭据时生成 env-default 实例
    writeSettings({ autoRefreshSeconds: 300, activeInstanceId: null, instances: [] });
    process.env.GITEA_URL = 'http://gitea.example.com';
    process.env.GITEA_TOKEN = 'env-token';
    const envOnly = resolveInstances();
    assert.equal(envOnly.length, 1);
    assert.equal(envOnly[0].source, 'env');
    assert.equal(envOnly[0].token, 'env-token');

    // settings.json 损坏时回退默认
    fs.writeFileSync(path.join(dir, 'settings.json'), '{ broken json', 'utf8');
    assert.deepEqual(readSettings(), DEFAULT_SETTINGS);
  } finally {
    if (prevDir === undefined) delete process.env.WORKBENCH_DATA_DIR;
    else process.env.WORKBENCH_DATA_DIR = prevDir;
    if (prevKey === undefined) delete process.env.WORKBENCH_ENCRYPTION_KEY;
    else process.env.WORKBENCH_ENCRYPTION_KEY = prevKey;
    if (prevUrl === undefined) delete process.env.GITEA_URL;
    else process.env.GITEA_URL = prevUrl;
    if (prevToken === undefined) delete process.env.GITEA_TOKEN;
    else process.env.GITEA_TOKEN = prevToken;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
