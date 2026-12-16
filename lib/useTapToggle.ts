'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

// Dicas dos gráficos no celular: no computador elas aparecem ao passar o
// mouse (group-hover); no toque não existe hover, então um toque na barra ou
// célula abre a dica e um toque fora (ou na mesma barra) fecha.
//
//   const tap = useTapToggle<string>();
//   <div ref={tap.ref}> … <div onClick={() => tap.toggle(key)}>
//     <div className={tap.active === key ? 'block' : 'hidden group-hover/x:block'}>
export function useTapToggle<K extends string | number>() {
  const [active, setActive] = useState<K | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (active === null) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [active]);

  const toggle = useCallback((k: K) => setActive(a => (a === k ? null : k)), []);

  return { active, toggle, ref };
}
