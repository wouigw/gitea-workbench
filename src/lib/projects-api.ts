import { ensureAutoSyncScheduler } from './auto-sync';
import { configFromInstance } from './gitea';
import { resolveInstances, resolveInstanceOrDefault } from './settings';
import { forceSync, getProjectsNonBlocking } from './workbench-service';
import type { ProjectsPayload, SyncInstanceError } from './types';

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

function mergePayloads(
  payloads: ProjectsPayload[],
  extraErrors: SyncInstanceError[] = [],
): ProjectsPayload {
  if (payloads.length === 0) return emptyPayload();
  const projects = payloads.flatMap((item) => item.projects);
  const syncedAt = payloads
    .map((item) => item.syncedAt)
    .sort((a, b) => (a < b ? 1 : -1))[0];
  const ttlSeconds = Math.min(...payloads.map((item) => item.cache.ttlSeconds));
  const expiresAt = payloads
    .map((item) => item.cache.expiresAt)
    .sort((a, b) => (a < b ? -1 : 1))[0];
  const syncErrors = [
    ...payloads.flatMap((item) => item.syncErrors ?? []),
    ...extraErrors,
  ];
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
    ...(syncErrors.length > 0 ? { syncErrors } : {}),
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

/**
 * 强制同步（共享在途任务，不重复拉取）；instanceId 省略时同步所有实例。
 * 多实例并发同步采用容错模式：单个实例失败不会丢弃其他成功实例的数据，失败明细通过 syncErrors 透出。
 */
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

  const settled = await Promise.allSettled(
    targets.map((instance) => forceSync(configFromInstance(instance), { fullRefresh: true })),
  );

  const succeeded: ProjectsPayload[] = [];
  const failedErrors: SyncInstanceError[] = [];
  let firstRejected: unknown = null;

  settled.forEach((result, index) => {
    const instance = targets[index];
    if (result.status === 'fulfilled') {
      succeeded.push(result.value);
    } else {
      if (firstRejected === null) firstRejected = result.reason;
      failedErrors.push({
        instanceId: instance.id,
        instanceLabel: instance.label,
        message: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    }
  });

  if (succeeded.length === 0) {
    throw firstRejected ?? new Error('所有平台实例同步失败');
  }

  return mergePayloads(succeeded, failedErrors);
}

export { resolveInstanceOrDefault };
