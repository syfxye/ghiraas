// Generates the three content files the app seeds its database from, with integrity checks:
//   content/verified_adhkar.json, content/hadith_sources.json, content/virtue_rules.json
// (also copied to frontend/public/content for the PWA, and read by the Laravel seeder).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { books, hadiths } from './content/hadiths.mjs';
import { items, quranDuas, sets, duaCategories, virtueCategories, itemCategories } from './content/items.mjs';
import { rules } from './content/rules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const VERIFIED_ON = '2026-12-07';
const errors = [];
const fail = (m) => errors.push(m);

// ---- Quran text (Tanzil, verbatim) for reference checks
const quranLines = readFileSync(join(here, 'raw', 'tanzil-uthmani.txt'), 'utf8')
  .split('\n')
  .filter((l) => l && !l.startsWith('#'));
const ayah = new Map();
for (const l of quranLines) {
  const [s, a, t] = l.split('|');
  ayah.set(`${s}:${a}`, t);
}
if (ayah.size !== 6236) fail(`Quran ayah count ${ayah.size}`);

const stripDiacritics = (s) => s.replace(/[ً-ٰٟۖ-ۭـ]/g, '');
const dorarUrl = (text) => {
  const plain = stripDiacritics(text).replace(/[«»"().:،؛…\-]/g, ' ').split(/\s+/).filter(Boolean);
  const start = plain.findIndex((w) => w.length > 2);
  return 'https://dorar.net/hadith/search?q=' + encodeURIComponent(plain.slice(start, start + 6).join(' '));
};

// ---- hadiths
const bookIds = new Set(books.map((b) => b.id));
const hadithMap = new Map();
for (const h of hadiths) {
  if (hadithMap.has(h.id)) fail(`duplicate hadith ${h.id}`);
  for (const ref of h.refs) if (!bookIds.has(ref.book)) fail(`hadith ${h.id}: unknown book ${ref.book}`);
  if (!['published', 'disputed', 'pending_review'].includes(h.status)) fail(`hadith ${h.id}: bad status`);
  if (h.status === 'disputed' && !h.disagreement) fail(`hadith ${h.id}: disputed without disagreement note`);
  for (const f of ['text', 'narrator', 'grade', 'grader']) if (!h[f]) fail(`hadith ${h.id}: missing ${f}`);
  hadithMap.set(h.id, {
    ...h,
    sourceLabel: h.refs.map((ref) => `${books.find((b) => b.id === ref.book).name} (${ref.number})`).join('، '),
    sourceUrl: dorarUrl(h.text),
    verificationDate: VERIFIED_ON,
    reviewedBy: 'تجميع آلي من المصادر المذكورة — بانتظار توقيع المراجع الشرعي',
  });
}

// ---- items
const allItems = [...items, ...quranDuas];
const itemMap = new Map();
for (const it of allItems) {
  if (itemMap.has(it.id)) fail(`duplicate item ${it.id}`);
  if (!it.text && !it.quranRef && !['deed', 'prayer', 'fast', 'quran'].includes(it.kind)) fail(`item ${it.id}: no text or quranRef`);
  for (const hid of it.hadithIds) if (!hadithMap.has(hid)) fail(`item ${it.id}: unknown hadith ${hid}`);
  if (it.prescribedCount && !hadithMap.has(it.prescribedCount.hadithId)) fail(`item ${it.id}: prescribedCount hadith missing`);
  if (it.quranRef) {
    const { surah, from, to } = it.quranRef;
    for (let a = from; a <= to; a++) if (!ayah.has(`${surah}:${a}`)) fail(`item ${it.id}: ayah ${surah}:${a} missing`);
    if (it.keyword) {
      const joined = Array.from({ length: to - from + 1 }, (_, i) => ayah.get(`${surah}:${from + i}`)).join(' ');
      // compare consonantal skeletons: Tanzil and the authoring text use different mark conventions
      const skel = (s) =>
        s.replace(/[^ء-غف-يٱ]/g, '').replace(/[ٱآ]/g, 'ا').replace(/ى/g, 'ي');
      if (!skel(joined).includes(skel(it.keyword))) fail(`item ${it.id}: keyword "${it.keyword}" not found in ${surah}:${from}-${to}`);
    }
  }
  if (it.logAs && !allItems.some((x) => x.id === it.logAs)) fail(`item ${it.id}: logAs unknown`);
  itemMap.set(it.id, it);
}

// item status derives from the weakest of its evidence: if *all* its hadiths are pending → pending_review.
const statusRank = { published: 0, disputed: 1, pending_review: 2 };
const finalItems = allItems.map((it) => {
  const hs = it.hadithIds.map((id) => hadithMap.get(id));
  let status = 'published';
  if (hs.length && hs.every((h) => h.status === 'pending_review')) status = 'pending_review';
  else if (hs.length && hs.every((h) => statusRank[h.status] >= 1)) status = 'disputed';
  const { keyword, ...rest } = it;
  return {
    ...rest,
    text: it.textSource === 'hadith' || !it.quranRef ? it.text ?? null : null,
    reviewStatus: status,
    scholarlyDisagreement: hs.filter((h) => h.disagreement).map((h) => `${h.sourceLabel}: ${h.disagreement}`).join(' | ') || null,
    verificationDate: VERIFIED_ON,
  };
});

// ---- sets
for (const s of sets) for (const e of s.items) {
  if (!itemMap.has(e.itemId)) fail(`set ${s.id}: unknown item ${e.itemId}`);
  if (!hadithMap.has(e.hadithId)) fail(`set ${s.id}: unknown hadith ${e.hadithId}`);
}

// ---- rules
for (const r of rules) {
  if (!itemMap.has(r.itemId)) fail(`rule ${r.id}: unknown item ${r.itemId}`);
  const h = hadithMap.get(r.hadithId);
  if (!h) fail(`rule ${r.id}: unknown hadith ${r.hadithId}`);
  if (r.rewardQuantity != null && !h) fail(`rule ${r.id}: numeric reward without hadith`);
  if (h && h.status === 'pending_review' && r.status !== 'pending_review') fail(`rule ${r.id}: published on unverified hadith`);
  if (r.ruleType === 'per_group' && !r.groupSize) fail(`rule ${r.id}: per_group without groupSize`);
  if (/threshold/.test(r.ruleType) && !r.threshold) fail(`rule ${r.id}: threshold missing`);
}

if (errors.length) {
  console.error('CONTENT ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}

const meta = { contentVersion: VERIFIED_ON + '.1', generatedAt: new Date().toISOString(), verificationDate: VERIFIED_ON };
const adhkarFile = { ...meta, categories: itemCategories, duaCategories, virtueCategories, sets, items: finalItems };
const hadithFile = { ...meta, books, hadiths: [...hadithMap.values()] };
const rulesFile = { ...meta, rules: rules.map((r) => ({ ...r, verificationDate: VERIFIED_ON })) };

for (const dir of [join(here, '..', 'content'), join(here, '..', 'frontend', 'public', 'content')]) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'verified_adhkar.json'), JSON.stringify(adhkarFile, null, 1));
  writeFileSync(join(dir, 'hadith_sources.json'), JSON.stringify(hadithFile, null, 1));
  writeFileSync(join(dir, 'virtue_rules.json'), JSON.stringify(rulesFile, null, 1));
}

const count = (arr, k, v) => arr.filter((x) => x[k] === v).length;
console.log(`hadiths: ${hadithMap.size} (published ${count([...hadithMap.values()], 'status', 'published')}, disputed ${count([...hadithMap.values()], 'status', 'disputed')}, pending ${count([...hadithMap.values()], 'status', 'pending_review')})`);
console.log(`items: ${finalItems.length} (published ${count(finalItems, 'reviewStatus', 'published')}, disputed ${count(finalItems, 'reviewStatus', 'disputed')}, pending ${count(finalItems, 'reviewStatus', 'pending_review')})`);
console.log(`rules: ${rules.length}, sets: ${sets.length}`);
