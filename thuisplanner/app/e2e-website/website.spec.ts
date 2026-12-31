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

test('de hoofdactie werkt: "Bekijk hoe het werkt" gaat naar de uitleg; geen knop voor de nog niet actieve aanmelding', async ({ page }) => {
  await page.goto('/');
  const hoofd = page.getByRole('main').getByRole('link', { name: 'Bekijk hoe het werkt' });
  await expect(hoofd).toBeVisible();
  await hoofd.click();
  await expect(page).toHaveURL(/#zo-werkt-het$/);
  await expect(page.getByRole('heading', { name: 'Eén keer invoeren. Samen geregeld.' })).toBeInViewport();
  await page.goto('/');
  // De lanceringsmail is alleen een eerlijke verwijzing in tekst, geen knop.
  await expect(page.locator('a.knop[href$="#lancering"]')).toHaveCount(0);
  // Breed onder de knoppen; op de telefoon (tot 640 px) laat 4g die regel weg voor de rust, en staat het in de band.
  const verwijzing = page.getByRole('main').getByRole('link', { name: 'Aanmelden kan binnenkort' });
  if (page.viewportSize()!.width > 640) {
    await verwijzing.click();
    await expect(page).toHaveURL(/#lancering$/);
  } else {
    await expect(verwijzing).toBeHidden();
    await expect(page.locator('.blok-band .binnenkort-pil')).toHaveText('Aanmelden kan binnenkort');
  }
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Over de besloten test' }).first().click();
  await expect(page).toHaveURL(/#meedoen$/);
  await expect(page.locator('#meedoen')).toHaveText('Thuisplanner is nu in een besloten test. Aanmelden voor die test kan niet.');
});

test('opening: het sfeerbeeld staat in het eerste scherm, met de kop en de hoofdactie; Vandaag uit de app groot en leesbaar', async ({ page }) => {
  await page.goto('/');
  const breedte = page.viewportSize()!.width;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meer overzicht.Meer rust voor het hele\u00a0gezin.');
  await expect(page.locator('.hero2-belofte')).toHaveText('Minder onthouden. Meer geregeld.');
  await expect(page.getByRole('main').getByRole('link', { name: 'Bekijk hoe het werkt' })).toBeInViewport();
  const foto = page.locator('.hero2-foto img');
  await expect(foto).toBeInViewport({ ratio: 0.2 });
  await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  // Op elke breedte het brede beeld (16:9), zodat de hero op de telefoon niet onnodig hoog wordt.
  const bron = await foto.evaluate((i: HTMLImageElement) => i.currentSrc);
  expect(bron).toMatch(/\/media\/hero-desktop-\d+\.webp$/);
  const doos = (await page.locator('.hero2-foto').boundingBox())!;
  expect(doos.width / doos.height).toBeCloseTo(16 / 9, 1);
  await expect(page.locator('.hero2-onderschrift')).toHaveText('Sfeerbeeld. De telefoon toont Vandaag in de echte app, in demomodus met een fictief gezin.');
  // Het appscherm is groot genoeg om te lezen (op de telefoon minstens 280 px breed) en het laadt.
  const app = page.locator('.hero2-tf img');
  await expect(app).toBeVisible();
  await expect.poll(() => app.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect((await app.boundingBox())!.width).toBeGreaterThanOrEqual(breedte <= 640 ? 280 : 200);
});

test('schermopname van de app: ingeklapt, met poster; de video laadt en speelt pas op verzoek', async ({ page }) => {
  const b = bewaak(page);
  const media: string[] = [];
  page.on('request', r => { if (r.url().includes('/media/')) media.push(new URL(r.url()).pathname); });
  await page.goto('/#zo-werkt-het');
  const blok = page.locator('#zo-werkt-het details.probeer-video');
  const video = blok.locator('video');
  await expect(video).toBeHidden();
  await blok.locator('summary').first().click();
  await expect(video).toBeVisible();
  await expect(blok.locator('figcaption')).toContainText('Echte app in demomodus, fictief gezin.');
  // Zo groot als in 4g goedgekeurd: een telefoon van 220 px (op een smal scherm 190 px); hele video in beeld.
  const doos = (await video.boundingBox())!;
  expect(doos.width).toBeGreaterThanOrEqual(170);
  expect(doos.width).toBeLessThanOrEqual(220);
  expect(doos.height / doos.width).toBeCloseTo(1298 / 600, 1);
  expect(await video.evaluate((v: HTMLVideoElement) => ({ autoplay: v.autoplay, loop: v.loop, muted: v.muted, controls: v.controls, paused: v.paused })))
    .toEqual({ autoplay: false, loop: false, muted: true, controls: true, paused: true });
  // Vóór een tik: alleen de poster, niet de video.
  await page.waitForTimeout(500);
  expect(media).toContain('/media/A7-poster.jpg');
  expect(media).not.toContain('/media/A7-schermopname.mp4');
  const r = await page.request.get('/media/A7-schermopname.mp4');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('video/mp4');
  // Een tekstbeschrijving voor wie de video niet kan of wil zien.
  await blok.locator('.video-tekst summary').click();
  await expect(blok.locator('.video-tekst')).toContainText('Vrijdag om 16:00 met Lotte en Daan naar de tandarts');
  expect(b.buiten).toEqual([]);
  expect(b.csp).toEqual([]);
});

test('Herkenbaar?, Zo werkt het en Vertrouwen: de foto\'s en de echte appschermen laden, elk met een beschrijving', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#momenten .moment-foto img')).toHaveCount(3);
  // Drie stappen met echte schermen in Zo werkt het, op elke breedte.
  await expect(page.locator('#zo-werkt-het .stap3')).toHaveCount(3);
  const plaatjes = page.locator('#momenten img, #zo-werkt-het .stap3 img, #vertrouwen img');
  await expect(plaatjes).toHaveCount(8);
  for (const img of await plaatjes.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    expect((await img.getAttribute('alt'))!.length).toBeGreaterThan(20);
  }
  await expect(page.locator('#momenten')).toContainText('Boodschappen en zwemles werken zo al in de besloten test');
  await expect(page.locator('#momenten .moment-status')).toHaveText('In ontwikkeling');
  await expect(page.locator('#zo-werkt-het')).toContainText('Echte app in demomodus, fictief gezin.');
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
    await expect(nav.getByRole('link')).toHaveText(['Herkenbaar?', 'Zo werkt het', 'Privacy', 'Vragen', 'De toekomst']);
    await expect(page.locator('.menu')).toBeHidden();
  }
});

test('vertrouwen: privacy en eerlijk over wat er is, met de drie labels en een link naar de toekomst', async ({ page }) => {
  await page.goto('/');
  const v = page.locator('#vertrouwen');
  await expect(v.getByRole('heading', { name: 'Samen overzicht. Met aandacht voor privacy.' })).toBeVisible();
  await expect(v).toContainText('Privé blijft privé');
  await expect(v.locator('.eerlijk dt')).toHaveText(['Gebouwd, in test', 'In ontwikkeling', 'Toekomstplan']);
  await v.getByRole('link', { name: 'De toekomst van Thuisplanner' }).click();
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
  await expect(band.getByRole('heading', { name: 'Binnenkort meer rust in jouw gezin.', exact: true })).toBeVisible();
  await expect(band).toContainText('Geen nieuwsbrief');
  await expect(band).toContainText('Aanmelden kan binnenkort');
  await expect(band.locator('#meedoen')).toBeVisible();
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
  // Ingeklapt, zodat de pagina rustig blijft; openen kan zonder JavaScript.
  await expect(page.locator('.demo')).toBeHidden();
  await page.locator('details.probeer:not(.probeer-video) > summary').click();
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

test.describe('afwerking 4g', () => {
  test('geen overloop en de grote knoppen binnen de marge, van 320 tot 1920 px', async ({ page }) => {
    for (const breedte of [320, 360, 390, 430, 768, 1280, 1920]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      for (const pad of PAGINAS) {
        await page.goto(pad);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${pad} op ${breedte}`).toBeLessThanOrEqual(0);
        // Ook wat een ouder afsnijdt, telt mee: de marge van 20 px blijft rondom.
        for (const knop of await page.locator('.knoppen .knop-groot').all()) {
          const r = (await knop.boundingBox())!;
          expect(r.x, `${pad} op ${breedte}`).toBeGreaterThanOrEqual(20);
          expect(r.x + r.width, `${pad} op ${breedte}`).toBeLessThanOrEqual(breedte - 20);
        }
      }
    }
  });

  test('N2: de open demo en de videokaart vullen de hele rij op desktop, zonder gat', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#zo-werkt-het');
    await page.locator('details.probeer:not(.probeer-video) > summary').click();
    const rij = (await page.locator('.zien-rij').boundingBox())!;
    for (const s of ['details.probeer:not(.probeer-video)', 'details.probeer-video']) {
      expect((await page.locator(s).boundingBox())!.width, s).toBeCloseTo(rij.width, 0);
    }
    // De drie stappen beginnen op dezelfde hoogte.
    const koppen = await page.locator('.demo-a .demo-stap').all();
    const y = await Promise.all(koppen.slice(0, 3).map(async k => (await k.boundingBox())!.y));
    expect(Math.max(...y) - Math.min(...y)).toBeLessThanOrEqual(1);
  });

  test('N5: de kaarten zeggen wat ze doen; op kleine telefoons alleen de pijl', async ({ page }) => {
    const kaart = page.locator('details.probeer-video > summary');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(kaart.locator('.als-dicht')).toBeVisible();
    await kaart.click();
    await expect(kaart.locator('.als-open')).toBeVisible();
    await expect(kaart.locator('.als-dicht')).toBeHidden();
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(kaart.locator('.probeer-actie')).toBeHidden();
  });

  test('N6 en O3: het menu volgt de pagina en de knop blijft binnen het paneel', async ({ page }) => {
    for (const breedte of [320, 360, 390, 768]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      await page.goto('/');
      await page.locator('.menu summary').click();
      const menu = page.getByRole('navigation', { name: 'Menu' });
      await expect(menu.locator('li a')).toHaveText(['Herkenbaar?', 'Zo werkt het', 'Privacy', 'Vragen', 'De toekomst van Thuisplanner']);
      const paneel = (await menu.boundingBox())!;
      const knop = (await menu.locator('a.knop').boundingBox())!;
      expect(knop.x).toBeGreaterThanOrEqual(paneel.x);
      expect(knop.x + knop.width).toBeLessThanOrEqual(paneel.x + paneel.width);
    }
  });

  test('Zo werkt het en O4: stappen onder elkaar tot 900 px, daarna naast elkaar; Vertrouwen vanaf 900 px in drie kolommen', async ({ page }) => {
    const kolommen = (s: string) => page.locator(s).evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    expect(await kolommen('.drie-zinnen-smal')).toBe(1);
    expect(await kolommen('.stappen3')).toBe(1);
    await page.setViewportSize({ width: 768, height: 800 });
    expect(await kolommen('.drie-zinnen-smal')).toBe(1);
    await page.setViewportSize({ width: 1280, height: 800 });
    expect(await kolommen('.drie-zinnen-smal')).toBe(3);
    expect(await kolommen('.stappen3')).toBe(3);
  });

  test('zolang aanmelden uit staat, blijft de zin onder de knoppen op telefoons verborgen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    await expect(page.locator('.hero2-noot')).toBeHidden();
  });

  test('Frisse Warme Rust: warm salie in de hero en Zo werkt het, beige in de footer en bij de voordelen, vragen als lijst; logo ongewijzigd; licht en donker', async ({ page }) => {
    const stijl = (s: string, p: string) => page.locator(s).first().evaluate((e, q) => getComputedStyle(e).getPropertyValue(q), p);
    for (const [schema, mint, beige] of [['light', 'rgb(224, 235, 229)', 'rgb(243, 234, 210)'], ['dark', 'rgb(30, 54, 50)', 'rgb(43, 40, 32)']] as const) {
      await page.emulateMedia({ colorScheme: schema });
      await page.goto('/');
      // Warm salie: een menging van mint en beige, in de hero en bij Zo werkt het dezelfde kleur.
      const salie = await stijl('#zo-werkt-het', 'background-color');
      expect(salie, schema).not.toBe(mint);
      expect(salie, schema).not.toBe(beige);
      expect(await stijl('.hero2', 'background-image'), schema).toContain(salie);
      expect(await stijl('.voordelen li', 'background-color'), schema).toBe(beige);
      expect(await stijl('footer.voet', 'background-color'), schema).toBe(beige);
      expect(await stijl('.eerlijk', 'background-color'), schema).toBe(beige);
      expect(await stijl('#vragen details', 'background-color'), schema).toBe('rgba(0, 0, 0, 0)');
      expect(await stijl('#vragen details', 'border-radius'), schema).toBe('0px');
      expect(await stijl('.uitsnede', 'box-shadow'), schema).toBe('none');
    }
    const logo = await (await page.request.get('/pictogram.svg')).text();
    expect(logo).toMatch(/#176b63/);
    expect(logo).toMatch(/#e9b79e/);
  });

  test('Herkenbaar? vult op desktop de volle breedte; zonder melding geen aanmeldknop halverwege', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    expect((await page.locator('.momenten').boundingBox())!.width).toBe(1120);
    expect((await page.locator('.hero2-foto').boundingBox())!.width).toBe(1072);
    await expect(page.locator('.midden-actie')).toHaveCount(0);
  });
});
