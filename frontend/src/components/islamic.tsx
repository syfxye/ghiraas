import { useEffect, useState } from 'react';
import { BookOpen, ExternalLink, Info, Scale, ShieldCheck } from 'lucide-react';
import { Badge, Dialog, DialogContent, DialogTrigger } from './ui';
import { loadQuran, type QuranData } from '@/lib/quran';
import { fmt } from '@/lib/utils';
import { cn } from '@/lib/utils';
import type { DhikrItem, Hadith, QuranRef, ReviewStatus } from '@/lib/types';

export const DISCLAIMER =
  'الأرقام المعروضة سجل لأعمالك التي أبلغت عن أدائها، والفضائل مستندة إلى النصوص الشرعية، أما القبول والأجر الفعلي فمن علم الله وفضله.';

export function Disclaimer({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <p className={cn('flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/5 px-3 py-2 text-xs leading-relaxed text-ink-soft', className)}>
      <Info size={14} className="mt-0.5 shrink-0 text-gold-ink" />
      <span>{compact ? 'سجلٌّ لما أبلغت عنه؛ والقبول والأجر عند الله.' : DISCLAIMER}</span>
    </p>
  );
}

export function StatusBadge({ status }: { status: ReviewStatus }) {
  if (status === 'disputed')
    return (
      <Badge tone="amber">
        <Scale size={12} /> مختلف في ثبوته
      </Badge>
    );
  if (status === 'published' || status === 'verified')
    return (
      <Badge tone="green">
        <ShieldCheck size={12} /> موثّق
      </Badge>
    );
  return <Badge tone="red">غير منشور</Badge>;
}

export function HadithCard({ hadith, compact }: { hadith: Hadith; compact?: boolean }) {
  return (
    <article className="rounded-2xl border border-line bg-surface-2 p-4">
      <p className={cn('font-naskh text-ink leading-[2.1]', compact ? 'text-base' : 'text-lg')}>{hadith.text}</p>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-xs text-ink-soft sm:grid-cols-2">
        <div>
          <dt className="inline text-ink-faint">الراوي: </dt>
          <dd className="inline">{hadith.narrator}</dd>
        </div>
        <div>
          <dt className="inline text-ink-faint">المصدر: </dt>
          <dd className="inline">{hadith.sourceLabel}</dd>
        </div>
        <div>
          <dt className="inline text-ink-faint">الدرجة: </dt>
          <dd className="inline font-medium text-ink">{hadith.grade}</dd>
        </div>
        <div>
          <dt className="inline text-ink-faint">الحكم: </dt>
          <dd className="inline">{hadith.grader}</dd>
        </div>
      </dl>
      {hadith.excerpt && <p className="mt-2 text-xs text-ink-faint">طرفٌ من الحديث.</p>}
      {hadith.disagreement && (
        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs leading-relaxed text-ink-soft">
          <span className="font-bold text-amber-700 dark:text-amber-300">بيان الخلاف: </span>
          {hadith.disagreement}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusBadge status={hadith.status} />
        <a href={hadith.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
          تحقّق في الموسوعة الحديثية (الدرر السنية) <ExternalLink size={12} />
        </a>
      </div>
    </article>
  );
}

let quranPromise: Promise<QuranData> | null = null;
export function useQuran() {
  const [q, setQ] = useState<QuranData | null>(null);
  useEffect(() => {
    let alive = true;
    (quranPromise ??= loadQuran()).then((d) => alive && setQ(d)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return q;
}

/** Renders Quranic text strictly from the Tanzil file — never from authored strings. */
export function QuranText({ refq, className, withHeader = true }: { refq: QuranRef; className?: string; withHeader?: boolean }) {
  const q = useQuran();
  if (!q) return <div className="h-16 animate-pulse rounded-xl bg-surface-2" />;
  const s = q.surahs[refq.surah - 1];
  const ayat = [];
  for (let a = refq.from; a <= refq.to; a++) ayat.push({ n: a, t: q.text[refq.surah - 1][a - 1] });
  return (
    <div className={className}>
      {withHeader && (
        <p className="mb-1 text-xs text-ink-faint">
          سورة {s.name} — {refq.from === refq.to ? `الآية ${fmt(refq.from)}` : `الآيات ${fmt(refq.from)}–${fmt(refq.to)}`}
        </p>
      )}
      <p className="quran-text text-[1.55em] text-ink" dir="rtl">
        {refq.from === 1 && q.hasBasmala[refq.surah - 1] && refq.surah !== 1 && refq.to - refq.from > 1 && (
          <span className="mb-1 block text-center text-[0.85em] text-ink-soft">{q.basmala}</span>
        )}
        {ayat.map((a) => (
          <span key={a.n}>
            {a.t}
            <span className="ayah-num">{new Intl.NumberFormat('ar').format(a.n)}</span>{' '}
          </span>
        ))}
      </p>
    </div>
  );
}

export function ItemText({ item, className }: { item: DhikrItem; className?: string }) {
  if (item.text) return <p className={cn('dhikr-text text-ink', className)}>{item.text}</p>;
  if (item.quranRef) return <QuranText refq={item.quranRef} className={className} />;
  return null;
}

export function EvidenceDialog({ item, hadiths, trigger }: { item: DhikrItem; hadiths: Map<string, Hadith>; trigger?: React.ReactNode }) {
  const list = item.hadithIds.map((id) => hadiths.get(id)).filter((h): h is Hadith => !!h && h.status !== 'pending_review' && h.status !== 'draft' && h.status !== 'rejected');
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <button className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
            <BookOpen size={13} /> الدليل والمصدر
          </button>
        )}
      </DialogTrigger>
      <DialogContent title={item.title} description="الفضل الوارد ودليله من السنة مع درجة الحديث" wide>
        <div className="space-y-4">
          {item.quranRef && item.text && <QuranText refq={item.quranRef} />}
          {item.meaning && (
            <section>
              <h4 className="mb-1 text-sm font-bold text-ink">المعنى</h4>
              <p className="text-sm leading-relaxed text-ink-soft">{item.meaning}</p>
            </section>
          )}
          {item.virtue && (
            <section>
              <h4 className="mb-1 text-sm font-bold text-ink">الفضل</h4>
              <p className="text-sm leading-relaxed text-ink-soft">{item.virtue}</p>
            </section>
          )}
          {item.conditions && (
            <section>
              <h4 className="mb-1 text-sm font-bold text-ink">شروط الفضل</h4>
              <p className="text-sm leading-relaxed text-ink-soft">{item.conditions}</p>
            </section>
          )}
          {list.length ? list.map((h) => <HadithCard key={h.id} hadith={h} />) : <p className="text-sm text-ink-faint">لا يُذكر لهذا العمل فضلٌ خاص في المكتبة حتى الآن.</p>}
          <Disclaimer />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CountKind({ item, target }: { item?: DhikrItem; target: number | null }) {
  if (!target) return <Badge tone="neutral">جلسة مفتوحة</Badge>;
  if (item?.prescribedCount && item.prescribedCount.count === target) return <Badge tone="gold">عدد مأثور</Badge>;
  return <Badge tone="neutral">هدف شخصي</Badge>;
}
