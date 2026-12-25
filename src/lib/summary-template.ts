import type { ProjectStatus, TodoInfo } from './types';

export interface SummaryInput {
  status: ProjectStatus;
  daysSinceLastCommit: number | null;
  commitsLast7d: number;
  commitsLast30d: number;
  lastCommitMessage: string | null;
  todo: Pick<TodoInfo, 'completed' | 'total' | 'progress'> | null;
  totalCommits: number;
  lastCommitDate: string | null;
}

const DEFAULT_MAX_MESSAGE_LENGTH = 30;

/**
 * 纯确定性模板引擎：不调用任何 LLM / 外部服务，相同输入永远得到相同输出。
 * 结构：活跃度片段 +（可选）Todo 片段 + 最新动态片段。
 */
export function generateProjectSummary(input: SummaryInput): string {
  const activity = buildActivityClause(input);
  const todo = buildTodoClause(input.todo);
  const dynamic = buildLatestClause(input.lastCommitMessage);
  return `${activity}${todo}${dynamic}`;
}

/** 兼容旧调用名，指向同一确定性实现 */
export const buildSummary = generateProjectSummary;

function buildActivityClause(input: SummaryInput): string {
  const {
    status,
    daysSinceLastCommit: days,
    commitsLast7d,
    totalCommits,
    lastCommitDate,
  } = input;

  if (status === 'done') {
    return lastCommitDate ? `项目已完结，最后更新于 ${lastCommitDate}` : '项目已完结，暂无提交记录';
  }

  if (status === 'idea') {
    return totalCommits > 0
      ? `处于立项阶段，累计 ${totalCommits} 次提交`
      : '处于立项阶段，尚无提交记录';
  }

  if (status === 'paused') {
    if (days === null) return '项目已搁置，暂无提交记录';
    if (days === 0) return '已搁置，最近一次提交在今日';
    return `已搁置 ${days} 天`;
  }

  // status === 'active'：7 天内有提交即视为进行中
  if (days === null) {
    return totalCommits > 0 ? '最近暂无提交记录，等待下一次更新' : '尚无提交记录，等待首次提交';
  }

  if (days === 0) {
    return commitsLast7d >= 5
      ? `今日刚有更新，近 7 天共提交 ${commitsLast7d} 次`
      : '今日刚有更新';
  }

  return `${days} 天前有提交，近 7 天共提交 ${commitsLast7d} 次`;
}

function buildTodoClause(todo: SummaryInput['todo']): string {
  if (!todo || todo.total <= 0) return '';

  const { completed, total, progress } = todo;

  if (completed >= total) {
    return '，清单任务已全部完成';
  }

  if (completed > 0) {
    return `，Todo 已完成 ${completed}/${total} (${progress}%)`;
  }

  return `，共有 ${total} 项待办尚未勾选`;
}

function buildLatestClause(lastCommitMessage: string | null): string {
  const shortMessage = truncateCommitMessage(lastCommitMessage, DEFAULT_MAX_MESSAGE_LENGTH);
  if (!shortMessage) return '；暂无提交动态。';
  return `；最新动态：「${shortMessage}」。`;
}

/**
 * 去除换行与连续空白，并按 Unicode 字符数截断。
 * 返回值（含省略号）最多 maxLength 个字符。
 */
export function truncateCommitMessage(
  message: string | null | undefined,
  maxLength: number = DEFAULT_MAX_MESSAGE_LENGTH,
): string | null {
  if (!message) return null;
  const normalized = message.replace(/\s+/g, ' ').trim();
  if (!normalized) return null;

  const chars = Array.from(normalized);
  if (chars.length <= maxLength) return normalized;

  if (maxLength <= 1) return '…'.slice(0, Math.max(0, maxLength));
  const head = chars.slice(0, maxLength - 1).join('').trimEnd();
  return `${head}…`;
}
