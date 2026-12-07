import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarRange, Check, Pause, Play, Plus, Target, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { useContent, useDaily, useToday } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { goalProgress } from '@/lib/stats';
import { hijriSeason, shortDate } from '@/lib/time';
import { Badge, Button, Card, CardTitle, Dialog, DialogContent, DialogTrigger, EmptyState, Field, Input, ProgressBar, ProgressRing, SectionHeading, Select } from '@/components/ui';
import { Disclaimer } from '@/components/islamic';
import { fmt, pct, uid } from '@/lib/utils';
import type { Goal } from '@/lib/types';

type Draft = Omit<Goal, 'id' | 'createdAt' | 'active'>;

const PERIOD_LABEL: Record<Goal['period'], string> = { daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري', seasonal: 'موسمي', custom: 'مدة مخصصة' };

interface Preset {
  id: string;
  title: string;
  description: string;
  season?: { month: number; maxDay?: number };
  goals: Omit<Draft, 'planId' | 'period' | 'startDate' | 'endDate'>[];
}

const PRESETS: Preset[] = [
  {
    id: 'beginner',
    title: 'خطة المبتدئ',
    description: 'بداية لطيفة: أذكار الصباح والمساء، وصفحة من القرآن، ومئة تسبيحة.',
    goals: [
      { title: 'أذكار الصباح', itemId: 'morning', metric: 'set', target: 1 },
      { title: 'أذكار المساء', itemId: 'evening', metric: 'set', target: 1 },
      { title: 'صفحة من القرآن', itemId: 'quran_reading', metric: 'pages', target: 1 },
      { title: 'سبحان الله', itemId: 'subhanallah', metric: 'count', target: 100 },
    ],
  },
  { id: 'istighfar', title: 'خطة الاستغفار', description: 'استغفار يومي مع سيد الاستغفار.', goals: [{ title: 'أستغفر الله', itemId: 'astaghfirullah', metric: 'count', target: 100 }, { title: 'سيد الاستغفار', itemId: 'sayyid_istighfar', metric: 'count', target: 2 }] },
  {
    id: 'dhikr',
    title: 'خطة الذكر',
    description: 'الباقيات الصالحات والصلاة على النبي ﷺ وسبحان الله وبحمده.',
    goals: [
      { title: 'الباقيات الصالحات', itemId: 'baqiyat', metric: 'count', target: 100 },
      { title: 'سبحان الله وبحمده', itemId: 'subhan_wabihamdih', metric: 'count', target: 100 },
      { title: 'الصلاة على النبي ﷺ', itemId: 'salawat', metric: 'count', target: 100 },
    ],
  },
  { id: 'quran', title: 'خطة قراءة القرآن', description: 'خمس صفحات يومياً (ختمة كل أربعة أشهر تقريباً).', goals: [{ title: 'ورد القرآن', itemId: 'quran_reading', metric: 'pages', target: 5 }] },
  { id: 'khatmah', title: 'خطة الختمة الشهرية', description: 'عشرون صفحة يومياً — جزء كل يوم. يُنصح بإنشاء خطة ختمة من صفحة القرآن لتتبع المواضع.', goals: [{ title: 'جزء يومي', itemId: 'quran_reading', metric: 'pages', target: 20 }] },
  {
    id: 'ramadan',
    title: 'خطة رمضان',
    description: 'أهداف لأيام رمضان: ورد قرآني وقيام واستغفار وصدقة.',
    season: { month: 9 },
    goals: [
      { title: 'ورد رمضان', itemId: 'quran_reading', metric: 'pages', target: 20 },
      { title: 'قيام الليل', itemId: 'qiyam', metric: 'done', target: 1 },
      { title: 'الاستغفار', itemId: 'astaghfirullah', metric: 'count', target: 100 },
      { title: 'الصدقة', itemId: 'sadaqa', metric: 'done', target: 1 },
    ],
  },
  {
    id: 'dhul_hijja',
    title: 'العشر الأوائل من ذي الحجة',
    description: 'التكبير والتهليل والتحميد، والعمل الصالح في الأيام العشر.',
    season: { month: 12, maxDay: 10 },
    goals: [
      { title: 'التكبير', itemId: 'allahu_akbar', metric: 'count', target: 100 },
      { title: 'التهليل', itemId: 'la_ilaha_illallah', metric: 'count', target: 100 },
      { title: 'التحميد', itemId: 'alhamdulillah', metric: 'count', target: 100 },
      { title: 'ورد القرآن', itemId: 'quran_reading', metric: 'pages', target: 5 },
    ],
  },
];

function GoalForm({ onSaved }: { onSaved?: () => void }) {
  const { visibleItems, sets } = useContent();
  const { today } = useToday();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Goal['metric']>('count');
  const [itemId, setItemId] = useState('subhanallah');
  const [target, setTarget] = useState(100);
  const [period, setPeriod] = useState<Goal['period']>('daily');
  const [startDate, setStart] = useState(today);
  const [endDate, setEnd] = useState(today);
  const [title, setTitle] = useState('');
  const counters = visibleItems.filter((i) => i.counterable && !i.logAs);
  const doables = visibleItems.filter((i) => ['deed', 'fast'].includes(i.kind) || ['duha', 'witr', 'qiyam', 'walk_mosque', 'rawatib'].includes(i.id));

  const options = kind === 'count' ? counters.map((i) => ({ id: i.id, title: i.title })) : kind === 'set' ? sets.map((s) => ({ id: s.id, title: s.title })) : kind === 'done' ? doables.map((i) => ({ id: i.id, title: i.id === 'rawatib' ? 'السنن الرواتب كاملة (١٢ ركعة)' : i.title })) : [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus size={16} /> هدف جديد
        </Button>
      </DialogTrigger>
      <DialogContent title="هدف شخصي جديد" description="الأهداف أداة تنظيمية؛ بلوغها لا يترتب عليه فضل خاص غير ما ورد في النصوص.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const id = kind === 'pages' ? 'quran_reading' : itemId;
            const label = title.trim() || (kind === 'pages' ? 'صفحات القرآن' : options.find((o) => o.id === id)?.title) || 'هدف';
            await db.goals.add({
              id: uid(),
              title: label,
              itemId: id,
              metric: kind,
              target: Math.max(1, target),
              period,
              startDate: period === 'seasonal' || period === 'custom' ? startDate : undefined,
              endDate: period === 'seasonal' || period === 'custom' ? endDate : undefined,
              active: true,
              createdAt: new Date().toISOString(),
            });
            setOpen(false);
            onSaved?.();
          }}
        >
          <Field label="نوع الهدف">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {(
                [
                  ['count', 'عدد أذكار'],
                  ['pages', 'صفحات قرآن'],
                  ['set', 'مجموعة أذكار'],
                  ['done', 'عمل/صلاة/صيام'],
                ] as const
              ).map(([k, l]) => (
                <button
                  type="button"
                  key={k}
                  onClick={() => {
                    setKind(k);
                    setTarget(k === 'count' ? 100 : 1);
                    setItemId(k === 'set' ? (sets[0]?.id ?? 'morning') : k === 'done' ? (doables[0]?.id ?? 'duha') : 'subhanallah');
                  }}
                  className={`rounded-lg border px-2 py-2 text-sm ${kind === k ? 'border-accent bg-accent/10' : 'border-line'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </Field>
          {kind !== 'pages' && (
            <Field label="العمل">
              <Select value={itemId} onChange={(e) => setItemId(e.target.value)}>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label={kind === 'count' ? 'العدد' : kind === 'pages' ? 'عدد الصفحات' : 'عدد الأيام/المرات'}>
              <Input type="number" min={1} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
            </Field>
            <Field label="المدة">
              <Select value={period} onChange={(e) => setPeriod(e.target.value as Goal['period'])}>
                {Object.entries(PERIOD_LABEL).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {(period === 'seasonal' || period === 'custom') && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="من">
                <Input type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field label="إلى">
                <Input type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} />
              </Field>
            </div>
          )}
          <Field label="اسم الهدف (اختياري)">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" className="w-full">
            حفظ الهدف
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function WirdPage() {
  const { today } = useToday();
  const weekStart = useSettings((s) => s.day.weekStart);
  const { daily } = useDaily();
  const { itemMap } = useContent();
  const goals = useLiveQuery(() => db.goals.orderBy('id').toArray(), []);
  const [flash, setFlash] = useState<string | null>(null);

  const progress = useMemo(() => new Map((goals ?? []).map((g) => [g.id, goalProgress(g, daily, today, weekStart)])), [goals, daily, today, weekStart]);
  const active = (goals ?? []).filter((g) => g.active && !(g.endDate && g.endDate < today));
  const inactive = (goals ?? []).filter((g) => !active.includes(g));
  const doneCount = active.filter((g) => (progress.get(g.id)?.ratio ?? 0) >= 1).length;

  const applyPreset = async (p: Preset) => {
    let window: { start: string; end: string } | null = null;
    if (p.season) {
      window = hijriSeason(today, p.season.month, p.season.maxDay ?? 30);
      if (!window) return setFlash('تعذّر حساب التاريخ الهجري على هذا الجهاز — أنشئ الأهداف يدوياً بمدة مخصصة.');
    }
    const planId = `${p.id}:${uid()}`;
    await db.goals.bulkAdd(
      p.goals.map((g) => ({
        ...g,
        id: uid(),
        period: 'daily' as const,
        startDate: window?.start,
        endDate: window?.end,
        planId,
        active: true,
        createdAt: new Date().toISOString(),
      })),
    );
    setFlash(window ? `أُضيفت أهداف «${p.title}» من ${shortDate(window.start)} إلى ${shortDate(window.end)} (حسب تقويم أم القرى، ويمكن تعديلها).` : `أُضيفت أهداف «${p.title}».`);
  };

  const link = (g: Goal) =>
    g.metric === 'pages' ? '/quran' : g.metric === 'set' ? `/adhkar/${g.itemId}` : g.metric === 'count' ? `/tasbih?item=${g.itemId}&target=${Math.max(1, g.target - (progress.get(g.id)?.value ?? 0))}` : '/';

  const GoalRow = ({ g }: { g: Goal }) => {
    const p = progress.get(g.id)!;
    const notStarted = g.startDate && g.startDate > today;
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
        <ProgressRing value={p.ratio} size={52} stroke={5} color={p.ratio >= 1 ? 'var(--color-gold)' : 'var(--accent)'}>
          {p.ratio >= 1 ? <Check size={18} className="text-gold-ink" /> : <span className="text-[11px] font-bold">{pct(p.ratio)}</span>}
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{g.title}</p>
          <p className="text-xs text-ink-faint">
            {fmt(p.value)} / {fmt(g.target)} · {g.startDate && g.endDate ? `${shortDate(g.startDate)} – ${shortDate(g.endDate)}` : PERIOD_LABEL[g.period]}
            {g.metric === 'count' && itemMap.get(g.itemId)?.prescribedCount?.count === g.target ? ' · العدد الوارد' : ' · هدف شخصي'}
          </p>
          {notStarted && <p className="text-xs text-amber-600">يبدأ في {shortDate(g.startDate!)}</p>}
        </div>
        {g.active && !notStarted && p.ratio < 1 && g.metric !== 'done' && (
          <Link to={link(g)}>
            <Button size="sm" variant="soft">
              ابدأ
            </Button>
          </Link>
        )}
        <Button size="icon" variant="ghost" onClick={() => db.goals.update(g.id, { active: !g.active })} aria-label={g.active ? 'إيقاف مؤقت' : 'تفعيل'}>
          {g.active ? <Pause size={15} /> : <Play size={15} />}
        </Button>
        <Button size="icon" variant="ghost" onClick={() => confirm('حذف هذا الهدف؟') && db.goals.delete(g.id)} aria-label="حذف">
          <Trash2 size={15} />
        </Button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="تنظيم العبادة" title="الورد والأهداف">
        أهدافك أداة لتنظيم وقتك مع الذكر والقرآن. لا يُنسب إلى بلوغ هدف شخصي فضلٌ خاص؛ الفضل لما ورد في النصوص بعدده وصفته.
      </SectionHeading>

      <Card>
        <CardTitle icon={<Target size={16} />} action={<GoalForm />}>
          أهدافي النشطة {active.length > 0 && <Badge tone="green">{fmt(doneCount)} / {fmt(active.length)}</Badge>}
        </CardTitle>
        {!active.length ? (
          <EmptyState title="لا أهداف نشطة">أنشئ هدفاً أو اختر خطة جاهزة من الأسفل.</EmptyState>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {active.map((g) => (
              <GoalRow key={g.id} g={g} />
            ))}
          </div>
        )}
        {active.length > 0 && <ProgressBar value={active.length ? doneCount / active.length : 0} className="mt-4" />}
      </Card>

      {flash && (
        <Card className="border-accent/40 text-sm">
          {flash}{' '}
          <button className="text-accent underline" onClick={() => setFlash(null)}>
            حسناً
          </button>
        </Card>
      )}

      <section>
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-bold">
          <CalendarRange size={18} className="text-gold-ink" /> خطط جاهزة
        </h2>
        <p className="mb-3 text-xs text-ink-faint">الخطط تنظيمية فقط وليس لها فضل منصوص بذاتها؛ الفضل للأعمال نفسها كما وردت.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map((p) => (
            <Card key={p.id} className="flex flex-col">
              <h3 className="font-display font-bold">{p.title}</h3>
              <p className="mt-1 text-sm text-ink-soft">{p.description}</p>
              <ul className="mt-2 space-y-0.5 text-xs text-ink-faint">
                {p.goals.map((g) => (
                  <li key={g.title}>
                    • {g.title}: {fmt(g.target)} {g.metric === 'pages' ? 'صفحة' : g.metric === 'count' ? 'مرة' : ''} يومياً
                  </li>
                ))}
              </ul>
              <Button className="mt-auto" size="sm" variant="soft" onClick={() => void applyPreset(p)} style={{ marginTop: '0.9rem' }}>
                <Plus size={14} /> أضف الخطة
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {inactive.length > 0 && (
        <Card>
          <CardTitle>أهداف متوقفة أو منتهية</CardTitle>
          <div className="grid gap-2 md:grid-cols-2">
            {inactive.map((g) => (
              <GoalRow key={g.id} g={g} />
            ))}
          </div>
        </Card>
      )}
      <Disclaimer />
    </div>
  );
}
