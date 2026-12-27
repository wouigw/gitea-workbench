'use client';

import {
  FolderGit2,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  SearchX,
  Terminal,
  TriangleAlert,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { KanbanBoard } from '@/components/kanban-board';
import { ListView, type ListStatusFilter } from '@/components/list-view';
import { OverviewStats } from '@/components/overview-stats';
import { ProjectDrawer } from '@/components/project-drawer';
import { SettingsView } from '@/components/settings-view';
import { Toaster, type ToastItem, type ToastTone } from '@/components/toaster';
import { Toolbar } from '@/components/toolbar';
import { useNow } from '@/hooks/use-now';
import {
  describeError,
  fetchProjects,
  fetchSettings,
  forceSync,
  saveSettings,
  toErrorInfo,
  updateProjectStatus,
} from '@/lib/client-api';
import { cn } from '@/lib/cn';
import { groupProjects, type RepoGroup } from '@/lib/project-groups';
import { computeProjectsSignature } from '@/lib/project-signature';
import { STATUS_META, applyStatusChange, isProjectStatus } from '@/lib/status';
import type {
  Project,
  ProjectsPayload,
  ProjectStatus,
  SettingsPayload,
  SettingsSaveInput,
  ViewMode,
} from '@/lib/types';

const HIDDEN_STATUSES_KEY = 'gitea-workbench:hidden-statuses';

function readHiddenStatuses(): ProjectStatus[] {
  try {
    const raw = window.localStorage.getItem(HIDDEN_STATUSES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter(isProjectStatus)));
  } catch {
    return [];
  }
}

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
        ? '平台鉴权失败'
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
            请确认令牌未过期，并具备仓库读取权限（工作台对仓库只读，不需要写权限）；建议同时勾选 user 读取权限。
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

function InitialSyncBanner() {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-surface/60 px-5 py-14 text-center">
      <LoaderCircle className="h-6 w-6 animate-spin text-accent" strokeWidth={2} aria-hidden />
      <h2 className="mt-3 text-[15px] font-semibold text-text">服务端正在后台同步仓库数据</h2>
      <p className="mt-1.5 max-w-sm text-[12.5px] leading-6 text-muted">
        无需刷新或停留在加载页，同步完成后将自动展示最新内容并给出小提示。
      </p>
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
  const [view, setView] = useState<ViewMode>('board');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);

  // 隐藏与恢复共用同一份状态，并持久化，保证刷新与视图切换后一致
  const [hiddenStatuses, setHiddenStatuses] = useState<ProjectStatus[]>(() => readHiddenStatuses());
  const [listStatusFilter, setListStatusFilter] = useState<ListStatusFilter>('all');

  const [pendingList, setPendingList] = useState<string[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const syncingRef = useRef(false);

  const [settingsPayload, setSettingsPayload] = useState<SettingsPayload | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  /** 当前查看的实例 id；null 表示全部实例聚合 */
  const [activeInstanceId, setActiveInstanceId] = useState<string | null>(null);
  const activeInstanceIdRef = useRef<string | null>(null);
  /** 按实例缓存已拉取的项目数据，切换平台时优先读缓存，不立即触发同步 */
  const projectsCacheRef = useRef<Map<string, ProjectsPayload>>(new Map());
  /** 当前页面已展示项目的内容指纹：轮询仅在内容变化时替换页面数据 */
  const projectsSignatureRef = useRef<string>(computeProjectsSignature([]));
  const serverSyncingRef = useRef(false);
  const [serverSyncing, setServerSyncing] = useState(false);

  const updateServerSyncing = useCallback((value: boolean) => {
    serverSyncingRef.current = value;
    setServerSyncing(value);
  }, []);

  const applyProjectsState = useCallback(
    (
      nextProjects: Project[],
      nextSyncedAt: string | undefined,
      instanceKey: string | null,
      rawPayload?: ProjectsPayload,
    ) => {
      projectsSignatureRef.current = computeProjectsSignature(nextProjects);
      setProjects(nextProjects);
      if (nextSyncedAt) setSyncedAt(nextSyncedAt);

      const cacheKey = instanceKey ?? '__all__';
      const previous = projectsCacheRef.current.get(cacheKey);
      projectsCacheRef.current.set(cacheKey, {
        projects: nextProjects,
        syncedAt: nextSyncedAt ?? previous?.syncedAt ?? new Date().toISOString(),
        cache: rawPayload?.cache ??
          previous?.cache ?? {
            ttlSeconds: 300,
            expiresAt: nextSyncedAt ?? new Date().toISOString(),
            hit: true,
          },
      });
    },
    [],
  );

  // 手动标记等本地状态变化同步更新指纹基线，避免被后台轮询误判为外部变更
  useEffect(() => {
    projectsSignatureRef.current = computeProjectsSignature(projects);
  }, [projects]);

  function chooseInstance(nextId: string | null) {
    activeInstanceIdRef.current = nextId;
    setActiveInstanceId(nextId);
  }

  function cacheProjects(id: string | null, payload: ProjectsPayload) {
    projectsCacheRef.current.set(id ?? '__all__', payload);
  }

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(0);

  const now = useNow(30_000);
  const pending = useMemo(() => new Set(pendingList), [pendingList]);
  const hiddenSet = useMemo(() => new Set(hiddenStatuses), [hiddenStatuses]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HIDDEN_STATUSES_KEY, JSON.stringify(hiddenStatuses));
    } catch {
      // 存储不可用时仅保留本次会话内的隐藏状态
    }
  }, [hiddenStatuses]);

  // 若列表筛选的状态被隐藏，则回退到「全部状态」，避免筛选与隐藏状态相互矛盾
  useEffect(() => {
    if (listStatusFilter !== 'all' && hiddenSet.has(listStatusFilter)) {
      setListStatusFilter('all');
    }
  }, [hiddenSet, listStatusFilter]);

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

  const handleOpenDrawer = useCallback((group: RepoGroup) => {
    setSelectedGroupKey(group.key);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setSelectedGroupKey(null);
  }, []);

  const loadInitial = useCallback(async (isCancelled?: () => boolean) => {
    setInitialLoading(true);

    // 设置接口会访问平台仓库列表（可能较慢），放在后台并行加载，不阻塞首屏已有内容
    void fetchSettings()
      .then((settings) => {
        if (isCancelled?.()) return;
        setSettingsPayload(settings);
        if (settings.needsSetup) setSettingsOpen(true);
        const defaultId =
          settings.settings.activeInstanceId &&
          settings.instances.some((item) => item.id === settings.settings.activeInstanceId)
            ? settings.settings.activeInstanceId
            : null;
        if (defaultId && activeInstanceIdRef.current === null) {
          chooseInstance(defaultId);
          void fetchProjects(defaultId)
            .then((next) => {
              if (isCancelled?.() || activeInstanceIdRef.current !== defaultId) return;
              updateServerSyncing(Boolean(next.syncing));
              if (!next.initializing) {
                applyProjectsState(next.projects, next.syncedAt, defaultId, next);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    try {
      // 服务端非阻塞返回当前缓存快照，绝不等待后台同步完成
      const payload = await fetchProjects(activeInstanceIdRef.current);
      if (isCancelled?.()) return;
      updateServerSyncing(Boolean(payload.syncing));
      applyProjectsState(
        payload.projects,
        payload.syncedAt,
        activeInstanceIdRef.current,
        payload,
      );
      setError(null);
      if (payload.needsSetup) setSettingsOpen(true);
    } catch (caught) {
      if (isCancelled?.()) return;
      setError(toErrorInfo(caught));
    } finally {
      if (!isCancelled?.()) setInitialLoading(false);
    }
  }, [applyProjectsState, updateServerSyncing]);

  useEffect(() => {
    let cancelled = false;
    void loadInitial(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadInitial]);

  // 同名仓库跨平台合并：主平台按设置中实例顺序取第一个
  const instanceOrder = useMemo(
    () => settingsPayload?.instances.map((instance) => instance.id) ?? [],
    [settingsPayload],
  );
  const groups = useMemo(() => groupProjects(projects, instanceOrder), [projects, instanceOrder]);

  // 仓库在同步后消失时，关闭对应的详情抽屉
  useEffect(() => {
    if (selectedGroupKey && !groups.some((group) => group.key === selectedGroupKey)) {
      setSelectedGroupKey(null);
    }
  }, [groups, selectedGroupKey]);

  // 按 "/" 快速聚焦搜索框
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (selectedGroupKey) return;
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
  }, [selectedGroupKey]);

  async function handleSync() {
    if (syncingRef.current) return;
    if (pendingRef.current.size > 0) {
      pushToast('info', '正在保存手动标记，请稍候再同步。');
      return;
    }

    syncingRef.current = true;
    setSyncing(true);

    try {
      const targetId = activeInstanceIdRef.current;
      const payload = await forceSync(targetId);
      if (activeInstanceIdRef.current !== targetId) return;
      applyProjectsState(payload.projects, payload.syncedAt, targetId, payload);
      updateServerSyncing(Boolean(payload.syncing));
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

  // 设置页内手动同步完成后，读取服务端最新缓存并刷新当前工作台视图（不重复强制同步）
  const handleSettingsSynced = useCallback(async () => {
    try {
      const targetId = activeInstanceIdRef.current;
      const payload = await fetchProjects(targetId);
      updateServerSyncing(Boolean(payload.syncing));
      if (activeInstanceIdRef.current !== targetId || payload.initializing) return;
      applyProjectsState(payload.projects, payload.syncedAt, targetId, payload);
      setError(null);
    } catch {
      // 拉取失败不影响设置页本身，稍后用户可手动刷新
    }
  }, [applyProjectsState, updateServerSyncing]);

  const loadSettings = useCallback(async () => {
    try {
      setSettingsPayload(await fetchSettings());
    } catch {
      // 设置读取失败不阻塞主界面，保留默认自动更新策略
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  // 前端不再触发强制同步，只轮询读取服务端已有缓存；仅当内容指纹变化时无刷新替换并提示
  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;

    const schedule = (delayMs: number) => {
      if (!cancelled) timer = window.setTimeout(tick, delayMs);
    };

    const tick = async () => {
      if (cancelled) return;
      // 手动强制同步或手动标记保存期间跳过本轮，避免覆盖本地操作
      if (syncingRef.current || pendingRef.current.size > 0) {
        schedule(3000);
        return;
      }

      const targetId = activeInstanceIdRef.current;
      try {
        const payload = await fetchProjects(targetId);
        if (cancelled || activeInstanceIdRef.current !== targetId) return;
        updateServerSyncing(Boolean(payload.syncing));

        if (payload.initializing) {
          schedule(3000);
          return;
        }

        const nextSignature = computeProjectsSignature(payload.projects);
        if (nextSignature !== projectsSignatureRef.current) {
          applyProjectsState(payload.projects, payload.syncedAt, targetId, payload);
          setError(null);
          setInitialLoading(false);
          pushToast('info', '后台数据已同步，页面内容已更新。');
        } else if (payload.syncedAt) {
          // 内容未变化：不替换 projects 引用（不触发列表重绘），仅静默刷新 Last Sync 时间
          setSyncedAt(payload.syncedAt);
        }
      } catch {
        // 后台轮询失败静默忽略，保留当前已展示内容
      }

      // 服务端后台同步进行中时加密轮询（3s），平时每 15s 轻量读一次内存缓存
      schedule(serverSyncingRef.current ? 3000 : 15000);
    };

    schedule(1500);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [activeInstanceId, applyProjectsState, pushToast, updateServerSyncing]);

  async function handleSaveSettings(settings: SettingsSaveInput): Promise<boolean> {
    setSettingsSaving(true);
    try {
      const payload = await saveSettings(settings);
      setSettingsPayload(payload);
      const nextInstanceId =
        payload.settings.activeInstanceId && payload.instances.some((i) => i.id === payload.settings.activeInstanceId)
          ? payload.settings.activeInstanceId
          : null;
      chooseInstance(nextInstanceId);
      // 保存后不退出设置页，由设置页在更新后的 payload 上继续操作（编辑、同步等）
      try {
        const projectsPayload = await fetchProjects(nextInstanceId);
        updateServerSyncing(Boolean(projectsPayload.syncing));
        if (projectsPayload.initializing && projectsPayload.projects.length === 0) {
          pushToast('success', '设置已保存，服务端正在后台同步数据。');
        } else {
          applyProjectsState(
            projectsPayload.projects,
            projectsPayload.syncedAt,
            nextInstanceId,
            projectsPayload,
          );
          setError(null);
          pushToast('success', '设置已保存。');
        }
      } catch {
        pushToast('success', '设置已保存，稍后会自动同步数据。');
      }
      setInitialLoading(false);
      return true;
    } catch (caught) {
      pushToast('error', `保存设置失败：${describeError(caught)}`);
      return false;
    } finally {
      setSettingsSaving(false);
    }
  }

  async function handleInstanceSwitch(nextId: string | null) {
    chooseInstance(nextId);
    // 优先从已缓存数据读取，切换平台不立即触发同步
    const cached = projectsCacheRef.current.get(nextId ?? '__all__');
    if (cached) {
      applyProjectsState(cached.projects, cached.syncedAt, nextId, cached);
      setError(null);
      setInitialLoading(false);
      return;
    }

    setInitialLoading(true);
    try {
      // 缓存未命中时仅非阻塞读取服务端内存快照，不执行强制同步
      const payload = await fetchProjects(nextId);
      if (activeInstanceIdRef.current !== nextId) return;
      updateServerSyncing(Boolean(payload.syncing));
      applyProjectsState(payload.projects, payload.syncedAt, nextId, payload);
      setError(null);
    } catch (caught) {
      if (activeInstanceIdRef.current !== nextId) return;
      setError(toErrorInfo(caught));
    } finally {
      if (activeInstanceIdRef.current === nextId) setInitialLoading(false);
    }
  }

  function markPending(fullName: string, value: boolean) {
    if (value) pendingRef.current.add(fullName);
    else pendingRef.current.delete(fullName);
    setPendingList(Array.from(pendingRef.current));
  }

  async function handleStatusChange(group: RepoGroup, target: ProjectStatus | null) {
    if (syncingRef.current) {
      pushToast('info', '正在同步数据，请稍候再调整状态。');
      return;
    }
    if (pendingRef.current.has(group.key)) return;

    const key = group.key;
    const members = projects.filter((item) => item.name.trim().toLowerCase() === key);
    if (members.length === 0) return;

    // 无实际变化时不发请求（自动状态 -> 手动锁定为同一状态是允许的）
    if (target === null) {
      if (!members.some((member) => member.manual)) return;
    } else if (members.every((member) => member.manual && member.status === target)) {
      return;
    }

    const originals = new Map<string, Project>();
    const optimistics = new Map<string, Project>();
    for (const member of members) {
      const id = `${member.instanceId}:${member.fullName}`;
      originals.set(id, member);
      optimistics.set(id, applyStatusChange(member, target));
    }

    markPending(key, true);
    setProjects((previous) =>
      previous.map((item) => optimistics.get(`${item.instanceId}:${item.fullName}`) ?? item),
    );

    try {
      // 同名仓库整组一起更新：逐个写入本地手动标记，避免并发写同一状态文件
      const results = [];
      for (const member of members) {
        results.push(await updateProjectStatus(member, target));
      }
      const savedById = new Map<string, Project>();
      for (const { project: saved } of results) {
        savedById.set(`${saved.instanceId}:${saved.fullName}`, saved);
      }
      setProjects((previous) =>
        previous.map((item) => savedById.get(`${item.instanceId}:${item.fullName}`) ?? item),
      );
      const platformNote = members.length > 1 ? `（已同步 ${members.length} 个平台）` : '';
      pushToast(
        'success',
        target === null
          ? `「${group.name}」已恢复自动识别${platformNote}。`
          : `「${group.name}」已标记为「${STATUS_META[target].label}」${platformNote}，仅保存在工作台服务器。`,
      );
    } catch (caught) {
      setProjects((previous) =>
        previous.map((item) => originals.get(`${item.instanceId}:${item.fullName}`) ?? item),
      );
      pushToast('error', `保存标记失败，已回滚：${describeError(caught)}`);
    } finally {
      markPending(key, false);
    }
  }

  // 先按隐藏状态与搜索关键词过滤；列表模式再按所选状态过滤
  const baseFilteredGroups = useMemo(() => {
    const keyword = query.trim().toLowerCase();

    return groups.filter((group) => {
      if (hiddenSet.has(group.primary.status)) return false;

      if (!keyword) return true;
      return group.members.some((project) => {
        const haystack = [
          project.displayName,
          project.name,
          project.fullName,
          project.description,
          ...project.topics,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(keyword);
      });
    });
  }, [groups, hiddenSet, query]);

  const statusCounts = useMemo<Record<ProjectStatus, number>>(
    () => ({
      idea: baseFilteredGroups.filter((group) => group.primary.status === 'idea').length,
      active: baseFilteredGroups.filter((group) => group.primary.status === 'active').length,
      paused: baseFilteredGroups.filter((group) => group.primary.status === 'paused').length,
      done: baseFilteredGroups.filter((group) => group.primary.status === 'done').length,
    }),
    [baseFilteredGroups],
  );

  const filteredGroups = useMemo(() => {
    if (view === 'list' && listStatusFilter !== 'all') {
      return baseFilteredGroups.filter((group) => group.primary.status === listStatusFilter);
    }
    return baseFilteredGroups;
  }, [baseFilteredGroups, view, listStatusFilter]);

  const selectedGroup = groups.find((group) => group.key === selectedGroupKey) ?? null;

  const showError = !initialLoading && error !== null && projects.length === 0;

  function toggleStatusHidden(status: ProjectStatus) {
    setHiddenStatuses((previous) =>
      previous.includes(status)
        ? previous.filter((item) => item !== status)
        : [...previous, status],
    );
  }

  function showAllStatuses() {
    setHiddenStatuses([]);
  }

  function resetFilters() {
    setQuery('');
    setListStatusFilter('all');
  }

  return (
    <>
      <div className="flex min-h-screen flex-col">
        <AppHeader
          syncedAt={syncedAt}
          syncing={syncing || serverSyncing}
          syncDisabled={initialLoading || syncing || pendingList.length > 0}
          onSync={() => void handleSync()}
          onOpenSettings={() => {
            setSettingsOpen(true);
            if (!settingsPayload) void loadSettings();
          }}
          instances={settingsPayload?.instances ?? []}
          activeInstanceId={activeInstanceId}
          onInstanceSwitch={(id) => void handleInstanceSwitch(id)}
          now={now}
        />

        {initialLoading ? (
          <DashboardSkeleton />
        ) : showError && error ? (
          <ErrorState error={error} onRetry={() => void loadInitial()} />
        ) : (
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-14 pt-7 sm:px-6 sm:pt-9 lg:px-8">
            <OverviewStats groups={groups} syncedAt={syncedAt} now={now} />

            <div className="mt-7">
              <Toolbar
                query={query}
                onQueryChange={setQuery}
                hiddenStatuses={hiddenStatuses}
                onToggleStatusHidden={toggleStatusHidden}
                onShowAllStatuses={showAllStatuses}
                statusCounts={statusCounts}
                view={view}
                onViewChange={setView}
                totalCount={groups.length}
                filteredCount={filteredGroups.length}
              />
            </div>

            <div className="mt-5">
              {projects.length === 0 ? (
                serverSyncing ? (
                  <InitialSyncBanner />
                ) : (
                  <EmptyRepos onSync={() => void handleSync()} syncing={syncing} />
                )
              ) : query.trim() && baseFilteredGroups.length === 0 ? (
                <NoMatches onReset={resetFilters} />
              ) : view === 'board' ? (
                <KanbanBoard
                  groups={filteredGroups}
                  now={now}
                  globalDisabled={syncing}
                  pending={pending}
                  hiddenStatuses={hiddenSet}
                  onSelect={handleOpenDrawer}
                  onStatusChange={(group, status) => void handleStatusChange(group, status)}
                  onHideStatus={toggleStatusHidden}
                  onShowAllStatuses={showAllStatuses}
                />
              ) : (
                <ListView
                  groups={filteredGroups}
                  now={now}
                  statusFilter={listStatusFilter}
                  onStatusFilterChange={setListStatusFilter}
                  statusCounts={statusCounts}
                  hiddenStatuses={hiddenSet}
                  onSelect={handleOpenDrawer}
                />
              )}
            </div>

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-5 text-[11px] leading-5 text-faint">
              <span>Gitea Workbench · Headless Git Console</span>
              <span>仓库只读 · 手动标记仅保存在工作台服务器 · 近况总结由确定性模板生成</span>
            </footer>
          </main>
        )}
      </div>

      {selectedGroup && (
        <ProjectDrawer
          key={selectedGroup.key}
          group={selectedGroup}
          pending={pending.has(selectedGroup.key)}
          now={now}
          onClose={handleCloseDrawer}
          onStatusChange={(group, status) => void handleStatusChange(group, status)}
        />
      )}

      {settingsOpen && settingsPayload && (
        <SettingsView
          key={settingsPayload.instances.map((i) => i.id).join(',') + ':' + settingsPayload.settings.autoRefreshSeconds}
          payload={settingsPayload}
          saving={settingsSaving}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
          onSynced={() => void handleSettingsSynced()}
        />
      )}

      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
