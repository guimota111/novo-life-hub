'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  Droplet, Film, HeartPulse, Home, BookOpen, Pill,
  LogOut, Calendar, Trophy, Target, KeyRound, X, Check,
  Footprints, GraduationCap, Menu, Wind, Sprout, Tv, Gamepad2, UserRound, Swords, Users, CalendarRange,
} from 'lucide-react';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { useAuth } from '@/contexts/AuthContext';
import MascotGalleryModal from '@/components/MascotGalleryModal';

type NavItem = { label: string; short?: string; href: string; icon: typeof Home };

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'Visão geral',
    items: [
      { label: 'Dashboard',  short: 'Início', href: '/',           icon: Home },
      { label: 'Calendário', href: '/calendario', icon: Calendar },
      { label: 'Metas anuais', href: '/metas-anuais', icon: CalendarRange },
      { label: 'Recordes',   href: '/recordes',   icon: Trophy },
      { label: 'Rivalidade', href: '/rivalidade', icon: Swords },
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
      { label: 'Amigos', href: '/amigos', icon: Users },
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
    <div className="space-y-2 rounded-2xl bg-paper p-3 shadow-card">
      <div className="flex items-center justify-between">
        <span className="label">Alterar senha</span>
        <button onClick={() => setPasswordMode(false)} className="text-ink-3 hover:text-ink" aria-label="Fechar"><X size={14} /></button>
      </div>
      <input type="password" placeholder="Senha atual" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} className="input py-2" />
      <input type="password" placeholder="Nova senha" value={newPw} onChange={(e) => setNewPw(e.target.value)} className="input py-2" />
      {pwError && <p className="text-xs font-bold text-low">{pwError}</p>}
      <button onClick={handlePasswordChange} disabled={pwStatus === 'loading' || pwStatus === 'ok'} className="btn-solid w-full py-2">
        {pwStatus === 'loading' ? 'Salvando…' : pwStatus === 'ok' ? <><Check size={13} /> Salvo</> : 'Salvar'}
      </button>
    </div>
  );

  const name = user?.displayName ?? user?.email?.split('@')[0] ?? 'Você';
  const initial = name.trim().charAt(0).toUpperCase() || 'V';

  const userActions = 'flex h-8 w-8 items-center justify-center rounded-full text-ink-3 transition hover:bg-paper hover:text-ink';

  return (
    <>
      {/* ── Barra lateral (desktop) ─────────────────────────────────────── */}
      <aside className="sticky top-0 hidden h-screen w-[228px] shrink-0 flex-col md:flex" style={{ background: 'rgba(246, 240, 230, 0.55)' }}>
        <Link href="/" className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-paper shadow-card">
            <Image src="/mascot/tamagochi-growing.png" alt="Mascote do Tamagochi Me" width={36} height={36} className="h-9 w-9 object-contain" priority />
          </span>
          <span className="min-w-0">
            <span className="block text-[17px] font-black leading-tight tracking-tight text-ink">Tamagochi Me</span>
            <span className="block text-[11px] font-bold text-ink-3">um dia de cada vez</span>
          </span>
        </Link>

        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          {navGroups.map(group => (
            <div key={group.title} className="mb-1">
              <p className="px-3 pb-0.5 pt-2 text-[10px] font-extrabold uppercase tracking-label text-ink-3">{group.title}</p>
              <div className="space-y-0.5">
                {group.items.map(item => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link key={item.href} href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-3 rounded-2xl px-3 py-[7px] text-[14px] transition ${
                        active ? 'bg-paper font-extrabold text-ink shadow-card' : 'font-bold text-ink-2 hover:bg-paper hover:text-ink'
                      }`}>
                      <Icon size={18} strokeWidth={active ? 2.4 : 2} className={active ? 'text-ink' : 'text-ink-3'} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-2 p-3" ref={pwRef}>
          {passwordMode && passwordForm}
          <div className="rounded-2xl p-2.5" style={{ background: 'rgba(239, 231, 218, 0.8)' }}>
            <Link href="/perfil" className="flex items-center gap-2.5 rounded-xl transition hover:opacity-80" title="Perfil e convites">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-done text-sm font-black text-white">{initial}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-extrabold text-ink" title={user?.email ?? ''}>{name}</span>
                <span className="block truncate text-[11px] font-bold text-ink-3">{user?.email ?? 'dados na nuvem'}</span>
              </span>
            </Link>
            <div className="mt-2 flex items-center justify-between border-t border-rule pt-2">
              <Link href="/perfil" className={userActions} title="Perfil e convites"><UserRound size={15} /></Link>
              <Link href="/metas" className={userActions} title="Metas"><Target size={15} /></Link>
              <button onClick={() => setMascotGalleryOpen(true)} className={userActions} title="Ver mascotes"><Sprout size={15} /></button>
              <button onClick={() => setPasswordMode(v => !v)} className={userActions} title="Alterar senha"><KeyRound size={15} /></button>
              <button onClick={logout} className={`${userActions} hover:!bg-low-soft hover:!text-low`} title="Sair"><LogOut size={15} /></button>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Barra inferior (celular) ────────────────────────────────────── */}
      <div className="fixed inset-x-0 bottom-0 z-40 pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] md:hidden">
        <div className="flex items-stretch rounded-3xl bg-paper p-1.5 shadow-card-lg">
          {primaryNav.map(({ label, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 transition ${active ? 'bg-done-soft text-done' : 'text-ink-3'}`}>
                <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                <span className="text-[10px] font-extrabold">{label}</span>
              </Link>
            );
          })}
          <button onClick={() => setMobileOpen(true)} className="flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-ink-3">
            <Menu size={20} strokeWidth={2} />
            <span className="text-[10px] font-extrabold">Menu</span>
          </button>
        </div>
      </div>

      {/* ── Gaveta (celular) ────────────────────────────────────────────── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="scrim absolute inset-0" onClick={() => { setMobileOpen(false); setPasswordMode(false); }} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-sheet flex-col overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[28px] bg-cream shadow-card-lg">
            <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-paper-3" />
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-paper shadow-card">
                <Image src="/mascot/tamagochi-growing.png" alt="Mascote do Tamagochi Me" width={34} height={34} className="h-8 w-8 object-contain" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-black leading-tight text-ink">Tamagochi Me</p>
                <p className="truncate text-xs font-bold text-ink-3">{user?.email ?? name}</p>
              </div>
              <button onClick={() => { setMobileOpen(false); setPasswordMode(false); }} className="btn btn-icon" aria-label="Fechar"><X size={16} /></button>
            </div>

            {passwordMode && <div className="px-4 pb-3">{passwordForm}</div>}

            <div className="space-y-4 px-4 pb-2">
              {navGroups.map(group => (
                <div key={group.title}>
                  <p className="label-muted mb-1.5 px-1">{group.title}</p>
                  <div className="grid grid-cols-4 gap-2">
                    {group.items.map(item => {
                      const Icon = item.icon;
                      const active = isActive(item.href);
                      return (
                        <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                          className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center shadow-hard-sm ${active ? 'bg-done text-white' : 'bg-paper text-ink-2'}`}>
                          <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                          <span className="text-[11px] font-extrabold leading-tight">{item.short ?? item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-5 gap-2 px-4 py-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <button onClick={() => { setMobileOpen(false); setPasswordMode(false); setMascotGalleryOpen(true); }} className="btn btn-sm flex-col gap-1 rounded-2xl py-2"><Sprout size={15} /> Mascote</button>
              <Link href="/perfil" onClick={() => setMobileOpen(false)} className="btn btn-sm flex-col gap-1 rounded-2xl py-2"><UserRound size={15} /> Perfil</Link>
              <Link href="/metas" onClick={() => setMobileOpen(false)} className="btn btn-sm flex-col gap-1 rounded-2xl py-2"><Target size={15} /> Metas</Link>
              <button onClick={() => setPasswordMode(v => !v)} className="btn btn-sm flex-col gap-1 rounded-2xl py-2"><KeyRound size={15} /> Senha</button>
              <button onClick={() => { setMobileOpen(false); logout(); }} className="btn-low btn-sm flex-col gap-1 rounded-2xl py-2"><LogOut size={15} /> Sair</button>
            </div>
          </div>
        </div>
      )}

      <MascotGalleryModal open={mascotGalleryOpen} onClose={() => setMascotGalleryOpen(false)} />
    </>
  );
}

export { allItems as navItems };
