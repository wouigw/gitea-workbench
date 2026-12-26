import { notifyAutoSyncSettingsChanged } from '@/lib/auto-sync';
import { errorResponse, jsonNoStore } from '@/lib/http';
import { configFromInstance } from '@/lib/gitea';
import { getPlatformAdapter } from '@/lib/platform';
import {
  createInstanceId,
  normalizeAutoRefreshSeconds,
  normalizeExcludedRepos,
  normalizePlatform,
  readSettings,
  resolveInstanceById,
  resolveInstances,
  sealInstanceToken,
  writeSettings,
} from '@/lib/settings';
import { buildSettingsPayload } from '@/lib/settings-payload';
import { invalidateProjectsCache } from '@/lib/workbench-service';
import type { ApiErrorBody, StoredInstance, WorkbenchSettings } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const instanceId = new URL(request.url).searchParams.get('instanceId');
    const instances = resolveInstances();
    const target =
      (instanceId && instances.find((item) => item.id === instanceId)) || instances[0] || null;
    return jsonNoStore(await buildSettingsPayload(target));
  } catch (error) {
    return errorResponse(error);
  }
}

interface IncomingInstance {
  id?: unknown;
  label?: unknown;
  platform?: unknown;
  baseUrl?: unknown;
  token?: unknown;
  /** 是否保留已有 token（编辑时不重填 token 时为 true） */
  keepToken?: unknown;
  excludedRepos?: unknown;
}

function normalizeIncomingInstance(
  raw: IncomingInstance,
  existing: StoredInstance | null,
): StoredInstance | null {
  const platform = normalizePlatform(raw.platform ?? existing?.platform);
  const adapter = getPlatformAdapter(platform);
  const baseUrlInput = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : existing?.baseUrl ?? '';
  if (!baseUrlInput) return null;
  let baseUrl: string;
  try {
    const parsed = new URL(baseUrlInput);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    baseUrl = adapter.normalizeBaseUrl(baseUrlInput);
  } catch {
    return null;
  }

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : existing?.id || createInstanceId();
  const label =
    typeof raw.label === 'string' && raw.label.trim()
      ? raw.label.trim().slice(0, 60)
      : existing?.label || adapter.defaultLabel;
  const source = existing?.source === 'env' ? 'env' : 'settings';
  const excludedRepos = normalizeExcludedRepos(raw.excludedRepos ?? existing?.excludedRepos ?? []);

  const plainToken = typeof raw.token === 'string' ? raw.token.trim() : '';
  let tokenEncrypted = existing?.tokenEncrypted ?? '';
  if (source === 'settings' && plainToken) {
    const base: StoredInstance = {
      id,
      label,
      platform,
      baseUrl,
      tokenEncrypted,
      source,
      excludedRepos,
    };
    tokenEncrypted = sealInstanceToken(base, plainToken).tokenEncrypted;
  }

  return { id, label, platform, baseUrl, tokenEncrypted, source, excludedRepos };
}

export async function PUT(request: Request): Promise<Response> {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonNoStore<ApiErrorBody>({ error: '请求体不是合法 JSON', code: 'BAD_REQUEST' }, { status: 400 });
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonNoStore<ApiErrorBody>({ error: '请求体格式错误', code: 'BAD_REQUEST' }, { status: 400 });
    }

    const record = body as Record<string, unknown>;
    const current = readSettings();
    const existingById = new Map(current.instances.map((item) => [item.id, item]));

    let instances: StoredInstance[] = current.instances;
    if (Array.isArray(record.instances)) {
      instances = [];
      const seen = new Set<string>();
      for (const item of record.instances) {
        if (!item || typeof item !== 'object') continue;
        const incoming = item as IncomingInstance;
        const existingId = typeof incoming.id === 'string' ? incoming.id.trim() : '';
        const normalized = normalizeIncomingInstance(incoming, existingById.get(existingId) ?? null);
        if (!normalized || seen.has(normalized.id)) continue;
        seen.add(normalized.id);
        instances.push(normalized);
      }
    }

    const settings: WorkbenchSettings = {
      autoRefreshSeconds: normalizeAutoRefreshSeconds(record.autoRefreshSeconds ?? current.autoRefreshSeconds),
      activeInstanceId:
        typeof record.activeInstanceId === 'string' && instances.some((i) => i.id === record.activeInstanceId)
          ? record.activeInstanceId
          : null,
      instances,
    };

    const saved = writeSettings(settings);
    invalidateProjectsCache();
    notifyAutoSyncSettingsChanged();

    const targetId =
      typeof record.activeInstanceId === 'string' ? record.activeInstanceId : null;
    const target = resolveInstanceById(targetId) ?? resolveInstances()[0] ?? null;
    return jsonNoStore(await buildSettingsPayload(target));
  } catch (error) {
    return errorResponse(error);
  }
}
