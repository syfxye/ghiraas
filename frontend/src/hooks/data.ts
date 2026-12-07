import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { effectiveLogs } from '@/lib/activity';
import { isVisible } from '@/lib/content';
import { computeDaily } from '@/lib/stats';
import { localDateOf, zonedParts } from '@/lib/time';
import { useSettings } from '@/store/settings';
import type { ActivityLog, DhikrItem, Hadith, VirtueRule } from '@/lib/types';

/** The app's current local date, re-evaluated every minute so the day rolls over live. */
export function useToday() {
  const day = useSettings((s) => s.day);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return { today: localDateOf(now, day), now, hour: zonedParts(now, day.timeZone).hour };
}

export function useContent() {
  const items = useLiveQuery(() => db.items.toArray(), []);
  const hadiths = useLiveQuery(() => db.hadiths.toArray(), []);
  const rules = useLiveQuery(() => db.rules.toArray(), []);
  const sets = useLiveQuery(() => db.sets.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const books = useLiveQuery(() => db.books.toArray(), []);
  return useMemo(() => {
    const itemMap = new Map<string, DhikrItem>((items ?? []).map((i) => [i.id, i]));
    const hadithMap = new Map<string, Hadith>((hadiths ?? []).map((h) => [h.id, h]));
    const visibleItems = (items ?? []).filter((i) => isVisible(i.reviewStatus));
    const visibleRules = (rules ?? []).filter((r: VirtueRule) => isVisible(r.status));
    return {
      ready: !!items && !!hadiths && !!rules && !!sets,
      items: items ?? [],
      visibleItems,
      itemMap,
      hadithMap,
      hadiths: hadiths ?? [],
      rules: rules ?? [],
      visibleRules,
      sets: sets ?? [],
      categories: categories ?? [],
      books: books ?? [],
    };
  }, [items, hadiths, rules, sets, categories, books]);
}

/** live effective logs (optionally from a date) */
export function useLogs(fromDate?: string): ActivityLog[] | undefined {
  return useLiveQuery(async () => {
    const rows = fromDate ? await db.activity.where('localDate').aboveOrEqual(fromDate).toArray() : await db.activity.toArray();
    rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return effectiveLogs(rows);
  }, [fromDate]);
}

export function useDaily(fromDate?: string) {
  const logs = useLogs(fromDate);
  return useMemo(() => ({ logs, daily: computeDaily(logs ?? []) }), [logs]);
}

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}
