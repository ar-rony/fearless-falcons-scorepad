/**
 * Theme mode with a persisted user override (system / light / dark).
 * The provider lives in the root layout; `useTheme` resolves the effective
 * scheme through it, falling back to the OS setting.
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { StorageKeys, getJson, setJson } from '@/services/local-store';

export type ThemeMode = 'system' | 'light' | 'dark';

interface ThemeModeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  scheme: 'light' | 'dark';
}

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const system = useSystemColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    void getJson<ThemeMode>(StorageKeys.themeMode).then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setModeState(saved);
      }
    });
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    void setJson(StorageKeys.themeMode, next);
  };

  const value = useMemo<ThemeModeContextValue>(
    () => ({
      mode,
      setMode,
      scheme: mode === 'system' ? (system === 'unspecified' ? 'light' : system) : mode,
    }),
    [mode, system],
  );

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

/** Effective light/dark scheme honouring the user's override. */
export function useEffectiveScheme(): 'light' | 'dark' {
  const ctx = useContext(ThemeModeContext);
  const system = useSystemColorScheme();
  if (!ctx) return system === 'unspecified' ? 'light' : system;
  return ctx.scheme;
}

export function useThemeModeControl(): { mode: ThemeMode; setMode: (m: ThemeMode) => void } {
  const ctx = useContext(ThemeModeContext);
  return {
    mode: ctx?.mode ?? 'system',
    setMode: ctx?.setMode ?? (() => undefined),
  };
}
