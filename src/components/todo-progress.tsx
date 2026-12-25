'use client';

import { ListChecks } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { TodoInfo } from '@/lib/types';

export function TodoProgress({
  todo,
  size = 'sm',
  className,
}: {
  todo: TodoInfo;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const complete = todo.completed >= todo.total;

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] leading-none">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <ListChecks className="h-3.5 w-3.5 text-faint" strokeWidth={1.9} aria-hidden />
          Todo
        </span>
        <span className="font-mono text-[10.5px] tabular-nums text-faint">
          <span className="text-muted">
            {todo.completed}/{todo.total}
          </span>
          <span className="ml-1.5">{todo.progress}%</span>
        </span>
      </div>
      <div
        className={cn(
          'overflow-hidden rounded-full bg-surface-3',
          size === 'sm' ? 'h-1.5' : 'h-2',
        )}
        role="progressbar"
        aria-label="Todo 完成进度"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={todo.progress}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500 ease-out',
            complete ? 'bg-st-done' : 'bg-accent',
          )}
          style={{ width: `${Math.min(100, Math.max(0, todo.progress))}%` }}
        />
      </div>
    </div>
  );
}
