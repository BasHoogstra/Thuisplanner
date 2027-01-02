import { expect, test, type Page } from '@playwright/test';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// De vier weergaven van het Vandaag Designlab (29 december 2026). Vaste demo-klok: een drukke zaterdag.
const DRUK = './?nu=2026-10-10T11:20#/vandaag';
const VIER = ['Tijdlijn', 'Gezinsfocus', 'Compact', 'Mijn Vandaag'] as const;

async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  const menu = p.getByRole('dialog', { name: 'Weergave' });
  await menu.getByRole('group', { name: 'Indeling' }).getByRole('radio', { name: new RegExp(`^${naam}`) }).check();
  await menu.getByRole('button', { name: 'Sluiten' }).click();
}
const venster = (p: Page) => p.getByRole('dialog', { name: 'Mijn Vandaag aanpassen' });
const volgorde = (p: Page) => venster(p).locator('.mijn-keuze label').allTextContents();
const past = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth).then(b => b - p.viewportSize()!.width);
// Het kruisje (.plus-rond) heeft een groter tikvlak dan het rondje zelf (::after).
const teLaag = (p: Page, waar: string) => p.locator(`${waar} button:visible, ${waar} select:visible, ${waar} label:visible`).evaluateAll(els => els
  .filter(e => !e.matches('.plus-rond')).filter(e => { const r = e.getBoundingClientRect(); return r.height < (e.closest('.meedenker') ? 38 : 43.5) || r.width < 43.5; }).map(e => e.getAttribute('aria-label') ?? e.textContent));

for (const naam of VIER) for (const dag of ['druk', 'rustig'] as const) {
  test(`${naam}, ${dag}: past op elk scherm en alles is goed aan te tikken`, async ({ page }, info) => {
    await page.goto(DRUK);
    if (dag === 'rustig') {
      await page.goto('./?nu=2026-10-10T11:20#/meer');
      await page.getByRole('button', { name: 'Rustige dag' }).click();
      await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
    }
    await kies(page, naam);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Goedemorgen, Eva!');
    for (const breedte of [info.project.use.viewport!.width, 320]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      expect(await past(page)).toBeLessThanOrEqual(0);
      expect(await teLaag(page, '.overzicht')).toEqual([]);
      // Een breder lettertype (zoals op Android of met grotere tekst) mag niets uit beeld duwen.
      await page.addStyleTag({ content: '.breed, .breed * { font-family: Verdana, sans-serif !important; }' });
      await page.evaluate(() => document.documentElement.classList.add('breed'));
      expect(await past(page)).toBeLessThanOrEqual(0);
      await page.evaluate(() => document.documentElement.classList.remove('breed'));
    }
  });
}

test('alles leesbaar in elke stijl, licht en donker', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobiel-390', 'één breedte is genoeg voor kleur');
  test.setTimeout(240_000);
  await page.goto(DRUK);
  for (const naam of VIER) {
    await kies(page, naam);
    await inElkeStijl(page, async stijl => {
      await leesbaarOpGlas(page.locator('.overzicht'), '.wie-chip > span:last-child, .dag-eerst span, .dag-eerst b, .dag-eerst small, .dag-sectie-kop > *, .dag-rij b, .dag-rij small, .te-laat, .dag-blok small, .gezin-tegel b, .gezin-tegel small, .dag-link, .dag-klaar span, .mijn-kaart h3, .mijn-mini strong, .mijn-mini > span, .mijn-aanpassen, .wie-letter, .tijdlijn-tijd', `${naam}, ${stijl}`, false);
    });
  }
  await inElkeStijl(page, async stijl => {
    await page.getByRole('button', { name: 'Aanpassen' }).click();
    await leesbaarOpGlas(page.locator('.snel-vel'), 'h2, .plus-uitleg, label span, select, .mijn-herstel, .plus-verstuur', stijl);
    await page.keyboard.press('Escape');
  });
});

test('hetzelfde item in elke weergave: afvinken en openen werken overal', async ({ page }) => {
  await page.goto(DRUK);
  await kies(page, 'Gezinsfocus');
  await page.getByRole('checkbox', { name: 'Plantenbak water geven' }).click();
  await expect(page.getByRole('checkbox', { name: 'Plantenbak water geven' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Uitklappen' }).click();
  await page.getByRole('checkbox', { name: 'Melk' }).click();
  await kies(page, 'Compact');
  await expect(page.getByRole('region', { name: 'Boodschappen' }).getByText('Pizzadeeg')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Boodschappen' }).getByText('Melk', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /afgerond/ }).click();
  await expect(page.getByRole('list', { name: 'Afgerond vandaag' }).getByText('Plantenbak water geven')).toBeVisible();
  await kies(page, 'Tijdlijn');
  await page.getByRole('button', { name: /^Voetbal, 13:00/ }).click();
  await expect(page.getByRole('dialog').getByRole('textbox').first()).toHaveValue('Voetbal');
});

test('Mijn Vandaag: verslepen, formaat, verbergen en herstellen', async ({ page }) => {
  await page.goto(DRUK);
  await kies(page, 'Mijn Vandaag');
  await page.getByRole('button', { name: 'Aanpassen' }).click();
  await page.waitForTimeout(350);
  const begin = await volgorde(page);
  const greep = (naam: string) => venster(page).locator('.mijn-keuze', { hasText: naam }).locator('.mijn-greep');
  const van = (await greep('Boodschappen').boundingBox())!, naar = (await greep('Eerstvolgende afspraak').boundingBox())!;
  await page.mouse.move(van.x + 22, van.y + 24);
  await page.mouse.down();
  await page.mouse.move(van.x + 22, van.y - 40, { steps: 4 });
  await page.mouse.move(naar.x + 22, naar.y + 10, { steps: 4 });
  expect(await volgorde(page)).toEqual(begin);        // pas bij loslaten
  await page.mouse.up();
  expect((await volgorde(page)).slice(0, 3)).toEqual(['Boodschappen', 'Eerstvolgende afspraak', 'Gezinsleden']);
  await venster(page).getByRole('combobox', { name: 'Formaat Boodschappen' }).selectOption('vol');
  await venster(page).getByRole('checkbox', { name: 'Gezinsleden' }).uncheck();
  expect(await teLaag(page, '.snel-vel')).toEqual([]);
  await page.setViewportSize({ width: 320, height: 560 });
  expect(await past(page)).toBeLessThanOrEqual(0);
  await expect(venster(page).getByRole('button', { name: 'Klaar' })).toBeInViewport({ ratio: 1 });
  await venster(page).getByRole('button', { name: 'Klaar' }).click();
  await expect(page.locator('.mijn-kaart').first()).toHaveAttribute('aria-label', 'Boodschappen');
  await expect(page.locator('.mijn-kaart').first()).not.toHaveClass(/half/);
  await expect(page.getByRole('region', { name: 'Gezinsleden' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Aanpassen' }).click();
  await venster(page).getByRole('button', { name: 'Herstel standaard' }).click();
  expect(await volgorde(page)).toEqual(begin);
});

test('Mijn Vandaag: de titels van de halve kaarten breken niet middenin een woord af', async ({ page }) => {
  await page.goto(DRUK);
  await kies(page, 'Mijn Vandaag');
  // Ook met bredere lettertypes dan het systeemlettertype van dit toestel: op de CI-runner is dat DejaVu Sans, zo breed als Verdana.
  await page.addStyleTag({ content: '.mijn-kaart h3 { font-family: var(--proef, var(--font)) !important; }' });
  for (const letter of ['', 'Arial, sans-serif', 'Verdana, sans-serif']) for (const breedte of [320, 340, 359, 360, 390]) {
    await page.evaluate(l => { document.documentElement.style.setProperty('--proef', l || 'var(--font)'); }, letter);
    await page.setViewportSize({ width: breedte, height: 800 });
    for (const naam of ['Gezinsleden', 'Boodschappen']) {
      const kop = page.getByRole('region', { name: naam, exact: true }).getByRole('heading', { level: 3 });
      const regels = await kop.evaluate(h => { const r = document.createRange(); r.selectNodeContents(h); return new Set([...r.getClientRects()].map(x => Math.round(x.top))).size; });
      expect(regels, `${naam} op ${breedte} px, lettertype ${letter || 'van het systeem'}`).toBe(1);
      // De titel loopt niet onder het pijltje door.
      const pijl = (await page.getByRole('button', { name: `Klap in: ${naam}` }).locator('svg').boundingBox())!;
      const rechts = await kop.evaluate(h => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().right; });
      expect(rechts, `${naam} op ${breedte} px`).toBeLessThanOrEqual(pijl.x + 1);
    }
  }
});

test('Mijn Vandaag: slepen met een vinger, de lijst scrolt mee aan de rand', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'alleen op een telefoon');
  await page.goto(DRUK);
  await kies(page, 'Mijn Vandaag');
  await page.getByRole('button', { name: 'Aanpassen' }).click();
  await page.waitForTimeout(350);
  const g = (await venster(page).locator('.mijn-greep').first().boundingBox())!, x = g.x + 22, y = g.y + 24;
  const rand = (await venster(page).locator('.plus-rest').boundingBox())!, onder = rand.y + rand.height - 12;
  const cdp = await page.context().newCDPSession(page);
  const raak = (type: string, op?: number) => cdp.send('Input.dispatchTouchEvent' as never, { type, touchPoints: op === undefined ? [] : [{ x, y: op }] } as never);
  await raak('touchStart', y);
  for (const d of [30, 90, 180]) { await raak('touchMove', y + d); await page.waitForTimeout(16); }
  await raak('touchMove', onder);
  await expect.poll(() => venster(page).locator('.plus-rest').evaluate(e => e.scrollHeight - e.clientHeight - e.scrollTop), { timeout: 10_000 }).toBeLessThan(3);
  await raak('touchEnd');
  await expect.poll(async () => (await volgorde(page)).at(-1)).toBe('Eerstvolgende afspraak');
});
