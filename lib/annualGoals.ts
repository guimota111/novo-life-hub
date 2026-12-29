// Metas anuais: para cada hábito, a porcentagem do ano em que a pessoa quer
// cumprir a meta. Aqui fica só conta e texto (sem React nem Firebase); a
// leitura e a escrita estão em lib/useAnnualGoals.ts.
//
// Unidade de cada hábito:
// - hábitos diários: dias com a meta diária batida, sobre os dias do ano;
// - academia: treinos feitos, sobre os treinos planejados (meta semanal ÷ 7 por
//   dia), para dia de descanso não contar como falha.

export type AnnualHabitKey = 'water' | 'steps' | 'reading' | 'gym' | 'creatine' | 'study' | 'meditation';

export interface AnnualDay {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_done: boolean;
  creatine_done: boolean;
  study_minutes: number;
  meditation_minutes: number;
}

export interface AnnualDailyGoals {
  water_ml: number;
  steps: number;
  reading_pages: number;
  gym_days_per_week: number;
  study_minutes: number;
  meditation_minutes: number;
}

export const DEFAULT_DAILY_GOALS: AnnualDailyGoals = {
  water_ml: 4000,
  steps: 10000,
  reading_pages: 10,
  gym_days_per_week: 5,
  study_minutes: 120,
  meditation_minutes: 10,
};

/** Porcentagem escolhida por hábito; null = hábito fora das metas do ano. */
export type AnnualTargets = Record<AnnualHabitKey, number | null>;

export const DEFAULT_TARGET = 80;
export const MIN_TARGET = 10;
export const TARGET_STEP = 5;

export const ANNUAL_HABITS: {
  key: AnnualHabitKey;
  label: string;
  done: (d: Partial<AnnualDay>, g: AnnualDailyGoals) => boolean;
}[] = [
  { key: 'water',      label: 'Água',      done: (d, g) => (d.water_ml ?? 0) >= g.water_ml },
  { key: 'steps',      label: 'Passos',    done: (d, g) => (d.steps ?? 0) >= g.steps },
  { key: 'reading',    label: 'Leitura',   done: (d, g) => (d.reading_pages ?? 0) >= g.reading_pages },
  { key: 'gym',        label: 'Academia',  done: d => d.gym_done === true },
  { key: 'creatine',   label: 'Creatina',  done: d => d.creatine_done === true },
  { key: 'study',      label: 'Estudo',    done: (d, g) => (d.study_minutes ?? 0) >= g.study_minutes },
  { key: 'meditation', label: 'Meditação', done: (d, g) => (d.meditation_minutes ?? 0) >= g.meditation_minutes },
];

export const defaultTargets = (): AnnualTargets => ({
  water: DEFAULT_TARGET, steps: DEFAULT_TARGET, reading: DEFAULT_TARGET, gym: DEFAULT_TARGET,
  creatine: DEFAULT_TARGET, study: DEFAULT_TARGET, meditation: DEFAULT_TARGET,
});

// ── Datas (AAAA-MM-DD, contas em UTC para não sofrer com fuso) ───────────────

const DAY_MS = 86_400_000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Quantos dias de `a` até `b` (b − a). */
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);
export const daysInYear = (year: number) => daysBetween(`${year}-01-01`, `${year + 1}-01-01`);

// ── Conta de um hábito ───────────────────────────────────────────────────────

/** Com menos dias que isto a projeção não quer dizer nada. */
export const EARLY_DAYS = 14;
/** Janela do "ritmo recente". */
export const RECENT_DAYS = 28;
/** Folga, em pontos, para chamar de "por pouco". */
const CLOSE_POINTS = 5;

export type AnnualStatus =
  | 'waiting'    // o ano ainda não começou
  | 'early'      // poucos dias para projetar
  | 'achieved'   // já garantiu a meta
  | 'on_track'
  | 'close'      // a projeção fica a até 5 pontos da meta
  | 'behind'
  | 'impossible' // nem cumprindo todos os dias que restam
  | 'missed';    // o ano acabou sem bater

export interface AnnualProgress {
  key: AnnualHabitKey;
  label: string;
  target: number;
  status: AnnualStatus;
  /** Dias (ou treinos) feitos e quantos são precisos no ano. */
  done: number;
  needed: number;
  elapsedDays: number;
  remainingDays: number;
  /** % até agora, dos últimos 28 dias e projetada para 31/12. */
  rate: number | null;
  recentRate: number | null;
  projected: number | null;
  /** Melhor % ainda possível. */
  best: number;
  /** Dias que ainda pode falhar (hábitos diários). */
  slack: number;
  /** Quanto precisa daqui para a frente: fração dos dias. */
  requiredPerDay: number;
  /** % de cada mês; null = mês sem nenhum dia contado. */
  months: (number | null)[];
}

/** Meta em unidades: dias no ano, ou treinos na academia. */
export function neededUnits(key: AnnualHabitKey, target: number, year: number, goals: AnnualDailyGoals): number {
  return Math.ceil((target / 100) * daysInYear(year) * unitsPerDay(key, goals) - 1e-9);
}

function unitsPerDay(key: AnnualHabitKey, goals: AnnualDailyGoals): number {
  return key === 'gym' ? Math.max(1, Math.min(7, goals.gym_days_per_week)) / 7 : 1;
}

const cap = (v: number) => Math.max(0, Math.min(100, v));

export function annualProgress(
  key: AnnualHabitKey,
  target: number,
  logs: Record<string, Partial<AnnualDay>>,
  goals: AnnualDailyGoals,
  year: number,
  today: string,
): AnnualProgress {
  const habit = ANNUAL_HABITS.find(h => h.key === key)!;
  const start = toMs(`${year}-01-01`);
  const total = daysInYear(year);
  const perDay = unitsPerDay(key, goals);
  const needed = neededUnits(key, target, year, goals);

  // Dias já contados. Hoje só entra depois de cumprido: até lá está em aberto,
  // não é falha.
  const hits: boolean[] = [];
  const closed = Math.max(0, Math.min(total, daysBetween(`${year}-01-01`, today)));
  for (let i = 0; i < closed; i++) hits.push(habit.done(logs[toIso(start + i * DAY_MS)] ?? {}, goals));
  if (closed < total && today >= `${year}-01-01` && habit.done(logs[today] ?? {}, goals)) hits.push(true);

  const count = (list: boolean[]) => list.reduce((n, h) => n + (h ? 1 : 0), 0);
  const rateOf = (list: boolean[]) => (list.length ? cap((count(list) / (list.length * perDay)) * 100) : null);

  const done = count(hits);
  const elapsedDays = hits.length;
  const remainingDays = total - elapsedDays;
  const recent = hits.slice(-RECENT_DAYS);
  const totalUnits = total * perDay;

  // Projeção: metade a média do ano, metade o ritmo dos últimos 28 dias. Só a
  // média demora a perceber mudança; só o recente exagera uma semana ruim.
  const yearPace = elapsedDays ? done / elapsedDays : 0;
  const recentPace = recent.length ? count(recent) / recent.length : 0;
  const projectedUnits = done + remainingDays * ((yearPace + recentPace) / 2);
  const projected = elapsedDays ? cap((projectedUnits / totalUnits) * 100) : null;

  const months = Array.from({ length: 12 }, (_, m) => {
    const from = daysBetween(`${year}-01-01`, `${year}-${String(m + 1).padStart(2, '0')}-01`);
    const to = m === 11 ? total : daysBetween(`${year}-01-01`, `${year}-${String(m + 2).padStart(2, '0')}-01`);
    return rateOf(hits.slice(from, to));
  });

  const missing = Math.max(0, needed - done);
  let status: AnnualStatus;
  if (today < `${year}-01-01`) status = 'waiting';
  else if (done >= needed) status = 'achieved';
  else if (remainingDays === 0) status = 'missed';
  else if (missing > remainingDays) status = 'impossible';
  else if (elapsedDays < EARLY_DAYS) status = 'early';
  else if (projectedUnits >= needed) status = 'on_track';
  else if (target - (projectedUnits / totalUnits) * 100 <= CLOSE_POINTS) status = 'close';
  else status = 'behind';

  return {
    key, label: habit.label, target, status, done, needed, elapsedDays, remainingDays,
    rate: rateOf(hits),
    recentRate: elapsedDays >= RECENT_DAYS ? rateOf(recent) : null,
    projected,
    best: cap(((done + remainingDays) / totalUnits) * 100),
    slack: Math.max(0, remainingDays - missing),
    requiredPerDay: remainingDays ? missing / remainingDays : 0,
    months,
  };
}

export function allProgress(
  targets: AnnualTargets,
  logs: Record<string, Partial<AnnualDay>>,
  goals: AnnualDailyGoals,
  year: number,
  today: string,
): AnnualProgress[] {
  return ANNUAL_HABITS.flatMap(h => {
    const t = targets[h.key];
    return t === null ? [] : [annualProgress(h.key, t, logs, goals, year, today)];
  });
}

/**
 * % de cada hábito num ano já registrado, para servir de referência na hora de
 * escolher a meta. Conta a partir do primeiro registro do ano.
 */
export function pastRates(
  logs: Record<string, Partial<AnnualDay>>,
  goals: AnnualDailyGoals,
  year: number,
  today: string,
): Partial<Record<AnnualHabitKey, number>> {
  const first = Object.keys(logs).filter(k => k.startsWith(`${year}-`)).sort()[0];
  if (!first) return {};
  const end = today > `${year}-12-31` ? `${year + 1}-01-01` : today;
  const days = daysBetween(first, end);
  if (days < EARLY_DAYS) return {};
  const out: Partial<Record<AnnualHabitKey, number>> = {};
  for (const h of ANNUAL_HABITS) {
    let n = 0;
    for (let i = 0; i < days; i++) if (h.done(logs[toIso(toMs(first) + i * DAY_MS)] ?? {}, goals)) n++;
    out[h.key] = Math.round(cap((n / (days * unitsPerDay(h.key, goals))) * 100));
  }
  return out;
}

// ── Falas do mascote ─────────────────────────────────────────────────────────

export type InsightTone = 'done' | 'part' | 'low' | 'ink';
export interface AnnualInsight { id: string; tone: InsightTone; text: string }

export const STATUS_LABEL: Record<AnnualStatus, string> = {
  waiting: 'Começa em janeiro',
  early: 'Cedo para projetar',
  achieved: 'Meta garantida',
  on_track: 'No ritmo',
  close: 'Por pouco',
  behind: 'Abaixo do ritmo',
  impossible: 'Fora de alcance',
  missed: 'Não bateu',
};

export const STATUS_TONE: Record<AnnualStatus, InsightTone> = {
  waiting: 'ink', early: 'ink', achieved: 'done', on_track: 'done',
  close: 'part', behind: 'low', impossible: 'low', missed: 'low',
};

const r = (v: number | null) => `${Math.round(v ?? 0)}%`;
/** Projeção em texto. Abaixo da meta arredonda para baixo: 79,9% não pode ler como 80%. */
export function projectedText(p: AnnualProgress): string {
  const v = p.projected ?? 0;
  return `${v < p.target ? Math.floor(v) : Math.round(v)}%`;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Arredonda 1 casa para cima: "precisa de" nunca pode sair menor que o real. */
const up1 = (v: number) => (Math.ceil(v * 10 - 1e-9) / 10).toLocaleString('pt-BR');

/** O que falta fazer, em palavras: "em 6,2 dias por semana". */
export function requiredText(p: AnnualProgress): string {
  const perWeek = p.requiredPerDay * 7;
  return p.key === 'gym' ? `${up1(perWeek)} treinos por semana` : `${up1(perWeek)} dias por semana`;
}

export function habitInsight(p: AnnualProgress, year: number): string {
  const unit = p.key === 'gym' ? 'treinos' : 'dias';
  switch (p.status) {
    case 'waiting':
      return `${p.label}: a meta é ${p.target}%, ou ${p.needed} ${unit} em ${year}.`;
    case 'early':
      return p.elapsedDays === 0
        ? `${p.label}: o ano está começando. Hoje já conta!`
        : `${p.label}: ${p.done} ${p.key === 'gym' ? (p.done === 1 ? 'treino' : 'treinos') : (p.done === 1 ? 'dia cumprido' : 'dias cumpridos')} em ${plural(p.elapsedDays, 'dia', 'dias')}. Ainda é cedo para projetar o ano.`;
    case 'achieved':
      return `${p.label}: meta de ${year} garantida, com ${p.done} ${unit}! Tudo daqui para a frente é bônus.`;
    case 'on_track':
      return `${p.label}: você está em ${r(p.rate)} e a projeção é fechar o ano em ${projectedText(p)}, com meta de ${p.target}%. ${
        p.key === 'gym' ? `Bastam ${requiredText(p)}.` : `Ainda pode falhar ${plural(p.slack, 'dia', 'dias')}.`}`;
    case 'close':
      return `${p.label}: quase! A projeção é ${projectedText(p)} e a meta é ${p.target}%. Com ${requiredText(p)} você chega lá.`;
    case 'behind':
      return `${p.label}: nesse ritmo você fecha o ano em ${projectedText(p)}, abaixo dos ${p.target}% da meta. Para virar, você precisa de ${requiredText(p)} até dezembro.`;
    case 'impossible':
      return `${p.label}: não dá mais para chegar a ${p.target}% em ${year}. O máximo agora é ${Math.floor(p.best)}%. Que tal ajustar a meta?`;
    case 'missed':
      return `${p.label}: fechou ${year} em ${r(p.rate)}, com meta de ${p.target}%.`;
  }
}

const PRIORITY: AnnualStatus[] = ['behind', 'close', 'impossible', 'missed', 'achieved', 'on_track', 'early', 'waiting'];

/** Falas em ordem de importância: resumo, o que precisa de atenção, tendências, o resto. */
export function buildInsights(
  list: AnnualProgress[], year: number, today: string,
  past: Partial<Record<AnnualHabitKey, number>> = {},
): AnnualInsight[] {
  if (!list.length) return [];
  const out: AnnualInsight[] = [];
  const n = (...s: AnnualStatus[]) => list.filter(p => s.includes(p.status)).length;

  if (today < `${year}-01-01`) {
    const left = daysBetween(today, `${year}-01-01`);
    out.push({ id: 'summary', tone: 'ink', text: `${left === 1 ? 'Falta 1 dia' : `Faltam ${left} dias`} para ${year}. ${list.length === 1 ? 'Sua meta está pronta' : `Suas ${list.length} metas estão prontas`}, e eu vou acompanhar cada passo!` });
    // Maiores saltos em relação ao ano anterior.
    list
      .map(p => ({ p, gap: p.target - (past[p.key] ?? p.target) }))
      .filter(x => x.gap >= 25)
      .sort((a, b) => b.gap - a.gap)
      .forEach(({ p }) => out.push({ id: `jump-${p.key}`, tone: 'part', text: `${p.label}: em ${year - 1} você ficou em ${past[p.key]}% e agora quer ${p.target}%. É um salto grande, então vale começar firme em janeiro.` }));
    return out;
  }

  const good = n('achieved', 'on_track');
  const total = list.length;
  if (today > `${year}-12-31`) {
    const hit = n('achieved');
    out.push({ id: 'summary', tone: hit === total ? 'done' : hit ? 'part' : 'low', text: `${year} fechou com ${hit} de ${total} ${total === 1 ? 'meta batida' : 'metas batidas'}.` });
  } else if (n('early') === total) {
    out.push({ id: 'summary', tone: 'ink', text: `${year} acabou de começar! Com ${EARLY_DAYS} dias de registro eu já consigo projetar o seu ano.` });
  } else {
    out.push({
      id: 'summary',
      tone: good === total ? 'done' : good * 2 >= total ? 'part' : 'low',
      text: good === total
        ? (total === 1 ? 'Sua meta está no ritmo certo. Continue assim!' : `Todas as ${total} metas estão no ritmo certo. Continue assim!`)
        : good === 0
          ? `Nenhuma meta está no ritmo ainda. Escolha uma para recuperar primeiro.`
          : `${good} de ${total} metas no ritmo certo. ${plural(total - good, 'precisa', 'precisam')} de atenção.`,
    });
  }

  const sorted = [...list].sort((a, b) => PRIORITY.indexOf(a.status) - PRIORITY.indexOf(b.status));
  const speak = (p: AnnualProgress) => out.push({ id: p.key, tone: STATUS_TONE[p.status], text: habitInsight(p, year) });
  const urgent = (p: AnnualProgress) => ['behind', 'close', 'impossible', 'missed'].includes(p.status);
  sorted.filter(urgent).forEach(speak);

  // Tendência: os últimos 28 dias bem diferentes da média do ano.
  if (today <= `${year}-12-31`) {
    for (const p of list) {
      if (p.recentRate === null || p.rate === null || p.elapsedDays < RECENT_DAYS * 1.5) continue;
      if (p.status === 'achieved' || p.status === 'impossible') continue;
      const diff = p.recentRate - p.rate;
      if (diff >= 10) out.push({ id: `trend-${p.key}`, tone: 'done', text: `${p.label} está subindo: ${r(p.recentRate)} nos últimos ${RECENT_DAYS} dias, contra ${r(p.rate)} na média do ano.` });
      if (diff <= -10) out.push({ id: `trend-${p.key}`, tone: 'part', text: `${p.label} caiu: ${r(p.recentRate)} nos últimos ${RECENT_DAYS} dias, contra ${r(p.rate)} na média do ano.` });
    }
  }

  sorted.filter(p => !urgent(p)).forEach(speak);
  return out;
}

/** Mascote que combina com a fala. */
export function insightMascot(tone: InsightTone): string {
  const src = { done: 'flourishing', part: 'growing', low: 'thirsty', ink: 'sprouting' }[tone];
  return `/mascot/tamagochi-${src}.png`;
}
