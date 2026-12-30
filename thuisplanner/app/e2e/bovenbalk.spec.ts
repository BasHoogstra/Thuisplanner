import { expect, test, type Page } from '@playwright/test';

// Premium-upgrade, basis: logo en accountmenu bovenaan, en een onderbalk die in elke stijl past en goed aan te tikken is.
const START = './?nu=2026-10-10T11:20#/vandaag';
const STIJLEN = ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken'];
const nav = (p: Page) => p.getByRole('navigation', { name: 'Hoofdnavigatie' });

test('het accountmenu: past in beeld, sluit met Escape en gaat naar de instellingen', async ({ page }) => {
  await page.goto(START);
  const knop = page.getByRole('button', { name: 'Accountmenu' });
  await knop.click();
  const menu = page.getByRole('dialog', { name: 'Eva' });
  await expect(menu).toContainText('Fictief gezin');
  const v = (await menu.boundingBox())!, w = page.viewportSize()!;
  expect(v.x).toBeGreaterThanOrEqual(0);
  expect(v.x + v.width).toBeLessThanOrEqual(w.width);
  expect(v.y + v.height).toBeLessThanOrEqual(w.height);
  for (const r of await menu.locator('.menu-rij').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(knop).toBeFocused();
  await knop.click();
  await menu.getByRole('button', { name: /^Persoonlijke instellingen/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Persoonlijke instellingen' })).toBeVisible();
});

/** Contrast van de tekst op de achtergrond van hetzelfde element, zoals de browser ze tekent. */
const contrast = (p: Page, kiezer: string) => p.locator(kiezer).evaluate(el => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const kleur = (lagen: string[]) => { c.clearRect(0, 0, 1, 1); for (const l of lagen) { c.fillStyle = l; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const licht = (k: number[]) => { const [r, g, b] = k.map(x => x / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const s = getComputedStyle(el), onder = getComputedStyle(document.querySelector('.nav')!).backgroundColor, body = getComputedStyle(document.body).backgroundColor;
  const [a, b] = [licht(kleur([body, onder, s.backgroundColor, s.color])), licht(kleur([body, onder, s.backgroundColor]))].sort((x, y) => y - x);
  return (a + .05) / (b + .05);
});

test('laptop: de gekozen bestemming is leesbaar in elke stijl, licht en donker', async ({ page }) => {
  if (page.viewportSize()!.width < 960) return;
  await page.goto(START);
  for (const stijl of STIJLEN) for (const modus of ['Licht', 'Donker']) {
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('radio', { name: modus, exact: true }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    await expect.poll(() => contrast(page, '.nav-item[aria-current="page"]'), { message: `${stijl} ${modus}` }).toBeGreaterThanOrEqual(4.5);
    // Ook met de muis erop.
    await page.locator('.nav-item[aria-current="page"]').hover();
    await page.waitForTimeout(200);
    expect(await contrast(page, '.nav-item[aria-current="page"]'), `${stijl} ${modus}, muis erop`).toBeGreaterThanOrEqual(4.5);
  }
});

test('320 px: ook met "Testomgeving" en een verbindingsprobleem blijven status en accountmenu in beeld', async ({ page }) => {
  if (page.viewportSize()!.width >= 960) return;
  await page.goto(START);
  await page.evaluate(() => {
    document.querySelector('.bovenbalk .demo-label')!.textContent = 'Testomgeving';
    document.querySelector('.bovenbalk-rechts')!.insertAdjacentHTML('afterbegin', '<span class="balk-status"><span class="sync-status offline">Geen verbinding</span><span class="balk-open">2 niet bevestigd</span></span>');
  });
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const k of ['.woordmerk', '.demo-label', '.sync-status', '.balk-open', '.account-knop']) {
      const v = (await page.locator('.bovenbalk ' + k).boundingBox())!;
      expect(v.x, `${k} op ${width}`).toBeGreaterThanOrEqual(0);
      expect(v.x + v.width, `${k} op ${width}`).toBeLessThanOrEqual(width);
    }
  }
});

test('draai je de telefoon met een open menu, dan blijft het menu helemaal in beeld', async ({ page }) => {
  if (page.viewportSize()!.width >= 960) return;
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(START);
  await page.locator('.account-knop').click();
  for (const [width, height] of [[390, 844], [320, 640], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => {
      const v = (await page.getByRole('dialog').boundingBox())!;
      return v.x >= 0 && v.y >= 0 && v.x + v.width <= width && v.y + v.height <= height;
    }, { message: `${width}x${height}` }).toBe(true);
  }
});

test('het logo brengt je terug naar het Overzicht', async ({ page }) => {
  await page.goto('./?nu=2026-10-10T11:20#/boodschappen');
  const logo = page.getByRole('link', { name: 'Thuisplanner, naar het Overzicht' });
  if (page.viewportSize()!.width >= 960) { await expect(logo).toBeHidden(); return; }   // daar staat het in de zijbalk
  await logo.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Goedemorgen, Eva');
});

for (const stijl of STIJLEN) {
  test(`${stijl}: de onderbalk past op 320 px, de plus staat erin en alles is minstens 44 px`, async ({ page }) => {
    await page.goto(START);
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).check();
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    if (page.viewportSize()!.width >= 960) { await expect(nav(page).getByRole('link')).toHaveCount(4); return; }
    for (const width of [page.viewportSize()!.width, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const balk = (await page.locator('.nav').boundingBox())!, plus = (await page.locator('.nav-plus').boundingBox())!;
      expect(balk.x).toBeGreaterThanOrEqual(0);
      expect(balk.x + balk.width).toBeLessThanOrEqual(width);
      expect(plus.y).toBeGreaterThanOrEqual(balk.y);
      expect(plus.y + plus.height).toBeLessThanOrEqual(balk.y + balk.height);
      for (const k of [page.locator('.nav-plus'), ...(await nav(page).getByRole('link').all())]) {
        const v = (await k.boundingBox())!;
        expect(Math.min(v.width, v.height)).toBeGreaterThanOrEqual(43.5);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
