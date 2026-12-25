import { generateProjectSummary } from './summary-template';
import {
  PROJECT_STATUSES,
  type Project,
  type ProjectStatus,
  type TodoInfo,
} from './types';

export const STATUS_ORDER: readonly ProjectStatus[] = PROJECT_STATUSES;

export interface StatusMeta {
  label: string;
  english: string;
  description: string;
}

export const STATUS_META: Record<ProjectStatus, StatusMeta> = {
  idea: {
    label: '立项',
    english: 'IDEA',
    description: '想法与初始化阶段',
  },
  active: {
    label: '进行中',
    english: 'ACTIVE',
    description: '正在推进的项目',
  },
  paused: {
    label: '搁置',
    english: 'PAUSED',
    description: '暂时停下，等待重启',
  },
  done: {
    label: '已完结',
    english: 'DONE',
    description: '告一段落或已归档',
  },
};

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

/** 仅用于隐藏仓库上可能遗留的历史 status-* 标签，不参与状态判定或写回 */
export function isStatusTopic(topic: string): boolean {
  return topic.trim().toLowerCase().startsWith('status-');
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
 * 自动识别规则（无工作台手动标记时，按优先级从上到下严格匹配）：
 * 1. 仓库已归档，或检测到 Todo 且总任务数 > 0、完成率 100% -> done
 * 2. 仓库为空，或总提交数 <= 2 且创建时间在 30 天内 -> idea
 * 3. 未完结，且最近一次提交距今 <= 7 天 -> active
 * 4. 未完结，且最近一次提交距今 > 7 天（含无提交记录）-> paused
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

  if (archived || (todo && todo.total > 0 && todo.completed >= todo.total)) return 'done';

  const createdWithin30Days = daysSinceCreation !== null && daysSinceCreation <= 30;
  if (empty || (commitsKnown && totalCommits <= 2 && createdWithin30Days)) return 'idea';

  if (daysSinceLastCommit !== null && daysSinceLastCommit <= 7) return 'active';

  return 'paused';
}

/**
 * 应用一次状态变更（target 为 null 表示恢复自动识别），
 * 同步更新模板总结。前端乐观更新与后端保存共用此函数。
 * 仅修改工作台内的状态字段，绝不改动仓库 topics（工作台对仓库只读）。
 */
export function applyStatusChange(project: Project, target: ProjectStatus | null): Project {
  const status = target ?? project.autoStatus;

  return {
    ...project,
    manual: target !== null,
    manualStatus: target,
    status,
    summary: generateProjectSummary({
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
