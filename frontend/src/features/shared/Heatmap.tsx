import { addDays, dayOfWeek, shortDate } from '@/lib/time';
import type { DayStats } from '@/lib/stats';
import { fmt } from '@/lib/utils';

/** GitHub-style calendar of active days (self-comparison only; no shaming for empty days). */
export function Heatmap({ daily, today, weeks = 16, weekStart = 6, onSelect, selected }: { daily: Map<string, DayStats>; today: string; weeks?: number; weekStart?: number; onSelect?: (d: string) => void; selected?: string }) {
  const back = (dayOfWeek(today) - weekStart + 7) % 7;
  const start = addDays(today, -back - (weeks - 1) * 7);
  const cols: string[][] = [];
  for (let w = 0; w < weeks; w++) cols.push(Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
  let max = 1;
  for (const c of cols) for (const d of c) max = Math.max(max, score(daily.get(d)));
  return (
    <div className="no-scrollbar overflow-x-auto" dir="ltr">
      <div className="flex gap-1" role="grid" aria-label="تقويم الإنجازات">
        {cols.map((c, i) => (
          <div key={i} className="flex flex-col gap-1" role="row">
            {c.map((d) => {
              const s = daily.get(d);
              const v = score(s) / max;
              const future = d > today;
              return (
                <button
                  key={d}
                  role="gridcell"
                  disabled={future}
                  onClick={() => onSelect?.(d)}
                  title={`${shortDate(d)} — ${fmt(s?.dhikr ?? 0)} ذكراً${s?.quranPages ? `، ${fmt(s.quranPages)} صفحة` : ''}`}
                  aria-label={`${shortDate(d)}: ${fmt(s?.dhikr ?? 0)} ذكراً`}
                  className="h-3.5 w-3.5 rounded-[4px] outline-offset-1 transition-transform hover:scale-125 disabled:opacity-20"
                  style={{
                    background: !s?.active ? 'var(--surface-2)' : `color-mix(in oklab, #27ae7a ${Math.round(25 + v * 75)}%, #d4b477)`,
                    outline: selected === d ? '2px solid var(--color-gold)' : undefined,
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function score(s?: DayStats) {
  if (!s) return 0;
  return s.dhikr + s.quranAyahs * 3 + s.setsCompleted.length * 30 + s.fard.length * 10 + s.rawatibRakaat * 3 + s.deeds.length * 10;
}
