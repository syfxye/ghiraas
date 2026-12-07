/**
 * Publication gate: content may move to "published" only when its sharia data is complete.
 * The same rules are enforced server-side in the Laravel ContentPublicationGate.
 */
import type { DhikrItem, Hadith, ReviewStatus, VirtueRule } from './types';

export type Role = 'user' | 'editor' | 'reviewer' | 'admin';

export function hadithProblems(h: Partial<Hadith>): string[] {
  const p: string[] = [];
  if (!h.text?.trim()) p.push('نص الحديث مطلوب');
  if (!h.narrator?.trim()) p.push('الراوي مطلوب');
  if (!h.refs?.length || h.refs.some((r) => !r.book || !r.number || !/\d/.test(r.number))) p.push('المصدر ورقم الحديث مطلوبان');
  if (!h.grade?.trim()) p.push('درجة الحديث مطلوبة');
  if (!h.grader?.trim()) p.push('اسم من حكم على الحديث مطلوب');
  if (/ضعيف|موضوع|منكر|لا أصل/.test(h.grade ?? '')) p.push('لا يُنشر الحديث الضعيف أو الموضوع في نظام الفضائل');
  if (h.status === 'disputed' && !h.disagreement?.trim()) p.push('الحديث المختلف فيه يجب أن يُبيَّن فيه الخلاف');
  return p;
}

export function itemProblems(it: Partial<DhikrItem>, hadiths: Map<string, Hadith>): string[] {
  const p: string[] = [];
  if (!it.title?.trim()) p.push('العنوان مطلوب');
  if (!it.text?.trim() && !it.quranRef && !['deed', 'prayer', 'fast', 'quran'].includes(it.kind ?? '')) p.push('النص أو المرجع القرآني مطلوب');
  if (it.virtue?.trim() && !(it.hadithIds?.length || it.quranRef)) p.push('لا يُذكر فضل دون دليل');
  for (const id of it.hadithIds ?? []) {
    const h = hadiths.get(id);
    if (!h) p.push(`الحديث ${id} غير موجود`);
    else if (!['published', 'verified', 'disputed'].includes(h.status)) p.push(`الحديث «${h.sourceLabel}» لم يُعتمد بعد`);
  }
  return p;
}

export function ruleProblems(r: Partial<VirtueRule>, hadiths: Map<string, Hadith>): string[] {
  const p: string[] = [];
  const h = r.hadithId ? hadiths.get(r.hadithId) : undefined;
  if (!h) p.push('قاعدة الأجر يجب أن ترتبط بحديث');
  else if (!['published', 'verified', 'disputed'].includes(h.status)) p.push('الحديث المرتبط لم يُعتمد بعد');
  if (r.rewardQuantity != null && r.rewardQuantity > 0 && !h) p.push('لا يُسمح بعدد للأجر دون نص');
  if (r.ruleType === 'per_group' && !r.groupSize) p.push('حجم المجموعة مطلوب');
  if (r.ruleType?.includes('threshold') && !r.threshold) p.push('الحد المطلوب مفقود');
  if (!r.calcNote?.trim()) p.push('بيان طريقة الحساب مطلوب');
  return p;
}

const transitions: Record<Role, Partial<Record<ReviewStatus, ReviewStatus[]>>> = {
  user: {},
  editor: { draft: ['pending_review'], rejected: ['draft'] },
  reviewer: { pending_review: ['verified', 'rejected', 'disputed'], verified: ['published', 'rejected'], disputed: ['published', 'rejected'] },
  admin: {
    draft: ['pending_review'],
    pending_review: ['verified', 'rejected', 'disputed'],
    verified: ['published', 'rejected'],
    disputed: ['published', 'rejected', 'pending_review'],
    published: ['pending_review'],
    rejected: ['draft'],
  },
};

export function allowedTransitions(role: Role, from: ReviewStatus): ReviewStatus[] {
  return transitions[role][from] ?? [];
}

export function canEditContent(role: Role) {
  return role === 'editor' || role === 'admin';
}

export const statusLabel: Record<ReviewStatus, string> = {
  draft: 'مسودة',
  pending_review: 'بانتظار المراجعة',
  verified: 'تم التحقق',
  rejected: 'مرفوض',
  published: 'منشور',
  disputed: 'منشور مع بيان الخلاف',
};
