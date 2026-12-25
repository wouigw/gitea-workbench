export const PROJECT_STATUSES = ['idea', 'active', 'paused', 'done'] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_FILTERS = ['all', 'manual', 'auto', 'stale'] as const;

export type StatusFilter = (typeof STATUS_FILTERS)[number];

export type ViewMode = 'board' | 'list';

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
  owner: string;
  name: string;
  fullName: string;
  description: string;
  htmlUrl: string;
  defaultBranch: string;
  language: string | null;
  /** Gitea Topics 全量列表（包含 status-* 保留标签） */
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
}

export interface StatusUpdateResponse {
  project: Project;
}

export interface ApiErrorBody {
  error: string;
  detail?: string;
  code?: string;
}
