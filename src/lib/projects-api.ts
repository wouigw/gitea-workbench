import { configFromInstance } from './gitea';
import { resolveInstances, resolveInstanceOrDefault } from './settings';
import { getProjects, forceSync } from './workbench-service';
import type { ProjectsPayload } from './types';

function emptyPayload(): ProjectsPayload {
  return {
    projects: [],
    syncedAt: new Date().toISOString(),
    cache: { ttlSeconds: 300, expiresAt: new Date().toISOString(), hit: false },
    needsSetup: true,
  };
}

function mergePayloads(payloads: ProjectsPayload[]): ProjectsPayload {
  if (payloads.length === 0) return emptyPayload();
  if (payloads.length === 1) return payloads[0];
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
  };
}

/** 按实例获取项目；instanceId 省略时聚合所有实例 */
export async function getProjectsForRequest(instanceId?: string | null): Promise<ProjectsPayload> {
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
    targets.map((instance) => getProjects(configFromInstance(instance))),
  );
  return mergePayloads(payloads);
}

/** 强制同步；instanceId 省略时同步所有实例 */
export async function forceSyncForRequest(instanceId?: string | null): Promise<ProjectsPayload> {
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
    targets.map((instance) => forceSync(configFromInstance(instance))),
  );
  return mergePayloads(payloads);
}

export { resolveInstanceOrDefault };
