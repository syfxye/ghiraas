/**
 * Quran letter counting (تقدير برمجي) — operates on the Tanzil Uthmani text.
 *
 * Counted: every base Arabic letter written in the rasm (U+0621–U+063A, U+0641–U+064A),
 *          including hamza on its own (ء) and alef wasla (ٱ U+0671).
 * Not counted: spaces, ayah numbers, waqf/pause marks (U+06D6–U+06DC, U+06DE–U+06ED), rub-el-hizb (۞),
 *          sajda mark (۩), harakat & tanween & shadda & sukun (U+064B–U+065F),
 *          tatweel (U+0640), and dagger/superscript alef (U+0670) and other small letters
 *          (U+06E5 small waw, U+06E6 small ya, U+06E7) which are not written letters of the rasm.
 * Basmala: Tanzil places it as ayah 1 of al-Fatiha only; other surahs' basmala is not counted unless
 *          the caller opts in (the app does not, since it is not an ayah of those surahs in Hafs counting).
 * Shadda counts as one written letter (the reading doubles it, but the written letter is one) — this
 *          is a documented choice; the result is always shown as an estimate.
 */
const LETTER = /[ء-غف-يٱ]/gu;

export function countLetters(text: string): number {
  const m = text.match(LETTER);
  return m ? m.length : 0;
}

export const BASMALA_LETTERS = 19;

export function countAyahRange(ayahs: string[], opts: { includeBasmala?: boolean } = {}): number {
  let n = 0;
  for (const a of ayahs) n += countLetters(a);
  if (opts.includeBasmala) n += BASMALA_LETTERS;
  return n;
}
