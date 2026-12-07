import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Focus, Maximize, Minimize, RotateCcw, Search, Sparkles, SquarePlus, Undo2 } from 'lucide-react';
import { useContent, useDaily, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { Badge, Button, Card, Dialog, DialogContent, DialogTrigger, Input, ProgressBar } from '@/components/ui';
import { CountKind, Disclaimer, EvidenceDialog, HadithCard, ItemText } from '@/components/islamic';
import { useCounter } from './useCounter';
import { GemSparkle, HouseBuild, LightGlow, SproutTree, WaterRipple } from './GrowthVisual';
import { haptic } from '@/lib/device';
import { cn, fmt } from '@/lib/utils';
import { evaluateRule } from '@/lib/virtue-engine';
import type { DhikrItem } from '@/lib/types';

const TARGETS = [10, 33, 50, 100, 200, 500, 1000];

function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const req = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* denied or unsupported */
      }
    };
    void req();
    const onVis = () => document.visibilityState === 'visible' && void req();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => undefined);
    };
  }, [enabled]);
}

function ItemPicker({ items, onPick, current }: { items: DhikrItem[]; onPick: (id: string) => void; current: string }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const list = items.filter((i) => !q || i.title.includes(q) || (i.text ?? '').includes(q));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="soft" size="sm">
          <Search size={15} /> اختر الذكر
        </Button>
      </DialogTrigger>
      <DialogContent title="اختر الذكر" description="الأذكار المعتمدة في المكتبة">
        <Input placeholder="ابحث…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus className="mb-3" />
        <ul className="max-h-[60dvh] space-y-1.5 overflow-y-auto">
          {list.map((i) => (
            <li key={i.id}>
              <button
                onClick={() => {
                  onPick(i.id);
                  setOpen(false);
                }}
                className={cn('w-full rounded-xl border px-3 py-2.5 text-right transition-colors', i.id === current ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-2')}
              >
                <div className="text-sm font-semibold text-ink">{i.title}</div>
                {i.virtue && <div className="mt-0.5 line-clamp-1 text-xs text-ink-faint">{i.virtue}</div>}
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

export default function TasbihPage() {
  const [params, setParams] = useSearchParams();
  const { visibleItems, itemMap, hadithMap, visibleRules, ready } = useContent();
  const settings = useSettings();
  const { today } = useToday();
  const { logs, daily } = useDaily();
  const counterItems = useMemo(() => visibleItems.filter((i) => i.counterable && (i.text || i.quranRef) && !i.logAs), [visibleItems]);
  const itemId = params.get('item') ?? 'subhanallah';
  const item = itemMap.get(itemId) ?? counterItems[0];
  const prescribed = item?.prescribedCount?.count ?? null;
  const [target, setTarget] = useState<number | null>(() => Number(params.get('target')) || prescribed || 100);
  const [custom, setCustom] = useState('');
  const [focus, setFocus] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showFx, setShowFx] = useState(settings.effects !== 'off');
  const [celebrate, setCelebrate] = useState(false);
  const [pulse, setPulse] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  useWakeLock(settings.wakeLock);

  useEffect(() => {
    if (prescribed && !params.get('target')) setTarget(prescribed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  const onTargetReached = useCallback(() => {
    haptic(settings.haptics, 60);
    setCelebrate(true);
    window.setTimeout(() => setCelebrate(false), 2200);
  }, [settings.haptics]);

  const counter = useCounter({
    itemId: item?.id ?? 'subhanallah',
    target,
    targetIsPrescribed: !!prescribed && target === prescribed,
    guardMs: settings.tapGuardMs,
    onTargetReached,
  });

  const doTap = useCallback(() => {
    if (counter.tap()) {
      haptic(settings.haptics);
      setPulse((p) => p + 1);
    }
  }, [counter, settings.haptics]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.key === 'Enter') {
        if ((e.target as HTMLElement)?.closest('button:not([data-tap])')) return;
        e.preventDefault();
        if (!e.repeat) doTap();
      } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') {
        e.preventDefault();
        void counter.undo();
      } else if (e.key.toLowerCase() === 'f') toggleFullscreen();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void rootRef.current?.requestFullscreen?.().then(() => setFullscreen(true)).catch(() => setFullscreen(true));
    } else {
      void document.exitFullscreen().finally(() => setFullscreen(false));
    }
  };
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  if (!ready || !item) return null;

  const progress = target ? Math.min(1, counter.count / target) : 0;
  const todayStats = daily.get(today);
  const todayCount = todayStats?.byItem[item.id] ?? 0;
  let total = 0;
  for (const d of daily.values()) total += d.byItem[item.id] ?? 0;
  const itemRules = visibleRules.filter((r) => r.itemId === item.id);
  const ruleResults = itemRules.map((r) => evaluateRule(r, logs ?? [], today));
  const symbol = itemRules.find((r) => r.symbol)?.symbol;
  const ikhlas = ruleResults.find((r) => r.rule.ruleType === 'per_group');
  const fxOn = showFx && settings.effects !== 'off';
  const minimal = focus || fullscreen;

  const pick = (id: string) => setParams({ item: id });

  return (
    <div ref={rootRef} className={cn('relative', fullscreen && 'fixed inset-0 z-50 overflow-y-auto bg-bg p-6')}>
      {!minimal && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-gold-ink">المسبحة الإلكترونية</p>
            <h1 className="font-display text-2xl font-bold">{item.title}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <ItemPicker items={counterItems} onPick={pick} current={item.id} />
            <EvidenceDialog item={item} hadiths={hadithMap} trigger={<Button size="sm">الدليل</Button>} />
          </div>
        </div>
      )}

      <div className={cn('grid gap-6', !minimal && 'lg:grid-cols-[1fr_340px]')}>
        <section aria-label="العداد" className="flex flex-col items-center">
          {/* the dhikr itself */}
          <div className={cn('mb-6 w-full max-w-2xl text-center', item.text && item.text.length > 80 ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-5xl')}>
            <ItemText item={item} />
          </div>

          {/* counter */}
          <div className="relative">
            <AnimatePresence>
              {fxOn && celebrate && (
                <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1.25 }} exit={{ opacity: 0 }} className="absolute inset-0 rounded-full bg-gold/30 blur-2xl" />
              )}
            </AnimatePresence>
            <button
              data-tap
              onPointerDown={(e) => {
                e.preventDefault();
                doTap();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.code === 'Space') e.preventDefault();
              }}
              aria-label={`سجّل ذكراً — العدد الحالي ${counter.count}`}
              className="tap-zone relative grid h-64 w-64 place-items-center rounded-full outline-none sm:h-72 sm:w-72"
            >
              <svg viewBox="0 0 300 300" className="absolute inset-0 -rotate-90" aria-hidden>
                <defs>
                  <linearGradient id="ring" x1="0" x2="1">
                    <stop offset="0" stopColor="#27ae7a" />
                    <stop offset="1" stopColor="#d4b477" />
                  </linearGradient>
                </defs>
                <circle cx="150" cy="150" r="136" stroke="var(--line)" strokeWidth="10" fill="none" />
                {target && (
                  <circle
                    cx="150"
                    cy="150"
                    r="136"
                    stroke="url(#ring)"
                    strokeWidth="10"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={2 * Math.PI * 136}
                    strokeDashoffset={2 * Math.PI * 136 * (1 - progress)}
                    style={{ transition: 'stroke-dashoffset .35s ease-out' }}
                  />
                )}
              </svg>
              <div className="glass absolute inset-6 rounded-full shadow-[inset_0_2px_30px_rgba(39,174,122,0.15)]" />
              {fxOn && (
                <AnimatePresence>
                  <motion.span
                    key={pulse}
                    className="pointer-events-none absolute inset-6 rounded-full border-2 border-mint"
                    initial={{ opacity: 0.7, scale: 1 }}
                    animate={{ opacity: 0, scale: 1.18 }}
                    transition={{ duration: 0.6 }}
                  />
                </AnimatePresence>
              )}
              <div className="relative text-center">
                <motion.div key={counter.count} initial={fxOn ? { y: 6, opacity: 0.4 } : false} animate={{ y: 0, opacity: 1 }} className="font-display text-6xl font-bold tabular-nums text-ink sm:text-7xl">
                  {fmt(counter.count)}
                </motion.div>
                <div className="mt-1 text-sm text-ink-soft">{target ? `من ${fmt(target)}` : 'جلسة مفتوحة'}</div>
              </div>
            </button>
          </div>

          <p className="mt-3 text-xs text-ink-faint">المس الدائرة أو اضغط المسافة لتسجيل ذكرٍ قلتَه — التسجيل لا يغني عن الذكر نفسه.</p>

          {/* controls */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => void counter.undo()} disabled={counter.count === 0} aria-label="التراجع عن آخر تسجيل">
              <Undo2 size={16} /> تراجع
            </Button>
            <Button onClick={() => void counter.newSession()} aria-label="بدء جلسة جديدة">
              <RotateCcw size={16} /> جلسة جديدة
            </Button>
            <Button onClick={() => setFocus((f) => !f)} variant={focus ? 'primary' : 'soft'} aria-pressed={focus}>
              <Focus size={16} /> وضع التركيز
            </Button>
            <Button onClick={toggleFullscreen} aria-label="ملء الشاشة">
              {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            </Button>
            <Button onClick={() => setShowFx((v) => !v)} aria-pressed={showFx} aria-label="المؤثرات البصرية">
              {showFx ? <Eye size={16} /> : <EyeOff size={16} />}
            </Button>
          </div>

          {!minimal && (
            <div className="mt-6 w-full max-w-xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold">العدد</span>
                <CountKind item={item} target={target} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {TARGETS.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTarget(t)}
                    className={cn('rounded-lg border px-3 py-1.5 text-sm tabular-nums', target === t ? 'border-accent bg-accent text-accent-ink' : 'border-line text-ink-soft hover:bg-surface-2')}
                  >
                    {fmt(t)}
                    {prescribed === t && <span className="mr-1 text-[10px]">✦</span>}
                  </button>
                ))}
                {prescribed && !TARGETS.includes(prescribed) && (
                  <button onClick={() => setTarget(prescribed)} className={cn('rounded-lg border px-3 py-1.5 text-sm', target === prescribed ? 'border-accent bg-accent text-accent-ink' : 'border-gold/50 text-gold-ink')}>
                    {fmt(prescribed)} ✦
                  </button>
                )}
                <button onClick={() => setTarget(null)} className={cn('rounded-lg border px-3 py-1.5 text-sm', target === null ? 'border-accent bg-accent text-accent-ink' : 'border-line text-ink-soft')}>
                  مفتوح
                </button>
                <form
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Math.floor(Number(custom));
                    if (n > 0 && n <= 1_000_000) setTarget(n);
                  }}
                >
                  <Input value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, ''))} placeholder="مخصص" inputMode="numeric" className="h-9 w-24" aria-label="عدد مخصص" />
                  <Button type="submit" size="sm">
                    <SquarePlus size={14} />
                  </Button>
                </form>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                {prescribed
                  ? `✦ العدد ${fmt(prescribed)} وارد في الحديث (${hadithMap.get(item.prescribedCount!.hadithId)?.sourceLabel ?? ''}). الأعداد الأخرى أهداف شخصية لتنظيم وردك، ولا يترتب عليها فضل خاص لم يرد به نص.`
                  : 'لم يرد لهذا الذكر عددٌ مخصوص في المكتبة؛ أي عدد تختاره هدفٌ شخصي تنظيمي.'}
              </p>
            </div>
          )}
        </section>

        {!minimal && (
          <aside className="space-y-4">
            {fxOn && symbol && (
              <Card className="flex flex-col items-center gap-2">
                {symbol === 'tree' && <SproutTree tick={pulse} />}
                {symbol === 'palm' && <SproutTree tick={pulse} palm />}
                {symbol === 'house' && <HouseBuild progress={ikhlas ? ikhlas.todayRemainder || (ikhlas.todayCompleted ? 10 : 0) : 0} />}
                {symbol === 'gem' && <GemSparkle tick={pulse} />}
                {symbol === 'rain' && <WaterRipple tick={pulse} />}
                {symbol === 'pavilion' && <LightGlow tick={pulse} />}
                <p className="text-center text-xs text-ink-faint">رسم رمزي للتذكير، وليس تصويراً للجنة.</p>
              </Card>
            )}
            <Card>
              <h3 className="mb-3 flex items-center gap-2 font-display font-bold">
                <Sparkles size={16} className="text-gold-ink" /> سجلّك لهذا الذكر
              </h3>
              <dl className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-surface-2 p-3">
                  <dt className="text-xs text-ink-faint">اليوم</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{fmt(todayCount)}</dd>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <dt className="text-xs text-ink-faint">الإجمالي</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums">{fmt(total)}</dd>
                </div>
              </dl>
              {ruleResults.map((r) => (
                <div key={r.rule.id} className="mt-3 rounded-xl border border-line p-3 text-sm">
                  {r.rule.ruleType === 'per_group' && (
                    <>
                      <div className="mb-1 flex justify-between text-xs text-ink-soft">
                        <span>المجموعة الحالية</span>
                        <span className="tabular-nums">
                          {fmt(r.todayRemainder)} / {fmt(r.rule.groupSize!)}
                        </span>
                      </div>
                      <ProgressBar value={r.todayRemainder / r.rule.groupSize!} />
                      <p className="mt-2 text-xs">
                        مجموعات مكتملة: اليوم <b>{fmt(r.todayCompleted)}</b> — الإجمالي <b>{fmt(r.completions)}</b>
                      </p>
                    </>
                  )}
                  {/threshold/.test(r.rule.ruleType) && (
                    <>
                      <div className="mb-1 flex justify-between text-xs text-ink-soft">
                        <span>{r.rule.ruleType === 'morning_threshold' ? 'في الصباح' : r.rule.ruleType === 'evening_threshold' ? 'في المساء' : 'اليوم'}</span>
                        <span className="tabular-nums">
                          {fmt(r.todayRemainder)} / {fmt(r.rule.threshold!)}
                        </span>
                      </div>
                      <ProgressBar value={r.todayRemainder / r.rule.threshold!} />
                    </>
                  )}
                  {r.rule.ruleType === 'per_recitation' && r.units != null && (
                    <p className="text-xs">
                      {r.rule.rewardUnit}: <b className="tabular-nums">{fmt(r.units)}</b> <span className="text-ink-faint">(وفق النص)</span>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">{r.rule.calcNote}</p>
                  {r.rule.status === 'disputed' && <Badge tone="amber" className="mt-1.5">الحديث مختلف في ثبوته</Badge>}
                </div>
              ))}
            </Card>
          </aside>
        )}
      </div>

      {!minimal && (
        <section className="mt-8 grid gap-4 lg:grid-cols-2">
          <Card>
            <h3 className="mb-2 font-display font-bold">المعنى والفضل</h3>
            {item.meaning && <p className="mb-2 text-sm leading-relaxed text-ink-soft">{item.meaning}</p>}
            {item.virtue && <p className="text-sm leading-relaxed text-ink">{item.virtue}</p>}
            {item.conditions && <p className="mt-2 text-xs text-ink-soft">الشرط: {item.conditions}</p>}
            <Disclaimer className="mt-4" />
          </Card>
          <div className="space-y-3">
            {item.hadithIds
              .map((id) => hadithMap.get(id))
              .filter((h) => h && h.status !== 'pending_review')
              .slice(0, 2)
              .map((h) => (
                <HadithCard key={h!.id} hadith={h!} compact />
              ))}
          </div>
        </section>
      )}
      {minimal && (
        <div className="mt-6 text-center">
          <Button size="sm" variant="ghost" onClick={() => (fullscreen ? toggleFullscreen() : setFocus(false))}>
            الخروج من {fullscreen ? 'ملء الشاشة' : 'وضع التركيز'}
          </Button>
        </div>
      )}
    </div>
  );
}
