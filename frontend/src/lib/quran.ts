import { asset } from './utils';
import { countLetters } from './letters';

export interface SurahMeta {
  n: number;
  name: string;
  en: string;
  ayahs: number;
  type: string;
}

export interface QuranData {
  surahs: SurahMeta[];
  /** text[surah-1][ayah-1] — verbatim Tanzil Uthmani text */
  text: string[][];
  /** global ayah index → page / juz */
  page: number[];
  juz: number[];
  /** offset of the first ayah of each surah in the global index */
  offset: number[];
  letters: number[][];
  license: string;
  basmala: string;
  /** whether the surah opens with the basmala header (all except at-Tawba) */
  hasBasmala: boolean[];
}

let cache: Promise<QuranData> | null = null;

export function parseTanzil(raw: string) {
  const lines = raw.split(/\r?\n/);
  const text: string[][] = [];
  const license: string[] = [];
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith('#')) {
      license.push(line.replace(/^#\s?/, ''));
      continue;
    }
    const [s, a, ...rest] = line.split('|');
    const si = Number(s) - 1;
    (text[si] ??= [])[Number(a) - 1] = rest.join('|');
  }
  // The Tanzil file prefixes ayah 1 of every surah (except al-Fatiha and at-Tawba) with the basmala.
  // The file itself is kept verbatim; for display and counting we separate that prefix into a header,
  // as Tanzil's own reader does. The basmala is an ayah only in al-Fatiha (Hafs count).
  const basmala = text[0]?.[0] ?? '';
  const hasBasmala: boolean[] = [];
  const display = text.map((s, i) => {
    const pre = i > 0 && s[0]?.startsWith(basmala + ' ');
    hasBasmala.push(i === 0 || !!pre);
    return pre ? [s[0].slice(basmala.length + 1), ...s.slice(1)] : s;
  });
  return { text: display, raw: text, basmala, hasBasmala, license: license.join('\n').trim() };
}

export function loadQuran(): Promise<QuranData> {
  cache ??= (async () => {
    const [raw, meta] = await Promise.all([
      fetch(asset('quran/quran-uthmani.txt')).then((r) => r.text()),
      fetch(asset('quran/meta.json')).then((r) => r.json()),
    ]);
    const { text, license, basmala, hasBasmala } = parseTanzil(raw);
    const offset: number[] = [];
    let acc = 0;
    for (const s of text) {
      offset.push(acc);
      acc += s.length;
    }
    return {
      surahs: meta.surahs,
      text,
      page: meta.page,
      juz: meta.juz,
      offset,
      letters: text.map((s) => s.map(countLetters)),
      license,
      basmala,
      hasBasmala,
    } satisfies QuranData;
  })();
  return cache;
}

let tafsirCache: Promise<string[]> | null = null;
export function loadTafsir(): Promise<string[]> {
  tafsirCache ??= fetch(asset('quran/tafsir-muyassar.json'))
    .then((r) => r.json())
    .then((j) => j.text as string[]);
  return tafsirCache;
}

export function globalIndex(q: QuranData, surah: number, ayah: number) {
  return q.offset[surah - 1] + ayah - 1;
}

export function rangeStats(q: QuranData, surah: number, from: number, to: number) {
  let letters = 0;
  const pages = new Set<number>();
  for (let a = from; a <= to; a++) {
    letters += q.letters[surah - 1][a - 1];
    pages.add(q.page[globalIndex(q, surah, a)]);
  }
  return { letters, ayahs: to - from + 1, pages: [...pages].sort((a, b) => a - b) };
}

/** first [surah, ayah] of a page */
export function pageStart(q: QuranData, page: number): [number, number] {
  const idx = q.page.indexOf(page);
  let s = 0;
  while (s + 1 < q.offset.length && q.offset[s + 1] <= idx) s++;
  return [s + 1, idx - q.offset[s] + 1];
}

export function juzStart(q: QuranData, juz: number): [number, number] {
  const idx = q.juz.indexOf(juz);
  let s = 0;
  while (s + 1 < q.offset.length && q.offset[s + 1] <= idx) s++;
  return [s + 1, idx - q.offset[s] + 1];
}

const strip = (s: string) =>
  s
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[ٱآأإ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');

export function normalizeArabic(s: string) {
  return strip(s);
}

export interface SearchHit {
  surah: number;
  ayah: number;
  text: string;
}

export function searchQuran(q: QuranData, query: string, limit = 60): SearchHit[] {
  const needle = strip(query.trim());
  if (needle.length < 2) return [];
  const hits: SearchHit[] = [];
  for (let s = 0; s < q.text.length; s++) {
    for (let a = 0; a < q.text[s].length; a++) {
      if (strip(q.text[s][a]).includes(needle)) {
        hits.push({ surah: s + 1, ayah: a + 1, text: q.text[s][a] });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}

export const arabicAyahNumber = (n: number) => new Intl.NumberFormat('ar').format(n);
