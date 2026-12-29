import { createLimiter, mapWithConcurrency, REPO_CONCURRENCY } from './concurrency';
import { DAY_MS, elapsedDays, formatDateKey, parseTimestamp } from './format';
import {
  fetchCommits,
  getFileContent,
  getRepo,
  getTopics,
  listUserRepos,
  type GiteaConfig,
  type GiteaRepository,
} from './gitea';
import { manualStatusKey, readManualStatuses, setManualStatus } from './manual-status';
import { applyStatusChange, computeAutoStatus } from './status';
import { extractReadmeTitle } from './readme-title';
import { generateProjectSummary } from './summary-template';
import { resolveTodo } from './todo';
import { sshCloneUrl } from './repo-url';
import type {
  CommitInfo,
  ConnectedRepoOption,
  InstanceSyncStatus,
  Project,
  ProjectsPayload,
  ProjectStatus,
} from './types';

const COMMIT_DISPLAY_LIMIT = 10;
/** 首次同步失败后的退避重试间隔（ms），避免前端轮询触发失败死循环 */
const INITIAL_ERROR_RETRY_MS = 15_000;

interface Snapshot {
  payload: ProjectsPayload;
  expiresAtMs: number;
}

interface CacheState {
  snapshot: Snapshot | null;
  inFlight: Promise<ProjectsPayload> | null;
  version: number;
  lastSyncAt: string | null;
  lastError: string | null;
  lastErrorAt: string | null;
  lastDurationMs: number | null;
  /** 按仓库缓存的详情原始数据：仓库签名未变时跳过 Topics / 提交 / TODO / README 请求 */
  repoRaw: Map<string, RepoRawData>;
}

const globalForCache = globalThis as typeof globalThis & {
  __giteaWorkbenchCacheByInstance?: Map<string, CacheState>;
};

/** 按实例隔离的缓存状态（每个实例独立的 TTL 快照、in-flight 与版本号） */
function getCacheState(instanceId: string): CacheState {
  if (!globalForCache.__giteaWorkbenchCacheByInstance) {
    globalForCache.__giteaWorkbenchCacheByInstance = new Map();
  }
  const map = globalForCache.__giteaWorkbenchCacheByInstance;
  let state = map.get(instanceId);
  if (!state) {
    state = {
      snapshot: null,
      inFlight: null,
      version: 0,
      lastSyncAt: null,
      lastError: null,
      lastErrorAt: null,
      lastDurationMs: null,
      repoRaw: new Map(),
    };
    map.set(instanceId, state);
  }
  return state;
}

function isRepoConnected(fullName: string, excludedRepos: string[]): boolean {
  return !excludedRepos.includes(fullName.trim().toLowerCase());
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function sshFallback(htmlUrl: string, fullName: string): string {
  return sshCloneUrl({ htmlUrl, fullName });
}

function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function resolveIdentity(repo: GiteaRepository): { owner: string; name: string; fullName: string } {
  const fullName = cleanString(repo.full_name);
  const [fallbackOwner = '', ...rest] = fullName.split('/');
  const owner = cleanString(repo.owner?.login ?? repo.owner?.username) || fallbackOwner;
  const name = cleanString(repo.name) || rest.join('/');
  return { owner, name, fullName: fullName || `${owner}/${name}` };
}

interface RepoRawData {
  signature: string;
  topics: string[];
  commits: CommitInfo[];
  totalCommits: number;
  commitsKnown: boolean;
  todoMarkdown: string | null;
  readme: string | null;
  warnings: string[];
}

/** 仓库列表里可用于判断「详情是否需要重新拉取」的轻量签名 */
function repoSignature(repo: GiteaRepository): string {
  return [
    repo.pushed_at ?? '',
    repo.updated_at ?? '',
    repo.default_branch ?? '',
    repo.stars_count ?? repo.stargazers_count ?? 0,
    repo.forks_count ?? 0,
    repo.open_issues_count ?? 0,
  ].join('|');
}

/** 拉取单个仓库的详情原始数据（Topics / 最近提交 / TODO.md / README.md 四路并行，均受 limiter 控并发） */
async function fetchRepoRaw(
  repo: GiteaRepository,
  config: GiteaConfig,
  limit: <T>(task: () => Promise<T>) => Promise<T>,
): Promise<RepoRawData> {
  const { owner, name } = resolveIdentity(repo);
  const repoIsEmpty = repo.empty === true;
  const warnings: string[] = [];

  const embeddedTopics = Array.isArray(repo.topics)
    ? repo.topics.filter((topic): topic is string => typeof topic === 'string')
    : null;

  const fetchTopics = async (): Promise<string[]> => {
    // GitHub /user/repos 稳定内联 topics，直接复用可节省 1 次 API 请求/仓库（降低限流压力）
    if (config.platform === 'github' && embeddedTopics !== null) {
      return embeddedTopics;
    }
    try {
      return await limit(() => getTopics(config, owner, name));
    } catch {
      warnings.push('Topics 读取失败，已使用仓库元数据中的标签');
      return embeddedTopics ?? [];
    }
  };

  const fetchRepoCommits = async (): Promise<{
    commits: CommitInfo[];
    totalCommits: number;
    commitsKnown: boolean;
  }> => {
    if (repoIsEmpty) return { commits: [], totalCommits: 0, commitsKnown: true };
    try {
      const result = await limit(() => fetchCommits(config, owner, name));
      return { commits: result.commits, totalCommits: result.totalCount, commitsKnown: true };
    } catch {
      warnings.push('提交记录读取失败，活跃度按仓库更新时间估算');
      return { commits: [], totalCommits: 0, commitsKnown: false };
    }
  };

  const safeFile = async (filePath: string): Promise<string | null> => {
    if (repoIsEmpty) return null;
    try {
      return await limit(() => getFileContent(config, owner, name, filePath));
    } catch {
      warnings.push(`${filePath} 读取失败`);
      return null;
    }
  };

  const [topics, commitData, todoMarkdown, readme] = await Promise.all([
    fetchTopics(),
    fetchRepoCommits(),
    safeFile('TODO.md'),
    safeFile('README.md'),
  ]);

  return {
    signature: repoSignature(repo),
    topics,
    commits: commitData.commits,
    totalCommits: commitData.totalCommits,
    commitsKnown: commitData.commitsKnown,
    todoMarkdown,
    readme,
    warnings,
  };
}

/** 根据仓库元数据与详情原始数据计算项目视图（纯计算，不发起网络请求） */
function buildProjectFromRaw(
  repo: GiteaRepository,
  config: GiteaConfig,
  raw: RepoRawData,
  nowMs: number,
  manualStatuses: Record<string, ProjectStatus> = readManualStatuses(),
): Project {
  const { owner, name, fullName } = resolveIdentity(repo);
  const warnings = [...raw.warnings];

  const repoIsEmpty = repo.empty === true;
  const archived = repo.archived === true;
  const repoHtmlUrl = cleanString(repo.html_url) || `${config.baseUrl}/${fullName}`;

  const topics = raw.topics;
  const totalCommits = raw.totalCommits;
  const commitsKnown = raw.commitsKnown;
  const commits = raw.commits.map((commit) =>
    commit.htmlUrl ? commit : { ...commit, htmlUrl: `${repoHtmlUrl}/commit/${commit.sha}` },
  );
  const todo = resolveTodo(raw.todoMarkdown, raw.readme);
  const readme = raw.readme;

  /* --------------------------- 提交指标计算 -------------------------- */
  let lastCommitAt: string | null = null;
  let lastCommitMessage: string | null = null;

  if (commitsKnown) {
    const latest = commits[0] ?? null;
    lastCommitAt = latest?.date ?? null;
    lastCommitMessage = latest?.message ?? null;
  } else {
    // 提交接口失败时的降级：用仓库更新时间估算最近活跃度
    const fallback = repo.pushed_at ?? repo.updated_at ?? repo.created_at ?? null;
    lastCommitAt = parseTimestamp(fallback) !== null ? fallback : null;
  }

  let commitsLast7d = 0;
  let commitsLast30d = 0;
  for (const commit of commits) {
    const timestamp = parseTimestamp(commit.date);
    if (timestamp === null) continue;
    const age = Math.max(0, nowMs - timestamp);
    if (age <= 7 * DAY_MS) commitsLast7d += 1;
    if (age <= 30 * DAY_MS) commitsLast30d += 1;
  }

  const daysSinceLastCommit = elapsedDays(lastCommitAt, nowMs);
  const lastCommitDate = lastCommitAt ? formatDateKey(lastCommitAt) : null;
  const daysSinceCreation = elapsedDays(repo.created_at, nowMs);

  const empty =
    repoIsEmpty || (repo.empty === undefined && commitsKnown && totalCommits === 0);

  const autoStatus = computeAutoStatus({
    archived,
    empty,
    totalCommits,
    commitsKnown,
    daysSinceCreation,
    daysSinceLastCommit,
    todo,
  });

  // 手动标记仅保存在工作台服务器本地，不读取也不修改仓库 Topics
  const manualStatus = manualStatuses[manualStatusKey(config.instanceId, fullName)] ?? null;
  const status: ProjectStatus = manualStatus ?? autoStatus;

  const summary = generateProjectSummary({
    status,
    daysSinceLastCommit,
    commitsLast7d,
    commitsLast30d,
    lastCommitMessage,
    todo,
    totalCommits,
    lastCommitDate,
  });

  const createdAt = repo.created_at ?? new Date(nowMs).toISOString();
  const updatedAt = repo.updated_at ?? createdAt;

  return {
    id: typeof repo.id === 'number' ? repo.id : 0,
    instanceId: config.instanceId,
    instanceLabel: config.label,
    owner,
    name,
    displayName: extractReadmeTitle(readme),
    fullName,
    description: cleanString(repo.description),
    htmlUrl: repoHtmlUrl,
    cloneUrl: cleanString(repo.clone_url) || `${repoHtmlUrl}.git`,
    sshUrl: cleanString(repo.ssh_url) || sshFallback(repoHtmlUrl, fullName),
    defaultBranch: cleanString(repo.default_branch) || 'main',
    language: cleanString(repo.language) || null,
    topics,
    status,
    manual: manualStatus !== null,
    autoStatus,
    manualStatus,
    archived,
    empty,
    stars: toCount(repo.stars_count ?? repo.stargazers_count),
    forks: toCount(repo.forks_count),
    openIssues: toCount(repo.open_issues_count),
    createdAt,
    updatedAt,
    totalCommits,
    daysSinceLastCommit,
    commitsLast7d,
    commitsLast30d,
    lastCommitAt,
    lastCommitDate,
    lastCommitMessage,
    todo,
    summary,
    commits: commits.slice(0, COMMIT_DISPLAY_LIMIT),
    readme,
    warning: warnings.length > 0 ? Array.from(new Set(warnings)).join('；') : null,
  };
}

async function buildProject(
  repo: GiteaRepository,
  config: GiteaConfig,
  limit: <T>(task: () => Promise<T>) => Promise<T>,
  nowMs: number,
): Promise<Project> {
  const raw = await fetchRepoRaw(repo, config, limit);
  return buildProjectFromRaw(repo, config, raw, nowMs);
}

function compareProjects(a: Project, b: Project): number {
  const aTime = parseTimestamp(a.lastCommitAt) ?? 0;
  const bTime = parseTimestamp(b.lastCommitAt) ?? 0;
  if (aTime !== bTime) return bTime - aTime;
  return a.name.localeCompare(b.name, 'zh-CN');
}

async function fetchAllProjects(
  config: GiteaConfig,
  state: CacheState,
  fullRefresh: boolean,
): Promise<{ projects: Project[]; syncedAt: string }> {
  const nowMs = Date.now();
  const allRepos = await listUserRepos(config);
  const repos = allRepos.filter((repo) =>
    isRepoConnected(repo.full_name || `${repo.owner?.login ?? ''}/${repo.name ?? ''}`, config.excludedRepos),
  );

  if (fullRefresh) state.repoRaw.clear();

  // 两层并发上限：最多同时处理 5 个仓库，且全局最多 5 个平台辅助请求在途
  const limiter = createLimiter(REPO_CONCURRENCY);
  const nextRaw = new Map<string, RepoRawData>();
  const entries = await mapWithConcurrency(repos, REPO_CONCURRENCY, async (repo) => {
    const key = resolveIdentity(repo).fullName.toLowerCase();
    const cached = state.repoRaw.get(key);
    let raw = cached && cached.signature === repoSignature(repo) ? cached : null;
    if (!raw) {
      // 新仓库或 pushed_at / updated_at / 默认分支等变化时才重新拉取详情
      raw = await fetchRepoRaw(repo, config, limiter);
      // 有非致命失败时不缓存，下次同步会自动重试
      if (raw.warnings.length === 0) nextRaw.set(key, raw);
    } else {
      nextRaw.set(key, raw);
    }
    return { repo, raw };
  });
  state.repoRaw = nextRaw;

  // 在全部网络请求完成后一次性读取最新手动状态，避免并发保存的标记被同步开始前的旧值覆盖
  const manualStatuses = readManualStatuses();
  const projects = entries.map(({ repo, raw }) =>
    buildProjectFromRaw(repo, config, raw, nowMs, manualStatuses),
  );

  projects.sort(compareProjects);
  return { projects, syncedAt: new Date().toISOString() };
}

/** 列出 Gitea 中全部仓库及当前连接状态（供设置页管理） */
export async function listConnectedRepoOptions(
  config: GiteaConfig,
): Promise<ConnectedRepoOption[]> {
  const repos = await listUserRepos(config);
  const options = repos.map((repo) => {
    const identity = resolveIdentity(repo);
    return {
      fullName: identity.fullName,
      name: identity.name,
      htmlUrl: cleanString(repo.html_url) || `${config.baseUrl}/${identity.fullName}`,
      description: cleanString(repo.description),
      connected: isRepoConnected(identity.fullName, config.excludedRepos),
    };
  });
  options.sort((a, b) => a.fullName.localeCompare(b.fullName, 'zh-CN'));
  return options;
}

/** 读取单个实例当前的同步与缓存状态（纯内存读取，不触发平台请求） */
export function getInstanceSyncStatus(instanceId: string): InstanceSyncStatus {
  const map = globalForCache.__giteaWorkbenchCacheByInstance;
  const state = map?.get(instanceId) ?? null;
  if (!state) {
    return {
      instanceId,
      syncing: false,
      lastSyncAt: null,
      lastError: null,
      lastErrorAt: null,
      lastDurationMs: null,
      cachedRepos: null,
      cacheExpiresAt: null,
    };
  }
  return {
    instanceId,
    syncing: state.inFlight !== null,
    lastSyncAt: state.lastSyncAt,
    lastError: state.lastError,
    lastErrorAt: state.lastErrorAt,
    lastDurationMs: state.lastDurationMs,
    cachedRepos: state.snapshot ? state.snapshot.payload.projects.length : null,
    cacheExpiresAt: state.snapshot ? new Date(state.snapshot.expiresAtMs).toISOString() : null,
  };
}

function resetCacheState(state: CacheState): void {
  state.version += 1;
  state.snapshot = null;
  state.inFlight = null;
  state.lastError = null;
  state.lastErrorAt = null;
  state.repoRaw.clear();
}

/** 清空项目缓存（不传 instanceId 时清空全部实例） */
export function invalidateProjectsCache(instanceId?: string): void {
  const map = globalForCache.__giteaWorkbenchCacheByInstance;
  if (!map) return;
  if (instanceId) {
    const state = map.get(instanceId);
    if (state) resetCacheState(state);
    return;
  }
  for (const state of map.values()) {
    resetCacheState(state);
  }
}

async function fetchSingleProject(
  config: GiteaConfig,
  owner: string,
  repo: string,
): Promise<Project> {
  const repoInfo = await getRepo(config, owner, repo);
  const limiter = createLimiter(REPO_CONCURRENCY);
  return buildProject(repoInfo, config, limiter, Date.now());
}

function startFetchProjects(
  config: GiteaConfig,
  state: CacheState,
  fullRefresh = false,
): Promise<ProjectsPayload> {
  const version = state.version;
  const startedMs = Date.now();

  const task = (async (): Promise<ProjectsPayload> => {
    try {
      const { projects, syncedAt } = await fetchAllProjects(config, state, fullRefresh);
      const completedMs = Date.now();
      const expiresAtMs = completedMs + config.cacheTtlSeconds * 1000;
      const payload: ProjectsPayload = {
        projects,
        syncedAt,
        cache: {
          ttlSeconds: config.cacheTtlSeconds,
          expiresAt: new Date(expiresAtMs).toISOString(),
          hit: false,
        },
        syncing: false,
        initializing: false,
      };

      if (state.version === version) {
        state.snapshot = { payload, expiresAtMs };
        state.lastSyncAt = syncedAt;
        state.lastError = null;
        state.lastErrorAt = null;
        state.lastDurationMs = completedMs - startedMs;
      }
      return payload;
    } catch (error) {
      if (state.version === version) {
        state.lastError = error instanceof Error ? error.message : String(error);
        state.lastErrorAt = new Date().toISOString();
        state.lastDurationMs = Date.now() - startedMs;
      }
      throw error;
    }
  })();

  if (state.version === version) {
    state.inFlight = task;
    task.then(
      () => {
        if (state.inFlight === task) state.inFlight = null;
      },
      () => {
        if (state.inFlight === task) state.inFlight = null;
      },
    );
  }

  return task;
}

/**
 * 获取工作台数据（供后台任务与等待结果的手动同步使用）：
 * - 有效缓存直接返回；过期时若已有同步在途则共享同一个 inFlight Promise，不重复拉取
 * - 拉取期间保留旧 snapshot，非阻塞读接口始终能立即返回旧内容
 */
export async function getProjects(config: GiteaConfig): Promise<ProjectsPayload> {
  const state = getCacheState(config.instanceId);

  if (state.snapshot && state.snapshot.expiresAtMs > Date.now()) {
    const payload = state.snapshot.payload;
    return {
      ...payload,
      syncing: state.inFlight !== null,
      cache: { ...payload.cache, hit: true },
    };
  }

  if (state.inFlight) return state.inFlight;
  return startFetchProjects(config, state);
}

/**
 * 非阻塞读取（stale-while-revalidate）：
 * - 有任何已缓存快照立即返回（哪怕已过期），过期且无在途任务时在后台触发刷新
 * - 完全没有快照时立即返回空列表 + initializing=true，并启动后台首次同步，绝不阻塞页面渲染
 */
export function getProjectsNonBlocking(config: GiteaConfig): ProjectsPayload {
  const state = getCacheState(config.instanceId);
  const nowMs = Date.now();
  const syncErrors = state.lastError
    ? [{ instanceId: config.instanceId, instanceLabel: config.label, message: state.lastError }]
    : undefined;

  if (state.snapshot) {
    if (state.snapshot.expiresAtMs <= nowMs && !state.inFlight) {
      void startFetchProjects(config, state).catch(() => {});
    }
    const payload = state.snapshot.payload;
    return {
      ...payload,
      syncing: state.inFlight !== null,
      cache: { ...payload.cache, hit: true },
      ...(syncErrors ? { syncErrors } : {}),
    };
  }

  // 首次同步失败后进入退避窗口，不立即重复触发请求，并透出错误信息供界面展示
  const lastErrorMs = state.lastErrorAt ? Date.parse(state.lastErrorAt) : Number.NaN;
  const inErrorBackoff =
    !state.inFlight &&
    Boolean(state.lastError) &&
    Number.isFinite(lastErrorMs) &&
    nowMs - lastErrorMs < INITIAL_ERROR_RETRY_MS;

  if (!state.inFlight && !inErrorBackoff) {
    void startFetchProjects(config, state).catch(() => {});
  }

  const isSyncing = state.inFlight !== null;
  return {
    projects: [],
    syncedAt: state.lastSyncAt ?? new Date(nowMs).toISOString(),
    cache: {
      ttlSeconds: config.cacheTtlSeconds,
      expiresAt: new Date(nowMs + config.cacheTtlSeconds * 1000).toISOString(),
      hit: false,
    },
    syncing: isSyncing,
    initializing: isSyncing,
    ...(syncErrors ? { syncErrors } : {}),
  };
}

/**
 * 强制同步：保留旧快照供非阻塞接口返回，并发调用共享同一个在途任务。
 * 默认增量同步（未变化的仓库直接复用详情缓存）；fullRefresh=true 时全量重新拉取详情。
 */
export async function forceSync(
  config: GiteaConfig,
  options: { fullRefresh?: boolean } = {},
): Promise<ProjectsPayload> {
  const state = getCacheState(config.instanceId);
  if (state.inFlight) return state.inFlight;
  return startFetchProjects(config, state, options.fullRefresh === true);
}

/**
 * 强制刷新单个仓库并同步更新内存缓存（供详情抽屉「刷新当前仓库」按钮使用）。
 * 全程只读，不影响其他仓库缓存。
 */
export async function refreshSingleProject(
  config: GiteaConfig,
  owner: string,
  repo: string,
): Promise<Project> {
  const state = getCacheState(config.instanceId);
  const fullNameLower = `${owner}/${repo}`.toLowerCase();
  const repoInfo = await getRepo(config, owner, repo);
  const limiter = createLimiter(REPO_CONCURRENCY);
  const raw = await fetchRepoRaw(repoInfo, config, limiter);
  const nowMs = Date.now();
  const manualStatuses = readManualStatuses();
  const refreshed = buildProjectFromRaw(repoInfo, config, raw, nowMs, manualStatuses);

  if (raw.warnings.length === 0) state.repoRaw.set(fullNameLower, raw);
  else state.repoRaw.delete(fullNameLower);

  const snapshot = state.snapshot;
  if (snapshot) {
    const exists = snapshot.payload.projects.some(
      (project) => project.fullName.toLowerCase() === fullNameLower,
    );
    const nextProjects = exists
      ? snapshot.payload.projects.map((project) =>
          project.fullName.toLowerCase() === fullNameLower ? refreshed : project,
        )
      : [...snapshot.payload.projects, refreshed];
    nextProjects.sort(compareProjects);
    state.snapshot = {
      ...snapshot,
      payload: {
        ...snapshot.payload,
        projects: nextProjects,
      },
    };
  }

  return refreshed;
}

/**
 * 保存手动状态到工作台服务器本地文件，并同步更新内存缓存中的单个项目。
 * 全程不向 Gitea/GitHub 发起任何写请求；target 为 null 表示清除本地标记、恢复自动识别。
 */
export async function updateProjectStatus(
  config: GiteaConfig,
  owner: string,
  repo: string,
  target: ProjectStatus | null,
): Promise<Project> {
  const state = getCacheState(config.instanceId);
  const fullNameLower = `${owner}/${repo}`.toLowerCase();

  // SWR 模式下即便缓存已过期也仍在对外展示，直接复用现有快照基准并在保存后同步更新
  const cached =
    state.snapshot?.payload.projects.find(
      (project) => project.fullName.toLowerCase() === fullNameLower,
    ) ?? null;

  // 先取到基准项目（缓存未命中时只读拉取单个仓库），再写本地标记
  const baseProject = cached ?? (await fetchSingleProject(config, owner, repo));

  setManualStatus(config.instanceId, baseProject.fullName, target);

  // 乐观更新与后端保存共用 applyStatusChange，保证 summary 计算一致
  const updated: Project = applyStatusChange(baseProject, target);

  const snapshot = state.snapshot;
  if (snapshot) {
    const exists = snapshot.payload.projects.some(
      (project) => project.fullName.toLowerCase() === fullNameLower,
    );
    if (exists) {
      state.snapshot = {
        ...snapshot,
        payload: {
          ...snapshot.payload,
          projects: snapshot.payload.projects.map((project) =>
            project.fullName.toLowerCase() === fullNameLower ? updated : project,
          ),
        },
      };
    }
  }

  return updated;
}
