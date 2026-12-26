export const THEME_STORAGE_KEY = 'gitea-workbench-theme';
export const THEME_CHANGE_EVENT = 'gitea-workbench-theme-change';

export const THEME_MODES = ['auto', 'dark', 'light'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type EffectiveTheme = 'dark' | 'light';

/** 读取持久化值：仅 auto / light / dark 合法；未设置或非法时默认黑夜（dark），与首屏默认一致 */
export function normalizeThemeMode(value: unknown): ThemeMode {
  if (value === 'auto' || value === 'light' || value === 'dark') return value;
  return 'dark';
}

export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveEffectiveTheme(mode: ThemeMode, prefersDark = systemPrefersDark()): EffectiveTheme {
  if (mode === 'dark' || mode === 'light') return mode;
  return prefersDark ? 'dark' : 'light';
}

export function readStoredThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    return normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'dark';
  }
}

/** 将主题模式应用到 <html> 的 .dark class，返回实际生效的深/浅色 */
export function applyThemeToDocument(mode: ThemeMode): EffectiveTheme {
  const effective = resolveEffectiveTheme(mode);
  document.documentElement.classList.toggle('dark', effective === 'dark');
  document.documentElement.dataset.theme = mode;
  return effective;
}

/** 保存主题偏好到浏览器本地并立即应用（外观不依赖服务端保存） */
export function persistAndApplyTheme(mode: ThemeMode): EffectiveTheme {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // 隐私模式下 localStorage 不可用时忽略，仅本次会话生效
  }
  const effective = applyThemeToDocument(mode);
  window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: mode }));
  return effective;
}
