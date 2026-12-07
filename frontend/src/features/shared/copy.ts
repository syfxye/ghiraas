import type { DhikrItem } from '@/lib/types';
import type { QuranData } from '@/lib/quran';

/** Plain text of an item: authored text, or the Tanzil text for Quranic references (never re-typed). */
export function itemPlainText(item: DhikrItem, q: QuranData | null): string {
  if (item.text) return item.text;
  if (item.quranRef && q) {
    const { surah, from, to } = item.quranRef;
    const parts: string[] = [];
    for (let a = from; a <= to; a++) parts.push(`${q.text[surah - 1][a - 1]} ﴿${new Intl.NumberFormat('ar').format(a)}﴾`);
    return `${parts.join(' ')}\n[${q.surahs[surah - 1].name}: ${from === to ? from : `${from}-${to}`}]`;
  }
  return item.title;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Web Share when available, otherwise copy. Returns how it was shared. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'failed';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}
