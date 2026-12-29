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
import { cn } from '@/lib/cn';

export interface ErrorInfo {
  message: string;
  detail: string | null;
  code: string | null;
}

/* -------------------------------------------------------------------------- */
/* 加载骨架                                                                    */
/* -------------------------------------------------------------------------- */

export function DashboardSkeleton() {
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

export function ErrorState({ error, onRetry }: { error: ErrorInfo; onRetry: () => void }) {
  const notConfigured = error.code === 'NOT_CONFIGURED';
  const title =
    error.code === 'NOT_CONFIGURED'
      ? '还差一步：配置平台连接'
      : error.message ||
        (error.code === 'GITEA_AUTH'
          ? '平台鉴权失败'
          : error.code === 'GITEA_NETWORK'
            ? '无法连接平台实例'
            : error.code === 'GITEA_TIMEOUT'
              ? '平台响应超时'
              : error.code === 'GITEA_NOT_FOUND'
                ? '平台接口返回 404'
                : '暂时无法读取仓库数据');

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
              ? '请在右上角「设置」中添加 Gitea / GitHub 实例，或在项目根目录创建 .env 并填写连接信息。'
              : '请检查平台服务状态、访问令牌与网络连通性后重试。')}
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

        {error.code === 'GITEA_RATE_LIMIT' && (
          <p className="mx-auto mt-4 max-w-md rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-left text-[11.5px] leading-5 text-faint">
            平台 API 调用频次已达上限（常见于 GitHub）。可稍后重试，或在「设置 → 平台管理」中调大自动同步间隔、减少同时连接的仓库数量。
          </p>
        )}

        {error.code === 'GITEA_NOT_FOUND' && (
          <p className="mx-auto mt-4 max-w-md rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-left text-[11.5px] leading-5 text-faint">
            常见原因：Gitea 实例地址填成了个人主页地址。个人主页为{' '}
            <span className="font-mono text-muted">http://host:port/用户名</span> 时，
            应填写 <span className="font-mono text-muted">http://host:port</span>。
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
/* 空状态与初始化状态                                                          */
/* -------------------------------------------------------------------------- */

export function EmptyRepos({ onSync, syncing }: { onSync: () => void; syncing: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface/45 px-5 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-faint">
        <FolderGit2 className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </div>
      <h2 className="mt-4 text-[16px] font-semibold tracking-[-0.015em] text-text">
        当前平台还没有仓库
      </h2>
      <p className="mt-2 max-w-sm text-[12.5px] leading-6 text-muted">
        在已连接的 Gitea / GitHub 平台创建仓库并完成首次提交后，点击「强制同步」即可在这里看到它。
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

export function InitialSyncBanner() {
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

export function NoMatches({ onReset }: { onReset: () => void }) {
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
