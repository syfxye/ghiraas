export type ReviewStatus = 'draft' | 'pending_review' | 'verified' | 'rejected' | 'published' | 'disputed';

export interface HadithRef {
  book: string;
  number: string;
}

export interface Hadith {
  id: string;
  text: string;
  narrator: string;
  refs: HadithRef[];
  sourceLabel: string;
  sourceUrl: string;
  grade: string;
  grader: string;
  disagreement: string | null;
  excerpt: boolean;
  status: ReviewStatus;
  verificationDate: string;
  reviewedBy: string;
}

export interface Book {
  id: string;
  name: string;
  author: string;
  numbering: string;
  url: string;
}

export interface QuranRef {
  surah: number;
  from: number;
  to: number;
}

export type ItemKind = 'dhikr' | 'dua' | 'quran' | 'deed' | 'prayer' | 'fast' | 'personal_dua';

export interface DhikrItem {
  id: string;
  kind: ItemKind;
  title: string;
  text: string | null;
  quranRef?: QuranRef;
  textSource?: 'hadith';
  category: string;
  counterable: boolean;
  meaning: string | null;
  virtue: string | null;
  hadithIds: string[];
  prescribedCount: { count: number; hadithId: string; note?: string } | null;
  prescribedTime: string | null;
  conditions: string | null;
  virtueTags: string[];
  duaCategories: string[];
  logAs?: string;
  reviewStatus: ReviewStatus;
  scholarlyDisagreement: string | null;
  verificationDate: string;
}

export interface SetEntry {
  itemId: string;
  count: number;
  hadithId: string;
  note?: string;
}

export interface AdhkarSet {
  id: string;
  title: string;
  time: string;
  icon: string;
  items: SetEntry[];
}

export type RuleType =
  | 'per_recitation'
  | 'per_group'
  | 'daily_threshold'
  | 'morning_threshold'
  | 'evening_threshold'
  | 'conditional'
  | 'qualitative'
  | 'no_numeric';

export type RewardType = 'tree' | 'palm' | 'qasr' | 'bayt' | 'kanz' | 'hasanat' | 'salawat' | 'qualitative';

export interface VirtueRule {
  id: string;
  itemId: string;
  ruleType: RuleType;
  groupSize: number | null;
  groupScope: 'day' | 'all' | null;
  threshold: number | null;
  rewardType: RewardType;
  rewardQuantity: number | null;
  rewardUnit: string | null;
  hadithId: string;
  symbol: 'tree' | 'palm' | 'house' | 'pavilion' | 'gem' | 'rain' | null;
  conditions: string | null;
  calcNote: string;
  status: ReviewStatus;
  verificationDate: string;
}

export interface Category {
  id: string;
  title: string;
}

export type ActivityType = 'dhikr' | 'quran' | 'prayer' | 'fast' | 'deed' | 'set_complete' | 'undo';
export type Period = 'morning' | 'day' | 'evening' | 'night';

export interface QuranMeta {
  surah: number;
  fromAyah: number;
  toAyah: number;
  ayahs: number;
  letters: number;
  pages: number[];
  planId?: string;
}

export interface ActivityLog {
  id: string;
  idempotencyKey: string;
  type: ActivityType;
  itemId: string;
  /** signed: a correction ("undo last") is recorded as a new entry with a negative count */
  count: number;
  localDate: string;
  period: Period;
  createdAt: string;
  tz: string;
  setId?: string;
  sessionId?: string;
  /** for type === 'undo': the log being voided */
  targetId?: string;
  meta?: Record<string, unknown> & Partial<QuranMeta>;
  synced: 0 | 1;
}

export interface DhikrSession {
  id: string;
  itemId: string;
  target: number | null;
  targetIsPrescribed: boolean;
  count: number;
  startedAt: string;
  updatedAt: string;
  endedAt?: string;
  status: 'active' | 'completed' | 'closed';
}

export interface Goal {
  id: string;
  title: string;
  itemId: string;
  /** dhikr count, quran pages, prayer rakaat, or set completion (1) */
  metric: 'count' | 'pages' | 'set' | 'done';
  target: number;
  period: 'daily' | 'weekly' | 'monthly' | 'seasonal' | 'custom';
  startDate?: string;
  endDate?: string;
  active: boolean;
  createdAt: string;
  planId?: string;
}

export interface KhatmahPlan {
  id: string;
  name: string;
  startDate: string;
  targetDays: number;
  createdAt: string;
  completedAt?: string;
  archived?: boolean;
}

export interface Bookmark {
  id: string;
  surah: number;
  ayah: number;
  note?: string;
  kind: 'bookmark' | 'favorite';
  createdAt: string;
}

export interface Favorite {
  id: string;
  itemId: string;
  createdAt: string;
}

export interface PersonalDua {
  id: string;
  title: string;
  text: string;
  category: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  role: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

export interface ContentReview {
  id: string;
  entity: 'item' | 'hadith' | 'rule';
  entityId: string;
  fromStatus: ReviewStatus;
  toStatus: ReviewStatus;
  reviewer: string;
  note: string;
  at: string;
}
