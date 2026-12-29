'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { useTapToggle } from '@/lib/useTapToggle';

const DAY_LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']; // Seg..Dom
const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

function dateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface HeatmapCell {
  /** Classe de nível: lv1 … lv4 (ver globals.css). */
  colorClass: string;
  tooltip?: ReactNode;
}

interface CalendarHeatmapProps {
  start: Date;
  end: Date;
  today: string; // YYYY-MM-DD — dias depois disso não são renderizados
  getCell: (dateKey: string) => HeatmapCell | null;
  emptyClass?: string;
}

// Meses inteiros (<=~6 semanas) viram um calendário tradicional (semanas em
// linha); períodos maiores viram um grid estilo "contribution graph" (semanas
// em coluna), como um mapa de contribuições.
export default function CalendarHeatmap({
  start, end, today, getCell, emptyClass = 'lv0',
}: CalendarHeatmapProps) {
  const tap = useTapToggle<string>();
  const gridStart = useMemo(() => {
    const d = new Date(start);
    const dow = (d.getDay() + 6) % 7; // 0 = segunda
    d.setDate(d.getDate() - dow);
    return d;
  }, [start]);

  const gridEnd = useMemo(() => {
    const d = new Date(end);
    const dow = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() + (6 - dow));
    return d;
  }, [end]);

  const gridDays = Math.round((gridEnd.getTime() - gridStart.getTime()) / 86_400_000) + 1;
  const weeks = gridDays / 7;

  const columns = useMemo(() => {
    const cols: { date: Date; key: string }[][] = [];
    for (let w = 0; w < weeks; w++) {
      const col: { date: Date; key: string }[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + w * 7 + d);
        col.push({ date, key: dateStr(date) });
      }
      cols.push(col);
    }
    return cols;
  }, [gridStart, weeks]);

  // Tamanho do quadradinho na grade do ano: cresce com a largura (globals.css).
  const CELL = 'var(--heat-cell)';
  const GAP = 3;
  const isMonthGrid = weeks <= 6;

  const monthLabels = useMemo(() => {
    const labels: { colIndex: number; label: string }[] = [];
    let lastMonth = -1;
    columns.forEach((col, i) => {
      const month = col[0].date.getMonth();
      const hasNewMonth = col.some(c => c.date.getDate() === 1);
      if ((hasNewMonth || i === 0) && month !== lastMonth) {
        labels.push({ colIndex: i, label: MONTHS_SHORT[month] });
        lastMonth = month;
      }
    });
    return labels;
  }, [columns]);

  const anchorFor = (colIndex: number, colCount: number, edge: number): 'start' | 'center' | 'end' => {
    if (colCount <= 1) return 'center';
    if (colIndex < edge) return 'start';
    if (colIndex >= colCount - edge) return 'end';
    return 'center';
  };

  const renderCell = (
    key: string, date: Date, anchor: 'start' | 'center' | 'end' = 'center', fill = false,
  ) => {
    const inRange = date >= start && date <= end && key <= today;
    const cell = inRange ? getCell(key) : null;
    const cls = cell ? cell.colorClass : inRange ? emptyClass : 'lv-future';
    const isToday = key === today;
    const pos =
      anchor === 'start' ? { left: 0 } :
      anchor === 'end'   ? { right: 0 } :
      { left: '50%', transform: 'translateX(-50%)' };
    return (
      <div key={key} className={`group/cell relative ${fill ? 'aspect-square' : ''} ${cell?.tooltip ? 'cursor-pointer' : ''}`}
        onClick={cell?.tooltip ? () => tap.toggle(key) : undefined}>
        <div
          className={`cell ${cls} ${fill ? 'h-full w-full' : ''} ${isToday ? 'today-ring' : ''}`}
          style={fill ? undefined : { width: CELL, height: CELL }}
        />
        {cell?.tooltip && (
          <div
            className={`pointer-events-none absolute z-30 ${tap.active === key ? 'block' : 'hidden group-hover/cell:block'}`}
            style={{ bottom: '100%', marginBottom: 6, ...pos }}
          >
            <div className="dialog px-2.5 py-1.5 shadow-hard-sm" style={{ minWidth: 120 }}>
              {cell.tooltip}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (isMonthGrid) {
    return (
      <div ref={tap.ref} className="w-full max-w-[420px]">
        <div className="mb-1 grid grid-cols-7 gap-[3px]">
          {DAY_LETTERS.map((d, i) => (
            <div key={i} className="text-center font-mono text-[10px] font-semibold text-ink-2">{d}</div>
          ))}
        </div>
        <div className="space-y-[3px]">
          {columns.map((week, wi) => (
            <div key={wi} className="grid grid-cols-7 gap-[3px]">
              {week.map(({ date, key }, di) => renderCell(key, date, anchorFor(di, 7, 3), true))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={tap.ref} className="heat-fluid overflow-x-auto">
      <div
        className="heat-grid"
        style={{
          '--heat-weeks': weeks, '--heat-side': '28px', '--heat-min': '13px',
          minWidth: `calc(${weeks} * (${CELL} + ${GAP}px) + 28px)`,
        } as CSSProperties}
      >
        <div className="relative mb-1 ml-7" style={{ height: 12 }}>
          {monthLabels.map((m, i) => (
            <span key={i} className="absolute font-mono text-[9px] font-semibold uppercase text-ink-2" style={{ left: `calc(${m.colIndex} * (${CELL} + ${GAP}px))` }}>
              {m.label}
            </span>
          ))}
        </div>
        <div className="flex gap-[3px]">
          <div className="flex flex-col gap-[3px]" style={{ width: 20 }}>
            {DAY_LETTERS.map((d, i) => (
              <span key={i} className="font-mono text-[9px] font-semibold text-ink-2" style={{ height: CELL, lineHeight: CELL }}>
                {i % 2 === 0 ? d : ''}
              </span>
            ))}
          </div>
          {columns.map((col, ci) => (
            <div key={ci} className="flex flex-col gap-[3px]">
              {col.map(({ date, key }) => renderCell(key, date, anchorFor(ci, columns.length, 7)))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Legenda padrão "Menos … Mais" para heatmaps de nível. */
export function HeatmapLegend({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-label text-ink-2 ${className}`}>
      <span>Menos</span>
      {['lv0', 'lv1', 'lv2', 'lv3', 'lv4'].map(cls => <span key={cls} className={`cell ${cls} h-3 w-3`} />)}
      <span>Mais</span>
    </div>
  );
}
