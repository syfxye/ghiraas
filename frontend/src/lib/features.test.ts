import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import { freshDb } from '@/test/helpers';
import { parseTanzil, rangeStats, type QuranData } from './quran';
import { countLetters } from './letters';
import { recordActivity, recordQuranReading, allLogs, voidActivity } from './activity';
import { planCoverage, planSchedule } from '@/features/quran/khatmah';
import { hijriSeason, hijriParts } from './time';
import { createBackup, restoreBackup, validateBackup, wipeUserData } from './backup';
import { transition, saveRow } from '@/features/admin/admin';
import { computeDaily, goalProgress } from './stats';
import { setProgress } from './sets';
import { toCSV } from '@/features/reports/export';
import { db } from './db';
import type { Hadith, KhatmahPlan, Goal } from './types';

const pub = join(__dirname, '..', '..', 'public', 'quran');
function quran(): QuranData {
  const { text, license, basmala, hasBasmala } = parseTanzil(readFileSync(join(pub, 'quran-uthmani.txt'), 'utf8'));
  const meta = JSON.parse(readFileSync(join(pub, 'meta.json'), 'utf8'));
  const offset: number[] = [];
  let acc = 0;
  for (const s of text) offset.push((acc += s.length) - s.length);
  return { surahs: meta.surahs, text, page: meta.page, juz: meta.juz, offset, letters: text.map((s) => s.map(countLetters)), license, basmala, hasBasmala };
}
const Q = quran();

beforeEach(async () => {
  await freshDb();
});

describe('Quran reading log', () => {
  it('range stats: al-Fatiha is 7 ayahs on page 1', () => {
    const r = rangeStats(Q, 1, 1, 7);
    expect(r.ayahs).toBe(7);
    expect(r.pages).toEqual([1]);
    expect(r.letters).toBeGreaterThan(100);
  });
  it('page/juz metadata covers 604 pages and 30 juz', () => {
    expect(Q.page.length).toBe(6236);
    expect(Math.max(...Q.page)).toBe(604);
    expect(Math.max(...Q.juz)).toBe(30);
  });
  it('a reading session confirmed twice (double click / retry) is recorded once', async () => {
    const r = rangeStats(Q, 18, 1, 10);
    const meta = { surah: 18, fromAyah: 1, toAyah: 10, ayahs: r.ayahs, letters: r.letters, pages: r.pages };
    await recordQuranReading(meta, 'quran:nonce-1');
    await recordQuranReading(meta, 'quran:nonce-1');
    const logs = (await allLogs()).filter((l) => l.type === 'quran');
    expect(logs).toHaveLength(1);
    const day = [...computeDaily(logs).values()][0];
    expect(day.quranAyahs).toBe(10);
    expect(day.quranPages).toBe(r.pages.length);
  });
  it('pages read twice on the same day count once', async () => {
    const r = rangeStats(Q, 2, 1, 5);
    const meta = { surah: 2, fromAyah: 1, toAyah: 5, ayahs: 5, letters: r.letters, pages: r.pages };
    await recordQuranReading(meta, 'a');
    await recordQuranReading(meta, 'b');
    const day = [...computeDaily(await allLogs()).values()][0];
    expect(day.quranPages).toBe(r.pages.length);
    expect(day.quranAyahs).toBe(10);
  });
});

describe('Khatmah plans', () => {
  const plan: KhatmahPlan = { id: 'p1', name: 'test', startDate: '2026-12-01', targetDays: 30, createdAt: '' };
  it('coverage is a union of ayahs — rereading does not inflate progress', async () => {
    const r = rangeStats(Q, 1, 1, 7);
    for (const k of ['x', 'y']) await recordQuranReading({ surah: 1, fromAyah: 1, toAyah: 7, ayahs: 7, letters: r.letters, pages: r.pages, planId: 'p1' }, k);
    const cov = planCoverage(plan, await allLogs(), Q);
    expect(cov.ayahs).toBe(7);
    expect(cov.next).toEqual({ surah: 2, ayah: 1 });
    expect(cov.complete).toBe(false);
  });
  it('readings without the plan id do not count toward it', async () => {
    await recordQuranReading({ surah: 1, fromAyah: 1, toAyah: 7, ayahs: 7, letters: 1, pages: [1] }, 'z');
    expect(planCoverage(plan, await allLogs(), Q).ayahs).toBe(0);
  });
  it('schedule spreads remaining pages over remaining days', () => {
    const s = planSchedule(plan, '2026-12-01', 0);
    expect(s.endDate).toBe('2026-12-30');
    expect(s.dailyPages).toBe(Math.ceil(604 / 30));
  });
});

describe('Hijri seasons (Umm al-Qura)', () => {
  it('finds a Ramadan window of 29–30 days', () => {
    const w = hijriSeason('2026-12-07', 9)!;
    expect(w).not.toBeNull();
    const len = (Date.parse(w.end) - Date.parse(w.start)) / 864e5 + 1;
    expect(len).toBeGreaterThanOrEqual(29);
    expect(len).toBeLessThanOrEqual(30);
    expect(hijriParts(w.start)).toEqual({ month: 9, day: 1 });
  });
  it('first ten of Dhul-Hijjah is exactly 10 days', () => {
    const w = hijriSeason('2026-12-07', 12, 10)!;
    expect((Date.parse(w.end) - Date.parse(w.start)) / 864e5 + 1).toBe(10);
  });
});

describe('Goals', () => {
  it('daily count goal reads the log; undo lowers it', async () => {
    const g: Goal = { id: 'g', title: 't', itemId: 'subhanallah', metric: 'count', target: 100, period: 'daily', active: true, createdAt: '' };
    const a = await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 60 });
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 40 });
    const today = a.localDate;
    expect(goalProgress(g, computeDaily(await allLogs()), today, 6).ratio).toBe(1);
    await voidActivity(a);
    expect(goalProgress(g, computeDaily(await allLogs()), today, 6).value).toBe(40);
  });
});

describe('Backup / restore', () => {
  it('round-trips and importing twice adds nothing', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 33 });
    await db.goals.add({ id: 'g1', title: 'x', itemId: 'subhanallah', metric: 'count', target: 1, period: 'daily', active: true, createdAt: '' });
    const b = await createBackup();
    expect(validateBackup(JSON.parse(JSON.stringify(b)))).toBe(true);
    await wipeUserData();
    expect(await db.activity.count()).toBe(0);
    expect((await restoreBackup(b)).added).toBe(1);
    expect((await restoreBackup(b)).added).toBe(0);
    expect(await db.activity.count()).toBe(1);
    expect(await db.goals.count()).toBe(1);
    expect(await db.items.count()).toBeGreaterThan(100); // content library untouched
  });
  it('rejects files that are not Ghiraas backups', () => {
    expect(validateBackup({ app: 'other' })).toBe(false);
    expect(validateBackup({ app: 'ghiraas', kind: 'backup', data: { activity: [{ id: 1 }] } })).toBe(false);
  });
});

describe('Admin publication workflow', () => {
  const ctx = async (role: 'editor' | 'reviewer' | 'admin', note = '') => ({ role, actor: 't', note, hadiths: new Map((await db.hadiths.toArray()).map((h) => [h.id, h])) });
  it('a weak hadith can never be verified or published', async () => {
    const h: Hadith = { id: 'h_weak', text: 'نص', narrator: 'فلان', refs: [{ book: 'tirmidhi', number: '1' }], sourceLabel: 'الترمذي (1)', sourceUrl: '', grade: 'ضعيف', grader: 'الألباني', disagreement: null, excerpt: false, status: 'pending_review', verificationDate: '', reviewedBy: '' };
    await db.hadiths.put(h);
    await expect(transition('hadith', h, 'verified', await ctx('reviewer'))).rejects.toThrow(/بوابة النشر/);
    expect((await db.hadiths.get('h_weak'))!.status).toBe('pending_review');
  });
  it('an editor cannot publish; a reviewer can after verification; every step is audited', async () => {
    const h: Hadith = { id: 'h_ok', text: 'نص كامل', narrator: 'أبو هريرة', refs: [{ book: 'muslim', number: '2691' }], sourceLabel: 'مسلم (2691)', sourceUrl: '', grade: 'صحيح', grader: 'مسلم', disagreement: null, excerpt: false, status: 'pending_review', verificationDate: '', reviewedBy: '' };
    await db.hadiths.put(h);
    await expect(transition('hadith', h, 'published', await ctx('editor'))).rejects.toThrow();
    await transition('hadith', h, 'verified', await ctx('reviewer'));
    await transition('hadith', { ...h, status: 'verified' }, 'published', await ctx('reviewer'));
    expect((await db.hadiths.get('h_ok'))!.status).toBe('published');
    expect(await db.audit.where('entityId').equals('h_ok').count()).toBe(2);
    expect(await db.reviews.where('entityId').equals('h_ok').count()).toBe(2);
  });
  it('rejection requires a reason', async () => {
    const h = (await db.hadiths.where('status').equals('pending_review').first())!;
    await expect(transition('hadith', h, 'rejected', await ctx('reviewer'))).rejects.toThrow(/سبب/);
  });
  it('an editor changing published text sends it back to review', async () => {
    const item = (await db.items.where('reviewStatus').equals('published').first())!;
    const saved = await saveRow('item', item, { ...item, meaning: 'تعديل' }, { role: 'editor', actor: 't' });
    expect((saved as typeof item).reviewStatus).toBe('pending_review');
    expect((await db.items.get(item.id))!.reviewStatus).toBe('pending_review');
  });
});

describe('Adhkar set progress', () => {
  it('morning set: entries complete then the set stays complete after set_complete', async () => {
    const set = (await db.sets.get('morning'))!;
    const items = new Map((await db.items.toArray()).map((i) => [i.id, i]));
    const hv = () => true;
    const entries = set.items.map((e, index) => ({ e, index })).filter(({ e }) => items.get(e.itemId) && ['published', 'verified', 'disputed'].includes(items.get(e.itemId)!.reviewStatus));
    for (const { e, index } of entries) await recordActivity({ type: 'dhikr', itemId: items.get(e.itemId)!.logAs ?? e.itemId, count: e.count, setId: 'morning', meta: { entry: index } });
    let p = setProgress(set, await allLogs(), items, hv);
    expect(p.complete).toBe(true);
    await recordActivity({ type: 'set_complete', itemId: 'morning', setId: 'morning', count: 1 });
    p = setProgress(set, await allLogs(), items, hv);
    expect(p.complete).toBe(false); // nothing more to record
    expect(p.ratio).toBe(1);
  });
});

describe('Tap recovery after the page closes mid-write', () => {
  it('a mirrored batch is replayed once, even if recovery runs twice', async () => {
    const { recoverPendingTaps, sessionCountFromLog } = await import('@/features/tasbih/useCounter');
    const batch = [{ sessionId: 's1', itemId: 'subhanallah', pending: 9, seq: 42 }];
    localStorage.setItem('ghiraas-pending-taps', JSON.stringify(batch));
    await recoverPendingTaps();
    localStorage.setItem('ghiraas-pending-taps', JSON.stringify(batch)); // e.g. two tabs recovering
    await recoverPendingTaps();
    const logs = (await allLogs()).filter((l) => l.sessionId === 's1');
    expect(logs).toHaveLength(1);
    expect(await sessionCountFromLog('s1', 'subhanallah')).toBe(9);
    expect(localStorage.getItem('ghiraas-pending-taps')).toBe('[]');
  });
});

describe('Client ids', () => {
  it('fallback ids are valid v4 UUIDs (the server validates them) when randomUUID is unavailable', async () => {
    const { vi } = await import('vitest');
    const { uid } = await import('./utils');
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => real.getRandomValues(b) });
    const ids = Array.from({ length: 50 }, uid);
    vi.unstubAllGlobals();
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(ids).size).toBe(50);
  });
});

describe('Report export', () => {
  it('CSV has a BOM, a header and one row per day', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'astaghfirullah', count: 5 });
    const days = [...computeDaily(await allLogs()).values()];
    const csv = toCSV(days);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split('\r\n');
    expect(lines[0].startsWith('date,dhikr_total,istighfar')).toBe(true);
    expect(lines).toHaveLength(2);
    expect(lines[1].split(',')[2]).toBe('5');
  });
});
