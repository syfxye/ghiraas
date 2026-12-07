import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Heart, PenLine, Plus, Search, Share2, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { useContent } from '@/hooks/data';
import { normalizeArabic } from '@/lib/quran';
import { Badge, Button, Card, Dialog, DialogContent, DialogTrigger, EmptyState, Field, Input, SectionHeading, Select, Textarea } from '@/components/ui';
import { Disclaimer, EvidenceDialog, ItemText, StatusBadge, useQuran } from '@/components/islamic';
import { itemPlainText, copyText, shareText } from '@/features/shared/copy';
import { cn, uid } from '@/lib/utils';
import type { PersonalDua } from '@/lib/types';

function PersonalDuaForm({ edit, cats, onDone }: { edit?: PersonalDua; cats: { id: string; title: string }[]; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(edit?.title ?? '');
  const [text, setText] = useState(edit?.text ?? '');
  const [category, setCategory] = useState(edit?.category ?? 'personal');
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v && !edit) {
          setTitle('');
          setText('');
        }
      }}
    >
      <DialogTrigger asChild>
        {edit ? (
          <Button size="icon" variant="ghost" aria-label="تعديل">
            <PenLine size={15} />
          </Button>
        ) : (
          <Button variant="primary">
            <Plus size={16} /> دعاء شخصي
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={edit ? 'تعديل الدعاء الشخصي' : 'دعاء شخصي جديد'} description="الأدعية الشخصية تظهر بعلامة واضحة أنها ليست من نصوص السنة.">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return;
            const row: PersonalDua = { id: edit?.id ?? uid(), title: title.trim() || 'دعاء شخصي', text: text.trim(), category, createdAt: edit?.createdAt ?? new Date().toISOString() };
            await db.personalDuas.put(row);
            setOpen(false);
            onDone?.();
          }}
        >
          <Field label="العنوان">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: دعاء لوالديّ" />
          </Field>
          <Field label="نص الدعاء">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} required />
          </Field>
          <Field label="التصنيف">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="personal">عام</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="primary" className="w-full">
            حفظ
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function DuasPage() {
  const { visibleItems, hadithMap, categories } = useContent();
  const q = useQuran();
  const favs = useLiveQuery(() => db.favorites.toArray(), []);
  const personal = useLiveQuery(() => db.personalDuas.orderBy('id').toArray(), []);
  const [cat, setCat] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const cats = useMemo(() => categories.filter((c) => c.group === 'dua').map((c) => ({ id: c.id.slice(4), title: c.title })), [categories]);
  const favSet = useMemo(() => new Set(favs?.map((f) => f.itemId)), [favs]);
  const duas = useMemo(() => visibleItems.filter((i) => i.duaCategories.length > 0), [visibleItems]);

  const needle = normalizeArabic(query.trim());
  const matches = (s: string) => !needle || normalizeArabic(s).includes(needle);
  const shown = duas.filter((d) => {
    if (cat === 'fav' && !favSet.has(d.id)) return false;
    if (cat !== 'all' && cat !== 'fav' && cat !== 'personal' && !d.duaCategories.includes(cat)) return false;
    if (cat === 'personal') return false;
    return matches(`${d.title} ${itemPlainText(d, q)}`);
  });
  const shownPersonal = (personal ?? []).filter((p) => (cat === 'all' || cat === 'personal' || p.category === cat) && cat !== 'fav' && matches(`${p.title} ${p.text}`));

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 1800);
  };
  const toggleFav = async (itemId: string) => {
    const f = favs?.find((x) => x.itemId === itemId);
    if (f) await db.favorites.delete(f.id);
    else await db.favorites.add({ id: uid(), itemId, createdAt: new Date().toISOString() });
  };

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow="من القرآن والسنة" title="مكتبة الأدعية">
        أدعية القرآن معروضة من نص المصحف مباشرة، وأدعية السنة مع مصدرها ودرجتها. يمكنك إضافة أدعيتك الخاصة، وتظهر مميزة بأنها ليست من نصوص السنة.
      </SectionHeading>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search size={17} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في الأدعية" className="pr-10" />
        </div>
        <PersonalDuaForm cats={cats} />
      </div>

      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[{ id: 'all', title: 'الكل' }, { id: 'fav', title: 'المفضلة' }, ...cats, { id: 'personal', title: 'أدعيتي الشخصية' }].map((c) => (
          <button
            key={c.id}
            onClick={() => setCat(c.id)}
            className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition-colors', cat === c.id ? 'border-accent bg-accent text-accent-ink' : 'border-line hover:bg-surface-2')}
          >
            {c.title}
          </button>
        ))}
      </div>

      {!shown.length && !shownPersonal.length && (
        <EmptyState title={cat === 'fav' ? 'لا أدعية في المفضلة بعد' : 'لا نتائج'}>{cat === 'fav' ? 'اضغط القلب على أي دعاء لإضافته.' : 'جرّب كلمة أخرى أو تصنيفاً آخر.'}</EmptyState>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {shown.map((d) => (
          <Card key={d.id} className="flex flex-col">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="font-display font-bold">{d.title}</h3>
              {d.quranRef ? <Badge tone="gold">من القرآن</Badge> : <Badge tone="green">من السنة</Badge>}
              {d.reviewStatus === 'disputed' && <StatusBadge status="disputed" />}
            </div>
            <ItemText item={d} className="text-xl" />
            {d.virtue && <p className="mt-2 text-sm leading-relaxed text-ink-soft">{d.virtue}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-1 pt-3">
              <Button size="sm" variant="ghost" onClick={() => void toggleFav(d.id)} aria-pressed={favSet.has(d.id)} aria-label="المفضلة">
                <Heart size={15} className={favSet.has(d.id) ? 'fill-current text-red-500' : ''} />
              </Button>
              <Button size="sm" variant="ghost" onClick={async () => flash((await copyText(itemPlainText(d, q))) ? 'نُسخ النص' : 'تعذّر النسخ')} aria-label="نسخ">
                <Copy size={15} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  const r = await shareText(d.title, itemPlainText(d, q));
                  if (r === 'copied') flash('نُسخ النص للمشاركة');
                }}
                aria-label="مشاركة"
              >
                <Share2 size={15} />
              </Button>
              <span className="ms-auto">
                <EvidenceDialog item={d} hadiths={hadithMap} />
              </span>
            </div>
          </Card>
        ))}
        {shownPersonal.map((p) => (
          <Card key={p.id} className="flex flex-col border-dashed">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="font-display font-bold">{p.title}</h3>
              <Badge tone="amber">دعاء شخصي — ليس من نصوص السنة</Badge>
            </div>
            <p className="dhikr-text text-xl whitespace-pre-wrap">{p.text}</p>
            <div className="mt-auto flex items-center gap-1 pt-3">
              <Button size="sm" variant="ghost" onClick={async () => flash((await copyText(p.text)) ? 'نُسخ النص' : 'تعذّر النسخ')} aria-label="نسخ">
                <Copy size={15} />
              </Button>
              <PersonalDuaForm edit={p} cats={cats} />
              <Button size="sm" variant="ghost" onClick={() => confirm('حذف هذا الدعاء؟') && db.personalDuas.delete(p.id)} aria-label="حذف">
                <Trash2 size={15} />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {toast && <div className="glass fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-sm shadow-lg lg:bottom-8">{toast}</div>}
      <Disclaimer />
    </div>
  );
}
