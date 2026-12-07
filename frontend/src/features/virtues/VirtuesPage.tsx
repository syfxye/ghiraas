import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Sparkles } from 'lucide-react';
import { useContent } from '@/hooks/data';
import { normalizeArabic } from '@/lib/quran';
import { Badge, Button, Card, EmptyState, Input, SectionHeading } from '@/components/ui';
import { Disclaimer, EvidenceDialog, StatusBadge } from '@/components/islamic';
import { LogDeedDialog } from '@/features/shared/LogDeedDialog';
import { logIdFor } from '@/lib/sets';
import { cn } from '@/lib/utils';
import { isVisible } from '@/lib/content';
import type { DhikrItem } from '@/lib/types';

function Action({ item }: { item: DhikrItem }) {
  if (item.counterable) {
    const target = item.prescribedCount?.count;
    return (
      <Link to={`/tasbih?item=${logIdFor(item)}${target ? `&target=${target}` : ''}`}>
        <Button size="sm" variant="primary">
          ابدأ الذكر
        </Button>
      </Link>
    );
  }
  if (item.kind === 'quran' || item.quranRef)
    return (
      <Link to={item.quranRef ? `/quran/${item.quranRef.surah}#a${item.quranRef.from}` : '/quran'}>
        <Button size="sm" variant="primary">
          اقرأ
        </Button>
      </Link>
    );
  if (['deed', 'fast'].includes(item.kind) || ['duha', 'witr', 'qiyam', 'walk_mosque'].includes(item.id))
    return (
      <LogDeedDialog
        preselect={item.id}
        trigger={
          <Button size="sm" variant="primary">
            سجّل أنك عملته
          </Button>
        }
      />
    );
  return null;
}

export default function VirtuesPage() {
  const { visibleItems, hadithMap, categories, rules } = useContent();
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const cats = useMemo(() => categories.filter((c) => c.group === 'virtue').map((c) => ({ id: c.id.slice(7), title: c.title })), [categories]);
  const withVirtue = useMemo(() => visibleItems.filter((i) => i.virtueTags.length > 0 && i.virtue), [visibleItems]);
  const needle = normalizeArabic(query.trim());
  const shown = withVirtue.filter((i) => (cat === 'all' || i.virtueTags.includes(cat)) && (!needle || normalizeArabic(`${i.title} ${i.virtue} ${i.text ?? ''}`).includes(needle)));
  const grouped = cat === 'all' ? cats.map((c) => ({ ...c, items: shown.filter((i) => i.virtueTags.includes(c.id)) })).filter((g) => g.items.length) : [{ ...cats.find((c) => c.id === cat)!, items: shown }];

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="بالدليل والدرجة" title="موسوعة الفضائل">
        كل فضل مذكور هنا مقرون بحديثه ومصدره ودرجته. ما فيه خلاف بين أهل العلم في ثبوته معلَّم بوضوح، وما لم يكتمل التحقق منه لا يُعرض.
      </SectionHeading>
      <div className="relative">
        <Search size={17} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في الفضائل" className="pr-10" />
      </div>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[{ id: 'all', title: 'الكل' }, ...cats].map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm', cat === c.id ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-surface-2')}
          >
            {c.title}
          </button>
        ))}
      </div>
      {!shown.length && <EmptyState title="لا نتائج">جرّب كلمة أخرى.</EmptyState>}
      {grouped.map((g) => (
        <section key={g.id}>
          <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
            <Sparkles size={17} className="text-gold-ink" /> {g.title}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {g.items.map((i) => {
              const rule = rules.find((r) => r.itemId === logIdFor(i) || r.itemId === i.id);
              const h = hadithMap.get(i.hadithIds[0]);
              return (
                <Card key={i.id} className="flex flex-col">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="font-display font-bold">{i.title}</h3>
                    {i.reviewStatus === 'disputed' && <StatusBadge status="disputed" />}
                    {i.prescribedCount && <Badge tone="gold">العدد الوارد: {i.prescribedCount.count}</Badge>}
                  </div>
                  <p className="text-sm leading-relaxed text-ink-soft">{i.virtue}</p>
                  {i.conditions && <p className="mt-2 text-xs text-ink-faint">الشرط: {i.conditions}</p>}
                  {i.scholarlyDisagreement && <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-200">خلاف العلماء: {i.scholarlyDisagreement}</p>}
                  {rule?.calcNote && <p className="mt-2 text-xs text-ink-faint">طريقة الاحتساب في التطبيق: {rule.calcNote}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                    <Action item={i} />
                    {h && isVisible(h.status) && (
                      <span className="text-xs text-ink-faint">
                        {h.sourceLabel} — {h.grade}
                      </span>
                    )}
                    <span className="ms-auto">
                      <EvidenceDialog item={i} hadiths={hadithMap} />
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
      <Disclaimer />
    </div>
  );
}
