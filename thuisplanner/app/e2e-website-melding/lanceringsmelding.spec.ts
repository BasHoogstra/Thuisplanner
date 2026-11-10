import { expect, test, type Page } from '@playwright/test';

// De lanceringsmelding met de melding AAN, van formulier tot afmelden, tegen de lokale proefserver
// (website/testhulp/melding-proefserver.mjs). Turnstile wordt in de browser nagebootst; de server controleert het
// antwoord met een nagebootste siteverify. Geen netwerk, geen echte mail, alleen adressen op voorbeeld.nl.

type Mail = { to: string[]; subject: string; text: string; headers: Record<string, string> };
type Rij = { email: string; status: string; toestemming_versie: string };

const TURNSTILE = 'https://challenges.cloudflare.com/**';
/** Nagebootste Turnstile: zet het antwoord in het formulier en meldt "klaar", zoals de echte widget onzichtbaar doet. */
function nepTurnstile(antwoord = 'proef-turnstile-token') {
  return `(function () {
    window.turnstile = { render: function (el, o) {
      var i = document.createElement('input'); i.type = 'hidden'; i.name = o['response-field-name'] || 'cf-turnstile-response';
      i.value = ${JSON.stringify(antwoord)}; el.appendChild(i);
      setTimeout(function () { if (o.callback) o.callback(i.value); }, 30); return 'proef';
    } };
    var m = document.currentScript && document.currentScript.src.match(/onload=([A-Za-z_]+)/);
    if (m && window[m[1]]) window[m[1]]();
  })();`;
}

let turnstileGeladen: string[];
let buiten: string[] = [];
async function metTurnstile(page: Page, antwoord?: string) {
  turnstileGeladen = [];
  await page.route(TURNSTILE, route => {
    turnstileGeladen.push(route.request().url());
    return route.fulfill({ contentType: 'text/javascript', body: nepTurnstile(antwoord) });
  });
  // Al het andere van buiten is een fout: de site laadt niets van andere sites.
  await page.route(url => !/^http:\/\/127\.0\.0\.1:5186\//.test(url.href) && !url.href.startsWith('https://challenges.cloudflare.com/'),
    route => { buiten.push(route.request().url()); return route.abort(); });
}

test.afterEach(() => { expect(buiten).toEqual([]); });

const mails = async (page: Page): Promise<Mail[]> => (await page.request.get('/__proef/mails')).json();
const rijen = async (page: Page): Promise<Rij[]> => (await page.request.get('/__proef/rijen')).json();
const link = (mail: Mail, soort: 'bevestig' | 'afmelden') => {
  const m = mail.text.match(new RegExp(`https://mijnthuisplanner\\.nl(/api/lanceringsmelding/${soort}\\?t=[A-Za-z0-9_-]{43})`));
  if (!m) throw new Error(`geen ${soort}-link in de mail`);
  return m[1];
};

async function meldAan(page: Page, email: string, { toestemming = true } = {}) {
  await page.goto('/#lancering');
  const formulier = page.locator('#lanceringsformulier');
  await formulier.getByLabel('E-mailadres').fill(email);
  if (toestemming) await formulier.getByRole('checkbox').check();
  await formulier.getByRole('button', { name: 'Houd mij op de hoogte' }).click();
}

test.beforeEach(async ({ page }) => {
  buiten = [];
  await page.request.get('/__proef/reset');
  await metTurnstile(page);
});

test('de band met het formulier: label, toestemming niet vooraf aangevinkt, privacylink; Turnstile pas bij gebruik', async ({ page }) => {
  await page.goto('/');
  const band = page.locator('.blok-band');
  await expect(band).not.toHaveClass(/blok-band-kort/);
  await expect(band.getByRole('heading', { name: 'Binnenkort meer rust in jouw gezin.' })).toBeVisible();
  await expect(band).toContainText('Laat je e-mailadres achter');
  const formulier = page.locator('#lanceringsformulier');
  await expect(formulier.getByLabel('E-mailadres')).toHaveAttribute('type', 'email');
  await expect(formulier.getByRole('checkbox')).not.toBeChecked();
  await expect(formulier.getByRole('checkbox')).toHaveAttribute('required', '');
  await expect(formulier.getByRole('link', { name: 'privacyverklaring' })).toHaveAttribute('href', '/privacy#lanceringsmelding');
  // De hoofdactie is nu de aanmelding.
  await expect(page.locator('.hero2-tekst a.knop-hoofd')).toHaveText('Houd mij op de hoogte');
  // Bij openen wordt Turnstile niet geladen; pas zodra iemand het formulier gebruikt.
  await page.waitForLoadState('networkidle');
  expect(turnstileGeladen).toEqual([]);
  await formulier.getByLabel('E-mailadres').focus();
  await expect.poll(() => turnstileGeladen.length).toBe(1);
});

test('aanmelden, bevestigen en afmelden via de links in de mail', async ({ page }) => {
  await meldAan(page, '  Eva@Voorbeeld.NL ');
  await expect(page).toHaveURL(/\/melding-bijna$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bijna klaar: check je mail');
  expect(await rijen(page)).toEqual([{ email: 'eva@voorbeeld.nl', status: 'onbevestigd', toestemming_versie: '2026-10-26' }]);
  const [mail] = await mails(page);
  expect(mail.to).toEqual(['eva@voorbeeld.nl']);
  expect(mail.subject).toBe('Bevestig je e-mailadres voor Thuisplanner');
  expect(mail.reply_to).toEqual(['contact@mijnthuisplanner.nl']);
  expect(mail.text).toContain('omdat dit adres op mijnthuisplanner.nl is ingevuld');
  expect(mail.text).toContain('contact@mijnthuisplanner.nl');
  await expect(page.getByText('Markeer hem dan als "Geen ongewenste e-mail"')).toBeVisible();

  // De bevestigingslink opent een pagina met een knop; openen alleen (zoals een mailscanner) bevestigt niets.
  await page.goto(link(mail, 'bevestig'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bevestig je aanmelding');
  expect((await rijen(page))[0].status).toBe('onbevestigd');
  await page.getByRole('button', { name: 'Ja, bevestig mijn aanmelding' }).click();
  await expect(page).toHaveURL(/\/melding-bevestigd$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je staat op de lijst');
  expect((await rijen(page))[0].status).toBe('bevestigd');

  // Dezelfde link nog eens: werkt niet meer.
  await page.goto(link(mail, 'bevestig'));
  await page.getByRole('button', { name: 'Ja, bevestig mijn aanmelding' }).click();
  await expect(page).toHaveURL(/\/melding-link$/);

  // Afmelden met de link uit dezelfde mail.
  await page.goto(link(mail, 'afmelden'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Afmelden');
  await page.getByRole('button', { name: 'Meld mij af' }).click();
  await expect(page).toHaveURL(/\/melding-afgemeld$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Je bent afgemeld');
  expect(await rijen(page)).toEqual([]);
  expect(await mails(page)).toHaveLength(1);
});

test('afmelden met één klik vanuit het mailprogramma (RFC 8058): het adres is weg, zonder pagina', async ({ page }) => {
  await meldAan(page, 'thomas@voorbeeld.nl');
  const [mail] = await mails(page);
  expect(mail.headers['List-Unsubscribe']).toMatch(/^<https:\/\/mijnthuisplanner\.nl\/api\/lanceringsmelding\/afmelden\?t=/);
  expect(mail.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  const r = await page.request.post(link(mail, 'afmelden'), { form: { 'List-Unsubscribe': 'One-Click' } });
  expect(r.status()).toBe(200);
  expect(await rijen(page)).toEqual([]);
});

test('zonder toestemming of met een ongeldig adres houdt de browser het tegen: niets verstuurd, niets bewaard', async ({ page }) => {
  await meldAan(page, 'eva@voorbeeld.nl', { toestemming: false });
  await expect(page).toHaveURL(/\/#lancering$/);
  await meldAan(page, 'geen-adres');
  await expect(page).toHaveURL(/\/#lancering$/);
  expect(await rijen(page)).toEqual([]);
  expect(await mails(page)).toEqual([]);
});

test('Lettermint weigert de mail zeker (400): "Aanmelden lukte niet", en er blijft niets stil bewaard', async ({ page }) => {
  await page.request.get('/__proef/mailstatus?s=400');
  await meldAan(page, 'eva@voorbeeld.nl');
  await expect(page).toHaveURL(/\/melding-fout$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aanmelden lukte niet');
  await expect(page.locator('main').getByRole('link', { name: 'startpagina', exact: true })).toHaveAttribute('href', '/#lancering');
  expect(await rijen(page)).toEqual([]);
});

test('onzekere uitkomst bij Lettermint (503, ook na de herhaling): "Bijna klaar", de aanmelding blijft staan', async ({ page }) => {
  await page.request.get('/__proef/mailstatus?s=503');
  await meldAan(page, 'eva@voorbeeld.nl');
  await expect(page).toHaveURL(/\/melding-bijna$/);
  expect(await rijen(page)).toEqual([{ email: 'eva@voorbeeld.nl', status: 'onbevestigd', toestemming_versie: '2026-10-26' }]);
  // Precies één keer herhaald, met dezelfde inhoud (en dus dezelfde Idempotency-Key bij Lettermint).
  const pogingen = await mails(page);
  expect(pogingen).toHaveLength(2);
  expect(pogingen[1]).toEqual(pogingen[0]);
});

test('Turnstile keurt af: "Aanmelden lukte niet", geen mail en niets bewaard', async ({ page }) => {
  await page.unrouteAll();
  await metTurnstile(page, 'afgekeurd-token');
  await meldAan(page, 'eva@voorbeeld.nl');
  await expect(page).toHaveURL(/\/melding-fout$/);
  expect(await rijen(page)).toEqual([]);
  expect(await mails(page)).toEqual([]);
});

test('een kapotte of verzonnen link: "Deze link werkt niet meer"; nogmaals aanmelden geeft dezelfde uitkomst zonder tweede mail', async ({ page }) => {
  await page.goto('/api/lanceringsmelding/bevestig?t=kapot');
  await expect(page).toHaveURL(/\/melding-link$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Deze link werkt niet meer');
  await page.goto('/api/lanceringsmelding/bevestig?t=' + 'A'.repeat(43));
  await page.getByRole('button', { name: 'Ja, bevestig mijn aanmelding' }).click();
  await expect(page).toHaveURL(/\/melding-link$/);

  await meldAan(page, 'eva@voorbeeld.nl');
  await meldAan(page, 'eva@voorbeeld.nl');
  await expect(page).toHaveURL(/\/melding-bijna$/);
  expect(await mails(page)).toHaveLength(1);
});

test('met het toetsenbord: veld, vakje en knop zijn bereikbaar en werken', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'toetsenbord alleen op het brede scherm');
  await page.goto('/#lancering');
  const formulier = page.locator('#lanceringsformulier');
  await formulier.getByLabel('E-mailadres').focus();
  await page.keyboard.type('lotte@voorbeeld.nl');
  await page.keyboard.press('Tab');
  await expect(formulier.getByRole('checkbox')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(formulier.getByRole('checkbox')).toBeChecked();
  await formulier.getByRole('button', { name: 'Houd mij op de hoogte' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/melding-bijna$/);
  expect((await rijen(page))[0].email).toBe('lotte@voorbeeld.nl');
});

test.describe('afwerking 4g, met de melding aan', () => {
  test('N1 en N3: de kop raakt de cirkel niet, en knop en formulier blijven binnen het scherm', async ({ page }) => {
    for (const breedte of [320, 360, 390, 430]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      await page.goto('/');
      const raakt = await page.evaluate(() => {
        const band = document.querySelector('.blok-band')!.getBoundingClientRect();
        const c = getComputedStyle(document.querySelector('.blok-band')!, '::after');
        const links = band.right - parseFloat(c.right) - parseFloat(c.width);
        const onder = band.top + parseFloat(c.top) + parseFloat(c.height);
        const r = document.createRange(); r.selectNodeContents(document.querySelector('#h-lancering')!);
        return [...r.getClientRects()].some(q => q.right > links && q.top < onder);
      });
      expect(raakt, `op ${breedte}`).toBe(false);
      const vorm = (await page.locator('#lanceringsformulier').boundingBox())!;
      expect(vorm.x + vorm.width, `op ${breedte}`).toBeLessThanOrEqual(breedte - 20);
      await expect(page.locator('#lanceringsformulier button')).toHaveText('Houd mij op de hoogte');
    }
  });

  test('O1: de knop halverwege alleen op telefoons, en hij brengt je naar het formulier', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await expect(page.locator('.midden-actie a')).toBeHidden();
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(page.locator('.midden-actie a')).toBeVisible();
    await page.locator('.midden-actie a').click();
    await expect(page).toHaveURL(/#lancering$/);
    await expect(page.locator('#lanceringsformulier')).toBeInViewport();
  });

  test('de knopteksten passen: alle grote knoppen binnen de marge, van 320 tot 1280 px', async ({ page }) => {
    for (const breedte of [320, 360, 390, 430, 480, 500, 520, 540, 600, 639, 768, 1024, 1280]) {
      await page.setViewportSize({ width: breedte, height: 800 });
      for (const pad of ['/', '/toekomst']) {
        await page.goto(pad);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${pad} op ${breedte}`).toBeLessThanOrEqual(0);
        for (const knop of await page.locator('.knoppen .knop-groot, .midden-actie .knop, #lanceringsformulier button').all()) {
          const r = await knop.boundingBox();
          if (!r) continue; // verborgen op deze breedte
          expect(r.x, `${pad} op ${breedte}`).toBeGreaterThanOrEqual(20);
          expect(r.x + r.width, `${pad} op ${breedte}`).toBeLessThanOrEqual(breedte - 20);
        }
      }
    }
  });

  test('de zin onder de hoofdknop staat ook op telefoons, binnen de marge', async ({ page }) => {
    for (const breedte of [320, 360, 390, 430, 1280]) {
      await page.setViewportSize({ width: breedte, height: 900 });
      await page.goto('/');
      const noot = page.locator('.hero2-noot');
      await expect(noot).toHaveText('Ontvang één e-mail zodra Thuisplanner beschikbaar is.');
      await expect(noot).toBeVisible();
      const r = (await noot.boundingBox())!;
      expect(r.x + r.width, `op ${breedte}`).toBeLessThanOrEqual(breedte);
    }
  });

  test('Frisse Warme Rust: de hoofdknop is donkergroen, licht en donker; op de groene band steekt hij af', async ({ page }) => {
    const kleur = (s: string) => page.locator(s).first().evaluate(e => getComputedStyle(e).backgroundColor);
    for (const [schema, groen] of [['light', 'rgb(23, 107, 99)'], ['dark', 'rgb(124, 196, 182)']] as const) {
      await page.emulateMedia({ colorScheme: schema });
      await page.goto('/');
      expect(await kleur('.hero2-knoppen .knop-hoofd'), schema).toBe(groen);
      expect(await kleur('#lanceringsformulier button'), schema).toBe(groen);
      await page.goto('/toekomst');
      const band = await kleur('.blok-band');
      expect(await kleur('.blok-band .knoppen .knop-hoofd'), schema).not.toBe(band);
    }
  });

  test('toestemming ongewijzigd: tekst en versie zoals vastgelegd', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('label[for="lm-toestemming"]')).toHaveText('Ja, stuur mij één e-mail wanneer Thuisplanner live gaat. Daarna wordt mijn adres verwijderd. Ik kan me altijd eerder afmelden.');
    await expect(page.locator('#lanceringsformulier input[name="versie"]')).toHaveCount(1);
  });
});
