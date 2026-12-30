import { naarMeer } from './hulp-meer';
import { expect, test, type Page } from '@playwright/test';
import { weergaveIs } from './hulp-agenda';

// Agenda 2.0, variant A (besluit van 15 december 2026): te kiezen in Persoonlijke instellingen; de demo begint er met ?agenda=a in.
// Vaste demo-klok: zaterdag 10 oktober 2026, 11:20.
const START = './?nu=2026-10-10T11:20&agenda=a';
const isDesktop = (p: Page) => (p.viewportSize()?.width ?? 0) >= 960;

async function kies(p: Page, naam: string) {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  await expect(p.getByRole('button', { name: `Weergave: ${naam}`, exact: true })).toBeVisible();
}
async function geenHorizontaleScroll(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ page }) => {
  await page.goto(START);
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
});

test('A begint in de maand (A kent geen week); van de maand naar de dag en met één tik terug', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Weergave: Maand' })).toBeVisible();
  await kies(page, 'Dag');
  await page.getByRole('button', { name: 'Terug naar de maand Oktober' }).click();
  await expect(page.getByRole('button', { name: 'Weergave: Maand' })).toBeVisible();
});

test('Dag: taken bovenaan, afspraken op hun uur, een lijn op nu, en "Bezet" blijft "Bezet"', async ({ page }) => {
  await kies(page, 'Dag');
  await expect(page.getByRole('list', { name: 'Hele dag en taken' }).getByRole('checkbox', { name: 'Plantenbak water geven' })).toBeVisible();
  const raster = page.getByRole('list', { name: 'Afspraken met een tijd, zaterdag 10 oktober' });
  const y = async (naam: RegExp) => (await raster.getByRole('button', { name: naam }).boundingBox())!;
  const zwem = await y(/^Zwemles, 09:15/), voetbal = await y(/^Voetbal, 13:00/);
  expect(voetbal.y - zwem.y).toBeCloseTo(225, 0);   // 3 uur en 3 kwartier
  await expect(raster.getByRole('button', { name: /^Bezet, 15:00/ })).toHaveText(/^Bezet/);
  const nu = (await page.locator('.raster-nu').boundingBox())!;
  expect(nu.y - zwem.y).toBeCloseTo(125, 0);
  for (const b of await raster.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await raster.getByRole('button', { name: /^Voetbal/ }).click();
  await expect(page.getByRole('dialog')).toContainText('13:00 – 14:30');
  await page.keyboard.press('Escape');
  await geenHorizontaleScroll(page);
});

test('Dag: een dag verder, via de strip, en terug naar vandaag', async ({ page }) => {
  await kies(page, 'Dag');
  await page.getByRole('button', { name: 'Volgende dag' }).click();
  await expect(page.getByRole('list', { name: 'Afspraken met een tijd, zondag 11 oktober' }).getByRole('button', { name: /^Gym/ })).toBeVisible();
  await page.getByRole('button', { name: 'Volgende dag' }).click();   // maandag: de strip gaat mee naar de volgende week
  await page.getByRole('group', { name: 'Kies een dag' }).getByRole('button', { name: /^zaterdag 17 oktober/ }).click();
  await expect(page.locator('.raster-nu')).toHaveCount(0);
  await page.getByRole('button', { name: /^Naar vandaag/ }).click();
  await expect(page.locator('.raster-nu')).toHaveCount(1);
});

test('Meerdaags: dagen naast elkaar op dezelfde uren', async ({ page }) => {
  await kies(page, 'Meerdaags');
  await expect(page.locator('.raster-kolom')).toHaveCount(isDesktop(page) ? 4 : 2);
  const zwem = (await page.getByRole('button', { name: /^Zwemles, 09:15/ }).boundingBox())!, gym = (await page.getByRole('button', { name: /^Gym, 08:30/ }).boundingBox())!;
  expect(zwem.y - gym.y).toBeCloseTo(45, 0);
  expect(gym.x).toBeGreaterThan(zwem.x + zwem.width);
  // Ook in een smalle kolom staan de hele titel en de naam bij een taak er.
  for (const t of await page.locator('.raster-boven :is(.week-rij-titel, .week-wie-naam)').all()) expect(await t.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
  await geenHorizontaleScroll(page);
});

test('Lijst: alleen dagen met iets erop; een tik op de dagnaam opent de dag; verder kijken met één knop', async ({ page }) => {
  await kies(page, 'Lijst');
  await expect(page.getByRole('region', { name: 'zaterdag 17 oktober' })).toContainText('Zwemles');
  await expect(page.getByRole('region', { name: 'vrijdag 16 oktober' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'zaterdag 7 november' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Drie weken verder' }).click();
  await expect(page.getByRole('region', { name: 'zaterdag 7 november' })).toContainText('Zwemles');
  await page.getByRole('button', { name: 'Dagoverzicht zaterdag 17 oktober' }).click();
  await expect(page.getByRole('button', { name: 'Weergave: Dag' })).toBeVisible();
  await geenHorizontaleScroll(page);
});

test('het filter zit achter één knop, die de keuze noemt', async ({ page }) => {
  await kies(page, 'Dag');
  await page.getByRole('button', { name: 'Wiens agenda: Iedereen' }).click();
  await page.getByRole('dialog', { name: 'Wiens agenda' }).getByRole('button', { name: 'Kinderen' }).click();
  await expect(page.getByRole('button', { name: 'Wiens agenda: Kinderen' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Bezet, 15:00/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Voetbal, 13:00/ })).toBeVisible();
});

const maandKop = (p: Page) => p.locator('.agenda-kop .week-titel');

test('Maand: de maanden lopen door en de kop volgt; pijlen, Vandaag en eerdere maanden', async ({ page }) => {
  await expect(maandKop(page)).toContainText('Oktober 2026');
  const boven = async (naam: string) => (await page.getByRole('region', { name: naam }).boundingBox())!.y - (await page.locator('.agenda-kop').evaluate(e => e.getBoundingClientRect().bottom));
  expect(Math.abs(await boven('Oktober 2026'))).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Volgende maand' }).click();
  await expect(maandKop(page)).toContainText('November 2026');
  // Ver doorscrollen: er komen vanzelf maanden bij.
  for (let i = 0; i < 4; i++) { await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(150); }
  await expect(page.getByRole('region', { name: 'Oktober 2027' })).toBeAttached();
  await page.getByRole('button', { name: /^Naar vandaag/ }).click();
  await expect(maandKop(page)).toContainText('Oktober 2026');
  await expect(page.getByRole('button', { name: /^Naar vandaag/ })).toHaveCount(0);
  // Eerdere maanden komen erboven; wat je zag blijft op zijn plek.
  await page.evaluate(() => window.scrollTo(0, 0));
  const juli = page.getByRole('region', { name: 'Juli 2026' });
  const y = (await juli.boundingBox())!.y;
  await page.getByRole('button', { name: 'Eerdere maanden' }).click();
  await expect(page.getByRole('region', { name: 'Januari 2026' })).toBeAttached();
  expect(Math.abs((await juli.boundingBox())!.y - y)).toBeLessThanOrEqual(2);
  await geenHorizontaleScroll(page);
});

test('Maand: vier dichtheden; een tik op een dag opent die dag en terug brengt je in dezelfde maand', async ({ page }) => {
  const vak = page.getByRole('region', { name: 'Oktober 2026' }).getByRole('button', { name: /^zaterdag 10 oktober \(vandaag\): 4 afspraken, 3 taken$/ });
  const kiesMaand = async (naam: string) => {
    await page.getByRole('button', { name: /^Weergave: / }).click();
    await page.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  };
  await kiesMaand('Compact');
  await expect(vak.locator('.vak-stip')).toHaveCount(1);
  await kiesMaand('Gestapeld');
  await expect(vak.locator('.vak-balk')).toHaveCount(5);   // vier afspraken en één grijs balkje voor de taken
  await kiesMaand('Details');
  await expect(vak.locator('.vak-titel')).toHaveText(['Zwemles', 'Voetbal', 'Bezet']);
  await expect(vak.locator('.vak-nog')).toHaveText(['+1', '○ 3']);
  for (const b of await page.getByRole('region', { name: 'Oktober 2026' }).getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Volgende maand' }).click();
  await page.getByRole('button', { name: /^zaterdag 7 november:/ }).click();
  await expect(page.getByRole('button', { name: 'Weergave: Dag' })).toBeVisible();
  await page.getByRole('button', { name: 'Terug naar de maand November' }).click();
  await expect(maandKop(page)).toContainText('November 2026');
  if (!isDesktop(page)) {
    await kiesMaand('Met de dag eronder');
    await page.getByRole('cell').getByRole('button', { name: /^zaterdag 14 november/ }).click();
    await expect(page.getByRole('region', { name: 'zaterdag 14 november' })).toContainText('Zwemles');
    await expect(page.getByRole('button', { name: 'Weergave: Maand' })).toBeVisible();
  }
  await geenHorizontaleScroll(page);
});

test('zonder ?agenda=a blijft B de Agenda', async ({ page }) => {
  await page.goto('./?nu=2026-10-10T11:20');
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await expect(page.getByRole('group', { name: 'Wiens agenda' }).or(page.getByRole('button', { name: /^Wiens agenda: / }))).toBeVisible();
  await expect(page.locator('.agenda-a')).toHaveCount(0);
});

test('de keuze staat in Persoonlijke instellingen; van Meerdaags in A terug naar B geeft een gewone B-weergave', async ({ page }) => {
  await kies(page, 'Meerdaags');
  const menu = page.getByRole('navigation', { name: 'Hoofdnavigatie' });
  await naarMeer(page);
  await page.getByRole('button', { name: /Persoonlijke instellingen/ }).click();
  await page.getByRole('button', { name: /^Agenda en taken:/ }).click();
  const groep = page.getByRole('group', { name: 'Indeling van de agenda' });
  await expect(groep.getByRole('radio', { name: /^Maand en uren/ })).toBeChecked();
  await geenHorizontaleScroll(page);
  await groep.getByRole('radio', { name: /^Weeklijst/ }).check();
  await menu.getByRole('link', { name: 'Agenda' }).click();
  await expect(page.locator('.agenda-a')).toHaveCount(0);
  await weergaveIs(page, 'Dag');
});

test('Lijst: een dag openen vanuit een gescrolde lijst begint bovenaan de dag', async ({ page }) => {
  await kies(page, 'Lijst');
  await page.getByRole('button', { name: 'Drie weken verder' }).click();
  const dag = page.locator('.agenda-lijst .dag-knop').last();
  await dag.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  await dag.click();
  await expect(page.getByRole('button', { name: 'Weergave: Dag', exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('de bekeken maand blijft staan: bij een andere weergave en na een ander hoofdscherm', async ({ page }) => {
  const maand = page.locator('.week-titel');
  const menu = page.getByRole('navigation', { name: 'Hoofdnavigatie' });
  const weg = async () => {
    await menu.getByRole('link', { name: 'Boodschappen' }).click();
    await expect(page.locator('.agenda')).toHaveCount(0);
    await menu.getByRole('link', { name: 'Agenda' }).click();
  };
  await page.getByRole('button', { name: 'Volgende maand' }).click();
  await expect(maand).toContainText('November 2026');
  await weg();
  await expect(maand).toContainText('November 2026');
  // Ook na scrollen met de vinger of het wiel, zonder de pijlen.
  await page.locator('#maand-2026-12-01').evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - 60 }));
  await expect(maand).toContainText('December 2026');
  await weg();
  await expect(maand).toContainText('December 2026');
  // Een andere weergave begint in de bekeken maand.
  await kies(page, 'Dag');
  await expect(page.getByRole('button', { name: 'Terug naar de maand December' })).toBeVisible();
  await page.getByRole('button', { name: 'Terug naar de maand December' }).click();
  if (!isDesktop(page)) {
    await page.getByRole('button', { name: 'Vorige maand' }).click();
    await expect(maand).toContainText('November 2026');
    await page.getByRole('button', { name: /^Weergave: / }).click();
    await page.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: /^Met de dag eronder/ }).click();
    await expect(maand).toContainText('November 2026');
    await expect(page.getByRole('region', { name: 'zondag 1 november' })).toBeVisible();
  }
});

test('wie in de huidige maand blijft, houdt de gekozen dag; een tik op een dag in een andere maand opent die dag', async ({ page }) => {
  await kies(page, 'Dag');
  await page.getByRole('button', { name: 'Volgende dag' }).click();
  await page.getByRole('button', { name: 'Terug naar de maand Oktober' }).click();
  await kies(page, 'Dag');
  await expect(page.locator('.dag-regel')).toContainText('Zondag 11');
  await page.getByRole('button', { name: 'Terug naar de maand Oktober' }).click();
  await page.locator('#maand-2026-11-01').getByRole('button', { name: /^zaterdag 14 november/ }).click();
  await expect(page.locator('.dag-regel')).toContainText('Zaterdag 14');
  await expect(page.getByRole('button', { name: 'Terug naar de maand November' })).toBeVisible();
});

test('een tablet draaien houdt de bekeken maand, ook van en naar "Met de dag eronder"', async ({ page }) => {
  const staand = { width: 834, height: 1112 }, liggend = { width: 1112, height: 834 };
  const toont = async (maand: string) => {
    await expect(maandKop(page)).toContainText(maand);
    const blok = page.getByRole('region', { name: maand });
    if (await blok.count()) {
      await expect.poll(async () => Math.abs((await blok.boundingBox())!.y - await page.locator('.agenda-kop').evaluate(e => e.getBoundingClientRect().bottom))).toBeLessThanOrEqual(2);
    }
    await expect(maandKop(page)).toContainText(maand);
  };
  const scrolNaar = (id: string) => page.locator(id).evaluate(el => window.scrollBy({ top: el.getBoundingClientRect().top - document.querySelector('.agenda-kop')!.getBoundingClientRect().bottom }));
  await page.setViewportSize(staand);
  await toont('Oktober 2026');
  await scrolNaar('#maand-2026-12-01');
  await toont('December 2026');
  await page.setViewportSize(liggend);
  await expect(page.locator('.maand-doorlopend.details')).toBeVisible();
  await toont('December 2026');
  await page.setViewportSize(staand);
  await expect(page.locator('.maand-doorlopend.compact')).toBeVisible();
  await toont('December 2026');

  await page.getByRole('button', { name: /^Weergave: / }).click();
  await page.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: /^Met de dag eronder/ }).click();
  await page.getByRole('button', { name: 'Vorige maand' }).click();
  await toont('November 2026');
  await page.setViewportSize(liggend);
  await expect(page.locator('.maand-doorlopend.details')).toBeVisible();
  await toont('November 2026');
  await scrolNaar('#maand-2027-01-01');
  await toont('Januari 2027');
  await page.setViewportSize(staand);
  await expect(page.locator('.maand-gekozen')).toBeVisible();
  await toont('Januari 2027');
});

test('een liggende telefoon: de maand opent met de kop in beeld, en de kop blijft staan', async ({ page }) => {
  test.skip(isDesktop(page), 'gaat over een telefoon');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(START);
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  const kop = page.locator('.agenda-kop');
  const onderKop = () => kop.evaluate(e => e.getBoundingClientRect().bottom);
  await expect(page.getByRole('button', { name: 'Weergave: Maand' })).toBeInViewport();
  expect(await kop.evaluate(e => e.getBoundingClientRect().top)).toBe(0);
  await expect.poll(async () => Math.abs((await page.getByRole('region', { name: 'Oktober 2026' }).boundingBox())!.y - await onderKop())).toBeLessThanOrEqual(2);
  // De kop met de dagnamen is laag genoeg om te blijven staan: er blijft ruim plaats voor de maand.
  expect(await onderKop()).toBeLessThanOrEqual(390 / 4);
  await page.mouse.wheel(0, 600);
  await expect(page.getByRole('button', { name: 'Vorige maand' })).toBeInViewport();
  // De dag begint bovenaan, met de kop in beeld; die kop is hoger en scrolt mee, zoals in B.
  await kies(page, 'Dag');
  await expect(page.getByRole('button', { name: /^Terug naar de maand / })).toBeInViewport();
  expect(await kop.evaluate(e => getComputedStyle(e).position)).toBe('static');
});
