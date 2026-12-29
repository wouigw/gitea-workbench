'use client';

import { ExternalLink, FolderGit2, LoaderCircle, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { PLATFORM_LABELS } from '@/lib/platform';
import type { InstanceDraft, RepoOptionWithInstance } from './types';

interface ReposSectionProps {
  instances: InstanceDraft[];
  repoInstanceId: string | null;
  repoOptions: RepoOptionWithInstance[];
  filteredRepos: RepoOptionWithInstance[];
  connectedCount: number;
  repoLoading: boolean;
  repoQuery: string;
  onRepoInstanceChange: (id: string | null) => void;
  onRepoQueryChange: (query: string) => void;
  isRepoConnected: (repo: RepoOptionWithInstance) => boolean;
  onToggleRepoConnection: (repo: RepoOptionWithInstance) => void;
}

export function ReposSection({
  instances,
  repoInstanceId,
  repoOptions,
  filteredRepos,
  connectedCount,
  repoLoading,
  repoQuery,
  onRepoInstanceChange,
  onRepoQueryChange,
  isRepoConnected,
  onToggleRepoConnection,
}: ReposSectionProps) {
  return (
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
            onRepoInstanceChange(event.target.value || null);
            onRepoQueryChange('');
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
          onChange={(event) => onRepoQueryChange(event.target.value)}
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
                      onClick={() => onToggleRepoConnection(repo)}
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
  );
}
