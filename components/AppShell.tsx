'use client';

import type { ElementType, ReactNode } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import Sidebar from '@/components/Sidebar';

// Mascote do Tamagochi que aparece no cabeçalho de cada página.
const PAGE_MASCOT: { prefix: string; src: string }[] = [
  { prefix: '/calendario', src: 'tamagochi-sprouting' },
  { prefix: '/recordes',   src: 'tamagochi-streak-guardian' },
  { prefix: '/passos',     src: 'tamagochi-awakening' },
  { prefix: '/exercicios', src: 'tamagochi-strong' },
  { prefix: '/hidratacao', src: 'tamagochi-thirsty' },
  { prefix: '/creatina',   src: 'tamagochi-flourishing' },
  { prefix: '/leitura',    src: 'tamagochi-focused' },
  { prefix: '/estudo',     src: 'tamagochi-focused' },
  { prefix: '/meditacao',  src: 'tamagochi-zen' },
  { prefix: '/filmes',     src: 'tamagochi-sleepy' },
  { prefix: '/series',     src: 'tamagochi-sleepy' },
  { prefix: '/jogos',      src: 'tamagochi-flourishing' },
  { prefix: '/amigos',     src: 'tamagochi-growing' },
  { prefix: '/metas',      src: 'tamagochi-tree' },
  { prefix: '/rivalidade', src: 'tamagochi-angry' },
  { prefix: '/perfil',     src: 'tamagochi-growing' },
];

export function pageMascot(pathname: string) {
  if (pathname === '/') return '/mascot/tamagochi-growing.png';
  const hit = PAGE_MASCOT.find(m => pathname.startsWith(m.prefix));
  return `/mascot/${hit?.src ?? 'tamagochi-sprouting'}.png`;
}

// Moldura das páginas autenticadas: barra lateral (ou barra inferior no
// celular) + cabeçalho com o mascote num azulejo branco, título e subtítulo.
export default function AppShell({
  title, subtitle, right, children, contentClassName, mascot,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Mantido por compatibilidade: o cabeçalho usa o mascote da página. */
  icon?: ElementType;
  /** Slot à direita do cabeçalho (pílula de score, ações). */
  right?: ReactNode;
  /** Mantido por compatibilidade. */
  eyebrow?: ReactNode;
  /** Caminho de outra imagem de mascote para o cabeçalho. */
  mascot?: string;
  children: ReactNode;
  contentClassName?: string;
}) {
  const pathname = usePathname() ?? '/';
  const src = mascot ?? pageMascot(pathname);

  return (
    <div className="min-h-screen overflow-x-clip text-ink">
      <div className="flex min-h-screen w-full">
        <Sidebar />
        <section className="min-w-0 flex-1 pb-12 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-4 sm:pl-[max(2rem,env(safe-area-inset-left))] sm:pr-[max(2rem,env(safe-area-inset-right))] sm:pt-6">
          <div className="mx-auto w-full max-w-[1100px]">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 sm:mb-6">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-paper shadow-card sm:h-14 sm:w-14">
                  <Image src={src} alt="" width={44} height={44} className="h-9 w-9 object-contain sm:h-11 sm:w-11" priority />
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-2xl font-black leading-tight tracking-tight text-ink sm:text-[28px]">{title}</h1>
                  {subtitle && <p className="line-clamp-2 text-[13px] font-bold leading-snug text-ink-3">{subtitle}</p>}
                </div>
              </div>
              {right && <div className="flex shrink-0 items-center gap-3">{right}</div>}
            </header>
            <div className={contentClassName ?? 'space-y-4 sm:space-y-5'}>{children}</div>
          </div>
        </section>
      </div>
    </div>
  );
}
