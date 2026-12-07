import { db } from './db';
import type { ActivityLog, ActivityType, Period, QuranMeta } from './types';
import { localDateOf, periodOf, type DayConfig, defaultDayConfig } from './time';
import { uid } from './utils';

let dayConfigProvider: () => DayConfig = defaultDayConfig;
export function setDayConfigProvider(fn: () => DayConfig) {
  dayConfigProvider = fn;
}

const listeners = new Set<(log: ActivityLog) => void>();
/** subscribe to newly recorded activity (used for garden/water effects) */
export function onActivity(fn: (log: ActivityLog) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export interface RecordInput {
  type: ActivityType;
  itemId: string;
  count: number;
  setId?: string;
  sessionId?: string;
  targetId?: string;
  period?: Period;
  meta?: ActivityLog['meta'];
  /** supply a stable key to make retries idempotent */
  idempotencyKey?: string;
  at?: Date;
}

/**
 * Append one entry to the activity log. Idempotent: inserting the same idempotencyKey twice
 * returns the existing entry and does not double-count.
 */
export async function recordActivity(input: RecordInput): Promise<ActivityLog> {
  const at = input.at ?? new Date();
  const cfg = dayConfigProvider();
  const key = input.idempotencyKey ?? uid();
  const existing = await db.activity.where('idempotencyKey').equals(key).first();
  if (existing) return existing;
  const log: ActivityLog = {
    id: uid(),
    idempotencyKey: key,
    type: input.type,
    itemId: input.itemId,
    count: input.count,
    localDate: localDateOf(at, cfg),
    period: input.period ?? periodOf(at, cfg),
    createdAt: at.toISOString(),
    tz: cfg.timeZone,
    setId: input.setId,
    sessionId: input.sessionId,
    targetId: input.targetId,
    meta: input.meta,
    synced: 0,
  };
  try {
    await db.activity.add(log);
  } catch (e) {
    // unique-index race: another writer inserted the same key first
    const again = await db.activity.where('idempotencyKey').equals(key).first();
    if (again) return again;
    throw e;
  }
  listeners.forEach((fn) => fn(log));
  return log;
}

/** Void a previous entry (append-only: writes an 'undo' record that references it). */
export async function voidActivity(target: ActivityLog): Promise<ActivityLog> {
  return recordActivity({
    type: 'undo',
    itemId: target.itemId,
    count: 0,
    targetId: target.id,
    idempotencyKey: 'undo:' + target.id,
    period: target.period,
  });
}

/** Remove undo records and the entries they void. */
export function effectiveLogs(logs: ActivityLog[]): ActivityLog[] {
  const voided = new Set(logs.filter((l) => l.type === 'undo' && l.targetId).map((l) => l.targetId!));
  return logs.filter((l) => l.type !== 'undo' && !voided.has(l.id));
}

export async function logsBetween(from: string, to: string): Promise<ActivityLog[]> {
  const rows = await db.activity.where('localDate').between(from, to, true, true).toArray();
  return effectiveLogs(rows);
}

export async function allLogs(): Promise<ActivityLog[]> {
  return effectiveLogs(await db.activity.orderBy('createdAt').toArray());
}

export async function recordQuranReading(meta: QuranMeta, idempotencyKey?: string) {
  return recordActivity({ type: 'quran', itemId: 'quran_reading', count: meta.letters, meta: { ...meta }, idempotencyKey });
}
