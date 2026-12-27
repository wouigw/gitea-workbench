'use client';

import { useDraggable } from '@dnd-kit/core';
import { Clock3, ExternalLink } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { LanguageLabel, ModeBadge } from '@/components/badges';
import { ProjectDisplayName } from '@/components/project-name';
import { PlatformBadges, RepoRelationBadge } from '@/components/repo-group-badges';
import { TodoProgress } from '@/components/todo-progress';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import type { RepoGroup } from '@/lib/project-groups';

interface CardBodyProps {
  group: RepoGroup;
  now: number;
  overlay?: boolean;
}

function CardBody({ group, now, overlay = false }: CardBodyProps) {
  const project = group.primary;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <ProjectDisplayName project={project} titleClassName="pt-0.5 text-[14px] leading-5" />
        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="flex flex-wrap justify-end gap-1">
            <ModeBadge manual={project.manual} />
          </div>
          <PlatformBadges group={group} />
        </div>
      </div>

      {group.members.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <RepoRelationBadge group={group} />
        </div>
      )}

      {group.differences.length > 0 && (
        <p
          className="mt-1.5 line-clamp-1 text-[10.5px] leading-4 text-warning"
          title={`各平台差异：${group.differences.join('；')}`}
        >
          差异：{group.differences.join('、')}
        </p>
      )}

      <p
        className="mt-2.5 line-clamp-2 text-[12.5px] leading-[1.65] text-muted"
        title={project.summary}
      >
        {project.summary}
      </p>

      {project.todo && <TodoProgress todo={project.todo} className="mt-3" />}

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <LanguageLabel language={project.language} />
          <span className="h-3 w-px shrink-0 bg-border" aria-hidden />
          <span
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] text-faint"
            title={
              project.lastCommitAt
                ? `最后提交：${formatDateTime(project.lastCommitAt)}`
                : '暂无提交记录'
            }
          >
            <Clock3 className="h-3 w-3" strokeWidth={1.9} aria-hidden />
            {project.lastCommitAt ? formatRelativeTime(project.lastCommitAt, now) : '暂无提交'}
          </span>
        </div>

        <a
          href={project.htmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={overlay ? -1 : undefined}
          aria-label={`在 ${project.instanceLabel} 中打开 ${project.fullName}`}
          title={`在 ${project.instanceLabel} 中打开仓库`}
          onClick={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          className="-mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
        >
          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
        </a>
      </div>
    </>
  );
}

/** 拖拽浮层使用的静态卡片 */
export function ProjectCardOverlay({ group, now }: { group: RepoGroup; now: number }) {
  return (
    <div className="pointer-events-none rounded-xl border border-accent/35 bg-surface-2 p-3.5 shadow-overlay">
      <CardBody group={group} now={now} overlay />
    </div>
  );
}

interface DraggableProjectCardProps {
  group: RepoGroup;
  now: number;
  disabled?: boolean;
  onOpen: (group: RepoGroup) => void;
}

export function DraggableProjectCard({
  group,
  now,
  disabled = false,
  onOpen,
}: DraggableProjectCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `group:${group.key}`,
    data: { type: 'group', group },
    disabled,
  });

  function handleClick(event: MouseEvent<HTMLElement>) {
    // 避免拖拽结束后浏览器补发的 click 误触详情抽屉
    if (isDragging) return;
    event.stopPropagation();
    onOpen(group);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(group);
    }
  }

  const platformCount = group.members.length;

  return (
    <article
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={`查看 ${group.name} 详情${platformCount > 1 ? `（${platformCount} 个平台）` : ''}${disabled ? '' : '，可拖拽调整状态'}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        'group relative select-none rounded-xl border border-border bg-surface-2 p-3.5 shadow-card transition-[border-color,box-shadow,opacity,transform] duration-200',
        disabled ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing',
        isDragging
          ? 'opacity-30'
          : 'hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_16px_36px_-22px_rgb(0_0_0/0.55)]',
      )}
    >
      <CardBody group={group} now={now} />
    </article>
  );
}
