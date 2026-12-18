import { expect, test, type Locator, type Page } from '@playwright/test';
import { weergaveIs } from './hulp-agenda';

// Agenda 2.0: elke andere weergave begint bovenaan, waar je ook vandaan komt; binnen een weergave springt het scherm niet.
// De pagina is hier kunstmatig lang, zodat elke weergave ver te scrollen is en een vergeten overgang altijd opvalt.
const START = './?nu=2026-10-10T11:20';
// A: de keuzes in het venster. Compact en Details zijn de doorlopende maand; "Met de dag eronder" is er niet op de laptop.
const DOORLOPEND = ['Compact', 'Details'];
const A = [...DOORLOPEND, 'Met de dag eronder', 'Dag', 'Meerdaags', 'Lijst', 'Taken'];
const breed = (p: Page) => (p.viewportSize()?.width ?? 0) >= 960;
const B = ['Week', 'Dag', 'Maand', 'Taken'] as const;

/** Alle geordende paren achter elkaar: elke weergave vanuit elke andere. */
const paren = <T>(w: readonly T[]) => w.flatMap(van => w.filter(naar => naar !== van).map(naar => [van, naar] as const));

async function open(p: Page, adres: string) {
  await p.goto(adres);
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await p.addStyleTag({ content: '.agenda { min-height: 4000px }' });
}
/** Klikken zonder dat Playwright er eerst heen scrolt: anders staat de pagina al bovenaan voordat de wisseling begint. */
const tik = (l: Locator) => l.dispatchEvent('click');
const hoogte = (p: Page) => p.evaluate(() => window.scrollY);
async function scrol(p: Page) {
  await p.evaluate(() => window.scrollTo({ top: 700 }));
  expect(await hoogte(p)).toBe(700);
}
const bovenaan = (p: Page, stap: string) => expect.poll(() => hoogte(p), { message: stap }).toBe(0);
async function kiesA(p: Page, naam: string) {
  await tik(p.getByRole('button', { name: /^Weergave: / }));
  await tik(p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }));
  await expect(p.getByRole('button', { name: `Weergave: ${/^(Dag|Meer|Lijst|Taken)/.test(naam) ? naam : 'Maand'}`, exact: true })).toBeVisible();
}
/** De maand in de kop: de titel, of die op de knop "Terug naar de maand". Taken heeft er geen. */
const maandInKop = (p: Page) => p.locator('.agenda-titelrij').evaluate(e => (e.textContent ?? '').match(/Januari|Februari|Maart|April|Mei|Juni|Juli|Augustus|September|Oktober|November|December/)?.[0]);
/** De doorlopende maand begint met de bekeken maand direct onder de vaste kop; de rest bovenaan. */
async function beginA(p: Page, naam: string, stap: string) {
  if (!DOORLOPEND.includes(naam)) return bovenaan(p, stap);
  await expect.poll(async () => {
    const maand = await maandInKop(p);
    return p.evaluate(m => {
      const blok = [...document.querySelectorAll('.maand-blok')].find(b => b.getAttribute('aria-label')?.startsWith(m!));
      const kop = document.querySelector('.agenda-kop')!;
      return Math.abs(blok!.getBoundingClientRect().top - (getComputedStyle(kop).position === 'sticky' ? kop.getBoundingClientRect().bottom : (kop as HTMLElement).offsetHeight));
    }, maand);
  }, { message: stap }).toBeLessThanOrEqual(2);
}

async function kiesB(p: Page, naam: typeof B[number]) {
  const tab = p.getByRole('tab', { name: naam, exact: true });
  if (await tab.count()) await tik(tab); else {
    await tik(p.getByRole('button', { name: /^Weergave: / }));
    await tik(p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }));
  }
  await weergaveIs(p, naam);
}
/** De weeklijst op iPhone en tablet begint bij de gekozen dag (stap 3), direct onder de vaste kop; de rest bovenaan. */
async function beginB(p: Page, naam: typeof B[number], stap: string) {
  if (naam !== 'Week' || breed(p)) return bovenaan(p, stap);
  await expect.poll(() => p.evaluate(() => Math.abs(document.getElementById('week-2026-10-10')!.getBoundingClientRect().top
    - document.querySelector('.agenda-kop')!.getBoundingClientRect().bottom)), { message: stap }).toBeLessThanOrEqual(2);
}

test('A: elke weergave vanuit elke andere begint bovenaan', async ({ page }) => {
  test.setTimeout(150_000);
  await open(page, `${START}&agenda=a`);
  for (const [van, naar] of paren(A.filter(w => !breed(page) || w !== 'Met de dag eronder'))) {
    await kiesA(page, van);
    await scrol(page);
    await page.waitForTimeout(50);   // de kop volgt het scrollen in de volgende tekening
    const maand = await maandInKop(page);
    await kiesA(page, naar);
    await beginA(page, naar, `${van} → ${naar}`);
    if (van !== 'Taken' && naar !== 'Taken') expect(await maandInKop(page), `${van} → ${naar}: de bekeken maand`).toBe(maand);
  }
});

test('A: ook met de terugknop naar de maand en met een dagnaam in de lijst', async ({ page }) => {
  await open(page, `${START}&agenda=a`);
  for (const van of ['Dag', 'Meerdaags', 'Lijst']) {
    await kiesA(page, van);
    await scrol(page);
    await tik(page.getByRole('button', { name: /^Terug naar de maand/ }));
    await expect(page.getByRole('button', { name: 'Weergave: Maand', exact: true })).toBeVisible();
    await beginA(page, 'Compact', `${van} → terug naar de maand`);
  }
  await kiesA(page, 'Lijst');
  await scrol(page);
  await tik(page.locator('.agenda-lijst .dag-knop').last());
  await expect(page.getByRole('button', { name: 'Weergave: Dag', exact: true })).toBeVisible();
  await bovenaan(page, 'Lijst → dagnaam');
});

test('B: elke weergave vanuit elke andere begint bovenaan, ook via een dagnaam in de week', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, START);
  for (const [van, naar] of paren(B)) {
    await kiesB(page, van);
    await scrol(page);
    await kiesB(page, naar);
    await beginB(page, naar, `${van} → ${naar}`);
  }
  await kiesB(page, 'Week');
  await scrol(page);
  await tik(page.locator('.week .dag-knop').last());
  await expect(page.locator('.dag-raster')).toBeVisible();
  await bovenaan(page, 'Week → dagnaam');
});

test('een andere dag binnen dezelfde weergave laat dezelfde uren in beeld', async ({ page }) => {
  await open(page, `${START}&agenda=a`);
  const uren = () => page.locator('.raster-uren').evaluate(e => e.getBoundingClientRect().top);
  for (const w of ['Dag', 'Meerdaags']) {
    await kiesA(page, w);
    await scrol(page);
    const plek = await uren();
    for (const knop of ['Volgende dag', 'Vorige dag']) {
      await tik(page.getByRole('button', { name: knop }));
      await page.waitForTimeout(150);
      expect(Math.abs(await uren() - plek), `${w}: ${knop}`).toBeLessThanOrEqual(2);
    }
  }
});
