'use client';

import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  Info,
  LoaderCircle,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNow } from '@/hooks/use-now';
import { useThemeMode } from '@/hooks/use-theme';
import { describeError, fetchSettings, fetchSyncStatus, forceSync } from '@/lib/client-api';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { PLATFORM_LABELS } from '@/lib/platform';
import type { ThemeMode } from '@/lib/theme';
import {
  AUTO_REFRESH_OPTIONS,
  PLATFORM_TYPES,
  type ConnectedRepoOption,
  type InstanceSyncStatus,
  type PlatformType,
  type SettingsPayload,
  type SettingsSaveInput,
} from '@/lib/types';

type NavSection = 'instances' | 'appearance' | 'about';

const GITHUB_REPO_URL = 'https://github.com/wouigw/gitea-workbench';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Server }> = [
  { id: 'instances', label: '平台管理', icon: Server },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'about', label: '配置说明', icon: Info },
];

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    mode: 'auto',
    title: 'auto',
    subtitle: '跟随系统',
    description: '自动跟随操作系统的深浅色偏好，系统切换时实时联动。',
    icon: Monitor,
  },
  {
    mode: 'dark',
    title: '黑夜',
    subtitle: 'Dark',
    description: '深色背景与低对比度边框，适合暗光环境与长时间使用。',
    icon: Moon,
  },
  {
    mode: 'light',
    title: '白天',
    subtitle: 'Light',
    description: '明亮清爽的浅色界面，适合明亮办公环境。',
    icon: Sun,
  },
];

interface RepoOptionWithInstance extends ConnectedRepoOption {
  instanceId: string;
  instanceLabel: string;
}

interface InstanceDraft {
  key: string;
  id?: string;
  label: string;
  platform: PlatformType;
  baseUrl: string;
  /** 本次输入的新 token；留空表示沿用已保存的加密 token */
  tokenInput: string;
  hasToken: boolean;
  tokenHint: string;
  tokenDecryptFailed: boolean;
  source: 'env' | 'settings';
  excludedRepos: string[];
}

function formatInterval(seconds: number): string {
  if (seconds === 0) return '关闭';
  const minutes = seconds / 60;
  return `${minutes} 分钟`;
}

function makeDraftKey(): string {
  return `draft-${Math.random().toString(36).slice(2, 10)}`;
}

function toDraft(instance: SettingsPayload['instances'][number]): InstanceDraft {
  return {
    key: instance.id,
    id: instance.id,
    label: instance.label,
    platform: instance.platform,
    baseUrl: instance.baseUrl,
    tokenInput: '',
    hasToken: instance.hasToken,
    tokenHint: instance.tokenHint,
    tokenDecryptFailed: instance.tokenDecryptFailed,
    source: instance.source,
    excludedRepos: instance.excludedRepos,
  };
}

interface SettingsViewProps {
  payload: SettingsPayload;
  saving: boolean;
  onClose: () => void;
  onSave: (input: SettingsSaveInput) => void | Promise<boolean>;
  /** 设置页内手动触发同步完成后回调，用于刷新工作台已展示的数据 */
  onSynced?: () => void;
}

export function SettingsView({ payload, saving, onClose, onSave, onSynced }: SettingsViewProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [section, setSection] = useState<NavSection>('instances');
  const now = useNow(30_000);
  const { mode: themeMode, effectiveTheme, setMode: setThemeMode } = useThemeMode();

  // 平台同步状态：初始取设置响应中的快照，进入平台管理后轮询服务端内存状态
  const [syncStatusMap, setSyncStatusMap] = useState<Record<string, InstanceSyncStatus>>(() =>
    Object.fromEntries(payload.syncStatus.map((item) => [item.instanceId, item])),
  );
  const [pendingSyncKeys, setPendingSyncKeys] = useState<string[]>([]);
  const [syncActionError, setSyncActionError] = useState<string | null>(null);
  const [statusRefreshing, setStatusRefreshing] = useState(false);

  const [autoRefreshSeconds, setAutoRefreshSeconds] = useState(payload.settings.autoRefreshSeconds);
  const [activeInstanceId, setActiveInstanceId] = useState<string | null>(
    payload.settings.activeInstanceId,
  );
  const [instances, setInstances] = useState<InstanceDraft[]>(() => payload.instances.map(toDraft));
  const [editingKey, setEditingKey] = useState<string | null>(null);

  // 连接仓库（已合并到「平台管理」）：默认聚合显示所有平台，不预设示例实例
  const [repoInstanceId, setRepoInstanceId] = useState<string | null>(null);
  const [repoOptions, setRepoOptions] = useState<RepoOptionWithInstance[]>([]);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoQuery, setRepoQuery] = useState('');

  const savedInstanceIds = useMemo(
    () => instances.map((item) => item.id).filter((id): id is string => Boolean(id)),
    [instances],
  );
  const savedIdsKey = savedInstanceIds.join(',');

  // 保存成功后父组件会传入新的 payload：用已保存数据重置草稿，并退出编辑态
  const lastPayloadRef = useRef(payload);
  useEffect(() => {
    if (lastPayloadRef.current === payload) return;
    lastPayloadRef.current = payload;
    setAutoRefreshSeconds(payload.settings.autoRefreshSeconds);
    setActiveInstanceId(payload.settings.activeInstanceId);
    setInstances(payload.instances.map(toDraft));
    setEditingKey(null);
    setSyncStatusMap((previous) => {
      const next = { ...previous };
      for (const status of payload.syncStatus) next[status.instanceId] = status;
      return next;
    });
  }, [payload]);

  const hasChangesRef = useRef(false);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        if (
          hasChangesRef.current &&
          !window.confirm('有未保存的更改，确定放弃并关闭设置吗？')
        ) {
          return;
        }
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, [onClose, saving]);

  // 聚合显示或指定平台时，拉取对应平台的仓库清单
  useEffect(() => {
    let cancelled = false;
    const targets = repoInstanceId
      ? savedInstanceIds.filter((id) => id === repoInstanceId)
      : savedInstanceIds;

    if (targets.length === 0) {
      setRepoOptions([]);
      setRepoLoading(false);
      return;
    }

    setRepoLoading(true);
    Promise.all(targets.map((id) => fetchSettings(id)))
      .then((responses) => {
        if (cancelled) return;
        const merged: RepoOptionWithInstance[] = [];
        const excludedById = new Map<string, string[]>();
        responses.forEach((next, index) => {
          const id = targets[index];
          const label = next.instances.find((inst) => inst.id === id)?.label ?? id;
          for (const repo of next.repos) {
            merged.push({ ...repo, instanceId: id, instanceLabel: label });
          }
          for (const inst of next.instances) {
            excludedById.set(inst.id, inst.excludedRepos);
          }
        });
        setRepoOptions(merged);
        setInstances((previous) =>
          previous.map((item) =>
            item.id && excludedById.has(item.id)
              ? { ...item, excludedRepos: excludedById.get(item.id) ?? item.excludedRepos }
              : item,
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setRepoOptions([]);
      })
      .finally(() => {
        if (!cancelled) setRepoLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [repoInstanceId, savedIdsKey]);

  const filteredRepos = useMemo(() => {
    const keyword = repoQuery.trim().toLowerCase();
    if (!keyword) return repoOptions;
    return repoOptions.filter((repo) =>
      `${repo.fullName} ${repo.description} ${repo.instanceLabel}`
        .toLowerCase()
        .includes(keyword),
    );
  }, [repoOptions, repoQuery]);

  const isRepoConnected = (repo: RepoOptionWithInstance) => {
    const draft = instances.find((item) => item.id === repo.instanceId);
    return !draft?.excludedRepos.includes(repo.fullName.toLowerCase());
  };
  const connectedCount = repoOptions.filter(isRepoConnected).length;

  const refreshSyncStatus = useCallback(async () => {
    try {
      const result = await fetchSyncStatus();
      setSyncStatusMap(Object.fromEntries(result.syncStatus.map((item) => [item.instanceId, item])));
    } catch {
      // 状态查询失败不打断设置页操作，保留上一次快照
    }
  }, []);

  useEffect(() => {
    if (section !== 'instances') return;
    let cancelled = false;
    void refreshSyncStatus();
    const timer = window.setInterval(() => {
      if (!cancelled) void refreshSyncStatus();
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [section, refreshSyncStatus]);

  const syncingInstanceIds = useMemo(() => {
    const set = new Set(pendingSyncKeys);
    for (const status of Object.values(syncStatusMap)) {
      if (status.syncing) set.add(status.instanceId);
    }
    return set;
  }, [pendingSyncKeys, syncStatusMap]);

  async function handleManualSync(targetKey: string, instanceId: string | null) {
    setPendingSyncKeys((prev) => (prev.includes(targetKey) ? prev : [...prev, targetKey]));
    setSyncActionError(null);
    try {
      await forceSync(instanceId);
      await refreshSyncStatus();
      onSynced?.();
    } catch (caught) {
      setSyncActionError(`同步未完成：${describeError(caught)}`);
      await refreshSyncStatus();
    } finally {
      setPendingSyncKeys((prev) => prev.filter((key) => key !== targetKey));
    }
  }

  const overallSyncStats = useMemo(() => {
    const list = instances
      .map((item) => (item.id ? syncStatusMap[item.id] : undefined))
      .filter((item): item is InstanceSyncStatus => Boolean(item));
    return {
      syncing: list.filter((item) => item.syncing).length,
      error: list.filter((item) => !item.syncing && item.lastError).length,
      synced: list.filter((item) => item.lastSyncAt !== null).length,
    };
  }, [instances, syncStatusMap]);

  function updateDraft(key: string, patch: Partial<InstanceDraft>) {
    setInstances((previous) => previous.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function addDraft() {
    const draft: InstanceDraft = {
      key: makeDraftKey(),
      label: '',
      platform: 'gitea',
      baseUrl: '',
      tokenInput: '',
      hasToken: false,
      tokenHint: '',
      tokenDecryptFailed: false,
      source: 'settings',
      excludedRepos: [],
    };
    setInstances((previous) => [...previous, draft]);
    setEditingKey(draft.key);
  }

  function removeDraft(key: string) {
    setInstances((previous) => previous.filter((item) => item.key !== key));
    if (editingKey === key) setEditingKey(null);
  }

  function toggleRepoConnection(repo: RepoOptionWithInstance) {
    const draft = instances.find((item) => item.id === repo.instanceId);
    if (!draft) return;
    const key = repo.fullName.toLowerCase();
    const next = new Set(draft.excludedRepos);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    updateDraft(draft.key, { excludedRepos: Array.from(next).sort() });
  }

  async function handleSave(): Promise<boolean> {
    const input: SettingsSaveInput = {
      autoRefreshSeconds,
      activeInstanceId: activeInstanceId && instances.some((i) => i.id === activeInstanceId) ? activeInstanceId : null,
      instances: instances.map((item) => ({
        id: item.id,
        label: item.label.trim() || PLATFORM_LABELS[item.platform],
        platform: item.platform,
        baseUrl: item.baseUrl.trim(),
        token: item.source === 'settings' ? item.tokenInput.trim() || undefined : undefined,
        excludedRepos: item.excludedRepos,
      })),
    };
    const result = await onSave(input);
    return result !== false;
  }

  async function handleFinishEditing() {
    const saved = await handleSave();
    if (saved) setEditingKey(null);
  }

  const hasChanges =
    autoRefreshSeconds !== payload.settings.autoRefreshSeconds ||
    activeInstanceId !== payload.settings.activeInstanceId ||
    instances.length !== payload.instances.length ||
    instances.some((item, index) => {
      const origin = payload.instances[index];
      return (
        !origin ||
        item.label !== origin.label ||
        item.platform !== origin.platform ||
        item.baseUrl !== origin.baseUrl ||
        item.tokenInput.trim() !== '' ||
        item.excludedRepos.join(',') !== origin.excludedRepos.join(',')
      );
    });

  hasChangesRef.current = hasChanges;

  function requestClose() {
    if (saving) return;
    if (hasChanges && !window.confirm('有未保存的更改，确定放弃并关闭设置吗？')) return;
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-bg">
      {/* 顶部栏 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface/75 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <Server className="h-[17px] w-[17px] shrink-0 text-accent" strokeWidth={1.9} aria-hidden />
          <span className="text-[15px] font-semibold tracking-[-0.015em] text-text">工作台设置</span>
        </div>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={requestClose}
          disabled={saving}
          aria-label="返回工作台"
          title="返回工作台（Esc）"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[12.5px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          返回工作台
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* 左侧导航栏 */}
        <nav
          aria-label="设置导航"
          className="flex w-[168px] shrink-0 flex-col border-r border-border bg-surface/40 p-2.5 sm:w-[208px] sm:p-3"
        >
          <p className="eyebrow mb-2 px-2.5 pt-1">Settings</p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setSection(item.id)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium transition-colors',
                      active
                        ? 'bg-accent/12 text-accent shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.25)]'
                        : 'text-muted hover:bg-surface-2 hover:text-text',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden />
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-auto flex items-center justify-between gap-2 px-2.5 pb-1 pt-4">
            <span
              className="font-mono text-[10.5px] leading-4 text-faint"
              title="当前版本"
            >
              v{process.env.NEXT_PUBLIC_APP_VERSION || '0.0.0'}
            </span>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="在 GitHub 上查看源码仓库"
              aria-label="在 GitHub 上查看源码仓库"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium leading-4 text-faint transition-colors hover:bg-surface-2 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              GitHub
              <ExternalLink className="h-3 w-3" strokeWidth={2} aria-hidden />
            </a>
          </div>
        </nav>

        {/* 右侧内容区 */}
        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-9 sm:py-8">
          <div className="mx-auto max-w-[760px]">
            {section === 'instances' && (
              <section aria-labelledby="section-instances" className="space-y-8">
                <div>
                  <h2 id="section-instances" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
                    平台管理
                  </h2>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                    支持 Gitea 与 GitHub，可为每个平台设置化名与独立令牌。令牌以 AES-256-GCM 加密保存在服务端，不会返回浏览器。
                  </p>

                  {payload.needsSetup && (
                    <div className="mt-4 rounded-xl border border-accent/30 bg-accent/[0.06] p-4 text-[12.5px] leading-6 text-muted">
                      当前 <span className="font-mono text-text">.env</span> 中没有配置 Gitea 令牌，
                      你可以直接点击下方「添加平台」，在此填写平台地址与令牌即可开始使用。
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-3">
                  {instances.map((item) => {
                    const editing = editingKey === item.key;
                    return (
                      <div key={item.key} className="rounded-xl border border-border bg-surface p-4">
                        {editing ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label className="eyebrow mb-1.5 block">平台类型</label>
                                <select
                                  value={item.platform}
                                  disabled={item.source === 'env'}
                                  onChange={(event) => {
                                    const platform = event.target.value as PlatformType;
                                    const defaultUrl =
                                      platform === 'github' ? 'https://api.github.com' : '';
                                    updateDraft(item.key, {
                                      platform,
                                      baseUrl: item.id ? item.baseUrl : defaultUrl,
                                    });
                                  }}
                                  className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-[12.5px] text-text disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                                >
                                  {PLATFORM_TYPES.map((platform) => (
                                    <option key={platform} value={platform}>
                                      {PLATFORM_LABELS[platform]}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="eyebrow mb-1.5 block">化名（显示名称）</label>
                                <input
                                  type="text"
                                  value={item.label}
                                  onChange={(event) => updateDraft(item.key, { label: event.target.value })}
                                  placeholder={PLATFORM_LABELS[item.platform]}
                                  className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 text-[12.5px] text-text placeholder:text-faint focus:border-accent/50 focus:outline-none"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="eyebrow mb-1.5 block">实例地址</label>
                              <input
                                type="text"
                                value={item.baseUrl}
                                disabled={item.source === 'env'}
                                onChange={(event) => updateDraft(item.key, { baseUrl: event.target.value })}
                                placeholder={
                                  item.platform === 'github'
                                    ? 'https://api.github.com 或 https://github.com'
                                    : 'http://gitea.example.com'
                                }
                                className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 font-mono text-[12px] text-text placeholder:text-faint disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                              />
                              <p className="mt-1 text-[11px] text-faint">
                                {item.platform === 'github'
                                  ? '填 GitHub 主页或 API 地址；企业版自动拼接 /api/v3。'
                                  : '填 Gitea 实例根地址，不要带 /用户名 或 /api/v1。'}
                              </p>
                            </div>
                            <div>
                              <label className="eyebrow mb-1.5 block">
                                访问令牌（Personal Access Token）
                              </label>
                              <input
                                type="password"
                                value={item.tokenInput}
                                disabled={item.source === 'env'}
                                onChange={(event) => updateDraft(item.key, { tokenInput: event.target.value })}
                                placeholder={
                                  item.source === 'env'
                                    ? '由 .env 提供，网页不可修改'
                                    : item.hasToken
                                      ? `已加密保存 ${item.tokenHint}，留空表示不修改`
                                      : item.tokenDecryptFailed
                                        ? '令牌无法解密，请重新粘贴 token'
                                        : '粘贴 token（只需仓库读取权限，工作台对仓库只读）'
                                }
                                className="h-9 w-full rounded-lg border border-border bg-surface-2 px-2.5 font-mono text-[12px] text-text placeholder:text-faint disabled:opacity-60 focus:border-accent/50 focus:outline-none"
                              />
                              <p className="mt-1.5 text-[11px] leading-5 text-faint">
                                {item.platform === 'github' ? (
                                  <>
                                    Token 获取路径：GitHub 右上角头像 → Settings → Developer settings →
                                    Personal access tokens → Generate new token，只需勾选仓库读取权限
                                    （公开仓库可用 <span className="font-mono text-muted">public_repo</span>，
                                    私有仓库用 <span className="font-mono text-muted">repo</span>；无需写权限）。
                                  </>
                                ) : (
                                  <>
                                    Token 获取路径：Gitea 右上角头像 → 设置 → 应用 → 生成新的访问令牌，
                                    只需勾选 <span className="font-mono text-muted">repository</span> 读取权限
                                    （建议同时勾选 <span className="font-mono text-muted">user</span> 读取；无需写权限）。
                                  </>
                                )}
                              </p>
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!item.id) removeDraft(item.key);
                                  else setEditingKey(null);
                                }}
                                className="inline-flex h-8 items-center rounded-lg border border-border bg-surface px-3 text-[12px] font-medium text-muted hover:border-border-strong hover:text-text"
                              >
                                取消
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleFinishEditing()}
                                disabled={saving}
                                title="保存设置并完成编辑"
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-fg hover:brightness-105 disabled:cursor-wait disabled:opacity-60"
                              >
                                {saving ? (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2.2} aria-hidden />
                                ) : (
                                  <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
                                )}
                                完成编辑
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[13.5px] font-semibold text-text">
                                  {item.label}
                                </span>
                                <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-muted">
                                  {PLATFORM_LABELS[item.platform]}
                                </span>
                                {item.source === 'env' && (
                                  <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-faint">
                                    .env 只读
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-faint">
                                <span className="truncate">{item.baseUrl}</span>
                                <span className="inline-flex items-center gap-1">
                                  <ShieldCheck className="h-3 w-3" strokeWidth={1.8} aria-hidden />
                                  {item.tokenDecryptFailed ? (
                                    <span
                                      className="text-warning"
                                      title="已保存的令牌无法解密，通常是加密主密钥被更换或 .token.key 丢失"
                                    >
                                      令牌无法解密，请编辑重新填写
                                    </span>
                                  ) : item.hasToken ? (
                                    `令牌 ${item.tokenHint}`
                                  ) : (
                                    '未配置令牌'
                                  )}
                                </span>
                                <span>隐藏 {item.excludedRepos.length} 个仓库</span>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setEditingKey(item.key)}
                                aria-label={`编辑 ${item.label}`}
                                title="编辑化名 / 地址 / 令牌"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-text"
                              >
                                <Pencil className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveInstanceId((prev) => (prev === item.id ? null : prev));
                                  setRepoInstanceId((prev) => (prev === item.id ? null : prev));
                                  removeDraft(item.key);
                                }}
                                aria-label={`删除 ${item.label}`}
                                title="删除实例"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-warning"
                              >
                                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={addDraft}
                    className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-border-strong bg-surface/50 px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:border-accent/50 hover:text-text"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
                    添加平台（Gitea / GitHub）
                  </button>

                  <div className="mt-6">
                    <label className="eyebrow mb-2 block">工作台默认显示的平台</label>
                    <select
                      value={activeInstanceId ?? ''}
                      onChange={(event) => setActiveInstanceId(event.target.value || null)}
                      className="h-9 w-full max-w-sm rounded-lg border border-border bg-surface px-2.5 text-[12.5px] text-text focus:border-accent/50 focus:outline-none"
                    >
                      <option value="">全部平台（聚合显示）</option>
                      {instances.map((item) => (
                        <option key={item.key} value={item.id ?? ''}>
                          {item.label} · {PLATFORM_LABELS[item.platform]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 同步情况 + 自动同步间隔（合并自原「自动更新」分区） */}
                <div className="border-t border-border pt-7" aria-labelledby="section-sync">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <RefreshCw className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.9} aria-hidden />
                      <h3 id="section-sync" className="text-[14px] font-semibold tracking-[-0.01em] text-text">
                        同步情况
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          setStatusRefreshing(true);
                          await refreshSyncStatus();
                          setStatusRefreshing(false);
                        }}
                        disabled={statusRefreshing}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:opacity-50"
                      >
                        <RefreshCw className={cn('h-3 w-3', statusRefreshing && 'animate-spin')} strokeWidth={1.9} aria-hidden />
                        刷新状态
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleManualSync('__all__', null)}
                        disabled={instances.length === 0 || syncingInstanceIds.size > 0}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent/35 bg-accent/10 px-3 text-[12px] font-medium text-accent transition-colors hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <RefreshCw
                          className={cn('h-3 w-3', pendingSyncKeys.includes('__all__') && 'animate-spin')}
                          strokeWidth={2}
                          aria-hidden
                        />
                        全部立即同步
                      </button>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                    实时查看各平台的最近同步时间、缓存仓库数与同步结果，也可单独触发某个平台的同步。
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-faint">
                    <span>
                      已同步过 <span className="text-muted">{overallSyncStats.synced}</span> / {instances.length} 个平台
                    </span>
                    {overallSyncStats.syncing > 0 && (
                      <span className="text-accent">同步中 {overallSyncStats.syncing}</span>
                    )}
                    {overallSyncStats.error > 0 && (
                      <span className="text-warning">异常 {overallSyncStats.error}</span>
                    )}
                  </div>

                  {syncActionError && (
                    <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning/[0.07] px-3 py-2 text-[11.5px] leading-5 text-warning">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden />
                      {syncActionError}
                    </p>
                  )}

                  <div className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
                    {instances.length === 0 ? (
                      <p className="px-4 py-8 text-center text-[12px] text-faint">
                        尚未添加平台，添加平台并保存后即可查看同步情况。
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/70">
                        {instances.map((item) => {
                          const status = item.id ? syncStatusMap[item.id] : undefined;
                          const isSyncing = Boolean(status?.syncing) || pendingSyncKeys.includes(item.key) || pendingSyncKeys.includes('__all__');
                          const hasError = !isSyncing && Boolean(status?.lastError);

                          return (
                            <li key={`sync-${item.key}`} className="px-3.5 py-3">
                              <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  <span className="truncate text-[13px] font-semibold text-text">{item.label}</span>
                                  <span className="rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[10px] leading-4 text-muted">
                                    {PLATFORM_LABELS[item.platform]}
                                  </span>
                                  {isSyncing ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10.5px] font-medium text-accent">
                                      <LoaderCircle className="h-3 w-3 animate-spin" strokeWidth={2.2} aria-hidden />
                                      同步中
                                    </span>
                                  ) : hasError ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[10.5px] font-medium text-warning">
                                      <AlertCircle className="h-3 w-3" strokeWidth={2} aria-hidden />
                                      同步异常
                                    </span>
                                  ) : status?.lastSyncAt ? (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-muted">
                                      <CheckCircle2 className="h-3 w-3 text-accent" strokeWidth={2} aria-hidden />
                                      已同步
                                    </span>
                                  ) : (
                                    <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10.5px] text-faint">
                                      尚未同步
                                    </span>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => void handleManualSync(item.key, item.id ?? null)}
                                  disabled={!item.id || isSyncing || saving}
                                  title={item.id ? '清空缓存并立即同步该平台' : '新平台需先保存设置后才能同步'}
                                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-border bg-surface-2 px-2.5 text-[11.5px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <RefreshCw className={cn('h-3 w-3', isSyncing && 'animate-spin')} strokeWidth={2} aria-hidden />
                                  立即同步
                                </button>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                                <span title={status?.lastSyncAt ? formatDateTime(status.lastSyncAt) : undefined}>
                                  上次同步：
                                  {status?.lastSyncAt ? formatRelativeTime(status.lastSyncAt, now) : '暂无记录'}
                                </span>
                                {status?.lastDurationMs !== null && status?.lastDurationMs !== undefined && (
                                  <span>耗时 {(status.lastDurationMs / 1000).toFixed(1)}s</span>
                                )}
                                <span>
                                  缓存仓库：{status?.cachedRepos !== null && status?.cachedRepos !== undefined ? `${status.cachedRepos} 个` : '未建立'}
                                </span>
                                <span>隐藏 {item.excludedRepos.length} 个</span>
                              </div>

                              {hasError && status?.lastError && (
                                <p className="mt-1.5 break-words text-[11.5px] leading-5 text-warning">
                                  错误详情：{status.lastError}
                                  {status.lastErrorAt && (
                                    <span className="ml-1.5 text-faint">
                                      （{formatDateTime(status.lastErrorAt)}）
                                    </span>
                                  )}
                                </p>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* 自动同步间隔（原「自动更新」分区合并至此） */}
                  <div className="mt-6 rounded-xl border border-border bg-surface/60 p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-[13px] font-semibold text-text">自动同步间隔</h4>
                      <span className="font-mono text-[11px] text-faint">
                        当前：{formatInterval(autoRefreshSeconds)} · 保存设置后生效
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-6 text-muted">
                      由服务端后台按设定间隔自动拉取所有已连接实例的最新数据（关闭浏览器也会执行）；设为「关闭」则仅手动同步。网页仅在内容发生变化时自动无刷新更新并提示。
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-2" role="group" aria-label="自动同步间隔">
                      {AUTO_REFRESH_OPTIONS.map((seconds) => {
                        const active = autoRefreshSeconds === seconds;
                        return (
                          <button
                            key={seconds}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setAutoRefreshSeconds(seconds)}
                            className={cn(
                              'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-[12.5px] font-medium transition-colors',
                              active
                                ? 'border-accent/45 bg-accent/12 text-accent'
                                : 'border-border bg-surface text-muted hover:border-border-strong hover:text-text',
                            )}
                          >
                            {active && <Check className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />}
                            {formatInterval(seconds)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 连接仓库（合并自独立分区） */}
                <div className="border-t border-border pt-7" aria-labelledby="section-repos">
                  <div className="flex items-center gap-2.5">
                    <FolderGit2 className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.9} aria-hidden />
                    <h3 id="section-repos" className="text-[14px] font-semibold tracking-[-0.01em] text-text">
                      连接仓库
                    </h3>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                    按平台管理哪些仓库在工作台中展示；关闭的仓库不再采集与显示，可随时重新开启。默认聚合显示所有平台的仓库。
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <select
                      value={repoInstanceId ?? ''}
                      onChange={(event) => {
                        setRepoInstanceId(event.target.value || null);
                        setRepoQuery('');
                      }}
                      aria-label="选择平台以管理仓库"
                      className="h-9 rounded-lg border border-border bg-surface px-2.5 text-[12.5px] text-text focus:border-accent/50 focus:outline-none"
                    >
                      <option value="">全部平台（聚合显示）</option>
                      {instances.map((item) => (
                        <option key={item.key} value={item.id ?? ''}>
                          {item.label} · {PLATFORM_LABELS[item.platform]}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono text-[11px] text-faint">
                      展示 {connectedCount} / {repoOptions.length}
                    </span>
                  </div>

                  <div className="relative mt-3">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                    <input
                      type="text"
                      value={repoQuery}
                      onChange={(event) => setRepoQuery(event.target.value)}
                      placeholder="搜索仓库名、描述或平台…"
                      aria-label="搜索仓库"
                      className="h-9 w-full rounded-lg border border-border bg-surface pl-8 pr-3 text-[12px] text-text placeholder:text-faint focus:border-accent/50 focus:outline-none"
                    />
                  </div>

                  <div className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
                    {repoLoading ? (
                      <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-faint">
                        <LoaderCircle className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden />
                        正在加载仓库…
                      </div>
                    ) : filteredRepos.length === 0 ? (
                      <p className="px-4 py-8 text-center text-[12px] text-faint">
                        {repoOptions.length === 0 ? '所选平台暂无可用仓库或令牌未配置' : '没有匹配的仓库'}
                      </p>
                    ) : (
                      <ul className="divide-y divide-border/70">
                        {filteredRepos.map((repo) => {
                          const connected = isRepoConnected(repo);
                          return (
                            <li key={`${repo.instanceId}:${repo.fullName}`}>
                              <div className="flex items-center gap-3 px-3.5 py-2.5">
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={connected}
                                  aria-label={`${connected ? '隐藏' : '显示'}仓库 ${repo.fullName}`}
                                  onClick={() => toggleRepoConnection(repo)}
                                  className={cn(
                                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors',
                                    connected ? 'border-accent/50 bg-accent/80' : 'border-border bg-surface-3',
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform',
                                      connected ? 'translate-x-[18px]' : 'translate-x-[3px]',
                                    )}
                                  />
                                </button>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={cn(
                                        'truncate font-mono text-[12px] font-medium',
                                        connected ? 'text-text' : 'text-faint line-through',
                                      )}
                                      title={repo.fullName}
                                    >
                                      {repo.fullName}
                                    </span>
                                    {repoInstanceId === null && (
                                      <span className="shrink-0 rounded border border-border bg-surface-2 px-1.5 py-px font-mono text-[9.5px] leading-4 text-faint">
                                        {repo.instanceLabel}
                                      </span>
                                    )}
                                  </div>
                                  {repo.description && (
                                    <p className="mt-0.5 truncate text-[11px] text-faint" title={repo.description}>
                                      {repo.description}
                                    </p>
                                  )}
                                </div>
                                <a
                                  href={repo.htmlUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`在平台中打开 ${repo.fullName}`}
                                  title="在平台中打开"
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-text"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
                                </a>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              </section>
            )}

            {section === 'appearance' && (
              <section aria-labelledby="section-appearance" className="space-y-6">
                <div>
                  <h2 id="section-appearance" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
                    外观
                  </h2>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                    选择工作台的主题模式，点击后立即生效并保存在当前浏览器本地，无需点击「保存设置」。
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="主题模式">
                  {THEME_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const active = themeMode === option.mode;
                    return (
                      <button
                        key={option.mode}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setThemeMode(option.mode)}
                        className={cn(
                          'group flex flex-col rounded-xl border p-4 text-left transition-all',
                          active
                            ? 'border-accent/50 bg-accent/[0.08] shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.25)]'
                            : 'border-border bg-surface hover:border-border-strong hover:bg-surface-2',
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span
                            className={cn(
                              'inline-flex h-9 w-9 items-center justify-center rounded-lg border',
                              active
                                ? 'border-accent/40 bg-accent/15 text-accent'
                                : 'border-border bg-surface-2 text-muted group-hover:text-text',
                            )}
                          >
                            <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
                          </span>
                          <span
                            className={cn(
                              'inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border',
                              active ? 'border-accent bg-accent text-accent-fg' : 'border-border-strong',
                            )}
                            aria-hidden
                          >
                            {active && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                        </div>
                        <div className="mt-3 flex items-baseline gap-1.5">
                          <span className="text-[14px] font-semibold text-text">{option.title}</span>
                          <span className="font-mono text-[10.5px] text-faint">{option.subtitle}</span>
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-5 text-muted">{option.description}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-border bg-surface p-4 text-[12px] leading-6 text-muted">
                  <p className="flex flex-wrap items-center gap-2">
                    <span>当前模式：</span>
                    <span className="rounded border border-border bg-surface-2 px-2 py-0.5 font-mono text-[11.5px] text-text">
                      {themeMode}
                    </span>
                    <span className="text-faint">·</span>
                    <span>实际生效：</span>
                    <span className="font-medium text-text">
                      {effectiveTheme === 'dark' ? '黑夜' : '白天'}
                    </span>
                  </p>
                  <p className="mt-1.5 text-faint">
                    首屏加载时会按此偏好恢复主题以避免闪烁；顶栏右侧的月亮 / 太阳按钮也可快速在黑夜与白天间切换。
                  </p>
                </div>
              </section>
            )}

            {section === 'about' && (
              <section aria-labelledby="section-about" className="space-y-5">
                <div>
                  <h2 id="section-about" className="text-[17px] font-semibold tracking-[-0.02em] text-text">
                    配置说明
                  </h2>
                  <p className="mt-1.5 text-[12.5px] leading-6 text-muted">
                    仓库只读策略、手动标记存储、令牌安全策略与两类配置的边界、优先级。
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface p-4">
                  <h3 className="text-[13px] font-semibold text-text">仓库只读 · 手动标记仅存工作台</h3>
                  <p className="mt-2 text-[12px] leading-6 text-muted">
                    工作台对 Gitea / GitHub 上所有仓库<strong className="font-semibold text-text">全程只读</strong>，
                    不会写回 Topics、标签、文件或提交，令牌也不需要写权限。你在看板上手动标记的状态保存在工作台服务器的{' '}
                    <span className="font-mono text-text">data/manual-status.json</span> 中（随{' '}
                    <span className="font-mono text-text">./data</span> 卷持久化），与远端仓库完全隔离；
                    「恢复自动识别」仅清除这条本地标记。
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface p-4">
                  <h3 className="text-[13px] font-semibold text-text">令牌存储：加密保存</h3>
                  <p className="mt-2 text-[12px] leading-6 text-muted">
                    网页配置的令牌使用 <span className="font-mono text-text">AES-256-GCM</span>{' '}
                    加密后写入服务端 <span className="font-mono text-text">data/settings.json</span>，
                    密钥来自环境变量{' '}
                    <span className="font-mono text-text">WORKBENCH_ENCRYPTION_KEY</span>
                    {payload.envConfig.encryptionKeySource === 'env'
                      ? '（已配置，密钥不落盘）'
                      : '（未配置，已自动在数据目录生成 0600 权限的 .token.key，建议显式设置环境变量）'}
                    。浏览器仅拿到掩码，永不接触明文令牌。
                  </p>
                </div>

                <div className="rounded-xl border border-border bg-surface p-4">
                  <h3 className="text-[13px] font-semibold text-text">配置边界与优先级</h3>
                  <ul className="mt-2 space-y-2 text-[12px] leading-6 text-muted">
                    <li>
                      <span className="font-semibold text-text">.env（部署级，仅服务端读取）</span>：
                      <span className="font-mono text-text">GITEA_URL</span>、
                      <span className="font-mono text-text">GITEA_TOKEN</span>、
                      <span className="font-mono text-text">CACHE_TTL_SECONDS</span>、
                      <span className="font-mono text-text">WORKBENCH_ENCRYPTION_KEY</span>、
                      <span className="font-mono text-text">WORKBENCH_DATA_DIR</span> 等，需重启生效，网页只读展示。
                    </li>
                    <li>
                      <span className="font-semibold text-text">网页设置（工作台级，加密持久化）</span>：
                      多平台实例（化名 / 地址 / 令牌）、自动更新间隔、每实例仓库展示开关、默认实例。
                    </li>
                    <li>
                      <span className="font-semibold text-text">优先级</span>：网页中已配置实例时，以网页实例为准；
                      仅当网页无任何实例且 .env 同时有 URL 与 TOKEN 时，才用 .env 生成只读的「默认实例 (.env)」。
                      因此 .env 未填令牌也能先进网页配置；缓存 TTL 等始终由 .env 决定。
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-border bg-surface/60 p-4">
                  <h3 className="text-[13px] font-semibold text-text">当前 .env 只读状态</h3>
                  <div className="mt-2 space-y-1.5 font-mono text-[11.5px] text-muted">
                    <p>
                      GITEA_URL：{payload.envConfig.giteaUrl || <span className="text-faint">未配置</span>}
                    </p>
                    <p>
                      GITEA_TOKEN：{payload.envConfig.hasGiteaToken ? '已配置' : '未配置'}
                    </p>
                    <p>CACHE_TTL_SECONDS：{payload.envConfig.cacheTtlSeconds} 秒</p>
                  </div>
                </div>
              </section>
            )}
          </div>
        </main>
      </div>

      {/* 底部保存栏 */}
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-surface/85 px-4 py-3 sm:px-6">
        <span className="text-[11.5px] text-faint">
          {section === 'appearance'
            ? '主题偏好选择后立即生效，并已自动保存在浏览器本地'
            : hasChanges
              ? '有未保存的更改'
              : '所有更改均已保存'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3.5 text-[12.5px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-[12.5px] font-semibold text-accent-fg transition-[filter,transform] hover:brightness-105 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? (
              <LoaderCircle className="h-3.5 w-3.5 animate-spin" strokeWidth={2.2} aria-hidden />
            ) : (
              <Save className="h-3.5 w-3.5" strokeWidth={2.1} aria-hidden />
            )}
            {saving ? '保存中…' : '保存设置'}
          </button>
        </div>
      </footer>
    </div>
  );
}
