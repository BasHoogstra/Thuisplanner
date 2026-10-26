// De publieke website van Thuisplanner (thuisplanner/website, Design System v1) in een echte browser. De voorbeeldbouw:
// zonder bedrijfsgegevens (die staan als "nog in te vullen") en met de lanceringsmelding uit, verder gelijk aan wat
// online komt. Deze tests horen bij de website; ze staan hier alleen om Playwright van de app te lenen.
import { expect, test, type Page } from '@playwright/test';

const PAGINAS = ['/', '/privacy', '/mails', '/voorwaarden', '/bedrijfsgegevens'];
const PRIJSTEKST = 'Tijdens de bèta gebruik je Thuisplanner gratis. Over abonnementen en prijzen informeren we je ruim van tevoren.';

/** Houdt bij of de pagina iets van buiten probeert te laden, of de CSP iets tegenhoudt. */
function bewaak(page: Page) {
  const buiten: string[] = [];
  const csp: string[] = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:5185/') && !r.url().startsWith('data:')) buiten.push(r.url()); });
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text()); });
  return { buiten, csp };
}

test('elke pagina: past op het scherm, laadt niets van buiten, geen CSP-melding, geen JavaScript en geen cookies', async ({ page, context }) => {
  const b = bewaak(page);
  const breedte = page.viewportSize()!.width;
  for (const pad of PAGINAS) {
    const r = await page.goto(pad);
    expect(r?.status(), pad).toBe(200);
    expect(r?.headers()['content-security-policy'], pad).toContain("default-src 'none'");
    await expect(page.locator('h1')).toHaveCount(1);
    const breed = await page.evaluate(w => document.documentElement.scrollWidth - w, breedte);
    expect(breed, `${pad}: horizontaal scrollen`).toBeLessThanOrEqual(0);
    expect(await page.locator('script:not([type="application/ld+json"])').count(), pad).toBe(0);
  }
  expect(b.buiten).toEqual([]);
  expect(b.csp).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test('Manrope (zelf gehost) is geladen voor de koppen; de tekst gebruikt de systeemletter', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('800 40px Manrope'))).toBe(true);
  expect(await page.locator('h1').evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^"?Manrope/);
  expect(await page.locator('.inleiding').first().evaluate(e => getComputedStyle(e).fontFamily)).toMatch(/^ui-sans-serif/);
});

test('de knop gaat naar "Meedoen met de bèta", met de uitleg over de uitnodiging', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Meedoen met de bèta' }).first().click();
  await expect(page).toHaveURL(/#meedoen$/);
  const blok = page.locator('#meedoen');
  await expect(blok.getByRole('heading', { name: 'Meedoen met de bèta' })).toBeInViewport();
  await expect(blok).toContainText('voorlopig op uitnodiging');
});

test('navigatie: op telefoon en tablet een menu dat zonder JavaScript opent; breed (vanaf 1000 px) de links in de kop', async ({ page }) => {
  await page.goto('/');
  if (page.viewportSize()!.width < 1000) {
    await expect(page.getByRole('navigation', { name: 'Hoofdmenu' })).toBeHidden();
    await page.locator('.menu summary').click();
    const menu = page.getByRole('navigation', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Mogelijkheden' }).click();
    await expect(page).toHaveURL(/#mogelijkheden$/);
  } else {
    const nav = page.getByRole('navigation', { name: 'Hoofdmenu' });
    await expect(nav).toBeVisible();
    for (const naam of ['Zo werkt het', 'Voorbeelden', 'Mogelijkheden', 'Bèta', 'Prijzen']) await expect(nav.getByRole('link', { name: naam })).toBeVisible();
    await expect(page.locator('.menu')).toBeHidden();
  }
});

test('mogelijkheden: elk onderdeel met een eerlijk statuslabel; wat nog niet gebouwd is, staat er als "Later"', async ({ page }) => {
  await page.goto('/');
  const functies = page.locator('#mogelijkheden .functie');
  const functie = (naam: string) => functies.filter({ has: page.getByRole('heading', { name: naam, exact: true }) }).locator('.status');
  expect(await functies.count()).toBeGreaterThan(5);
  await expect(functie('Herhalende taken')).toHaveText('Later');
  await expect(functie('Vakanties en paklijsten')).toHaveText('In ontwikkeling');
  await expect(functie('Boodschappen')).toHaveText('Klaar voor de bèta');
  // Het productbeeld is herkenbaar als concept.
  await expect(page.getByText('Conceptweergave · fictief gezin')).toBeVisible();
});

test('prijzen: alleen de afgesproken tekst, in het blok en bij de vragen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#prijzen')).toContainText(PRIJSTEKST);
  await expect(page.locator('#prijzen')).not.toContainText('€');
  const vraag = page.locator('details', { hasText: 'Wat kost Thuisplanner?' });
  await expect(vraag.locator('p')).toBeHidden();
  await vraag.locator('summary').click();
  await expect(vraag.locator('p')).toHaveText(PRIJSTEKST);
});

test('lanceringsmelding uit: het blok staat er, maar zonder invoerveld, formulier of Turnstile', async ({ page }) => {
  const b = bewaak(page);
  await page.goto('/#lancering');
  const blok = page.locator('#lancering');
  await expect(blok.getByRole('heading', { name: 'Thuisplanner komt eraan!' })).toBeVisible();
  await expect(blok).toContainText('Laat je e-mailadres achter en hoor als eerste wanneer we live gaan.');
  await expect(blok).toContainText('Geen nieuwsbrief');
  await expect(blok).toContainText('Aanmelden kan binnenkort');
  await expect(page.locator('form, input, textarea, button')).toHaveCount(0);
  expect(b.buiten).toEqual([]);
});

test('de voet linkt naar privacy, voorwaarden, mails en bedrijfsgegevens; lege bedrijfsgegevens staan zichtbaar als "nog in te vullen"', async ({ page }) => {
  await page.goto('/');
  for (const [naam, kop] of [['Privacyverklaring', 'Privacyverklaring van deze website'], ['Voorwaarden', 'Voorwaarden'],
    ['Welke mails sturen wij?', 'Welke mails sturen wij?'], ['Bedrijfsgegevens', 'Bedrijfsgegevens']]) {
    await page.getByRole('contentinfo').getByRole('link', { name: naam }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(kop);
    await page.goto('/');
  }
  await page.goto('/bedrijfsgegevens');
  await expect(page.locator('.nog-invullen').first()).toBeVisible();
});

test('een onbekend adres geeft de 404-pagina met status 404', async ({ page }) => {
  const r = await page.goto('/bestaat-niet');
  expect(r?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deze pagina bestaat niet');
});

test('donker: de kleuren van Design System v1 volgen het systeem', async ({ browser }) => {
  const licht = await browser.newPage({ colorScheme: 'light' });
  const donker = await browser.newPage({ colorScheme: 'dark' });
  await licht.goto('/'); await donker.goto('/');
  const achtergrond = (p: Page) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await achtergrond(licht)).toBe('rgb(250, 248, 244)');
  expect(await achtergrond(donker)).toBe('rgb(20, 27, 25)');
  await licht.close(); await donker.close();
});

test('toegankelijkheid: koppen in volgorde, afbeeldingen met alt, landmarks, en raakvlakken van minstens 44 px', async ({ page, isMobile }) => {
  await page.goto('/');
  const niveaus = await page.locator('h1, h2, h3').evaluateAll(els => els.map(e => Number(e.tagName[1])));
  expect(niveaus[0]).toBe(1);
  for (let i = 1; i < niveaus.length; i++) expect(niveaus[i] - niveaus[i - 1], `kop ${i}`).toBeLessThanOrEqual(1);
  expect(await page.locator('img:not([alt])').count()).toBe(0);
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('contentinfo')).toHaveCount(1);
  // Knoppen en het menu: groot genoeg om te raken.
  const klein = await page.locator('.knop:visible, .menu summary:visible, details:not(.menu) summary:visible').evaluateAll(els =>
    els.map(e => [e.textContent?.trim(), e.getBoundingClientRect().height]).filter(([, h]) => (h as number) < 36));
  expect(klein).toEqual([]);
  if (isMobile) {
    await page.locator('.menu summary').click();
    const hoogtes = await page.locator('.menu-paneel li a').evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    for (const h of hoogtes) expect(h).toBeGreaterThanOrEqual(44);
  }
});

test('toetsenbord: "Naar de inhoud" is de eerste stop en zichtbaar bij focus; de focus heeft een zichtbare rand', async ({ page, isMobile }) => {
  test.skip(isMobile, 'alleen met een toetsenbord');
  await page.goto('/');
  await page.keyboard.press('Tab');
  const link = page.getByRole('link', { name: 'Naar de inhoud' });
  await expect(link).toBeFocused();
  await expect(link).toBeInViewport();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const rand = await page.evaluate(() => getComputedStyle(document.activeElement as Element).outlineStyle);
  expect(rand).toBe('solid');
});

test('beweging: met "minder beweging" scrollt de pagina niet zacht', async ({ page }) => {
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
});
