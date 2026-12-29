'use client';

import { ExternalLink, Info, LoaderCircle, Palette, Save, Server, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutSection } from '@/components/settings/about-section';
import { AppearanceSection } from '@/components/settings/appearance-section';
import { InstancesListSection } from '@/components/settings/instances-section';
import { ReposSection } from '@/components/settings/repos-section';
import { SyncSection } from '@/components/settings/sync-section';
import {
  makeDraftKey,
  toDraft,
  type InstanceDraft,
  type NavSection,
  type RepoOptionWithInstance,
} from '@/components/settings/types';
import { useNow } from '@/hooks/use-now';
import { useThemeMode } from '@/hooks/use-theme';
import { describeError, fetchSettings, fetchSyncStatus, forceSync } from '@/lib/client-api';
import { cn } from '@/lib/cn';
import { PLATFORM_LABELS } from '@/lib/platform';
import type { InstanceSyncStatus, SettingsPayload, SettingsSaveInput } from '@/lib/types';

const GITHUB_REPO_URL = 'https://github.com/wouigw/gitea-workbench';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Server }> = [
  { id: 'instances', label: '平台管理', icon: Server },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'about', label: '配置说明', icon: Info },
];

interface SettingsViewProps {
  payload: SettingsPayload;
  saving: boolean;
  onClose: () => void;
  onSave: (input: SettingsSaveInput) => void | Promise<boolean>;
  onSynced?: () => void;
}

export function SettingsView({ payload, saving, onClose, onSave, onSynced }: SettingsViewProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [section, setSection] = useState<NavSection>('instances');
  const now = useNow(30_000);
  const { mode: themeMode, effectiveTheme, setMode: setThemeMode } = useThemeMode();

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

  const [repoInstanceId, setRepoInstanceId] = useState<string | null>(null);
  const [repoOptions, setRepoOptions] = useState<RepoOptionWithInstance[]>([]);
  const [repoLoading, setRepoLoading] = useState(false);
  const [repoQuery, setRepoQuery] = useState('');

  const savedInstanceIds = useMemo(
    () => instances.map((item) => item.id).filter((id): id is string => Boolean(id)),
    [instances],
  );
  const savedIdsKey = savedInstanceIds.join(',');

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
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        if (hasChangesRef.current && !window.confirm('有未保存的更改，确定放弃并关闭设置吗？')) {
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
      `${repo.fullName} ${repo.description} ${repo.instanceLabel}`.toLowerCase().includes(keyword),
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
      setSyncStatusMap(
        Object.fromEntries(result.syncStatus.map((item) => [item.instanceId, item])),
      );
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

  function updateDraft(key: string, patch: Partial<InstanceDraft>) {
    setInstances((previous) =>
      previous.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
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

  function removeDraft(key: string, id?: string) {
    setActiveInstanceId((prev) => (id && prev === id ? null : prev));
    setRepoInstanceId((prev) => (id && prev === id ? null : prev));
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
      activeInstanceId:
        activeInstanceId && instances.some((i) => i.id === activeInstanceId)
          ? activeInstanceId
          : null,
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
            <span className="font-mono text-[10.5px] leading-4 text-faint" title="当前版本">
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

        <main className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-9 sm:py-8">
          <div className="mx-auto max-w-[760px]">
            {section === 'instances' && (
              <section aria-labelledby="section-instances" className="space-y-8">
                <InstancesListSection
                  instances={instances}
                  editingKey={editingKey}
                  activeInstanceId={activeInstanceId}
                  needsSetup={payload.needsSetup}
                  saving={saving}
                  onEdit={setEditingKey}
                  onUpdateDraft={updateDraft}
                  onAddDraft={addDraft}
                  onRemoveDraft={removeDraft}
                  onFinishEditing={handleFinishEditing}
                  onActiveInstanceChange={setActiveInstanceId}
                />

                <SyncSection
                  instances={instances}
                  syncStatusMap={syncStatusMap}
                  pendingSyncKeys={pendingSyncKeys}
                  syncingInstanceIds={syncingInstanceIds}
                  syncActionError={syncActionError}
                  statusRefreshing={statusRefreshing}
                  saving={saving}
                  autoRefreshSeconds={autoRefreshSeconds}
                  now={now}
                  onRefreshStatus={async () => {
                    setStatusRefreshing(true);
                    await refreshSyncStatus();
                    setStatusRefreshing(false);
                  }}
                  onManualSync={(key, id) => void handleManualSync(key, id)}
                  onAutoRefreshChange={setAutoRefreshSeconds}
                />

                <ReposSection
                  instances={instances}
                  repoInstanceId={repoInstanceId}
                  repoOptions={repoOptions}
                  filteredRepos={filteredRepos}
                  connectedCount={connectedCount}
                  repoLoading={repoLoading}
                  repoQuery={repoQuery}
                  onRepoInstanceChange={setRepoInstanceId}
                  onRepoQueryChange={setRepoQuery}
                  isRepoConnected={isRepoConnected}
                  onToggleRepoConnection={toggleRepoConnection}
                />
              </section>
            )}

            {section === 'appearance' && (
              <AppearanceSection
                themeMode={themeMode}
                effectiveTheme={effectiveTheme}
                onSelectTheme={setThemeMode}
              />
            )}

            {section === 'about' && <AboutSection envConfig={payload.envConfig} />}
          </div>
        </main>
      </div>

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
