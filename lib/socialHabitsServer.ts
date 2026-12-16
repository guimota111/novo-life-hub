import { FieldPath } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { getTodaySP } from '@/lib/dates';
import { loadGoals } from '@/lib/device';
import { dateRange } from '@/lib/rivalry';
import { dayValue } from '@/lib/rivalryServer';
import {
  HABIT_DAYS, HABITS_SHARING_DEFAULT,
  type HabitDay, type HabitPerson, type HabitsFeed,
} from '@/lib/social';

// Hábitos dos amigos: só de quem ativou "Mostrar meus hábitos". Sai apenas o
// número de cada dia (passos, água, páginas, minutos, academia e quantas metas
// bateu). As metas em si, anotações e o resto do histórico ficam na conta.

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function isSharingHabits(uid: string): Promise<boolean> {
  const snap = await adminDb.collection('users').doc(uid).collection('settings').doc('sharing').get();
  const v = snap.data()?.habitos;
  return typeof v === 'boolean' ? v : HABITS_SHARING_DEFAULT;
}

async function loadDaily(uid: string, days: string[]): Promise<HabitDay[]> {
  const [snap, goals] = await Promise.all([
    adminDb.collection('users').doc(uid).collection('daily_logs')
      .where(FieldPath.documentId(), '>=', days[0])
      .where(FieldPath.documentId(), '<=', days[days.length - 1])
      .get(),
    loadGoals(uid),
  ]);
  const byDate: Record<string, Record<string, unknown>> = {};
  snap.docs.forEach(d => { byDate[d.id] = d.data(); });
  return days.map(day => {
    const log = byDate[day];
    return {
      goals: dayValue('goals_hit', log, goals),
      steps: dayValue('steps', log, null),
      water_ml: dayValue('water_ml', log, null),
      reading_pages: dayValue('reading_pages', log, null),
      study_minutes: dayValue('study_minutes', log, null),
      meditation_minutes: dayValue('meditation_minutes', log, null),
      gym: dayValue('gym_days', log, null),
    };
  });
}

export async function buildHabitsFeed(viewer: string): Promise<HabitsFeed> {
  const today = getTodaySP();
  const days = dateRange(addDaysIso(today, -(HABIT_DAYS - 1)), today);

  const profiles = await adminDb.collection('public_profiles').get();
  const others = profiles.docs.filter(d => d.id !== viewer);

  const [myDaily, mySharing, people] = await Promise.all([
    loadDaily(viewer, days),
    isSharingHabits(viewer),
    Promise.all(others.map(async (p): Promise<HabitPerson | null> => {
      if (!(await isSharingHabits(p.id))) return null;
      const daily = await loadDaily(p.id, days);
      const name = p.data().displayName;
      return { uid: p.id, displayName: typeof name === 'string' && name ? name : 'Sem apelido', daily };
    })),
  ]);

  return {
    days,
    me: { sharing: mySharing, daily: myDaily },
    people: people.filter((p): p is HabitPerson => p !== null)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'pt-BR')),
  };
}
