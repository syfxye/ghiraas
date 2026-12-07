import { useLiveQuery } from 'dexie-react-hooks';
import { Check } from 'lucide-react';
import { db } from '@/lib/db';
import { effectiveLogs, recordActivity, voidActivity } from '@/lib/activity';
import { FARD, FARD_LABEL, RAWATIB_SLOTS } from '@/lib/stats';
import { useToday } from '@/hooks/data';
import { cn, fmt } from '@/lib/utils';
import { ProgressBar } from '@/components/ui';
import type { ActivityLog } from '@/lib/types';

const NAWAFIL = [
  { id: 'duha', label: 'الضحى' },
  { id: 'witr', label: 'الوتر' },
  { id: 'qiyam', label: 'قيام الليل' },
];

function Toggle({ on, label, sub, onClick }: { on: boolean; label: string; sub?: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs transition-all',
        on ? 'border-accent bg-accent/15 text-ink' : 'border-line text-ink-soft hover:bg-surface-2',
      )}
    >
      <span className={cn('grid h-6 w-6 place-items-center rounded-full border', on ? 'border-accent bg-accent text-accent-ink' : 'border-line')}>{on && <Check size={14} />}</span>
      <span className="truncate font-medium">{label}</span>
      {sub && <span className="text-[10px] text-ink-faint">{sub}</span>}
    </button>
  );
}

/** Obligatory prayers first, then the rawatib and other nawafil. Toggling off voids the entry. */
export function PrayerTracker() {
  const { today } = useToday();
  const logs = useLiveQuery(async () => effectiveLogs(await db.activity.where('localDate').equals(today).toArray()), [today]);
  const find = (pred: (l: ActivityLog) => boolean) => logs?.find((l) => l.type === 'prayer' && pred(l));

  const toggle = async (existing: ActivityLog | undefined, create: () => Promise<unknown>) => {
    if (existing) await voidActivity(existing);
    else await create();
  };

  const rakaat = (logs ?? []).filter((l) => l.type === 'prayer' && l.itemId === 'rawatib').reduce((a, l) => a + l.count, 0);

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-xs font-semibold text-ink-soft">الفرائض</p>
        <div className="flex gap-1.5">
          {FARD.map((p) => {
            const ex = find((l) => l.itemId === 'fard_prayers' && l.meta?.prayer === p);
            return (
              <Toggle
                key={p}
                on={!!ex}
                label={FARD_LABEL[p]}
                onClick={() => toggle(ex, () => recordActivity({ type: 'prayer', itemId: 'fard_prayers', count: 1, meta: { prayer: p }, idempotencyKey: `fard:${today}:${p}:${Date.now()}` }))}
              />
            );
          })}
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-ink-soft">السنن الرواتب</span>
          <span className="tabular-nums text-ink-faint">
            {fmt(rakaat)} / {fmt(12)} ركعة
          </span>
        </div>
        <div className="flex gap-1.5">
          {RAWATIB_SLOTS.map((s) => {
            const ex = find((l) => l.itemId === 'rawatib' && l.meta?.slot === s.id);
            return (
              <Toggle
                key={s.id}
                on={!!ex}
                label={s.label}
                sub={`${fmt(s.rakaat)} ركعات`}
                onClick={() => toggle(ex, () => recordActivity({ type: 'prayer', itemId: 'rawatib', count: s.rakaat, meta: { slot: s.id }, idempotencyKey: `rawatib:${today}:${s.id}:${Date.now()}` }))}
              />
            );
          })}
        </div>
        <ProgressBar value={rakaat / 12} className="mt-2" />
        {rakaat >= 12 && <p className="mt-1.5 text-xs text-accent">أكملت ثنتي عشرة ركعة اليوم — سُجّل في حديقتك رواقٌ رمزي.</p>}
      </div>
      <div>
        <p className="mb-2 text-xs font-semibold text-ink-soft">نوافل أخرى</p>
        <div className="flex gap-1.5">
          {NAWAFIL.map((n) => {
            const ex = find((l) => l.itemId === n.id);
            return <Toggle key={n.id} on={!!ex} label={n.label} onClick={() => toggle(ex, () => recordActivity({ type: 'prayer', itemId: n.id, count: 1, idempotencyKey: `${n.id}:${today}:${Date.now()}` }))} />;
          })}
        </div>
      </div>
    </div>
  );
}
