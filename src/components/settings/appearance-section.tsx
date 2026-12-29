'use client';

import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { ThemeMode } from '@/lib/theme';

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

interface AppearanceSectionProps {
  themeMode: ThemeMode;
  effectiveTheme: 'dark' | 'light';
  onSelectTheme: (mode: ThemeMode) => void;
}

export function AppearanceSection({
  themeMode,
  effectiveTheme,
  onSelectTheme,
}: AppearanceSectionProps) {
  return (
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
              onClick={() => onSelectTheme(option.mode)}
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
  );
}
