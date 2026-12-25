'use client';

import { CircleCheck, CirclePlay, Layers, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatClock, formatRelativeTime } from '@/lib/format';
import type { Project } from '@/lib/types';

type Tone = 'neutral' | 'accent' | 'done';

const TONE_ICON: Record<Tone, string> = {
  neutral: 'border-border bg-surface-2 text-muted',
  accent: 'border-accent/20 bg-accent/10 text-accent',
  done: 'border-st-done/20 bg-st-done/10 text-st-done',
};

function StatCard({
  code,
  label,
  value,
  footnote,
  icon: Icon,
  tone,
}: {
  code: string;
  label: string;
  value: number;
  footnote: string;
  icon: LucideIcon;
  tone: Tone;
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-surface p-4 transition-colors duration-200 hover:border-border-strong sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{code}</p>
          <p className="mt-2.5 text-[12.5px] font-medium leading-none text-muted">{label}</p>
        </div>
        <span
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
            TONE_ICON[tone],
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden />
        </span>
      </div>

      <p className="mt-4 font-mono text-[32px] font-medium leading-none tracking-[-0.045em] tabular-nums text-text">
        {value}
      </p>

      <p className="mt-3 truncate text-[11.5px] leading-4 text-faint" title={footnote}>
        {footnote}
      </p>
    </div>
  );
}

interface OverviewStatsProps {
  projects: Project[];
  syncedAt: string | null;
  now: number;
}

export function OverviewStats({ projects, syncedAt, now }: OverviewStatsProps) {
  const total = projects.length;
  const idea = projects.filter((project) => project.status === 'idea').length;
  const paused = projects.filter((project) => project.status === 'paused').length;
  const activeProjects = projects.filter((project) => project.status === 'active');
  const doneProjects = projects.filter((project) => project.status === 'done');

  const manualActive = activeProjects.filter((project) => project.manual).length;
  const autoActive = activeProjects.length - manualActive;
  const archivedDone = doneProjects.filter((project) => project.archived).length;

  const cards: Array<{
    code: string;
    label: string;
    value: number;
    footnote: string;
    icon: LucideIcon;
    tone: Tone;
  }> = [
    {
      code: 'TOTAL REPOS',
      label: '总项目数',
      value: total,
      footnote: total === 0 ? '等待首次同步' : `${idea} 个立项 · ${paused} 个搁置`,
      icon: Layers,
      tone: 'neutral',
    },
    {
      code: 'ACTIVE',
      label: '进行中',
      value: activeProjects.length,
      footnote:
        activeProjects.length === 0
          ? '当前没有进行中的项目'
          : `${manualActive} 个手动 · ${autoActive} 个自动`,
      icon: CirclePlay,
      tone: 'accent',
    },
    {
      code: 'DONE',
      label: '已完结',
      value: doneProjects.length,
      footnote:
        doneProjects.length === 0 ? '尚无完结项目' : `其中 ${archivedDone} 个已在 Gitea 归档`,
      icon: CircleCheck,
      tone: 'done',
    },
  ];

  const syncedLabel = syncedAt
    ? `${formatRelativeTime(syncedAt, now)} · ${formatClock(syncedAt)}`
    : '尚未同步';

  return (
    <section aria-label="数据概览" className="relative">
      <div
        className="pointer-events-none absolute -inset-x-4 -top-8 h-72 grid-backdrop sm:-inset-x-8"
        aria-hidden
      />

      <div className="relative">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="eyebrow">Overview</span>
              <span className="h-px w-8 bg-border-strong" aria-hidden />
            </div>
            <h1 className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.035em] text-text sm:text-[30px]">
              项目全景
            </h1>
            <p className="mt-3 max-w-xl text-[13px] leading-5 text-muted">
              从 Gitea 自动采集提交、清单与元数据，项目状态一目了然。
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1.5 text-right md:hidden">
            <span className="eyebrow">Last Sync</span>
            <span className="text-[11.5px] leading-none text-muted">{syncedLabel}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:gap-4">
          {cards.map((card) => (
            <StatCard key={card.code} {...card} />
          ))}
        </div>
      </div>
    </section>
  );
}
