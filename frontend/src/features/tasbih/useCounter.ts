import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '@/lib/db';
import { effectiveLogs, recordActivity } from '@/lib/activity';
import { uid } from '@/lib/utils';
import type { DhikrSession } from '@/lib/types';

const PENDING_KEY = 'ghiraas-pending-taps';

interface PendingState {
  sessionId: string;
  itemId: string;
  setId?: string;
  pending: number;
  seq: number;
}

function readPending(): PendingState[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function writePending(list: PendingState[]) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(list));
}

/** Flush taps left behind by a closed/crashed tab. Uses the stored sequence → idempotent. */
export async function recoverPendingTaps() {
  const list = readPending();
  for (const p of list) {
    if (p.pending > 0)
      await recordActivity({ type: 'dhikr', itemId: p.itemId, count: p.pending, sessionId: p.sessionId, setId: p.setId, idempotencyKey: `${p.sessionId}:${p.seq}` });
  }
  writePending([]);
}

export async function sessionCountFromLog(sessionId: string, itemId: string) {
  const rows = await db.activity.where('itemId').equals(itemId).toArray();
  const logs = effectiveLogs(rows).filter((l) => l.sessionId === sessionId && l.type === 'dhikr');
  return Math.max(0, logs.reduce((a, l) => a + l.count, 0));
}

export interface CounterOptions {
  itemId: string; // id written to the log (base dhikr)
  target: number | null;
  targetIsPrescribed: boolean;
  setId?: string;
  guardMs: number;
  /** resume an active session for this item if one exists */
  resume?: boolean;
  onTargetReached?: () => void;
}

/**
 * Tap counter. Each tap updates the UI instantly; taps are batched into one activity entry
 * (idle 1.2 s, every 33 taps, or when the page is hidden). Pending taps are mirrored to
 * localStorage synchronously, so closing the tab never loses a tap and never double-counts it.
 */
export function useCounter(opts: CounterOptions) {
  const { itemId, target, guardMs } = opts;
  const [count, setCount] = useState(0);
  const [session, setSession] = useState<DhikrSession | null>(null);
  const [ready, setReady] = useState(false);
  const st = useRef({ pending: 0, seq: 0, lastTap: 0, timer: 0 as number | undefined, sessionId: '', count: 0 });
  const optsRef = useRef(opts);
  optsRef.current = opts;

  /** Mirror the current (not yet flushed) batch. Each batch is identified by sessionId + seq. */
  const mirror = useCallback(() => {
    const s = st.current;
    const others = readPending().filter((p) => !(p.sessionId === s.sessionId && p.seq === s.seq));
    writePending(s.pending ? [...others, { sessionId: s.sessionId, itemId: optsRef.current.itemId, setId: optsRef.current.setId, pending: s.pending, seq: s.seq }] : others);
  }, []);

  const flush = useCallback(async () => {
    const s = st.current;
    window.clearTimeout(s.timer);
    if (!s.pending || !s.sessionId) return;
    const n = s.pending;
    const sessionId = s.sessionId;
    const seq = s.seq;
    s.pending = 0;
    s.seq += 1;
    // The mirrored batch (sessionId, seq) stays in localStorage until the database write has committed.
    // If the page is torn down mid-write, recoverPendingTaps replays it with the same idempotency key.
    await recordActivity({ type: 'dhikr', itemId: optsRef.current.itemId, count: n, sessionId, setId: optsRef.current.setId, idempotencyKey: `${sessionId}:${seq}` });
    writePending(readPending().filter((p) => !(p.sessionId === sessionId && p.seq === seq)));
    await db.sessions.update(sessionId, { count: s.count, updatedAt: new Date().toISOString() });
  }, []);

  // start or resume a session whenever the item/target changes
  useEffect(() => {
    let alive = true;
    (async () => {
      await recoverPendingTaps();
      let s: DhikrSession | undefined;
      if (opts.resume !== false) s = await db.sessions.where({ itemId, status: 'active' }).last();
      if (!s) {
        s = { id: uid(), itemId, target, targetIsPrescribed: opts.targetIsPrescribed, count: 0, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), status: 'active' };
        await db.sessions.add(s);
      } else if (s.target !== target) {
        await db.sessions.update(s.id, { target, targetIsPrescribed: opts.targetIsPrescribed });
        s = { ...s, target };
      }
      // The session's count is derived from the activity log (the source of truth), never trusted from the
      // session row: a tab closed mid-flush may have saved the taps but not the row.
      const count = await sessionCountFromLog(s.id, itemId);
      if (count !== s.count) await db.sessions.update(s.id, { count });
      if (!alive) return;
      st.current = { pending: 0, seq: Date.now(), lastTap: 0, timer: undefined, sessionId: s.id, count };
      setSession({ ...s, count });
      setCount(count);
      setReady(true);
    })();
    return () => {
      alive = false;
      void flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId, target]);

  useEffect(() => {
    const onHide = () => void flush();
    const onVis = () => document.visibilityState === 'hidden' && onHide();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [flush]);

  const tap = useCallback(() => {
    const s = st.current;
    if (!s.sessionId) return false;
    const now = performance.now();
    if (now - s.lastTap < guardMs) return false; // accidental double-tap guard
    s.lastTap = now;
    s.pending += 1;
    s.count += 1;
    setCount(s.count);
    mirror();
    window.clearTimeout(s.timer);
    if (s.pending >= 33) void flush();
    else s.timer = window.setTimeout(() => void flush(), 1200);
    if (target && s.count === target) optsRef.current.onTargetReached?.();
    return true;
  }, [guardMs, mirror, flush, target]);

  const undo = useCallback(async () => {
    const s = st.current;
    if (s.count <= 0) return;
    s.count -= 1;
    setCount(s.count);
    if (s.pending > 0) {
      s.pending -= 1;
      mirror();
      return;
    }
    const key = `${s.sessionId}:${s.seq}:undo`;
    s.seq += 1;
    await recordActivity({ type: 'dhikr', itemId: optsRef.current.itemId, count: -1, sessionId: s.sessionId, idempotencyKey: key, meta: { correction: true } });
    await db.sessions.update(s.sessionId, { count: s.count, updatedAt: new Date().toISOString() });
  }, [mirror]);

  const newSession = useCallback(async () => {
    await flush();
    const s = st.current;
    if (s.sessionId) await db.sessions.update(s.sessionId, { status: 'closed', endedAt: new Date().toISOString() });
    const ns: DhikrSession = { id: uid(), itemId, target, targetIsPrescribed: optsRef.current.targetIsPrescribed, count: 0, startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), status: 'active' };
    await db.sessions.add(ns);
    st.current = { pending: 0, seq: Date.now(), lastTap: 0, timer: undefined, sessionId: ns.id, count: 0 };
    setSession(ns);
    setCount(0);
  }, [flush, itemId, target]);

  return { count, tap, undo, flush, newSession, session, ready };
}
