import type { CommitInfo, PlatformType, ResolvedInstance } from './types';
import { parseTimestamp } from './format';
import { getPlatformAdapter, PLATFORM_LABELS } from './platform';

export interface GiteaConfig {
  instanceId: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  token: string;
  cacheTtlSeconds: number;
  excludedRepos: string[];
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export class GiteaError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string | null;
  readonly instanceLabel: string | null;
  readonly platform: PlatformType | null;
  readonly resetAt: string | null;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      detail?: string | null;
      instanceLabel?: string | null;
      platform?: PlatformType | null;
      resetAt?: string | null;
    } = {},
  ) {
    super(message);
    this.name = 'GiteaError';
    this.status = options.status ?? 0;
    this.code = options.code ?? 'GITEA_ERROR';
    this.detail = options.detail ?? null;
    this.instanceLabel = options.instanceLabel ?? null;
    this.platform = options.platform ?? null;
    this.resetAt = options.resetAt ?? null;
  }
}

export const DEFAULT_CACHE_TTL_SECONDS = 300;
export const COMMIT_FETCH_LIMIT = 15;

const REQUEST_TIMEOUT_MS = 20_000;
const MAX_REPO_PAGES = 200;

/** 去掉末尾斜杠，并容忍误填的 /api/v1 后缀 */
export function normalizeGiteaBaseUrl(raw: string): string {
  let url = raw.trim().replace(/\/+$/, '');
  if (url.toLowerCase().endsWith('/api/v1')) {
    url = url.slice(0, -'/api/v1'.length).replace(/\/+$/, '');
  }
  return url;
}

/** 从 .env 读取全局缓存 TTL（部署级配置，网页不可覆盖） */
export function getCacheTtlSeconds(): number {
  const parsedTtl = Number.parseInt(process.env.CACHE_TTL_SECONDS ?? '', 10);
  return Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : DEFAULT_CACHE_TTL_SECONDS;
}

/** 由已解析的实例构造 GiteaConfig（token 来自服务端内存） */
export function configFromInstance(instance: ResolvedInstance): GiteaConfig {
  return {
    instanceId: instance.id,
    label: instance.label,
    platform: instance.platform,
    baseUrl: instance.baseUrl,
    token: instance.token,
    cacheTtlSeconds: getCacheTtlSeconds(),
    excludedRepos: instance.excludedRepos,
  };
}

/** 兼容旧调用：取 .env 实例（若已配置） */
export function getConfig(): GiteaConfig {
  const rawUrl = process.env.GITEA_URL?.trim() ?? '';
  const token = process.env.GITEA_TOKEN?.trim() ?? '';

  const missing: string[] = [];
  if (!rawUrl) missing.push('GITEA_URL');
  if (!token) missing.push('GITEA_TOKEN');

  if (missing.length > 0) {
    throw new ConfigError(`缺少环境变量 ${missing.join('、')}，可在 .env 中配置，或打开网页设置添加 Gitea 实例。`);
  }

  let baseUrl: string;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('unsupported protocol');
    }
    baseUrl = normalizeGiteaBaseUrl(rawUrl);
  } catch {
    throw new ConfigError('GITEA_URL 不是合法的 http(s) 地址，例如 http://gitea.example.com。');
  }

  return {
    instanceId: 'env-default',
    label: '默认实例 (.env)',
    platform: 'gitea',
    baseUrl,
    token,
    cacheTtlSeconds: getCacheTtlSeconds(),
    excludedRepos: [],
  };
}

interface GiteaRequestResult<T> {
  data: T;
  headers: Headers;
  status: number;
}

function extractGiteaErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as { message?: unknown; errors?: unknown };
  const parts: string[] = [];
  if (typeof record.message === 'string' && record.message.trim()) parts.push(record.message.trim());
  if (Array.isArray(record.errors)) {
    for (const item of record.errors) {
      if (typeof item === 'string' && item.trim()) parts.push(item.trim());
    }
  }
  return parts.length > 0 ? parts.join('；') : null;
}

function formatTargetName(config: GiteaConfig): string {
  const platformName = PLATFORM_LABELS[config.platform] ?? '平台';
  return config.label ? `${platformName}「${config.label}」` : platformName;
}

function parseRateLimitResetAt(headers: Headers): string | null {
  const resetRaw = headers.get('x-ratelimit-reset');
  if (resetRaw) {
    const epochSeconds = Number.parseInt(resetRaw, 10);
    if (Number.isFinite(epochSeconds) && epochSeconds > 0) {
      return new Date(epochSeconds * 1000).toISOString();
    }
  }
  const retryAfterRaw = headers.get('retry-after');
  if (retryAfterRaw) {
    const seconds = Number.parseInt(retryAfterRaw, 10);
    if (Number.isFinite(seconds) && seconds > 0) {
      return new Date(Date.now() + seconds * 1000).toISOString();
    }
  }
  return null;
}

function isRateLimitedResponse(status: number, headers: Headers, message: string): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;
  const remaining = headers.get('x-ratelimit-remaining');
  if (remaining !== null && remaining.trim() === '0') return true;
  if (headers.get('retry-after')) return true;
  return /rate limit/i.test(message);
}

/** 只读请求：工作台对远端仓库仅执行 GET，从不写入或修改任何仓库数据 */
async function giteaRequest<T>(
  config: GiteaConfig,
  path: string,
): Promise<GiteaRequestResult<T>> {
  const adapter = getPlatformAdapter(config.platform);
  const targetName = formatTargetName(config);
  if (!config.token.trim()) {
    throw new GiteaError(`${targetName} 未配置访问令牌，请在「设置 → 平台管理」中填写`, {
      code: 'GITEA_NO_TOKEN',
      detail: config.platform === 'github' ? 'GitHub 平台需要 Personal Access Token' : 'Gitea 平台需要访问令牌',
      instanceLabel: config.label,
      platform: config.platform,
    });
  }
  const url = `${adapter.apiRoot(config.baseUrl)}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        Authorization: adapter.authHeader(config.token),
      },
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new GiteaError(`请求 ${targetName} 超时`, {
        code: 'GITEA_TIMEOUT',
        detail: `超过 ${REQUEST_TIMEOUT_MS / 1000} 秒未收到响应`,
        instanceLabel: config.label,
        platform: config.platform,
      });
    }
    const cause =
      error instanceof Error && error.cause instanceof Error ? error.cause.message : null;
    throw new GiteaError(`无法连接 ${targetName}`, {
      code: 'GITEA_NETWORK',
      detail: cause,
      instanceLabel: config.label,
      platform: config.platform,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`.trim();
    try {
      const body: unknown = await response.json();
      const parsed = extractGiteaErrorMessage(body);
      if (parsed) message = parsed;
    } catch {
      // 错误响应不是 JSON 时保留状态码描述
    }

    const rateLimited = isRateLimitedResponse(response.status, response.headers, message);
    const resetAt = rateLimited ? parseRateLimitResetAt(response.headers) : null;
    const code = rateLimited
      ? 'GITEA_RATE_LIMIT'
      : response.status === 401 || response.status === 403
        ? 'GITEA_AUTH'
        : response.status === 404
          ? 'GITEA_NOT_FOUND'
          : 'GITEA_HTTP';

    throw new GiteaError(message, {
      status: response.status,
      code,
      detail: message,
      instanceLabel: config.label,
      platform: config.platform,
      resetAt,
    });
  }

  if (response.status === 204) {
    return { data: null as T, headers: response.headers, status: 204 };
  }

  const text = await response.text();
  if (!text) {
    return { data: null as T, headers: response.headers, status: response.status };
  }

  let data: T;
  try {
    data = JSON.parse(text) as T;
  } catch {
    throw new GiteaError(`${targetName} 返回了无法解析的响应`, {
      status: response.status,
      code: 'GITEA_BAD_RESPONSE',
      instanceLabel: config.label,
      platform: config.platform,
    });
  }

  return { data, headers: response.headers, status: response.status };
}

/* -------------------------------------------------------------------------- */
/* Gitea 原始数据类型                                                          */
/* -------------------------------------------------------------------------- */

interface GiteaOwner {
  login?: string;
  username?: string;
}

export interface GiteaRepository {
  id: number;
  name?: string;
  full_name?: string;
  owner?: GiteaOwner | null;
  description?: string | null;
  html_url?: string;
  clone_url?: string;
  ssh_url?: string;
  default_branch?: string;
  language?: string | null;
  topics?: string[] | null;
  archived?: boolean;
  empty?: boolean;
  created_at?: string;
  updated_at?: string;
  pushed_at?: string | null;
  stars_count?: number;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
}

interface GiteaCommitAuthor {
  name?: string;
  date?: string;
}

interface GiteaCommit {
  sha?: string;
  message?: string;
  created?: string;
  html_url?: string;
  author?: GiteaOwner | null;
  commit?: {
    message?: string;
    author?: GiteaCommitAuthor | null;
    committer?: GiteaCommitAuthor | null;
  };
}

interface GiteaContent {
  type?: string;
  encoding?: string;
  content?: string;
  name?: string;
  path?: string;
}

/* -------------------------------------------------------------------------- */
/* API 封装                                                                    */
/* -------------------------------------------------------------------------- */

const seg = (value: string) => encodeURIComponent(value);

export async function listUserRepos(config: GiteaConfig): Promise<GiteaRepository[]> {
  const adapter = getPlatformAdapter(config.platform);
  const repos: GiteaRepository[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= MAX_REPO_PAGES; page += 1) {
    const { data } = await giteaRequest<GiteaRepository[]>(config, adapter.repoListPath(page));

    if (!Array.isArray(data) || data.length === 0) break;

    let added = 0;
    for (const repo of data) {
      const key = repo.full_name || String(repo.id);
      if (seen.has(key)) continue;
      seen.add(key);
      repos.push(repo);
      added += 1;
    }

    // 不足一页说明已经拉完；若整页都是重复数据则停止，避免异常服务端导致死循环
    if (data.length < adapter.pageLimit || added === 0) break;
  }

  return repos;
}

export async function getRepo(
  config: GiteaConfig,
  owner: string,
  repo: string,
): Promise<GiteaRepository> {
  const { data } = await giteaRequest<GiteaRepository>(
    config,
    `/repos/${seg(owner)}/${seg(repo)}`,
  );
  if (!data || typeof data !== 'object') {
    throw new GiteaError(`${formatTargetName(config)} 返回的仓库信息为空`, {
      code: 'GITEA_BAD_RESPONSE',
      instanceLabel: config.label,
      platform: config.platform,
    });
  }
  return data;
}

export async function getTopics(
  config: GiteaConfig,
  owner: string,
  repo: string,
): Promise<string[]> {
  const adapter = getPlatformAdapter(config.platform);
  const { data } = await giteaRequest<unknown>(
    config,
    `/repos/${seg(owner)}/${seg(repo)}/topics`,
  );
  return adapter.parseTopics(data);
}

function normalizeCommit(raw: GiteaCommit): CommitInfo | null {
  const sha = typeof raw.sha === 'string' ? raw.sha.trim() : '';
  if (!sha) return null;

  const rawMessageValue: unknown = raw.commit?.message ?? raw.message;
  const rawMessage = typeof rawMessageValue === 'string' ? rawMessageValue : '';
  const lines = rawMessage.replace(/\r\n?/g, '\n').split('\n');
  const message = (lines[0] ?? '').trim() || rawMessage.replace(/\s+/g, ' ').trim();

  const rawDateValue: unknown =
    raw.commit?.author?.date ?? raw.commit?.committer?.date ?? raw.created;
  const date = typeof rawDateValue === 'string' ? rawDateValue : '';
  if (parseTimestamp(date) === null) return null;

  const rawAuthorValue: unknown =
    raw.commit?.author?.name ??
    raw.commit?.committer?.name ??
    raw.author?.login ??
    raw.author?.username;
  const author = typeof rawAuthorValue === 'string' ? rawAuthorValue.trim() : '';

  return {
    sha,
    shortSha: sha.slice(0, 7),
    message,
    date,
    author: author || '未知作者',
    htmlUrl: typeof raw.html_url === 'string' ? raw.html_url.trim() : '',
  };
}

export interface FetchCommitsResult {
  commits: CommitInfo[];
  /** 优先读取 X-Total-Count；缺失时退化为本次拉取到的数量 */
  totalCount: number;
}

export async function fetchCommits(
  config: GiteaConfig,
  owner: string,
  repo: string,
): Promise<FetchCommitsResult> {
  const adapter = getPlatformAdapter(config.platform);
  const { data, headers } = await giteaRequest<GiteaCommit[]>(
    config,
    adapter.commitsPath(owner, repo),
  );

  if (!Array.isArray(data)) {
    throw new GiteaError(`${formatTargetName(config)} 返回的提交记录格式异常`, {
      code: 'GITEA_BAD_RESPONSE',
      instanceLabel: config.label,
      platform: config.platform,
    });
  }

  const commits = data
    .map(normalizeCommit)
    .filter((commit): commit is CommitInfo => commit !== null)
    .sort((a, b) => (parseTimestamp(b.date) ?? 0) - (parseTimestamp(a.date) ?? 0));

  const headerTotal = Number.parseInt(headers.get('x-total-count') ?? '', 10);
  let totalCount =
    Number.isFinite(headerTotal) && headerTotal >= 0
      ? Math.max(headerTotal, commits.length)
      : commits.length;

  // GitHub 的提交列表接口不返回 X-Total-Count；当存在下一页时用 per_page=1 探测 Link 的 last 页码得到精确总数
  if (
    config.platform === 'github' &&
    !(Number.isFinite(headerTotal) && headerTotal >= 0) &&
    /rel="last"/.test(headers.get('link') ?? '')
  ) {
    try {
      const probe = await giteaRequest<GiteaCommit[]>(
        config,
        `/repos/${seg(owner)}/${seg(repo)}/commits?per_page=1&page=1`,
      );
      const lastPageMatch = /[?&]page=(\d+)>;\s*rel="last"/.exec(probe.headers.get('link') ?? '');
      if (lastPageMatch) {
        const lastPage = Number.parseInt(lastPageMatch[1], 10);
        if (Number.isFinite(lastPage) && lastPage > 0) {
          totalCount = Math.max(lastPage, commits.length);
        }
      }
    } catch {
      // 探测失败时保留已拉取到的提交数
    }
  }

  return { commits, totalCount };
}

/** 读取当前令牌对应的用户信息，用于设置页「测试连接」（只读 GET /user） */
export async function testConnection(
  config: GiteaConfig,
): Promise<{ username: string | null; displayName: string | null }> {
  const { data } = await giteaRequest<{
    login?: unknown;
    username?: unknown;
    name?: unknown;
    full_name?: unknown;
  }>(config, '/user');

  const username =
    typeof data?.login === 'string' && data.login.trim()
      ? data.login.trim()
      : typeof data?.username === 'string' && data.username.trim()
        ? data.username.trim()
        : null;
  const displayName =
    typeof data?.full_name === 'string' && data.full_name.trim()
      ? data.full_name.trim()
      : typeof data?.name === 'string' && data.name.trim()
        ? data.name.trim()
        : null;

  return { username, displayName };
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
  avif: 'image/avif',
};

const MAX_ASSET_BYTES = 5 * 1024 * 1024;

function guessImageContentType(filePath: string, headerType: string | null): string | null {
  const cleanHeader = headerType?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (cleanHeader.startsWith('image/')) return cleanHeader;
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_MIME_BY_EXT[ext] ?? null;
}

/** 读取仓库图片等二进制资源（仅只读 GET，用于私有仓库 README 相对图片代理） */
export async function getRawFileBytes(
  config: GiteaConfig,
  owner: string,
  repo: string,
  filePath: string,
  ref?: string | null,
): Promise<{ data: Buffer; contentType: string } | null> {
  const encodedPath = filePath.split('/').map(seg).join('/');
  const refQuery = ref?.trim() ? `?ref=${encodeURIComponent(ref.trim())}` : '';
  try {
    const { data } = await giteaRequest<GiteaContent & { download_url?: unknown }>(
      config,
      `/repos/${seg(owner)}/${seg(repo)}/contents/${encodedPath}${refQuery}`,
    );

    if (!data || Array.isArray(data)) return null;
    if (data.type && data.type !== 'file') return null;

    const contentType = guessImageContentType(filePath, null);
    if (!contentType) return null;

    if (typeof data.content === 'string' && data.content.length > 0) {
      const encoding = (data.encoding ?? 'base64').toLowerCase();
      if (encoding === 'base64') {
        const buffer = Buffer.from(data.content.replace(/\s+/g, ''), 'base64');
        if (buffer.byteLength > MAX_ASSET_BYTES) return null;
        return { data: buffer, contentType };
      }
    }

    // 大文件（如 GitHub 超过 1MB 的文件）contents API 不内联 content，通过 download_url 读取
    const downloadUrl = typeof data.download_url === 'string' ? data.download_url.trim() : '';
    if (!downloadUrl || !/^https?:\/\//i.test(downloadUrl)) return null;

    const adapter = getPlatformAdapter(config.platform);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(downloadUrl, {
        method: 'GET',
        headers: {
          Authorization: adapter.authHeader(config.token.trim()),
          'User-Agent': 'gitea-workbench/1.0',
        },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const mime = guessImageContentType(filePath, response.headers.get('content-type'));
      if (!mime) return null;
      const arrayBuffer = await response.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_ASSET_BYTES) return null;
      return { data: Buffer.from(arrayBuffer), contentType: mime };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    if (error instanceof GiteaError && (error.status === 404 || error.status === 422)) {
      return null;
    }
    throw error;
  }
}

/** 读取仓库根目录文件并做 Base64 解码；文件不存在（404/422）返回 null */
export async function getFileContent(
  config: GiteaConfig,
  owner: string,
  repo: string,
  filePath: string,
): Promise<string | null> {
  try {
    const { data } = await giteaRequest<GiteaContent | GiteaContent[]>(
      config,
      `/repos/${seg(owner)}/${seg(repo)}/contents/${filePath.split('/').map(seg).join('/')}`,
    );

    if (!data || Array.isArray(data)) return null;
    if (data.type && data.type !== 'file') return null;
    if (typeof data.content !== 'string' || data.content.length === 0) return null;

    const encoding = (data.encoding ?? 'base64').toLowerCase();
    if (encoding !== 'base64') return null;

    return Buffer.from(data.content.replace(/\s+/g, ''), 'base64')
      .toString('utf8')
      .replace(/^\uFEFF/, '');
  } catch (error) {
    if (error instanceof GiteaError && (error.status === 404 || error.status === 422)) {
      return null;
    }
    throw error;
  }
}
