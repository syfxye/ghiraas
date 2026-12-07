import { describe, it, expect, beforeEach } from 'vitest';
import { freshDb, loadBundle } from '@/test/helpers';
import { recordActivity, voidActivity, allLogs, effectiveLogs } from './activity';
import { evaluateRule, unitsByRewardType, groupProgress } from './virtue-engine';
import { computeDaily, totalsOf, streak } from './stats';
import { buildGarden, dateOfElement, renderPlan } from './garden';
import { localDateOf, periodOf, defaultDayConfig, addDays, weekStartOf } from './time';
import { countLetters } from './letters';
import { parseTanzil } from './quran';
import { syncNow } from './sync';
import { hadithProblems, ruleProblems, allowedTransitions } from './publication';
import { db } from './db';
import type { VirtueRule, Hadith } from './types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const bundle = loadBundle();
const rule = (id: string) => bundle.rules.rules.find((r) => r.id === id) as VirtueRule;
const at = (iso: string) => new Date(iso);

beforeEach(async () => {
  await freshDb();
});

describe('activity log', () => {
  it('records exactly once per idempotency key', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 1, idempotencyKey: 'k1' });
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 1, idempotencyKey: 'k1' });
    await Promise.all([1, 2, 3].map(() => recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 1, idempotencyKey: 'k2' })));
    const logs = await allLogs();
    expect(logs).toHaveLength(2);
    expect(logs.reduce((a, l) => a + l.count, 0)).toBe(2);
  });

  it('undo voids the last entry (append-only)', async () => {
    const a = await recordActivity({ type: 'dhikr', itemId: 'astaghfirullah', count: 5 });
    await recordActivity({ type: 'dhikr', itemId: 'astaghfirullah', count: 3 });
    await voidActivity(a);
    await voidActivity(a); // idempotent
    const raw = await db.activity.toArray();
    expect(raw).toHaveLength(3);
    const eff = await allLogs();
    expect(eff.map((l) => l.count)).toEqual([3]);
  });

  it('negative correction entries reduce counts but never below zero', () => {
    const logs = [
      { id: '1', type: 'dhikr', itemId: 'subhanallah', count: 2, localDate: '2026-12-01', period: 'day' },
      { id: '2', type: 'dhikr', itemId: 'subhanallah', count: -1, localDate: '2026-12-01', period: 'day' },
      { id: '3', type: 'dhikr', itemId: 'subhanallah', count: -5, localDate: '2026-12-02', period: 'day' },
    ] as never;
    const d = computeDaily(effectiveLogs(logs));
    expect(d.get('2026-12-01')!.tasbih).toBe(1);
    expect(d.get('2026-12-02')!.tasbih).toBe(0);
  });
});

describe('Virtue Engine', () => {
  const mk = (itemId: string, count: number, localDate = '2026-12-07', period = 'day') =>
    ({ id: Math.random() + '', type: 'dhikr', itemId, count, localDate, period }) as never;

  it('Ikhlas groups: 9 → 0, 10 → 1, 20 → 2 (same day)', () => {
    const r = rule('r_ikhlas_qasr');
    expect(evaluateRule(r, [mk('ikhlas', 9)], '2026-12-07').completions).toBe(0);
    expect(evaluateRule(r, [mk('ikhlas', 9), mk('ikhlas', 1)], '2026-12-07').completions).toBe(1);
    expect(evaluateRule(r, [mk('ikhlas', 20)], '2026-12-07').completions).toBe(2);
    expect(evaluateRule(r, [mk('ikhlas', 13)], '2026-12-07').todayRemainder).toBe(3);
    expect(groupProgress(19, 10)).toEqual({ completed: 1, current: 9, size: 10 });
    // groups are counted per day: 9 + 9 on two days is not a group
    expect(evaluateRule(r, [mk('ikhlas', 9, '2026-12-06'), mk('ikhlas', 9)], '2026-12-07').completions).toBe(0);
  });

  it('per recitation: each of the four words is one tree; baqiyat counts four', () => {
    const logs = [mk('subhanallah', 3), mk('baqiyat', 2)];
    expect(evaluateRule(rule('r_ghiras_subhanallah'), logs, '2026-12-07').units).toBe(3);
    expect(evaluateRule(rule('r_ghiras_baqiyat'), logs, '2026-12-07').units).toBe(8);
  });

  it('daily thresholds apply per day only', () => {
    const r = rule('r_tahlil_100');
    const res = evaluateRule(r, [mk('tahlil_full', 60, '2026-12-06'), mk('tahlil_full', 60), mk('tahlil_full', 50)], '2026-12-07');
    expect(res.completions).toBe(1);
    expect(res.units).toBe(100);
  });

  it('an either/or text («ألف حسنة أو يحط عنه ألف خطيئة») is completed but never turned into a number', () => {
    const res = evaluateRule(rule('r_tasbih_100'), [mk('subhanallah', 100)], '2026-12-07');
    expect(res.todayCompleted).toBe(1);
    expect(res.units).toBeNull();
  });

  it('morning thresholds only count morning entries', () => {
    const r = rule('r_subhan_wabihamdih_morning');
    expect(evaluateRule(r, [mk('subhan_wabihamdih', 100, '2026-12-07', 'evening')], '2026-12-07').completions).toBe(0);
    expect(evaluateRule(r, [mk('subhan_wabihamdih', 100, '2026-12-07', 'morning')], '2026-12-07').completions).toBe(1);
  });

  it('qualitative rules never produce a number', () => {
    const res = evaluateRule(rule('r_hawqala_kanz'), [mk('hawqala', 50)], '2026-12-07');
    expect(res.units).toBeNull();
    expect(evaluateRule(rule('r_istighfar'), [mk('astaghfirullah', 1000)], '2026-12-07').units).toBeNull();
  });

  it('never sums different reward types together', () => {
    const logs = [mk('subhanallah', 100), mk('salawat', 10), mk('subhan_azim_wabihamdih', 2), mk('tahlil_full', 100)];
    const results = bundle.rules.rules.map((r) => evaluateRule(r as VirtueRule, logs, '2026-12-07'));
    const u = unitsByRewardType(results);
    expect(u.tree.units).toBe(100);
    expect(u.palm.units).toBe(2);
    expect(u.salawat.units).toBe(100);
    expect(u['hasanat:tahlil_full'].units).toBe(100);
    expect(u['hasanat:subhanallah']).toBeUndefined();
    expect(Object.keys(u).some((k) => k === 'total')).toBe(false);
  });
});

describe('content integrity', () => {
  it('every numeric reward rule cites a hadith that is published or disputed', () => {
    const hadiths = new Map(bundle.hadiths.hadiths.map((h) => [h.id, h as Hadith]));
    for (const r of bundle.rules.rules) {
      if (r.rewardQuantity == null) continue;
      const h = hadiths.get(r.hadithId)!;
      expect(['published', 'disputed']).toContain(h.status);
      expect(ruleProblems(r as VirtueRule, hadiths)).toEqual([]);
    }
  });

  it('published hadiths pass the publication gate', () => {
    for (const h of bundle.hadiths.hadiths.filter((x) => x.status !== 'pending_review')) {
      expect(hadithProblems(h as Hadith), h.id).toEqual([]);
    }
  });

  it('weak/pending content is not visible to users', async () => {
    const visible = await db.items.where('reviewStatus').anyOf('published', 'verified', 'disputed').toArray();
    const ids = new Set(visible.map((i) => i.id));
    for (const pending of ['ma_asbaha_bi', 'hasbiya', 'ushhiduk', 'raditu_morning']) expect(ids.has(pending)).toBe(false);
    expect(hadithProblems({ text: 'x', narrator: 'y', refs: [{ book: 'abudawud', number: '1' }], grade: 'ضعيف', grader: 'z' })).toContain(
      'لا يُنشر الحديث الضعيف أو الموضوع في نظام الفضائل',
    );
  });

  it('role transitions follow the review workflow', () => {
    expect(allowedTransitions('editor', 'draft')).toEqual(['pending_review']);
    expect(allowedTransitions('editor', 'pending_review')).toEqual([]);
    expect(allowedTransitions('reviewer', 'verified')).toContain('published');
    expect(allowedTransitions('user', 'draft')).toEqual([]);
  });
});

describe('dates and day boundaries', () => {
  const cfg = { ...defaultDayConfig(), timeZone: 'Asia/Riyadh' };
  it('uses the user time zone', () => {
    // 22:30 UTC = 01:30 next day in Riyadh
    expect(localDateOf(at('2026-12-06T22:30:00Z'), cfg)).toBe('2026-12-07');
    expect(localDateOf(at('2026-12-06T20:30:00Z'), cfg)).toBe('2026-12-06');
  });
  it('honours a custom day start hour', () => {
    const c = { ...cfg, dayStartHour: 3 };
    expect(localDateOf(at('2026-12-06T23:30:00Z'), c)).toBe('2026-12-06'); // 02:30 Riyadh → still previous day
    expect(localDateOf(at('2026-12-07T00:30:00Z'), c)).toBe('2026-12-07'); // 03:30 Riyadh
  });
  it('classifies morning and evening', () => {
    expect(periodOf(at('2026-12-07T03:00:00Z'), cfg)).toBe('morning'); // 06:00
    expect(periodOf(at('2026-12-07T13:00:00Z'), cfg)).toBe('evening'); // 16:00
  });
  it('week start and month boundaries', () => {
    expect(weekStartOf('2026-12-07', 6)).toBe('2026-12-05'); // Monday → previous Saturday
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  it('logs recorded across midnight land on different days', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 4, at: at('2026-12-06T20:59:00Z') });
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 6, at: at('2026-12-06T21:01:00Z') });
    const d = computeDaily(await allLogs());
    expect(d.get('2026-12-06')!.tasbih).toBe(4);
    expect(d.get('2026-12-07')!.tasbih).toBe(6);
  });
  it('streak is not broken by a not-yet-active today', () => {
    const logs = ['2026-12-04', '2026-12-05', '2026-12-06'].map((d) => ({ id: d, type: 'dhikr', itemId: 'subhanallah', count: 1, localDate: d, period: 'day' })) as never;
    expect(streak(computeDaily(logs), '2026-12-07')).toBe(3);
  });
});

describe('statistics are rebuildable and match the garden', () => {
  it('garden symbols equal the record', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'subhanallah', count: 7, at: at('2026-12-05T08:00:00Z') });
    await recordActivity({ type: 'dhikr', itemId: 'alhamdulillah', count: 3, at: at('2026-12-06T08:00:00Z') });
    await recordActivity({ type: 'dhikr', itemId: 'subhan_azim_wabihamdih', count: 5 });
    await recordActivity({ type: 'dhikr', itemId: 'ikhlas', count: 21 });
    await recordActivity({ type: 'dhikr', itemId: 'hawqala', count: 4 });
    for (const slot of [['fajr_before', 2], ['dhuhr_before', 4], ['dhuhr_after', 2], ['maghrib_after', 2], ['isha_after', 2]] as const)
      await recordActivity({ type: 'prayer', itemId: 'rawatib', count: slot[1], meta: { slot: slot[0] } });
    const logs = await allLogs();
    const today = logs[logs.length - 1].localDate;
    const g = buildGarden(logs, bundle.rules.rules as VirtueRule[], today);
    const t = totalsOf(computeDaily(logs).values());
    expect(g.layers.tree.count).toBe(10);
    expect(g.layers.tree.count).toBe(t.tasbih - 5 + t.tahmid); // tasbih total includes the 5 palm phrases
    expect(g.layers.palm.count).toBe(5);
    expect(g.layers.house.count).toBe(2);
    expect(g.layers.house.count).toBe(t.ikhlasGroups);
    expect(g.layers.pavilion.count).toBe(1);
    expect(g.layers.pavilion.count).toBe(t.rawatibDays);
    expect(g.layers.gem.count).toBe(4);
    expect(dateOfElement(g.layers.tree, 0)).toBe('2026-12-05');
    expect(dateOfElement(g.layers.tree, 7)).toBe('2026-12-06');
    expect(renderPlan(10_000, 2500)).toEqual({ drawn: 2500, perSymbol: 4 });
  });
});

describe('sync', () => {
  it('pushes each event once, survives a failed attempt, and never duplicates', async () => {
    await recordActivity({ type: 'dhikr', itemId: 'salawat', count: 10 });
    await recordActivity({ type: 'dhikr', itemId: 'salawat', count: 5 });
    const server = new Set<string>();
    let fail = true;
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      const { events } = JSON.parse(String(init.body));
      if (fail) {
        fail = false;
        for (const e of events) server.add(e.idempotencyKey); // server stored them, then the connection dropped
        throw new Error('network');
      }
      const accepted: string[] = [];
      const duplicates: string[] = [];
      for (const e of events) (server.has(e.idempotencyKey) ? duplicates : accepted).push(e.idempotencyKey), server.add(e.idempotencyKey);
      return new Response(JSON.stringify({ accepted, duplicates }), { status: 200 });
    }) as unknown as typeof fetch;
    await expect(syncNow({ apiUrl: 'http://api.test', token: 't', fetchImpl })).rejects.toThrow();
    const r = await syncNow({ apiUrl: 'http://api.test', token: 't', fetchImpl });
    expect(r.pushed).toBe(2);
    expect(server.size).toBe(2);
    expect(await db.activity.where('synced').equals(0).count()).toBe(0);
    expect((await syncNow({ apiUrl: 'http://api.test', token: 't', fetchImpl })).pushed).toBe(0);
  });
  it('skips when signed out', async () => {
    expect((await syncNow({ apiUrl: '', token: null })).skipped).toBe(true);
  });
});

describe('Quran letter counting', () => {
  const raw = readFileSync(join(__dirname, '..', '..', 'public', 'quran', 'quran-uthmani.txt'), 'utf8');
  const { text, license } = parseTanzil(raw);
  it('parses all 6236 ayahs and keeps the Tanzil license', () => {
    expect(text.length).toBe(114);
    expect(text.reduce((a, s) => a + s.length, 0)).toBe(6236);
    expect(license).toContain('Tanzil');
  });
  it('ignores diacritics, spaces and marks', () => {
    expect(countLetters('قُلْ هُوَ ٱللَّهُ أَحَدٌ')).toBe(countLetters('قل هو ٱلله أحد'));
    expect(countLetters('ۖ ۚ ۞ ١٢٣')).toBe(0);
  });
  it('al-Fatiha is in the expected range for written letters', () => {
    const n = text[0].reduce((a, ay) => a + countLetters(ay), 0);
    expect(n).toBeGreaterThan(130);
    expect(n).toBeLessThan(160);
  });
  it('الم counts three letters (basmala header separated, not counted)', () => {
    expect(countLetters(text[1][0])).toBe(3);
    expect(countLetters(text[111][0])).toBe(countLetters('قل هو الله أحد'));
    expect(text[8][0].startsWith(text[0][0])).toBe(false); // at-Tawba has no basmala
  });
});
