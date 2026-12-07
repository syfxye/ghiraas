import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bookmark, BookOpen, Heart, Plus, Search, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { useQuran } from '@/components/islamic';
import { useLogs, useToday } from '@/hooks/data';
import { searchQuran, juzStart, pageStart } from '@/lib/quran';
import { Badge, Button, Card, CardTitle, Dialog, DialogContent, DialogTrigger, Field, Input, ProgressBar, SectionHeading, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui';
import { Disclaimer } from '@/components/islamic';
import { planCoverage, planSchedule } from './khatmah';
import { fmt, pct, uid } from '@/lib/utils';
import { shortDate } from '@/lib/time';
import { totalsOf, computeDaily } from '@/lib/stats';

function NewPlan() {
  const { today } = useToday();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('ختمة جديدة');
  const [days, setDays] = useState(30);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="primary">
          <Plus size={15} /> خطة ختمة
        </Button>
      </DialogTrigger>
      <DialogContent title="خطة ختمة جديدة" description="أداة تنظيمية لتوزيع القراءة على الأيام.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            await db.khatmah.add({ id: uid(), name: name.trim() || 'ختمة', startDate: today, targetDays: Math.max(1, days), createdAt: new Date().toISOString() });
            setOpen(false);
          }}
        >
          <Field label="اسم الخطة">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="المدة بالأيام" hint={`نحو ${fmt(Math.ceil(604 / Math.max(1, days)))} صفحة يومياً`}>
            <div className="flex flex-wrap gap-1.5">
              {[7, 10, 15, 30, 60, 90].map((d) => (
                <button type="button" key={d} onClick={() => setDays(d)} className={`rounded-lg border px-3 py-1.5 text-sm ${days === d ? 'border-accent bg-accent text-accent-ink' : 'border-line'}`}>
                  {fmt(d)}
                </button>
              ))}
              <Input type="number" min={1} max={3650} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-24" aria-label="عدد الأيام" />
            </div>
          </Field>
          <Button type="submit" variant="primary" className="w-full">
            إنشاء
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function QuranIndex() {
  const q = useQuran();
  const nav = useNavigate();
  const { today } = useToday();
  const logs = useLogs();
  const plans = useLiveQuery(() => db.khatmah.orderBy('createdAt').reverse().toArray(), []);
  const bookmarks = useLiveQuery(() => db.bookmarks.toArray(), []);
  const lastPos = useLiveQuery(() => db.meta.get('quran:last'), []);
  const [query, setQuery] = useState('');
  const results = useMemo(() => (q && query.trim().length >= 2 ? searchQuran(q, query) : []), [q, query]);
  const nameHits = useMemo(() => (q && query.trim() ? q.surahs.filter((s) => s.name.includes(query.trim()) || String(s.n) === query.trim()) : []), [q, query]);
  const totals = useMemo(() => totalsOf(computeDaily(logs ?? []).values()), [logs]);

  if (!q) return <div className="h-40 animate-pulse rounded-2xl bg-surface-2" />;
  const last = lastPos?.value as { surah: number; ayah: number } | undefined;
  const refMatch = query.match(/^(\d{1,3})\s*[:،,\s]\s*(\d{1,3})$/);

  return (
    <div className="space-y-6">
      <SectionHeading eyebrow="المصحف الشريف" title="القرآن الكريم">
        النص القرآني من مشروع Tanzil (الرسم العثماني، النسخة الموثقة) دون أي تعديل. القراءة تُسجّل بتأكيدك فقط.
      </SectionHeading>

      <div className="grid gap-3 sm:grid-cols-4">
        {last && (
          <Link to={`/quran/${last.surah}#a${last.ayah}`} className="glass flex items-center gap-3 rounded-2xl p-4 sm:col-span-2">
            <BookOpen className="text-gold-ink" />
            <div>
              <p className="text-xs text-ink-soft">آخر موضع قراءة</p>
              <p className="font-display font-bold">
                سورة {q.surahs[last.surah - 1].name} — الآية {fmt(last.ayah)}
              </p>
            </div>
          </Link>
        )}
        <Card className="p-4">
          <p className="text-xs text-ink-soft">الصفحات المسجلة</p>
          <p className="font-display text-2xl font-bold tabular-nums">{fmt(totals.quranPages)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-soft">الآيات المسجلة</p>
          <p className="font-display text-2xl font-bold tabular-nums">{fmt(totals.quranAyahs)}</p>
        </Card>
      </div>

      <div className="relative">
        <Search size={18} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم السورة، أو برقم (٢:٢٥٥)، أو بكلمة من نص القرآن" className="h-12 pr-10 text-base" />
      </div>
      {query && (
        <Card>
          {refMatch && (
            <Button className="mb-3" onClick={() => nav(`/quran/${+refMatch[1]}#a${+refMatch[2]}`)}>
              اذهب إلى السورة {fmt(+refMatch[1])} الآية {fmt(+refMatch[2])}
            </Button>
          )}
          {nameHits.map((s) => (
            <Link key={s.n} to={`/quran/${s.n}`} className="mb-1 block rounded-lg px-2 py-1.5 hover:bg-surface-2">
              سورة {s.name}
            </Link>
          ))}
          <ul className="max-h-96 space-y-2 overflow-y-auto">
            {results.map((r) => (
              <li key={`${r.surah}:${r.ayah}`}>
                <Link to={`/quran/${r.surah}#a${r.ayah}`} className="block rounded-xl border border-line p-3 hover:bg-surface-2">
                  <span className="text-xs text-ink-faint">
                    {q.surahs[r.surah - 1].name} {fmt(r.ayah)}
                  </span>
                  <p className="quran-text text-lg">{r.text}</p>
                </Link>
              </li>
            ))}
          </ul>
          {!results.length && !nameHits.length && !refMatch && <p className="text-sm text-ink-faint">لا نتائج.</p>}
        </Card>
      )}

      <Card>
        <CardTitle icon={<BookOpen size={16} />} action={<NewPlan />}>
          خطط الختمة
        </CardTitle>
        {!plans?.length && <p className="text-sm text-ink-faint">أنشئ خطة لتوزيع القراءة على أيام تختارها. يمكنك إنشاء أكثر من خطة.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {plans?.map((p) => {
            const cov = planCoverage(p, logs ?? [], q);
            const sch = planSchedule(p, today, cov.pages);
            return (
              <div key={p.id} className="rounded-2xl border border-line p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display font-bold">{p.name}</p>
                    <p className="text-xs text-ink-faint">
                      من {shortDate(p.startDate)} إلى {shortDate(sch.endDate)} · {fmt(p.targetDays)} يوماً
                    </p>
                  </div>
                  {cov.complete ? <Badge tone="gold">ختمة مكتملة</Badge> : <Badge>{pct(cov.ratio)}</Badge>}
                </div>
                <ProgressBar value={cov.ratio} className="mt-3" />
                <p className="mt-2 text-xs text-ink-soft">
                  {fmt(cov.pages)} / ٦٠٤ صفحة · {fmt(cov.ayahs)} آية · المقترح اليوم نحو {fmt(sch.dailyPages)} صفحات
                </p>
                <div className="mt-3 flex gap-2">
                  {!cov.complete && (
                    <Link to={`/quran/${cov.next.surah}?plan=${p.id}#a${cov.next.ayah}`}>
                      <Button size="sm" variant="primary">
                        تابع من {q.surahs[cov.next.surah - 1].name} {fmt(cov.next.ayah)}
                      </Button>
                    </Link>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => confirm('حذف الخطة؟ سجلات القراءة تبقى في سجلك.') && db.khatmah.delete(p.id)}
                    aria-label="حذف الخطة"
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Tabs defaultValue="surahs" dir="rtl">
        <TabsList>
          <TabsTrigger value="surahs">السور</TabsTrigger>
          <TabsTrigger value="juz">الأجزاء</TabsTrigger>
          <TabsTrigger value="pages">الصفحات</TabsTrigger>
          <TabsTrigger value="marks">العلامات والمفضلة</TabsTrigger>
        </TabsList>
        <TabsContent value="surahs" className="mt-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {q.surahs.map((s) => (
              <Link key={s.n} to={`/quran/${s.n}`} className="glass flex items-center gap-3 rounded-xl px-3 py-2.5 hover:border-accent/50">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-gold/40 font-display text-sm text-gold-ink">{fmt(s.n)}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-quran text-lg leading-tight">{s.name}</p>
                  <p className="text-[11px] text-ink-faint">
                    {s.type} · {fmt(s.ayahs)} آية
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </TabsContent>
        <TabsContent value="juz" className="mt-4">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {Array.from({ length: 30 }, (_, i) => {
              const [s, a] = juzStart(q, i + 1);
              return (
                <Link key={i} to={`/quran/${s}#a${a}`} className="glass rounded-xl p-3 text-center hover:border-accent/50">
                  <p className="font-display font-bold">الجزء {fmt(i + 1)}</p>
                  <p className="text-[11px] text-ink-faint">
                    {q.surahs[s - 1].name} {fmt(a)}
                  </p>
                </Link>
              );
            })}
          </div>
        </TabsContent>
        <TabsContent value="pages" className="mt-4">
          <form
            className="flex max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const p = Number(new FormData(e.currentTarget).get('page'));
              if (p >= 1 && p <= 604) {
                const [s, a] = pageStart(q, p);
                nav(`/quran/${s}#a${a}`);
              }
            }}
          >
            <Input name="page" type="number" min={1} max={604} placeholder="رقم الصفحة (١–٦٠٤)" />
            <Button type="submit">اذهب</Button>
          </form>
        </TabsContent>
        <TabsContent value="marks" className="mt-4">
          {!bookmarks?.length && <p className="text-sm text-ink-faint">لا علامات بعد. اضغط على رقم أي آية لإضافتها.</p>}
          <ul className="space-y-2">
            {bookmarks?.map((b) => (
              <li key={b.id} className="flex items-center justify-between rounded-xl border border-line p-3">
                <Link to={`/quran/${b.surah}#a${b.ayah}`} className="flex items-center gap-2">
                  {b.kind === 'favorite' ? <Heart size={15} className="text-red-500" /> : <Bookmark size={15} className="text-gold-ink" />}
                  سورة {q.surahs[b.surah - 1].name} — الآية {fmt(b.ayah)}
                </Link>
                <Button size="icon" variant="ghost" onClick={() => db.bookmarks.delete(b.id)} aria-label="حذف">
                  <Trash2 size={15} />
                </Button>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>

      <Card>
        <p className="text-xs leading-relaxed text-ink-faint">
          مصدر النص: Tanzil Quran Text (Uthmani, Version 1.1) — Copyright (C) 2007-2026 Tanzil Project — CC BY 3.0 — <a className="text-accent" href="https://tanzil.net" target="_blank" rel="noreferrer">tanzil.net</a>. التفسير: التفسير الميسر، مجمع الملك فهد لطباعة المصحف الشريف. التلاوات: خدمة cdn.islamic.network العامة (تلاوة مشاري العفاسي).
        </p>
      </Card>
      <Disclaimer />
    </div>
  );
}
