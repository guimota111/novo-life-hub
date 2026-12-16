'use client';

import { useEffect, useState } from 'react';

// "Hoje" no fuso do aparelho (AAAA-MM-DD), que vira sozinho à meia-noite.
// O app instalado (PWA) fica dias aberto em segundo plano; sem isto ele
// continuava ouvindo o registro de ontem ao voltar no dia seguinte, e os
// botões de tirar água e marcar academia/creatina gravavam o valor de ontem.
export function localDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function useToday(): string {
  const [today, setToday] = useState(localDateStr);

  useEffect(() => {
    const check = () => setToday(prev => {
      const now = localDateStr();
      return now === prev ? prev : now;
    });
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    const id = window.setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
      window.clearInterval(id);
    };
  }, []);

  return today;
}
