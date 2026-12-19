'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  collection, doc, documentId, getDocs, onSnapshot, query, setDoc, where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

// Anotações pessoais do dia, usadas pelos cartões do dashboard (Top 3,
// check-in de humor/energia e "uma linha por dia"). Ficam numa coleção
// própria, users/{uid}/day_notes/{AAAA-MM-DD}, e não em daily_logs: assim
// nenhuma rota que lê daily_logs (amigos, rivalidade, aparelhos) as enxerga.
// As regras do Firestore já cobrem: tudo em users/{uid}/** é só do dono.

export type Top3Item = { t: string; d: boolean };

export interface DayNotes {
  top3?: Top3Item[];
  mood?: number;     // 1–5
  energy?: number;   // 1–5
  line?: string;     // "uma linha por dia"
}

export const EMPTY_TOP3: Top3Item[] = [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }];

export function useDayNotes(uid: string | undefined, today: string, recentKeys: string[]) {
  const [notes, setNotes] = useState<DayNotes>({});
  const [recent, setRecent] = useState<Record<string, DayNotes>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!uid) return;
    setLoaded(false);
    return onSnapshot(doc(db, 'users', uid, 'day_notes', today), snap => {
      setNotes(snap.exists() ? (snap.data() as DayNotes) : {});
      setLoaded(true);
    });
  }, [uid, today]);

  const first = recentKeys[0];
  const last = recentKeys[recentKeys.length - 1];
  useEffect(() => {
    if (!uid || !first || !last) return;
    getDocs(query(
      collection(db, 'users', uid, 'day_notes'),
      where(documentId(), '>=', first),
      where(documentId(), '<=', last),
    )).then(snap => {
      const out: Record<string, DayNotes> = {};
      snap.docs.forEach(d => { out[d.id] = d.data() as DayNotes; });
      setRecent(out);
    }).catch(() => setRecent({}));
  }, [uid, first, last]);

  const save = useCallback(async (fields: Partial<DayNotes>) => {
    if (!uid) return;
    setNotes(prev => ({ ...prev, ...fields }));
    await setDoc(doc(db, 'users', uid, 'day_notes', today), { ...fields, updatedAt: new Date() }, { merge: true });
  }, [uid, today]);

  return { notes, recent, loaded, save };
}

// "Esvaziar a cabeça": um texto livre, uma ideia por linha, que não depende
// do dia. Fica em users/{uid}/settings/brain_dump, como as outras preferências.
export function useBrainDump(uid: string | undefined) {
  const [text, setText] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(doc(db, 'users', uid, 'settings', 'brain_dump'), snap => {
      const v = snap.exists() ? snap.data().text : '';
      setText(typeof v === 'string' ? v : '');
      setLoaded(true);
    });
  }, [uid]);

  const save = useCallback(async (next: string) => {
    if (!uid) return;
    setText(next);
    await setDoc(doc(db, 'users', uid, 'settings', 'brain_dump'), { text: next, updatedAt: new Date() }, { merge: true });
  }, [uid]);

  return { text, loaded, save };
}
