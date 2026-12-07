import type { DayStats, Totals } from '@/lib/stats';
import type { ActivityLog } from '@/lib/types';

const COLS: [keyof DayStats, string][] = [
  ['date', 'date'],
  ['dhikr', 'dhikr_total'],
  ['istighfar', 'istighfar'],
  ['tasbih', 'tasbih'],
  ['tahmid', 'tahmid'],
  ['tahlil', 'tahlil'],
  ['takbir', 'takbir'],
  ['salawat', 'salawat'],
  ['ikhlas', 'ikhlas'],
  ['ikhlasGroups', 'ikhlas_groups'],
  ['quranPages', 'quran_pages'],
  ['quranAyahs', 'quran_ayahs'],
  ['rawatibRakaat', 'rawatib_rakaat'],
  ['sessions', 'sessions'],
];

const esc = (v: unknown) => {
  const s = Array.isArray(v) ? v.join(' ') : String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** UTF-8 CSV with BOM so spreadsheet apps open Arabic text correctly. */
export function toCSV(days: DayStats[]): string {
  const header = [...COLS.map((c) => c[1]), 'fard_prayers', 'sets_completed', 'fasts', 'deeds'];
  const rows = days.map((d) => [...COLS.map(([k]) => esc(d[k])), esc(d.fard), esc(d.setsCompleted), esc(d.fasts), esc(d.deeds)].join(','));
  return '﻿' + [header.join(','), ...rows].join('\r\n');
}

export function toJSON(payload: { from: string; to: string; totals: Totals; days: DayStats[]; logs?: ActivityLog[] }) {
  return JSON.stringify({ app: 'ghiraas', exportedAt: new Date().toISOString(), note: 'سجل أعمال أبلغ المستخدم عن أدائها؛ ليس حساباً للأجر.', ...payload }, null, 2);
}

export function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
