'use client';

import {
  FolderGit2,
  RefreshCw,
  RotateCcw,
  SearchX,
  Terminal,
  TriangleAlert,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { KanbanBoard } from '@/components/kanban-board';
import { ListView } from '@/components/list-view';
import { OverviewStats } from '@/components/overview-stats';
import { ProjectDrawer } from '@/components/project-drawer';
import { Toaster, type ToastItem, type ToastTone } from '@/components/toaster';
import { Toolbar } from '@/components/toolbar';
import { useNow } from '@/hooks/use-now';
import {
  describeError,
  fetchProjects,
  forceSync,
  toErrorInfo,
  updateProjectStatus,
} from '@/lib/client-api';
import { cn } from '@/lib/cn';
import { STATUS_META, applyStatusChange, isStaleProject } from '@/lib/status';
import type {
  Project,
  ProjectsPayload,
  ProjectStatus,
  StatusFilter,
  ViewMode,
} from '@/lib/types';

interface ErrorInfo {
  message: string;
  detail: string | null;
  code: string | null;
}

/* -------------------------------------------------------------------------- */
/* 加载骨架                                                                    */
/* -------------------------------------------------------------------------- */

function DashboardSkeleton() {
  return (
    <main
      className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8"
      aria-busy="true"
      aria-label="正在加载项目数据"
    >
      <div>
        <div className="skeleton h-2.5 w-20" />
        <div className="skeleton mt-4 h-8 w-44" />
        <div className="skeleton mt-3.5 h-3.5 w-72 max-w-full" />
      </div>

      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="skeleton h-2.5 w-16" />
                <div className="skeleton mt-3 h-3 w-14" />
              </div>
              <div className="skeleton h-8 w-8 rounded-lg" />
            </div>
            <div className="skeleton mt-5 h-8 w-12" />
            <div className="skeleton mt-3 h-3 w-28" />
          </div>
        ))}
      </div>

      <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="skeleton h-10 w-full rounded-xl sm:w-[260px]" />
          <div className="skeleton h-10 w-full rounded-xl sm:w-[360px]" />
        </div>
        <div className="skeleton h-10 w-40 rounded-xl" />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((column) => (
          <div
            key={column}
            className="rounded-2xl border border-border/75 bg-surface/55 p-2.5"
          >
            <div className="flex items-center justify-between px-1.5 py-2">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-5 w-6" />
            </div>
            <div className="mt-2 space-y-2.5">
              <div className="rounded-xl border border-border bg-surface-2 p-3.5">
                <div className="skeleton h-4 w-2/3" />
                <div className="skeleton mt-3 h-3 w-full" />
                <div className="skeleton mt-2 h-3 w-4/5" />
                <div className="mt-4 flex justify-between">
                  <div className="skeleton h-3 w-20" />
                  <div className="skeleton h-3 w-12" />
                </div>
              </div>
              {column < 2 && (
                <div className="rounded-xl border border-border bg-surface-2 p-3.5">
                  <div className="skeleton h-4 w-1/2" />
                  <div className="skeleton mt-3 h-3 w-full" />
                  <div className="skeleton mt-2 h-3 w-3/4" />
                  <div className="mt-4 flex justify-between">
                    <div className="skeleton h-3 w-20" />
                    <div className="skeleton h-3 w-12" />
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* 错误态                                                                      */
/* -------------------------------------------------------------------------- */

function ErrorState({ error, onRetry }: { error: ErrorInfo; onRetry: () => void }) {
  const notConfigured = error.code === 'NOT_CONFIGURED';
  const title =
    error.code === 'NOT_CONFIGURED'
      ? '还差一步：配置 Gitea 连接'
      : error.code === 'GITEA_AUTH'
        ? 'Gitea 鉴权失败'
        : error.code === 'GITEA_NETWORK'
          ? '无法连接 Gitea 实例'
          : error.code === 'GITEA_TIMEOUT'
            ? 'Gitea 响应超时'
            : error.code === 'GITEA_NOT_FOUND'
              ? 'Gitea 接口返回 404'
              : error.message || '暂时无法读取 Gitea 数据';

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 items-start justify-center px-4 py-12 sm:px-6 sm:py-20">
      <div className="w-full animate-rise-in rounded-2xl border border-border bg-surface p-6 text-center shadow-card sm:p-8">
        <div
          className={cn(
            'mx-auto flex h-11 w-11 items-center justify-center rounded-xl border',
            notConfigured
              ? 'border-accent/25 bg-accent/10 text-accent'
              : 'border-warning/25 bg-warning/10 text-warning',
          )}
        >
          {notConfigured ? (
            <Terminal className="h-5 w-5" strokeWidth={1.9} aria-hidden />
          ) : (
            <TriangleAlert className="h-5 w-5" strokeWidth={1.9} aria-hidden />
          )}
        </div>

        <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.025em] text-text sm:text-[22px]">
          {title}
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-[13px] leading-6 text-muted">
          {error.detail ||
            (notConfigured
              ? '请在项目根目录创建 .env 并填写 Gitea 连接信息。'
              : '请检查 Gitea 服务状态与网络连通性后重试。')}
        </p>

        {notConfigured && (
          <>
            <div className="mt-5 overflow-hidden rounded-xl border border-border bg-bg text-left">
              <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
                <span className="eyebrow">.env</span>
                <span className="text-[11px] text-faint">最小配置</span>
              </div>
              <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[11.5px] leading-6 text-muted">
                <code>
                  {'GITEA_URL=http://gitea.example.com\nGITEA_TOKEN=your_personal_access_token\nCACHE_TTL_SECONDS=300'}
                </code>
              </pre>
            </div>
            <p className="mt-3 text-left text-[11.5px] leading-5 text-faint">
              将 <span className="font-mono text-muted">.env.example</span> 复制为{' '}
              <span className="font-mono text-muted">.env</span> 并填写后重启服务。注意{' '}
              <span className="font-mono text-muted">GITEA_URL</span> 应填实例根地址，不要带
              /用户名；Docker 部署请重新执行{' '}
              <span className="font-mono text-muted">docker compose up -d</span>。
            </p>
          </>
        )}

        {error.code === 'GITEA_AUTH' && (
          <p className="mx-auto mt-4 max-w-md rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-left text-[11.5px] leading-5 text-faint">
            请确认令牌未过期，并具备 repository 读写权限；建议同时勾选 user 读取权限。
          </p>
        )}

        {error.code === 'GITEA_NOT_FOUND' && (
          <p className="mx-auto mt-4 max-w-md rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-left text-[11.5px] leading-5 text-faint">
            常见原因：GITEA_URL 填成了个人主页地址。个人主页为{' '}
            <span className="font-mono text-muted">http://host:port/用户名</span> 时，
            GITEA_URL 应填写 <span className="font-mono text-muted">http://host:port</span>。
          </p>
        )}

        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-[13px] font-semibold text-accent-fg transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
          重新加载
        </button>
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* 空状态                                                                      */
/* -------------------------------------------------------------------------- */

function EmptyRepos({ onSync, syncing }: { onSync: () => void; syncing: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/45 px-5 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-faint">
        <FolderGit2 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </div>
      <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-text">
        Gitea 中还没有仓库
      </h2>
      <p className="mt-2 max-w-sm text-[12.5px] leading-6 text-muted">
        在 Gitea 创建第一个仓库并完成首次提交后，点击「强制同步」即可在这里看到它。
      </p>
      <button
        type="button"
        onClick={onSync}
        disabled={syncing}
        className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-[12.5px] font-medium text-text transition-colors hover:border-border-strong disabled:cursor-wait disabled:opacity-60"
      >
        <RefreshCw className={cn('h-3.5 w-3.5', syncing && 'animate-spin')} strokeWidth={2} aria-hidden />
        {syncing ? '同步中…' : '强制同步'}
      </button>
    </div>
  );
}

function NoMatches({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/45 px-5 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-faint">
        <SearchX className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </div>
      <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-text">
        没有匹配的项目
      </h2>
      <p className="mt-2 max-w-sm text-[12.5px] leading-6 text-muted">
        试试更换搜索关键词，或清除当前的筛选条件。
      </p>
      <button
        type="button"
        onClick={onReset}
        className="mt-5 inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-[12.5px] font-medium text-text transition-colors hover:border-border-strong"
      >
        <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
        清除搜索与筛选
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 工作台                                                                      */
/* -------------------------------------------------------------------------- */

export function Workbench() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [view, setView] = useState<ViewMode>('board');
  const [selectedFullName, setSelectedFullName] = useState<string | null>(null);

  const [pendingList, setPendingList] = useState<string[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const syncingRef = useRef(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);

  const now = useNow(30_000);
  const pending = useMemo(() => new Set(pendingList), [pendingList]);

  const pushToast = useCallback((tone: ToastTone, message: string) => {
    const id = (toastIdRef.current += 1);
    setToasts((previous) => [...previous.slice(-3), { id, tone, message }]);
    window.setTimeout(
      () => {
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      },
      tone === 'error' ? 6500 : 3800,
    );
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const handleOpenDrawer = useCallback((project: Project) => {
    setSelectedFullName(project.fullName);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedFullName(null);
  }, []);

  const loadInitial = useCallback(async (isCancelled?: () => boolean) => {
    setInitialLoading(true);
    try {
      const payload: ProjectsPayload = await fetchProjects();
      if (isCancelled?.()) return;
      setProjects(payload.projects);
      setSyncedAt(payload.syncedAt);
      setError(null);
    } catch (caught) {
      if (isCancelled?.()) return;
      setError(toErrorInfo(caught));
    } finally {
      if (!isCancelled?.()) setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadInitial(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadInitial]);

  // 仓库在同步后消失时，关闭对应的详情抽屉
  useEffect(() => {
    if (selectedFullName && !projects.some((project) => project.fullName === selectedFullName)) {
      setSelectedFullName(null);
    }
  }, [projects, selectedFullName]);

  // 按 "/" 快速聚焦搜索框
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (selectedFullName) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const input = document.getElementById('project-search');
      if (!(input instanceof HTMLInputElement)) return;
      event.preventDefault();
      input.focus();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedFullName]);

  async function handleSync() {
    if (syncingRef.current) return;
    if (pendingRef.current.size > 0) {
      pushToast('info', '正在将状态写回 Gitea，请稍候再同步。');
      return;
    }

    syncingRef.current = true;
    setSyncing(true);

    try {
      const payload = await forceSync();
      setProjects(payload.projects);
      setSyncedAt(payload.syncedAt);
      setError(null);
      setInitialLoading(false);
      pushToast('success', `同步完成，共 ${payload.projects.length} 个仓库。`);
    } catch (caught) {
      const info = toErrorInfo(caught);
      if (projects.length === 0) setError(info);
      pushToast('error', `强制同步失败：${describeError(caught)}`);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }

  function markPending(fullName: string, value: boolean) {
    if (value) pendingRef.current.add(fullName);
    else pendingRef.current.delete(fullName);
    setPendingList(Array.from(pendingRef.current));
  }

  async function handleStatusChange(project: Project, target: ProjectStatus | null) {
    if (syncingRef.current) {
      pushToast('info', '正在同步数据，请稍候再调整状态。');
      return;
    }
    if (pendingRef.current.has(project.fullName)) return;

    const current = projects.find((item) => item.fullName === project.fullName);
    if (!current) return;

    // 无实际变化时不发请求（自动状态 -> 手动锁定为同一状态是允许的）
    if (target === null ? !current.manual : current.manual && current.status === target) return;

    const optimistic = applyStatusChange(current, target);

    markPending(current.fullName, true);
    setProjects((previous) =>
      previous.map((item) => (item.fullName === current.fullName ? optimistic : item)),
    );

    try {
      const { project: saved } = await updateProjectStatus(current, target);
      setProjects((previous) =>
        previous.map((item) => (item.fullName === current.fullName ? saved : item)),
      );
      pushToast(
        'success',
        target === null
          ? `「${saved.name}」已恢复自动识别，当前状态：${STATUS_META[saved.status].label}。`
          : `「${saved.name}」已标记为「${STATUS_META[target].label}」，并写回 Gitea。`,
      );
    } catch (caught) {
      setProjects((previous) =>
        previous.map((item) => (item.fullName === current.fullName ? current : item)),
      );
      pushToast('error', `状态更新失败，已回滚：${describeError(caught)}`);
    } finally {
      markPending(current.fullName, false);
    }
  }

  const counts = useMemo<Record<StatusFilter, number>>(
    () => ({
      all: projects.length,
      manual: projects.filter((project) => project.manual).length,
      auto: projects.filter((project) => !project.manual).length,
      stale: projects.filter(isStaleProject).length,
    }),
    [projects],
  );

  const filteredProjects = useMemo(() => {
    const keyword = query.trim().toLowerCase();

    return projects.filter((project) => {
      if (filter === 'manual' && !project.manual) return false;
      if (filter === 'auto' && project.manual) return false;
      if (filter === 'stale' && !isStaleProject(project)) return false;

      if (!keyword) return true;
      const haystack = [
        project.name,
        project.fullName,
        project.description,
        ...project.topics,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [projects, filter, query]);

  const selectedProject =
    projects.find((project) => project.fullName === selectedFullName) ?? null;

  const showError = !initialLoading && error !== null && projects.length === 0;

  function resetFilters() {
    setQuery('');
    setFilter('all');
  }

  return (
    <>
      <div className="flex min-h-screen flex-col">
        <AppHeader
          syncedAt={syncedAt}
          syncing={syncing}
          syncDisabled={initialLoading || syncing || pendingList.length > 0}
          onSync={() => void handleSync()}
          now={now}
        />

        {initialLoading ? (
          <DashboardSkeleton />
        ) : showError && error ? (
          <ErrorState error={error} onRetry={() => void loadInitial()} />
        ) : (
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-14 pt-7 sm:px-6 sm:pt-9 lg:px-8">
            <OverviewStats projects={projects} syncedAt={syncedAt} now={now} />

            <div className="mt-7">
              <Toolbar
                query={query}
                onQueryChange={setQuery}
                filter={filter}
                onFilterChange={setFilter}
                view={view}
                onViewChange={setView}
                counts={counts}
                totalCount={projects.length}
                filteredCount={filteredProjects.length}
              />
            </div>

            <div className="mt-5">
              {projects.length === 0 ? (
                <EmptyRepos onSync={() => void handleSync()} syncing={syncing} />
              ) : filteredProjects.length === 0 ? (
                <NoMatches onReset={resetFilters} />
              ) : view === 'board' ? (
                <KanbanBoard
                  projects={filteredProjects}
                  now={now}
                  globalDisabled={syncing}
                  pending={pending}
                  onSelect={handleOpenDrawer}
                  onStatusChange={(project, status) => void handleStatusChange(project, status)}
                />
              ) : (
                <ListView projects={filteredProjects} now={now} onSelect={handleOpenDrawer} />
              )}
            </div>

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-5 text-[11px] leading-5 text-faint">
              <span>Gitea Workbench · Headless Git Console</span>
              <span>状态写回 Gitea Topics · 近况总结由确定性模板生成</span>
            </footer>
          </main>
        )}
      </div>

      {selectedProject && (
        <ProjectDrawer
          key={selectedProject.fullName}
          project={selectedProject}
          pending={pending.has(selectedProject.fullName)}
          now={now}
          onClose={handleCloseDrawer}
          onStatusChange={(project, status) => void handleStatusChange(project, status)}
        />
      )}

      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
