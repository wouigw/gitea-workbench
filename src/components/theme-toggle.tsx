'use client';

import { Moon, Sun } from 'lucide-react';
import { useThemeMode } from '@/hooks/use-theme';

export function ThemeToggle() {
  const { mode, effectiveTheme, setMode } = useThemeMode();
  const isDark = effectiveTheme === 'dark';
  const label = isDark ? '切换到白天模式' : '切换到黑夜模式';
  const title =
    mode === 'auto'
      ? `当前跟随系统（${isDark ? '黑夜' : '白天'}），点击固定为${isDark ? '白天' : '黑夜'}`
      : label;

  return (
    <button
      type="button"
      onClick={() => setMode(isDark ? 'light' : 'dark')}
      aria-label={label}
      title={title}
      className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-text active:scale-[0.97]"
    >
      {isDark ? (
        <Sun className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden />
      ) : (
        <Moon className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden />
      )}
      {mode === 'auto' && (
        <span
          className="absolute bottom-1 right-1 h-1 w-1 rounded-full bg-accent"
          aria-hidden
        />
      )}
    </button>
  );
}
