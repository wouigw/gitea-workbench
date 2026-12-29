import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { PATCH as patchStatusRoute } from '../../app/api/projects/[owner]/[repo]/status/route';
import type { GiteaConfig } from '../gitea';
import { setManualStatus } from '../manual-status';
import { forceSyncForRequest } from '../projects-api';
import { sealInstanceToken, writeSettings } from '../settings';
import {
  forceSync,
  getProjectsNonBlocking,
  invalidateProjectsCache,
  updateProjectStatus,
} from '../workbench-service';

function withTempEnv(run: (dir: string) => Promise<void> | void): Promise<void> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sync-test-'));
  const prevDataDir = process.env.WORKBENCH_DATA_DIR;
  const prevUrl = process.env.GITEA_URL;
  const prevToken = process.env.GITEA_TOKEN;
  const prevSecret = process.env.WORKBENCH_SECRET;
  const prevFetch = globalThis.fetch;
  const g = globalThis as typeof globalThis & { __giteaWorkbenchAutoSync?: unknown };
  const prevAutoSync = g.__giteaWorkbenchAutoSync;

  process.env.WORKBENCH_DATA_DIR = dir;
  process.env.WORKBENCH_SECRET = 'test-secret-key-for-sync-tests';
  delete process.env.GITEA_URL;
  delete process.env.GITEA_TOKEN;
  // 阻止测试触发的 ensureAutoSyncScheduler 在清理后异步读取真实工作区配置并发起网络请求
  g.__giteaWorkbenchAutoSync = {
    timer: { unref() {} },
    ticking: false,
    nextDueByInstance: new Map(),
  };

  const cleanup = () => {
    globalThis.fetch = prevFetch;
    g.__giteaWorkbenchAutoSync = prevAutoSync;
    invalidateProjectsCache();
    if (prevDataDir === undefined) delete process.env.WORKBENCH_DATA_DIR;
    else process.env.WORKBENCH_DATA_DIR = prevDataDir;
    if (prevUrl === undefined) delete process.env.GITEA_URL;
    else process.env.GITEA_URL = prevUrl;
    if (prevToken === undefined) delete process.env.GITEA_TOKEN;
    else process.env.GITEA_TOKEN = prevToken;
    if (prevSecret === undefined) delete process.env.WORKBENCH_SECRET;
    else process.env.WORKBENCH_SECRET = prevSecret;
    fs.rmSync(dir, { recursive: true, force: true });
  };

  return Promise.resolve()
    .then(() => run(dir))
    .finally(cleanup);
}

function makeConfig(id: string, label: string, cacheTtlSeconds = 60): GiteaConfig {
  return {
    instanceId: id,
    label,
    platform: 'gitea',
    baseUrl: `http://${id}.invalid`,
    token: 'tok-test',
    cacheTtlSeconds,
    excludedRepos: [],
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function makeRepo(name: string, owner = 'alice') {
  return {
    id: 1,
    name,
    full_name: `${owner}/${name}`,
    owner: { login: owner },
    description: 'demo repo',
    html_url: `http://example.invalid/${owner}/${name}`,
    default_branch: 'main',
    archived: false,
    empty: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-12-20T00:00:00Z',
    pushed_at: '2026-12-20T00:00:00Z',
    stars_count: 1,
    forks_count: 0,
    open_issues_count: 0,
  };
}

async function waitForTick(ms = 25): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

test('getProjectsNonBlocking：首次失败后进入退避并透出 syncErrors，invalidateProjectsCache 后可立即重试', async () => {
  await withTempEnv(async () => {
    const config = makeConfig('backoff-inst', '测试实例');
    let calls = 0;

    globalThis.fetch = async () => {
      calls += 1;
      return jsonResponse({ message: 'Unauthorized' }, 401);
    };

    const first = getProjectsNonBlocking(config);
    assert.equal(first.initializing, true);
    assert.equal(first.syncing, true);
    assert.equal(first.syncErrors, undefined);

    await waitForTick();
    assert.equal(calls, 1);

    // 退避窗口内不再重复触发请求，并透出错误信息
    const afterFail = getProjectsNonBlocking(config);
    assert.equal(afterFail.initializing, false);
    assert.equal(afterFail.syncing, false);
    assert.equal(afterFail.syncErrors?.length, 1);
    assert.equal(afterFail.syncErrors?.[0].instanceId, 'backoff-inst');
    assert.equal(afterFail.syncErrors?.[0].instanceLabel, '测试实例');
    assert.equal(calls, 1);

    // 清空缓存后（如用户修改并保存设置），退避状态被重置并立即重试
    invalidateProjectsCache('backoff-inst');
    const afterInvalidate = getProjectsNonBlocking(config);
    assert.equal(afterInvalidate.initializing, true);
    assert.equal(afterInvalidate.syncing, true);
    assert.equal(afterInvalidate.syncErrors, undefined);

    await waitForTick();
    assert.equal(calls, 2);
  });
});

test('forceSync：并发同步期间保存的手动状态不会被同步开始前的旧值覆盖', async () => {
  await withTempEnv(async () => {
    const config = makeConfig('race-inst', '竞态测试');
    setManualStatus(config.instanceId, 'alice/demo', 'paused');

    let releaseTopics: (() => void) | null = null;
    const topicsBlocked = new Promise<void>((resolve) => {
      releaseTopics = resolve;
    });

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes('/user/repos')) return jsonResponse([makeRepo('demo')]);
      if (url.includes('/topics')) {
        await topicsBlocked;
        return jsonResponse({ topics: [] });
      }
      if (url.includes('/commits')) return jsonResponse([], 200, { 'x-total-count': '0' });
      return jsonResponse({}, 404);
    };

    const syncPromise = forceSync(config, { fullRefresh: true });
    await waitForTick();

    // 在仓库详情请求尚未完成时更新本地手动状态
    setManualStatus(config.instanceId, 'alice/demo', 'done');
    releaseTopics!();

    const payload = await syncPromise;
    assert.equal(payload.projects.length, 1);
    assert.equal(payload.projects[0].status, 'done');
    assert.equal(payload.projects[0].manual, true);
  });
});

test('updateProjectStatus：复用已过期的 SWR 快照基准并同步更新内存缓存', async () => {
  await withTempEnv(async () => {
    const config = makeConfig('swr-inst', 'SWR 测试', 0);
    let fetchCalls = 0;

    globalThis.fetch = async (input) => {
      fetchCalls += 1;
      const url = String(input);
      if (url.includes('/user/repos')) return jsonResponse([makeRepo('demo')]);
      if (url.includes('/topics')) return jsonResponse({ topics: [] });
      if (url.includes('/commits')) return jsonResponse([], 200, { 'x-total-count': '0' });
      return jsonResponse({}, 404);
    };

    await forceSync(config, { fullRefresh: true });
    const callsAfterSync = fetchCalls;
    await waitForTick(10);

    // 即使 cacheTtlSeconds=0 快照已过期，也不再重新请求单仓库详情
    const updated = await updateProjectStatus(config, 'alice', 'demo', 'done');
    assert.equal(fetchCalls, callsAfterSync);
    assert.equal(updated.status, 'done');
    assert.equal(updated.manual, true);

    const cached = getProjectsNonBlocking(config);
    assert.equal(cached.projects[0].status, 'done');
    assert.equal(cached.projects[0].manual, true);
  });
});

test('forceSyncForRequest：多实例部分失败保留成功数据并透出 syncErrors，全部失败时抛错', async () => {
  await withTempEnv(async () => {
    const okInst = sealInstanceToken(
      {
        id: 'inst-ok',
        label: '正常实例',
        platform: 'gitea',
        baseUrl: 'http://ok.invalid',
        tokenEncrypted: '',
        source: 'settings',
        excludedRepos: [],
      },
      'tok-ok',
    );
    const badInst = sealInstanceToken(
      {
        id: 'inst-bad',
        label: '故障实例',
        platform: 'gitea',
        baseUrl: 'http://bad.invalid',
        tokenEncrypted: '',
        source: 'settings',
        excludedRepos: [],
      },
      'tok-bad',
    );

    writeSettings({
      autoRefreshSeconds: 300,
      activeInstanceId: null,
      instances: [okInst, badInst],
    });

    let failAll = false;
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.includes('bad.invalid') || failAll) {
        return jsonResponse({ message: 'Forbidden' }, 403);
      }
      if (url.includes('/user/repos')) return jsonResponse([makeRepo('alpha')]);
      if (url.includes('/topics')) return jsonResponse({ topics: [] });
      if (url.includes('/commits')) return jsonResponse([], 200, { 'x-total-count': '0' });
      return jsonResponse({}, 404);
    };

    const partial = await forceSyncForRequest(null);
    assert.equal(partial.projects.length, 1);
    assert.equal(partial.projects[0].instanceId, 'inst-ok');
    assert.equal(partial.syncErrors?.length, 1);
    assert.equal(partial.syncErrors?.[0].instanceId, 'inst-bad');
    assert.equal(partial.syncErrors?.[0].instanceLabel, '故障实例');

    failAll = true;
    await assert.rejects(() => forceSyncForRequest(null));
  });
});

test('PATCH status 路由：显式传入不存在的 instanceId 返回 404 INSTANCE_NOT_FOUND，未传且无实例返回 503', async () => {
  await withTempEnv(async () => {
    const missingRes = await patchStatusRoute(
      new Request('http://localhost/api/projects/alice/demo/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done', instanceId: 'does-not-exist' }),
      }),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(missingRes.status, 404);
    const missingBody = (await missingRes.json()) as { code?: string };
    assert.equal(missingBody.code, 'INSTANCE_NOT_FOUND');

    const unconfiguredRes = await patchStatusRoute(
      new Request('http://localhost/api/projects/alice/demo/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done' }),
      }),
      { params: Promise.resolve({ owner: 'alice', repo: 'demo' }) },
    );
    assert.equal(unconfiguredRes.status, 503);
    const unconfiguredBody = (await unconfiguredRes.json()) as { code?: string };
    assert.equal(unconfiguredBody.code, 'NOT_CONFIGURED');
  });
});
