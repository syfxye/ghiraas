import { useMemo } from 'react';
import type { GardenModel, SymbolKind } from '@/lib/garden';
import { renderPlan, rng } from '@/lib/garden';
import type { PickInfo } from './Garden3D';

/** Lightweight illustrated garden for low-power devices, reduced motion, or no WebGL. */
export default function Garden2D({ model, hour, onPick, compact }: { model: GardenModel; hour: number; onPick?: (p: PickInfo) => void; compact?: boolean }) {
  const night = hour < 6 || hour >= 19;
  const dusk = (hour >= 16 && hour < 19) || (hour >= 5 && hour < 7);
  const sky = night ? ['#0b1e2a', '#123a40'] : dusk ? ['#f3c98b', '#a8dcc1'] : ['#cfe9f1', '#e9f5ea'];
  const W = 1000;
  const H = compact ? 380 : 520;
  const ground = H * 0.48;

  const layout = useMemo(() => {
    const place = (kind: SymbolKind, cap: number, y0: number, y1: number, seed: number) => {
      const plan = renderPlan(model.layers[kind].count, cap);
      const r = rng(seed);
      return { plan, pts: Array.from({ length: plan.drawn }, (_, i) => ({ i, x: 30 + r() * (W - 60), y: y0 + r() * (y1 - y0) })).sort((a, b) => a.y - b.y) };
    };
    return {
      trees: place('tree', 400, ground + 10, H - 20, 11),
      palms: place('palm', 80, ground + 40, ground + 90, 23),
      houses: place('house', 24, ground - 10, ground + 20, 37),
      pavilions: place('pavilion', 24, ground - 4, ground + 26, 41),
      gems: place('gem', 160, H - 60, H - 14, 53),
    };
  }, [model, H, ground]);

  const pick = (kind: SymbolKind, i: number, per: number) => () => onPick?.({ kind, index: i * per, perSymbol: per });

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="رسم الحديقة الرمزية" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="g2sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
        <linearGradient id="g2ground" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4f9a5f" />
          <stop offset="1" stopColor="#2f7d54" />
        </linearGradient>
        <linearGradient id="g2water" x1="0" x2="1">
          <stop offset="0" stopColor="#2a8f84" />
          <stop offset="0.5" stopColor="#6ccab4" />
          <stop offset="1" stopColor="#2a8f84" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill="url(#g2sky)" />
      {night ? (
        <>
          <circle cx="820" cy="80" r="26" fill="#f8f5ea" />
          {Array.from({ length: 60 }, (_, i) => (
            <circle key={i} cx={(i * 137) % W} cy={(i * 53) % (ground - 60)} r={i % 3 ? 1 : 1.6} fill="#fff" opacity="0.7" />
          ))}
        </>
      ) : (
        <circle cx="180" cy={dusk ? 150 : 80} r="38" fill={dusk ? '#f7b267' : '#fff4c9'} opacity="0.9" />
      )}
      <g opacity="0.8">
        <ellipse className="animate-drift" cx="0" cy="70" rx="80" ry="18" fill="#fff" opacity="0.55" />
        <ellipse className="animate-drift [animation-delay:-30s]" cx="0" cy="120" rx="60" ry="14" fill="#fff" opacity="0.45" />
      </g>
      <path d={`M0 ${ground - 40} L120 ${ground - 120} L230 ${ground - 50} L360 ${ground - 150} L520 ${ground - 60} L660 ${ground - 140} L800 ${ground - 70} L1000 ${ground - 130} L1000 ${ground} L0 ${ground} Z`} fill={night ? '#29464a' : '#7c9a8f'} />
      <path d={`M0 ${ground} Q250 ${ground - 30} 500 ${ground} T1000 ${ground} L1000 ${H} L0 ${H} Z`} fill="url(#g2ground)" />
      <path d={`M0 ${ground + 34} C200 ${ground + 20} 300 ${ground + 60} 500 ${ground + 44} S800 ${ground + 22} 1000 ${ground + 40} L1000 ${ground + 62} C800 ${ground + 46} 700 ${ground + 80} 500 ${ground + 66} S200 ${ground + 44} 0 ${ground + 58} Z`} fill="url(#g2water)" opacity="0.9" />
      <path d={`M0 ${H - 70} C250 ${H - 80} 750 ${H - 60} 1000 ${H - 72}`} stroke="#d8cfb4" strokeWidth="12" strokeDasharray="14 8" fill="none" opacity="0.8" />

      {layout.houses.pts.map(({ i, x, y }) => (
        <g key={'h' + i} transform={`translate(${x} ${y})`} onClick={pick('house', i, layout.houses.plan.perSymbol)} className="cursor-pointer">
          <rect x="-16" y="-24" width="32" height="24" fill="#f8f5ea" stroke="#d4b477" />
          <path d="M-14 -24 Q0 -46 14 -24 Z" fill="#27ae7a" />
          <rect x="-4" y="-12" width="8" height="12" fill="#103d32" />
        </g>
      ))}
      {layout.pavilions.pts.map(({ i, x, y }) => (
        <g key={'p' + i} transform={`translate(${x} ${y})`} onClick={pick('pavilion', i, layout.pavilions.plan.perSymbol)} className="cursor-pointer">
          <rect x="-14" y="-22" width="28" height="22" fill="#efe6cf" stroke="#d4b477" />
          <path d="M-12 -22 Q0 -42 12 -22 Z" fill="#d4b477" />
          <line x1="-16" y1="0" x2="-16" y2="-26" stroke="#d4b477" strokeWidth="2" />
          <line x1="16" y1="0" x2="16" y2="-26" stroke="#d4b477" strokeWidth="2" />
        </g>
      ))}
      {layout.palms.pts.map(({ i, x, y }) => (
        <g key={'pa' + i} transform={`translate(${x} ${y})`} onClick={pick('palm', i, layout.palms.plan.perSymbol)} className="cursor-pointer">
          <path d="M0 0 C1 -14 -1 -26 2 -38" stroke="#9a7a4a" strokeWidth="3" fill="none" />
          {[-70, -35, 0, 35, 70, 110, 145].map((a) => (
            <path key={a} d="M2 -38 q10 -6 20 2" stroke="#2f9a62" strokeWidth="3" fill="none" transform={`rotate(${a} 2 -38)`} />
          ))}
        </g>
      ))}
      {layout.trees.pts.map(({ i, x, y }) => {
        const s = 0.6 + ((y - ground) / (H - ground)) * 0.7;
        return (
          <g key={'t' + i} transform={`translate(${x} ${y}) scale(${s})`} onClick={pick('tree', i, layout.trees.plan.perSymbol)} className="cursor-pointer">
            <rect x="-1.5" y="-14" width="3" height="14" fill="#7a5a34" />
            <circle cy="-20" r="10" fill={['#27ae7a', '#2f9a62', '#3fae6b', '#1f8f64'][i % 4]} />
            <circle cx="-6" cy="-15" r="6" fill="#1f8f64" />
          </g>
        );
      })}
      {layout.gems.pts.map(({ i, x, y }) => (
        <path key={'g' + i} transform={`translate(${x} ${y})`} d="M0 -8 L6 -2 L0 8 L-6 -2 Z" fill="#a8dcc1" stroke="#d4b477" onClick={pick('gem', i, layout.gems.plan.perSymbol)} className="cursor-pointer" />
      ))}
    </svg>
  );
}
