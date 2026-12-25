'use client';

import {
  closestCorners,
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { EyeOff, Inbox, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DraggableProjectCard, ProjectCardOverlay } from '@/components/project-card';
import { StatusDot } from '@/components/status-pill';
import { cn } from '@/lib/cn';
import { STATUS_META, STATUS_ORDER } from '@/lib/status';
import type { Project, ProjectStatus } from '@/lib/types';

interface KanbanColumnProps {
  status: ProjectStatus;
  projects: Project[];
  now: number;
  globalDisabled: boolean;
  pending: ReadonlySet<string>;
  onOpen: (project: Project) => void;
  onHide: (status: ProjectStatus) => void;
}

function KanbanColumn({
  status,
  projects,
  now,
  globalDisabled,
  pending,
  onOpen,
  onHide,
}: KanbanColumnProps) {
  const meta = STATUS_META[status];
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${status}`,
    data: { type: 'column', status },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${meta.label}列，${projects.length} 个项目`}
      className={cn(
        'flex min-h-[300px] snap-start flex-col rounded-2xl border p-2.5 transition-[border-color,background-color,box-shadow] duration-150 sm:min-h-[440px]',
        isOver
          ? 'border-accent/60 bg-accent/[0.055] shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.22)]'
          : 'border-border/75 bg-surface/55',
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1.5 pb-3 pt-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <StatusDot status={status} />
          <h2 className="whitespace-nowrap text-[13px] font-semibold tracking-[-0.005em] text-text">
            {meta.label}
          </h2>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">
            {meta.english}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-surface-3 px-1.5 font-mono text-[10.5px] tabular-nums text-muted">
            {projects.length}
          </span>
          <button
            type="button"
            onClick={() => onHide(status)}
            title={`隐藏「${meta.label}」状态的项目`}
            aria-label={`隐藏「${meta.label}」状态的项目`}
            className="inline-flex h-5 w-5 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
          >
            <EyeOff className="h-3 w-3" strokeWidth={1.9} aria-hidden />
          </button>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-2.5">
        {projects.map((project) => (
          <DraggableProjectCard
            key={project.fullName}
            project={project}
            now={now}
            disabled={globalDisabled || pending.has(project.fullName)}
            onOpen={onOpen}
          />
        ))}

        {projects.length === 0 && (
          <div
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-10 text-center transition-colors',
              isOver
                ? 'border-accent/60 bg-accent/[0.04] text-accent'
                : 'border-border/90 text-faint',
            )}
          >
            <Inbox className="h-4 w-4 opacity-70" strokeWidth={1.8} aria-hidden />
            <div>
              <p className="text-[11.5px] font-medium">
                {isOver ? `松开以移至「${meta.label}」` : '暂无项目'}
              </p>
              {!isOver && <p className="mt-1 text-[10.5px] text-faint">拖拽卡片到此处</p>}
            </div>
          </div>
        )}

        {projects.length > 0 && isOver && (
          <div className="flex h-11 items-center justify-center rounded-xl border border-dashed border-accent/55 bg-accent/[0.04] text-[11.5px] font-medium text-accent">
            松开以移至「{meta.label}」
          </div>
        )}
      </div>
    </section>
  );
}

const GRID_COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

const BOARD_MIN_WIDTH: Record<number, string> = {
  1: 'min-w-[280px]',
  2: 'min-w-[560px]',
  3: 'min-w-[840px]',
  4: 'min-w-[1120px]',
};

interface KanbanBoardProps {
  projects: Project[];
  now: number;
  /** 同步进行中时禁止拖拽 */
  globalDisabled: boolean;
  pending: ReadonlySet<string>;
  hiddenStatuses: ReadonlySet<ProjectStatus>;
  onSelect: (project: Project) => void;
  onStatusChange: (project: Project, status: ProjectStatus) => void;
  onHideStatus: (status: ProjectStatus) => void;
  onShowAllStatuses: () => void;
}

export function KanbanBoard({
  projects,
  now,
  globalDisabled,
  pending,
  hiddenStatuses,
  onSelect,
  onStatusChange,
  onHideStatus,
  onShowAllStatuses,
}: KanbanBoardProps) {
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [dragWidth, setDragWidth] = useState(320);
  const [mounted, setMounted] = useState(false);
  const lastDragEndRef = useRef(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  );

  const collisionDetection = useCallback<CollisionDetection>((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    return closestCorners(args);
  }, []);

  const visibleStatuses = useMemo(
    () => STATUS_ORDER.filter((status) => !hiddenStatuses.has(status)),
    [hiddenStatuses],
  );

  const grouped = useMemo(() => {
    const result: Record<ProjectStatus, Project[]> = {
      idea: [],
      active: [],
      paused: [],
      done: [],
    };
    for (const project of projects) result[project.status].push(project);
    return result;
  }, [projects]);

  const handleOpen = useCallback(
    (project: Project) => {
      // 拖拽结束后的短暂窗口内忽略 click，避免误开抽屉
      if (Date.now() - lastDragEndRef.current < 300) return;
      onSelect(project);
    },
    [onSelect],
  );

  function handleDragStart(event: DragStartEvent) {
    const project = event.active.data.current?.project as Project | undefined;
    if (!project) return;
    lastDragEndRef.current = 0;
    setActiveProject(project);
    const width = event.active.rect.current.initial?.width;
    setDragWidth(typeof width === 'number' && width > 0 ? width : 320);
  }

  function finishDrag() {
    lastDragEndRef.current = Date.now();
    setActiveProject(null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const project = event.active.data.current?.project as Project | undefined;
    const target = event.over?.data.current?.status as ProjectStatus | undefined;
    finishDrag();

    if (!project || !target || target === project.status) return;
    if (globalDisabled || pending.has(project.fullName)) return;
    onStatusChange(project, target);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={finishDrag}
    >
      {visibleStatuses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/45 px-5 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-faint">
            <EyeOff className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          </div>
          <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-text">
            所有状态已隐藏
          </h2>
          <p className="mt-2 max-w-sm text-[12.5px] leading-6 text-muted">
            点击上方状态按钮或下方按钮，即可重新显示对应状态的项目。
          </p>
          <button
            type="button"
            onClick={onShowAllStatuses}
            className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-[12.5px] font-medium text-text transition-colors hover:border-accent/40"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            全部显示
          </button>
        </div>
      ) : (
        <>
          <p className="mb-2.5 text-[11px] leading-4 text-faint xl:hidden">
            左右滚动浏览 {visibleStatuses.length} 列 · 移动端长按卡片拖拽调整状态
          </p>

          <div className="kanban-scroll -mx-4 snap-x snap-proximity overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0 xl:overflow-x-visible">
            <div
              className={cn(
                'grid snap-start gap-3 sm:gap-4 xl:min-w-0',
                GRID_COLS[visibleStatuses.length],
                BOARD_MIN_WIDTH[visibleStatuses.length],
              )}
            >
              {visibleStatuses.map((status) => (
                <KanbanColumn
                  key={status}
                  status={status}
                  projects={grouped[status]}
                  now={now}
                  globalDisabled={globalDisabled}
                  pending={pending}
                  onOpen={handleOpen}
                  onHide={onHideStatus}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {mounted &&
        createPortal(
          <DragOverlay
            zIndex={1000}
            dropAnimation={{
              duration: 180,
              easing: 'cubic-bezier(0.2, 0, 0, 1)',
            }}
          >
            {activeProject ? (
              <div style={{ width: dragWidth }} className="rotate-[1.4deg]">
                <ProjectCardOverlay project={activeProject} now={now} />
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        )}
    </DndContext>
  );
}
