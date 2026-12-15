import { expect, test, type Page } from '@playwright/test';
import { kiesDag, kiesWeergave, weergaveIs } from './hulp-agenda';

// W2 in de demo: op iPhone en tablet de weekstrip met de gekozen dag (Agenda stap 4, vervangt D5), op desktop zeven
// compacte kolommen (D6, tot stap 5). Per rij alleen tijd, titel (hoogstens twee regels, zonder afbreekstreepjes) en één
// persoonsmarkering; de rest staat in het detailvenster (W1). Vaste demo-klok: zaterdag 10 oktober 2026, 11:20; week 41
// heeft vier lege dagen achter elkaar.
const START = './?nu=2026-10-10T11:20';
const venster = (p: Page) => p.getByRole('dialog');
const isDesktop = (p: Page) => (p.viewportSize()?.width ?? 0) >= 960;

async function naarWeek(p: Page) {
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await kiesWeergave(p, 'Week');
  await expect(p.getByText('5 – 11 oktober · week 41')).toBeVisible();
}

async function geenHorizontaleScroll(p: Page) {
  const { breed, scherm } = await p.evaluate(() => ({ breed: document.documentElement.scrollWidth, scherm: window.innerWidth }));
  expect(breed, 'pagina is breder dan het scherm').toBeLessThanOrEqual(scherm);
}

test.beforeEach(async ({ page }) => {
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'file:'].includes(u.protocol)) throw new Error('Externe aanvraag: ' + r.url());
  });
  await page.goto(START);
  await naarWeek(page);
});

test('titels: hoogstens twee regels, zonder afbreekstreepjes, en de pagina scrollt niet opzij', async ({ page }) => {
  const titels = page.locator('.week-rij-titel');
  expect(await titels.count()).toBeGreaterThan(5);
  const metingen = await titels.evaluateAll(els => els.filter(e => (e as HTMLElement).offsetParent).map(e => {
    const s = getComputedStyle(e);
    return { regels: Math.round(e.getBoundingClientRect().height / parseFloat(s.lineHeight)), hyphens: s.hyphens, rechts: e.getBoundingClientRect().right, ouder: e.closest('li')!.getBoundingClientRect().right };
  }));
  for (const m of metingen) {
    expect(m.regels).toBeLessThanOrEqual(2);
    expect(m.hyphens).toBe('none');
    expect(m.rechts).toBeLessThanOrEqual(m.ouder + 0.5);
  }
  await geenHorizontaleScroll(page);
});

test('een rij toont tijd, titel en één persoonsmarkering; plek en eindtijd staan in het detailvenster', async ({ page }) => {
  const zwemles = page.getByRole('button', { name: /^Zwemles, 09:15/ });
  await expect(zwemles).toContainText('09:15');
  await expect(zwemles).toContainText('Daan');
  await expect(zwemles).not.toContainText('–');
  // Meer personen: de eerste met "+n" (de volledige lijst in het detailvenster).
  await page.getByRole('button', { name: 'Volgende week' }).click();
  await kiesDag(page, 'dinsdag 13 oktober');
  await expect(page.getByRole('button', { name: /^Ouderavond groep 4, / })).toContainText(/\+1/);
  await page.getByRole('button', { name: /^Ouderavond groep 4, / }).click();
  await expect(venster(page).getByRole('button', { name: /^Voor wie / })).toBeVisible();
  await expect(venster(page).getByRole('textbox', { name: 'Wat?' })).toHaveValue('Ouderavond groep 4');
});

test('desktop: elke dag een eigen kolom; iPhone en tablet: alleen de gekozen dag, de andere via de weekstrip', async ({ page }) => {
  if (isDesktop(page)) {
    await expect(page.locator('section.week-dag')).toHaveCount(7);
    await expect(page.getByRole('group', { name: 'Kies een dag' })).toHaveCount(0);
  } else {
    // Agenda stap 4 (vervangt D5): geen samengevoegde lege dagen meer, maar één dag tegelijk.
    await expect(page.locator('section.week-dag')).toHaveCount(1);
    await expect(page.getByRole('group', { name: 'Kies een dag' }).getByRole('button')).toHaveCount(7);
  }
  // In beide gevallen: elke dag is te openen en heeft een + (precies één zichtbare).
  for (const dag of ['maandag 5 oktober', 'donderdag 8 oktober', 'zondag 11 oktober']) {
    await kiesDag(page, dag);
    await expect(page.getByRole('button', { name: `Dagoverzicht ${dag}` })).toHaveCount(1);
    await expect(page.getByRole('button', { name: `Toevoegen op ${dag}` })).toHaveCount(1);
  }
  await kiesDag(page, 'dinsdag 6 oktober');
  await page.getByRole('button', { name: 'Dagoverzicht dinsdag 6 oktober' }).click();
  await weergaveIs(page, 'Dag');
});

test('de + van een lege dag opent de zin met die dag', async ({ page }) => {
  await kiesDag(page, 'woensdag 7 oktober');
  await page.getByRole('button', { name: 'Toevoegen op woensdag 7 oktober' }).click();
  await expect(venster(page).getByLabel('Wat wil je regelen?')).toBeVisible();
  await venster(page).getByLabel('Wat wil je regelen?').fill('Fietsen ophalen');
  await venster(page).getByRole('button', { name: 'Toevoegen' }).click();
  await expect(venster(page)).toBeHidden();
  await expect(page.locator('section.week-dag').and(page.getByRole('region', { name: /^woensdag 7 oktober$/ }))).toContainText('Fietsen ophalen');
});

test('een taak afvinken in de week, en terug', async ({ page }) => {
  // Agenda A7: een afgevinkte taak gaat naar de ingeklapte groep "n afgerond" van die dag; openklappen en terugzetten.
  const vink = page.getByRole('checkbox', { name: 'Plantenbak water geven' });
  await expect(vink).toHaveAttribute('aria-checked', 'false');
  await vink.click();
  await expect(vink).toBeHidden();
  const afgerond = page.getByRole('button', { name: /^2 afgerond op zaterdag 10 oktober, tonen$/ });
  await afgerond.click();
  await expect(page.getByRole('button', { name: /^2 afgerond op zaterdag 10 oktober, verbergen$/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(vink).toHaveAttribute('aria-checked', 'true');
  await vink.click();
  await expect(vink).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('button', { name: /^1 afgerond op zaterdag 10 oktober/ })).toBeVisible();
});

test('een lange naam of een lang label wordt afgekort en schuift niet over de titel; gewone namen staan er helemaal', async ({ page }) => {
  const afgekort = await page.locator('.week-wie-naam').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
  expect(afgekort).toEqual([]);
  await page.evaluate(() => {
    for (const e of document.querySelectorAll('.week-wie-naam')) e.textContent = 'Anna-Wilhelmina Geertruida';
    for (const e of document.querySelectorAll('.week .vakantie-label')) e.lastChild!.textContent = ' Schuur en zolder helemaal opruimen voor de verbouwing';
  });
  const fouten = await page.locator('.week-inhoud').evaluateAll(els => els.flatMap(el => {
    const titel = el.querySelector('.week-rij-titel')!.getBoundingClientRect(), rij = el.closest('li')!.getBoundingClientRect();
    return [...el.querySelectorAll('.week-wie, .vakantie-label')].map(x => x.getBoundingClientRect()).filter(r => r.width > 0)
      .filter(r => r.right > rij.right + 0.5 || (r.left < titel.right - 0.5 && r.right > titel.left && r.top < titel.bottom - 0.5 && r.bottom > titel.top + 0.5))
      .map(() => el.textContent);
  }));
  expect(fouten).toEqual([]);
  await geenHorizontaleScroll(page);
});
