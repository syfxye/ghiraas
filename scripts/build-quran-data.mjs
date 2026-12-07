// Builds the Quran data files used by the app from the raw downloads in scripts/raw.
// - quran-uthmani.txt : copied VERBATIM from Tanzil (license forbids changing the text).
// - meta.json         : surah names / ayah counts + page & juz index per ayah (from api.alquran.cloud meta,
//                       which follows the Madinah mushaf pagination).
// - tafsir-muyassar.json : التفسير الميسر (مجمع الملك فهد) one string per ayah, in mushaf order.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const raw = join(here, 'raw');
const out = join(here, '..', 'frontend', 'public', 'quran');
mkdirSync(out, { recursive: true });

copyFileSync(join(raw, 'tanzil-uthmani.txt'), join(out, 'quran-uthmani.txt'));

const meta = JSON.parse(readFileSync(join(raw, 'meta.json'), 'utf8')).data;
const tafsir = JSON.parse(readFileSync(join(raw, 'muyassar.json'), 'utf8')).data;

const surahs = meta.surahs.references.map((s) => ({
  n: s.number,
  name: s.name.replace(/^سُورَةُ\s*/, ''),
  en: s.englishName,
  ayahs: s.numberOfAyahs,
  type: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية',
}));

const page = [];
const juz = [];
const tafsirText = [];
for (const s of tafsir.surahs) {
  for (const a of s.ayahs) {
    page.push(a.page);
    juz.push(a.juz);
    tafsirText.push(a.text);
  }
}
if (page.length !== 6236) throw new Error('Unexpected ayah count ' + page.length);

writeFileSync(
  join(out, 'meta.json'),
  JSON.stringify({
    source: 'Pagination/juz: api.alquran.cloud meta (Madinah mushaf, 604 pages)',
    surahs,
    page,
    juz,
  }),
);
writeFileSync(
  join(out, 'tafsir-muyassar.json'),
  JSON.stringify({
    source: 'التفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف (via api.alquran.cloud edition ar.muyassar)',
    text: tafsirText,
  }),
);
console.log('Quran data written to', out);
