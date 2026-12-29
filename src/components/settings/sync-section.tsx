'use client';

import { AlertCircle, Check, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { PLATFORM_LABELS } from '@/lib/platform';
import { AUTO_REFRESH_OPTIONS, type InstanceSyncStatus } from '@/lib/types';
import { formatInterval, type InstanceDraft } from './types';

interface SyncSectionProps {
  instances: InstanceDraft[];
  syncStatusMap: Record<string, InstanceSyncStatus>;
  pendingSyncKeys: string[];
  syncingInstanceIds: Set<string>;
  syncActionError: string | null;
  statusRefreshing: boolean;
  saving: boolean;
  autoRefreshSeconds: number;
  now: number;
  onRefreshStatus: () => void;
  onManualSync: (targetKey: string, instanceId: string | null) => void;
  onAutoRefreshChange: (seconds: number) => void;
}

export function SyncSection({
  instances,
  syncStatusMap,
  pendingSyncKeys,
  syncingInstanceIds,
  syncActionError,
  statusRefreshing,
  saving,
  autoRefreshSeconds,
  now,
  onRefreshStatus,
  onManualSync,
  onAutoRefreshChange,
}: SyncSectionProps) {
  const statusList = instances
    .map((item) => (item.id ? syncStatusMap[item.id] : undefined))
    .filter((item): item is InstanceSyncStatus => Boolean(item));
  const overallSyncStats = {
    syncing: statusList.filter((item) => item.syncing).length,
    error: statusList.filter((item) => !item.syncing && item.lastError).length,
    synced: statusList.filter((item) => item.lastSyncAt !== null).length,
  };

  return (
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
            onClick={onRefreshStatus}
            disabled={statusRefreshing}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 text-[12px] font-medium text-muted transition-colors hover:border-border-strong hover:text-text disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3 w-3', statusRefreshing && 'animate-spin')} strokeWidth={1.9} aria-hidden />
            刷新状态
          </button>
          <button
            type="button"
            onClick={() => onManualSync('__all__', null)}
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
              const isSyncing =
                Boolean(status?.syncing) ||
                pendingSyncKeys.includes(item.key) ||
                pendingSyncKeys.includes('__all__');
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
                      onClick={() => onManualSync(item.key, item.id ?? null)}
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
                      缓存仓库：
                      {status?.cachedRepos !== null && status?.cachedRepos !== undefined
                        ? `${status.cachedRepos} 个`
                        : '未建立'}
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
                onClick={() => onAutoRefreshChange(seconds)}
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
  );
}
