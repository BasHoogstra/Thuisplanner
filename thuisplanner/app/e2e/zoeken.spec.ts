import { expect, test, type Page } from '@playwright/test';

// Centraal zoeken: het zwevende zoekvenster (Zoek Designlab, variant B, goedgekeurd op 29 december 2026).
const START = './?nu=2026-10-10T11:20#/vandaag';
const STIJLEN = ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken'];
const smal = (p: Page) => p.viewportSize()!.width < 960;
const knop = (p: Page) => p.getByRole('button', { name: 'Zoeken', exact: true });
const vel = (p: Page) => p.getByRole('dialog', { name: 'Zoeken' });
const veld = (p: Page) => p.getByRole('textbox', { name: 'Zoek in Thuisplanner' });
const greep = (p: Page) => p.getByRole('button', { name: 'Zoekvenster vergroten of verkleinen' });
const rijen = (p: Page) => vel(p).locator('.zoek-rij');
/** De hoogte als deel van het scherm. */
const deel = async (p: Page) => (await vel(p).evaluate(e => (e as HTMLElement).offsetHeight / innerHeight));
const open = async (p: Page) => { await knop(p).click(); await expect(vel(p)).toBeVisible(); };

async function sleep(p: Page, dy: number, stappen = 12, rust = 120) {
  const g = (await greep(p).boundingBox())!, x = g.x + g.width / 2, y = g.y + g.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let i = 1; i <= stappen; i++) { await p.mouse.move(x, y + (dy * i) / stappen); if (rust) await p.waitForTimeout(8); }
  if (rust) await p.waitForTimeout(rust);
  await p.mouse.up();
}

test('opent op de helft, zweeft los van de randen, en alles is goed aan te tikken', async ({ page }) => {
  await page.goto(START);
  await open(page);
  expect(await deel(page)).toBeCloseTo(.5, 2);
  await page.waitForTimeout(350);
  const v = (await vel(page).boundingBox())!, w = page.viewportSize()!;
  if (smal(page)) { expect(v.x).toBe(10); expect(v.width).toBe(w.width - 20); expect(w.height - v.y - v.height).toBeCloseTo(12, 0); }
  else { expect(v.width).toBe(560); expect(v.x + v.width / 2).toBeCloseTo(w.width / 2, 0); }
  for (const c of ['Alles', 'Agenda', 'Taken', 'Spullen', 'Documenten', 'Boodschappen']) {
    expect((await vel(page).getByRole('button', { name: c, exact: true }).boundingBox())!.height, c).toBeGreaterThanOrEqual(44);
  }
  // Een klein kruisje heeft een groter tikvlak: 6 px ernaast raakt het nog.
  const s = (await vel(page).getByRole('button', { name: 'Sluiten' }).boundingBox())!;
  expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('aria-label'), [s.x - 5, s.y + 16])).toBe('Sluiten');
  await page.keyboard.press('Escape');
  await expect(vel(page)).toHaveCount(0);
  await expect(knop(page)).toBeFocused();
});

test('groeit bij veel uitkomsten tot hoogstens driekwart, en gaat terug als je het veld wist', async ({ page }) => {
  await page.goto(START);
  await open(page);
  await veld(page).fill('o');
  await expect.poll(() => deel(page)).toBeCloseTo(.75, 2);
  await vel(page).getByRole('button', { name: 'Wis zoekopdracht' }).click();
  await expect.poll(() => deel(page)).toBeCloseTo(.5, 2);
  await veld(page).fill('qqq');
  await expect(vel(page)).toContainText('Niets gevonden. Probeer een andere zoekterm.');
  expect(await deel(page)).toBeCloseTo(.5, 2);
});

test('slepen: omhoog groter, terug kleiner, en omlaag vegen sluit; tikken en pijltjes doen hetzelfde', async ({ page }) => {
  await page.goto(START);
  await open(page);
  const h = page.viewportSize()!.height;
  await page.waitForTimeout(350);
  await sleep(page, -h * .35);
  await expect.poll(() => deel(page)).toBeCloseTo(.75, 2);
  await page.waitForTimeout(350);
  await sleep(page, h * .15);
  await expect.poll(() => deel(page)).toBeCloseTo(.6, 1);
  await expect(vel(page)).toBeVisible();
  // Tikken op de greep, en de pijltjes.
  await greep(page).click();
  await expect(greep(page)).toHaveAttribute('aria-expanded', 'true');
  await page.waitForTimeout(350);
  await greep(page).click();
  await expect.poll(() => deel(page)).toBeCloseTo(.5, 2);
  await greep(page).press('ArrowUp');
  await expect.poll(() => deel(page)).toBeCloseTo(.6, 2);
  await page.waitForTimeout(350);
  // Een korte snelle veeg omlaag.
  await sleep(page, 90, 3, 0);
  await expect(vel(page)).toHaveCount(0);
  // Rustig helemaal omlaag slepen sluit ook.
  await open(page);
  await page.waitForTimeout(350);
  await sleep(page, h * .4);
  await expect(vel(page)).toHaveCount(0);
});

test('vegen met een vinger werkt ook', async ({ page }) => {
  test.skip(!smal(page), 'alleen op een telefoon');
  await page.goto(START);
  await open(page);
  await page.waitForTimeout(350);
  const g = (await greep(page).boundingBox())!, x = g.x + 36, y = g.y + 12;
  const cdp = await page.context().newCDPSession(page);
  const raak = (type: string, dy?: number) => cdp.send('Input.dispatchTouchEvent' as never, { type, touchPoints: dy === undefined ? [] : [{ x, y: y + dy }] } as never);
  await raak('touchStart', 0);
  for (const d of [-20, -80, -160, -240]) { await raak('touchMove', d); await page.waitForTimeout(16); }
  await raak('touchEnd');
  await expect.poll(() => deel(page)).toBeCloseTo(.75, 2);
  await page.waitForTimeout(350);
  const n = (await greep(page).boundingBox())!, y2 = n.y + 12 - y;
  await raak('touchStart', y2);
  for (const d of [20, 80, 160]) { await raak('touchMove', y2 + d); await page.waitForTimeout(16); }
  await raak('touchEnd');
  await expect(vel(page)).toHaveCount(0);
});

test('zoekt tijdens het typen, per categorie, zonder dubbele, en onthoudt wat je zocht', async ({ page }) => {
  await page.goto(START);
  await open(page);
  await expect(vel(page).getByText('Recent gezocht')).toHaveCount(0);
  await expect(vel(page).getByRole('region', { name: 'Misschien zoek je dit' }).locator('.zoek-rij')).toHaveCount(4);
  // Zwemles staat elke week in de Agenda en op het Overzicht: één uitkomst.
  await veld(page).pressSequentially('zwemle');
  await expect(rijen(page)).toHaveCount(1);
  await veld(page).fill('bezet');
  await expect(vel(page)).toContainText('Niets gevonden');
  await veld(page).fill('fiets');
  const aantal = await rijen(page).count();
  expect(aantal).toBeGreaterThan(2);
  await expect(vel(page).getByText(`${aantal} resultaten`).first()).toBeVisible();
  await vel(page).getByRole('button', { name: 'Taken', exact: true }).click();
  await expect(vel(page).getByRole('region', { name: 'Spullen' })).toHaveCount(0);
  await rijen(page).filter({ hasText: 'Fietsband Lotte plakken' }).click();
  await expect(vel(page)).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Taak' }).getByRole('textbox').first()).toHaveValue('Fietsband Lotte plakken');
  expect(page.url()).toContain('#/agenda');
  await page.keyboard.press('Escape');
  await open(page);
  await vel(page).getByRole('button', { name: 'fiets', exact: true }).click();
  await expect(veld(page)).toHaveValue('fiets');
  await expect(rijen(page)).toHaveCount(aantal);
  await veld(page).fill('');
  await vel(page).getByRole('button', { name: 'Wissen' }).click();
  await expect(vel(page).getByText('Recent gezocht')).toHaveCount(0);
});

test('elke soort uitkomst opent het goede onderdeel', async ({ page }) => {
  await page.goto(START);
  const kies = async (q: string, titel: string) => { await open(page); await veld(page).fill(q); await rijen(page).filter({ hasText: titel }).first().click(); await expect(vel(page)).toHaveCount(0); };
  const kop = (naam: RegExp) => expect(page.getByRole('heading', { level: 1, name: naam })).toBeVisible();
  await kies('tandarts', 'Tandarts');
  await expect(page.getByRole('dialog')).toContainText('Tandarts');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/agenda$/);
  await kies('mozz', 'Mozzarella');
  await expect(page).toHaveURL(/#\/boodschappen$/);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await kies('frankrijk', 'Frankrijk');
  await expect(page).toHaveURL(/#\/vakanties\/v-frankrijk$/);
  await kies('schuur', 'Schuur opruimen');
  await expect(page).toHaveURL(/#\/plannen\//);
  await kies('afwasser', 'Afwasser 3000');
  await kop(/Afwasser/);
  await expect(page).toHaveURL(/#\/spullen\/spul\//);
  await open(page);
  await vel(page).getByRole('button', { name: 'Documenten', exact: true }).click();
  await rijen(page).first().click();
  await expect(page).toHaveURL(/#\/spullen\/document\//);
});

test('320 px, lange tekst en een liggende telefoon: niets valt buiten beeld', async ({ page }) => {
  test.skip(!smal(page), 'alleen op een telefoon');
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto(START);
    await open(page);
    await veld(page).fill('e');
    await page.waitForTimeout(350);
    const v = (await vel(page).boundingBox())!;
    expect(v.y).toBeGreaterThanOrEqual(0);
    expect(v.y + v.height).toBeLessThanOrEqual(height);
    expect(await vel(page).locator('.zoek-inhoud').evaluate(e => [...e.querySelectorAll('.zoek-lijst')].every(l => l.scrollWidth <= l.clientWidth))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
    await page.goto('about:blank');
  }
});

test('elke stijl, licht en donker: tekst in het zoekvenster is leesbaar', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(START);
  for (const stijl of STIJLEN) for (const modus of ['Licht', 'Donker']) {
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('radio', { name: modus, exact: true }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    await open(page);
    await veld(page).fill('fi');
    await page.waitForTimeout(300);
    const laagst = await vel(page).evaluate(v => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const kleur = (lagen: string[]) => { c.clearRect(0, 0, 1, 1); for (const l of lagen) { c.fillStyle = l; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const licht = (k: number[]) => { const [r, g, b] = k.map(x => x / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
      // De donkerste en lichtste kant van het glas, met de pagina eronder.
      const body = getComputedStyle(document.body).backgroundColor;
      const glas = getComputedStyle(v).backgroundImage.match(/(?:color|rgba?)\([^()]*\)/g)!;
      let min = 99, wie = '';
      for (const e of v.querySelectorAll<HTMLElement>('h2, h3, .zoek-chip > span, .zoek-tussenkop > span, .zoek-tekst b, .zoek-tekst small, .zoek-tegel')) for (const g of glas) {
        const lagen: string[] = [];
        for (let x: HTMLElement | null = e; x && x !== v; x = x.parentElement) lagen.unshift(getComputedStyle(x).backgroundColor);
        const onder = [body, g, ...lagen];
        const [a, b] = [licht(kleur([...onder, getComputedStyle(e).color])), licht(kleur(onder))].sort((p, q) => q - p);
        const k = (a + .05) / (b + .05);
        if (k < min) { min = k; wie = e.className + ' ' + e.textContent; }
      }
      return { min, wie, glas: glas.length };
    });
    expect(laagst.glas).toBe(2);
    expect(laagst.min, `${stijl} ${modus}: ${laagst.wie}`).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press('Escape');
  }
});
