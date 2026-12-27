import { ensureAutoSyncScheduler } from './auto-sync';
import { configFromInstance } from './gitea';
import { resolveInstances, resolveInstanceOrDefault } from './settings';
import { forceSync, getProjectsNonBlocking } from './workbench-service';
import type { ProjectsPayload } from './types';

function emptyPayload(): ProjectsPayload {
  return {
    projects: [],
    syncedAt: new Date().toISOString(),
    cache: { ttlSeconds: 300, expiresAt: new Date().toISOString(), hit: false },
    needsSetup: true,
    syncing: false,
    initializing: false,
  };
}

function mergePayloads(payloads: ProjectsPayload[]): ProjectsPayload {
  if (payloads.length === 0) return emptyPayload();
  const projects = payloads.flatMap((item) => item.projects);
  const syncedAt = payloads
    .map((item) => item.syncedAt)
    .sort((a, b) => (a < b ? 1 : -1))[0];
  const ttlSeconds = Math.min(...payloads.map((item) => item.cache.ttlSeconds));
  const expiresAt = payloads
    .map((item) => item.cache.expiresAt)
    .sort((a, b) => (a < b ? -1 : 1))[0];
  return {
    projects,
    syncedAt,
    cache: {
      ttlSeconds,
      expiresAt,
      hit: payloads.every((item) => item.cache.hit),
    },
    syncing: payloads.some((item) => item.syncing),
    // 仅在尚无任何可展示数据且后台仍在首次同步时标记 initializing
    initializing: projects.length === 0 && payloads.some((item) => item.initializing),
  };
}

/**
 * 获取项目（非阻塞 stale-while-revalidate）：
 * - 立即返回服务端已有快照内容；缓存过期时在后台刷新，不让页面等待同步完成
 * - 顺便确保服务端全局自动同步定时器已启动
 */
export function getProjectsForRequest(instanceId?: string | null): Promise<ProjectsPayload> {
  ensureAutoSyncScheduler();

  const instances = resolveInstances();
  if (instances.length === 0) return Promise.resolve(emptyPayload());

  const targets = instanceId
    ? (() => {
        const found = instances.find((item) => item.id === instanceId);
        return found ? [found] : [];
      })()
    : instances;

  if (targets.length === 0) return Promise.resolve(emptyPayload());

  const payloads = targets.map((instance) =>
    getProjectsNonBlocking(configFromInstance(instance)),
  );
  return Promise.resolve(mergePayloads(payloads));
}

/** 强制同步（共享在途任务，不重复拉取）；instanceId 省略时同步所有实例 */
export async function forceSyncForRequest(instanceId?: string | null): Promise<ProjectsPayload> {
  ensureAutoSyncScheduler();

  const instances = resolveInstances();
  if (instances.length === 0) return emptyPayload();

  const targets = instanceId
    ? (() => {
        const found = instances.find((item) => item.id === instanceId);
        return found ? [found] : [];
      })()
    : instances;

  if (targets.length === 0) return emptyPayload();

  const payloads = await Promise.all(
    targets.map((instance) => forceSync(configFromInstance(instance), { fullRefresh: true })),
  );
  return mergePayloads(payloads);
}

export { resolveInstanceOrDefault };
