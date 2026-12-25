'use client';

import { ChevronRight, Clock3, ExternalLink } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { LanguageLabel, ModeBadge, StaleBadge } from '@/components/badges';
import { StatusPill } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { isStaleProject } from '@/lib/status';
import type { Project, TodoInfo } from '@/lib/types';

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
      aria-label={`在 Gitea 中打开 ${project.fullName}`}
      title="在 Gitea 中打开仓库"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
    >
      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
    </a>
  );
}

function ListRow({
  project,
  now,
  onSelect,
}: {
  project: Project;
  now: number;
  onSelect: (project: Project) => void;
}) {
  const stale = isStaleProject(project);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(project);
    }
  }

  const commitTitle = project.lastCommitAt
    ? `最后提交：${formatDateTime(project.lastCommitAt)}`
    : '暂无提交记录';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`查看 ${project.fullName} 详情`}
      onClick={() => onSelect(project)}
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
              {stale && <StaleBadge />}
            </div>
            <h3
              className="mt-2.5 truncate text-[14px] font-semibold tracking-[-0.01em] text-text"
              title={project.fullName}
            >
              {project.name}
            </h3>
          </div>
          <ExternalLinkButton project={project} />
        </div>

        <p className="mt-2 line-clamp-2 text-[12.5px] leading-[1.65] text-muted" title={project.summary}>
          {project.summary}
        </p>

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
          <div className="flex min-w-0 items-center gap-1.5">
            <h3
              className="truncate text-[13.5px] font-semibold tracking-[-0.008em] text-text"
              title={project.fullName}
            >
              {project.name}
            </h3>
            <ModeBadge manual={project.manual} />
            {stale && <StaleBadge />}
          </div>
          <p className="mt-1 line-clamp-1 text-[12px] leading-5 text-muted" title={project.summary}>
            {project.summary}
          </p>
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
  projects: Project[];
  now: number;
  onSelect: (project: Project) => void;
}

export function ListView({ projects, now, onSelect }: ListViewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface shadow-card">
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

      {projects.map((project) => (
        <ListRow key={project.fullName} project={project} now={now} onSelect={onSelect} />
      ))}
    </div>
  );
}
