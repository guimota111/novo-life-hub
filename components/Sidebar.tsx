'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Droplet, Film, HeartPulse, Home, BookOpen, Pill,
  LogOut, Calendar, Trophy, Target, KeyRound, X, Check,
  Footprints, GraduationCap, Menu, Wind, Timer, Sprout, Tv, Gamepad2, Palette, Contrast,
} from 'lucide-react';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import MascotGalleryModal from '@/components/MascotGalleryModal';

type NavItem = { label: string; short?: string; href: string; icon: typeof Home };

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Visão geral',
    items: [
      { label: 'Dashboard',  short: 'Início', href: '/',           icon: Home },
      { label: 'Calendário', href: '/calendario', icon: Calendar },
      { label: 'Recordes',   href: '/recordes',   icon: Trophy },
    ],
  },
  {
    title: 'Corpo',
    items: [
      { label: 'Passos',     href: '/passos',     icon: Footprints },
      { label: 'Exercícios', href: '/exercicios', icon: HeartPulse },
      { label: 'Hidratação', href: '/hidratacao', icon: Droplet },
      { label: 'Creatina',   href: '/creatina',   icon: Pill },
    ],
  },
  {
    title: 'Mente',
    items: [
      { label: 'Leitura',   href: '/leitura',   icon: BookOpen },
      { label: 'Estudo',    href: '/estudo',    icon: GraduationCap },
      { label: 'Meditação', href: '/meditacao', icon: Wind },
    ],
  },
  {
    title: 'Lazer',
    items: [
      { label: 'Filmes', href: '/filmes', icon: Film },
      { label: 'Séries', href: '/series', icon: Tv },
      { label: 'Jogos',  href: '/jogos',  icon: Gamepad2 },
    ],
  },
  {
    title: 'Utilitários',
    items: [
      { label: 'Expediente', href: '/expediente', icon: Timer },
    ],
  },
];

const allItems = navGroups.flatMap(g => g.items);

// Barra inferior: 4 itens principais + Menu
const primaryNav: NavItem[] = [
  { label: 'Início',     href: '/',           icon: Home },
  { label: 'Passos',     href: '/passos',     icon: Footprints },
  { label: 'Exercícios', href: '/exercicios', icon: HeartPulse },
  { label: 'Leitura',    href: '/leitura',    icon: BookOpen },
];

export default function Sidebar() {
  const { logout, user } = useAuth();
  const { mode, toggle } = useTheme();
  const pathname = usePathname();

  const [passwordMode, setPasswordMode] = useState(false);
  const [currentPw,    setCurrentPw]    = useState('');
  const [newPw,        setNewPw]        = useState('');
  const [pwStatus,     setPwStatus]     = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [pwError,      setPwError]      = useState('');
  const [mascotGalleryOpen, setMascotGalleryOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const pwRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = mobileOpen || mascotGalleryOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen, mascotGalleryOpen]);

  // fecha o formulário de senha do desktop ao clicar fora
  useEffect(() => {
    if (!passwordMode) return;
    const onDown = (e: MouseEvent) => {
      if (pwRef.current && !pwRef.current.contains(e.target as Node)) setPasswordMode(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [passwordMode]);

  const handlePasswordChange = async () => {
    if (!user?.email || !currentPw || !newPw) return;
    setPwStatus('loading');
    setPwError('');
    try {
      const credential = EmailAuthProvider.credential(user.email, currentPw);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPw);
      setPwStatus('ok');
      setTimeout(() => {
        setPwStatus('idle');
        setPasswordMode(false);
        setCurrentPw('');
        setNewPw('');
      }, 1500);
    } catch (err: unknown) {
      setPwStatus('error');
      const code = (err as { code?: string }).code;
      setPwError(code === 'auth/wrong-password' ? 'Senha atual incorreta' : 'Erro ao alterar senha');
    }
  };

  function isActive(href: string) {
    return href === '/' ? pathname === '/' : pathname.startsWith(href);
  }

  const passwordForm = (
    <div className="space-y-2 border-2 border-ink bg-paper p-3">
      <div className="flex items-center justify-between">
        <span className="label">Alterar senha</span>
        <button onClick={() => setPasswordMode(false)} className="text-ink-2 hover:text-ink" aria-label="Fechar"><X size={14} /></button>
      </div>
      <input type="password" placeholder="Senha atual" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} className="input py-1.5" />
      <input type="password" placeholder="Nova senha" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="input py-1.5" />
      {pwError && <p className="text-xs font-semibold text-low">{pwError}</p>}
      <button onClick={handlePasswordChange} disabled={pwStatus === 'loading' || pwStatus === 'ok'} className="btn-solid w-full py-1.5">
        {pwStatus === 'loading' ? 'Salvando…' : pwStatus === 'ok' ? <><Check size={13} /> Salvo</> : 'Salvar'}
      </button>
    </div>
  );

  const modeButton = (compact = false) => (
    <button onClick={toggle} title={mode === 'bw' ? 'Mudar para modo Cor' : 'Mudar para modo P&B'}
      className={compact ? 'btn btn-sm' : 'btn w-full justify-between'}>
      <span className="inline-flex items-center gap-2">
        {mode === 'bw' ? <Contrast size={14} /> : <Palette size={14} />}
        {mode === 'bw' ? 'P&B' : 'Cor'}
      </span>
      {!compact && <span className="label-muted">trocar</span>}
    </button>
  );

  return (
    <>
      {/* ── Barra lateral (desktop) ─────────────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r-3 border-ink bg-paper md:flex">
        <div className="flex items-center gap-3 border-b-3 border-ink px-5 py-4">
          <div className="relative h-11 w-11 shrink-0 overflow-hidden border-2 border-ink bg-paper">
            <Image src="/icon.png" alt="Ícone do Tamagochi Me" fill sizes="44px" className="object-cover" priority />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-brand text-ink">Tamagochi</p>
            <p className="font-mono text-[11px] font-bold uppercase tracking-brand text-ink">Me</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {navGroups.map(group => (
            <div key={group.title} className="mb-3">
              <p className="label-muted px-2 pb-1 pt-1">{group.title}</p>
              <div className="space-y-px">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link key={item.href} href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 border-2 px-2.5 py-1.5 text-[13px] font-bold transition-colors ${
                        active ? 'border-ink bg-ink text-paper' : 'border-transparent text-ink hover:border-ink'
                      }`}>
                      <Icon size={16} strokeWidth={active ? 2.6 : 2.2} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t-3 border-ink p-3" ref={pwRef}>
          {passwordMode ? passwordForm : (
            <div className="grid grid-cols-3 gap-1">
              <Link href="/metas" className="btn btn-sm flex-col gap-1 py-2" title="Metas"><Target size={14} /> Metas</Link>
              <button onClick={() => setMascotGalleryOpen(true)} className="btn btn-sm flex-col gap-1 py-2" title="Ver mascotes"><Sprout size={14} /> Mascote</button>
              <button onClick={() => setPasswordMode(true)} className="btn btn-sm flex-col gap-1 py-2" title="Alterar senha"><KeyRound size={14} /> Senha</button>
            </div>
          )}
          {modeButton()}
          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="min-w-0 truncate font-mono text-[10px] font-semibold uppercase tracking-label text-ink-3" title={user?.email ?? ''}>
              {user?.displayName ?? user?.email ?? 'Usuário'}
            </p>
            <button onClick={logout} className="btn-low btn-sm shrink-0" title="Sair"><LogOut size={13} /> Sair</button>
          </div>
        </div>
      </aside>

      {/* ── Barra inferior (celular) ────────────────────────────────────── */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t-3 border-ink bg-paper md:hidden">
        <div className="flex items-stretch pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {primaryNav.map(({ label, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href}
                className={`flex flex-1 flex-col items-center gap-0.5 py-2 ${active ? 'bg-ink text-paper' : 'text-ink'}`}>
                <Icon size={20} strokeWidth={active ? 2.6 : 2} />
                <span className="font-mono text-[9px] font-bold uppercase tracking-label">{label}</span>
              </Link>
            );
          })}
          <button onClick={() => setMobileOpen(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-ink">
            <Menu size={20} strokeWidth={2} />
            <span className="font-mono text-[9px] font-bold uppercase tracking-label">Menu</span>
          </button>
        </div>
      </div>

      {/* ── Gaveta (celular) ────────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="scrim absolute inset-0" onClick={() => { setMobileOpen(false); setPasswordMode(false); }} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[92vh] flex-col overflow-y-auto overscroll-contain border-t-3 border-ink bg-paper">
            <div className="flex items-center gap-3 border-b-2 border-ink px-4 py-3">
              <div className="relative h-10 w-10 shrink-0 overflow-hidden border-2 border-ink">
                <Image src="/icon.png" alt="Ícone do Tamagochi Me" fill sizes="40px" className="object-cover" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] font-bold uppercase tracking-brand text-ink">Tamagochi Me</p>
                <p className="truncate text-xs font-medium text-ink-2">{user?.displayName ?? user?.email ?? 'Usuário'}</p>
              </div>
              {modeButton(true)}
              <button onClick={() => { setMobileOpen(false); setPasswordMode(false); }} className="btn btn-icon" aria-label="Fechar"><X size={16} /></button>
            </div>

            {passwordMode && <div className="border-b-2 border-ink p-3">{passwordForm}</div>}

            <div className="space-y-4 p-4">
              {navGroups.map(group => (
                <div key={group.title}>
                  <p className="label-muted mb-1.5">{group.title}</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {group.items.map(item => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                          className={`flex flex-col items-center gap-1.5 border-2 border-ink px-1 py-3 text-center ${active ? 'bg-ink text-paper' : 'bg-paper text-ink'}`}>
                          <Icon size={20} strokeWidth={active ? 2.6 : 2} />
                          <span className="font-mono text-[9px] font-bold uppercase leading-tight tracking-label">{item.short ?? item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 border-t-2 border-ink px-4 py-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <button onClick={() => { setMobileOpen(false); setPasswordMode(false); setMascotGalleryOpen(true); }} className="btn btn-sm flex-col gap-1 py-2"><Sprout size={14} /> Mascote</button>
              <Link href="/metas" onClick={() => setMobileOpen(false)} className="btn btn-sm flex-col gap-1 py-2"><Target size={14} /> Metas</Link>
              <button onClick={() => setPasswordMode(v => !v)} className="btn btn-sm flex-col gap-1 py-2"><KeyRound size={14} /> Senha</button>
              <button onClick={() => { setMobileOpen(false); logout(); }} className="btn-low btn-sm flex-col gap-1 py-2"><LogOut size={14} /> Sair</button>
            </div>
          </div>
        </div>
      )}

      <MascotGalleryModal open={mascotGalleryOpen} onClose={() => setMascotGalleryOpen(false)} />
    </>
  );
}

export { allItems as navItems };
