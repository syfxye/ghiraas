/**
 * Virtue Engine — pure functions that turn the activity log + rules (loaded from the database)
 * into organisational records. Nothing here claims an actual reward: results are "what the user
 * reported", mapped to what the cited text says, kept per reward type and never summed across types.
 */
import type { ActivityLog, VirtueRule } from './types';

export interface DayBucket {
  count: number;
  morning: number;
  evening: number;
}

export interface RuleResult {
  rule: VirtueRule;
  totalCount: number;
  /** completed groups (per_group) or days meeting the threshold (threshold rules) */
  completions: number;
  /** units according to the text (e.g. trees, hasanat); null when the text gives no number */
  units: number | null;
  todayCount: number;
  /** progress toward the next completion today (per_group / thresholds) */
  todayRemainder: number;
  todayCompleted: number;
  completedDays: string[];
}

export function bucketByDay(logs: ActivityLog[], itemId: string): Map<string, DayBucket> {
  const map = new Map<string, DayBucket>();
  for (const l of logs) {
    if (l.itemId !== itemId || l.type === 'undo') continue;
    const b = map.get(l.localDate) ?? { count: 0, morning: 0, evening: 0 };
    b.count += l.count;
    if (l.period === 'morning' || l.setId === 'morning') b.morning += l.count;
    if (l.period === 'evening' || l.setId === 'evening') b.evening += l.count;
    map.set(l.localDate, b);
  }
  for (const b of map.values()) {
    b.count = Math.max(0, b.count);
    b.morning = Math.max(0, b.morning);
    b.evening = Math.max(0, b.evening);
  }
  return map;
}

export function evaluateRule(rule: VirtueRule, logs: ActivityLog[], today: string): RuleResult {
  const days = bucketByDay(logs, rule.itemId);
  let total = 0;
  for (const b of days.values()) total += b.count;
  const t = days.get(today) ?? { count: 0, morning: 0, evening: 0 };
  const res: RuleResult = {
    rule,
    totalCount: total,
    completions: 0,
    units: null,
    todayCount: t.count,
    todayRemainder: 0,
    todayCompleted: 0,
    completedDays: [],
  };
  const qty = rule.rewardQuantity;

  switch (rule.ruleType) {
    case 'per_recitation': {
      res.completions = total;
      res.todayCompleted = t.count;
      res.units = qty != null ? total * qty : null;
      break;
    }
    case 'per_group': {
      const size = rule.groupSize ?? 1;
      if (rule.groupScope === 'all') {
        res.completions = Math.floor(total / size);
        res.todayRemainder = total % size;
      } else {
        for (const [date, b] of days) {
          const g = Math.floor(b.count / size);
          res.completions += g;
          if (g > 0) res.completedDays.push(date);
        }
        res.todayCompleted = Math.floor(t.count / size);
        res.todayRemainder = t.count % size;
      }
      res.units = qty != null ? res.completions * qty : null;
      break;
    }
    case 'daily_threshold':
    case 'morning_threshold':
    case 'evening_threshold': {
      const th = rule.threshold ?? 1;
      const pick = (b: DayBucket) =>
        rule.ruleType === 'morning_threshold' ? b.morning : rule.ruleType === 'evening_threshold' ? b.evening : b.count;
      for (const [date, b] of days) if (pick(b) >= th) res.completedDays.push(date);
      res.completions = res.completedDays.length;
      res.todayCompleted = pick(t) >= th ? 1 : 0;
      res.todayRemainder = Math.min(pick(t), th);
      res.units = qty != null ? res.completions * qty : null;
      break;
    }
    default: {
      // conditional / qualitative / no_numeric — record the count only; never a number of rewards
      res.completions = total;
      res.todayCompleted = t.count;
    }
  }
  res.completedDays.sort();
  return res;
}

export function evaluateAll(rules: VirtueRule[], logs: ActivityLog[], today: string): RuleResult[] {
  return rules.filter(isActiveRule).map((r) => evaluateRule(r, logs, today));
}

export function isActiveRule(r: VirtueRule) {
  return r.status === 'published' || r.status === 'verified' || r.status === 'disputed';
}

/** Totals grouped by reward type — different kinds of virtue are never added together. */
export function unitsByRewardType(results: RuleResult[]): Record<string, { units: number; unit: string | null }> {
  const out: Record<string, { units: number; unit: string | null }> = {};
  for (const r of results) {
    if (r.units == null) continue;
    const key = r.rule.rewardType + (r.rule.rewardType === 'hasanat' ? ':' + r.rule.itemId : '');
    out[key] ??= { units: 0, unit: r.rule.rewardUnit };
    out[key].units += r.units;
  }
  return out;
}

/** Progress toward the next group, e.g. Ikhlas: 9 → 9/10 (no group), 10 → 0/10 (+1 group). */
export function groupProgress(countToday: number, size: number) {
  return { completed: Math.floor(countToday / size), current: countToday % size, size };
}
