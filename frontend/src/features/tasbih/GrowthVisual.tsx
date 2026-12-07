import { motion, AnimatePresence } from 'framer-motion';
import { fmt } from '@/lib/utils';

/** Small symbolic illustrations that respond to each recorded tap. Purely artistic. */

export function SproutTree({ tick, palm }: { tick: number; palm?: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden>
      <ellipse cx="60" cy="104" rx="38" ry="7" fill="var(--color-gold)" opacity="0.25" />
      <AnimatePresence mode="popLayout">
        <motion.g key={tick} initial={{ scale: 0.2, opacity: 0, originX: '60px', originY: '104px' }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }}>
          {palm ? (
            <>
              <path d="M60 104 C61 84 59 64 62 44" stroke="#8a6a2b" strokeWidth="5" fill="none" strokeLinecap="round" />
              {[-60, -25, 10, 45, 80, 115, 150].map((a, i) => (
                <motion.path
                  key={a}
                  d="M62 44 C75 36 88 38 98 46"
                  stroke="#27ae7a"
                  strokeWidth="4.5"
                  fill="none"
                  strokeLinecap="round"
                  style={{ transformOrigin: '62px 44px', rotate: a }}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ delay: 0.1 + i * 0.05, duration: 0.5 }}
                />
              ))}
            </>
          ) : (
            <>
              <path d="M60 104 L60 62" stroke="#8a6a2b" strokeWidth="5" strokeLinecap="round" />
              <motion.circle cx="60" cy="50" r="24" fill="#27ae7a" initial={{ r: 4 }} animate={{ r: 24 }} transition={{ duration: 0.7 }} />
              <motion.circle cx="45" cy="60" r="14" fill="#1f8f64" initial={{ r: 2 }} animate={{ r: 14 }} transition={{ duration: 0.7, delay: 0.1 }} />
              <motion.circle cx="76" cy="58" r="15" fill="#a8dcc1" opacity="0.9" initial={{ r: 2 }} animate={{ r: 15 }} transition={{ duration: 0.7, delay: 0.15 }} />
            </>
          )}
        </motion.g>
      </AnimatePresence>
    </svg>
  );
}

/** Ikhlas: foundations → walls → roof → ornament over each group of ten */
export function HouseBuild({ progress }: { progress: number }) {
  const p = progress; // 0..10
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden>
      <rect x="22" y="96" width="76" height="8" rx="2" fill="var(--color-gold)" opacity={p >= 1 ? 0.9 : 0.15} />
      {Array.from({ length: 5 }).map((_, i) => (
        <motion.rect key={i} x="28" y={86 - i * 9} width="64" height="8" rx="1.5" fill="#f8f5ea" stroke="#d4b477" strokeWidth="1" initial={false} animate={{ opacity: p >= 2 + i ? 1 : 0.08 }} />
      ))}
      <motion.path d="M24 46 Q60 8 96 46 Z" fill="#27ae7a" initial={false} animate={{ opacity: p >= 8 ? 1 : 0.08 }} />
      <motion.path d="M52 96 L52 72 Q60 62 68 72 L68 96 Z" fill="#103d32" initial={false} animate={{ opacity: p >= 9 ? 1 : 0.08 }} />
      <motion.circle cx="60" cy="18" r="4" fill="#d4b477" initial={false} animate={{ opacity: p >= 10 ? 1 : 0.08, scale: p >= 10 ? [1, 1.6, 1] : 1 }} />
    </svg>
  );
}

export function GemSparkle({ tick }: { tick: number }) {
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden>
      <AnimatePresence mode="popLayout">
        <motion.g key={tick} initial={{ scale: 0.4, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} style={{ originX: '60px', originY: '60px' }}>
          <path d="M60 22 L88 50 L60 98 L32 50 Z" fill="#a8dcc1" stroke="#d4b477" strokeWidth="2" />
          <path d="M32 50 L88 50 M60 22 L50 50 L60 98 L70 50 Z" stroke="#ffffff" strokeOpacity="0.6" fill="none" />
        </motion.g>
      </AnimatePresence>
      <motion.circle key={'s' + tick} cx="86" cy="28" r="3" fill="#d4b477" initial={{ opacity: 1, scale: 0 }} animate={{ opacity: 0, scale: 3 }} transition={{ duration: 0.8 }} />
    </svg>
  );
}

export function WaterRipple({ tick }: { tick: number }) {
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden>
      <ellipse cx="60" cy="70" rx="50" ry="18" fill="#27ae7a" opacity="0.15" />
      <AnimatePresence>
        {[0, 1, 2].map((k) => (
          <motion.ellipse
            key={tick + ':' + k}
            cx="60"
            cy="70"
            rx="6"
            ry="2.4"
            fill="none"
            stroke="#a8dcc1"
            strokeWidth="1.5"
            initial={{ opacity: 0.9, scale: 0.3 }}
            animate={{ opacity: 0, scale: 7 }}
            transition={{ duration: 1.8, delay: k * 0.25, ease: 'easeOut' }}
            style={{ originX: '60px', originY: '70px' }}
          />
        ))}
      </AnimatePresence>
      <motion.circle key={'d' + tick} cx="60" r="3" fill="#a8dcc1" initial={{ cy: 10, opacity: 1 }} animate={{ cy: 68, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeIn' }} />
    </svg>
  );
}

export function LightGlow({ tick }: { tick: number }) {
  return (
    <svg viewBox="0 0 120 120" className="h-28 w-28" aria-hidden>
      <defs>
        <radialGradient id="lg">
          <stop offset="0" stopColor="#f8f5ea" />
          <stop offset="1" stopColor="#d4b477" stopOpacity="0" />
        </radialGradient>
      </defs>
      <motion.circle key={tick} cx="60" cy="60" fill="url(#lg)" initial={{ r: 10, opacity: 1 }} animate={{ r: 50, opacity: 0.4 }} transition={{ duration: 1.2 }} />
      <circle cx="60" cy="60" r="10" fill="#f8f5ea" />
    </svg>
  );
}

export function GardenNote({ label, value }: { label: string; value: number }) {
  return (
    <p className="text-center text-xs text-ink-soft">
      {label}: <span className="font-bold text-ink">{fmt(value)}</span>
    </p>
  );
}
