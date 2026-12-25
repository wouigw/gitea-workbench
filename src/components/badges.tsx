'use client';

import { TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

/** 手动 / 自动 微标 */
export function ModeBadge({ manual, className }: { manual: boolean; className?: string }) {
  if (manual) {
    return (
      <span
        title="状态由 Gitea Topic 手动指定"
        className={cn(
          'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-accent',
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-[2px] bg-accent" aria-hidden />
        手动
      </span>
    );
  }

  return (
    <span
      title="状态由自动规则识别"
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface-3/70 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted',
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full border border-faint" aria-hidden />
      自动
    </span>
  );
}

/** 吃灰预警黄标：进行中但超过 14 天未提交 */
export function StaleBadge({ className }: { className?: string }) {
  return (
    <span
      title="吃灰预警：项目处于进行中，但已超过 14 天没有提交"
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-warning',
        className,
      )}
    >
      <TriangleAlert className="h-2.5 w-2.5" strokeWidth={2.2} aria-hidden />
      吃灰预警
    </span>
  );
}

const LANGUAGE_COLORS: Record<string, string> = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572a5',
  Go: '#00add8',
  Rust: '#dea584',
  Java: '#b07219',
  Vue: '#41b883',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Shell: '#89e051',
  'C': '#8b949e',
  'C++': '#f34b7d',
  'C#': '#178600',
  Dart: '#00b4ab',
  Kotlin: '#a97bff',
  Swift: '#f05138',
  PHP: '#4f5d95',
  Ruby: '#701516',
  Svelte: '#ff3e00',
  Lua: '#000080',
  Dockerfile: '#384d54',
  Makefile: '#427819',
  'Jupyter Notebook': '#da5b0b',
  Astro: '#ff5a03',
  Zig: '#ec915c',
  Elixir: '#6e4a7e',
  Scala: '#c22d40',
  Haskell: '#5e5086',
  R: '#198ce7',
  TeX: '#3d6117',
  Nix: '#7e7eff',
  MDX: '#fcb32c',
  Handlebars: '#f7931e',
  PowerShell: '#012456',
  Objective_C: '#438eff',
  Assembly: '#6e4c13',
};

export function LanguageLabel({
  language,
  className,
  dotOnly = false,
}: {
  language: string | null;
  className?: string;
  dotOnly?: boolean;
}) {
  const color = language ? (LANGUAGE_COLORS[language] ?? '#8b949e') : 'rgb(var(--faint))';
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-faint', className)}>
      <span
        className="h-2 w-2 shrink-0 rounded-full ring-2 ring-surface-3"
        style={{ backgroundColor: color }}
        aria-hidden
      />
      {!dotOnly && (
        <span className="truncate text-[11.5px] text-muted">{language ?? '未标注语言'}</span>
      )}
    </span>
  );
}
