import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { defaultDayConfig, type DayConfig } from '@/lib/time';

export interface Reminder {
  id: string;
  label: string;
  message: string;
  time: string; // HH:MM
  days: number[]; // 0-6, empty = every day
  enabled: boolean;
  link: string;
}

export interface SettingsState {
  theme: 'dark' | 'light' | 'auto';
  effects: 'full' | 'reduced' | 'off';
  scene: 'auto' | '3d' | '2d';
  haptics: boolean;
  sound: false; // no sounds/music by design
  latinDigits: boolean;
  fontScale: number;
  quranFontScale: number;
  wakeLock: boolean;
  tapGuardMs: number;
  autoAdvance: boolean;
  day: DayConfig;
  displayName: string;
  reminders: Reminder[];
  notificationsEnabled: boolean;
  shareHidesPersonal: boolean;
  apiUrl: string;
  authToken: string | null;
  account: { email: string; name: string } | null;
  role: 'user' | 'editor' | 'reviewer' | 'admin';
  onboarded: boolean;
  set: (p: Partial<Omit<SettingsState, 'set'>>) => void;
  setDay: (p: Partial<DayConfig>) => void;
  setReminder: (id: string, p: Partial<Reminder>) => void;
}

const defaultReminders: Reminder[] = [
  { id: 'morning', label: 'أذكار الصباح', message: 'خذ لحظة لذكر الله — أذكار الصباح', time: '06:30', days: [], enabled: false, link: '/adhkar/morning' },
  { id: 'evening', label: 'أذكار المساء', message: 'خذ لحظة لذكر الله — أذكار المساء', time: '16:30', days: [], enabled: false, link: '/adhkar/evening' },
  { id: 'wird', label: 'الورد القرآني', message: 'هل ترغب في إكمال وردك اليوم؟', time: '20:00', days: [], enabled: false, link: '/quran' },
  { id: 'istighfar', label: 'الاستغفار', message: 'لحظة استغفار هادئة', time: '13:00', days: [], enabled: false, link: '/tasbih?item=astaghfirullah' },
  { id: 'salawat', label: 'الصلاة على النبي ﷺ', message: 'صلِّ على النبي ﷺ', time: '12:00', days: [5], enabled: false, link: '/tasbih?item=salawat' },
  { id: 'rawatib', label: 'السنن الرواتب', message: 'هل سجّلت سننك الرواتب اليوم؟', time: '21:00', days: [], enabled: false, link: '/' },
  { id: 'witr', label: 'صلاة الوتر', message: 'اجعل آخر صلاتك بالليل وتراً', time: '22:00', days: [], enabled: false, link: '/' },
  { id: 'sleep', label: 'أذكار النوم', message: 'أذكار النوم قبل أن تغفو', time: '22:30', days: [], enabled: false, link: '/adhkar/sleep' },
  { id: 'goals', label: 'الأهداف الشخصية', message: 'هل ترغب في إكمال وردك اليوم؟', time: '19:00', days: [], enabled: false, link: '/wird' },
];

const prefersReducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'auto',
      effects: prefersReducedMotion ? 'reduced' : 'full',
      scene: 'auto',
      haptics: true,
      sound: false,
      latinDigits: false,
      fontScale: 1,
      quranFontScale: 1,
      wakeLock: true,
      tapGuardMs: 90,
      autoAdvance: true,
      day: defaultDayConfig(),
      displayName: '',
      reminders: defaultReminders,
      notificationsEnabled: false,
      shareHidesPersonal: true,
      apiUrl: (import.meta.env.VITE_API_URL as string | undefined) ?? '',
      authToken: null,
      account: null,
      role: 'user',
      onboarded: false,
      set: (p) => set(p),
      setDay: (p) => set((s) => ({ day: { ...s.day, ...p } })),
      setReminder: (id, p) => set((s) => ({ reminders: s.reminders.map((r) => (r.id === id ? { ...r, ...p } : r)) })),
    }),
    {
      name: 'ghiraas-settings',
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

export const getSettings = () => useSettings.getState();
