/**
 * Local backup / restore of the user's own data (not the content library).
 * Restoring merges by id and by idempotency key, so importing the same backup twice adds nothing.
 */
import { db } from './db';
import type { ActivityLog } from './types';

export const USER_TABLES = ['activity', 'sessions', 'goals', 'khatmah', 'bookmarks', 'favorites', 'personalDuas'] as const;
type UserTable = (typeof USER_TABLES)[number];

export interface Backup {
  app: 'ghiraas';
  kind: 'backup';
  version: 1;
  createdAt: string;
  data: Record<UserTable, unknown[]>;
  lastQuranPosition?: unknown;
}

export async function createBackup(): Promise<Backup> {
  const data = {} as Record<UserTable, unknown[]>;
  for (const t of USER_TABLES) data[t] = await db.table(t).toArray();
  return { app: 'ghiraas', kind: 'backup', version: 1, createdAt: new Date().toISOString(), data, lastQuranPosition: (await db.meta.get('quran:last'))?.value };
}

export function validateBackup(x: unknown): x is Backup {
  if (!x || typeof x !== 'object') return false;
  const b = x as Partial<Backup>;
  if (b.app !== 'ghiraas' || b.kind !== 'backup' || !b.data || typeof b.data !== 'object') return false;
  const acts = (b.data as Record<string, unknown>).activity;
  if (!Array.isArray(acts)) return false;
  return acts.every((a) => a && typeof a === 'object' && typeof (a as ActivityLog).id === 'string' && typeof (a as ActivityLog).idempotencyKey === 'string' && typeof (a as ActivityLog).localDate === 'string' && typeof (a as ActivityLog).count === 'number');
}

/** Returns how many activity entries were new. */
export async function restoreBackup(b: Backup): Promise<{ added: number; skipped: number }> {
  let added = 0;
  let skipped = 0;
  await db.transaction('rw', [...USER_TABLES, 'meta'], async () => {
    for (const a of b.data.activity as ActivityLog[]) {
      const exists = (await db.activity.get(a.id)) || (await db.activity.where('idempotencyKey').equals(a.idempotencyKey).first());
      if (exists) skipped++;
      else {
        await db.activity.add({ ...a, synced: 0 });
        added++;
      }
    }
    for (const t of USER_TABLES) {
      if (t === 'activity' || !Array.isArray(b.data[t])) continue;
      if (t === 'favorites') {
        for (const f of b.data.favorites as { id: string; itemId: string }[]) if (!(await db.favorites.where('itemId').equals(f.itemId).first())) await db.favorites.put(f as never);
      } else await db.table(t).bulkPut(b.data[t]);
    }
    if (b.lastQuranPosition && !(await db.meta.get('quran:last'))) await db.meta.put({ key: 'quran:last', value: b.lastQuranPosition });
  });
  return { added, skipped };
}

/** Permanently removes the user's data from this device (content library stays). */
export async function wipeUserData() {
  await db.transaction('rw', [...USER_TABLES, 'meta'], async () => {
    for (const t of USER_TABLES) await db.table(t).clear();
    await db.meta.delete('quran:last');
  });
  localStorage.removeItem('ghiraas-pending-taps');
  localStorage.removeItem('ghiraas-reminders-fired');
}
