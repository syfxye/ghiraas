import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, FileDown, FileJson, Printer, Share2 } from 'lucide-react';
import { useContent, useDaily, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { seriesFor, totalsOf, topItems } from '@/lib/stats';
import { addDays, monthStartOf, shortDate, weekStartOf, diffDays } from '@/lib/time';
import { Badge, Button, Card, CardTitle, EmptyState, Input, SectionHeading } from '@/components/ui';
import { Disclaimer } from '@/components/islamic';
import { Heatmap } from '@/features/shared/Heatmap';
import { shareText } from '@/features/shared/copy';
import { toCSV, toJSON, download } from './export';
import { cn, fmt } from '@/lib/utils';

type PeriodId = 'day' | 'week' | 'month' | 'year' | 'custom';
const PERIODS: { id: PeriodId; label: string }[] = [
  { id: 'day', label: 'اليوم' },
  { id: 'week', label: 'الأسبوع' },
  { id: 'month', label: 'الشهر' },
  { id: 'year', label: 'السنة' },
  { id: 'custom', label: 'مخصص' },
];

const COLORS = ['#27ae7a', '#d4b477', '#5b8def', '#c77dba', '#e0875a', '#4fb3bf'];
const tip = { contentStyle: { background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 12, direction: 'rtl' as const, fontSize: 12 } };
const axis = { tick: { fontSize: 11, fill: 'var(--ink-faint)' }, axisLine: false, tickLine: false };

export default function ReportsPage() {
  const { today } = useToday();
  const settings = useSettings();
  const { logs, daily } = useDaily();
  const { itemMap, sets } = useContent();
  const [period, setPeriod] = useState<PeriodId>('week');
  const [cFrom, setCFrom] = useState(addDays(today, -29));
  const [cTo, setCTo] = useState(today);
  const [flash, setFlash] = useState<string | null>(null);

  const [from, to] = useMemo((): [string, string] => {
    switch (period) {
      case 'day':
        return [today, today];
      case 'week': {
        const s = weekStartOf(today, settings.day.weekStart);
        return [s, addDays(s, 6) > today ? today : addDays(s, 6)];
      }
      case 'month':
        return [monthStartOf(today), today];
      case 'year':
        return [today.slice(0, 4) + '-01-01', today];
      default:
        return cFrom <= cTo ? [cFrom, cTo] : [cTo, cFrom];
    }
  }, [period, today, settings.day.weekStart, cFrom, cTo]);

  const days = useMemo(() => seriesFor(daily, from, to), [daily, from, to]);
  const totals = useMemo(() => totalsOf(days), [days]);
  const prevDays = useMemo(() => {
    const len = diffDays(from, to) + 1;
    return seriesFor(daily, addDays(from, -len), addDays(from, -1));
  }, [daily, from, to]);
  const prev = useMemo(() => totalsOf(prevDays), [prevDays]);
  const top = useMemo(() => topItems(days, itemMap, 8), [days, itemMap]);
  const periodLogs = useMemo(() => (logs ?? []).filter((l) => l.localDate >= from && l.localDate <= to), [logs, from, to]);

  // weekly buckets for the year view keep charts readable
  const chartData = useMemo(() => {
    if (days.length <= 62) return days.map((d) => ({ name: shortDate(d.date), dhikr: d.dhikr, istighfar: d.istighfar, pages: d.quranPages, salawat: d.salawat }));
    const out: { name: string; dhikr: number; istighfar: number; pages: number; salawat: number }[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const chunk = days.slice(i, i + 7);
      out.push({ name: shortDate(chunk[0].date), dhikr: chunk.reduce((a, d) => a + d.dhikr, 0), istighfar: chunk.reduce((a, d) => a + d.istighfar, 0), pages: chunk.reduce((a, d) => a + d.quranPages, 0), salawat: chunk.reduce((a, d) => a + d.salawat, 0) });
    }
    return out;
  }, [days]);

  const donut = [
    { name: 'التسبيح', value: totals.tasbih },
    { name: 'التحميد', value: totals.tahmid },
    { name: 'التهليل', value: totals.tahlil },
    { name: 'التكبير', value: totals.takbir },
    { name: 'الاستغفار', value: totals.istighfar },
    { name: 'الصلاة على النبي ﷺ', value: totals.salawat },
  ].filter((d) => d.value > 0);

  const fardDays = days.filter((d) => d.fard.length === 5).length;
  const timeline = [...periodLogs].filter((l) => l.type !== 'dhikr' || l.count >= 10 || !l.sessionId).reverse().slice(0, 25);

  const summary = () => {
    const name = settings.shareHidesPersonal || !settings.displayName ? '' : `${settings.displayName}\n`;
    return (
      `${name}ملخص سجل أعمالي في «غِراس» (${shortDate(from)} – ${shortDate(to)})\n` +
      `الأذكار: ${fmt(totals.dhikr)} · الاستغفار: ${fmt(totals.istighfar)} · الصلاة على النبي ﷺ: ${fmt(totals.salawat)}\n` +
      `القرآن: ${fmt(totals.quranPages)} صفحة · أذكار الصباح: ${fmt(totals.morningDays)} يوم · المساء: ${fmt(totals.eveningDays)} يوم\n` +
      `الأرقام سجلٌّ لأعمال أبلغتُ عن أدائها، والقبول من الله.`
    );
  };

  const delta = (a: number, b: number) => (b === 0 ? null : Math.round(((a - b) / b) * 100));
  const tiles: [string, number, number][] = [
    ['الأذكار', totals.dhikr, prev.dhikr],
    ['الاستغفار', totals.istighfar, prev.istighfar],
    ['الصلاة على النبي ﷺ', totals.salawat, prev.salawat],
    ['صفحات القرآن', totals.quranPages, prev.quranPages],
    ['أيام أذكار الصباح', totals.morningDays, prev.morningDays],
    ['أيام أذكار المساء', totals.eveningDays, prev.eveningDays],
    ['أيام الفرائض الخمس', fardDays, prevDays.filter((d) => d.fard.length === 5).length],
    ['مجموعات الإخلاص', totals.ikhlasGroups, prev.ikhlasGroups],
  ];

  return (
    <div className="space-y-6 print:space-y-3">
      <SectionHeading eyebrow="مقارنة بنفسك فقط" title="التقارير">
        تقارير هادئة عن ما سجّلته — بلا ترتيب بين الناس، وبلا لوم على الأيام الفارغة.
      </SectionHeading>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {PERIODS.map((p) => (
          <button key={p.id} onClick={() => setPeriod(p.id)} className={cn('rounded-full border px-3.5 py-1.5 text-sm', period === p.id ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-surface-2')}>
            {p.label}
          </button>
        ))}
        {period === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" value={cFrom} max={today} onChange={(e) => setCFrom(e.target.value)} className="w-40" aria-label="من" />
            <span className="text-sm">إلى</span>
            <Input type="date" value={cTo} max={today} onChange={(e) => setCTo(e.target.value)} className="w-40" aria-label="إلى" />
          </div>
        )}
        <div className="ms-auto flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" onClick={() => download(`ghiraas-${from}_${to}.csv`, toCSV(days), 'text/csv;charset=utf-8')}>
            <FileDown size={15} /> CSV
          </Button>
          <Button size="sm" variant="ghost" onClick={() => download(`ghiraas-${from}_${to}.json`, toJSON({ from, to, totals, days, logs: periodLogs }), 'application/json')}>
            <FileJson size={15} /> JSON
          </Button>
          <Button size="sm" variant="ghost" onClick={() => window.print()}>
            <Printer size={15} /> PDF
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const r = await shareText('ملخص غراس', summary());
              if (r === 'copied') {
                setFlash('نُسخ الملخص للمشاركة');
                window.setTimeout(() => setFlash(null), 1800);
              }
            }}
          >
            <Share2 size={15} /> مشاركة
          </Button>
        </div>
      </div>
      <p className="hidden text-sm print:block">
        تقرير غِراس — {shortDate(from)} إلى {shortDate(to)}
      </p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, v, p]) => {
          const d = delta(v, p);
          return (
            <Card key={label} className="p-4">
              <p className="text-xs text-ink-soft">{label}</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{fmt(v)}</p>
              {period !== 'custom' && d !== null && d !== 0 && <p className="text-[11px] text-ink-faint">{d > 0 ? `أكثر بـ ${fmt(d)}٪ من الفترة السابقة` : `الفترة السابقة: ${fmt(p)}`}</p>}
            </Card>
          );
        })}
      </div>

      {!periodLogs.length ? (
        <EmptyState icon={<BarChart3 />} title="لا سجلات في هذه الفترة">
          كل يوم فرصة جديدة — ابدأ بذكر خفيف.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardTitle>الأذكار عبر الأيام</CardTitle>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="gA" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#27ae7a" stopOpacity={0.5} />
                        <stop offset="1" stopColor="#27ae7a" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="name" {...axis} minTickGap={16} />
                    <YAxis {...axis} width={36} />
                    <Tooltip {...tip} formatter={(v) => [fmt(Number(v)), 'ذكر']} />
                    <Area type="monotone" dataKey="dhikr" stroke="#27ae7a" fill="url(#gA)" strokeWidth={2} isAnimationActive={settings.effects === 'full'} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardTitle>توزيع الأذكار</CardTitle>
              <div className="flex h-56 items-center gap-4">
                <div className="h-full flex-1" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={donut} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} isAnimationActive={settings.effects === 'full'}>
                        {donut.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip {...tip} formatter={(v, n) => [fmt(Number(v)), String(n)]} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {donut.map((d, i) => (
                    <li key={d.name} className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      {d.name}: <span className="tabular-nums">{fmt(d.value)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
            <Card>
              <CardTitle>الاستغفار والصلاة على النبي ﷺ</CardTitle>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="name" {...axis} minTickGap={16} />
                    <YAxis {...axis} width={36} />
                    <Tooltip {...tip} formatter={(v, n) => [fmt(Number(v)), n === 'istighfar' ? 'استغفار' : 'صلاة على النبي ﷺ']} />
                    <Bar dataKey="istighfar" fill="#5b8def" radius={[6, 6, 0, 0]} isAnimationActive={settings.effects === 'full'} />
                    <Bar dataKey="salawat" fill="#d4b477" radius={[6, 6, 0, 0]} isAnimationActive={settings.effects === 'full'} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardTitle>صفحات القرآن</CardTitle>
              <div className="h-56" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="name" {...axis} minTickGap={16} />
                    <YAxis {...axis} width={30} allowDecimals={false} />
                    <Tooltip {...tip} formatter={(v) => [fmt(Number(v)), 'صفحة']} />
                    <Line type="monotone" dataKey="pages" stroke="#c77dba" strokeWidth={2} dot={false} isAnimationActive={settings.effects === 'full'} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardTitle>تقويم الأيام</CardTitle>
              <Heatmap daily={daily} today={today} weeks={26} weekStart={settings.day.weekStart} />
            </Card>
            <Card>
              <CardTitle>أكثر الأذكار</CardTitle>
              <ul className="space-y-2">
                {top.map((t) => (
                  <li key={t.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">{t.title}</span>
                    <Badge>{fmt(t.value)}</Badge>
                  </li>
                ))}
                {!top.length && <li className="text-sm text-ink-faint">لا أذكار في هذه الفترة.</li>}
              </ul>
            </Card>
          </div>

          <Card>
            <CardTitle>الخط الزمني</CardTitle>
            <ol className="relative space-y-3 border-r border-line pr-4">
              {timeline.map((l) => (
                <li key={l.id} className="relative text-sm">
                  <span className="absolute top-1.5 -right-[21px] h-2.5 w-2.5 rounded-full bg-accent" />
                  <span className="text-xs text-ink-faint">
                    {shortDate(l.localDate)} · {new Date(l.createdAt).toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <p>
                    {l.type === 'quran'
                      ? `قراءة ${fmt(Number(l.meta?.ayahs ?? 0))} آية`
                      : l.type === 'set_complete'
                        ? `أتممت ${sets.find((s) => s.id === l.setId)?.title ?? ''}`
                        : `${itemMap.get(l.itemId)?.title ?? l.itemId}${l.type === 'dhikr' ? ` × ${fmt(l.count)}` : ''}`}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}
      {flash && <div className="glass fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-lg lg:bottom-8">{flash}</div>}
      <Disclaimer />
    </div>
  );
}
