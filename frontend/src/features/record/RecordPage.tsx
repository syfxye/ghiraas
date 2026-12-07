import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronLeft, History, Undo2 } from 'lucide-react';
import { useContent, useDaily, useToday } from '@/hooks/data';
import { GROUPS, totalsOf, type Totals } from '@/lib/stats';
import { evaluateRule, isActiveRule } from '@/lib/virtue-engine';
import { voidActivity } from '@/lib/activity';
import { monthStartOf, shortDate } from '@/lib/time';
import { Badge, Button, Dialog, DialogContent, EmptyState, SectionHeading } from '@/components/ui';
import { Disclaimer, HadithCard, StatusBadge } from '@/components/islamic';
import { cn, fmt } from '@/lib/utils';
import type { ActivityLog } from '@/lib/types';

interface Metric {
  key: keyof Totals;
  label: string;
  unit: string;
  itemIds: readonly string[];
  setId?: string;
  link: string;
  note?: string;
}

const METRICS: Metric[] = [
  { key: 'dhikr', label: 'مجموع الأذكار المسجلة', unit: 'مرة', itemIds: [], link: '/tasbih', note: 'مجموع كل مرات الذكر التي سجّلتها، بكل أنواعها.' },
  { key: 'istighfar', label: 'الاستغفار', unit: 'مرة', itemIds: GROUPS.istighfar, link: '/tasbih?item=astaghfirullah' },
  { key: 'tasbih', label: 'التسبيح', unit: 'مرة', itemIds: GROUPS.tasbih, link: '/tasbih?item=subhanallah' },
  { key: 'tahmid', label: 'التحميد', unit: 'مرة', itemIds: GROUPS.tahmid, link: '/tasbih?item=alhamdulillah' },
  { key: 'tahlil', label: 'التهليل', unit: 'مرة', itemIds: GROUPS.tahlil, link: '/tasbih?item=la_ilaha_illallah' },
  { key: 'takbir', label: 'التكبير', unit: 'مرة', itemIds: GROUPS.takbir, link: '/tasbih?item=allahu_akbar' },
  { key: 'salawat', label: 'الصلاة على النبي ﷺ', unit: 'مرة', itemIds: GROUPS.salawat, link: '/tasbih?item=salawat' },
  { key: 'ikhlasGroups', label: 'مجموعات الإخلاص (١٠ مرات في اليوم)', unit: 'مجموعة', itemIds: ['ikhlas'], link: '/tasbih?item=ikhlas&target=10', note: 'تُحسب كل عشر قراءات لسورة الإخلاص في اليوم الواحد مجموعة. ما دون العشر لا يُحسب مجموعة.' },
  { key: 'rawatibDays', label: 'أيام أتممت فيها السنن الرواتب (١٢ ركعة)', unit: 'يوم', itemIds: ['rawatib'], link: '/' },
  { key: 'quranPages', label: 'صفحات القرآن المقروءة', unit: 'صفحة', itemIds: ['quran_reading'], link: '/quran', note: 'عدد الصفحات المختلفة التي سجّلت قراءتها في كل يوم، مجموعاً على الأيام.' },
  { key: 'quranAyahs', label: 'الآيات المقروءة', unit: 'آية', itemIds: ['quran_reading'], link: '/quran' },
  { key: 'morningDays', label: 'أيام أذكار الصباح', unit: 'يوم', itemIds: [], setId: 'morning', link: '/adhkar/morning' },
  { key: 'eveningDays', label: 'أيام أذكار المساء', unit: 'يوم', itemIds: [], setId: 'evening', link: '/adhkar/evening' },
  { key: 'activeDays', label: 'أيام سجّلت فيها عملاً', unit: 'يوم', itemIds: [], link: '/reports' },
  { key: 'sessions', label: 'جلسات الذكر', unit: 'جلسة', itemIds: [], link: '/tasbih' },
];

const RANGES = [
  { id: 'all', label: 'منذ البداية' },
  { id: 'year', label: 'هذه السنة' },
  { id: 'month', label: 'هذا الشهر' },
] as const;

const TYPE_LABEL: Record<string, string> = { dhikr: 'ذكر', quran: 'قراءة', prayer: 'صلاة', fast: 'صيام', deed: 'عمل', set_complete: 'إتمام مجموعة' };

export default function RecordPage() {
  const { today } = useToday();
  const { logs, daily } = useDaily();
  const { itemMap, hadithMap, visibleRules, sets } = useContent();
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('all');
  const [open, setOpen] = useState<Metric | null>(null);

  const from = range === 'all' ? '0000-00-00' : range === 'year' ? today.slice(0, 4) + '-01-01' : monthStartOf(today);
  const inRange = useMemo(() => (logs ?? []).filter((l) => l.localDate >= from), [logs, from]);
  const totals = useMemo(() => totalsOf([...daily.values()].filter((d) => d.date >= from)), [daily, from]);

  const detail = useMemo(() => {
    if (!open) return null;
    const ids = new Set(open.itemIds);
    const related = inRange.filter((l) =>
      open.setId ? l.type === 'set_complete' && l.setId === open.setId : open.key === 'dhikr' || open.key === 'sessions' ? l.type === 'dhikr' : ids.has(l.itemId),
    );
    const byItem: Record<string, number> = {};
    for (const l of related) if (l.type === 'dhikr') byItem[l.itemId] = (byItem[l.itemId] ?? 0) + l.count;
    const rules = visibleRules.filter((r) => isActiveRule(r) && (ids.has(r.itemId) || (open.setId && r.itemId === open.setId)));
    const results = rules.map((r) => evaluateRule(r, inRange, today));
    return { related: [...related].reverse().slice(0, 40), byItem: Object.entries(byItem).filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]), results };
  }, [open, inRange, visibleRules, today]);

  const describe = (l: ActivityLog) => {
    if (l.type === 'quran') return `سورة ${l.meta?.surah}: ${l.meta?.fromAyah}–${l.meta?.toAyah}`;
    if (l.type === 'set_complete') return sets.find((s) => s.id === l.setId)?.title ?? l.setId;
    if (l.type === 'prayer' && l.meta?.prayer) return `فرض ${String(l.meta.prayer)}`;
    if (l.type === 'prayer' && l.meta?.slot) return `راتبة (${String(l.meta.slot)})`;
    return itemMap.get(l.itemId)?.title ?? l.itemId;
  };

  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="خاص بك وحدك" title="سجل أعمالي">
        هذه أرقام ما سجّلته بنفسك من أعمال. اضغط على أي رقم لترى تفاصيله ومصدره والسجلات التي بُني عليها. لا يعرض التطبيق «رصيد حسنات» لأن الأجر الحقيقي من علم الله.
      </SectionHeading>
      <Disclaimer />

      <div className="flex gap-1.5">
        {RANGES.map((r) => (
          <button key={r.id} onClick={() => setRange(r.id)} className={cn('rounded-full border px-3.5 py-1.5 text-sm', range === r.id ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-surface-2')}>
            {r.label}
          </button>
        ))}
      </div>

      {!inRange.length ? (
        <EmptyState icon={<History />} title="لا سجلات في هذه المدة">
          ابدأ بذكر أو قراءة، وستظهر أعمالك هنا.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {METRICS.map((m) => (
            <button key={m.key} onClick={() => setOpen(m)} className="glass group rounded-2xl p-4 text-right transition-transform hover:-translate-y-0.5">
              <p className="text-xs leading-snug text-ink-soft">{m.label}</p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">{fmt(totals[m.key])}</p>
              <p className="mt-1 flex items-center justify-between text-[11px] text-ink-faint">
                {m.unit}
                <ChevronLeft size={14} className="opacity-0 transition-opacity group-hover:opacity-100" />
              </p>
            </button>
          ))}
        </div>
      )}

      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {open && detail && (
          <DialogContent title={open.label} description={`${fmt(totals[open.key])} ${open.unit} — ${RANGES.find((r) => r.id === range)!.label}`} wide>
            <div className="space-y-5">
              {open.note && <p className="text-sm text-ink-soft">{open.note}</p>}

              {detail.byItem.length > 0 && (
                <section>
                  <h4 className="mb-2 text-sm font-bold">التفصيل حسب الذكر</h4>
                  <ul className="divide-y divide-line rounded-xl border border-line">
                    {detail.byItem.map(([id, v]) => (
                      <li key={id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span>{itemMap.get(id)?.title ?? id}</span>
                        <span className="tabular-nums">{fmt(v)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {detail.results.length > 0 && (
                <section className="space-y-3">
                  <h4 className="text-sm font-bold">ما ورد في النصوص عن هذا العمل</h4>
                  {detail.results.map((r) => {
                    const h = hadithMap.get(r.rule.hadithId);
                    return (
                      <div key={r.rule.id} className="rounded-xl border border-line p-3">
                        <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                          <strong>{itemMap.get(r.rule.itemId)?.title ?? r.rule.itemId}</strong>
                          {r.rule.status === 'disputed' && <StatusBadge status="disputed" />}
                        </div>
                        <p className="text-xs text-ink-soft">{r.rule.calcNote}</p>
                        <p className="mt-2 text-sm">
                          {r.units != null ? (
                            <>
                              بحسب ما سجّلت ونصّ الحديث: <strong className="tabular-nums">{fmt(r.units)}</strong> {r.rule.rewardUnit}
                              {r.rule.rewardType === 'hasanat' && <span className="text-xs text-ink-faint"> (تقدير مرتبط بهذا العمل وحده، لا يُجمع مع غيره)</span>}
                            </>
                          ) : (
                            <>فضل وصفي لا يُحوَّل إلى رقم — سجّلت هذا العمل {fmt(r.completions)} مرة.</>
                          )}
                        </p>
                        {h && <HadithCard hadith={h} compact />}
                      </div>
                    );
                  })}
                </section>
              )}

              <section>
                <h4 className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <BookOpen size={14} /> السجلات التي بُني عليها الرقم (آخر ٤٠)
                </h4>
                {!detail.related.length && <p className="text-sm text-ink-faint">لا سجلات.</p>}
                <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line">
                  {detail.related.map((l) => (
                    <li key={l.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <Badge>{TYPE_LABEL[l.type] ?? l.type}</Badge>
                      <span className="min-w-0 flex-1 truncate">{describe(l)}</span>
                      <span className="tabular-nums text-ink-soft">{l.type === 'dhikr' ? (l.count > 0 ? `+${fmt(l.count)}` : fmt(l.count)) : l.type === 'quran' ? `${fmt(Number(l.meta?.ayahs ?? 0))} آية` : ''}</span>
                      <span className="w-20 text-left text-[11px] text-ink-faint">
                        {shortDate(l.localDate)} {new Date(l.createdAt).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => confirm('إلغاء هذا السجل؟ سيُحفظ الإلغاء في السجل ولا يُحذف الأصل.') && void voidActivity(l)} aria-label="إلغاء السجل">
                        <Undo2 size={13} />
                      </Button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-ink-faint">إلغاء سجل لا يحذفه بل يضيف قيد تصحيح، فتبقى الأرقام قابلة للمراجعة وإعادة البناء.</p>
              </section>

              <Link to={open.link} onClick={() => setOpen(null)}>
                <Button variant="primary" className="w-full">
                  اذهب إلى هذا العمل
                </Button>
              </Link>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
