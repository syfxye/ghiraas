import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, BookOpenText, Check, Minus, Plus, RotateCcw, Undo2 } from 'lucide-react';
import { useContent, useLogs, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { setProgress, logIdFor, isRepeatableSet } from '@/lib/sets';
import { isVisible } from '@/lib/content';
import { recordActivity, voidActivity } from '@/lib/activity';
import { haptic } from '@/lib/device';
import { uid, fmt, pct, cn } from '@/lib/utils';
import { Badge, Button, Card, ProgressBar, ProgressRing } from '@/components/ui';
import { Disclaimer, EvidenceDialog, HadithCard, ItemText, StatusBadge } from '@/components/islamic';

export default function AdhkarSetPage() {
  const { setId = 'morning' } = useParams();
  const { sets, itemMap, hadithMap, ready } = useContent();
  const settings = useSettings();
  const { today } = useToday();
  const logs = useLogs(today);
  const [scale, setScale] = useState(1);
  const [quiet, setQuiet] = useState(false);
  const lastTap = useRef(0);
  const refs = useRef<Record<number, HTMLDivElement | null>>({});
  const set = sets.find((s) => s.id === setId);
  const hv = (id: string) => isVisible(hadithMap.get(id)?.status ?? 'draft');
  const prog = useMemo(() => (set && logs && ready ? setProgress(set, logs, itemMap, hv) : null), [set, logs, itemMap, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const completing = useRef(false);

  // record completion once all entries are done
  useEffect(() => {
    if (!prog || !set || !prog.complete || completing.current) return;
    completing.current = true;
    void recordActivity({ type: 'set_complete', itemId: set.id, setId: set.id, count: 1, period: set.id === 'morning' ? 'morning' : set.id === 'evening' ? 'evening' : undefined, idempotencyKey: `set:${today}:${set.id}:${prog.rounds}` }).finally(() => {
      completing.current = false;
      haptic(settings.haptics, 80);
    });
  }, [prog, set, today, settings.haptics]);

  if (!set || !prog) return null;
  const repeatable = isRepeatableSet(set.id);
  const finishedToday = prog.rounds > 0;

  const tap = async (index: number, by = 1) => {
    const e = prog.entries.find((x) => x.index === index);
    if (!e || e.complete) return;
    const now = performance.now();
    if (now - lastTap.current < settings.tapGuardMs) return;
    lastTap.current = now;
    const n = Math.min(by, e.entry.count - e.done);
    haptic(settings.haptics);
    await recordActivity({
      type: 'dhikr',
      itemId: logIdFor(e.item),
      count: n,
      setId: set.id,
      period: set.id === 'morning' ? 'morning' : set.id === 'evening' ? 'evening' : undefined,
      meta: { entry: index },
      idempotencyKey: `set:${set.id}:${index}:${uid()}`,
    });
    if (e.done + n >= e.entry.count && settings.autoAdvance) {
      const next = prog.entries.find((x) => x.index > index && !x.complete);
      if (next) window.setTimeout(() => refs.current[next.index]?.scrollIntoView({ behavior: settings.effects === 'off' ? 'auto' : 'smooth', block: 'center' }), 250);
    }
  };

  const undo = async (index: number) => {
    const last = [...(logs ?? [])].reverse().find((l) => l.setId === set.id && Number(l.meta?.entry) === index && l.type === 'dhikr');
    if (last) await voidActivity(last);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/adhkar" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-soft hover:text-ink">
        <ArrowRight size={16} /> كل الأذكار
      </Link>
      <header className="glass sticky top-16 z-10 mb-5 rounded-2xl p-4">
        <div className="flex items-center gap-4">
          <ProgressRing value={finishedToday && !repeatable ? 1 : prog.ratio} size={58} stroke={6} color={finishedToday ? 'var(--color-gold)' : 'var(--accent)'}>
            <span className="text-xs font-bold tabular-nums">{pct(finishedToday && !repeatable ? 1 : prog.ratio)}</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-xl font-bold">{set.title}</h1>
            <p className="line-clamp-1 text-xs text-ink-soft">{set.time}</p>
            {finishedToday && <p className="text-xs text-gold-ink">{repeatable ? `أكملتها ${fmt(prog.rounds)} مرة اليوم — جولة جديدة بدأت` : 'مكتملة اليوم، تقبّل الله.'}</p>}
          </div>
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" onClick={() => setScale((s) => Math.max(0.8, s - 0.1))} aria-label="تصغير الخط">
              <Minus size={16} />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => setScale((s) => Math.min(1.8, s + 0.1))} aria-label="تكبير الخط">
              <Plus size={16} />
            </Button>
            <Button size="icon" variant={quiet ? 'primary' : 'ghost'} onClick={() => setQuiet((q) => !q)} aria-pressed={quiet} aria-label="وضع القراءة الهادئة">
              <BookOpenText size={16} />
            </Button>
          </div>
        </div>
      </header>

      <div className="space-y-4" style={{ fontSize: `${scale}rem` }}>
        {prog.entries.map(({ entry, index, item, done, complete }) => {
          const h = hadithMap.get(entry.hadithId);
          return (
            <motion.div key={index} ref={(el) => void (refs.current[index] = el)} layout={settings.effects === 'full'}>
              <Card className={cn('transition-colors', complete && 'border-accent/40 bg-accent/[0.06]')}>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-[0.75em]">
                  <span className="font-display font-bold text-ink">{item.title}</span>
                  <Badge tone="gold">العدد الوارد: {fmt(entry.count)}</Badge>
                  {h && h.status === 'disputed' && <StatusBadge status="disputed" />}
                  {entry.note && <Badge>{entry.note}</Badge>}
                </div>
                <ItemText item={item} className="text-[1.35em]" />
                {!quiet && (
                  <div className="mt-3 space-y-2 text-[0.8em]">
                    {item.virtue && <p className="leading-relaxed text-ink-soft">{item.virtue}</p>}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-faint">
                      {h && (
                        <span>
                          {h.sourceLabel} — {h.grade} ({h.grader})
                        </span>
                      )}
                      <EvidenceDialog item={{ ...item, hadithIds: [entry.hadithId, ...item.hadithIds.filter((x) => x !== entry.hadithId)] }} hadiths={hadithMap} />
                    </div>
                  </div>
                )}
                <div className="mt-4 flex items-center gap-3">
                  <button
                    onClick={() => void tap(index)}
                    disabled={complete}
                    className={cn(
                      'tap-zone flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-bold transition-all',
                      complete ? 'bg-accent/20 text-accent' : 'bg-accent text-accent-ink hover:brightness-110 active:scale-[0.98]',
                    )}
                    aria-label={`سجّل ${item.title}: ${done} من ${entry.count}`}
                  >
                    {complete ? (
                      <>
                        <Check size={18} /> تم
                      </>
                    ) : (
                      <span className="tabular-nums">
                        {fmt(done)} / {fmt(entry.count)}
                      </span>
                    )}
                  </button>
                  {!complete && entry.count > 1 && (
                    <Button onClick={() => void tap(index, entry.count - done)} title="أتممت العدد كاملاً">
                      أتممته
                    </Button>
                  )}
                  <Button size="icon" variant="ghost" onClick={() => void undo(index)} disabled={done === 0} aria-label="تراجع">
                    <Undo2 size={16} />
                  </Button>
                </div>
                {entry.count > 1 && <ProgressBar value={done / entry.count} className="mt-3" />}
              </Card>
            </motion.div>
          );
        })}
      </div>

      {prog.complete || finishedToday ? (
        <Card className="mt-6 text-center">
          <p className="font-display text-lg font-bold text-gold-ink">أتممت {set.title}</p>
          <p className="mt-1 text-sm text-ink-soft">سُجّل الإكمال في سجل أعمالك.</p>
          {repeatable && (
            <p className="mt-2 flex items-center justify-center gap-1 text-xs text-ink-faint">
              <RotateCcw size={13} /> يمكنك تكرارها بعد كل صلاة؛ يبدأ العدّ من جديد تلقائياً.
            </p>
          )}
        </Card>
      ) : null}

      {set.id === 'after_prayer' && (
        <Card className="mt-6">
          <p className="text-sm text-ink-soft">
            وردت صيغة أخرى ثابتة: ٣٣ تسبيحة و٣٣ تحميدة و٣٤ تكبيرة (رواية كعب بن عجرة في صحيح مسلم). يعرضها التطبيق مجموعةً مستقلة ولا يجمعها مع هذه الصيغة.{' '}
            <Link to="/adhkar/after_prayer_kab" className="text-accent hover:underline">
              عرض الصيغة الأخرى
            </Link>
          </p>
        </Card>
      )}
      <div className="mt-6 space-y-3">
        {set.id === 'morning' && hadithMap.get('h_sayyid_istighfar') && <HadithCard hadith={hadithMap.get('h_sayyid_istighfar')!} compact />}
        <Disclaimer />
      </div>
    </div>
  );
}
