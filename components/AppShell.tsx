'use client';

import type { ElementType, ReactNode } from 'react';
import Sidebar from '@/components/Sidebar';

// Moldura de todas as páginas autenticadas: barra lateral (ou barra inferior no
// celular) + cabeçalho do painel e-ink com régua de 3px, como no modelo.
export default function AppShell({
  title, subtitle, icon: Icon, right, children, eyebrow = 'Tamagochi Me', contentClassName,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ElementType;
  /** Slot à direita do cabeçalho (score, ações). */
  right?: ReactNode;
  eyebrow?: ReactNode;
  children: ReactNode;
  contentClassName?: string;
}) {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="mx-auto flex min-h-screen w-full max-w-[1480px]">
        <Sidebar />
        <section className="min-w-0 flex-1 px-4 pb-10 pt-4 sm:px-7 sm:pt-6 lg:px-10">
          <header className="mb-5 flex items-end justify-between gap-4 border-b-3 border-ink pb-3 sm:mb-6">
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-bold uppercase tracking-brand text-ink">{eyebrow}</p>
              <h1 className="mt-1 flex items-center gap-2.5 text-2xl font-bold leading-none tracking-tight text-ink sm:text-3xl">
                {Icon && <Icon size={24} strokeWidth={2.4} className="shrink-0" />}
                <span className="truncate">{title}</span>
              </h1>
              {subtitle && <p className="mt-1.5 text-sm font-medium text-ink-2">{subtitle}</p>}
            </div>
            {right && <div className="flex shrink-0 items-end gap-3">{right}</div>}
          </header>
          <div className={contentClassName ?? 'space-y-4 sm:space-y-5'}>{children}</div>
        </section>
      </div>
    </div>
  );
}
