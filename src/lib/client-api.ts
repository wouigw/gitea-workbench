import type {
  ApiErrorBody,
  Project,
  ProjectRefreshResponse,
  ProjectsPayload,
  ProjectStatus,
  SettingsPayload,
  SettingsSaveInput,
  StatusUpdateResponse,
  SyncStatusPayload,
  TestConnectionInput,
  TestConnectionResponse,
} from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly detail: string | null;

  constructor(message: string, options: { status: number; code?: string | null; detail?: string | null }) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code ?? null;
    this.detail = options.detail ?? null;
  }
}

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError('无法连接工作台服务，请确认服务正在运行。', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = (payload ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(body.error || `请求失败（HTTP ${response.status}）`, {
      status: response.status,
      code: body.code ?? null,
      detail: body.detail ?? null,
    });
  }

  return payload as T;
}

const projectsEtagCache = new Map<string, string>();

function projectsCacheKey(instanceId?: string | null): string {
  return instanceId?.trim() || '__all__';
}

export async function fetchProjects(instanceId?: string | null): Promise<ProjectsPayload> {
  const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
  let response: Response;
  try {
    response = await fetch(`/api/projects${query}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new ApiError('无法连接工作台服务，请确认服务正在运行。', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = (payload ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(body.error || `请求失败（HTTP ${response.status}）`, {
      status: response.status,
      code: body.code ?? null,
      detail: body.detail ?? null,
    });
  }

  const etag = response.headers.get('etag');
  if (etag) projectsEtagCache.set(projectsCacheKey(instanceId), etag);
  return payload as ProjectsPayload;
}

export type FetchProjectsConditionalResult =
  | { changed: false }
  | { changed: true; payload: ProjectsPayload };

/** 条件轮询：携带上次 ETag，服务端无变化返回 304 时跳过 JSON 下载与解析 */
export async function fetchProjectsIfChanged(
  instanceId?: string | null,
): Promise<FetchProjectsConditionalResult> {
  const key = projectsCacheKey(instanceId);
  const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
  const knownEtag = projectsEtagCache.get(key);

  let response: Response;
  try {
    response = await fetch(`/api/projects${query}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(knownEtag ? { 'If-None-Match': knownEtag } : {}),
      },
    });
  } catch {
    throw new ApiError('无法连接工作台服务，请确认服务正在运行。', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  }

  if (response.status === 304) {
    const etag = response.headers.get('etag');
    if (etag) projectsEtagCache.set(key, etag);
    return { changed: false };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const body = (payload ?? {}) as Partial<ApiErrorBody>;
    throw new ApiError(body.error || `请求失败（HTTP ${response.status}）`, {
      status: response.status,
      code: body.code ?? null,
      detail: body.detail ?? null,
    });
  }

  const etag = response.headers.get('etag');
  if (etag) projectsEtagCache.set(key, etag);
  return { changed: true, payload: payload as ProjectsPayload };
}

export function forceSync(instanceId?: string | null): Promise<ProjectsPayload> {
  const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
  return requestJson(`/api/sync${query}`, { method: 'POST' });
}

export function updateProjectStatus(
  project: Pick<Project, 'owner' | 'name' | 'instanceId'>,
  status: ProjectStatus | null,
): Promise<StatusUpdateResponse> {
  const owner = encodeURIComponent(project.owner);
  const repo = encodeURIComponent(project.name);
  return requestJson(`/api/projects/${owner}/${repo}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, instanceId: project.instanceId }),
  });
}

export function fetchSettings(instanceId?: string | null): Promise<SettingsPayload> {
  const query = instanceId ? `?instanceId=${encodeURIComponent(instanceId)}` : '';
  return requestJson(`/api/settings${query}`);
}

export function fetchSyncStatus(): Promise<SyncStatusPayload> {
  return requestJson('/api/sync/status');
}

export function saveSettings(settings: SettingsSaveInput): Promise<SettingsPayload> {
  return requestJson('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}

export function testConnection(input: TestConnectionInput): Promise<TestConnectionResponse> {
  return requestJson('/api/settings/test', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function refreshProject(
  project: Pick<Project, 'owner' | 'name' | 'instanceId'>,
): Promise<ProjectRefreshResponse> {
  const owner = encodeURIComponent(project.owner);
  const repo = encodeURIComponent(project.name);
  return requestJson(`/api/projects/${owner}/${repo}/refresh`, {
    method: 'POST',
    body: JSON.stringify({ instanceId: project.instanceId }),
  });
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.detail && error.detail !== error.message) return `${error.message}：${error.detail}`;
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return '未知错误';
}

export function toErrorInfo(error: unknown): { message: string; detail: string | null; code: string | null } {
  if (error instanceof ApiError) {
    return { message: error.message, detail: error.detail, code: error.code };
  }
  if (error instanceof Error) {
    return { message: error.message, detail: null, code: null };
  }
  return { message: '未知错误', detail: null, code: null };
}
