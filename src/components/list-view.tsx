'use client';

import { ChevronRight, Clock3, ExternalLink } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { LanguageLabel, ModeBadge } from '@/components/badges';
import { ProjectDisplayName } from '@/components/project-name';
import { PlatformBadges, RepoRelationBadge } from '@/components/repo-group-badges';
import { StatusPill, StatusDot } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import type { RepoGroup } from '@/lib/project-groups';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import type { Project, ProjectStatus, TodoInfo } from '@/lib/types';

export type ListStatusFilter = ProjectStatus | 'all';

const LIST_GRID =
  'lg:grid lg:grid-cols-[104px_minmax(0,1fr)_108px_96px_92px_56px] lg:items-center lg:gap-4';

function MiniTodo({ todo }: { todo: TodoInfo }) {
  const complete = todo.completed >= todo.total;
  return (
    <div
      className="w-[92px]"
      title={`Todo 完成 ${todo.completed}/${todo.total}（${todo.progress}%）`}
    >
      <div className="flex items-center justify-between font-mono text-[10px] leading-none tabular-nums text-faint">
        <span className="text-muted">
          {todo.completed}/{todo.total}
        </span>
        <span>{todo.progress}%</span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
        <div
          className={cn('h-full rounded-full', complete ? 'bg-st-done' : 'bg-accent')}
          style={{ width: `${Math.min(100, Math.max(0, todo.progress))}%` }}
        />
      </div>
    </div>
  );
}

function ExternalLinkButton({ project }: { project: Project }) {
  return (
    <a
      href={project.htmlUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`在 ${project.instanceLabel} 中打开 ${project.fullName}`}
      title={`在 ${project.instanceLabel} 中打开仓库`}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
    >
      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
    </a>
  );
}

function ListRow({
  group,
  now,
  onSelect,
}: {
  group: RepoGroup;
  now: number;
  onSelect: (group: RepoGroup) => void;
}) {
  const project = group.primary;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(group);
    }
  }

  const commitTitle = project.lastCommitAt
    ? `最后提交：${formatDateTime(project.lastCommitAt)}`
    : '暂无提交记录';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`查看 ${group.name} 详情${group.members.length > 1 ? `（${group.members.length} 个平台）` : ''}`}
      onClick={() => onSelect(group)}
      onKeyDown={handleKeyDown}
      className="group relative cursor-pointer border-b border-border/70 transition-colors last:border-b-0 hover:bg-surface-2/65"
    >
      {/* 移动端 / 平板：卡片式行 */}
      <div className="p-4 lg:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill status={project.status} />
              <ModeBadge manual={project.manual} />
              <RepoRelationBadge group={group} />
            </div>
            <div className="mt-2.5">
              <ProjectDisplayName project={project} titleClassName="text-[14px] leading-5" />
            </div>
            <PlatformBadges group={group} className="mt-2 justify-start" />
          </div>
          <ExternalLinkButton project={project} />
        </div>

        <p className="mt-2 line-clamp-2 text-[12.5px] leading-[1.65] text-muted" title={project.summary}>
          {project.summary}
        </p>
        {group.differences.length > 0 && (
          <p
            className="mt-1 line-clamp-1 text-[10.5px] leading-4 text-warning"
            title={`各平台差异：${group.differences.join('；')}`}
          >
            差异：{group.differences.join('、')}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <LanguageLabel language={project.language} />
            <span className="h-3 w-px bg-border" aria-hidden />
            <span
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] text-faint"
              title={commitTitle}
            >
              <Clock3 className="h-3 w-3" strokeWidth={1.9} aria-hidden />
              {project.lastCommitAt ? formatRelativeTime(project.lastCommitAt, now) : '暂无提交'}
            </span>
          </div>
          {project.todo && <MiniTodo todo={project.todo} />}
        </div>
      </div>

      {/* 桌面端：表格行 */}
      <div className={cn('hidden px-5 py-3.5', LIST_GRID)}>
        <div>
          <StatusPill status={project.status} />
        </div>

        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <ProjectDisplayName project={project} titleClassName="text-[13.5px] leading-5" />
            <ModeBadge manual={project.manual} className="mt-0.5" />
            <RepoRelationBadge group={group} className="mt-0.5" />
            <PlatformBadges group={group} className="mt-0.5 justify-start" />
          </div>
          <p className="mt-1 line-clamp-1 text-[12px] leading-5 text-muted" title={project.summary}>
            {project.summary}
          </p>
          {group.differences.length > 0 && (
            <p
              className="mt-0.5 line-clamp-1 text-[10.5px] leading-4 text-warning"
              title={`各平台差异：${group.differences.join('；')}`}
            >
              差异：{group.differences.join('、')}
            </p>
          )}
        </div>

        <div>
          {project.todo ? (
            <MiniTodo todo={project.todo} />
          ) : (
            <span className="font-mono text-[11px] text-faint" aria-label="未检测到 Todo">
              —
            </span>
          )}
        </div>

        <LanguageLabel language={project.language} />

        <span
          className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] text-muted"
          title={commitTitle}
        >
          <Clock3 className="h-3.5 w-3.5 text-faint" strokeWidth={1.8} aria-hidden />
          {project.lastCommitAt ? formatRelativeTime(project.lastCommitAt, now) : '暂无提交'}
        </span>

        <div className="flex items-center justify-end gap-0.5">
          <ExternalLinkButton project={project} />
          <ChevronRight
            className="h-4 w-4 text-faint transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-muted"
            strokeWidth={1.8}
            aria-hidden
          />
        </div>
      </div>
    </div>
  );
}

interface ListViewProps {
  groups: RepoGroup[];
  now: number;
  statusFilter: ListStatusFilter;
  onStatusFilterChange: (value: ListStatusFilter) => void;
  statusCounts: Record<ProjectStatus, number>;
  hiddenStatuses: ReadonlySet<ProjectStatus>;
  onSelect: (group: RepoGroup) => void;
}

export function ListView({
  groups,
  now,
  statusFilter,
  onStatusFilterChange,
  statusCounts,
  hiddenStatuses,
  onSelect,
}: ListViewProps) {
  const visibleStatuses = STATUS_ORDER.filter((status) => !hiddenStatuses.has(status));
  const totalVisible = visibleStatuses.reduce((sum, status) => sum + statusCounts[status], 0);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
      <div
        className="flex flex-wrap items-center gap-1 border-b border-border bg-surface-2/50 px-4 py-2.5 sm:px-5"
        role="group"
        aria-label="按状态筛选项目"
      >
        <button
          type="button"
          aria-pressed={statusFilter === 'all'}
          onClick={() => onStatusFilterChange('all')}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-medium transition-colors',
            statusFilter === 'all'
              ? 'bg-surface-3 text-text shadow-[inset_0_0_0_1px_rgb(var(--border-strong))]'
              : 'text-muted hover:bg-surface-2 hover:text-text',
          )}
        >
          全部状态
          <span className="font-mono text-[10px] tabular-nums text-faint">{totalVisible}</span>
        </button>

        {visibleStatuses.map((status) => {
          const active = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => onStatusFilterChange(status)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-medium transition-colors',
                active
                  ? 'bg-surface-3 text-text shadow-[inset_0_0_0_1px_rgb(var(--border-strong))]'
                  : 'text-muted hover:bg-surface-2 hover:text-text',
              )}
            >
              <StatusDot status={status} />
              {STATUS_META[status].label}
              <span className="font-mono text-[10px] tabular-nums text-faint">
                {statusCounts[status]}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className={cn(
          'hidden border-b border-border bg-surface-2/70 px-5 py-2.5',
          LIST_GRID,
        )}
      >
        <span className="eyebrow">Status</span>
        <span className="eyebrow">项目 / 近况总结</span>
        <span className="eyebrow">Todo</span>
        <span className="eyebrow">语言</span>
        <span className="eyebrow">最近提交</span>
        <span className="eyebrow text-right">操作</span>
      </div>

      {groups.length === 0 ? (
        <div className="px-5 py-12 text-center text-[12.5px] text-faint">
          当前筛选状态下没有项目
        </div>
      ) : (
        groups.map((group) => (
          <ListRow key={group.key} group={group} now={now} onSelect={onSelect} />
        ))
      )}
    </div>
  );
}
