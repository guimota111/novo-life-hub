'use client';

import { useCallback, useEffect, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check, Copy, Plus, Save, Ticket, UserRound } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Panel, PanelTitle, Tag, Empty } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { db } from '@/lib/firebase';
import { authedFetch } from '@/lib/authedFetch';
import { copyText } from '@/lib/platform';

interface Invite { code: string; used: boolean; createdAt: number }

export default function PerfilPage() {
  const { user } = useAuth();

  const [name, setName] = useState('');
  const [nameStatus, setNameStatus] = useState<'idle' | 'saving' | 'ok' | 'error'>('idle');
  const [nameError, setNameError] = useState('');

  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [inviteError, setInviteError] = useState('');
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    getDoc(doc(db, 'public_profiles', user.uid)).then(snap => {
      setName((snap.data()?.displayName as string | undefined) ?? user.displayName ?? '');
    });
  }, [user]);

  const loadInvites = useCallback(async () => {
    const res = await authedFetch('/api/invites');
    const data = await res.json().catch(() => ({}));
    if (res.ok) setInvites(data.invites ?? []);
    else setInviteError(data.error ?? 'Erro ao carregar convites.');
  }, []);

  useEffect(() => { if (user) loadInvites(); }, [user, loadInvites]);

  const saveName = async () => {
    if (!user) return;
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2 || clean.length > 30) {
      setNameStatus('error');
      setNameError('O apelido deve ter entre 2 e 30 caracteres.');
      return;
    }
    setNameStatus('saving');
    setNameError('');
    try {
      await setDoc(doc(db, 'public_profiles', user.uid), { displayName: clean, updatedAt: serverTimestamp() });
      await updateProfile(user, { displayName: clean });
      setName(clean);
      setNameStatus('ok');
      setTimeout(() => setNameStatus('idle'), 2000);
    } catch {
      setNameStatus('error');
      setNameError('Não foi possível salvar.');
    }
  };

  const createInvite = async () => {
    setCreating(true);
    setInviteError('');
    try {
      const res = await authedFetch('/api/invites', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setInviteError(data.error ?? 'Erro ao criar convite.');
      await loadInvites();
    } finally {
      setCreating(false);
    }
  };

  const inviteLink = (code: string) => `${window.location.origin}/login?convite=${code}`;

  const copy = async (code: string) => {
    const link = inviteLink(code);
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Tamagochi Me', text: `Vem competir comigo no Tamagochi! Código: ${code}`, url: link });
        return;
      }
    } catch (e) {
      // Cancelou a folha de compartilhar: não faz mais nada (copiar depois
      // disso falha no Safari, que já perdeu o toque do usuário).
      if ((e as DOMException)?.name === 'AbortError') return;
    }
    if (!(await copyText(link))) return;
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  };

  const pending = invites?.filter(i => !i.used) ?? [];
  const used = invites?.filter(i => i.used) ?? [];

  return (
    <AppShell title="Perfil" subtitle="Seu apelido e convites para amigos" icon={UserRound}>
      <div className="grid items-start gap-4 2xl:grid-cols-2">
        <Panel>
          <PanelTitle icon={UserRound}>Apelido</PanelTitle>
          <p className="mb-3 text-sm font-medium text-ink-2">É o nome que seus amigos veem nas competições. Seus dados continuam privados.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="Seu apelido" className="input flex-1 py-2.5" />
            <button onClick={saveName} disabled={nameStatus === 'saving'} className="btn-solid px-5 py-2.5">
              {nameStatus === 'ok' ? <><Check size={14} /> Salvo</> : nameStatus === 'saving' ? 'Salvando…' : <><Save size={14} /> Salvar</>}
            </button>
          </div>
          {nameError && <p className="mt-2 text-sm font-bold text-low">{nameError}</p>}
          <p className="mt-2 break-all text-xs font-medium text-ink-3">{user?.email}</p>
        </Panel>

        <Panel>
          <PanelTitle icon={Ticket} right={`${pending.length} de 5 disponíveis`}>Convites</PanelTitle>
          <p className="mb-3 text-sm font-medium text-ink-2">
            O Tamagochi é só para convidados. Cada código cria uma conta; mande o link para um amigo.
          </p>
          <button onClick={createInvite} disabled={creating || pending.length >= 5} className="btn-solid mb-3 py-2.5">
            <Plus size={14} /> {creating ? 'Gerando…' : 'Gerar convite'}
          </button>
          {inviteError && <p className="mb-3 text-sm font-bold text-low">{inviteError}</p>}

          {invites === null ? (
            <p className="label-muted">Carregando…</p>
          ) : invites.length === 0 ? (
            <Empty>Nenhum convite ainda.</Empty>
          ) : (
            <ul className="space-y-2">
              {pending.map(i => (
                <li key={i.code} className="flex items-center justify-between gap-3 rounded-2xl bg-paper-2 px-3 py-2">
                  <span className="font-mono text-base font-bold tracking-widest">{i.code}</span>
                  <button onClick={() => copy(i.code)} className="btn btn-sm">
                    {copied === i.code ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Enviar link</>}
                  </button>
                </li>
              ))}
              {used.map(i => (
                <li key={i.code} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 opacity-60">
                  <span className="font-mono text-base font-bold tracking-widest line-through">{i.code}</span>
                  <Tag tone="done">Usado</Tag>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </AppShell>
  );
}
