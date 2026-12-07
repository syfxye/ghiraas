/**
 * Derives the symbolic garden from the activity log + rules. Nothing is stored: the garden can
 * always be rebuilt and always matches the log. Symbols are reminders, never a depiction of Paradise.
 */
import type { ActivityLog, VirtueRule } from './types';
import { evaluateRule } from './virtue-engine';
import { computeDaily } from './stats';

export type SymbolKind = 'tree' | 'palm' | 'house' | 'pavilion' | 'gem';

export interface GardenLayer {
  kind: SymbolKind;
  /** number of logical elements (matches the record exactly) */
  count: number;
  /** per day, cumulative, for looking up the date of the n-th element */
  timeline: { date: string; cumulative: number }[];
  ruleIds: string[];
  hadithIds: string[];
}

export interface GardenModel {
  layers: Record<SymbolKind, GardenLayer>;
  istighfarToday: number;
  quranLettersToday: number;
}

const KINDS: SymbolKind[] = ['tree', 'palm', 'house', 'pavilion', 'gem'];

export function buildGarden(logs: ActivityLog[], rules: VirtueRule[], today: string): GardenModel {
  const layers = Object.fromEntries(
    KINDS.map((k) => [k, { kind: k, count: 0, timeline: [], ruleIds: [], hadithIds: [] } as GardenLayer]),
  ) as Record<SymbolKind, GardenLayer>;
  const perDay: Record<SymbolKind, Map<string, number>> = Object.fromEntries(KINDS.map((k) => [k, new Map()])) as never;

  for (const rule of rules) {
    if (!rule.symbol || rule.symbol === 'rain') continue;
    if (!['published', 'verified', 'disputed'].includes(rule.status)) continue;
    const kind = rule.symbol as SymbolKind;
    const res = evaluateRule(rule, logs, today);
    const layer = layers[kind];
    layer.ruleIds.push(rule.id);
    if (!layer.hadithIds.includes(rule.hadithId)) layer.hadithIds.push(rule.hadithId);
    const dayMap = perDay[kind];
    if (rule.ruleType === 'per_recitation') {
      // units per day = count that day × quantity
      const byDay = new Map<string, number>();
      for (const l of logs) if (l.itemId === rule.itemId && l.type !== 'undo') byDay.set(l.localDate, (byDay.get(l.localDate) ?? 0) + l.count);
      for (const [d, c] of byDay) if (c > 0) dayMap.set(d, (dayMap.get(d) ?? 0) + c * (rule.rewardQuantity ?? 1));
    } else if (rule.ruleType === 'per_group') {
      const size = rule.groupSize ?? 1;
      const byDay = new Map<string, number>();
      for (const l of logs) if (l.itemId === rule.itemId && l.type !== 'undo') byDay.set(l.localDate, (byDay.get(l.localDate) ?? 0) + l.count);
      for (const [d, c] of byDay) {
        const g = Math.floor(Math.max(0, c) / size);
        if (g) dayMap.set(d, (dayMap.get(d) ?? 0) + g);
      }
    } else if (rule.ruleType === 'daily_threshold' && rule.itemId === 'rawatib') {
      const daily = computeDaily(logs);
      for (const [d, s] of daily) if (s.rawatibRakaat >= (rule.threshold ?? 12)) dayMap.set(d, (dayMap.get(d) ?? 0) + 1);
    } else if (rule.ruleType === 'qualitative' && kind === 'gem') {
      // a gem symbol per recorded recitation — a record of the dhikr, not a count of treasures
      for (const l of logs) if (l.itemId === rule.itemId && l.type !== 'undo') dayMap.set(l.localDate, (dayMap.get(l.localDate) ?? 0) + l.count);
    } else {
      for (const d of res.completedDays) dayMap.set(d, (dayMap.get(d) ?? 0) + 1);
    }
  }

  for (const k of KINDS) {
    let cum = 0;
    const days = [...perDay[k].entries()].filter(([, v]) => v > 0).sort(([a], [b]) => a.localeCompare(b));
    for (const [date, v] of days) {
      cum += v;
      layers[k].timeline.push({ date, cumulative: cum });
    }
    layers[k].count = cum;
  }

  let istighfarToday = 0;
  let quranLettersToday = 0;
  for (const l of logs) {
    if (l.localDate !== today) continue;
    if (['astaghfirullah', 'astaghfirullah_watub', 'istighfar_hayy', 'rabbighfir_li', 'sayyid_istighfar'].includes(l.itemId)) istighfarToday += l.count;
    if (l.type === 'quran') quranLettersToday += Number(l.meta?.letters ?? 0);
  }
  return { layers, istighfarToday, quranLettersToday };
}

/** date on which the n-th (0-based) element of a layer was recorded */
export function dateOfElement(layer: GardenLayer, index: number): string | null {
  let lo = 0;
  let hi = layer.timeline.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (layer.timeline[mid].cumulative > index) hi = mid - 1;
    else lo = mid + 1;
  }
  return layer.timeline[lo]?.date ?? null;
}

/** How many instances to draw; above the cap each drawn symbol stands for several records. */
export function renderPlan(count: number, cap: number) {
  if (count <= cap) return { drawn: count, perSymbol: 1 };
  const perSymbol = Math.ceil(count / cap);
  return { drawn: Math.ceil(count / perSymbol), perSymbol };
}

/** Deterministic pseudo-random (mulberry32) so the garden layout is stable between visits. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Garden zones (x/z ranges) — the river runs along z≈0; elements avoid it. */
export function placeElement(kind: SymbolKind, i: number): [number, number] {
  const r = rng(i * 7919 + kind.length * 104729);
  const golden = 2.399963229728653;
  const radius = (k: number, spread: number) => Math.sqrt(k + 1) * spread;
  switch (kind) {
    case 'tree': {
      const a = i * golden;
      const rad = 4 + radius(i, 0.62);
      let x = Math.cos(a) * rad * 1.25 + (r() - 0.5) * 0.6;
      let z = Math.sin(a) * rad + (r() - 0.5) * 0.6;
      if (Math.abs(z) < 2.2) z += z < 0 ? -2.4 : 2.4;
      return [x, z];
    }
    case 'palm': {
      const side = i % 2 ? 1 : -1;
      const along = (Math.floor(i / 2) * 1.7) % 60;
      const ring = Math.floor((Math.floor(i / 2) * 1.7) / 60);
      return [-30 + along + (r() - 0.5) * 0.5, side * (2.8 + ring * 1.6 + r() * 0.5)];
    }
    case 'house': {
      const a = i * golden + 1.1;
      const rad = 14 + radius(i, 2.2);
      return [Math.cos(a) * rad, -Math.abs(Math.sin(a) * rad) - 6];
    }
    case 'pavilion': {
      const a = i * golden + 2.3;
      const rad = 10 + radius(i, 1.8);
      return [Math.cos(a) * rad, Math.abs(Math.sin(a) * rad) + 6];
    }
    case 'gem': {
      // along the stone path (z ≈ 4), alternating sides
      const x = -26 + ((i * 1.3) % 52);
      const row = Math.floor((i * 1.3) / 52);
      return [x + (r() - 0.5) * 0.4, (i % 2 ? 5.1 : 2.9) + row * 0.5 * (i % 2 ? 1 : -1)];
    }
  }
}
