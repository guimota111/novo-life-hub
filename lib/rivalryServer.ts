import { FieldPath, Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { getTodaySP } from '@/lib/dates';
import { loadGoals } from '@/lib/device';
import {
  dateRange, RivalryDetail, RivalryMetric, RivalryStanding, RivalrySummary,
} from '@/lib/rivalry';

// Rivalidade: documento rivalries/{id}
//   { name, metric, startDate, endDate, code, createdBy, members: uid[], createdAt }
// Só o servidor lê e escreve. Para montar o ranking, o servidor lê os
// daily_logs de cada participante e devolve apenas o valor da métrica da
// competição, dia a dia; o resto do histórico continua privado.

export interface RivalryDoc {
  name: string;
  metric: RivalryMetric;
  startDate: string;
  endDate: string;
  code: string;
  createdBy: string;
  members: string[];
  createdAt?: Timestamp;
}

export const rivalriesCol = () => adminDb.collection('rivalries');

export function rivalryStatus(r: Pick<RivalryDoc, 'startDate' | 'endDate'>, today = getTodaySP()) {
  if (today < r.startDate) return 'upcoming' as const;
  if (today > r.endDate) return 'finished' as const;
  return 'active' as const;
}

export async function loadDisplayNames(uids: string[]): Promise<Record<string, string>> {
  if (!uids.length) return {};
  const snaps = await adminDb.getAll(...uids.map(u => adminDb.collection('public_profiles').doc(u)));
  const out: Record<string, string> = {};
  snaps.forEach((s, i) => { out[uids[i]] = (s.data()?.displayName as string | undefined) ?? 'Jogador sem apelido'; });
  return out;
}

type Log = Record<string, unknown>;
type Goals = Awaited<ReturnType<typeof loadGoals>>;

export function dayValue(metric: RivalryMetric, log: Log | undefined, goals: Goals | null): number {
  if (!log) return 0;
  const n = (k: string) => Number(log[k] ?? 0) || 0;
  switch (metric) {
    case 'gym_days': return log.gym_done === true ? 1 : 0;
    case 'goals_hit': {
      if (!goals) return 0;
      let hits = 0;
      if (n('water_ml') >= goals.water_ml) hits++;
      if (n('steps') >= goals.steps) hits++;
      if (n('reading_pages') >= goals.reading_pages) hits++;
      if (n('study_minutes') >= goals.study_minutes) hits++;
      if (n('meditation_minutes') >= goals.meditation_minutes) hits++;
      if (log.gym_done === true) hits++;
      if (log.creatine_done === true) hits++;
      return hits;
    }
    default: return n(metric);
  }
}

async function memberDaily(uid: string, r: RivalryDoc, days: string[]): Promise<number[]> {
  const until = days[days.length - 1];
  const [snap, goals] = await Promise.all([
    adminDb.collection('users').doc(uid).collection('daily_logs')
      .where(FieldPath.documentId(), '>=', r.startDate)
      .where(FieldPath.documentId(), '<=', until)
      .get(),
    r.metric === 'goals_hit' ? loadGoals(uid) : Promise.resolve(null),
  ]);
  const byDate: Record<string, Log> = {};
  snap.docs.forEach(d => { byDate[d.id] = d.data(); });
  return days.map(day => dayValue(r.metric, byDate[day], goals));
}

/** Ranking completo. Os dias vão do início até hoje (ou até o fim, se já acabou). */
export async function buildDetail(id: string, r: RivalryDoc, me: string): Promise<RivalryDetail> {
  const today = getTodaySP();
  const status = rivalryStatus(r, today);
  const days = status === 'upcoming' ? [] : dateRange(r.startDate, status === 'finished' ? r.endDate : today);

  const [names, dailies] = await Promise.all([
    loadDisplayNames(r.members),
    Promise.all(r.members.map(uid => (days.length ? memberDaily(uid, r, days) : Promise.resolve([])))),
  ]);

  const standings: RivalryStanding[] = r.members
    .map((uid, i) => ({
      uid,
      displayName: names[uid],
      isMe: uid === me,
      daily: dailies[i],
      total: dailies[i].reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => b.total - a.total || a.displayName.localeCompare(b.displayName));

  const myIndex = standings.findIndex(s => s.isMe);
  return {
    id,
    name: r.name,
    metric: r.metric,
    startDate: r.startDate,
    endDate: r.endDate,
    code: r.code,
    memberCount: r.members.length,
    isOwner: r.createdBy === me,
    status,
    myRank: myIndex >= 0 ? myIndex + 1 : null,
    leaderName: standings[0]?.total > 0 ? standings[0].displayName : null,
    days,
    standings,
  };
}

export function toSummary(d: RivalryDetail): RivalrySummary {
  const { days: _days, standings: _standings, ...summary } = d;
  return summary;
}
