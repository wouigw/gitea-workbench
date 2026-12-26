'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  persistAndApplyTheme,
  readStoredThemeMode,
  resolveEffectiveTheme,
  type EffectiveTheme,
  type ThemeMode,
} from '@/lib/theme';

interface UseThemeResult {
  mode: ThemeMode;
  effectiveTheme: EffectiveTheme;
  setMode: (next: ThemeMode) => void;
}

export function useThemeMode(): UseThemeResult {
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [effectiveTheme, setEffectiveTheme] = useState<EffectiveTheme>('dark');

  useEffect(() => {
    const initial = readStoredThemeMode();
    setModeState(initial);
    setEffectiveTheme(applyThemeToDocument(initial));

    function syncFromStorage(next: ThemeMode) {
      setModeState(next);
      setEffectiveTheme(applyThemeToDocument(next));
    }

    function handleCustomEvent(event: Event) {
      const detail = (event as CustomEvent<ThemeMode>).detail;
      syncFromStorage(detail ?? readStoredThemeMode());
    }

    function handleStorageEvent(event: StorageEvent) {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        syncFromStorage(readStoredThemeMode());
      }
    }

    const media = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
    function handleMediaChange() {
      setModeState((current) => {
        if (current === 'auto') {
          setEffectiveTheme(applyThemeToDocument('auto'));
        }
        return current;
      });
    }

    window.addEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
    window.addEventListener('storage', handleStorageEvent);
    media?.addEventListener('change', handleMediaChange);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, handleCustomEvent);
      window.removeEventListener('storage', handleStorageEvent);
      media?.removeEventListener('change', handleMediaChange);
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    setEffectiveTheme(persistAndApplyTheme(next));
  }, []);

  return { mode, effectiveTheme, setMode };
}

export { resolveEffectiveTheme };
