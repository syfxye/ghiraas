import type { ActivityLog, KhatmahPlan } from '@/lib/types';
import type { QuranData } from '@/lib/quran';
import { globalIndex } from '@/lib/quran';
import { addDays, diffDays } from '@/lib/time';

export const TOTAL_AYAHS = 6236;

/** Union of ayahs read for a plan (by global index) — re-reading a passage does not inflate progress. */
export function planCoverage(plan: KhatmahPlan, logs: ActivityLog[], q: QuranData) {
  const read = new Uint8Array(TOTAL_AYAHS);
  let pagesSet = new Set<number>();
  for (const l of logs) {
    if (l.type !== 'quran' || l.meta?.planId !== plan.id) continue;
    const s = Number(l.meta.surah);
    for (let a = Number(l.meta.fromAyah); a <= Number(l.meta.toAyah); a++) {
      const gi = globalIndex(q, s, a);
      read[gi] = 1;
      pagesSet.add(q.page[gi]);
    }
  }
  let n = 0;
  for (let i = 0; i < TOTAL_AYAHS; i++) n += read[i];
  const pages = pagesSet.size;
  pagesSet = new Set();
  // next unread position
  let next = read.indexOf(0);
  if (next < 0) next = TOTAL_AYAHS - 1;
  let s = 0;
  while (s + 1 < q.offset.length && q.offset[s + 1] <= next) s++;
  return { ayahs: n, ratio: n / TOTAL_AYAHS, pages, complete: n === TOTAL_AYAHS, next: { surah: s + 1, ayah: next - q.offset[s] + 1 } };
}

export function planSchedule(plan: KhatmahPlan, today: string, readPages: number) {
  const elapsed = Math.max(0, diffDays(plan.startDate, today)) + 1;
  const remainingDays = Math.max(1, plan.targetDays - elapsed + 1);
  const remainingPages = Math.max(0, 604 - readPages);
  return { elapsed, endDate: addDays(plan.startDate, plan.targetDays - 1), dailyPages: Math.ceil(remainingPages / remainingDays), expectedPages: Math.min(604, Math.round((604 / plan.targetDays) * elapsed)) };
}
