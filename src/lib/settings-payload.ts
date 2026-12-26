import { getCacheTtlSeconds } from './gitea';
import { hasEnvEncryptionKey } from './token-crypto';
import { readSettings, resolveInstances, toInstanceView } from './settings';
import { getInstanceSyncStatus, listConnectedRepoOptions } from './workbench-service';
import { configFromInstance } from './gitea';
import type { ResolvedInstance, SettingsPayload } from './types';

/** 构造设置接口响应：实例视图 + 指定实例仓库列表 + 只读 .env 配置 */
export async function buildSettingsPayload(
  reposInstance?: ResolvedInstance | null,
): Promise<SettingsPayload> {
  const settings = readSettings();
  const instances = resolveInstances();
  const views = instances.map(toInstanceView);

  let repos: SettingsPayload['repos'] = [];
  if (reposInstance && reposInstance.token) {
    try {
      repos = await listConnectedRepoOptions(configFromInstance(reposInstance));
    } catch {
      // 仓库列表读取失败不阻塞设置页
    }
  }

  return {
    settings: {
      autoRefreshSeconds: settings.autoRefreshSeconds,
      activeInstanceId:
        settings.activeInstanceId && instances.some((i) => i.id === settings.activeInstanceId)
          ? settings.activeInstanceId
          : null,
    },
    instances: views,
    repos,
    syncStatus: instances.map((instance) => getInstanceSyncStatus(instance.id)),
    envConfig: {
      giteaUrl: process.env.GITEA_URL?.trim() ?? '',
      hasGiteaToken: Boolean(process.env.GITEA_TOKEN?.trim()),
      cacheTtlSeconds: getCacheTtlSeconds(),
      encryptionKeySource: hasEnvEncryptionKey() ? 'env' : 'generated',
    },
    needsSetup: instances.length === 0,
  };
}
