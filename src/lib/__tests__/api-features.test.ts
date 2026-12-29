import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { GET as assetRoute } from '../../app/api/projects/[owner]/[repo]/asset/route';
import { POST as refreshRoute } from '../../app/api/projects/[owner]/[repo]/refresh/route';
import { POST as testConnRoute } from '../../app/api/settings/test/route';
import { sealInstanceToken, writeSettings } from '../settings';
import { invalidateProjectsCache } from '../workbench-service';

function withTempEnv(run: () => Promise<void>): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-api-features-'));
  const prevDataDir = process.env.WORKBENCH_DATA_DIR;
  const prevSecret = process.env.WORKBENCH_SECRET;
  const prevUrl = process.env.GITEA_URL;
  const prevToken = process.env.GITEA_TOKEN;
  const prevFetch = globalThis.fetch;

  process.env.WORKBENCH_DATA_DIR = dir;
  process.env.WORKBENCH_SECRET = 'test-secret-api-features';
  delete process.env.GITEA_URL;
  delete process.env.GITEA_TOKEN;

  const inst = sealInstanceToken(
    {
      id: 'inst-1',
      label: 'GitHub 测试',
      platform: 'github',
      baseUrl: 'https://api.github.com',
      tokenEncrypted: '',
      source: 'settings',
      excludedRepos: [],
    },
    'tok-secret',
  );
  writeSettings({
    autoRefreshSeconds: 300,
    activeInstanceId: null,
    instances: [inst],
  });

  return run().finally(() => {
    globalThis.fetch = prevFetch;
    invalidateProjectsCache();
    if (prevDataDir === undefined) delete process.env.WORKBENCH_DATA_DIR;
    else process.env.WORKBENCH_DATA_DIR = prevDataDir;
    if (prevSecret === undefined) delete process.env.WORKBENCH_SECRET;
    else process.env.WORKBENCH_SECRET = prevSecret;
    if (prevUrl === undefined) delete process.env.GITEA_URL;
    else process.env.GITEA_URL = prevUrl;
    if (prevToken === undefined) delete process.env.GITEA_TOKEN;
    else process.env.GITEA_TOKEN = prevToken;
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test('POST /api/settings/test：验证连通性并防止改地址时复用旧令牌', async () => {
  await withTempEnv(async () => {
    globalThis.fetch = async (input) => {
      assert.ok(String(input).endsWith('/user'));
      return new Response(JSON.stringify({ login: 'octocat', name: 'The Octocat' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const okRes = await testConnRoute(
      new Request('http://localhost/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instanceId: 'inst-1',
          platform: 'github',
          baseUrl: 'https://api.github.com',
        }),
      }),
    );
    assert.equal(okRes.status, 200);
    const okBody = (await okRes.json()) as { ok: boolean; username: string };
    assert.equal(okBody.ok, true);
    assert.equal(okBody.username, 'octocat');

    // 修改 baseUrl 但未填新 token 时应拒绝，防止泄露旧 token
    const changedRes = await testConnRoute(
      new Request('http://localhost/api/settings/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instanceId: 'inst-1',
          platform: 'github',
          baseUrl: 'https://evil.example.com',
        }),
      }),
    );
    assert.equal(changedRes.status, 400);
    const changedBody = (await changedRes.json()) as { code: string };
    assert.equal(changedBody.code, 'TOKEN_REQUIRED');
  });
});

test('GET /api/projects/[owner]/[repo]/asset：拦截路径穿越并代理合法图片', async () => {
  await withTempEnv(async () => {
    const badRes = await assetRoute(
      new Request(
        'http://localhost/api/projects/alice/demo/asset?instanceId=inst-1&ref=main&path=../secret.png',
      ),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(badRes.status, 400);

    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          type: 'file',
          encoding: 'base64',
          content: pngBytes.toString('base64'),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const okRes = await assetRoute(
      new Request(
        'http://localhost/api/projects/alice/demo/asset?instanceId=inst-1&ref=main&path=docs/logo.png',
      ),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('content-type'), 'image/png');
    assert.equal(okRes.headers.get('x-content-type-options'), 'nosniff');
    const body = Buffer.from(await okRes.arrayBuffer());
    assert.deepEqual(body, pngBytes);
  });
});

test('POST /api/projects/[owner]/[repo]/refresh：显式刷新单个仓库', async () => {
  await withTempEnv(async () => {
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes('/topics')) return new Response(JSON.stringify({ names: [] }), { status: 200 });
      if (url.includes('/commits')) return new Response(JSON.stringify([]), { status: 200 });
      if (url.includes('/contents/')) return new Response(JSON.stringify({}), { status: 404 });
      return new Response(
        JSON.stringify({
          id: 99,
          name: 'demo',
          full_name: 'alice/demo',
          owner: { login: 'alice' },
          description: 'refreshed desc',
          html_url: 'https://github.com/alice/demo',
          default_branch: 'main',
          archived: false,
          empty: true,
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-12-29T00:00:00Z',
          pushed_at: '2026-12-29T00:00:00Z',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await refreshRoute(
      new Request('http://localhost/api/projects/alice/demo/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instanceId: 'inst-1' }),
      }),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { project: { name: string; description: string } };
    assert.equal(body.project.name, 'demo');
    assert.equal(body.project.description, 'refreshed desc');
  });
});

test('POST /api/projects/[owner]/[repo]/refresh：遇到 GitHub 403 限流返回 429 GITEA_RATE_LIMIT', async () => {
  await withTempEnv(async () => {
    const resetEpoch = Math.floor(Date.now() / 1000) + 1800;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
        status: 403,
        headers: {
          'Content-Type': 'application/json',
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': String(resetEpoch),
        },
      });

    const res = await refreshRoute(
      new Request('http://localhost/api/projects/alice/demo/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instanceId: 'inst-1' }),
      }),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(res.status, 429);
    const body = (await res.json()) as { code: string; error: string; detail: string };
    assert.equal(body.code, 'GITEA_RATE_LIMIT');
    assert.ok(body.error.includes('限流'));
    assert.ok(body.detail.includes('预计'));
  });
});
