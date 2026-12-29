'use client';

import { ExternalLink, GitCommitHorizontal } from 'lucide-react';
import { EmptyBlock, SectionHeading } from '@/components/drawer/drawer-sections';
import { formatDateKey, formatDateTime, formatRelativeTime } from '@/lib/format';
import { buildCommitUrl, buildRepoCommitsUrl } from '@/lib/repo-url';
import type { Project } from '@/lib/types';

export function DrawerCommits({ project, now }: { project: Project; now: number }) {
  const platformLabel = project.instanceLabel || '平台';
  const commitsUrl = buildRepoCommitsUrl(project);

  return (
    <section aria-labelledby="drawer-commits-heading">
      <SectionHeading
        index="01"
        title="最近提交"
        english="Recent Commits"
        id="drawer-commits-heading"
        action={
          project.empty ? undefined : (
            <a
              href={commitsUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={`在 ${platformLabel} 中查看完整提交历史`}
              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-[11px] font-medium leading-none text-muted transition-colors hover:border-accent/40 hover:text-text"
            >
              查看全部提交
              <ExternalLink className="h-3 w-3" strokeWidth={1.9} aria-hidden />
            </a>
          )
        }
      />

      {project.commits.length === 0 ? (
        <EmptyBlock
          icon={GitCommitHorizontal}
          title="暂无提交记录"
          description={
            project.empty
              ? '这是一个空仓库，完成首次提交后即可在这里看到提交历史。'
              : '未能读取到提交记录，可稍后刷新重试。'
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <ol>
              {project.commits.map((commit) => {
                const commitUrl = commit.htmlUrl || buildCommitUrl(project, commit.sha);
                return (
                  <li key={commit.sha} className="border-b border-border/70 last:border-b-0">
                    <a
                      href={commitUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`在 ${platformLabel} 中查看该提交`}
                      aria-label={`在 ${platformLabel} 中查看提交 ${commit.shortSha}：${commit.message}`}
                      className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/70 focus-visible:bg-surface-2/70 sm:gap-3.5 sm:px-5"
                    >
                      <span
                        className="mt-0.5 inline-flex h-6 shrink-0 items-center rounded-md border border-border bg-surface-2 px-1.5 font-mono text-[10.5px] leading-none text-muted transition-colors group-hover:border-accent/45 group-hover:text-accent"
                        title={commit.sha}
                      >
                        {commit.shortSha}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[13px] leading-[1.6] text-text">
                          {commit.message}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-none text-faint">
                          {commit.author && (
                            <>
                              <span className="max-w-[160px] truncate">{commit.author}</span>
                              <span aria-hidden>·</span>
                            </>
                          )}
                          <span title={formatDateTime(commit.date)}>
                            {formatRelativeTime(commit.date, now)}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="font-mono">{formatDateKey(commit.date)}</span>
                        </div>
                      </div>
                      <ExternalLink
                        className="mt-1 h-3.5 w-3.5 shrink-0 text-faint transition-colors group-hover:text-accent"
                        strokeWidth={1.9}
                        aria-hidden
                      />
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
          {project.totalCommits > project.commits.length && (
            <p className="mt-3 text-center text-[11.5px] text-faint">
              已展示最近 {project.commits.length} 条，共 {project.totalCommits} 次提交
            </p>
          )}
        </>
      )}
    </section>
  );
}
