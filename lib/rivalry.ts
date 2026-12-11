// Definições da rivalidade compartilhadas entre o cliente e o servidor.
// Sem imports do Firebase.

export type RivalryMetric =
  | 'steps' | 'water_ml' | 'reading_pages' | 'study_minutes'
  | 'meditation_minutes' | 'gym_days' | 'goals_hit';

export interface RivalryMetricDef {
  key: RivalryMetric;
  label: string;
  unit: string;
  description: string;
}

export const RIVALRY_METRICS: RivalryMetricDef[] = [
  { key: 'goals_hit',          label: 'Metas batidas', unit: 'metas',   description: 'Cada meta diária batida vale 1 ponto (água, passos, leitura, estudo, meditação, academia e creatina), usando as metas de cada um.' },
  { key: 'steps',              label: 'Passos',        unit: 'passos',  description: 'Soma dos passos no período.' },
  { key: 'water_ml',           label: 'Água',          unit: 'ml',      description: 'Soma da água bebida no período.' },
  { key: 'reading_pages',      label: 'Leitura',       unit: 'páginas', description: 'Soma das páginas lidas no período.' },
  { key: 'study_minutes',      label: 'Estudo',        unit: 'min',     description: 'Soma dos minutos de estudo no período.' },
  { key: 'meditation_minutes', label: 'Meditação',     unit: 'min',     description: 'Soma dos minutos de meditação no período.' },
  { key: 'gym_days',           label: 'Academia',      unit: 'dias',    description: 'Dias com treino marcado no período.' },
];

export function getRivalryMetric(key: string): RivalryMetricDef | undefined {
  return RIVALRY_METRICS.find(m => m.key === key);
}

export const MAX_RIVALRY_MEMBERS = 12;
export const MAX_RIVALRY_DAYS = 92;

export interface RivalrySummary {
  id: string;
  name: string;
  metric: RivalryMetric;
  startDate: string;
  endDate: string;
  code: string;
  memberCount: number;
  isOwner: boolean;
  status: 'upcoming' | 'active' | 'finished';
  myRank: number | null;
  leaderName: string | null;
}

export interface RivalryStanding {
  uid: string;
  displayName: string;
  isMe: boolean;
  total: number;
  /** Valor de cada dia do período, na ordem de `days`. */
  daily: number[];
}

export interface RivalryDetail extends RivalrySummary {
  days: string[];
  standings: RivalryStanding[];
}

/** Lista as datas AAAA-MM-DD de start a end (inclusive). */
export function dateRange(start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (d <= last && out.length <= MAX_RIVALRY_DAYS) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function isIsoDate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));
}

export function formatMetricValue(metric: RivalryMetric, value: number): string {
  if (metric === 'water_ml') return value >= 1000 ? `${(value / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L` : `${value} ml`;
  if (metric === 'study_minutes' || metric === 'meditation_minutes') {
    const h = Math.floor(value / 60), m = Math.round(value % 60);
    return h > 0 ? `${h}h${m ? ` ${m}min` : ''}` : `${m} min`;
  }
  return value.toLocaleString('pt-BR');
}
