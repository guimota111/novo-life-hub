'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

// Dois modos do painel e-ink: "color" (Spectra 6: amarelo/azul/verde/vermelho)
// e "bw" (preto e branco com hachuras). A classe vai no <html>; o script inline
// em app/layout.tsx aplica a escolha salva antes da primeira pintura.
export type ThemeMode = 'color' | 'bw';

export const THEME_KEY = 'tamagochi-theme-mode';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'color',
  setMode: () => {},
  toggle: () => {},
});

function applyMode(mode: ThemeMode) {
  const root = document.documentElement;
  root.classList.toggle('bw', mode === 'bw');
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('color');

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_KEY);
    const initial: ThemeMode = saved === 'bw' ? 'bw' : 'color';
    setModeState(initial);
    applyMode(initial);
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    applyMode(m);
    try { window.localStorage.setItem(THEME_KEY, m); } catch { /* storage bloqueado */ }
  }, []);

  const toggle = useCallback(() => setMode(mode === 'bw' ? 'color' : 'bw'), [mode, setMode]);

  return <ThemeContext.Provider value={{ mode, setMode, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
