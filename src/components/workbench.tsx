'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader } from '@/components/app-header';
import { KanbanBoard } from '@/components/kanban-board';
import { ListView, type ListStatusFilter } from '@/components/list-view';
import { OverviewStats } from '@/components/overview-stats';
import { Toaster, type ToastItem, type ToastTone } from '@/components/toaster';
import { Toolbar } from '@/components/toolbar';
import {
  DashboardSkeleton,
  EmptyRepos,
  ErrorState,
  InitialSyncBanner,
  NoMatches,
  type ErrorInfo,
} from '@/components/workbench-states';
import { useNow } from '@/hooks/use-now';
import {
  describeError,
  fetchProjects,
  fetchProjectsIfChanged,
  fetchSettings,
  forceSync,
  refreshProject,
  saveSettings,
  toErrorInfo,
  updateProjectStatus,
} from '@/lib/client-api';

// 非首屏重组件（含 Markdown 解析器与完整设置面板）按需加载，缩小首屏 JS 体积
const ProjectDrawer = dynamic(
  () => import('@/components/project-drawer').then((mod) => mod.ProjectDrawer),
  { ssr: false },
);
const SettingsView = dynamic(
  () => import('@/components/settings-view').then((mod) => mod.SettingsView),
  { ssr: false },
);
import {
  collectLanguages,
  filterRepoGroups,
  hasActiveExtraFilters,
  parseFiltersFromSearchParams,
  serializeFiltersToSearchParams,
  sortRepoGroups,
} from '@/lib/project-filters';
import { groupProjects, type RepoGroup } from '@/lib/project-groups';
import { computeProjectsSignature } from '@/lib/project-signature';
import { STATUS_META, applyStatusChange, isProjectStatus } from '@/lib/status';
import type {
  Project,
  ProjectsPayload,
  ProjectSortMode,
  ProjectStatus,
  SettingsPayload,
  SettingsSaveInput,
  SyncInstanceError,
  TodoFilterMode,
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

function formatSyncErrorsSummary(errors: SyncInstanceError[]): string {
  return errors.map((item) => `「${item.instanceLabel}」${item.message}`).join('；');
}

function syncErrorsToErrorInfo(errors: SyncInstanceError[]): ErrorInfo {
  if (errors.length === 1) {
    return {
      message: `「${errors[0].instanceLabel}」同步失败`,
      detail: errors[0].message,
      code: null,
    };
  }
  return {
    message: `${errors.length} 个平台实例同步失败`,
    detail: formatSyncErrorsSummary(errors),
    code: null,
  };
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
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [todoFilter, setTodoFilter] = useState<TodoFilterMode>('all');
  const [sortMode, setSortMode] = useState<ProjectSortMode>('recent');
  const [urlReady, setUrlReady] = useState(false);

  const [pendingList, setPendingList] = useState<string[]>([]);
  const [refreshingProjectKey, setRefreshingProjectKey] = useState<string | null>(null);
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

  const applyErrorFromPayload = useCallback((payload: ProjectsPayload) => {
    if (payload.projects.length === 0 && !payload.initializing && payload.syncErrors?.length) {
      setError(syncErrorsToErrorInfo(payload.syncErrors));
    } else {
      setError(null);
    }
  }, []);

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

  // 首次挂载从 URL query 恢复筛选与视图偏好
  useEffect(() => {
    const parsed = parseFiltersFromSearchParams(new URLSearchParams(window.location.search));
    if (parsed.query !== undefined) setQuery(parsed.query);
    if (parsed.platformFilter !== undefined) setPlatformFilter(parsed.platformFilter);
    if (parsed.languageFilter !== undefined) setLanguageFilter(parsed.languageFilter);
    if (parsed.todoFilter !== undefined) setTodoFilter(parsed.todoFilter);
    if (parsed.sortMode !== undefined) setSortMode(parsed.sortMode);
    if (parsed.view !== undefined) setView(parsed.view);
    if (parsed.statusFilter !== undefined) setListStatusFilter(parsed.statusFilter);
    setUrlReady(true);
  }, []);

  // 筛选/排序/视图变化时同步回 URL query（默认值自动省略）
  useEffect(() => {
    if (!urlReady) return;
    const nextParams = serializeFiltersToSearchParams(
      {
        query,
        platformFilter,
        languageFilter,
        todoFilter,
        sortMode,
        view,
        statusFilter: listStatusFilter,
      },
      new URLSearchParams(window.location.search),
    );
    const nextSearch = nextParams.toString();
    const targetUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (targetUrl !== currentUrl) {
      window.history.replaceState(null, '', targetUrl);
    }
  }, [urlReady, query, platformFilter, languageFilter, todoFilter, sortMode, view, listStatusFilter]);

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
                applyErrorFromPayload(next);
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
      applyErrorFromPayload(payload);
      if (payload.needsSetup) setSettingsOpen(true);
    } catch (caught) {
      if (isCancelled?.()) return;
      setError(toErrorInfo(caught));
    } finally {
      if (!isCancelled?.()) setInitialLoading(false);
    }
  }, [applyErrorFromPayload, applyProjectsState, updateServerSyncing]);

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
      applyErrorFromPayload(payload);
      setInitialLoading(false);
      if (payload.syncErrors?.length) {
        pushToast(
          'error',
          `已同步 ${payload.projects.length} 个仓库，部分平台失败：${formatSyncErrorsSummary(payload.syncErrors)}`,
        );
      } else {
        pushToast('success', `同步完成，共 ${payload.projects.length} 个仓库。`);
      }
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
      applyErrorFromPayload(payload);
    } catch {
      // 拉取失败不影响设置页本身，稍后用户可手动刷新
    }
  }, [applyErrorFromPayload, applyProjectsState, updateServerSyncing]);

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

  // 条件轮询（ETag/304）+ 标签页不可见时暂停：仅在数据真实变化时更新页面
  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;

    const clearTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = (delayMs: number) => {
      clearTimer();
      if (!cancelled && !document.hidden) {
        timer = window.setTimeout(tick, delayMs);
      }
    };

    const tick = async () => {
      if (cancelled || document.hidden) return;
      // 手动强制同步或手动标记保存期间跳过本轮，避免覆盖本地操作
      if (syncingRef.current || pendingRef.current.size > 0) {
        schedule(3000);
        return;
      }

      const targetId = activeInstanceIdRef.current;
      try {
        const result = await fetchProjectsIfChanged(targetId);
        if (cancelled || activeInstanceIdRef.current !== targetId) return;

        if (!result.changed) {
          schedule(serverSyncingRef.current ? 3000 : 15000);
          return;
        }

        const { payload } = result;
        updateServerSyncing(Boolean(payload.syncing));

        if (payload.initializing) {
          schedule(3000);
          return;
        }

        const nextSignature = computeProjectsSignature(payload.projects);
        if (nextSignature !== projectsSignatureRef.current) {
          applyProjectsState(payload.projects, payload.syncedAt, targetId, payload);
          applyErrorFromPayload(payload);
          setInitialLoading(false);
          pushToast('info', '后台数据已同步，页面内容已更新。');
        } else if (payload.projects.length === 0 && payload.syncErrors?.length) {
          setError(syncErrorsToErrorInfo(payload.syncErrors));
        } else if (payload.syncedAt) {
          // 内容未变化：不替换 projects 引用（不触发列表重绘），仅静默刷新 Last Sync 时间
          setSyncedAt(payload.syncedAt);
        }
      } catch {
        // 后台轮询失败静默忽略，保留当前已展示内容
      }

      // 服务端后台同步进行中时加密轮询（3s），平时每 15s 轻量条件探测一次
      schedule(serverSyncingRef.current ? 3000 : 15000);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        clearTimer();
      } else if (!cancelled) {
        schedule(0);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    schedule(1500);
    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeInstanceId, applyErrorFromPayload, applyProjectsState, pushToast, updateServerSyncing]);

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
          applyErrorFromPayload(projectsPayload);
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
      applyErrorFromPayload(cached);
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
      applyErrorFromPayload(payload);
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

  async function handleRefreshSingleProject(target: Project) {
    const key = `${target.instanceId}:${target.fullName}`;
    if (refreshingProjectKey) return;
    setRefreshingProjectKey(key);
    try {
      const { project: refreshed } = await refreshProject(target);
      setProjects((previous) =>
        previous.map((item) =>
          item.instanceId === refreshed.instanceId &&
          item.fullName.toLowerCase() === refreshed.fullName.toLowerCase()
            ? refreshed
            : item,
        ),
      );
      pushToast('success', `已刷新「${refreshed.name}」（${refreshed.instanceLabel}）。`);
    } catch (caught) {
      pushToast('error', `刷新「${target.name}」失败：${describeError(caught)}`);
    } finally {
      setRefreshingProjectKey(null);
    }
  }

  // 先按隐藏状态与多维条件过滤，再按用户选定维度排序；列表模式额外按所选状态过滤
  const languages = useMemo(() => collectLanguages(groups), [groups]);

  const filterCriteria = useMemo(
    () => ({ query, platformFilter, languageFilter, todoFilter, sortMode }),
    [query, platformFilter, languageFilter, todoFilter, sortMode],
  );

  const baseFilteredGroups = useMemo(
    () => sortRepoGroups(filterRepoGroups(groups, hiddenSet, filterCriteria), sortMode),
    [groups, hiddenSet, filterCriteria, sortMode],
  );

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
  const hasAnySearchOrFilter =
    Boolean(query.trim()) || hasActiveExtraFilters(filterCriteria);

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

  function resetExtraFilters() {
    setPlatformFilter('all');
    setLanguageFilter('all');
    setTodoFilter('all');
    setSortMode('recent');
  }

  function resetFilters() {
    setQuery('');
    setListStatusFilter('all');
    resetExtraFilters();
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
                instances={settingsPayload?.instances ?? []}
                platformFilter={platformFilter}
                onPlatformFilterChange={setPlatformFilter}
                languages={languages}
                languageFilter={languageFilter}
                onLanguageFilterChange={setLanguageFilter}
                todoFilter={todoFilter}
                onTodoFilterChange={setTodoFilter}
                sortMode={sortMode}
                onSortModeChange={setSortMode}
                onResetExtraFilters={resetExtraFilters}
              />
            </div>

            <div className="mt-5">
              {projects.length === 0 ? (
                serverSyncing ? (
                  <InitialSyncBanner />
                ) : (
                  <EmptyRepos onSync={() => void handleSync()} syncing={syncing} />
                )
              ) : hasAnySearchOrFilter && baseFilteredGroups.length === 0 ? (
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
          refreshing={refreshingProjectKey !== null}
          now={now}
          onClose={handleCloseDrawer}
          onStatusChange={(group, status) => void handleStatusChange(group, status)}
          onRefreshProject={(project) => void handleRefreshSingleProject(project)}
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
