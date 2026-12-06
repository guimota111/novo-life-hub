'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

type CompanionStage = {
  name: string;
  image: string;
  message: string;
  animation: string;
  badge: string;
};

type CompanionSignals = {
  waterProgress: number;
  readingDone: boolean;
  studyDone: boolean;
  meditationDone: boolean;
  gymDone: boolean;
  stepsDone: boolean;
  bestStreak: number;
};

function getStage(progress: number, hour: number, signals: CompanionSignals): CompanionStage {
  if (progress >= 90) {
    return {
      name: 'Árvore da Vida',
      image: '/mascot/tamagochi-life-tree.png',
      message: 'Florescemos juntos! Hoje sua rotina virou energia e vida.',
      animation: 'mascot-celebrate',
      badge: 'Evolução máxima',
    };
  }

  if (progress < 20 && hour >= 12) {
    return {
      name: 'Irritado',
      image: '/mascot/tamagochi-angry.png',
      message: 'Ei! Meus hábitos estão ficando para trás. Vamos reagir?',
      animation: 'mascot-grumble',
      badge: 'Estado crítico',
    };
  }

  if (hour >= 22 && progress < 50) {
    return {
      name: 'Sonolento',
      image: '/mascot/tamagochi-sleepy.png',
      message: 'O dia está acabando. Fechamos mais um cuidado antes de dormir?',
      animation: 'mascot-yawn',
      badge: 'Fim do dia',
    };
  }

  if (hour >= 10 && signals.waterProgress < 25 && progress < 65) {
    return {
      name: 'Sedento',
      image: '/mascot/tamagochi-thirsty.png',
      message: 'Minha folhinha está pedindo água. Que tal um copo agora?',
      animation: 'mascot-wilt',
      badge: 'Precisa de água',
    };
  }

  if (signals.bestStreak >= 7 && progress >= 65) {
    return {
      name: 'Guardião da sequência',
      image: '/mascot/tamagochi-streak-guardian.png',
      message: `${signals.bestStreak} dias de constância despertaram uma forma rara!`,
      animation: 'mascot-guardian',
      badge: 'Ramificação rara',
    };
  }

  if (signals.readingDone && signals.studyDone && progress >= 45) {
    return {
      name: 'Focado',
      image: '/mascot/tamagochi-focused.png',
      message: 'Leitura e estudo completos. Minha mente está criando novas raízes!',
      animation: 'mascot-focus',
      badge: 'Mente ativa',
    };
  }

  if (signals.meditationDone && progress >= 40) {
    return {
      name: 'Zen',
      image: '/mascot/tamagochi-zen.png',
      message: 'A mente desacelerou e o corpo agradeceu. Respira comigo.',
      animation: 'mascot-meditate',
      badge: 'Equilíbrio',
    };
  }

  if (signals.gymDone && signals.stepsDone && progress >= 50) {
    return {
      name: 'Fortalecido',
      image: '/mascot/tamagochi-strong.png',
      message: 'Treino e passos completos: hoje minhas raízes ganharam músculos!',
      animation: 'mascot-flex',
      badge: 'Corpo ativo',
    };
  }

  if (progress < 20) {
    return {
      name: 'Despertando',
      image: '/mascot/tamagochi-awakening.png',
      message: 'Estou acordando. Um pequeno cuidado já faz diferença.',
      animation: 'mascot-breathe',
      badge: 'Evolução inicial',
    };
  }

  if (progress < 40) {
    return {
      name: 'Brotando',
      image: '/mascot/tamagochi-sprouting.png',
      message: 'Cada hábito de hoje me ajuda a criar novas folhas.',
      animation: 'mascot-float',
      badge: 'Evolução natural',
    };
  }

  if (progress < 60) {
    return {
      name: 'Crescendo',
      image: '/mascot/tamagochi-growing.png',
      message: 'Já estou cheio de energia. Vamos continuar crescendo!',
      animation: 'mascot-float',
      badge: 'Evolução natural',
    };
  }

  if (progress < 75) {
    return {
      name: 'Fortalecido',
      image: '/mascot/tamagochi-strong.png',
      message: 'Os bons hábitos estão me deixando cada vez mais forte!',
      animation: 'mascot-flex',
      badge: 'Evolução natural',
    };
  }

  if (progress < 82) {
    return {
      name: 'Arvorezinha',
      image: '/mascot/tamagochi-tree.png',
      message: 'Criei raízes. Sua constância está virando vida de verdade.',
      animation: 'mascot-sway',
      badge: 'Evolução avançada',
    };
  }

  if (progress < 90) {
    return {
      name: 'Florescendo',
      image: '/mascot/tamagochi-flourishing.png',
      message: 'Uma flor nasceu! Falta pouco para transformar o dia por completo.',
      animation: 'mascot-celebrate',
      badge: 'Evolução avançada',
    };
  }

  return {
    name: 'Árvore da Vida',
    image: '/mascot/tamagochi-life-tree.png',
    message: 'Florescemos juntos! Hoje sua rotina virou energia e vida.',
    animation: 'mascot-celebrate',
    badge: 'Evolução máxima',
  };
}

export default function TamagochiCompanion({
  progress,
  completed,
  total,
  signals,
  compact = false,
}: {
  progress: number;
  completed: number;
  total: number;
  signals: CompanionSignals;
  compact?: boolean;
}) {
  const [hour, setHour] = useState(0);

  useEffect(() => {
    setHour(new Date().getHours());
  }, []);

  const stage = getStage(progress, hour, signals);
  const tone = progress >= 100 ? 'tag-done' : progress < 39 ? 'tag-low' : 'tag-part';

  // Bloco do mascote como no painel e-ink: imagem à esquerda, etiqueta do
  // estágio em caixa alta e a fala do mascote ao lado.
  return (
    <aside
      className={`flex items-center gap-4 ${compact ? '' : 'border-2 border-ink p-4'}`}
      aria-label={`Seu Tamagochi está ${stage.name.toLowerCase()}`}
    >
      <div className={`relative shrink-0 ${compact ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28'} ${stage.animation}`}>
        <Image
          key={stage.image}
          src={stage.image}
          alt={`Mascote no estágio ${stage.name}`}
          fill
          priority
          sizes="112px"
          className="object-contain"
        />
      </div>
      <div className="min-w-0">
        <span className={tone}>{stage.name}</span>
        <p className="mt-1.5 text-[15px] font-medium leading-snug text-ink">{stage.message}</p>
        <p className="label-muted mt-2">{stage.badge} · {completed} de {total} cuidados</p>
      </div>
    </aside>
  );
}
