import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** URL of a file in public/, respecting the deploy base path (e.g. /ghiraas/ on GitHub Pages). */
export function asset(path: string): string {
  return (import.meta.env.BASE_URL ?? '/') + path.replace(/^\//, '');
}

export function uid(): string {
  const c = (typeof crypto !== 'undefined' ? crypto : undefined) as Partial<Crypto> | undefined;
  if (c?.randomUUID) return c.randomUUID();
  // RFC 4122 v4 fallback (randomUUID is unavailable outside secure contexts); the server validates UUIDs
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

let latinDigits = false;
export function setLatinDigits(v: boolean) {
  latinDigits = v;
}

export function fmt(n: number, opts: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(latinDigits ? 'ar-u-nu-latn' : 'ar', { maximumFractionDigits: 1, ...opts }).format(n);
}

export function pct(n: number): string {
  return fmt(Math.round(n * 100)) + '٪';
}

export function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}

export function sum(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0);
}
