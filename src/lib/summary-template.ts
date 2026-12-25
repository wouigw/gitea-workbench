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
 * 结构：活跃度片段 +（可选）Todo 进度片段 + 最新动态片段。
 */
export function buildSummary(input: SummaryInput): string {
  const activity = buildActivityClause(input);
  const todo = buildTodoClause(input.todo);
  const dynamic = buildLatestClause(input.lastCommitMessage);
  return `${activity}${todo}${dynamic}`;
}

function buildActivityClause(input: SummaryInput): string {
  const {
    status,
    daysSinceLastCommit: days,
    commitsLast7d,
    commitsLast30d,
    totalCommits,
    lastCommitDate,
  } = input;

  if (status === 'done') {
    return lastCommitDate ? `项目已完结，最后更新于 ${lastCommitDate}` : '项目已完结，暂无提交记录';
  }

  if (status === 'idea') {
    return totalCommits > 0
      ? `处于立项/初始化阶段，累计 ${totalCommits} 次提交`
      : '处于立项/初始化阶段，尚无提交记录';
  }

  if (status === 'paused') {
    if (days === null) return '项目已搁置，暂无提交记录';
    if (days === 0) return '已搁置，最近一次提交在今日';
    return `已搁置 ${days} 天`;
  }

  // status === 'active'
  if (days === null) {
    return totalCommits > 0 ? '最近暂无提交记录，等待下一次更新' : '尚无提交记录，等待首次提交';
  }

  if (days > 14) {
    return `已连续 ${days} 天未提交（注意吃灰预警）`;
  }

  if (days === 0) {
    const base = '今日刚有更新';
    return commitsLast7d >= 5 ? `${base}，近 7 天高频提交 ${commitsLast7d} 次` : base;
  }

  if (days <= 3) {
    const base = `${days} 天前有提交，开发节奏紧凑`;
    return commitsLast7d >= 5 ? `${base}，近 7 天高频提交 ${commitsLast7d} 次` : base;
  }

  if (commitsLast7d >= 5) {
    return `近 7 天高频提交 ${commitsLast7d} 次`;
  }

  if (commitsLast30d > 0) {
    return `${days} 天前有提交，近 30 天累计 ${commitsLast30d} 次提交`;
  }

  return `${days} 天前有提交，近期节奏放缓`;
}

function buildTodoClause(todo: SummaryInput['todo']): string {
  if (!todo || todo.total <= 0) return '';

  const { completed, total, progress } = todo;

  if (completed >= total) {
    return `，清单任务已全部完成 (${completed}/${total})`;
  }

  if (progress >= 70) {
    return `，Todo 进度已达 ${progress}% (${completed}/${total})，接近收尾`;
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
