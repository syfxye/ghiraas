import { db } from '@/lib/db';
import { markEdited } from '@/lib/content';
import { allowedTransitions, hadithProblems, itemProblems, ruleProblems, type Role } from '@/lib/publication';
import type { DhikrItem, Hadith, ReviewStatus, VirtueRule } from '@/lib/types';
import { uid } from '@/lib/utils';

export type Entity = 'item' | 'hadith' | 'rule';
type Row = DhikrItem | Hadith | VirtueRule;

export const statusOf = (e: Entity, r: Row): ReviewStatus => (e === 'item' ? (r as DhikrItem).reviewStatus : (r as Hadith | VirtueRule).status);

export function problemsOf(e: Entity, r: Row, hadiths: Map<string, Hadith>) {
  return e === 'hadith' ? hadithProblems(r as Hadith) : e === 'item' ? itemProblems(r as DhikrItem, hadiths) : ruleProblems(r as VirtueRule, hadiths);
}

const table = (e: Entity) => (e === 'item' ? db.items : e === 'hadith' ? db.hadiths : db.rules);

async function audit(actor: string, role: Role, action: string, entity: Entity, entityId: string, before?: unknown, after?: unknown) {
  await db.audit.add({ id: uid(), at: new Date().toISOString(), actor, role, action, entity, entityId, before, after });
}

/**
 * Status transition guarded by role and by the publication gate: content cannot become
 * verified/published (or disputed) while required sharia fields are missing.
 */
export async function transition(e: Entity, row: Row, to: ReviewStatus, ctx: { role: Role; actor: string; note: string; hadiths: Map<string, Hadith> }) {
  const from = statusOf(e, row);
  if (!allowedTransitions(ctx.role, from).includes(to)) throw new Error('هذا الانتقال غير مسموح لدورك.');
  if (['verified', 'published', 'disputed'].includes(to)) {
    const probe = e === 'item' ? { ...row, reviewStatus: to } : { ...row, status: to };
    const p = problemsOf(e, probe as Row, ctx.hadiths);
    if (p.length) throw new Error('بوابة النشر: ' + p.join('، '));
  }
  if (to === 'rejected' && !ctx.note.trim()) throw new Error('سبب الرفض مطلوب.');
  const patch = e === 'item' ? { reviewStatus: to } : { status: to };
  await db.transaction('rw', [table(e), db.reviews, db.audit, db.meta], async () => {
    await (table(e) as typeof db.items).update(row.id, patch as Partial<DhikrItem>);
    await db.reviews.add({ id: uid(), entity: e, entityId: row.id, fromStatus: from, toStatus: to, reviewer: ctx.actor, note: ctx.note, at: new Date().toISOString() });
    await audit(ctx.actor, ctx.role, `status:${from}->${to}`, e, row.id, { status: from }, { status: to });
    await markEdited(row.id);
  });
}

/** Save edits. Editing content that is live sends it back to review (editors cannot change published text silently). */
export async function saveRow(e: Entity, before: Row | null, after: Row, ctx: { role: Role; actor: string }) {
  let next = after;
  const st = statusOf(e, after);
  if (before && ctx.role !== 'admin' && ['published', 'verified', 'disputed'].includes(st)) {
    next = (e === 'item' ? { ...after, reviewStatus: 'pending_review' } : { ...after, status: 'pending_review' }) as Row;
  }
  await db.transaction('rw', [table(e), db.audit, db.meta], async () => {
    await (table(e) as typeof db.items).put(next as DhikrItem);
    await audit(ctx.actor, ctx.role, before ? 'edit' : 'create', e, next.id, before ?? undefined, next);
    await markEdited(next.id);
  });
  return next;
}
