import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, DoorOpen, Droplets, Landmark, Moon, Plane, Sun, Sunrise, Sunset } from 'lucide-react';
import { useContent, useLogs, useToday } from '@/hooks/data';
import { setProgress } from '@/lib/sets';
import { isVisible } from '@/lib/content';
import { ProgressRing, SectionHeading } from '@/components/ui';
import { Disclaimer } from '@/components/islamic';
import { fmt, pct } from '@/lib/utils';

export const SET_ICONS: Record<string, React.ReactNode> = {
  sunrise: <Sunrise />,
  sunset: <Sunset />,
  moon: <BedDouble />,
  sun: <Sun />,
  landmark: <Landmark />,
  droplets: <Droplets />,
  'door-open': <DoorOpen />,
  plane: <Plane />,
};

export default function AdhkarIndex() {
  const { sets, itemMap, hadithMap, ready } = useContent();
  const { today } = useToday();
  const logs = useLogs(today);
  const hv = (id: string) => isVisible(hadithMap.get(id)?.status ?? 'draft');
  const progress = useMemo(() => (ready && logs ? new Map(sets.map((s) => [s.id, setProgress(s, logs, itemMap, hv)])) : new Map()), [sets, logs, itemMap, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <SectionHeading eyebrow="الأذكار المأثورة" title="الأذكار">
        كل ذكر معروض بعدده الوارد ودليله ودرجته. لا تُخلط الروايات المختلفة في الصيغة أو العدد، والأذكار التي لم يكتمل التحقق منها لا تظهر هنا.
      </SectionHeading>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((s) => {
          const p = progress.get(s.id);
          const done = !!p && p.rounds > 0;
          return (
            <Link key={s.id} to={`/adhkar/${s.id}`} className="glass group flex gap-4 rounded-2xl p-5 transition-transform hover:-translate-y-0.5">
              <ProgressRing value={done ? 1 : p?.ratio ?? 0} size={60} stroke={5} color={done ? 'var(--color-gold)' : 'var(--accent)'}>
                <span className="text-gold-ink">{SET_ICONS[s.icon] ?? <Moon />}</span>
              </ProgressRing>
              <div className="min-w-0">
                <h2 className="font-display font-bold leading-snug">{s.title}</h2>
                <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{s.time}</p>
                <p className="mt-2 text-xs text-ink-faint">
                  {fmt(p?.entries.length ?? 0)} أذكار · {done ? `مكتملة (${fmt(p!.rounds)})` : p?.ratio ? `أنجزت ${pct(p.ratio)}` : 'لم تبدأ اليوم'}
                </p>
              </div>
            </Link>
          );
        })}
      </div>
      <Disclaimer className="mt-6" />
    </div>
  );
}
