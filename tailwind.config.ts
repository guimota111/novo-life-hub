import type { Config } from 'tailwindcss';

// Design "Painel e-ink": papel branco, tinta preta, hachuras e quatro cores
// semânticas (feito / parcial / baixo / destaque). Os valores reais ficam em
// variáveis CSS (app/globals.css) para alternar entre os modos P&B e Cor.
const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './contexts/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: 'var(--ink)',
          2: 'var(--ink-2)',
          3: 'var(--ink-3)',
        },
        paper: {
          DEFAULT: 'var(--paper)',
          2: 'var(--paper-2)',
        },
        rule: {
          DEFAULT: 'var(--ink)',
          soft: 'var(--rule-soft)',
        },
        done: 'var(--c-done)',
        part: 'var(--c-part)',
        low: 'var(--c-low)',
        hi: 'var(--c-hi)',
        'on-hi': 'var(--on-hi)',
        // compatibilidade com classes antigas ainda não migradas
        tamagochi: {
          950: '#000000',
          900: '#000000',
          800: '#1a1a1a',
          700: '#333333',
          500: 'var(--c-part)',
          400: 'var(--c-part)',
          300: 'var(--ink)',
          200: 'var(--c-low)',
        },
      },
      fontFamily: {
        sans: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        hard: '4px 4px 0 0 var(--ink)',
        'hard-sm': '2px 2px 0 0 var(--ink)',
        'hard-lg': '8px 8px 0 0 var(--ink)',
        glow: 'none',
      },
      borderWidth: {
        3: '3px',
      },
      letterSpacing: {
        label: '0.12em',
        brand: '0.18em',
      },
    },
  },
  plugins: [],
};

export default config;
