import type { ActivityLog, AdhkarSet, DhikrItem, SetEntry } from './types';
import { isVisible } from './content';

export interface SetProgress {
  entries: { entry: SetEntry; index: number; item: DhikrItem; done: number; complete: boolean }[];
  rounds: number;
  ratio: number;
  complete: boolean;
}

/** Only entries whose item AND whose count-source hadith are visible are shown. */
export function visibleEntries(set: AdhkarSet, items: Map<string, DhikrItem>, hadithVisible: (id: string) => boolean) {
  return set.items
    .map((entry, index) => ({ entry, index, item: items.get(entry.itemId)! }))
    .filter((e) => e.item && isVisible(e.item.reviewStatus) && hadithVisible(e.entry.hadithId));
}

/**
 * Progress of a set for one day, derived from the log. Each tap inside a set is logged with
 * setId + meta.entry. Repeatable sets (after-prayer) start a new round after each completion.
 */
export const isRepeatableSet = (id: string) => id.startsWith('after_prayer') || ['wudu', 'mosque', 'travel'].includes(id);

export function setProgress(set: AdhkarSet, todayLogs: ActivityLog[], items: Map<string, DhikrItem>, hadithVisible: (id: string) => boolean): SetProgress {
  const rounds = todayLogs.filter((l) => l.type === 'set_complete' && l.setId === set.id).length;
  const once = rounds > 0 && !isRepeatableSet(set.id);
  const entries = visibleEntries(set, items, hadithVisible).map(({ entry, index, item }) => {
    const sum = todayLogs.filter((l) => l.setId === set.id && l.type === 'dhikr' && Number(l.meta?.entry) === index).reduce((a, l) => a + l.count, 0);
    const done = once ? entry.count : Math.max(0, Math.min(entry.count, sum - rounds * entry.count));
    return { entry, index, item, done, complete: done >= entry.count };
  });
  const need = entries.reduce((a, e) => a + e.entry.count, 0);
  const have = entries.reduce((a, e) => a + e.done, 0);
  // "complete" signals a round that still needs to be recorded; a once-a-day set already recorded is not re-completed
  return { entries, rounds, ratio: need ? have / need : 0, complete: !once && entries.length > 0 && entries.every((e) => e.complete) };
}

export const logIdFor = (item: DhikrItem) => item.logAs ?? item.id;
