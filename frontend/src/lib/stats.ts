/** Aggregations derived purely from the (effective) activity log. Rebuildable at any time. */
import type { ActivityLog, DhikrItem, Goal } from './types';
import { addDays, range, weekStartOf, monthStartOf } from './time';

export const GROUPS = {
  tasbih: ['subhanallah', 'subhan_wabihamdih', 'subhan_azim_wabihamdih', 'kalimatan', 'juwayriya', 'baqiyat'],
  tahmid: ['alhamdulillah', 'baqiyat'],
  tahlil: ['la_ilaha_illallah', 'tahlil_full', 'baqiyat', 'tamam_mia', 'after_prayer_tahlil'],
  takbir: ['allahu_akbar', 'baqiyat'],
  salawat: ['salawat', 'salawat_ibrahimiyya'],
  istighfar: ['astaghfirullah', 'astaghfirullah_watub', 'istighfar_hayy', 'rabbighfir_li', 'sayyid_istighfar', 'after_prayer_istighfar'],
} as const;

export const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export const FARD_LABEL: Record<string, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
export const RAWATIB_SLOTS = [
  { id: 'fajr_before', label: 'قبل الفجر', rakaat: 2 },
  { id: 'dhuhr_before', label: 'قبل الظهر', rakaat: 4 },
  { id: 'dhuhr_after', label: 'بعد الظهر', rakaat: 2 },
  { id: 'maghrib_after', label: 'بعد المغرب', rakaat: 2 },
  { id: 'isha_after', label: 'بعد العشاء', rakaat: 2 },
] as const;

export interface DayStats {
  date: string;
  dhikr: number;
  istighfar: number;
  tasbih: number;
  tahmid: number;
  tahlil: number;
  takbir: number;
  salawat: number;
  ikhlas: number;
  ikhlasGroups: number;
  quranPages: number;
  quranAyahs: number;
  quranLetters: number;
  sessions: number;
  setsCompleted: string[];
  fard: string[];
  rawatibSlots: string[];
  rawatibRakaat: number;
  nawafil: string[];
  fasts: string[];
  deeds: string[];
  byItem: Record<string, number>;
  active: boolean;
}

export const emptyDay = (date: string): DayStats => ({
  date,
  dhikr: 0,
  istighfar: 0,
  tasbih: 0,
  tahmid: 0,
  tahlil: 0,
  takbir: 0,
  salawat: 0,
  ikhlas: 0,
  ikhlasGroups: 0,
  quranPages: 0,
  quranAyahs: 0,
  quranLetters: 0,
  sessions: 0,
  setsCompleted: [],
  fard: [],
  rawatibSlots: [],
  rawatibRakaat: 0,
  nawafil: [],
  fasts: [],
  deeds: [],
  byItem: {},
  active: false,
});

const has = (list: readonly string[], id: string) => list.includes(id);

export function computeDaily(logs: ActivityLog[]): Map<string, DayStats> {
  const map = new Map<string, DayStats>();
  const sessions = new Map<string, Set<string>>();
  const pages = new Map<string, Set<number>>();
  const get = (d: string) => {
    let s = map.get(d);
    if (!s) map.set(d, (s = emptyDay(d)));
    return s;
  };
  for (const l of logs) {
    if (l.type === 'undo') continue;
    const s = get(l.localDate);
    switch (l.type) {
      case 'dhikr': {
        s.dhikr += l.count;
        s.byItem[l.itemId] = (s.byItem[l.itemId] ?? 0) + l.count;
        for (const [g, ids] of Object.entries(GROUPS)) if (has(ids, l.itemId)) (s as unknown as Record<string, number>)[g] += l.count;
        if (l.itemId === 'ikhlas') s.ikhlas += l.count;
        if (l.sessionId) {
          const set = sessions.get(l.localDate) ?? new Set();
          set.add(l.sessionId);
          sessions.set(l.localDate, set);
        }
        break;
      }
      case 'quran': {
        const m = l.meta ?? {};
        s.quranAyahs += Number(m.ayahs ?? 0);
        s.quranLetters += Number(m.letters ?? l.count);
        const set = pages.get(l.localDate) ?? new Set();
        for (const p of (m.pages as number[] | undefined) ?? []) set.add(p);
        pages.set(l.localDate, set);
        break;
      }
      case 'set_complete':
        if (l.setId && !s.setsCompleted.includes(l.setId)) s.setsCompleted.push(l.setId);
        break;
      case 'prayer': {
        const m = l.meta ?? {};
        if (l.itemId === 'fard_prayers' && m.prayer && !s.fard.includes(String(m.prayer))) s.fard.push(String(m.prayer));
        else if (l.itemId === 'rawatib' && m.slot && !s.rawatibSlots.includes(String(m.slot))) {
          s.rawatibSlots.push(String(m.slot));
          s.rawatibRakaat += l.count;
        } else if (l.itemId !== 'fard_prayers' && l.itemId !== 'rawatib' && !s.nawafil.includes(l.itemId)) s.nawafil.push(l.itemId);
        break;
      }
      case 'fast':
        if (!s.fasts.includes(l.itemId)) s.fasts.push(l.itemId);
        break;
      case 'deed':
        s.deeds.push(l.itemId);
        break;
    }
  }
  for (const s of map.values()) {
    for (const k of ['dhikr', 'istighfar', 'tasbih', 'tahmid', 'tahlil', 'takbir', 'salawat', 'ikhlas'] as const) s[k] = Math.max(0, s[k]);
    for (const k of Object.keys(s.byItem)) s.byItem[k] = Math.max(0, s.byItem[k]);
    s.ikhlasGroups = Math.floor(s.ikhlas / 10);
    s.sessions = sessions.get(s.date)?.size ?? 0;
    s.quranPages = pages.get(s.date)?.size ?? 0;
    s.active = s.dhikr > 0 || s.quranAyahs > 0 || s.setsCompleted.length > 0 || s.fard.length > 0 || s.rawatibRakaat > 0 || s.fasts.length > 0 || s.deeds.length > 0 || s.nawafil.length > 0;
  }
  return map;
}

export function seriesFor(daily: Map<string, DayStats>, from: string, to: string): DayStats[] {
  return range(from, to).map((d) => daily.get(d) ?? emptyDay(d));
}

export interface Totals {
  dhikr: number;
  istighfar: number;
  tasbih: number;
  tahmid: number;
  tahlil: number;
  takbir: number;
  salawat: number;
  ikhlasGroups: number;
  rawatibDays: number;
  quranPages: number;
  quranAyahs: number;
  quranLetters: number;
  morningDays: number;
  eveningDays: number;
  activeDays: number;
  sessions: number;
}

export function totalsOf(days: Iterable<DayStats>): Totals {
  const t: Totals = { dhikr: 0, istighfar: 0, tasbih: 0, tahmid: 0, tahlil: 0, takbir: 0, salawat: 0, ikhlasGroups: 0, rawatibDays: 0, quranPages: 0, quranAyahs: 0, quranLetters: 0, morningDays: 0, eveningDays: 0, activeDays: 0, sessions: 0 };
  for (const d of days) {
    t.dhikr += d.dhikr;
    t.istighfar += d.istighfar;
    t.tasbih += d.tasbih;
    t.tahmid += d.tahmid;
    t.tahlil += d.tahlil;
    t.takbir += d.takbir;
    t.salawat += d.salawat;
    t.ikhlasGroups += d.ikhlasGroups;
    t.rawatibDays += d.rawatibRakaat >= 12 ? 1 : 0;
    t.quranPages += d.quranPages;
    t.quranAyahs += d.quranAyahs;
    t.quranLetters += d.quranLetters;
    t.morningDays += d.setsCompleted.includes('morning') ? 1 : 0;
    t.eveningDays += d.setsCompleted.includes('evening') ? 1 : 0;
    t.activeDays += d.active ? 1 : 0;
    t.sessions += d.sessions;
  }
  return t;
}

/** current streak counted kindly: today not yet active does not break it */
export function streak(daily: Map<string, DayStats>, today: string): number {
  let d = daily.get(today)?.active ? today : addDays(today, -1);
  let n = 0;
  while (daily.get(d)?.active) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

export function goalWindow(goal: Goal, today: string, weekStart: number): [string, string] {
  switch (goal.period) {
    case 'daily':
      return [today, today];
    case 'weekly': {
      const s = weekStartOf(today, weekStart);
      return [s, addDays(s, 6)];
    }
    case 'monthly':
      return [monthStartOf(today), today];
    default:
      return [goal.startDate ?? today, goal.endDate ?? today];
  }
}

export function goalProgress(goal: Goal, daily: Map<string, DayStats>, today: string, weekStart: number) {
  const [from, to] = goalWindow(goal, today, weekStart);
  let value = 0;
  for (const d of range(from, to < today ? to : today)) {
    const s = daily.get(d);
    if (!s) continue;
    if (goal.metric === 'pages') value += s.quranPages;
    else if (goal.metric === 'set') value += s.setsCompleted.includes(goal.itemId) ? 1 : 0;
    else if (goal.metric === 'done') {
      if (goal.itemId === 'rawatib') value += s.rawatibRakaat >= 12 ? 1 : 0;
      else value += s.nawafil.includes(goal.itemId) || s.fasts.includes(goal.itemId) || s.deeds.includes(goal.itemId) ? 1 : 0;
    } else value += s.byItem[goal.itemId] ?? 0;
  }
  return { value, target: goal.target, ratio: goal.target ? Math.min(1, value / goal.target) : 0, from, to };
}

export function topItems(days: DayStats[], items: Map<string, DhikrItem>, n = 6) {
  const acc: Record<string, number> = {};
  for (const d of days) for (const [k, v] of Object.entries(d.byItem)) acc[k] = (acc[k] ?? 0) + v;
  return Object.entries(acc)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id, value]) => ({ id, title: items.get(id)?.title ?? id, value }));
}
