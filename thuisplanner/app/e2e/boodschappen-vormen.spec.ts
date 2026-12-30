import { expect, test, type Page } from '@playwright/test';
import { inElkeStijl, leesbaarOpGlas } from './hulp-stijl';

// De vier weergaven van het Boodschappen Designlab (30 december 2026). Vaste demo-klok, en een lijst in alle categorieën.
const START = './?nu=2026-10-10T11:20#/boodschappen';
const VIER = ['Winkelroute', 'Nu & later', 'Overzicht', 'Mijn boodschappen'] as const;
const DRUK = 'Brood, Rookvlees, Kipfilet, Pasta, Hagelslag, Chips, Appelsap, Diepvriesspinazie, Afwasmiddel, Tandpasta, Luiers, Kattenvoer, Meervoudig ongevulde familieverpakking';

async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await expect(p.getByRole('button', { name: `Weergave: ${naam}` })).toBeVisible();
}
async function druk(p: Page) {
  await p.getByRole('textbox', { name: 'Boodschappen toevoegen' }).fill(DRUK);
  await p.keyboard.press('Enter');
  await expect(p.getByRole('checkbox', { name: 'Kattenvoer' })).toBeVisible();
}
const breder = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth).then(b => b - p.viewportSize()!.width);
const teKlein = (p: Page, binnen: string) => p.locator(`${binnen} button:visible, ${binnen} label:visible`).evaluateAll(els => els
  .filter(e => { const r = e.getBoundingClientRect(); return !e.matches('.sr-only, .plus-rond') && (r.height < 43.5 || r.width < 43.5); }).map(e => e.getAttribute('aria-label') ?? e.textContent));
const lijst = (p: Page, naam: string) => p.getByRole('list', { name: naam, exact: true });

test.beforeEach(async ({ page }) => { await page.goto(START); });

for (const naam of VIER) test(`${naam}: past op elk scherm en alles is goed aan te tikken`, async ({ page }, info) => {
  await druk(page);
  await kies(page, naam);
  if (naam === 'Overzicht') await page.getByRole('button', { name: /^Zuivel & eieren/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Melk' })).toHaveCount(1);
  for (const breedte of [info.project.use.viewport!.width, 320]) {
    await page.setViewportSize({ width: breedte, height: 800 });
    expect(await breder(page)).toBeLessThanOrEqual(0);
    expect(await teKlein(page, '.boodschappen')).toEqual([]);
    // Een breder lettertype (zoals op Android of met grotere tekst) mag niets uit beeld duwen of afknippen.
    await page.addStyleTag({ content: '.breed, .breed * { font-family: Verdana, sans-serif !important; }' });
    await page.evaluate(() => document.documentElement.classList.add('breed'));
    expect(await breder(page)).toBeLessThanOrEqual(0);
    expect(await page.locator('.bv-tegel b, .bv-tabs button, .bv-kaart h3 span, .rij-titel').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent))).toEqual([]);
    await page.evaluate(() => document.documentElement.classList.remove('breed'));
  }
});

test('alles leesbaar in elke stijl, licht en donker', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobiel-390', 'één breedte is genoeg voor kleur');
  test.setTimeout(240_000);
  await druk(page);
  const naar = (naam: string) => page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: naam }).click();
  await naar('Overzicht');
  await inElkeStijl(page, async stijl => {
    await naar('Boodschappen');
    for (const naam of VIER) {
      await kies(page, naam);
      await leesbaarOpGlas(page.locator('.boodschappen'), '.kop-samenvatting, .weergave-knop, .dag-eerst > span:not(.tv-balk), .segment-knop, .segment-knop .teller, .bv-kaart h3 > span:last-of-type, .bv-kaart h3 small, .bv-tegel b, .bv-tegel small, .bv-balk > span, .bv-winkel b, .bv-winkel small, .bv-winkel .knop, .bv-voorlater, .dag-sectie-kop > *, .rij-titel, .rij-sub .plek, .rij-actie, .later-uitleg, .dag-klaar button > span, .mijn-aanpassen', `${naam} ${stijl}`, false);
    }
    await page.getByRole('button', { name: 'Aanpassen', exact: true }).click();
    await leesbaarOpGlas(page.locator('.snel-vel'), 'h2, h3, p, .bv-vormen button, .bv-delen span, .segment-knop, .bv-volgorde li > span:nth-child(2), .mijn-voet button:not(:disabled)', `Aanpassen ${stijl}`);
    await page.getByRole('button', { name: 'Klaar', exact: true }).click();
    await naar('Overzicht');
  });
});

test('één lijst: afvinken, voor later en toevoegen gelden in elke weergave', async ({ page }) => {
  await kies(page, 'Winkelroute');
  await page.getByRole('checkbox', { name: 'Melk' }).click();
  await expect(page.getByText('2 van 6 gehaald')).toBeVisible();
  await page.getByRole('button', { name: 'Meer voor Tomaten' }).click();
  await page.getByRole('dialog', { name: 'Tomaten' }).getByRole('button', { name: /^Later nodig/ }).click();
  await page.getByRole('group', { name: 'Welke lijst' }).getByRole('button', { name: /^Voor later/ }).click();
  await expect(lijst(page, 'Voor later')).toContainText('Tomaten');
  await kies(page, 'Nu & later');
  await expect(lijst(page, 'Gehaald')).toContainText('Melk');
  await lijst(page, 'Voor later').getByRole('button', { name: 'Tomaten nu kopen' }).click();
  await expect(lijst(page, 'Nu nodig')).toContainText('Tomaten');
  await kies(page, 'Mijn boodschappen');
  await expect(page.getByRole('region', { name: 'Groente & fruit' })).toContainText('Tomaten');
  await kies(page, 'Per categorie');
  await expect(page.getByRole('button', { name: /^Nu te kopen/ })).toHaveText('Nu te kopen 4');
});

test('Nu & later: naar Voor later springen, en winkelen zonder de weergave te verliezen', async ({ page }) => {
  await druk(page);
  await kies(page, 'Nu & later');
  await page.getByRole('button', { name: /producten voor later$/ }).click();
  await expect(page.getByRole('heading', { name: 'Voor later' })).toBeInViewport();
  await page.getByRole('button', { name: 'Start de winkelmodus' }).click();
  await expect(page.locator('.winkelmodus')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Winkelmodus sluiten' })).toBeFocused();
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Melk' }).click();
  await expect(page.getByText('17 nog te halen')).toBeVisible();
  await page.getByRole('button', { name: 'Winkelmodus sluiten' }).click();
  await expect(page.getByRole('button', { name: 'Weergave: Nu & later' })).toBeVisible();
  await expect(lijst(page, 'Gehaald')).toContainText('Melk');
});

test('Mijn boodschappen: vorm, onderdelen en volgorde, ook op 320 breed', async ({ page }) => {
  await kies(page, 'Mijn boodschappen');
  await page.getByRole('button', { name: 'Aanpassen', exact: true }).click();
  const v = page.getByRole('dialog', { name: 'Mijn boodschappen aanpassen' });
  await page.setViewportSize({ width: 320, height: 560 });
  await page.waitForTimeout(350);
  expect(await breder(page)).toBeLessThanOrEqual(0);
  expect(await teKlein(page, '.snel-vel')).toEqual([]);
  await v.getByRole('button', { name: 'Verplaats Zuivel & eieren omhoog' }).click();
  await v.getByRole('button', { name: 'Verplaats Zuivel & eieren omhoog' }).click();
  await v.getByRole('button', { name: 'Tegels' }).click();
  await v.getByRole('button', { name: 'Voor later eerst' }).click();
  await expect(v.getByRole('button', { name: 'Klaar' })).toBeInViewport({ ratio: 1 });
  await v.getByRole('button', { name: 'Klaar' }).click();
  await expect(page.locator('.bv-tegel').first()).toContainText('Zuivel & eieren');
  expect(await page.locator('.bv-mijn .dag-sectie').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))).toEqual(['Voor later', 'Nu nodig']);
  // De tegels vullen de breedte, en niets schuift over een ander onderdeel heen.
  expect((await page.locator('.bv-tegel').first().boundingBox())!.width).toBeGreaterThan(130);
  await page.getByRole('button', { name: 'Aanpassen', exact: true }).click();
  await v.getByRole('button', { name: 'Klaar' }).click();
  await page.locator('.bv-tegel').first().click();
  await expect(lijst(page, 'Zuivel & eieren')).toContainText('Melk');
  await page.getByRole('button', { name: '1 product gehaald' }).click();
  await expect(lijst(page, 'Gehaald')).toContainText('Wc-papier');
});

test('alles leeg: rustige teksten, geen lege onderdelen', async ({ page }) => {
  await kies(page, 'Nu & later');
  const nu = page.locator('.boodschap:not(.klaar) .vink-knop');
  for (let n = await nu.count(); n > 0; n--) { await nu.first().click(); await expect(nu).toHaveCount(n - 1); }
  await page.getByRole('button', { name: 'Mandje leegmaken' }).click();
  for (const naam of VIER) {
    await kies(page, naam);
    await expect(page.getByText('Niets meer nodig')).toBeVisible();
    await expect(page.locator('.dag-eerst, .bv-kaart, .bv-tegel, .bv-balk, .dag-sectie')).toHaveCount(0);
  }
  await kies(page, 'Winkelroute');
  await page.getByRole('button', { name: /^Gehaald/ }).click();
  await expect(page.getByText('Nog niets gehaald')).toBeVisible();
});
