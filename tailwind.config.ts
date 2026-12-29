import type { Config } from 'tailwindcss';

// Design "Stepal": creme quente, cartões brancos arredondados com sombra leve,
// tipografia arredondada (Nunito) e verde como cor principal. Os valores reais
// ficam em variáveis CSS (app/globals.css).
//
// Os nomes de token vêm da versão anterior e continuam valendo:
//   text-ink   → texto escuro           bg-ink     → verde principal (sólido)
//   border-ink → linha bege suave        bg-paper   → cartão branco
//   bg-paper-2 → bege de apoio           done/part/low/hi → semânticas
const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './contexts/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      // Monitores grandes: o conteúdo ocupa a largura toda (AppShell) e os
      // cartões se dividem em mais colunas.
      screens: { '3xl': '1800px', '4xl': '2300px' },
      colors: {
        ink: {
          DEFAULT: 'var(--ink)',
          2: 'var(--ink-2)',
          3: 'var(--ink-3)',
        },
        paper: {
          DEFAULT: 'var(--paper)',
          2: 'var(--paper-2)',
          3: 'var(--paper-3)',
        },
        rule: {
          DEFAULT: 'var(--line)',
          soft: 'var(--line-soft)',
        },
        done: { DEFAULT: 'var(--c-done)', soft: 'var(--c-done-soft)' },
        part: { DEFAULT: 'var(--c-part)', soft: 'var(--c-part-soft)' },
        low:  { DEFAULT: 'var(--c-low)',  soft: 'var(--c-low-soft)' },
        hi:   { DEFAULT: 'var(--c-hi)',   soft: 'var(--c-hi-soft)' },
        'on-hi': 'var(--on-hi)',
        cream: 'var(--bg)',
        // compatibilidade com classes antigas
        tamagochi: {
          950: 'var(--ink)',
          900: 'var(--ink)',
          800: 'var(--ink-2)',
          700: 'var(--ink-2)',
          500: 'var(--c-done)',
          400: 'var(--c-done)',
          300: 'var(--ink)',
          200: 'var(--c-low)',
        },
      },
      // "Tinta" sólida vira o verde principal; bordas de tinta viram linha bege.
      backgroundColor: {
        ink: { DEFAULT: 'var(--c-done)', 2: 'var(--ink-2)', 3: 'var(--ink-3)' },
      },
      borderColor: {
        ink: { DEFAULT: 'var(--line)', 2: 'var(--line)', 3: 'var(--line)' },
      },
      // Texto semântico usa um tom mais escuro para ter contraste no branco.
      textColor: {
        done: { DEFAULT: 'var(--t-done)', soft: 'var(--c-done-soft)' },
        part: { DEFAULT: 'var(--t-part)', soft: 'var(--c-part-soft)' },
        low:  { DEFAULT: 'var(--t-low)',  soft: 'var(--c-low-soft)' },
        hi:   { DEFAULT: 'var(--t-hi)',   soft: 'var(--c-hi-soft)' },
      },
      fontFamily: {
        sans: ['Nunito', 'ui-rounded', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['Nunito', 'ui-rounded', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(92, 70, 40, 0.04), 0 6px 24px -6px rgba(92, 70, 40, 0.10)',
        'card-lg': '0 2px 4px rgba(92, 70, 40, 0.05), 0 18px 48px -12px rgba(92, 70, 40, 0.22)',
        hard: '0 1px 2px rgba(92, 70, 40, 0.04), 0 6px 24px -6px rgba(92, 70, 40, 0.10)',
        'hard-sm': '0 1px 2px rgba(92, 70, 40, 0.06), 0 2px 8px -2px rgba(92, 70, 40, 0.10)',
        'hard-lg': '0 2px 4px rgba(92, 70, 40, 0.05), 0 18px 48px -12px rgba(92, 70, 40, 0.22)',
        glow: '0 6px 18px -4px rgba(47, 191, 108, 0.45)',
      },
      borderWidth: {
        2: '1px',
        3: '1px',
      },
      borderRadius: {
        card: '20px',
      },
      letterSpacing: {
        label: '0.08em',
        brand: '0.02em',
      },
    },
  },
  plugins: [],
};

export default config;
