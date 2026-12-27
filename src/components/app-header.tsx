'use client';

import { GitBranch, Layers3, RefreshCw, Settings2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatClock, formatDateTime, formatRelativeTime } from '@/lib/format';
import type { InstanceView } from '@/lib/types';
import { ThemeToggle } from './theme-toggle';

interface AppHeaderProps {
  syncedAt: string | null;
  syncing: boolean;
  syncDisabled: boolean;
  onSync: () => void;
  onOpenSettings: () => void;
  instances: InstanceView[];
  activeInstanceId: string | null;
  onInstanceSwitch: (id: string | null) => void;
  now: number;
}

export function AppHeader({
  syncedAt,
  syncing,
  syncDisabled,
  onSync,
  onOpenSettings,
  instances,
  activeInstanceId,
  onInstanceSwitch,
  now,
}: AppHeaderProps) {
  const syncLabel = syncing
    ? '正在同步…'
    : syncedAt
      ? `${formatRelativeTime(syncedAt, now)} · ${formatClock(syncedAt)}`
      : '尚未同步';

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-accent text-accent-fg shadow-[0_0_0_1px_rgb(var(--accent)/0.35),0_8px_22px_-10px_rgb(var(--accent)/0.65)]">
            <GitBranch className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[15px] font-semibold leading-none tracking-[-0.015em] text-text">
                Gitea Workbench
              </span>
              <span
                title={`当前版本 v${process.env.NEXT_PUBLIC_APP_VERSION || '0.0.0'}`}
                className="hidden rounded border border-border px-1.5 py-px font-mono text-[9px] leading-[1.35] tracking-[0.06em] text-faint md:inline-block"
              >
                v{process.env.NEXT_PUBLIC_APP_VERSION || '0.0.0'}
              </span>
            </div>
            <p className="mt-1 hidden font-mono text-[9.5px] uppercase leading-none tracking-[0.17em] text-faint sm:block">
              Headless Git Console
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div className="mr-1 hidden flex-col items-end gap-1 md:flex" title={syncedAt ? formatDateTime(syncedAt) : undefined}>
            <span className="font-mono text-[9px] uppercase leading-none tracking-[0.17em] text-faint">
              Last Sync
            </span>
            <span
              className={cn(
                'text-[11.5px] leading-none text-muted',
                syncing && 'text-accent',
              )}
            >
              {syncLabel}
            </span>
          </div>

          {instances.length > 0 && (
            <div className="inline-flex h-9 min-w-0 items-center gap-1.5 rounded-lg border border-border bg-surface pl-2.5 pr-1.5 text-muted">
              <Layers3 className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.9} aria-hidden />
              <span className="eyebrow hidden shrink-0 lg:inline">平台切换</span>
              <select
                aria-label="平台切换"
                value={activeInstanceId ?? ''}
                onChange={(event) => onInstanceSwitch(event.target.value || null)}
                title="切换平台"
                className="h-full max-w-[130px] min-w-0 cursor-pointer bg-transparent pr-1 text-[12px] font-medium text-text focus:outline-none sm:max-w-[188px]"
              >
                <option value="">全部平台（聚合）</option>
                {instances.map((instance) => (
                  <option key={instance.id} value={instance.id}>
                    {instance.label} · {instance.platform === 'github' ? 'GitHub' : 'Gitea'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onSync}
            disabled={syncDisabled}
            title={syncDisabled ? (syncing ? '正在同步 Gitea 数据' : '请稍候…') : '清空缓存并重新拉取 Gitea 数据'}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-3 text-[12.5px] font-semibold text-accent-fg shadow-[0_6px_18px_-8px_rgb(var(--accent)/0.7)] transition-[filter,transform] hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none sm:px-3.5 sm:text-[13px]"
          >
            <RefreshCw
              className={cn('h-[15px] w-[15px]', syncing && 'animate-spin')}
              strokeWidth={2.2}
              aria-hidden
            />
            <span className="sm:hidden">{syncing ? '同步中' : '同步'}</span>
            <span className="hidden sm:inline">{syncing ? '同步中…' : '强制同步'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="打开工作台设置"
            title="设置：平台管理、外观与配置说明"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-text active:scale-[0.97]"
          >
            <Settings2 className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden />
          </button>

          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
