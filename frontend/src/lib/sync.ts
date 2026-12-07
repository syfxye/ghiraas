/**
 * Offline-first sync. Every activity entry carries an idempotency key; the server stores each key
 * once (unique index), so retries after a dropped connection never create duplicates.
 */
import { db } from './db';
import type { ActivityLog } from './types';

export interface SyncConfig {
  apiUrl: string;
  token: string | null;
  fetchImpl?: typeof fetch;
}

export interface SyncResult {
  pushed: number;
  skipped: boolean;
  reason?: string;
}

let running: Promise<SyncResult> | null = null;

export async function pendingCount() {
  return db.activity.where('synced').equals(0).count();
}

export function syncNow(cfg: SyncConfig): Promise<SyncResult> {
  running ??= doSync(cfg).finally(() => (running = null));
  return running;
}

async function doSync({ apiUrl, token, fetchImpl = fetch }: SyncConfig): Promise<SyncResult> {
  if (!apiUrl || !token) return { pushed: 0, skipped: true, reason: 'not-signed-in' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { pushed: 0, skipped: true, reason: 'offline' };
  let pushed = 0;
  for (;;) {
    const batch: ActivityLog[] = await db.activity.where('synced').equals(0).limit(200).toArray();
    if (!batch.length) break;
    const res = await fetchImpl(`${apiUrl.replace(/\/$/, '')}/api/v1/sync/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        events: batch.map(({ synced: _s, ...e }) => e),
      }),
    });
    if (!res.ok) throw new Error(`sync failed: ${res.status}`);
    const body = (await res.json()) as { accepted: string[]; duplicates: string[] };
    const done = new Set([...(body.accepted ?? []), ...(body.duplicates ?? [])]);
    const ids = batch.filter((e) => done.has(e.idempotencyKey)).map((e) => e.id);
    if (!ids.length) break;
    await db.activity.where('id').anyOf(ids).modify({ synced: 1 });
    pushed += ids.length;
  }
  return { pushed, skipped: false };
}

/** Wire automatic sync on reconnect / visibility. */
export function startAutoSync(getCfg: () => SyncConfig) {
  const run = () => syncNow(getCfg()).catch(() => undefined);
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && run());
  const t = window.setInterval(run, 5 * 60 * 1000);
  run();
  return () => {
    window.removeEventListener('online', run);
    window.clearInterval(t);
  };
}
