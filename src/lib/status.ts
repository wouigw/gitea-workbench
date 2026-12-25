import { buildSummary } from './summary-template';
import {
  PROJECT_STATUSES,
  type Project,
  type ProjectStatus,
  type TodoInfo,
} from './types';

export const STATUS_TOPIC_PREFIX = 'status-';

export const STATUS_ORDER: readonly ProjectStatus[] = PROJECT_STATUSES;

export interface StatusMeta {
  label: string;
  english: string;
  topic: string;
  description: string;
}

export const STATUS_META: Record<ProjectStatus, StatusMeta> = {
  idea: {
    label: '立项',
    english: 'IDEA',
    topic: 'status-idea',
    description: '想法与初始化阶段',
  },
  active: {
    label: '进行中',
    english: 'ACTIVE',
    topic: 'status-active',
    description: '正在推进的项目',
  },
  paused: {
    label: '搁置',
    english: 'PAUSED',
    topic: 'status-paused',
    description: '暂时停下，等待重启',
  },
  done: {
    label: '已完结',
    english: 'DONE',
    topic: 'status-done',
    description: '告一段落或已归档',
  },
};

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

/** 任何以 status- 开头的标签都属于保留前缀，更新时会被移除 */
export function isStatusTopic(topic: string): boolean {
  return topic.trim().toLowerCase().startsWith(STATUS_TOPIC_PREFIX);
}

export function statusFromTopic(topic: string): ProjectStatus | null {
  const normalized = topic.trim().toLowerCase();
  if (!normalized.startsWith(STATUS_TOPIC_PREFIX)) return null;
  const candidate = normalized.slice(STATUS_TOPIC_PREFIX.length);
  return isProjectStatus(candidate) ? candidate : null;
}

/**
 * 检测手动状态。若数据异常出现多个合法 status-* 标签，
 * 按 IDEA → ACTIVE → PAUSED → DONE 的固定顺序取第一个，保证结果确定。
 */
export function detectManualStatus(topics: readonly string[]): ProjectStatus | null {
  for (const status of STATUS_ORDER) {
    if (topics.some((topic) => statusFromTopic(topic) === status)) return status;
  }
  return null;
}

/**
 * 生成更新后的 Topics：
 * - 移除全部旧 status-* 标签
 * - 保留其他标签（去重、保持原顺序）
 * - target 非空时追加新的 status-<target>
 */
export function applyStatusTopic(topics: readonly string[], target: ProjectStatus | null): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const topic of topics) {
    if (isStatusTopic(topic)) continue;
    const key = topic.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(topic);
  }

  if (target) {
    const topic = STATUS_META[target].topic;
    if (!seen.has(topic.toLowerCase())) result.push(topic);
  }

  return result;
}

export function isStaleProject(project: Pick<Project, 'status' | 'daysSinceLastCommit'>): boolean {
  return (
    project.status === 'active' &&
    project.daysSinceLastCommit !== null &&
    project.daysSinceLastCommit > 14
  );
}

export interface AutoStatusInput {
  archived: boolean;
  empty: boolean;
  totalCommits: number;
  /** 提交记录是否成功读取；读取失败时不贸然套用「提交数 <= 2」规则 */
  commitsKnown?: boolean;
  daysSinceCreation: number | null;
  daysSinceLastCommit: number | null;
  todo: Pick<TodoInfo, 'completed' | 'total'> | null;
}

/**
 * 自动识别规则（按优先级从上到下）：
 * 1. 仓库已归档 -> done
 * 2. 检测到 Todo 且总任务数 > 0、完成率 100% -> done
 * 3. 仓库为空，或总提交数 <= 2 且创建时间在 30 天内 -> idea
 * 4. 最近一次提交距今 <= 14 天 -> active
 * 5. 最近一次提交距今 > 14 天 -> paused
 */
export function computeAutoStatus(input: AutoStatusInput): ProjectStatus {
  const {
    archived,
    empty,
    totalCommits,
    commitsKnown = true,
    daysSinceCreation,
    daysSinceLastCommit,
    todo,
  } = input;

  if (archived) return 'done';

  if (todo && todo.total > 0 && todo.completed >= todo.total) return 'done';

  const createdWithin30Days = daysSinceCreation !== null && daysSinceCreation <= 30;
  if (empty || (commitsKnown && totalCommits <= 2 && createdWithin30Days)) return 'idea';

  if (daysSinceLastCommit !== null && daysSinceLastCommit <= 14) return 'active';

  return 'paused';
}

/**
 * 应用一次状态变更（target 为 null 表示恢复自动识别），
 * 同步更新 topics 与模板总结。前端乐观更新与后端写回共用此函数。
 */
export function applyStatusChange(project: Project, target: ProjectStatus | null): Project {
  const status = target ?? project.autoStatus;

  return {
    ...project,
    manual: target !== null,
    manualStatus: target,
    status,
    topics: applyStatusTopic(project.topics, target),
    summary: buildSummary({
      status,
      daysSinceLastCommit: project.daysSinceLastCommit,
      commitsLast7d: project.commitsLast7d,
      commitsLast30d: project.commitsLast30d,
      lastCommitMessage: project.lastCommitMessage,
      todo: project.todo,
      totalCommits: project.totalCommits,
      lastCommitDate: project.lastCommitDate,
    }),
  };
}
