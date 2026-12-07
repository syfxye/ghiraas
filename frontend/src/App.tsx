import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AppShell } from '@/components/layout/AppShell';
import { ensureContent } from '@/lib/content';
import { setDayConfigProvider } from '@/lib/activity';
import { startAutoSync } from '@/lib/sync';
import { startReminderScheduler } from '@/lib/reminders';
import { asset, setLatinDigits } from '@/lib/utils';
import { useSettings, getSettings } from '@/store/settings';
import { useToday } from '@/hooks/data';
import { Button } from '@/components/ui';

const Dashboard = lazy(() => import('@/features/dashboard/DashboardPage'));
const Tasbih = lazy(() => import('@/features/tasbih/TasbihPage'));
const Garden = lazy(() => import('@/features/garden/GardenPage'));
const AdhkarIndex = lazy(() => import('@/features/adhkar/AdhkarIndex'));
const AdhkarSet = lazy(() => import('@/features/adhkar/AdhkarSetPage'));
const QuranIndex = lazy(() => import('@/features/quran/QuranIndex'));
const QuranReader = lazy(() => import('@/features/quran/QuranReader'));
const Duas = lazy(() => import('@/features/duas/DuasPage'));
const Virtues = lazy(() => import('@/features/virtues/VirtuesPage'));
const Wird = lazy(() => import('@/features/wird/WirdPage'));
const Record = lazy(() => import('@/features/record/RecordPage'));
const Reports = lazy(() => import('@/features/reports/ReportsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const Admin = lazy(() => import('@/features/admin/AdminPage'));

setDayConfigProvider(() => getSettings().day);

function useThemeEffects() {
  const theme = useSettings((s) => s.theme);
  const latin = useSettings((s) => s.latinDigits);
  const fontScale = useSettings((s) => s.fontScale);
  const { hour } = useToday();
  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'auto' && (hour >= 18 || hour < 6));
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#091F22' : '#F8F5EA');
  }, [theme, hour]);
  useEffect(() => setLatinDigits(latin), [latin]);
  useEffect(() => {
    document.documentElement.style.setProperty('--user-scale', String(fontScale));
    document.documentElement.style.fontSize = `${16 * fontScale}px`;
  }, [fontScale]);
}

function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3 text-ink-soft">
        <img src={asset('icon.svg')} alt="" className="h-14 w-14 animate-breathe rounded-2xl" />
        <span className="text-sm">لحظة سكينة…</span>
      </div>
    </div>
  );
}

export default function App() {
  useThemeEffects();
  const content = useQuery({ queryKey: ['content'], queryFn: async () => (await ensureContent(), true) });

  useEffect(() => {
    const stopSync = startAutoSync(() => ({ apiUrl: getSettings().apiUrl, token: getSettings().authToken }));
    const stopReminders = startReminderScheduler();
    return () => {
      stopSync();
      stopReminders();
    };
  }, []);

  if (content.isError)
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="space-y-3">
          <p className="font-display text-lg text-ink">تعذّر تحميل المحتوى لأول مرة.</p>
          <p className="text-sm text-ink-soft">يحتاج التطبيق اتصالاً واحداً لتنزيل مكتبة الأذكار، ثم يعمل دون إنترنت.</p>
          <Button variant="primary" onClick={() => content.refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      </div>
    );

  return (
    <AppShell>
      {content.isLoading ? (
        <Loading />
      ) : (
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tasbih" element={<Tasbih />} />
            <Route path="/garden" element={<Garden />} />
            <Route path="/adhkar" element={<AdhkarIndex />} />
            <Route path="/adhkar/:setId" element={<AdhkarSet />} />
            <Route path="/quran" element={<QuranIndex />} />
            <Route path="/quran/:surah" element={<QuranReader />} />
            <Route path="/duas" element={<Duas />} />
            <Route path="/virtues" element={<Virtues />} />
            <Route path="/wird" element={<Wird />} />
            <Route path="/record" element={<Record />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </Suspense>
      )}
    </AppShell>
  );
}
