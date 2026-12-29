'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  collection, doc, documentId, getDocs, onSnapshot, query, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  ANNUAL_HABITS, DEFAULT_DAILY_GOALS, MIN_TARGET,
  type AnnualDailyGoals, type AnnualDay, type AnnualTargets,
} from '@/lib/annualGoals';

// Metas do ano em users/{uid}/settings/annual_goals_{ano}: { year, targets }.
// As regras do Firestore já cobrem users/{uid}/** (só o dono).

const goalsRef = (uid: string, year: number) => doc(db, 'users', uid, 'settings', `annual_goals_${year}`);

function parseTargets(raw: unknown): AnnualTargets {
  const src = (raw ?? {}) as Record<string, unknown>;
  const out = {} as AnnualTargets;
  for (const h of ANNUAL_HABITS) {
    const v = src[h.key];
    out[h.key] = typeof v === 'number' && Number.isFinite(v) ? Math.max(MIN_TARGET, Math.min(100, v)) : null;
  }
  return out;
}

/** targets: undefined = carregando; null = ainda não definiu as metas do ano. */
export function useAnnualTargets(uid: string | undefined, year: number) {
  const [state, setState] = useState<{ id: string; targets: AnnualTargets | null } | null>(null);
  const [error, setError] = useState(false);
  const id = `${uid}/${year}`;

  useEffect(() => {
    if (!uid) return;
    setError(false);
    return onSnapshot(
      goalsRef(uid, year),
      snap => setState({ id, targets: snap.exists() ? parseTargets(snap.data().targets) : null }),
      () => setError(true),
    );
  }, [uid, year, id]);

  const save = useCallback(async (targets: AnnualTargets) => {
    if (!uid) return;
    await setDoc(goalsRef(uid, year), { year, targets, updatedAt: serverTimestamp() });
  }, [uid, year]);

  return { targets: state?.id === id ? state.targets : undefined, error, save };
}

/** Registros de start a end (inclusive); undefined enquanto carrega. */
export function useLogsRange(uid: string | undefined, start: string, end: string) {
  const [state, setState] = useState<{ id: string; logs: Record<string, Partial<AnnualDay>> } | null>(null);
  const [error, setError] = useState(false);
  const id = `${uid}/${start}/${end}`;
  const empty = start > end;

  useEffect(() => {
    if (!uid || empty) return;
    let alive = true;
    setError(false);
    getDocs(query(
      collection(db, 'users', uid, 'daily_logs'),
      where(documentId(), '>=', start),
      where(documentId(), '<=', end),
    )).then(snap => {
      if (!alive) return;
      const logs: Record<string, Partial<AnnualDay>> = {};
      snap.docs.forEach(d => { logs[d.id] = d.data() as Partial<AnnualDay>; });
      setState({ id, logs });
    }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [uid, start, end, id, empty]);

  return { logs: empty ? EMPTY : state?.id === id ? state.logs : undefined, error };
}
const EMPTY: Record<string, Partial<AnnualDay>> = {};

/** Metas diárias (as mesmas de /metas), ao vivo. */
export function useDailyGoals(uid: string | undefined): AnnualDailyGoals | undefined {
  const [goals, setGoals] = useState<AnnualDailyGoals>();
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'users', uid, 'settings', 'goals'),
      snap => setGoals({ ...DEFAULT_DAILY_GOALS, ...(snap.data() as Partial<AnnualDailyGoals> | undefined) }),
      () => setGoals(DEFAULT_DAILY_GOALS),
    );
  }, [uid]);
  return goals;
}
