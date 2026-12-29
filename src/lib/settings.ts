import fs from 'node:fs';
import path from 'node:path';
import { getPlatformAdapter } from './platform';
import { decryptToken, encryptToken, maskToken } from './token-crypto';
import {
  AUTO_REFRESH_OPTIONS,
  PLATFORM_TYPES,
  type PlatformType,
  type ResolvedInstance,
  type SettingsPayload,
  type StoredInstance,
  type WorkbenchSettings,
} from './types';

export const DEFAULT_SETTINGS: WorkbenchSettings = {
  autoRefreshSeconds: 300,
  activeInstanceId: null,
  instances: [],
};

const ENV_INSTANCE_ID = 'env-default';

/** 设置文件路径：优先 WORKBENCH_DATA_DIR，否则项目根 data/settings.json */
export function getSettingsFilePath(): string {
  const dir = process.env.WORKBENCH_DATA_DIR?.trim() || path.join(process.cwd(), 'data');
  return path.join(dir, 'settings.json');
}

export function normalizeAutoRefreshSeconds(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.autoRefreshSeconds;
  return (AUTO_REFRESH_OPTIONS as readonly number[]).includes(num)
    ? num
    : DEFAULT_SETTINGS.autoRefreshSeconds;
}

export function normalizeExcludedRepos(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const normalized = item.trim().toLowerCase();
    if (normalized && normalized.includes('/')) seen.add(normalized);
  }
  return Array.from(seen).sort();
}

export function normalizePlatform(value: unknown): PlatformType {
  return typeof value === 'string' && (PLATFORM_TYPES as readonly string[]).includes(value)
    ? (value as PlatformType)
    : 'gitea';
}

function normalizeBaseUrl(value: unknown, platform: PlatformType): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
  } catch {
    return '';
  }
  return getPlatformAdapter(platform).normalizeBaseUrl(trimmed);
}

function normalizeStoredInstance(raw: unknown): StoredInstance | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const platform = normalizePlatform(record.platform);
  const baseUrl = normalizeBaseUrl(record.baseUrl, platform);
  if (!baseUrl) return null;
  const id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : '';
  if (!id) return null;
  const source = record.source === 'env' ? 'env' : 'settings';
  const label =
    typeof record.label === 'string' && record.label.trim()
      ? record.label.trim().slice(0, 60)
      : getPlatformAdapter(platform).defaultLabel;
  return {
    id,
    label,
    platform,
    baseUrl,
    tokenEncrypted: source === 'env' ? '' : typeof record.tokenEncrypted === 'string' ? record.tokenEncrypted : '',
    source,
    excludedRepos: normalizeExcludedRepos(record.excludedRepos),
  };
}

/**
 * 归一化设置：兼容旧版单实例格式（顶层 excludedRepos），
 * 若迁移时 .env 有 GITEA_URL/GITEA_TOKEN，则生成 env 来源实例。
 */
export function normalizeSettings(raw: unknown): WorkbenchSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS, instances: [] };
  const record = raw as Record<string, unknown>;
  const autoRefreshSeconds = normalizeAutoRefreshSeconds(record.autoRefreshSeconds);

  let instances: StoredInstance[] = [];
  if (Array.isArray(record.instances)) {
    const seen = new Set<string>();
    for (const item of record.instances) {
      const normalized = normalizeStoredInstance(item);
      if (normalized && !seen.has(normalized.id)) {
        seen.add(normalized.id);
        instances.push(normalized);
      }
    }
  } else if (record.excludedRepos !== undefined && process.env.GITEA_URL && process.env.GITEA_TOKEN) {
    // 旧版单实例配置迁移
    instances = [
      {
        id: ENV_INSTANCE_ID,
        label: '默认实例 (.env)',
        platform: 'gitea',
        baseUrl: getPlatformAdapter('gitea').normalizeBaseUrl(process.env.GITEA_URL),
        tokenEncrypted: '',
        source: 'env',
        excludedRepos: normalizeExcludedRepos(record.excludedRepos),
      },
    ];
  }

  const activeInstanceId =
    typeof record.activeInstanceId === 'string' && instances.some((i) => i.id === record.activeInstanceId)
      ? record.activeInstanceId
      : null;

  return { autoRefreshSeconds, activeInstanceId, instances };
}

/** 读取设置；文件不存在或损坏时回退默认值，不抛错 */
export function readSettings(): WorkbenchSettings {
  try {
    const text = fs.readFileSync(getSettingsFilePath(), 'utf8');
    return normalizeSettings(JSON.parse(text));
  } catch {
    return { ...DEFAULT_SETTINGS, instances: [] };
  }
}

/** 原子写入设置：先写临时文件再 rename，避免半写导致损坏 */
export function writeSettings(settings: WorkbenchSettings): WorkbenchSettings {
  const normalized = normalizeSettings(settings);
  const filePath = getSettingsFilePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  fs.renameSync(tempPath, filePath);
  return normalized;
}

/** 加密 token 并写入实例（返回新的 StoredInstance） */
export function sealInstanceToken(instance: StoredInstance, plainToken: string): StoredInstance {
  if (instance.source === 'env') return instance;
  return { ...instance, tokenEncrypted: encryptToken(plainToken) };
}

/**
 * 解析出所有可用的运行时实例（含明文 token，仅服务端内存）。
 * 优先级：settings.json 中的实例 > .env 兜底实例。
 * 当 .env 无 token 且 settings 无实例时返回空数组（引导进入网页设置）。
 */
export function resolveInstances(): ResolvedInstance[] {
  const settings = readSettings();
  if (settings.instances.length > 0) {
    return settings.instances.map((item) => {
      const token =
        item.source === 'env'
          ? (process.env.GITEA_TOKEN?.trim() ?? '')
          : decryptToken(item.tokenEncrypted);
      return {
        id: item.id,
        label: item.label,
        platform: item.platform,
        baseUrl: item.baseUrl,
        token,
        tokenDecryptFailed: item.source === 'settings' && Boolean(item.tokenEncrypted) && !token,
        source: item.source,
        excludedRepos: item.excludedRepos,
      };
    });
  }

  const envUrl = process.env.GITEA_URL?.trim();
  const envToken = process.env.GITEA_TOKEN?.trim();
  const normalized = normalizeBaseUrl(envUrl, 'gitea');
  if (envUrl && envToken && normalized) {
    return [
      {
        id: ENV_INSTANCE_ID,
        label: '默认实例 (.env)',
        platform: 'gitea',
        baseUrl: normalized,
        token: envToken,
        tokenDecryptFailed: false,
        source: 'env',
        excludedRepos: [],
      },
    ];
  }
  return [];
}

/** 按 id 解析单个实例；未找到返回 null */
export function resolveInstanceById(id: string | null): ResolvedInstance | null {
  if (!id) return null;
  return resolveInstances().find((item) => item.id === id) ?? null;
}

/** 仅回传安全的实例视图（token 掩码，绝不回传明文） */
export function toInstanceView(instance: ResolvedInstance): SettingsPayload['instances'][number] {
  return {
    id: instance.id,
    label: instance.label,
    platform: instance.platform,
    baseUrl: instance.baseUrl,
    source: instance.source,
    hasToken: Boolean(instance.token),
    tokenHint: maskToken(instance.token),
    tokenDecryptFailed: instance.tokenDecryptFailed,
    excludedRepos: instance.excludedRepos,
  };
}

/** 按 id 查找解析后的实例，找不到则回退到第一个可用实例 */
export function resolveInstanceOrDefault(instanceId?: string | null): ResolvedInstance | null {
  const instances = resolveInstances();
  if (instances.length === 0) return null;
  if (instanceId) {
    const found = instances.find((item) => item.id === instanceId);
    if (found) return found;
  }
  return instances[0];
}

/** 生成未来的设置输入 id（基于时间戳与随机串，保证唯一） */
export function createInstanceId(): string {
  return `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
