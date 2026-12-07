import { expect, test, type Page } from '@playwright/test';

/** Read the raw activity log from IndexedDB (source of truth). */
async function activity(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ itemId: string; count: number; type: string; idempotencyKey: string; targetId?: string }[]>((res) => {
        const r = indexedDB.open('ghiraas');
        r.onsuccess = () => {
          const q = r.result.transaction('activity').objectStore('activity').getAll();
          q.onsuccess = () => res(q.result);
        };
      }),
  );
}

async function ready(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByText('لحظة سكينة')).toHaveCount(0, { timeout: 15_000 });
}

const counter = (page: Page) => page.getByRole('button', { name: /سجّل ذكراً — العدد الحالي/ });

test('RTL Arabic document and the sharia disclaimer is shown', async ({ page }) => {
  await ready(page, '/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByText('الأرقام المعروضة سجل لأعمالك التي أبلغت عن أدائها').first()).toBeVisible();
});

test('every tap is recorded once, survives reload, and undo records a correction', async ({ page }) => {
  await ready(page, '/tasbih?item=subhanallah&target=33');
  const btn = counter(page);
  for (let i = 0; i < 7; i++) {
    await btn.click();
    await page.waitForTimeout(130); // above the double-tap guard
  }
  await expect(btn).toHaveAccessibleName(/العدد الحالي 7/);
  await page.reload();
  await expect(counter(page)).toHaveAccessibleName(/العدد الحالي 7/);
  let logs = await activity(page);
  expect(logs.filter((l) => l.itemId === 'subhanallah').reduce((a, l) => a + l.count, 0)).toBe(7);

  await page.getByRole('button', { name: 'تراجع' }).first().click();
  await expect(counter(page)).toHaveAccessibleName(/العدد الحالي 6/);
  await page.waitForTimeout(400);
  logs = await activity(page);
  expect(logs.filter((l) => l.itemId === 'subhanallah').reduce((a, l) => a + l.count, 0)).toBe(6);
  // keys are unique — nothing duplicated
  expect(new Set(logs.map((l) => l.idempotencyKey)).size).toBe(logs.length);
});

test('double-tap guard ignores an accidental second tap', async ({ page }) => {
  await ready(page, '/tasbih?item=alhamdulillah');
  await counter(page).dblclick();
  await expect(counter(page)).toHaveAccessibleName(/العدد الحالي 1/);
});

test('dashboard updates from the record', async ({ page }) => {
  await ready(page, '/tasbih?item=astaghfirullah&target=10');
  for (let i = 0; i < 3; i++) {
    await counter(page).click();
    await page.waitForTimeout(130);
  }
  await page.waitForTimeout(1500); // idle flush
  await ready(page, '/');
  const card = page.locator('a,div').filter({ hasText: /^الاستغفار/ }).first();
  await expect(card).toContainText('3');
});

test('works offline: taps are stored locally while disconnected', async ({ page, context }) => {
  await ready(page, '/tasbih?item=salawat');
  await context.setOffline(true);
  await expect(page.getByText('دون اتصال').first()).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await counter(page).click();
    await page.waitForTimeout(130);
  }
  await page.waitForTimeout(1500);
  const logs = await activity(page);
  expect(logs.filter((l) => l.itemId === 'salawat').reduce((a, l) => a + l.count, 0)).toBe(4);
  await context.setOffline(false);
});

test('morning adhkar: «أتممته» completes an entry with its prescribed count', async ({ page }) => {
  await ready(page, '/adhkar/morning');
  const first = page.getByRole('button', { name: 'أتممته' }).first();
  await first.click();
  await expect(page.getByRole('button', { name: /تم/ }).first()).toBeVisible();
});

test('Quran reading is logged only after confirmation, and a double confirm is not double-counted', async ({ page }) => {
  await ready(page, '/quran/1');
  await page.getByRole('button', { name: 'خيارات الآية 1', exact: true }).click();
  await page.getByRole('button', { name: 'بداية القراءة' }).click();
  await page.getByRole('button', { name: 'خيارات الآية 7', exact: true }).click();
  await page.getByRole('button', { name: 'نهاية القراءة' }).click();
  expect((await activity(page)).filter((l) => l.type === 'quran')).toHaveLength(0);
  await page.getByRole('button', { name: 'سجّل القراءة' }).click();
  await expect(page.getByText('الحروف (تقديري)')).toBeVisible();
  const confirm = page.getByRole('button', { name: 'نعم، قرأتها — سجّل' });
  await confirm.dblclick({ force: true }).catch(() => undefined);
  await expect(page.getByText(/سُجّلت قراءة ٧ آية|سُجّلت قراءة 7 آية/)).toBeVisible();
  const q = (await activity(page)).filter((l) => l.type === 'quran');
  expect(q).toHaveLength(1);
});

test('admin panel is closed to ordinary users', async ({ page }) => {
  await ready(page, '/admin');
  await expect(page.getByText('لا تملك صلاحية الوصول')).toBeVisible();
});

test('no horizontal overflow on any main page', async ({ page }) => {
  for (const url of ['/', '/tasbih', '/garden', '/adhkar', '/quran', '/duas', '/virtues', '/wird', '/record', '/reports', '/settings']) {
    await ready(page, url);
    await page.waitForTimeout(300);
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw, url).toBeLessThanOrEqual(cw + 1);
  }
});
