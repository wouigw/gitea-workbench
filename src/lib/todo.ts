import type { TodoInfo, TodoItem, TodoSource } from './types';

/** 约定的 Markdown 任务列表语法（与需求一致） */
export const TASK_PATTERN = /^[\s]*[-*]\s+\[([ xX])\]\s+(.+)$/gm;

export const MAX_TODO_ITEMS = 20;

/**
 * 解析 Markdown 中的任务列表，只读统计并保留前 20 条原始任务文本。
 * 找不到任何复选框时返回 null，以便前端隐藏进度条。
 */
export function parseTodoMarkdown(
  markdown: string | null | undefined,
  source: TodoSource,
): TodoInfo | null {
  if (!markdown) return null;

  // 统一换行符，避免 CRLF 把 \r 带进任务文本
  const normalized = markdown.replace(/\r\n?/g, '\n');
  const pattern = new RegExp(TASK_PATTERN.source, TASK_PATTERN.flags);

  const items: TodoItem[] = [];
  let total = 0;
  let completed = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(normalized)) !== null) {
    const text = match[2].trim();
    if (!text) continue;

    const done = match[1].toLowerCase() === 'x';
    total += 1;
    if (done) completed += 1;
    if (items.length < MAX_TODO_ITEMS) items.push({ text, done });
  }

  if (total === 0) return null;

  // 未全部完成时最多显示 99%，避免 999/1000 被四舍五入成 100% 造成误判
  const rounded = Math.round((completed / total) * 100);
  const progress = completed >= total ? 100 : Math.min(99, rounded);

  return {
    completed,
    total,
    progress,
    items,
    source,
  };
}

/**
 * 优先使用 TODO.md 中的任务；若 TODO.md 不存在或不含复选框，则回退到 README.md。
 * 两者都没有复选框时返回 null。
 */
export function resolveTodo(
  todoMarkdown: string | null | undefined,
  readmeMarkdown: string | null | undefined,
): TodoInfo | null {
  return (
    parseTodoMarkdown(todoMarkdown, 'TODO.md') ??
    parseTodoMarkdown(readmeMarkdown, 'README.md')
  );
}
