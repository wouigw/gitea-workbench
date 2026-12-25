'use client';

import { cn } from '@/lib/cn';
import { STATUS_META } from '@/lib/status';
import type { ProjectStatus } from '@/lib/types';

export const STATUS_STYLES: Record<
  ProjectStatus,
  { dot: string; pill: string; text: string; bar: string }
> = {
  idea: {
    dot: 'bg-st-idea',
    pill: 'border-st-idea/25 bg-st-idea/10 text-st-idea',
    text: 'text-st-idea',
    bar: 'bg-st-idea',
  },
  active: {
    dot: 'bg-st-active',
    pill: 'border-st-active/25 bg-st-active/10 text-st-active',
    text: 'text-st-active',
    bar: 'bg-st-active',
  },
  paused: {
    dot: 'bg-st-paused',
    pill: 'border-st-paused/25 bg-st-paused/10 text-st-paused',
    text: 'text-st-paused',
    bar: 'bg-st-paused',
  },
  done: {
    dot: 'bg-st-done',
    pill: 'border-st-done/25 bg-st-done/10 text-st-done',
    text: 'text-st-done',
    bar: 'bg-st-done',
  },
};

export function StatusDot({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  return (
    <span
      className={cn('inline-block h-2 w-2 shrink-0 rounded-full', STATUS_STYLES[status].dot, className)}
      aria-hidden
    />
  );
}

export function StatusPill({
  status,
  className,
}: {
  status: ProjectStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium leading-none',
        STATUS_STYLES[status].pill,
        className,
      )}
    >
      <StatusDot status={status} className="h-1.5 w-1.5" />
      {STATUS_META[status].label}
    </span>
  );
}
