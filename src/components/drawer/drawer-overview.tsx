'use client';

import { Circle, CircleCheck, ExternalLink, FileText, TriangleAlert } from 'lucide-react';
import { EmptyBlock, Metric, SectionHeading } from '@/components/drawer/drawer-sections';
import { MarkdownView } from '@/components/markdown-view';
import { cn } from '@/lib/cn';
import { buildRepoFileUrl } from '@/lib/repo-url';
import type { Project } from '@/lib/types';

export function DrawerOverview({ project }: { project: Project }) {
  const todo = project.todo;
  const hasReadme = Boolean(project.readme && project.readme.trim());
  const platformLabel = project.instanceLabel || '平台';
  const readmeUrl = buildRepoFileUrl(project, 'README.md');

  return (
    <div className="space-y-8">
      <section aria-labelledby="drawer-summary-heading">
        <SectionHeading
          index="01"
          title="近况总结"
          english="Template Summary"
          id="drawer-summary-heading"
        />

        <div className="rounded-xl border border-accent/20 bg-accent/[0.045] p-4 sm:p-5">
          <p className="text-[15px] leading-[1.8] tracking-[-0.005em] text-text">
            {project.summary}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-accent/15 pt-3.5">
            <Metric label="近 7 天提交" value={`${project.commitsLast7d} 次`} />
            <Metric label="近 30 天提交" value={`${project.commitsLast30d} 次`} />
            <Metric label="累计提交" value={`${project.totalCommits} 次`} />
          </div>

          {project.warning && (
            <p className="mt-3.5 flex items-start gap-1.5 border-t border-accent/15 pt-3 text-[11.5px] leading-4 text-warning">
              <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2} aria-hidden />
              数据提示：{project.warning}
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="drawer-readme-heading">
        <SectionHeading
          index="02"
          title="README"
          english="Markdown"
          id="drawer-readme-heading"
          action={
            hasReadme ? (
              <a
                href={readmeUrl}
                target="_blank"
                rel="noopener noreferrer"
                title={`在 ${platformLabel} 中查看 README.md`}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-surface px-2 text-[11px] font-medium leading-none text-muted transition-colors hover:border-accent/40 hover:text-text"
              >
                <span className="sm:hidden">{platformLabel} 查看</span>
                <span className="hidden sm:inline">在 {platformLabel} 查看 README</span>
                <ExternalLink className="h-3 w-3" strokeWidth={1.9} aria-hidden />
              </a>
            ) : (
              <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] leading-none text-faint">
                README.md
              </span>
            )
          }
        />

        {hasReadme ? (
          <div className="rounded-xl border border-border bg-surface px-4 py-5 sm:px-6 sm:py-6">
            <MarkdownView content={project.readme ?? ''} project={project} />
          </div>
        ) : (
          <EmptyBlock
            icon={FileText}
            title="暂无 README.md"
            description="在仓库根目录添加 README.md 后，点击「刷新」或「强制同步」即可在这里看到渲染结果。"
          />
        )}
      </section>

      {todo && (
        <section aria-labelledby="drawer-todo-heading" className="pb-2">
          <SectionHeading
            index="03"
            title="Todo 清单"
            english="Read-only"
            id="drawer-todo-heading"
            action={
              <span className="shrink-0 rounded-md border border-border bg-surface px-2 py-1 font-mono text-[10px] leading-none text-faint">
                {todo.source}
              </span>
            }
          />

          <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-mono text-[26px] font-medium leading-none tracking-[-0.04em] text-text">
                  {todo.completed}
                  <span className="text-faint"> / {todo.total}</span>
                </p>
                <p className="mt-2.5 text-[11.5px] text-faint">已完成任务 · {todo.progress}%</p>
              </div>
              <span className="rounded-md border border-border bg-surface-2 px-2 py-1 text-[10.5px] leading-none text-faint">
                只读 · 自动解析
              </span>
            </div>

            <div
              className="mt-4 h-2 overflow-hidden rounded-full bg-surface-3"
              role="progressbar"
              aria-label="Todo 完成进度"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={todo.progress}
            >
              <div
                className={cn(
                  'h-full rounded-full transition-[width] duration-500 ease-out',
                  todo.completed >= todo.total ? 'bg-st-done' : 'bg-accent',
                )}
                style={{ width: `${Math.min(100, Math.max(0, todo.progress))}%` }}
              />
            </div>

            <ul className="mt-4 max-h-[310px] space-y-0.5 overflow-y-auto pr-1">
              {todo.items.map((item, index) => (
                <li
                  key={`${index}-${item.text}`}
                  className="flex items-start gap-2.5 rounded-lg px-1.5 py-1.5"
                >
                  {item.done ? (
                    <CircleCheck
                      className="mt-[3px] h-4 w-4 shrink-0 text-accent"
                      strokeWidth={1.9}
                      aria-hidden
                    />
                  ) : (
                    <Circle
                      className="mt-[3px] h-4 w-4 shrink-0 text-faint"
                      strokeWidth={1.7}
                      aria-hidden
                    />
                  )}
                  <span
                    className={cn(
                      'text-[13px] leading-[1.65]',
                      item.done
                        ? 'text-faint line-through decoration-faint/50'
                        : 'text-text/90',
                    )}
                  >
                    {item.text}
                  </span>
                </li>
              ))}
            </ul>

            {todo.total > todo.items.length && (
              <p className="mt-3 border-t border-border/70 pt-3 text-[11.5px] text-faint">
                仅展示前 {todo.items.length} 条，共 {todo.total} 项任务
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
