import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BookHeart,
  BookOpen,
  CircleDot,
  Home,
  LayoutGrid,
  ListChecks,
  Moon,
  NotebookPen,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Sprout,
  Sun,
  SunMoon,
  WifiOff,
} from 'lucide-react';
import { useSettings } from '@/store/settings';
import { useOnline, useToday } from '@/hooks/data';
import { asset, cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui';

export const NAV = [
  { to: '/', label: 'الرئيسية', icon: Home, end: true },
  { to: '/tasbih', label: 'المسبحة', icon: CircleDot },
  { to: '/garden', label: 'غِراسي', icon: Sprout },
  { to: '/adhkar', label: 'الأذكار', icon: Sparkles },
  { to: '/quran', label: 'القرآن الكريم', icon: BookOpen },
  { to: '/duas', label: 'الأدعية', icon: BookHeart },
  { to: '/virtues', label: 'فضائل الأعمال', icon: ScrollText },
  { to: '/wird', label: 'الأوراد والأهداف', icon: ListChecks },
  { to: '/record', label: 'سجل أعمالي', icon: NotebookPen },
  { to: '/reports', label: 'التقارير', icon: BarChart3 },
  { to: '/settings', label: 'الإعدادات', icon: Settings },
];

const MOBILE = ['/', '/tasbih', '/garden', '/quran'];

function Logo() {
  return (
    <NavLink to="/" className="flex items-center gap-3" aria-label="غِراس — الرئيسية">
      <img src={asset('icon.svg')} alt="" className="h-10 w-10 rounded-xl shadow-lg shadow-emerald/20" />
      <div className="leading-tight">
        <div className="font-display text-xl font-bold text-ink">غِراس</div>
        <div className="text-[11px] text-gold-ink">رحلة نحو الآخرة</div>
      </div>
    </NavLink>
  );
}

function ThemeToggle() {
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const next = theme === 'auto' ? 'dark' : theme === 'dark' ? 'light' : 'auto';
  const Icon = theme === 'auto' ? SunMoon : theme === 'dark' ? Moon : Sun;
  const label = theme === 'auto' ? 'حسب الوقت' : theme === 'dark' ? 'ليلي' : 'نهاري';
  return (
    <button onClick={() => set({ theme: next })} className="rounded-xl p-2.5 text-ink-soft hover:bg-surface-2 hover:text-ink" aria-label={`المظهر: ${label}`} title={`المظهر: ${label}`}>
      <Icon size={19} />
    </button>
  );
}

/** time-of-day sky behind every page; colours shift gently from dawn to night */
function Ambient() {
  const { hour } = useToday();
  const effects = useSettings((s) => s.effects);
  const tint =
    hour < 5 ? 'from-[#0b1f2e]/0 via-[#0d2b34]/40' : hour < 8 ? 'from-[#f3c98b]/25 via-[#a8dcc1]/15' : hour < 16 ? 'from-[#a8dcc1]/20 via-[#27ae7a]/5' : hour < 19 ? 'from-[#d4b477]/25 via-[#c47e5a]/10' : 'from-[#1b3c55]/30 via-[#103d32]/20';
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={cn('absolute inset-0 bg-gradient-to-b to-transparent', tint)} />
      <div className="pattern-bg absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-emerald/10 blur-3xl" />
      {effects === 'full' && (
        <>
          <div className="animate-drift absolute top-16 h-16 w-72 rounded-full bg-white/10 blur-2xl dark:bg-white/[0.04]" />
          <div className="animate-drift absolute top-40 h-12 w-56 rounded-full bg-white/10 blur-2xl [animation-delay:-25s] [animation-duration:85s] dark:bg-white/[0.03]" />
        </>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const loc = useLocation();
  const online = useOnline();
  const role = useSettings((s) => s.role);
  const effects = useSettings((s) => s.effects);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => setMoreOpen(false), [loc.pathname]);
  const nav = role === 'user' ? NAV : [...NAV, { to: '/admin', label: 'لوحة الإدارة', icon: ShieldCheck }];

  return (
    <div className={cn('min-h-dvh', effects === 'off' && 'motion-off')}>
      <Ambient />
      {/* Desktop sidebar (right side in RTL) */}
      <aside className="no-print fixed inset-y-0 right-0 z-30 hidden w-64 flex-col border-l border-line bg-bg/70 px-4 py-6 backdrop-blur-xl lg:flex">
        <Logo />
        <nav className="no-scrollbar mt-8 flex-1 space-y-1 overflow-y-auto" aria-label="التنقل الرئيسي">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors',
                  isActive ? 'bg-accent/15 font-semibold text-ink shadow-[inset_-3px_0_0] shadow-gold' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-4 text-[11px] leading-relaxed text-ink-faint">اغرس اليوم، وارجُ الثمار في الآخرة.</p>
      </aside>

      {/* Top bar */}
      <header className="no-print sticky top-0 z-20 border-b border-line/60 bg-bg/60 backdrop-blur-xl lg:mr-64">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="hidden text-sm text-ink-soft lg:block">{nav.find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label}</div>
          <div className="flex items-center gap-1">
            {!online && (
              <span className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-ink-soft" role="status">
                <WifiOff size={13} /> دون اتصال — يُحفظ محلياً
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="lg:mr-64">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={effects === 'off' ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={effects === 'off' ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="mx-auto max-w-6xl px-4 pb-28 pt-6 lg:pb-12"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="no-print fixed inset-x-3 bottom-3 z-30 lg:hidden" aria-label="التنقل السريع">
        <div className="glass mx-auto flex max-w-md items-stretch justify-between rounded-2xl px-1.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-2xl">
          {nav
            .filter((n) => MOBILE.includes(n.to))
            .map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cn('flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px]', isActive ? 'bg-accent/15 text-ink' : 'text-ink-soft')}
              >
                <Icon size={20} />
                {label}
              </NavLink>
            ))}
          <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
            <DialogTrigger className="flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] text-ink-soft">
              <LayoutGrid size={20} />
              المزيد
            </DialogTrigger>
            <DialogContent title="كل الأقسام">
              <div className="grid grid-cols-3 gap-2">
                {nav.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface-2 p-3 text-center text-xs text-ink">
                    <Icon size={22} className="text-gold-ink" />
                    {label}
                  </NavLink>
                ))}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </nav>
    </div>
  );
}
