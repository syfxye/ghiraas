import { asset } from './utils';
import { db } from './db';
import type { AdhkarSet, Book, Category, DhikrItem, Hadith, ReviewStatus, VirtueRule } from './types';

interface AdhkarFile {
  contentVersion: string;
  categories: Category[];
  duaCategories: Category[];
  virtueCategories: Category[];
  sets: AdhkarSet[];
  items: DhikrItem[];
}
interface HadithFile {
  contentVersion: string;
  books: Book[];
  hadiths: Hadith[];
}
interface RulesFile {
  contentVersion: string;
  rules: VirtueRule[];
}

export interface ContentBundle {
  adhkar: AdhkarFile;
  hadiths: HadithFile;
  rules: RulesFile;
}

/** Statuses visible to ordinary users. Draft, pending and rejected content is never shown. */
export const VISIBLE: ReviewStatus[] = ['published', 'verified', 'disputed'];
export const isVisible = (s: ReviewStatus) => VISIBLE.includes(s);

export async function fetchContentBundle(base = asset('content').replace(/\/$/, '')): Promise<ContentBundle> {
  const [adhkar, hadiths, rules] = await Promise.all([
    fetch(`${base}/verified_adhkar.json`).then((r) => r.json()),
    fetch(`${base}/hadith_sources.json`).then((r) => r.json()),
    fetch(`${base}/virtue_rules.json`).then((r) => r.json()),
  ]);
  return { adhkar, hadiths, rules };
}

/**
 * Seeds (or upgrades) the content tables. Rows edited through the admin panel are kept:
 * a row is only overwritten if it has not been modified locally (tracked in meta 'edited:<id>').
 */
export async function seedContent(bundle: ContentBundle) {
  const version = bundle.adhkar.contentVersion;
  const current = await db.meta.get('contentVersion');
  if (current?.value === version) return false;
  const edited = new Set(((await db.meta.get('editedIds'))?.value as string[] | undefined) ?? []);
  const keep = <T extends { id: string }>(rows: T[]) => rows.filter((r) => !edited.has(r.id));
  await db.transaction('rw', [db.items, db.hadiths, db.rules, db.sets, db.books, db.categories, db.meta], async () => {
    await db.items.bulkPut(keep(bundle.adhkar.items));
    await db.hadiths.bulkPut(keep(bundle.hadiths.hadiths));
    await db.rules.bulkPut(keep(bundle.rules.rules));
    await db.sets.bulkPut(bundle.adhkar.sets);
    await db.books.bulkPut(bundle.hadiths.books);
    await db.categories.bulkPut([
      ...bundle.adhkar.categories.map((c) => ({ ...c, id: 'item:' + c.id, group: 'item' })),
      ...bundle.adhkar.duaCategories.map((c) => ({ ...c, id: 'dua:' + c.id, group: 'dua' })),
      ...bundle.adhkar.virtueCategories.map((c) => ({ ...c, id: 'virtue:' + c.id, group: 'virtue' })),
    ]);
    await db.meta.put({ key: 'contentVersion', value: version });
  });
  return true;
}

export async function ensureContent() {
  const count = await db.items.count();
  const v = await db.meta.get('contentVersion');
  try {
    const bundle = await fetchContentBundle();
    if (!count || v?.value !== bundle.adhkar.contentVersion) await seedContent(bundle);
  } catch (e) {
    if (!count) throw e; // offline on first run with no cache
  }
}

export async function markEdited(id: string) {
  const row = await db.meta.get('editedIds');
  const ids = new Set((row?.value as string[] | undefined) ?? []);
  ids.add(id);
  await db.meta.put({ key: 'editedIds', value: [...ids] });
}

/** Category title lookup keyed by group, e.g. cat('dua','karb') */
export function categoryTitle(cats: (Category & { group: string })[] | undefined, group: string, id: string) {
  return cats?.find((c) => c.id === `${group}:${id}`)?.title ?? id;
}
