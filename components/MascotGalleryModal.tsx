'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Tag } from '@/components/ui';

const mascotForms = [
  {
    name: 'Despertando',
    image: '/mascot/tamagochi-awakening.png',
    category: 'Evolução natural',
    condition: 'De 0% a 19% de progresso, antes do meio-dia.',
    description: 'A forma inicial: uma pequena ação já começa a acordá-lo.',
  },
  {
    name: 'Irritado',
    image: '/mascot/tamagochi-angry.png',
    category: 'Estado crítico',
    condition: 'Menos de 20% de progresso a partir do meio-dia.',
    description: 'Ele cobra uma reação quando os cuidados do dia estão ficando para trás.',
  },
  {
    name: 'Sonolento',
    image: '/mascot/tamagochi-sleepy.png',
    category: 'Estado do dia',
    condition: 'Depois das 22h, com menos de 50% de progresso.',
    description: 'O dia está terminando e ele lembra dos últimos cuidados antes de dormir.',
  },
  {
    name: 'Sedento',
    image: '/mascot/tamagochi-thirsty.png',
    category: 'Necessidade urgente',
    condition: 'Após as 10h, água abaixo de 25% e progresso geral abaixo de 65%.',
    description: 'A folhinha murcha para avisar que está na hora de beber água.',
  },
  {
    name: 'Brotando',
    image: '/mascot/tamagochi-sprouting.png',
    category: 'Evolução natural',
    condition: 'De 20% a 39% de progresso, sem um estado especial ativo.',
    description: 'Os primeiros hábitos completos fazem surgir novas folhas.',
  },
  {
    name: 'Crescendo',
    image: '/mascot/tamagochi-growing.png',
    category: 'Evolução natural',
    condition: 'De 40% a 59% de progresso, sem um estado especial ativo.',
    description: 'Mais energia e presença conforme o dia ganha ritmo.',
  },
  {
    name: 'Focado',
    image: '/mascot/tamagochi-focused.png',
    category: 'Ramificação da mente',
    condition: 'Metas de leitura e estudo completas, com pelo menos 45% de progresso.',
    description: 'Livro e óculos aparecem quando conhecimento vira parte do cuidado.',
  },
  {
    name: 'Zen',
    image: '/mascot/tamagochi-zen.png',
    category: 'Ramificação do equilíbrio',
    condition: 'Meta de meditação completa, com pelo menos 40% de progresso.',
    description: 'Uma forma tranquila que celebra presença, pausa e respiração.',
  },
  {
    name: 'Fortalecido',
    image: '/mascot/tamagochi-strong.png',
    category: 'Ramificação do corpo',
    condition: 'Treino e passos completos com 50% ou mais; também surge naturalmente entre 60% e 74%.',
    description: 'O movimento transforma suas raízes em força.',
  },
  {
    name: 'Guardião da sequência',
    image: '/mascot/tamagochi-streak-guardian.png',
    category: 'Ramificação rara',
    condition: 'Sequência de 7 dias ou mais em qualquer hábito e pelo menos 65% de progresso.',
    description: 'Uma evolução dourada despertada pela constância.',
  },
  {
    name: 'Arvorezinha',
    image: '/mascot/tamagochi-tree.png',
    category: 'Evolução avançada',
    condition: 'De 75% a 81% de progresso, sem uma ramificação especial ativa.',
    description: 'O cuidado cria raízes e o mascote começa a virar árvore.',
  },
  {
    name: 'Florescendo',
    image: '/mascot/tamagochi-flourishing.png',
    category: 'Evolução avançada',
    condition: 'De 82% a 89% de progresso, sem uma ramificação especial ativa.',
    description: 'O broto ganha uma flor dourada quando o dia está quase completo.',
  },
  {
    name: 'Árvore da Vida',
    image: '/mascot/tamagochi-life-tree.png',
    category: 'Evolução máxima',
    condition: '90% ou mais de progresso geral no dia.',
    description: 'A forma máxima: uma árvore completa, viva e cheia de frutos.',
  },
] as const;

export default function MascotGalleryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="mascot-gallery-title">
      <button className="scrim absolute inset-0" onClick={onClose} aria-label="Fechar galeria" />

      <section className="dialog relative flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden">
        <header className="flex items-start justify-between gap-4 border-b-2 border-ink px-4 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-ink">
              <Sparkles size={13} strokeWidth={2.4} />
              <p className="label">Coleção do Tamagochi</p>
            </div>
            <h2 id="mascot-gallery-title" className="mt-1 text-xl font-bold leading-tight text-ink sm:text-2xl">Todas as formas do mascote</h2>
            <p className="mt-1.5 max-w-2xl text-xs font-medium leading-relaxed text-ink-2 sm:text-sm">
              O estado atual segue uma ordem de prioridade: necessidades urgentes, ramificações especiais e evolução natural.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="btn btn-icon shrink-0 focus:outline-none focus:shadow-hard-sm"
            aria-label="Fechar"
          >
            <X size={16} />
          </button>
        </header>

        <div className="overflow-y-auto overscroll-contain p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mascotForms.map((form) => (
              <article key={form.name} className="group border-2 border-ink bg-paper transition-shadow hover:shadow-hard">
                <div className="relative h-44 overflow-hidden border-b-2 border-ink bg-paper-2 sm:h-48">
                  <Image
                    src={form.image}
                    alt={`Mascote ${form.name}`}
                    fill
                    sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
                    className="object-contain p-3 transition duration-300 group-hover:scale-[1.035]"
                  />
                </div>
                <div className="space-y-2 p-4">
                  <div>
                    <Tag>{form.category}</Tag>
                    <h3 className="mt-2 text-lg font-bold leading-tight text-ink">{form.name}</h3>
                  </div>
                  <p className="text-xs font-semibold leading-relaxed text-ink">{form.condition}</p>
                  <p className="text-xs font-medium leading-relaxed text-ink-2">{form.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
