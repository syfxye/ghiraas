import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { motion } from 'framer-motion';
import {
  BookOpen,
  CalendarDays,
  CircleDot,
  Clock,
  Droplets,
  Flame,
  HeartHandshake,
  Maximize2,
  Moon,
  Sparkles,
  Sunrise,
  Sunset,
  Target,
} from 'lucide-react';
import { useContent, useDaily, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { db } from '@/lib/db';
import { addDays, gregorianDate, greeting, hijriDate, shortDate, weekdayShort } from '@/lib/time';
import { goalProgress, seriesFor, streak, totalsOf, emptyDay } from '@/lib/stats';
import { setProgress } from '@/lib/sets';
import { isVisible } from '@/lib/content';
import { fmt, pct, cn } from '@/lib/utils';
import { Button, Card, CardTitle, ProgressRing } from '@/components/ui';
import { Disclaimer, HadithCard, QuranText } from '@/components/islamic';
import { GardenView, useGardenModel } from '@/features/garden/GardenView';
import { PrayerTracker } from '@/features/shared/PrayerTracker';
import { LogDeedDialog } from '@/features/shared/LogDeedDialog';
import { Heatmap } from '@/features/shared/Heatmap';

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function DailyInspiration({ today }: { today: string }) {
  const { visibleItems, hadiths } = useContent();
  const pick = useMemo(() => {
    const h = hash(today);
    const ayat = visibleItems.filter((i) => i.quranRef && i.kind === 'dua' && !i.text);
    const pubHadiths = hadiths.filter((x) => x.status === 'published' && x.text.length < 420);
    if (h % 2 === 0 && ayat.length) return { kind: 'ayah' as const, item: ayat[h % ayat.length] };
    return { kind: 'hadith' as const, hadith: pubHadiths[h % Math.max(1, pubHadiths.length)] };
  }, [today, visibleItems, hadiths]);
  return (
    <Card className="relative overflow-hidden">
      <div className="pattern-bg absolute inset-0 opacity-40" aria-hidden />
      <div className="relative">
        <CardTitle icon={<Sparkles size={16} />}>{pick.kind === 'ayah' ? 'آية اليوم' : 'حديث اليوم'}</CardTitle>
        {pick.kind === 'ayah' ? <QuranText refq={pick.item.quranRef!} /> : pick.hadith ? <HadithCard hadith={pick.hadith} compact /> : null}
      </div>
    </Card>
  );
}

function Stat({ label, value, icon, to, sub }: { label: string; value: number; icon: React.ReactNode; to: string; sub?: string }) {
  return (
    <Link to={to} className="group glass flex flex-col justify-between rounded-2xl p-4 transition-transform hover:-translate-y-0.5">
      <div className="flex items-center justify-between text-ink-soft">
        <span className="text-xs">{label}</span>
        <span className="text-gold-ink opacity-80 transition-opacity group-hover:opacity-100">{icon}</span>
      </div>
      <div className="mt-2 font-display text-3xl font-bold tabular-nums text-ink">{fmt(value)}</div>
      {sub && <div className="text-[11px] text-ink-faint">{sub}</div>}
    </Link>
  );
}

export default function DashboardPage() {
  const { today, now, hour } = useToday();
  const settings = useSettings();
  const { itemMap, hadithMap, sets, ready } = useContent();
  const { logs, daily } = useDaily(addDays(today, -120));
  const goals = useLiveQuery(() => db.goals.filter((g) => g.active).toArray(), []);
  const announcement = useLiveQuery(() => db.meta.get('announcement'), []);
  const [, setDismissed] = useState<string | null>(null);
  const model = useGardenModel();
  const [selectedDay, setSelectedDay] = useState(today);

  const t = daily.get(today) ?? emptyDay(today);
  const week = seriesFor(daily, addDays(today, -6), today);
  const weekTotals = totalsOf(week);
  const todayLogs = useMemo(() => (logs ?? []).filter((l) => l.localDate === today), [logs, today]);
  const hv = (id: string) => isVisible(hadithMap.get(id)?.status ?? 'draft');
  const morning = sets.find((s) => s.id === 'morning');
  const evening = sets.find((s) => s.id === 'evening');
  const mp = morning && ready ? setProgress(morning, todayLogs, itemMap, hv) : null;
  const ep = evening && ready ? setProgress(evening, todayLogs, itemMap, hv) : null;
  const morningDone = t.setsCompleted.includes('morning');
  const eveningDone = t.setsCompleted.includes('evening');
  const goalStats = (goals ?? []).map((g) => goalProgress(g, daily, today, settings.day.weekStart));
  const goalRatio = goalStats.length ? goalStats.reduce((a, g) => a + g.ratio, 0) / goalStats.length : 0;
  const last = [...(logs ?? [])].reverse().find((l) => l.type !== 'undo' && l.count > 0);
  const sel = daily.get(selectedDay);

  const quick = [
    { to: '/tasbih?item=astaghfirullah', label: 'ابدأ الاستغفار', icon: <Droplets size={18} /> },
    { to: '/tasbih?item=subhanallah', label: 'ابدأ التسبيح', icon: <CircleDot size={18} /> },
    { to: '/quran', label: 'اقرأ القرآن', icon: <BookOpen size={18} /> },
    { to: '/adhkar/morning', label: 'أذكار الصباح', icon: <Sunrise size={18} /> },
    { to: '/adhkar/evening', label: 'أذكار المساء', icon: <Sunset size={18} /> },
    { to: '/wird', label: 'أكمل وردك', icon: <Target size={18} /> },
  ];

  const ann = announcement?.value as { id: string; text: string } | undefined;
  return (
    <div className="space-y-6">
      {ann && localStorage.getItem('ghiraas-ann-dismissed') !== ann.id && (
        <div className="glass flex items-center gap-3 rounded-2xl px-4 py-3 text-sm" role="status">
          <span className="flex-1">{ann.text}</span>
          <button
            className="text-xs text-ink-faint hover:text-ink"
            onClick={() => {
              localStorage.setItem('ghiraas-ann-dismissed', ann.id);
              setDismissed(ann.id);
            }}
          >
            إخفاء
          </button>
        </div>
      )}
      {/* Hero: greeting + living garden */}
      <section className="relative overflow-hidden rounded-3xl border border-line shadow-2xl">
        <div className="h-[340px] sm:h-[400px]">{model && <GardenView model={model} interactive={false} compact />}</div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-midnight/85 via-midnight/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5 sm:p-7">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-ivory">
            <p className="text-sm text-mint">{greeting(hour)}{settings.displayName ? `، ${settings.displayName}` : ''}</p>
            <h1 className="font-display text-3xl font-bold sm:text-4xl">غِراسي</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ivory/80">
              <span className="flex items-center gap-1">
                <Moon size={14} /> {hijriDate(now, settings.day.timeZone)}
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays size={14} /> {gregorianDate(now, settings.day.timeZone)}
              </span>
            </p>
          </motion.div>
          <div className="flex items-center gap-3">
            {model && (
              <div className="hidden gap-3 text-center text-ivory sm:flex">
                {[
                  ['غراس', model.layers.tree.count],
                  ['نخيل', model.layers.palm.count],
                  ['بيوت', model.layers.house.count],
                  ['جواهر', model.layers.gem.count],
                ].map(([l, v]) => (
                  <div key={l as string} className="rounded-xl bg-white/10 px-3 py-1.5 backdrop-blur">
                    <div className="font-display text-lg font-bold tabular-nums">{fmt(v as number)}</div>
                    <div className="text-[10px] text-ivory/70">{l}</div>
                  </div>
                ))}
              </div>
            )}
            <Link to="/garden" className="pointer-events-auto">
              <Button variant="gold" size="sm">
                <Maximize2 size={15} /> ادخل الحديقة
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick actions */}
      <section aria-label="إجراءات سريعة" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {quick.map((q) => (
          <Link key={q.to} to={q.to} className="glass flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium text-ink transition-colors hover:border-accent/50">
            <span className="text-accent">{q.icon}</span>
            {q.label}
          </Link>
        ))}
        <LogDeedDialog
          trigger={
            <button className="glass flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium text-ink hover:border-accent/50">
              <HeartHandshake size={18} className="text-accent" /> أضف عملاً صالحاً
            </button>
          }
        />
      </section>

      {/* Bento grid */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="الأذكار المسجلة اليوم" value={t.dhikr} icon={<Sparkles size={18} />} to="/record" sub={`${fmt(t.sessions)} جلسة ذكر`} />
        <Stat label="الاستغفار" value={t.istighfar} icon={<Droplets size={18} />} to="/tasbih?item=astaghfirullah" />
        <Stat label="التسبيح" value={t.tasbih} icon={<CircleDot size={18} />} to="/tasbih?item=subhanallah" />
        <Stat label="الصلاة على النبي ﷺ" value={t.salawat} icon={<Sparkles size={18} />} to="/tasbih?item=salawat" />
        <Stat label="مجموعات الإخلاص (×١٠)" value={t.ikhlasGroups} icon={<Sparkles size={18} />} to="/tasbih?item=ikhlas&target=10" sub={`${fmt(t.ikhlas)} قراءة`} />
        <Stat label="صفحات القرآن" value={t.quranPages} icon={<BookOpen size={18} />} to="/quran" sub={`${fmt(t.quranAyahs)} آية`} />
        <Card className="col-span-2 flex items-center gap-4 p-4">
          <ProgressRing value={goalRatio} size={76} stroke={7}>
            <span className="font-display text-sm font-bold">{pct(goalRatio)}</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-soft">إنجاز الأهداف</p>
            <p className="font-display text-lg font-bold">{goals?.length ? `${fmt(goalStats.filter((g) => g.ratio >= 1).length)} من ${fmt(goals.length)} أهداف` : 'لم تحدد ورداً بعد'}</p>
            <Link to="/wird" className="text-xs text-accent hover:underline">
              {goals?.length ? 'عرض الورد اليومي' : 'أنشئ وردك اليومي'}
            </Link>
          </div>
          <div className="text-center">
            <Flame className="mx-auto text-gold-ink" size={20} />
            <div className="font-display text-xl font-bold tabular-nums">{fmt(streak(daily, today))}</div>
            <div className="text-[10px] text-ink-faint">أيام متتالية</div>
          </div>
        </Card>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* morning / evening */}
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { id: 'morning', title: 'أذكار الصباح', icon: <Sunrise />, p: mp, done: morningDone },
              { id: 'evening', title: 'أذكار المساء', icon: <Sunset />, p: ep, done: eveningDone },
            ].map((s) => (
              <Link key={s.id} to={`/adhkar/${s.id}`} className="glass flex items-center gap-4 rounded-2xl p-4 hover:border-accent/50">
                <ProgressRing value={s.done ? 1 : s.p?.ratio ?? 0} size={58} stroke={6} color={s.done ? 'var(--color-gold)' : 'var(--accent)'}>
                  <span className="text-gold-ink">{s.icon}</span>
                </ProgressRing>
                <div>
                  <p className="font-display font-bold">{s.title}</p>
                  <p className="text-xs text-ink-soft">{s.done ? 'مكتملة اليوم — بارك الله فيك' : s.p && s.p.ratio > 0 ? `أنجزت ${pct(s.p.ratio)} — أكمل متى شئت` : 'لم تبدأ بعد'}</p>
                </div>
              </Link>
            ))}
          </div>

          <Card>
            <CardTitle icon={<Moon size={16} />}>الفرائض والنوافل اليوم</CardTitle>
            <PrayerTracker />
          </Card>

          <Card>
            <CardTitle icon={<CalendarDays size={16} />} action={<span className="text-xs text-ink-faint">اضغط يوماً لعرض تفاصيله</span>}>
              تقويم الإنجازات
            </CardTitle>
            <Heatmap daily={daily} today={today} weeks={17} weekStart={settings.day.weekStart} onSelect={setSelectedDay} selected={selectedDay} />
            <div className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
              <b>{shortDate(selectedDay)}:</b>{' '}
              {sel?.active ? (
                <span className="text-ink-soft">
                  {fmt(sel.dhikr)} ذكراً، {fmt(sel.quranAyahs)} آية، {fmt(sel.fard.length)} فرائض، {fmt(sel.rawatibRakaat)} ركعة رواتب
                  {sel.setsCompleted.length ? `، أذكار: ${sel.setsCompleted.map((x) => sets.find((s) => s.id === x)?.title ?? x).join('، ')}` : ''}
                </span>
              ) : (
                <span className="text-ink-faint">لا سجلات في هذا اليوم.</span>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <DailyInspiration today={today} />
          <Card>
            <CardTitle icon={<CalendarDays size={16} />} action={<Link to="/reports" className="text-xs text-accent">التقارير</Link>}>
              ملخص الأسبوع
            </CardTitle>
            <div className="h-36" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={week.map((d) => ({ name: weekdayShort(d.date), v: d.dhikr }))}>
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} axisLine={false} tickLine={false} reversed />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, direction: 'rtl' }} formatter={(v) => [fmt(Number(v)), 'ذكر']} />
                  <Bar dataKey="v" radius={[6, 6, 0, 0]} fill="#27ae7a" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-surface-2 p-2">
                <div className="font-bold tabular-nums">{fmt(weekTotals.dhikr)}</div>ذكر
              </div>
              <div className="rounded-lg bg-surface-2 p-2">
                <div className="font-bold tabular-nums">{fmt(weekTotals.quranPages)}</div>صفحة
              </div>
              <div className="rounded-lg bg-surface-2 p-2">
                <div className="font-bold tabular-nums">{fmt(weekTotals.activeDays)}</div>يوم نشط
              </div>
            </div>
          </Card>
          <Card>
            <CardTitle icon={<Clock size={16} />}>آخر نشاط مسجل</CardTitle>
            {last ? (
              <p className="text-sm">
                <b>{last.type === 'quran' ? 'قراءة القرآن' : itemMap.get(last.itemId)?.title ?? last.itemId}</b>
                <span className="text-ink-soft">
                  {' '}
                  — {last.type === 'quran' ? `${fmt(Number(last.meta?.ayahs ?? 0))} آية` : `${fmt(last.count)}`} ·{' '}
                  {new Intl.DateTimeFormat('ar', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(last.createdAt))}
                </span>
              </p>
            ) : (
              <p className="text-sm text-ink-faint">لا نشاط بعد. ابدأ بذكرٍ خفيف على اللسان.</p>
            )}
          </Card>
          <Disclaimer />
        </div>
      </div>
      <p className={cn('text-center text-xs text-ink-faint')}>بياناتك خاصة ومحفوظة على جهازك، ولا تُقارن بغيرك.</p>
    </div>
  );
}
