import Dexie, { type EntityTable } from 'dexie';
import type {
  ActivityLog,
  AdhkarSet,
  AuditEntry,
  Book,
  Bookmark,
  Category,
  ContentReview,
  DhikrItem,
  DhikrSession,
  Favorite,
  Goal,
  Hadith,
  KhatmahPlan,
  PersonalDua,
  VirtueRule,
} from './types';

export interface MetaRow {
  key: string;
  value: unknown;
}

/**
 * Local (on-device) database. The activity log is the single source of truth: every statistic,
 * garden element and report is derived from it, so they can always be rebuilt.
 */
export class GhiraasDB extends Dexie {
  activity!: EntityTable<ActivityLog, 'id'>;
  sessions!: EntityTable<DhikrSession, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  khatmah!: EntityTable<KhatmahPlan, 'id'>;
  bookmarks!: EntityTable<Bookmark, 'id'>;
  favorites!: EntityTable<Favorite, 'id'>;
  personalDuas!: EntityTable<PersonalDua, 'id'>;
  // content (seeded from /content/*.json, editable through the admin panel)
  items!: EntityTable<DhikrItem, 'id'>;
  hadiths!: EntityTable<Hadith, 'id'>;
  rules!: EntityTable<VirtueRule, 'id'>;
  sets!: EntityTable<AdhkarSet, 'id'>;
  books!: EntityTable<Book, 'id'>;
  categories!: EntityTable<Category & { group: string }, 'id'>;
  reviews!: EntityTable<ContentReview, 'id'>;
  audit!: EntityTable<AuditEntry, 'id'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'ghiraas') {
    super(name);
    this.version(1).stores({
      activity: 'id, &idempotencyKey, localDate, itemId, type, synced, createdAt, [itemId+localDate]',
      sessions: 'id, itemId, status, updatedAt',
      goals: 'id, active, period',
      khatmah: 'id, createdAt',
      bookmarks: 'id, kind, [surah+ayah]',
      favorites: 'id, &itemId',
      personalDuas: 'id, category',
      items: 'id, kind, category, reviewStatus',
      hadiths: 'id, status',
      rules: 'id, itemId, status',
      sets: 'id',
      books: 'id',
      categories: 'id, group',
      reviews: 'id, entityId, at',
      audit: 'id, at, entityId',
      meta: 'key',
    });
  }
}

export let db = new GhiraasDB();

/** test helper: swap to an isolated database */
export function useDatabase(instance: GhiraasDB) {
  db = instance;
}
