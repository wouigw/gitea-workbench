export const PROJECT_STATUSES = ['idea', 'active', 'paused', 'done'] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type ViewMode = 'board' | 'list';

export type ProjectSortMode = 'recent' | 'name' | 'todo' | 'stars';

export type TodoFilterMode = 'all' | 'incomplete' | 'completed' | 'none';

export interface ProjectRefreshResponse {
  project: Project;
}

export interface TestConnectionInput {
  instanceId?: string;
  platform: PlatformType;
  baseUrl: string;
  token?: string;
}

export interface TestConnectionResponse {
  ok: true;
  platform: PlatformType;
  baseUrl: string;
  username: string | null;
  displayName: string | null;
}

export type TodoSource = 'TODO.md' | 'README.md';

export interface TodoItem {
  /** 原始任务文本（保留 Markdown 行内标记，仅去除首尾空白） */
  text: string;
  done: boolean;
}

export interface TodoInfo {
  completed: number;
  total: number;
  /** 0 - 100 的整数百分比 */
  progress: number;
  /** 最多前 20 条，供详情页只读展示 */
  items: TodoItem[];
  source: TodoSource;
}

export interface CommitInfo {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
  author: string;
  /** Gitea 中该提交的直达地址 */
  htmlUrl: string;
}

export interface Project {
  id: number;
  /** 所属 Gitea 实例 id */
  instanceId: string;
  /** 所属 Gitea 实例显示名 */
  instanceLabel: string;
  owner: string;
  name: string;
  /** README 首个 H1 大标题；无 README 或找不到 H1 时为 null，展示时回退到 name */
  displayName: string | null;
  fullName: string;
  description: string;
  htmlUrl: string;
  /** HTTP(S) 克隆地址（来自平台 API，缺失时按 htmlUrl 推导） */
  cloneUrl: string;
  /** SSH 克隆地址（来自平台 API，缺失时按主机与 fullName 推导） */
  sshUrl: string;
  defaultBranch: string;
  language: string | null;
  /** 仓库 Topics 全量列表（只读展示，不参与状态判定） */
  topics: string[];
  /** 最终生效状态：手动优先，否则取 autoStatus */
  status: ProjectStatus;
  manual: boolean;
  /** 仅由自动规则推导出的状态 */
  autoStatus: ProjectStatus;
  manualStatus: ProjectStatus | null;
  archived: boolean;
  empty: boolean;
  stars: number;
  forks: number;
  openIssues: number;
  createdAt: string;
  updatedAt: string;
  totalCommits: number;
  daysSinceLastCommit: number | null;
  commitsLast7d: number;
  commitsLast30d: number;
  lastCommitAt: string | null;
  /** YYYY-MM-DD（Asia/Shanghai） */
  lastCommitDate: string | null;
  lastCommitMessage: string | null;
  todo: TodoInfo | null;
  summary: string;
  /** 最近 10 条提交（采集时拉取 15 条用于统计） */
  commits: CommitInfo[];
  readme: string | null;
  /** 非致命降级提示，例如某个辅助接口读取失败 */
  warning: string | null;
}

export interface SyncInstanceError {
  instanceId: string;
  instanceLabel: string;
  message: string;
}

export interface ProjectsPayload {
  projects: Project[];
  /** 最近一次完整同步完成的时间（ISO 8601） */
  syncedAt: string;
  cache: {
    ttlSeconds: number;
    expiresAt: string;
    /** 本次响应是否直接来自内存缓存 */
    hit: boolean;
  };
  /** 尚未配置任何可用实例时为真，前端应引导进入设置 */
  needsSetup?: boolean;
  /** 服务端当前是否有后台同步任务在进行中 */
  syncing?: boolean;
  /** 服务端尚无任何快照、正在后台执行首次同步（此时 projects 为空，前端不应误判为空仓库） */
  initializing?: boolean;
  /** 部分或全部实例同步失败时的错误明细（多实例容错透出） */
  syncErrors?: SyncInstanceError[];
}

export interface StatusUpdateResponse {
  project: Project;
}

/** 自动刷新间隔（秒），0 表示关闭 */
export const AUTO_REFRESH_OPTIONS = [0, 60, 300, 900, 1800, 3600] as const;
export type AutoRefreshSeconds = (typeof AUTO_REFRESH_OPTIONS)[number];

/** 受支持的 Git 平台类型 */
export const PLATFORM_TYPES = ['gitea', 'github'] as const;
export type PlatformType = (typeof PLATFORM_TYPES)[number];

/** 持久化到 settings.json 的单个实例（token 以密文存储） */
export interface StoredInstance {
  id: string;
  /** 化名：看板与列表中展示的平台名称 */
  label: string;
  platform: PlatformType;
  baseUrl: string;
  /** AES-256-GCM 密文；env 来源实例为空 */
  tokenEncrypted: string;
  /** env 来源实例的 token 从环境变量实时读取，不落盘 */
  source: 'env' | 'settings';
  /** 已断开连接的仓库 full_name（小写） */
  excludedRepos: string[];
}

export interface WorkbenchSettings {
  autoRefreshSeconds: number;
  /** 当前选中的实例 id；null 表示全部实例聚合 */
  activeInstanceId: string | null;
  instances: StoredInstance[];
}

/** 解析后的运行时实例（含明文 token，仅存在于服务端内存） */
export interface ResolvedInstance {
  id: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  token: string;
  /** 已保存密文但无法解密（通常是加密主密钥被更换或 .token.key 丢失） */
  tokenDecryptFailed: boolean;
  source: 'env' | 'settings';
  excludedRepos: string[];
}

/** 回传浏览器的实例信息（绝不包含明文 token） */
export interface InstanceView {
  id: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  source: 'env' | 'settings';
  hasToken: boolean;
  tokenHint: string;
  tokenDecryptFailed: boolean;
  excludedRepos: string[];
}

export interface ConnectedRepoOption {
  fullName: string;
  name: string;
  htmlUrl: string;
  description: string;
  connected: boolean;
}

/** 前端提交给 PUT /api/settings 的实例输入（token 明文仅在传输中出现，服务端加密落盘） */
export interface InstanceInput {
  id?: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  /** 新增实例必填；编辑实例留空表示沿用原 token */
  token?: string;
  excludedRepos: string[];
}

export interface SettingsSaveInput {
  autoRefreshSeconds: number;
  activeInstanceId: string | null;
  instances: InstanceInput[];
}

/** 单个平台实例的同步与缓存状态（服务端内存统计，不含敏感信息） */
export interface InstanceSyncStatus {
  instanceId: string;
  /** 当前是否有同步 / 拉取任务在途 */
  syncing: boolean;
  /** 最近一次成功完成同步的时间（ISO 8601） */
  lastSyncAt: string | null;
  /** 最近一次同步失败的错误描述 */
  lastError: string | null;
  lastErrorAt: string | null;
  /** 最近一次同步耗时（毫秒） */
  lastDurationMs: number | null;
  /** 当前内存缓存中的仓库数量；缓存未建立或已失效时为 null */
  cachedRepos: number | null;
  /** 当前缓存过期时间（ISO 8601） */
  cacheExpiresAt: string | null;
}

export interface SyncStatusPayload {
  syncStatus: InstanceSyncStatus[];
  serverTime: string;
}

export interface SettingsPayload {
  settings: {
    autoRefreshSeconds: number;
    activeInstanceId: string | null;
  };
  instances: InstanceView[];
  repos: ConnectedRepoOption[];
  syncStatus: InstanceSyncStatus[];
  /** 只读的 .env 部署配置（网页不可修改） */
  envConfig: {
    giteaUrl: string;
    hasGiteaToken: boolean;
    cacheTtlSeconds: number;
    encryptionKeySource: 'env' | 'generated';
  };
  /** 是否没有任何可用实例（.env 无 token 且 settings 无实例） */
  needsSetup: boolean;
}

export interface ApiErrorBody {
  error: string;
  detail?: string;
  code?: string;
}
