import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardCheck, FilePlus2, History, Megaphone, Search, ShieldAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { useContent } from '@/hooks/data';
import { useSettings } from '@/store/settings';
import { allowedTransitions, canEditContent, statusLabel, type Role } from '@/lib/publication';
import { normalizeArabic } from '@/lib/quran';
import { Badge, Button, Card, CardTitle, Dialog, DialogContent, EmptyState, Field, Input, SectionHeading, Select, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@/components/ui';
import { StatusBadge } from '@/components/islamic';
import { problemsOf, saveRow, statusOf, transition, type Entity } from './admin';
import type { DhikrItem, Hadith, ReviewStatus, VirtueRule } from '@/lib/types';
import { fmt } from '@/lib/utils';

type Row = DhikrItem | Hadith | VirtueRule;
const ENTITY_LABEL: Record<Entity, string> = { item: 'ذكر/عمل', hadith: 'حديث', rule: 'قاعدة فضل' };
const STATUSES: ReviewStatus[] = ['draft', 'pending_review', 'verified', 'disputed', 'published', 'rejected'];

const titleOf = (e: Entity, r: Row) => (e === 'item' ? (r as DhikrItem).title : e === 'hadith' ? `${(r as Hadith).sourceLabel} — ${(r as Hadith).text.slice(0, 60)}…` : `${(r as VirtueRule).id} (${(r as VirtueRule).itemId})`);

function newHadith(): Hadith {
  return { id: 'h_' + Date.now().toString(36), text: '', narrator: '', refs: [{ book: 'bukhari', number: '' }], sourceLabel: '', sourceUrl: '', grade: '', grader: '', disagreement: null, excerpt: false, status: 'draft', verificationDate: new Date().toISOString().slice(0, 10), reviewedBy: '' };
}
function newItem(): DhikrItem {
  return { id: 'i_' + Date.now().toString(36), kind: 'dhikr', title: '', text: '', category: 'dhikr', counterable: true, meaning: null, virtue: null, hadithIds: [], prescribedCount: null, prescribedTime: null, conditions: null, virtueTags: [], duaCategories: [], reviewStatus: 'draft', scholarlyDisagreement: null, verificationDate: new Date().toISOString().slice(0, 10) };
}

function Editor({ entity, row, onClose }: { entity: Entity; row: Row; onClose: () => void }) {
  const { hadithMap, itemMap, books } = useContent();
  const settings = useSettings();
  const role = settings.role as Role;
  const actor = settings.account?.email ?? `local-${role}`;
  const editable = canEditContent(role) && entity !== 'rule';
  const [draft, setDraft] = useState<Row>(row);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const status = statusOf(entity, draft);
  const problems = problemsOf(entity, draft, hadithMap);
  const isNew = entity === 'hadith' ? !hadithMap.has(row.id) : entity === 'item' ? !itemMap.has(row.id) : false;
  const set = (p: Partial<Row>) => setDraft({ ...draft, ...p } as Row);
  const h = draft as Hadith;
  const it = draft as DhikrItem;
  const history = useLiveQuery(() => db.reviews.where('entityId').equals(row.id).reverse().sortBy('at'), [row.id]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setErr(null);
    setOk(null);
    try {
      await fn();
      setOk(msg);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status} />
        <Badge>{ENTITY_LABEL[entity]}</Badge>
        <code className="text-xs text-ink-faint" dir="ltr">
          {row.id}
        </code>
      </div>

      {entity === 'hadith' && (
        <div className="grid gap-3">
          <Field label="نص الحديث">
            <Textarea rows={4} value={h.text} onChange={(e) => set({ text: e.target.value })} disabled={!editable} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="الراوي">
              <Input value={h.narrator} onChange={(e) => set({ narrator: e.target.value })} disabled={!editable} />
            </Field>
            <Field label="المصدر ورقم الحديث">
              <div className="flex gap-2">
                <Select value={h.refs[0]?.book ?? ''} onChange={(e) => set({ refs: [{ book: e.target.value, number: h.refs[0]?.number ?? '' }, ...h.refs.slice(1)] })} disabled={!editable}>
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                <Input
                  dir="ltr"
                  className="w-28"
                  value={h.refs[0]?.number ?? ''}
                  onChange={(e) => {
                    const refs = [{ book: h.refs[0]?.book ?? 'bukhari', number: e.target.value }, ...h.refs.slice(1)];
                    const label = refs.map((r) => `${books.find((b) => b.id === r.book)?.name ?? r.book} (${r.number})`).join('، ');
                    set({ refs, sourceLabel: label });
                  }}
                  disabled={!editable}
                  aria-label="رقم الحديث"
                />
              </div>
            </Field>
            <Field label="الدرجة">
              <Input value={h.grade} onChange={(e) => set({ grade: e.target.value })} disabled={!editable} />
            </Field>
            <Field label="من حكم عليه">
              <Input value={h.grader} onChange={(e) => set({ grader: e.target.value })} disabled={!editable} />
            </Field>
          </div>
          <Field label="بيان الخلاف (إن وُجد)">
            <Textarea rows={2} value={h.disagreement ?? ''} onChange={(e) => set({ disagreement: e.target.value || null })} disabled={!editable} />
          </Field>
        </div>
      )}

      {entity === 'item' && (
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="العنوان">
              <Input value={it.title} onChange={(e) => set({ title: e.target.value })} disabled={!editable} />
            </Field>
            <Field label="النوع">
              <Select value={it.kind} onChange={(e) => set({ kind: e.target.value as DhikrItem['kind'] })} disabled={!editable}>
                {['dhikr', 'dua', 'deed', 'prayer', 'fast'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </Select>
            </Field>
          </div>
          {it.quranRef ? (
            <p className="rounded-lg bg-surface-2 p-2 text-xs text-ink-soft">
              نص قرآني يُعرض من ملف Tanzil: سورة {it.quranRef.surah}، الآيات {it.quranRef.from}–{it.quranRef.to} (لا يُحرَّر يدوياً).
            </p>
          ) : (
            <Field label="النص">
              <Textarea rows={3} value={it.text ?? ''} onChange={(e) => set({ text: e.target.value })} disabled={!editable} />
            </Field>
          )}
          <Field label="المعنى">
            <Textarea rows={2} value={it.meaning ?? ''} onChange={(e) => set({ meaning: e.target.value || null })} disabled={!editable} />
          </Field>
          <Field label="الفضل (لا يُكتب إلا بدليل)">
            <Textarea rows={2} value={it.virtue ?? ''} onChange={(e) => set({ virtue: e.target.value || null })} disabled={!editable} />
          </Field>
          <Field label="معرّفات الأحاديث (مفصولة بفاصلة)" hint="يجب أن تكون الأحاديث معتمدة قبل النشر">
            <Input dir="ltr" value={it.hadithIds.join(', ')} onChange={(e) => set({ hadithIds: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} disabled={!editable} />
          </Field>
        </div>
      )}

      {entity === 'rule' && (
        <div className="space-y-1 rounded-xl bg-surface-2 p-3 text-sm">
          {Object.entries(draft as VirtueRule)
            .filter(([k]) => !['status', 'id'].includes(k))
            .map(([k, v]) => (
              <p key={k}>
                <span className="text-ink-faint" dir="ltr">
                  {k}:
                </span>{' '}
                {v == null ? '—' : String(v)}
              </p>
            ))}
          <p className="pt-2 text-xs text-ink-faint">قواعد الأجر تُعدَّل عبر ملف virtue_rules.json وتمر بالمراجعة؛ هنا تُدار حالتها فقط.</p>
        </div>
      )}

      {problems.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          <p className="mb-1 flex items-center gap-1 font-bold">
            <ShieldAlert size={13} /> بوابة النشر — لا يمكن الاعتماد قبل:
          </p>
          <ul className="list-disc pr-4">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}

      {editable && (
        <Button variant="primary" onClick={() => void act(async () => setDraft(await saveRow(entity, isNew ? null : row, draft, { role, actor })), 'حُفظت التعديلات وسُجّلت في سجل التدقيق.')}>
          حفظ التعديلات
        </Button>
      )}

      <section className="space-y-2 rounded-xl border border-line p-3">
        <h4 className="text-sm font-bold">المراجعة وتغيير الحالة</h4>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة المراجع (مطلوبة عند الرفض)" />
        <div className="flex flex-wrap gap-2">
          {allowedTransitions(role, status).map((to) => (
            <Button
              key={to}
              size="sm"
              variant={to === 'rejected' ? 'danger' : to === 'published' ? 'primary' : 'soft'}
              onClick={() =>
                void act(async () => {
                  await transition(entity, draft, to, { role, actor, note, hadiths: hadithMap });
                  setDraft((d) => (entity === 'item' ? { ...d, reviewStatus: to } : { ...d, status: to }) as Row);
                  setNote('');
                }, `نُقل إلى «${statusLabel[to]}».`)
              }
            >
              ← {statusLabel[to]}
            </Button>
          ))}
          {!allowedTransitions(role, status).length && <p className="text-xs text-ink-faint">لا انتقالات متاحة لدورك من هذه الحالة.</p>}
        </div>
      </section>

      {err && <p className="text-sm text-red-600">{err}</p>}
      {ok && <p className="text-sm text-accent">{ok}</p>}

      {!!history?.length && (
        <section>
          <h4 className="mb-1 text-sm font-bold">سجل المراجعات</h4>
          <ul className="space-y-1 text-xs text-ink-soft">
            {history.map((r) => (
              <li key={r.id}>
                {new Date(r.at).toLocaleString('ar')} — {r.reviewer}: {statusLabel[r.fromStatus]} ← {statusLabel[r.toStatus]} {r.note && `(${r.note})`}
              </li>
            ))}
          </ul>
        </section>
      )}
      <Button variant="ghost" onClick={onClose}>
        إغلاق
      </Button>
    </div>
  );
}

function EntityList({ entity, rows }: { entity: Entity; rows: Row[] }) {
  const [q, setQ] = useState('');
  const [st, setSt] = useState<'all' | ReviewStatus>('all');
  const [open, setOpen] = useState<Row | null>(null);
  const needle = normalizeArabic(q.trim());
  const shown = rows.filter((r) => (st === 'all' || statusOf(entity, r) === st) && (!needle || normalizeArabic(JSON.stringify(r)).includes(needle))).slice(0, 200);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search size={16} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث" className="pr-9" />
        </div>
        <Select value={st} onChange={(e) => setSt(e.target.value as typeof st)} className="w-48">
          <option value="all">كل الحالات</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel[s]} ({fmt(rows.filter((r) => statusOf(entity, r) === s).length)})
            </option>
          ))}
        </Select>
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {shown.map((r) => (
          <li key={r.id}>
            <button onClick={() => setOpen(r)} className="flex w-full items-center gap-3 px-3 py-2.5 text-right text-sm hover:bg-surface-2">
              <span className="min-w-0 flex-1 truncate">{titleOf(entity, r)}</span>
              <StatusBadge status={statusOf(entity, r)} />
            </button>
          </li>
        ))}
        {!shown.length && <li className="p-4 text-sm text-ink-faint">لا نتائج.</li>}
      </ul>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        {open && (
          <DialogContent title={`${ENTITY_LABEL[entity]}: ${titleOf(entity, open).slice(0, 50)}`} wide>
            <Editor key={open.id} entity={entity} row={open} onClose={() => setOpen(null)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

export default function AdminPage() {
  const settings = useSettings();
  const role = settings.role as Role;
  const { items, hadiths, rules } = useContent();
  const audit = useLiveQuery(() => db.audit.orderBy('at').reverse().limit(300).toArray(), []);
  const announcement = useLiveQuery(() => db.meta.get('announcement'), []);
  const [creating, setCreating] = useState<{ entity: Entity; row: Row } | null>(null);
  const [annText, setAnnText] = useState('');

  const queue = useMemo(
    () => [
      ...hadiths.filter((h) => h.status === 'pending_review' || h.status === 'draft').map((r) => ({ entity: 'hadith' as const, r })),
      ...items.filter((i) => i.reviewStatus === 'pending_review' || i.reviewStatus === 'draft').map((r) => ({ entity: 'item' as const, r })),
      ...rules.filter((x) => x.status === 'pending_review' || x.status === 'draft').map((r) => ({ entity: 'rule' as const, r })),
    ],
    [hadiths, items, rules],
  );
  const [openQ, setOpenQ] = useState<{ entity: Entity; r: Row } | null>(null);

  if (role === 'user')
    return (
      <EmptyState icon={<ShieldAlert />} title="لوحة الإدارة للمحررين والمراجعين">
        لا تملك صلاحية الوصول. تُمنح الأدوار من الخادم لحسابات فريق المحتوى.
      </EmptyState>
    );

  return (
    <div className="space-y-5">
      <SectionHeading eyebrow={`دورك: ${role === 'admin' ? 'مدير' : role === 'reviewer' ? 'مراجع شرعي' : 'محرر محتوى'}`} title="إدارة المحتوى الشرعي">
        كل محتوى يمر بالمراحل: مسودة ← بانتظار المراجعة ← تم التحقق ← منشور. لا يُنشر حديث بلا مصدر ورقم ودرجة ومن حكم عليه، ولا يُنشر حديث ضعيف في نظام الفضائل. كل تغيير يُسجَّل في سجل التدقيق.
      </SectionHeading>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['بانتظار المراجعة', queue.length],
          ['أحاديث منشورة', hadiths.filter((h) => ['published', 'verified', 'disputed'].includes(h.status)).length],
          ['أذكار وأعمال منشورة', items.filter((i) => ['published', 'verified', 'disputed'].includes(i.reviewStatus)).length],
          ['قواعد فضل فعالة', rules.filter((r) => ['published', 'verified', 'disputed'].includes(r.status)).length],
        ].map(([l, v]) => (
          <Card key={String(l)} className="p-4">
            <p className="text-xs text-ink-soft">{l}</p>
            <p className="font-display text-2xl font-bold tabular-nums">{fmt(Number(v))}</p>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="queue" dir="rtl">
        <TabsList className="no-scrollbar overflow-x-auto">
          <TabsTrigger value="queue">قائمة المراجعة</TabsTrigger>
          <TabsTrigger value="hadith">الأحاديث</TabsTrigger>
          <TabsTrigger value="item">الأذكار والأعمال</TabsTrigger>
          <TabsTrigger value="rule">قواعد الفضل</TabsTrigger>
          <TabsTrigger value="audit">سجل التدقيق</TabsTrigger>
          {role === 'admin' && <TabsTrigger value="notify">إشعار عام</TabsTrigger>}
        </TabsList>

        <TabsContent value="queue" className="mt-4">
          <Card>
            <CardTitle icon={<ClipboardCheck size={16} />}>محتوى ينتظر المراجعة ({fmt(queue.length)})</CardTitle>
            <p className="mb-3 text-xs text-ink-faint">هذا المحتوى مخفي عن المستخدمين حتى يعتمده مراجع شرعي.</p>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {queue.map(({ entity, r }) => (
                <li key={entity + r.id}>
                  <button onClick={() => setOpenQ({ entity, r })} className="flex w-full items-center gap-3 px-3 py-2.5 text-right text-sm hover:bg-surface-2">
                    <Badge>{ENTITY_LABEL[entity]}</Badge>
                    <span className="min-w-0 flex-1 truncate">{titleOf(entity, r)}</span>
                    <StatusBadge status={statusOf(entity, r)} />
                  </button>
                </li>
              ))}
              {!queue.length && <li className="p-4 text-sm text-ink-faint">لا شيء ينتظر المراجعة.</li>}
            </ul>
          </Card>
        </TabsContent>
        <TabsContent value="hadith" className="mt-4 space-y-3">
          {canEditContent(role) && (
            <Button onClick={() => setCreating({ entity: 'hadith', row: newHadith() })}>
              <FilePlus2 size={15} /> حديث جديد
            </Button>
          )}
          <EntityList entity="hadith" rows={hadiths} />
        </TabsContent>
        <TabsContent value="item" className="mt-4 space-y-3">
          {canEditContent(role) && (
            <Button onClick={() => setCreating({ entity: 'item', row: newItem() })}>
              <FilePlus2 size={15} /> ذكر أو عمل جديد
            </Button>
          )}
          <EntityList entity="item" rows={items} />
        </TabsContent>
        <TabsContent value="rule" className="mt-4">
          <EntityList entity="rule" rows={rules} />
        </TabsContent>
        <TabsContent value="audit" className="mt-4">
          <Card>
            <CardTitle icon={<History size={16} />}>سجل التدقيق</CardTitle>
            {!audit?.length && <p className="text-sm text-ink-faint">لا تغييرات مسجلة بعد.</p>}
            <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto text-sm">
              {audit?.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="text-xs text-ink-faint">{new Date(a.at).toLocaleString('ar')}</span>
                  <Badge>{a.role}</Badge>
                  <span>{a.actor}</span>
                  <code className="text-xs" dir="ltr">
                    {a.action}
                  </code>
                  <span className="text-ink-soft">
                    {ENTITY_LABEL[a.entity as Entity] ?? a.entity} {a.entityId}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </TabsContent>
        {role === 'admin' && (
          <TabsContent value="notify" className="mt-4">
            <Card>
              <CardTitle icon={<Megaphone size={16} />}>إشعار عام</CardTitle>
              <p className="mb-3 text-xs text-ink-faint">رسالة هادئة تظهر في أعلى لوحة التحكم (محلياً هنا، وعبر الخادم لجميع المستخدمين عند ربطه).</p>
              {announcement?.value ? (
                <div className="mb-3 flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-sm">
                  <span className="flex-1">{String((announcement.value as { text: string }).text)}</span>
                  <Button size="sm" variant="ghost" onClick={() => db.meta.delete('announcement')}>
                    إزالة
                  </Button>
                </div>
              ) : null}
              <Field label="نص الإشعار">
                <Textarea rows={2} value={annText} onChange={(e) => setAnnText(e.target.value)} maxLength={200} />
              </Field>
              <Button
                className="mt-3"
                variant="primary"
                disabled={!annText.trim()}
                onClick={async () => {
                  const value = { id: Date.now().toString(36), text: annText.trim(), at: new Date().toISOString() };
                  await db.meta.put({ key: 'announcement', value });
                  await db.audit.add({ id: crypto.randomUUID?.() ?? value.id, at: value.at, actor: settings.account?.email ?? `local-${role}`, role, action: 'announce', entity: 'announcement', entityId: value.id, after: value });
                  setAnnText('');
                }}
              >
                نشر الإشعار
              </Button>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <Dialog open={!!creating} onOpenChange={(v) => !v && setCreating(null)}>
        {creating && (
          <DialogContent title={`${ENTITY_LABEL[creating.entity]} جديد`} description="يُحفظ مسودةً ثم يُرسل للمراجعة." wide>
            <Editor entity={creating.entity} row={creating.row} onClose={() => setCreating(null)} />
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={!!openQ} onOpenChange={(v) => !v && setOpenQ(null)}>
        {openQ && (
          <DialogContent title={titleOf(openQ.entity, openQ.r).slice(0, 60)} wide>
            <Editor key={openQ.r.id} entity={openQ.entity} row={openQ.r} onClose={() => setOpenQ(null)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
