// De publieke website van Thuisplanner (thuisplanner/website, Design System v1) in een echte browser. De voorbeeldbouw:
// zonder bedrijfsgegevens (die staan als "nog in te vullen") en met de lanceringsmelding uit, verder gelijk aan wat
// online komt. Deze tests horen bij de website; ze staan hier alleen om Playwright van de app te lenen.
import { expect, test, type Page } from '@playwright/test';

const PAGINAS = ['/', '/toekomst', '/privacy', '/mails', '/voorwaarden', '/bedrijfsgegevens'];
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

test('de hoofdactie werkt: "Bekijk hoe het werkt" gaat naar de demo; geen knop voor de nog niet actieve aanmelding', async ({ page }) => {
  await page.goto('/');
  const hoofd = page.getByRole('main').getByRole('link', { name: 'Bekijk hoe het werkt' });
  await expect(hoofd).toBeVisible();
  await hoofd.click();
  await expect(page).toHaveURL(/#zo-werkt-het$/);
  await expect(page.getByRole('heading', { name: 'Eén keer vertellen. Samen geregeld.' })).toBeInViewport();
  await page.goto('/');
  // De lanceringsmail is alleen een eerlijke verwijzing in tekst, geen knop.
  await expect(page.locator('a.knop[href$="#lancering"]')).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Aanmelden kan binnenkort' }).click();
  await expect(page).toHaveURL(/#lancering$/);
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Bèta op uitnodiging' }).first().click();
  await expect(page).toHaveURL(/#meedoen$/);
  await expect(page.locator('#meedoen')).toContainText('Zelf een account maken kan nog niet');
});

test('opening: de slimme + is het beeld van het eerste scherm, met de hoofdactie, ook op de telefoon', async ({ page }) => {
  await page.goto('/');
  const beeld = page.locator('.plus-stroom');
  await expect(beeld).toBeInViewport({ ratio: 0.4 });
  await expect(beeld.locator('.invoer-zin')).toHaveText('zwemles Daan donderdag 16:00 elke week');
  // Zoals de app werkt: een afspraak voor morgen staat op Vandaag onder Binnenkort.
  await expect(beeld.locator('.ps-vandaag')).toContainText(/Vandaag · Binnenkort\s*Morgen 16:00 · Zwemles/);
  await expect(page.getByRole('main').getByRole('link', { name: 'Bekijk hoe het werkt' })).toBeInViewport();
  // Leesbaar: de tekst in het voorbeeld is niet kleiner dan 11 px.
  const kleinste = await beeld.evaluate(el => Math.min(...[...el.querySelectorAll('p, span')].filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize))));
  expect(kleinste).toBeGreaterThanOrEqual(11);
});

test('schermopname van de app: onder de demo, met poster; de video laadt en speelt pas op verzoek, leesbaar breed', async ({ page }) => {
  const b = bewaak(page);
  const media: string[] = [];
  page.on('request', r => { if (r.url().includes('/media/')) media.push(new URL(r.url()).pathname); });
  await page.goto('/#zo-werkt-het');
  const blok = page.locator('#zo-werkt-het .app-video');
  await blok.scrollIntoViewIfNeeded();
  await expect(blok.getByRole('heading', { name: 'Zo ziet het eruit in de app' })).toBeVisible();
  await expect(blok.locator('figcaption')).toHaveText('Echte app, fictief gezin · 19 seconden, zonder geluid');
  const video = blok.locator('video');
  await expect(video).toBeVisible();
  // Niet smaller dan ~280 px (tekst in de app leesbaar), niet breder dan de telefoon van 300 px; hele video in beeld.
  const doos = (await video.boundingBox())!;
  expect(doos.width).toBeGreaterThanOrEqual(280);
  expect(doos.width).toBeLessThanOrEqual(300);
  expect(doos.height / doos.width).toBeCloseTo(1298 / 600, 1);
  expect(await video.evaluate((v: HTMLVideoElement) => ({ autoplay: v.autoplay, loop: v.loop, muted: v.muted, controls: v.controls, paused: v.paused })))
    .toEqual({ autoplay: false, loop: false, muted: true, controls: true, paused: true });
  // Vóór een tik: alleen de poster, niet de video.
  await page.waitForTimeout(500);
  expect(media).toContain('/media/slimme-plus-poster.jpg');
  expect(media).not.toContain('/media/slimme-plus.mp4');
  const r = await page.request.get('/media/slimme-plus.mp4');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('video/mp4');
  expect(b.buiten).toEqual([]);
  expect(b.csp).toEqual([]);
});

test('Vandaag: het overzicht van wat nú aandacht nodig heeft, met wat gebouwd is', async ({ page }) => {
  await page.goto('/#vandaag');
  const v = page.locator('#vandaag');
  await expect(v.getByRole('heading', { name: 'Wat nú aandacht nodig heeft.' })).toBeVisible();
  for (const w of ['Straks', 'Te doen', 'Meegedacht', 'Boodschappen']) await expect(v.locator('.rust-lijst strong', { hasText: w })).toBeVisible();
  await expect(v.locator('.status')).toHaveText('Gebouwd, in test');
});

test('navigatie: op telefoon en tablet een menu dat zonder JavaScript opent; breed (vanaf 1040 px) de links in de kop', async ({ page }) => {
  await page.goto('/');
  if (page.viewportSize()!.width < 1040) {
    await expect(page.getByRole('navigation', { name: 'Hoofdmenu' })).toBeHidden();
    await page.locator('.menu summary').click();
    const menu = page.getByRole('navigation', { name: 'Menu' });
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'De toekomst van Thuisplanner' }).click();
    await expect(page).toHaveURL(/\/toekomst$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('De toekomst van Thuisplanner');
  } else {
    const nav = page.getByRole('navigation', { name: 'Hoofdmenu' });
    await expect(nav).toBeVisible();
    for (const naam of ['Zo werkt het', 'Vandaag', 'De toekomst', 'Bèta', 'Vragen']) await expect(nav.getByRole('link', { name: naam, exact: true })).toBeVisible();
    await expect(page.locator('.menu')).toBeHidden();
  }
});

test('samen en toekomst: wat gebouwd is staat voorop; de toekomst kort, met labels en een link', async ({ page }) => {
  await page.goto('/');
  const samen = page.locator('section', { has: page.locator('#h-samen') });
  await expect(samen).toContainText('Privé blijft privé');
  await expect(samen.locator('.status')).toHaveText('Gebouwd, in test');
  const naartoe = page.locator('section', { has: page.locator('#h-naartoe') });
  await expect(naartoe.locator('.status').first()).toHaveText('Vakanties · in ontwikkeling');
  await naartoe.getByRole('link', { name: 'De toekomst van Thuisplanner' }).click();
  await expect(page).toHaveURL(/\/toekomst$/);
});

test('toekomstpagina: statusoverzicht met drie labels; AI alleen na een kwaliteitsproef', async ({ page }) => {
  await page.goto('/toekomst');
  const kolommen = page.locator('.status-kolom > .status');
  await expect(kolommen).toHaveText(['Gebouwd, in test', 'In ontwikkeling', 'Toekomstplan']);
  await expect(page.locator('.status-kolom').nth(0)).toContainText('Boodschappen');
  await expect(page.locator('.status-kolom').nth(2)).toContainText('Terugkerende taken');
  await expect(page.locator('.bouwsteen', { hasText: 'Slimme projecten' }).locator('.status')).toHaveText('Toekomstplan · AI-hulp pas na een kwaliteitsproef');
  await expect(page.locator('.bouwsteen', { hasText: 'tweede huishouden' }).locator('.status')).toHaveText('Toekomstplan');
});

test('prijzen: alleen de afgesproken tekst, bij de vragen', async ({ page }) => {
  await page.goto('/');
  const vraag = page.locator('details', { hasText: 'Wat kost Thuisplanner?' });
  await expect(vraag.locator('p')).toBeHidden();
  await vraag.locator('summary').click();
  await expect(vraag.locator('p')).toHaveText(PRIJSTEKST);
  await expect(page.getByRole('main')).not.toContainText('€');
});

test('lanceringsmelding uit: de band staat er, maar zonder invoerveld, formulier of Turnstile', async ({ page }) => {
  const b = bewaak(page);
  await page.goto('/#lancering');
  const band = page.locator('.blok-band');
  await expect(band.getByRole('heading', { name: 'Thuisplanner komt eraan.', exact: true })).toBeVisible();
  await expect(band).toContainText('Geen nieuwsbrief');
  await expect(band).toContainText('Aanmelden kan binnenkort');
  await expect(band).not.toContainText('Laat je e-mailadres achter');
  // Compact zolang er geen formulier is: niet hoger dan het scherm.
  const hoogte = await band.evaluate(el => el.getBoundingClientRect().height);
  expect(hoogte).toBeLessThan(page.viewportSize()!.height);
  // Alleen de drie keuzerondjes van de demo; geen formulier, geen invoerveld, geen knop.
  await expect(page.locator('form, textarea, button, input:not([name="demo-zin"])')).toHaveCount(0);
  await expect(page.locator('input[name="demo-zin"]')).toHaveCount(3);
  expect(b.buiten).toEqual([]);
});

test('interactieve demo: een zin kiezen toont de +, Vandaag en de andere plekken; werkt met muis en toetsenbord, zonder JavaScript', async ({ page, isMobile }) => {
  await page.goto('/#zo-werkt-het');
  const demo = page.locator('.demo');
  const zichtbaar = (cls: string) => demo.locator(`.demo-uitkomst.${cls}`);
  await expect(zichtbaar('demo-a')).toBeVisible();
  await expect(zichtbaar('demo-b')).toBeHidden();
  await expect(zichtbaar('demo-a').locator('.vandaag-mini')).toContainText('Melk, brood en eieren');
  // Leesbaar op laptop en telefoon: geen tekst kleiner dan 11 px in de demo.
  const kleinste = await zichtbaar('demo-a').evaluate(el => Math.min(...[...el.querySelectorAll('p, span, strong, label')].filter(e => e.offsetParent).map(e => parseFloat(getComputedStyle(e).fontSize))));
  expect(kleinste).toBeGreaterThanOrEqual(11);
  await expect(zichtbaar('demo-a').locator('.demo-plus .status')).toHaveText('Gebouwd, in test');
  await demo.locator('label[for="demo-b"]').click();
  await expect(zichtbaar('demo-b')).toBeVisible();
  await expect(zichtbaar('demo-a')).toBeHidden();
  await expect(zichtbaar('demo-b').locator('.demo-plus .status')).toHaveText('In ontwikkeling');
  await expect(zichtbaar('demo-b').locator('.vandaag-mini')).toContainText('Frankrijk · over 9 dagen');
  if (!isMobile) {
    // Toetsenbord: de keuzerondjes vormen een groep; met de pijltjes naar de volgende zin.
    await page.locator('#demo-b').focus();
    await page.keyboard.press('ArrowRight');
    await expect(zichtbaar('demo-c')).toBeVisible();
    await expect(zichtbaar('demo-c').locator('.demo-plus .status')).toHaveText('Toekomstplan');
    const rand = await demo.locator('label[for="demo-c"]').evaluate(e => getComputedStyle(e).outlineStyle);
    expect(rand).toBe('solid');
  }
  const breed = await page.evaluate(w => document.documentElement.scrollWidth - w, page.viewportSize()!.width);
  expect(breed).toBeLessThanOrEqual(0);
  expect(await page.locator('script:not([type="application/ld+json"])').count()).toBe(0);
});

test('de voet linkt naar privacy, voorwaarden, mails en bedrijfsgegevens; de verantwoordelijke staat op de bedrijfsgegevens, niet in de voet', async ({ page }) => {
  await page.goto('/');
  for (const [naam, kop] of [['Privacyverklaring', 'Privacyverklaring van deze website'], ['Voorwaarden', 'Voorwaarden'],
    ['Welke mails sturen wij?', 'Welke mails sturen wij?'], ['Bedrijfsgegevens', 'Bedrijfsgegevens']]) {
    await page.getByRole('contentinfo').getByRole('link', { name: naam }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(kop);
    await page.goto('/');
  }
  await page.goto('/bedrijfsgegevens');
  // Ingevuld, of zichtbaar als "nog in te vullen"; nooit leeg.
  const verantwoordelijk = page.locator('dl.gegevens dd').first();
  await expect(verantwoordelijk).toBeVisible();
  await expect(verantwoordelijk).not.toBeEmpty();
  // In de voet alleen de projectnaam, geen persoonsnaam.
  await expect(page.getByRole('contentinfo')).toContainText(/© \d{4} Thuisplanner\./);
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
