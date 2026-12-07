/**
 * Gentle, optional reminders. While the app (or its installed PWA) is open, a scheduler checks
 * every 30 s and shows a notification through the service worker. Background delivery while the
 * app is fully closed requires Web Push from the backend (documented in DEPLOYMENT_GUIDE.md).
 */
import { getSettings } from '@/store/settings';
import { zonedParts, localDateOf } from './time';
import { asset } from './utils';

const FIRED_KEY = 'ghiraas-reminders-fired';

function firedToday(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(FIRED_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export async function showNotification(title: string, body: string, link = '/') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker?.getRegistration?.();
  const opts: NotificationOptions = { body, icon: asset('icon.svg'), badge: asset('icon.svg'), tag: title, data: { link }, silent: true, dir: 'rtl', lang: 'ar' };
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
  return true;
}

export function checkReminders(now = new Date()) {
  const s = getSettings();
  if (!s.notificationsEnabled) return;
  const p = zonedParts(now, s.day.timeZone);
  const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  const today = localDateOf(now, s.day);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const fired = firedToday();
  for (const r of s.reminders) {
    if (!r.enabled || r.time !== hhmm) continue;
    if (r.days.length && !r.days.includes(dow)) continue;
    if (fired[r.id] === today) continue;
    fired[r.id] = today;
    void showNotification('غِراس', r.message, r.link);
  }
  localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
}

export function startReminderScheduler() {
  const t = window.setInterval(() => checkReminders(), 30_000);
  checkReminders();
  return () => window.clearInterval(t);
}
