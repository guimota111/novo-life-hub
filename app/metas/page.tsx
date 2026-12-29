'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { IconBox, Tag } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Droplet, Footprints, BookOpen, Dumbbell, Pill, GraduationCap, Save, CheckCircle2, Target, CalendarRange } from 'lucide-react';

interface GoalsForm {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_days_per_week: number;
  study_minutes: number;
}

const DEFAULTS: GoalsForm = {
  water_ml: 4000,
  steps: 10000,
  reading_pages: 10,
  gym_days_per_week: 5,
  study_minutes: 120,
};

const goalFields = [
  {
    key: 'water_ml' as const,
    label: 'Água',
    description: 'Meta diária de ingestão de água',
    icon: Droplet,
    unit: 'ml/dia',
    min: 500,
    max: 10000,
    step: 100,
  },
  {
    key: 'steps' as const,
    label: 'Passos',
    description: 'Meta diária de passos',
    icon: Footprints,
    unit: 'passos/dia',
    min: 1000,
    max: 50000,
    step: 500,
  },
  {
    key: 'reading_pages' as const,
    label: 'Leitura',
    description: 'Meta diária de páginas lidas',
    icon: BookOpen,
    unit: 'páginas/dia',
    min: 1,
    max: 200,
    step: 1,
  },
  {
    key: 'gym_days_per_week' as const,
    label: 'Academia',
    description: 'Meta semanal de dias de treino',
    icon: Dumbbell,
    unit: 'dias/semana',
    min: 1,
    max: 7,
    step: 1,
  },
  {
    key: 'study_minutes' as const,
    label: 'Estudo',
    description: 'Meta diária de minutos de estudo',
    icon: GraduationCap,
    unit: 'min/dia',
    min: 15,
    max: 480,
    step: 15,
  },
];

export default function MetasPage() {
  const { user } = useAuth();
  const [form, setForm] = useState<GoalsForm>(DEFAULTS);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [fetching, setFetching] = useState(true);

  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'users', user.uid, 'settings', 'goals')).then(snap => {
      if (snap.exists()) {
        setForm({ ...DEFAULTS, ...(snap.data() as Partial<GoalsForm>) });
      }
      setFetching(false);
    });
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await setDoc(doc(db, 'users', user.uid, 'settings', 'goals'), {
        ...form,
        updatedAt: new Date(),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setLoading(false);
    }
  };

  const set = (key: keyof GoalsForm, value: number) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const formatValue = (key: keyof GoalsForm, val: number) => {
    if (key === 'study_minutes') {
      const h = Math.floor(val / 60);
      const m = val % 60;
      return h > 0 ? (m > 0 ? `${h}h ${m}min` : `${h}h`) : `${m}min`;
    }
    if (key === 'water_ml') return `${val.toLocaleString('pt-BR')} ml`;
    if (key === 'steps') return val.toLocaleString('pt-BR');
    return String(val);
  };

  return (
    <AppShell
      eyebrow="Configurações"
      title="Metas Pessoais"
      subtitle="Personalize suas metas diárias e semanais"
      icon={Target}
      right={<Link href="/metas-anuais" className="btn"><CalendarRange size={14} /> Metas anuais</Link>}
    >
      {saved && (
        <div className="flex items-center gap-3 border-2 border-done px-4 py-3 text-sm font-bold text-done">
          <CheckCircle2 size={18} strokeWidth={2.4} />
          Metas salvas com sucesso!
        </div>
      )}

      {fetching ? (
        <div className="panel label-muted text-center">
          Carregando metas...
        </div>
      ) : (
        <div className="space-y-4">
          {goalFields.map(field => {
            const val = form[field.key];
            return (
              <div key={field.key} className="panel">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
                  <div className="flex items-center gap-3 lg:w-64">
                    <IconBox icon={field.icon} size={18} className="h-11 w-11" />
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{field.label}</p>
                      <p className="text-sm font-medium text-ink-2">{field.description}</p>
                    </div>
                  </div>

                  <div className="flex flex-1 items-center gap-4">
                    <input
                      type="range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={val}
                      onChange={e => set(field.key, Number(e.target.value))}
                      className="min-w-0 flex-1 accent-ink"
                    />
                    <div className="w-28 shrink-0 text-right lg:w-36">
                      <p className="num text-xl leading-none text-ink">{formatValue(field.key, val)}</p>
                      <p className="label-muted mt-1">{field.unit}</p>
                    </div>
                  </div>

                  <div className="flex gap-2 lg:ml-4">
                    <button
                      type="button"
                      onClick={() => set(field.key, Math.max(field.min, val - field.step))}
                      className="btn btn-icon h-10 w-10 text-base"
                      aria-label={`Diminuir ${field.label}`}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => set(field.key, Math.min(field.max, val + field.step))}
                      className="btn btn-icon h-10 w-10 text-base"
                      aria-label={`Aumentar ${field.label}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Creatina info card — always 1x/dia, não configurável */}
          <div className="panel">
            <div className="flex flex-wrap items-center gap-3">
              <IconBox icon={Pill} size={18} className="h-11 w-11" />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">Creatina</p>
                <p className="text-sm font-medium text-ink-2">Suplementação diária — meta fixa: 1x por dia</p>
              </div>
              <Tag tone="solid" className="ml-auto shrink-0 px-3 py-1.5">1x / dia</Tag>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="btn-solid w-full gap-3 py-3 text-xs"
          >
            <Save size={18} />
            {loading ? 'Salvando...' : 'Salvar Metas'}
          </button>
        </div>
      )}
    </AppShell>
  );
}
