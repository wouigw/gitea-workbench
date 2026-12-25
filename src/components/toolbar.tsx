'use client';

import { Columns3, Eye, EyeOff, List, RotateCcw, Search, X } from 'lucide-react';
import { StatusDot } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import type { ProjectStatus, ViewMode } from '@/lib/types';

interface ToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  hiddenStatuses: readonly ProjectStatus[];
  onToggleStatusHidden: (status: ProjectStatus) => void;
  onShowAllStatuses: () => void;
  statusCounts: Record<ProjectStatus, number>;
  view: ViewMode;
  onViewChange: (value: ViewMode) => void;
  totalCount: number;
  filteredCount: number;
}

export function Toolbar({
  query,
  onQueryChange,
  hiddenStatuses,
  onToggleStatusHidden,
  onShowAllStatuses,
  statusCounts,
  view,
  onViewChange,
  totalCount,
  filteredCount,
}: ToolbarProps) {
  const hiddenSet = new Set(hiddenStatuses);
  const hasHidden = hiddenStatuses.length > 0;

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-[230px] xl:w-[280px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
            strokeWidth={1.9}
            aria-hidden
          />
          <input
            id="project-search"
            type="text"
            role="searchbox"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.preventDefault();
                onQueryChange('');
              }
            }}
            placeholder="搜索项目名、描述或标签…"
            aria-label="搜索项目"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-10 text-[13px] text-text placeholder:text-faint transition-[border-color,box-shadow] focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/15 focus-visible:outline-none"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="清空搜索"
              title="清空搜索"
              className="absolute right-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            </button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-surface-2 px-1.5 py-1 font-mono text-[10px] leading-none text-faint sm:inline-block">
              /
            </kbd>
          )}
        </div>

        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface p-1"
          role="group"
          aria-label="显示或隐藏各状态的项目"
        >
          {STATUS_ORDER.map((status) => {
            const hidden = hiddenSet.has(status);
            return (
              <button
                key={status}
                type="button"
                aria-pressed={!hidden}
                aria-label={`${hidden ? '显示' : '隐藏'}${STATUS_META[status].label}状态的项目`}
                title={
                  hidden
                    ? `点击显示「${STATUS_META[status].label}」状态的项目`
                    : `点击隐藏「${STATUS_META[status].label}」状态的项目`
                }
                onClick={() => onToggleStatusHidden(status)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-medium transition-colors',
                  hidden
                    ? 'text-faint line-through opacity-60 hover:bg-surface-2 hover:text-muted'
                    : 'text-muted hover:bg-surface-2 hover:text-text',
                )}
              >
                <StatusDot status={status} />
                {STATUS_META[status].label}
                <span className="font-mono text-[10px] tabular-nums text-faint">
                  {statusCounts[status]}
                </span>
                {hidden ? (
                  <EyeOff className="h-3 w-3" strokeWidth={1.9} aria-hidden />
                ) : (
                  <Eye className="h-3 w-3 opacity-60" strokeWidth={1.8} aria-hidden />
                )}
              </button>
            );
          })}

          {hasHidden && (
            <button
              type="button"
              onClick={onShowAllStatuses}
              title="恢复显示全部状态的项目"
              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-border bg-surface-2 px-2 text-[11.5px] font-medium text-muted transition-colors hover:border-accent/40 hover:text-text"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.9} aria-hidden />
              全部显示
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 lg:justify-end">
        <span className="whitespace-nowrap text-[11.5px] text-faint">
          显示 <span className="font-mono text-muted">{filteredCount}</span>
          <span className="mx-1 text-border-strong">/</span>
          {totalCount}
        </span>

        <div
          className="inline-flex items-center gap-0.5 rounded-xl border border-border bg-surface p-1"
          role="group"
          aria-label="切换视图"
        >
          <button
            type="button"
            aria-pressed={view === 'board'}
            onClick={() => onViewChange('board')}
            title="看板视图"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors',
              view === 'board'
                ? 'bg-surface-3 text-text shadow-[inset_0_0_0_1px_rgb(var(--border-strong))]'
                : 'text-muted hover:bg-surface-2 hover:text-text',
            )}
          >
            <Columns3 className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
            看板
          </button>
          <button
            type="button"
            aria-pressed={view === 'list'}
            onClick={() => onViewChange('list')}
            title="列表视图"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors',
              view === 'list'
                ? 'bg-surface-3 text-text shadow-[inset_0_0_0_1px_rgb(var(--border-strong))]'
                : 'text-muted hover:bg-surface-2 hover:text-text',
            )}
          >
            <List className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
            列表
          </button>
        </div>
      </div>
    </div>
  );
}
