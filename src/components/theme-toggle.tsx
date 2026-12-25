'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const STORAGE_KEY = 'gitea-workbench-theme';

type Theme = 'dark' | 'light';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    const isDark = document.documentElement.classList.contains('dark');
    setTheme(isDark ? 'dark' : 'light');
  }, []);

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // 隐私模式下 localStorage 不可用时忽略，仅本次会话生效
    }
  }

  const label = theme === 'dark' ? '切换到浅色模式' : '切换到深色模式';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:text-text active:scale-[0.97]"
    >
      {theme === 'dark' ? (
        <Sun className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden />
      ) : (
        <Moon className="h-[17px] w-[17px]" strokeWidth={1.8} aria-hidden />
      )}
    </button>
  );
}
