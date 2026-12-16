'use client';

import type { ReactNode, ButtonHTMLAttributes, ElementType } from 'react';
import { X } from 'lucide-react';

// Primitivas do design Stepal: cartões brancos arredondados, pílulas, rótulos
// pequenos em caixa alta e números em peso black. Cores em globals.css.

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

// ── Caixas ────────────────────────────────────────────────────────────────────

export function Panel({ className, children, soft = false }: { className?: string; children: ReactNode; soft?: boolean }) {
  return <div className={cx(soft ? 'panel-soft' : 'panel', className)}>{children}</div>;
}

/** Título de seção dentro de um Panel: rótulo à esquerda, extra à direita. */
export function PanelTitle({ children, right, className, icon: Icon }: {
  children: ReactNode; right?: ReactNode; className?: string; icon?: ElementType;
}) {
  return (
    <div className={cx('panel-title', className)}>
      <span className="inline-flex items-center gap-2">
        {Icon && <Icon size={14} strokeWidth={2.4} />}
        {children}
      </span>
      {right && <span className="label-muted normal-case tracking-normal">{right}</span>}
    </div>
  );
}

export function Inset({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('inset', className)}>{children}</div>;
}

// ── Texto ─────────────────────────────────────────────────────────────────────

export function Label({ children, className, muted = false }: { children: ReactNode; className?: string; muted?: boolean }) {
  return <span className={cx(muted ? 'label-muted' : 'label', className)}>{children}</span>;
}

export function Num({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('num', className)}>{children}</span>;
}

/** Pílula de score (ex.: 68%). */
export function Score({ children, className, size = 'md' }: { children: ReactNode; className?: string; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'lg' ? 'text-4xl sm:text-5xl px-3 py-1' : size === 'sm' ? 'text-sm px-1.5' : 'text-2xl';
  return <span className={cx('score', sz, className)}>{children}</span>;
}

export type TagTone = 'ink' | 'solid' | 'done' | 'part' | 'low' | 'hi';
// Nomes literais: o Tailwind só emite classes de @layer components que
// aparecem escritas por extenso em algum arquivo.
const TAG_CLASS: Record<TagTone, string> = {
  ink: 'tag', solid: 'tag-solid', done: 'tag-done', part: 'tag-part', low: 'tag-low', hi: 'tag-hi',
};
export function Tag({ children, tone = 'ink', className }: { children: ReactNode; tone?: TagTone; className?: string }) {
  return <span className={cx(TAG_CLASS[tone], className)}>{children}</span>;
}

// ── Botão ─────────────────────────────────────────────────────────────────────

export type ButtonVariant = 'outline' | 'solid' | 'hi' | 'done' | 'low' | 'ghost';
const BUTTON_CLASS: Record<ButtonVariant, string> = {
  outline: 'btn', solid: 'btn-solid', hi: 'btn-hi', done: 'btn-done', low: 'btn-low', ghost: 'btn-ghost',
};
export function Button({ variant = 'outline', size, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant; size?: 'sm' | 'icon';
}) {
  return (
    <button type="button" className={cx(BUTTON_CLASS[variant], size === 'sm' && 'btn-sm', size === 'icon' && 'btn-icon', className)} {...rest}>
      {children}
    </button>
  );
}

// ── Formulário ────────────────────────────────────────────────────────────────

export const inputCls = 'input';

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="field-label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-ink-3">{hint}</p>}
    </div>
  );
}

// ── Abas / segmentado ─────────────────────────────────────────────────────────

export function Seg<T extends string>({ value, onChange, options, className, grow = false }: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  className?: string;
  grow?: boolean;
}) {
  return (
    <div className={cx('seg', grow && 'flex w-full', className)} role="tablist">
      {options.map(o => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value}
          disabled={o.disabled}
          className={cx(value === o.value && 'active', 'disabled:opacity-40')}
          onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Barras ────────────────────────────────────────────────────────────────────

export type BarState = 'done' | 'part' | 'low' | 'ink' | 'hi';
export const BAR_CLASS: Record<BarState, string> = {
  done: 'bar-done', part: 'bar-part', low: 'bar-low', ink: 'bar-ink', hi: 'bar-hi',
};
const TEXT_CLASS = { done: 'text-done', part: 'text-part', low: 'text-low', hi: 'text-hi' } as const;

/** Estado padrão: meta batida = done; abaixo de 39% = low; senão part. */
export function barState(pct: number): BarState {
  if (pct >= 100) return 'done';
  if (pct < 39) return 'low';
  return 'part';
}

export function Track({ pct, state, className, size = 'md' }: { pct: number; state?: BarState; className?: string; size?: 'md' | 'lg' }) {
  const p = Math.max(0, Math.min(100, pct));
  const st = state ?? barState(p);
  return (
    <div className={cx('track', size === 'lg' && 'track-lg', className)} role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <span className={cx('bar', BAR_CLASS[st])} style={{ width: `${p}%` }} />
    </div>
  );
}

/** Nível de heatmap (0–4) a partir de uma porcentagem. */
export function level(pct: number): 0 | 1 | 2 | 3 | 4 {
  if (pct >= 100) return 4;
  if (pct >= 60) return 3;
  if (pct >= 30) return 2;
  if (pct > 0) return 1;
  return 0;
}

export const LEVEL_CLASS = ['lv0', 'lv1', 'lv2', 'lv3', 'lv4'] as const;

// ── Tiles de estatística ──────────────────────────────────────────────────────

export function StatTile({ label, value, sub, icon: Icon, className, tone }: {
  label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: ElementType; className?: string; tone?: 'done' | 'part' | 'low' | 'hi';
}) {
  return (
    <div className={cx('inset flex min-w-0 flex-col gap-1.5 p-3 sm:p-4', className)}>
      <div className="flex items-start justify-between gap-1.5">
        <span className="label-muted min-w-0 hyphens-auto break-words leading-tight">{label}</span>
        {Icon && <Icon size={13} className={cx('shrink-0', tone ? TEXT_CLASS[tone] : 'text-ink')} strokeWidth={2.4} />}
      </div>
      <span className={cx('num text-xl leading-none truncate sm:text-2xl', tone && TEXT_CLASS[tone])}>{value}</span>
      {sub && <span className="text-[11px] font-bold text-ink-3 truncate">{sub}</span>}
    </div>
  );
}

// ── Vazio ─────────────────────────────────────────────────────────────────────

export function Empty({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('rounded-2xl border border-dashed border-rule bg-paper-2 px-6 py-8 text-center', className)}>
      <span className="text-[13px] font-bold text-ink-3">{children}</span>
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────────────────────────

export function Modal({ title, onClose, children, wide = false, eyebrow }: {
  title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; eyebrow?: ReactNode;
}) {
  return (
    <div className="scrim fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cx('dialog max-h-sheet w-full overflow-y-auto overflow-x-hidden overscroll-contain', wide ? 'sm:max-w-3xl' : 'sm:max-w-md')}
        role="dialog" aria-modal="true">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-rule-soft bg-paper px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {eyebrow && <p className="label-muted">{eyebrow}</p>}
            <h2 className="truncate text-lg font-black leading-tight text-ink sm:text-xl">{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="btn-ghost btn-icon shrink-0 bg-paper-2"><X size={16} /></button>
        </div>
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">{children}</div>
      </div>
    </div>
  );
}

// ── Ícone em caixa ────────────────────────────────────────────────────────────

export function IconBox({ icon: Icon, className, size = 16, solid = false }: { icon: ElementType; className?: string; size?: number; solid?: boolean }) {
  return (
    <span className={cx('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', solid ? 'bg-done text-white' : 'bg-paper-2 text-ink-2', className)}>
      <Icon size={size} strokeWidth={2.2} />
    </span>
  );
}
