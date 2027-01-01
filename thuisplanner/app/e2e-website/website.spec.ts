// De publieke website van Thuisplanner (thuisplanner/website, Design System v1) in een echte browser. De voorbeeldbouw:
// zonder bedrijfsgegevens (die staan als "nog in te vullen") en met de lanceringsmelding uit, verder gelijk aan wat
// online komt. Deze tests horen bij de website; ze staan hier alleen om Playwright van de app te lenen.
import { expect, test, type Page } from '@playwright/test';

const PAGINAS = ['/', '/toekomst', '/privacy', '/privacy-app', '/mails', '/voorwaarden', '/bedrijfsgegevens'];
const PRIJSTEKST = 'Informatie over abonnementen en prijzen delen we op deze website zodra die bekend is.';

/** Houdt bij of de pagina iets van buiten probeert te laden, of de CSP iets tegenhoudt. */
function bewaak(page: Page) {
  const buiten: string[] = [];
  const csp: string[] = [];
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:5185/') && !r.url().startsWith('data:')) buiten.push(r.url()); });
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) csp.push(m.text()); });
  return { buiten, csp };
}

/** Een breed systeemlettertype: zonder Inter valt de site terug op de letter van het toestel, en die kan breder zijn. */
const breedLettertype = (page: Page) => page.evaluate(() => document.documentElement.style.setProperty('--font', 'Verdana, "DejaVu Sans", sans-serif'));

/** Alle zichtbare tekst onder 4,5:1 (grote tekst: 3:1), gemeten in de browser met de werkelijke achtergrond. */
const teWeinigContrast = (page: Page) => page.evaluate(() => {
  const vak = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgba = (k: string) => { vak.clearRect(0, 0, 1, 1); vak.fillStyle = k; vak.fillRect(0, 0, 1, 1); const d = vak.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (v: number[], a: number[]) => [0, 1, 2].map(i => v[i] * v[3] + a[i] * (1 - v[3])).concat(1);
  const lum = (k: number[]) => { const [r, g, b] = k.map(x => { const c = x / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const fout: string[] = [];
  const loper = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (loper.nextNode()) {
    const e = loper.currentNode.parentElement!, tekst = loper.currentNode.textContent!.trim();
    // De punt achter de naam is versiering, geen tekst.
    if (!tekst || e.matches('.branddot') || /^(SCRIPT|NOSCRIPT|OPTION|STYLE)$/.test(e.tagName) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || (e as HTMLButtonElement).disabled) continue;
    const s = getComputedStyle(e), lagen: number[][] = [];
    for (let o: Element | null = e; o; o = o.parentElement) { const k = rgba(getComputedStyle(o).backgroundColor); if (k[3] > 0) lagen.push(k); if (k[3] === 1) break; }
    const achter = lagen.reverse().reduce((a, k) => over(k, a), [255, 255, 255, 1]);
    const [x, y] = [lum(over(rgba(s.color), achter)), lum(achter)].sort((p, q) => q - p);
    const maat = parseFloat(s.fontSize), groot = maat >= 24 || (maat >= 18.66 && Number(s.fontWeight) >= 700);
    const c = (x + 0.05) / (y + 0.05);
    if (c < (groot ? 3 : 4.5)) fout.push(`${tekst.slice(0, 40)}: ${c.toFixed(2)}`);
  }
  return fout;
});

/** Hoeveel het kruis van een plusknop uit het midden staat, gemeten in de beeldpunten van een schermopname. */
async function kruisUitMidden(page: Page, knop: ReturnType<Page['locator']>) {
  await knop.scrollIntoViewIfNeeded();
  const beeld = (await knop.screenshot({ scale: 'device', animations: 'disabled' })).toString('base64');
  return page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const p = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = p.width; c.height = p.height;
    const x = c.getContext('2d')!; x.drawImage(p, 0, 0);
    const d = x.getImageData(0, 0, p.width, p.height).data;
    let l = 1e9, r = -1, t = 1e9, o = -1;
    // Alleen het binnenste deel: de hoeken van de uitsnede horen bij de achtergrond.
    for (let j = Math.ceil(p.height * .2); j < p.height * .8; j++) for (let i = Math.ceil(p.width * .2); i < p.width * .8; i++) {
      const n = (j * p.width + i) * 4;
      if (d[n] > 200 && d[n + 1] > 200 && d[n + 2] > 200) { l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, j); o = Math.max(o, j); }
    }
    const schaal = devicePixelRatio;
    return { x: ((l + r + 1) / 2 - p.width / 2) / schaal, y: ((t + o + 1) / 2 - p.height / 2) / schaal, breed: (r - l + 1) / schaal, hoog: (o - t + 1) / schaal };
  }, beeld);
}

test('elke pagina: past op het scherm, laadt niets van buiten, geen CSP-melding, alleen het eigen script op de homepage, geen cookies', async ({ page, context }) => {
  const b = bewaak(page);
  const breedte = page.viewportSize()!.width;
  for (const pad of PAGINAS) {
    const r = await page.goto(pad);
    expect(r?.status(), pad).toBe(200);
    expect(r?.headers()['content-security-policy'], pad).toContain("default-src 'none'");
    await expect(page.locator('h1')).toHaveCount(1);
    const breed = await page.evaluate(w => document.documentElement.scrollWidth - w, breedte);
    expect(breed, `${pad}: horizontaal scrollen`).toBeLessThanOrEqual(0);
    expect(await page.locator('script:not([type="application/ld+json"])').evaluateAll(x => x.map(e => e.getAttribute('src'))), pad).toEqual(pad === '/' ? ['/website.js'] : []);
  }
  expect(b.buiten).toEqual([]);
  expect(b.csp).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test('opening: kop, hoofdactie en foto; een telefoon laadt niet het grootste bestand', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meer rust.Samen thuis.');
  await expect(page.getByRole('main').getByRole('link', { name: 'Ontdek de app' })).toBeInViewport();
  const foto = page.locator('.heroimage img');
  await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect(await foto.evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(page.viewportSize()!.width <= 520 ? /gezin-(720|1080)\.webp$/ : /gezin-(1080|1536)\.webp$/);
  const doos = (await page.locator('.heroimage').boundingBox())!, beeld = (await foto.boundingBox())!;
  expect(Math.abs(doos.width - beeld.width)).toBeLessThan(1);
});

test('de knoppen en links op de homepage: elk brengt je naar iets wat bestaat', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Ontdek de app' }).click();
  await expect(page).toHaveURL(/#ontdek$/);
  await expect(page.locator('#zo-werkt-het')).toBeInViewport();
  await page.getByRole('main').getByRole('link', { name: 'Over de besloten test' }).click();
  await expect(page).toHaveURL(/#meedoen$/);
  await expect(page.locator('#meedoen')).toBeInViewport();
  // Elke eigen link op elke pagina: 200, en het anker bestaat.
  const gezien = new Set<string>();
  for (const pad of PAGINAS) {
    await page.goto(pad);
    for (const h of await page.locator('a[href]').evaluateAll(x => x.map(e => (e as HTMLAnchorElement).href))) gezien.add(h);
  }
  for (const h of [...gezien].filter(x => x.startsWith('http://127.0.0.1:5185/'))) {
    const u = new URL(h), r = await page.request.get(u.pathname);
    expect(r.status(), h).toBe(200);
    if (u.hash) expect(await r.text(), h).toContain(`id="${u.hash.slice(1)}"`);
  }
  expect([...gezien].filter(x => !x.startsWith('http://127.0.0.1:5185/')).every(x => x.startsWith('mailto:'))).toBe(true);
});

test('navigatie: breed de vier onderdelen in de kop, smal alleen de knop, zoals in het ontwerp', async ({ page }) => {
  await page.goto('/toekomst');
  const nav = page.getByRole('navigation', { name: 'Hoofdmenu' });
  if (page.viewportSize()!.width > 900) {
    await expect(nav.getByRole('link')).toHaveText(['Ontdek de app', 'Slim plannen', 'Samen thuis', 'Veelgestelde vragen']);
    await nav.getByRole('link', { name: 'Samen thuis' }).click();
    await expect(page).toHaveURL(/\/#samen$/);
    await expect(page.locator('#momenten')).toBeInViewport();
  } else await expect(nav).toBeHidden();
  await expect(page.getByRole('banner').locator('.kop-knop')).toBeVisible();
});

test('telefoon: alle onderdelen, afvinken, agenda in dag, week en maand, en de vier weergaven', async ({ page }) => {
  const b = bewaak(page);
  const fouten: string[] = []; page.on('pageerror', e => fouten.push(e.message));
  await page.goto('/#ontdek');
  const scherm = page.locator('#phonescreen');
  const tab = (naam: RegExp) => page.getByRole('tab', { name: naam });
  await expect(scherm).toContainText('Ons overzicht.');
  await tab(/^Taken/).click();
  await expect(tab(/^Taken/)).toHaveAttribute('aria-selected', 'true');
  await expect(scherm).toContainText('2 openstaande taken');
  await scherm.getByRole('button', { name: /Was opvouwen/ }).click();
  await expect(scherm).toContainText('1 openstaande taak');
  await expect(scherm.getByRole('button', { name: /Was opvouwen/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(scherm.getByRole('button', { name: /Was opvouwen/ })).toBeFocused();
  const nav = page.locator('.phonenav');
  await nav.getByRole('button', { name: 'Boodschappen' }).click();
  await expect(scherm).toContainText('3 van 5 gehaald');
  await nav.getByRole('button', { name: 'Agenda' }).click();
  for (const [m, t] of [['Week', 'Za 16'], ['Maand', 'Uitgelicht'], ['Dag', '17:30']]) {
    await scherm.getByRole('button', { name: m }).click();
    await expect(scherm).toContainText(t);
  }
  await nav.getByRole('button', { name: 'Meer' }).click();
  await scherm.getByRole('button', { name: 'Bekijk taken' }).click();
  await expect(scherm).toContainText('1 openstaande taak');
  for (const [v, t] of [['Tijdlijn', 'School ophalen'], ['Gezinsfocus', 'Milan'], ['Compact', 'Oma over 4 dagen'], ['Overzicht', '1 open']]) {
    await page.locator('.viewoptions').getByRole('button', { name: v }).click();
    await expect(scherm).toContainText(t);
  }
  expect(fouten).toEqual([]); expect(b.csp).toEqual([]); expect(b.buiten).toEqual([]);
});

test('telefoon: de accentkleur verandert alleen het voorbeeld, en elke kleur en elk scherm blijft leesbaar', async ({ page }) => {
  await page.goto('/#ontdek');
  const plus = page.locator('#quickadd');
  for (const [naam, kleur] of [['Blauw', 'rgb(56, 91, 122)'], ['Paars', 'rgb(128, 91, 130)'], ['Oker', 'rgb(165, 108, 56)'], ['Bosgroen', 'rgb(36, 91, 75)']]) {
    await page.getByRole('button', { name: naam }).click();
    await expect(plus).toHaveCSS('background-color', kleur);
    await expect(page.locator('.kop-knop')).toHaveCSS('background-color', 'rgb(36, 91, 75)');
    for (const s of ['today', 'agenda', 'tasks', 'more']) {
      await page.locator(`.featuretab[data-screen="${s}"]`).click();
      expect(await teWeinigContrast(page), `${naam}, ${s}`).toEqual([]);
    }
  }
});

test('snel toevoegen in de telefoon: leeg, annuleren met Escape, en een boodschap; code in de tekst blijft tekst', async ({ page }) => {
  await page.goto('/#ontdek');
  const plus = page.locator('#quickadd'), venster = page.getByRole('group', { name: 'Snel toevoegen' });
  await plus.click();
  await expect(venster.getByLabel('Wat wil je toevoegen?')).toBeFocused();
  await venster.getByRole('button', { name: 'Toevoegen' }).click();
  await expect(venster.getByRole('alert')).toHaveText('Vul eerst iets in.');
  await page.keyboard.press('Escape');
  await expect(venster).toHaveCount(0);
  await expect(plus).toBeFocused();
  await plus.click();
  await venster.getByLabel('Wat wil je toevoegen?').fill('<img src=x onerror=alert(1)>');
  await page.keyboard.press('Enter');
  await expect(page.locator('#phonescreen')).toContainText('<img src=x onerror=alert(1)>');
  await expect(page.locator('#phonescreen img')).toHaveCount(0);
  // Na herladen is alles weer zoals het was: niets is bewaard.
  await page.reload();
  await page.locator('.phonenav').getByRole('button', { name: 'Boodschappen' }).click();
  await expect(page.locator('#phonescreen .phone-check')).toHaveCount(5);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
});

test('slimme +: de voorbeelden, eigen tekst, twijfel en toevoegen; niets gaat naar buiten', async ({ page }) => {
  await page.goto('/#slim');
  const verzoeken: string[] = []; await page.waitForLoadState('networkidle'); page.on('request', r => verzoeken.push(r.url()));
  const uitkomst = page.locator('#smartresult'), demo = page.locator('#smartdemo');
  await expect(uitkomst.getByLabel('Onderdeel')).toHaveValue('Boodschappen');
  await demo.getByRole('button', { name: 'Tandarts morgen om 16:00' }).click();
  await expect(uitkomst.getByLabel('Onderdeel')).toHaveValue('Agenda');
  await expect(uitkomst.locator('.smartparsed')).toHaveText('DagmorgenTijd16:00');
  await demo.getByRole('button', { name: 'Stofzuigen' }).click();
  await expect(uitkomst.getByLabel('Onderdeel')).toHaveValue('Taken');
  await demo.getByRole('button', { name: 'Oma' }).click();
  await expect(uitkomst).toContainText('Even checken');
  await expect(uitkomst.getByRole('button', { name: 'Toevoegen in demo' })).toBeDisabled();
  await uitkomst.getByLabel('Onderdeel').selectOption('Verjaardagen');
  await uitkomst.getByRole('button', { name: 'Toevoegen in demo' }).click();
  await expect(uitkomst).toContainText('Toegevoegd aan verjaardagen in dit voorbeeld.');
  await expect(uitkomst).toContainText('Er is niets opgeslagen.');
  await demo.getByLabel('Typ een opdracht').fill('<b>koffie</b>');
  await page.keyboard.press('Enter');
  await expect(uitkomst.locator('.smarttitel')).toHaveText('<b>koffie</b>');
  await demo.getByLabel('Typ een opdracht').fill('  ');
  await demo.getByRole('button', { name: 'Bekijk voorstel' }).click();
  await expect(uitkomst).toHaveText('Typ eerst iets dat je wilt toevoegen.');
  expect(verzoeken).toEqual([]);
  expect(page.url()).toMatch(/\/#slim$/);
});

test('plusknoppen: het kruis staat precies in het midden, en de knop in het midden van de balk, bij elke breedte en lettergrootte', async ({ page }) => {
  for (const [breedte, letter] of [[320, 16], [320, 24], [page.viewportSize()!.width, 16], [page.viewportSize()!.width, 24]]) {
    await page.setViewportSize({ width: breedte, height: 900 });
    await page.goto('/');
    if (letter === 24) await breedLettertype(page);
    // Een grotere letter in de browser: de knop en het kruis mogen niet verschuiven.
    await page.evaluate(n => { for (const e of document.querySelectorAll<HTMLElement>('html, .phonenav small')) e.style.fontSize = n === 16 ? '' : `${e.matches('html') ? n : 13}px`; }, letter);
    for (const s of ['#quickadd', '.smartplus']) {
      const m = await kruisUitMidden(page, page.locator(s));
      expect(Math.abs(m.x), `${s} op ${breedte}`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(m.y), `${s} op ${breedte}`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(m.breed - m.hoog), `${s} op ${breedte}`).toBeLessThanOrEqual(1);
    }
    const midden = (r: { x: number; width: number }) => r.x + r.width / 2;
    const [balk, knop, telefoon] = await Promise.all(['.phonenav', '#quickadd', '#phone'].map(async s => (await page.locator(s).boundingBox())!));
    expect(Math.abs(midden(knop) - midden(balk))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(midden(knop) - midden(telefoon))).toBeLessThanOrEqual(0.5);
  }
});

test('de telefoon heeft vier gelijke ronde hoeken en knipt de inhoud netjes af; de balk blijft binnen het scherm', async ({ page }) => {
  await page.goto('/#ontdek');
  const vorm = await page.locator('#phone').evaluate(e => { const s = getComputedStyle(e); return [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius, s.overflow]; });
  expect(vorm).toEqual(['38px', '38px', '38px', '38px', 'hidden']);
  const [t, b] = [(await page.locator('#phone').boundingBox())!, (await page.locator('.phonenav').boundingBox())!];
  expect(b.x - t.x).toBeCloseTo(t.x + t.width - b.x - b.width, 0);
  expect(t.y + t.height - b.y - b.height).toBeGreaterThan(15);
});

test('toetsenbord: de onderdelen met de pijltjes, Home en End', async ({ page, isMobile }) => {
  test.skip(isMobile, 'alleen met een toetsenbord');
  await page.goto('/');
  await page.getByRole('tab', { name: /^Overzicht/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('tab', { name: /^Agenda/ })).toBeFocused();
  await expect(page.locator('#phonescreen')).toContainText('Januari 2027');
  await page.keyboard.press('End');
  await expect(page.locator('#phonescreen')).toContainText('Alles wat thuis samenkomt.');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /^Overzicht/ })).toBeFocused();
});

test('zonder JavaScript: het eerste scherm, de vragen en de tekst staan er gewoon', async ({ browser, page }) => {
  const c = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()!, baseURL: 'http://127.0.0.1:5185/' });
  const p = await c.newPage();
  await p.goto('/');
  await expect(p.locator('#phonescreen')).toContainText('Ons overzicht.');
  await expect(p.locator('.sectionheading noscript p')).toBeVisible();
  await p.getByText('Wat gebeurt er met mijn gegevens?').click();
  await expect(p.locator('#vertrouwen p')).toBeVisible();
  await c.close();
});

test('contrast: alle tekst op elke pagina minstens 4,5:1 (grote tekst 3:1)', async ({ page }) => {
  for (const pad of PAGINAS) {
    await page.goto(pad);
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
    expect(await teWeinigContrast(page), pad).toEqual([]);
  }
});

test('toekomstpagina: statusoverzicht met drie labels; AI alleen na een kwaliteitsproef', async ({ page }) => {
  await page.goto('/toekomst');
  const kolommen = page.locator('.status-kolom > .status');
  await expect(kolommen).toHaveText(['Gebouwd, in test', 'In ontwikkeling', 'Toekomstplan']);
  await expect(page.locator('.status-kolom').nth(0)).toContainText('Mijn spullen & documenten');
  await expect(page.locator('.status-kolom').nth(1)).toContainText('Meer weergaven van je overzicht');
  await expect(page.locator('.status-kolom').nth(2)).toContainText('Terugkerende taken');
  await expect(page.locator('.bouwsteen', { hasText: 'Slimme projecten' }).locator('.status')).toHaveText('Toekomstplan · AI-hulp pas na een kwaliteitsproef');
  await expect(page.locator('.bouwsteen', { hasText: 'tweede huishouden' }).locator('.status')).toHaveText('Toekomstplan');
});

test('prijzen: alleen de afgesproken tekst, bij de vragen', async ({ page }) => {
  await page.goto('/');
  const vraag = page.locator('details', { hasText: 'Wat gaat Thuisplanner kosten?' });
  await expect(vraag.locator('p')).toBeHidden();
  await vraag.locator('summary').click();
  await expect(vraag.locator('p')).toHaveText(PRIJSTEKST);
  await expect(page.getByRole('main')).not.toContainText('€');
});

test('lanceringsmelding uit: een eerlijke tekst, zonder formulier of Turnstile', async ({ page }) => {
  const b = bewaak(page);
  await page.goto('/#lancering');
  const band = page.locator('#lancering');
  await expect(band).toContainText('Aanmelden kan binnenkort');
  await expect(band).toContainText('Geen nieuwsbrief');
  await expect(band).not.toContainText('Laat je e-mailadres achter');
  await expect(page.locator('form, textarea, input[name], select[name], button[type="submit"]')).toHaveCount(0);
  expect(b.buiten).toEqual([]);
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

test('introductievideo: laadt pas na een tik, past op het scherm, en de gesproken tekst gaat open met het toetsenbord', async ({ page, request }) => {
  const video: string[] = [];
  page.on('request', r => { if (r.url().endsWith('.mp4')) video.push(r.url()); });
  await page.goto('/');
  const film = page.locator('#introductie video');
  await film.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  expect(video, 'geen video vóór het afspelen').toEqual([]);
  expect(await film.evaluate((v: HTMLVideoElement) => [v.paused, v.autoplay, v.controls, v.preload])).toEqual([true, false, true, 'none']);
  const r = (await film.boundingBox())!;
  expect(r.width / r.height).toBeCloseTo(16 / 9, 1);
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(r.width).toBeLessThanOrEqual(860);
  // De browser vraagt een video in delen op (Safari eist dat).
  const deel = await request.get('/media/introductie.mp4', { headers: { Range: 'bytes=100-199' } });
  expect([deel.status(), deel.headers()['content-type'], deel.headers()['content-range'], (await deel.body()).length]).toEqual([206, 'video/mp4', 'bytes 100-199/2362438', 100]);
  const kop = page.getByText('Lees de gesproken tekst');
  await kop.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Melk nodig? Tik op de plus,')).toBeVisible();
  // Tik op afspelen: dan pas vraagt de pagina de video op.
  await film.evaluate((v: HTMLVideoElement) => { v.muted = true; void v.play().catch(() => undefined); });
  await expect.poll(() => video.length).toBeGreaterThan(0);
});

test('toegankelijkheid: koppen in volgorde, afbeeldingen met alt, landmarks, en raakvlakken van minstens 44 px', async ({ page }) => {
  await page.goto('/');
  const niveaus = await page.locator('h1, h2, h3').evaluateAll(els => els.map(e => Number(e.tagName[1])));
  expect(niveaus[0]).toBe(1);
  for (let i = 1; i < niveaus.length; i++) expect(niveaus[i] - niveaus[i - 1], `kop ${i}`).toBeLessThanOrEqual(1);
  expect(await page.locator('img:not([alt])').count()).toBe(0);
  for (const rol of ['banner', 'main', 'contentinfo'] as const) await expect(page.getByRole(rol)).toHaveCount(1);
  await page.locator('.featuretab[data-screen="agenda"]').click();
  // Met het onzichtbare raakvlak (::after) erbij; links midden in een zin tellen niet mee.
  const klein = await page.locator('button:visible, summary:visible, input:visible, select:visible, header a:visible, footer a:visible, a.knop:visible').evaluateAll(els => els.map(e => {
    const r = e.getBoundingClientRect(), n = getComputedStyle(e, '::after');
    const erbij = n.position === 'absolute' && n.content !== 'none' && !e.matches('.centered-plus') ? -2 * parseFloat(n.top) : 0;
    return [e.textContent?.trim() || e.getAttribute('aria-label') || e.id, Math.round((r.height + Math.max(0, erbij)) * 10) / 10] as const;
  }).filter(([, h]) => h < 44));
  expect(klein).toEqual([]);
});

test('alleen licht: ook met een donker systeem blijft het ontwerp gelijk', async ({ browser }) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    const p = await browser.newPage({ colorScheme, baseURL: 'http://127.0.0.1:5185/' });
    for (const pad of ['/', '/privacy']) { await p.goto(pad); await expect(p.locator('body')).toHaveCSS('background-color', 'rgb(248, 248, 243)'); }
    await p.close();
  }
});

test('beweging: met "minder beweging" geen zacht scrollen en geen animaties; anders een korte overgang', async ({ page, browser }) => {
  await page.goto('/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
  await page.locator('.featuretab[data-screen="tasks"]').click();
  await expect(page.locator('#phonescreen .phone-list')).toHaveCSS('animation-name', 'none');
  const c = await browser.newContext({ reducedMotion: 'no-preference', baseURL: 'http://127.0.0.1:5185/' });
  const p = await c.newPage(); await p.goto('/');
  await p.locator('.featuretab[data-screen="tasks"]').click();
  await expect(p.locator('#phonescreen .phone-list')).toHaveCSS('animation-name', 'wissel');
  await c.close();
});

test('geen overloop en de grote knoppen binnen de marge, van 320 tot 1920 px', async ({ page }) => {
  // Eén keer laden per pagina en daarna de breedte veranderen; de posities in één keer uit de pagina gelezen.
  for (const [pad, breed] of PAGINAS.flatMap(x => [[x, false], [x, true]] as const)) {
    await page.goto(pad);
    if (breed) await breedLettertype(page);
    for (const breedte of [320, 360, 390, 430, 600, 768, 850, 1024, 1280, 1920]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      const m = await page.evaluate(w => ({
        over: document.documentElement.scrollWidth - w,
        buiten: [...document.querySelectorAll('main .knop, header .knop')].map(e => e.getBoundingClientRect())
          .filter(r => r.width > 0 && (r.left < 18 || r.right > w - 18)).length,
      }), breedte);
      expect(m, `${pad} op ${breedte}`).toEqual({ over: expect.any(Number), buiten: 0 });
      expect(m.over, `${pad} op ${breedte}`).toBeLessThanOrEqual(0);
    }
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
