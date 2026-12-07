import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GhiraasDB, useDatabase } from '@/lib/db';
import { seedContent, type ContentBundle } from '@/lib/content';
import { setDayConfigProvider } from '@/lib/activity';
import { defaultDayConfig } from '@/lib/time';

const contentDir = join(__dirname, '..', '..', 'public', 'content');

export function loadBundle(): ContentBundle {
  const read = (f: string) => JSON.parse(readFileSync(join(contentDir, f), 'utf8'));
  return { adhkar: read('verified_adhkar.json'), hadiths: read('hadith_sources.json'), rules: read('virtue_rules.json') };
}

let n = 0;
export async function freshDb(seed = true) {
  const instance = new GhiraasDB('test-' + Date.now() + '-' + n++);
  useDatabase(instance);
  setDayConfigProvider(() => ({ ...defaultDayConfig(), timeZone: 'Asia/Riyadh' }));
  if (seed) await seedContent(loadBundle());
  return instance;
}
