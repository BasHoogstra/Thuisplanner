// Pushmeldingen fase 1, spoor 1c (ontwerp §8 fase 1, acceptatie 5): de gebouwde demo met VITE_MELDINGEN=aan, zonder
// Supabase-stack. De RPC's zijn nagebootst in het geheugen (contract §7); de toestemming en het abonnement van de browser
// bootst hulp.ts na. De echte service worker draait mee (productiebuild).
//
// Uitloggen bestaat niet in de demo; "uitloggen → het toestel weg" staat in tests/meldingen-scherm.test.tsx (volgorde
// unregister → unsubscribe) en in e2e-lokaal/meldingen.spec.ts (tegen de lokale stack met de meldingenmigratie, 1d).
import { naarMeer } from '../e2e/hulp-meer';
import { expect, test, type Page } from '@playwright/test';
import { naarMeldingen, nabootsen, proefStand } from './hulp';

const START = './?nu=2026-10-10T11:20';
const schakelaar = (p: Page) => p.getByRole('switch', { name: 'Meldingen' });
const vel = (p: Page) => p.getByRole('dialog');

async function aanzetten(page: Page, inhoud: 'kort' | 'details' = 'kort') {
  await schakelaar(page).click();
  if (inhoud === 'details') await vel(page).getByRole('radio', { name: /Ook titel en naam/ }).check();
  await vel(page).getByRole('button', { name: 'Doorgaan' }).click();
  await expect(vel(page).getByText(/Meldingen staan aan op deze/)).toBeVisible();
}

test('aanzetten met een nagebootste toestemming: uitleg, keuze kort/details, systeemvraag pas na Doorgaan, proefmelding', async ({ page }) => {
  await nabootsen(page);
  await page.goto(START);
  await naarMeldingen(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Meldingen' })).toBeVisible();
  await expect(schakelaar(page)).not.toBeChecked();
  await expect(page.getByRole('group', { name: 'Waarover' }).getByRole('button').first()).toBeDisabled();
  expect(await proefStand(page)).toEqual({ gevraagd: 0, abonnementen: 0, opgezegd: 0 });   // niets gevraagd bij het openen

  await schakelaar(page).click();
  await expect(vel(page).getByRole('heading', { name: 'Meldingen aanzetten' })).toBeVisible();
  await expect(vel(page).getByRole('radio', { name: /Alleen de soort en tijd/ })).toBeChecked();
  expect((await proefStand(page)).gevraagd).toBe(0);   // eerst onze uitleg, nog geen systeemvraag
  await vel(page).getByRole('radio', { name: /Ook titel en naam/ }).check();
  await vel(page).getByRole('button', { name: 'Doorgaan' }).click();
  await expect(vel(page).getByText('Meldingen staan aan op deze computer.')).toBeVisible();
  expect(await proefStand(page)).toMatchObject({ gevraagd: 1, abonnementen: 1 });

  await vel(page).getByRole('button', { name: 'Stuur een testmelding' }).click();
  await expect(vel(page).getByText('Proefmelding verstuurd. Hij komt zo binnen.')).toBeVisible();
  await vel(page).getByRole('button', { name: 'Klaar' }).click();

  await expect(schakelaar(page)).toBeChecked();
  await expect(page.getByRole('group', { name: 'Waarover' }).getByRole('button').first()).toBeEnabled();
  // De keuze "details" is vastgelegd.
  await expect(page.getByRole('button', { name: /Stille uren en vergrendelscherm: .*met details/ })).toBeVisible();
  await page.getByRole('button', { name: /Persoonlijk/ }).click();
  await expect(page.getByRole('button', { name: 'Meldingen: Aan op deze computer' })).toBeVisible();
});

test('de keuze kort/details: kort is voorgeselecteerd en wordt ook expliciet vastgelegd; later te wijzigen', async ({ page }) => {
  await nabootsen(page);
  await page.goto(START);
  await naarMeldingen(page);
  await aanzetten(page, 'kort');
  await vel(page).getByRole('button', { name: 'Klaar' }).click();
  await expect(page.getByRole('button', { name: /Stille uren en vergrendelscherm: .*zonder details/ })).toBeVisible();
  await page.getByRole('button', { name: /^Stille uren en vergrendelscherm/ }).click();
  await page.getByRole('radio', { name: /Ook titel en naam/ }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Opgeslagen' })).toBeVisible();
  await page.getByRole('button', { name: /Meldingen/ }).first().click();
  await expect(page.getByRole('button', { name: /Stille uren en vergrendelscherm: .*met details/ })).toBeVisible();
});

test('een soort wijzigen → "Opgeslagen", en de stand staat op het hoofdscherm', async ({ page }) => {
  await nabootsen(page, { toestemming: 'granted' });
  await page.goto(START);
  await naarMeldingen(page);
  await aanzetten(page);
  await vel(page).getByRole('button', { name: 'Klaar' }).click();
  await page.getByRole('button', { name: /^Afspraken:/ }).click();
  await expect(page).toHaveURL(/#\/instellingen\/meldingen\/afspraken$/);
  await page.getByRole('checkbox', { name: '1 uur van tevoren' }).check();
  await expect(page.getByRole('status').filter({ hasText: 'Opgeslagen' })).toBeVisible();
  await page.getByRole('button', { name: /Meldingen/ }).first().click();
  await expect(page.getByRole('button', { name: 'Afspraken: 30 min en 1 uur van tevoren' })).toBeVisible();
});

test('profiel en pauze: kiezen, terugzien op het hoofdscherm, en de pauze stoppen', async ({ page }) => {
  await nabootsen(page, { toestemming: 'granted' });
  await page.goto(START);
  await naarMeldingen(page);
  await aanzetten(page);
  await vel(page).getByRole('button', { name: 'Klaar' }).click();
  await page.getByRole('button', { name: 'Hoeveel meldingen: Gebalanceerd' }).click();
  await page.getByRole('radio', { name: /^Rustig/ }).check();
  await page.getByRole('button', { name: /Meldingen/ }).first().click();
  await expect(page.getByRole('button', { name: 'Hoeveel meldingen: Rustig' })).toBeVisible();
  await page.getByRole('button', { name: 'Pauze: Niet gepauzeerd' }).click();
  await page.getByRole('button', { name: '4 uur', exact: true }).click();
  await expect(page.getByText(/^Gepauzeerd\./)).toBeVisible();
  await page.getByRole('button', { name: 'Pauze stoppen' }).click();
  await expect(page.getByText('Even geen meldingen, op al je toestellen.')).toBeVisible();
  // Niets steekt buiten het scherm van 390 breed.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('het toestel weghalen (zoals bij uitloggen): weg bij de "server" en het abonnement opgezegd', async ({ page }) => {
  await nabootsen(page);
  await page.goto(START);
  await naarMeldingen(page);
  await aanzetten(page);
  await vel(page).getByRole('button', { name: 'Klaar' }).click();
  await page.evaluate(() => { window.location.hash = '#/instellingen/meldingen/toestellen'; });
  await expect(page.getByRole('switch', { name: 'Computer' })).toBeChecked();
  await expect(page.getByText(/Dit toestel · nog niet bereikt|Dit toestel · vandaag/)).toBeVisible();
  await page.getByRole('button', { name: 'Computer (dit toestel) verwijderen' }).click();
  await expect(page.getByText('Nog geen toestellen.')).toBeVisible();
  expect((await proefStand(page)).opgezegd).toBe(1);
  await page.getByRole('button', { name: /Meldingen/ }).first().click();
  await expect(schakelaar(page)).not.toBeChecked();
});

test('een geweigerde toestemming: de schakelaar blijft uit, met één zin hoe je het terugdraait', async ({ page }) => {
  await nabootsen(page, { antwoord: 'denied' });
  await page.goto(START);
  await naarMeldingen(page);
  await schakelaar(page).click();
  await vel(page).getByRole('button', { name: 'Doorgaan' }).click();
  await expect(vel(page)).toHaveCount(0);
  await expect(schakelaar(page)).not.toBeChecked();
  await expect(schakelaar(page)).toBeDisabled();
  await expect(page.getByText(/Je hebt meldingen geweigerd\. Thuisplanner vraagt het niet opnieuw\./)).toBeVisible();
  expect(await proefStand(page)).toMatchObject({ gevraagd: 1, abonnementen: 0 });
});

test('eerder geweigerd: bij het openen al de zin, en er wordt niets gevraagd', async ({ page }) => {
  await nabootsen(page, { toestemming: 'denied' });
  await page.goto(START);
  await naarMeldingen(page);
  await expect(schakelaar(page)).toBeDisabled();
  await expect(page.getByText(/Je hebt meldingen geweigerd/)).toBeVisible();
  expect((await proefStand(page)).gevraagd).toBe(0);
});

test('een niet-ondersteunde browser: een rustige regel in plaats van de schakelaar', async ({ page }) => {
  await nabootsen(page, { zonderPush: true });
  await page.goto(START);
  await naarMeldingen(page);
  await expect(page.getByText(/Deze browser kan geen meldingen tonen/)).toBeVisible();
  await expect(schakelaar(page)).toHaveCount(0);
});

test.describe('iPhone in Safari, buiten het beginscherm', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' });
  test('eerst "Zet op beginscherm"', async ({ page }) => {
    await nabootsen(page, { zonderPush: true });
    await page.goto(START);
    await naarMeldingen(page);
    await expect(page.getByRole('heading', { name: 'Op deze iPhone' })).toBeVisible();
    await expect(page.getByText(/Op de iPhone werken meldingen als je Thuisplanner op je beginscherm zet/)).toBeVisible();
    await expect(schakelaar(page)).toHaveCount(0);
  });
});

test('een adres uit een melding: de afspraak op die dag, of één rustige regel', async ({ page }) => {
  await page.goto('./?nu=2026-10-10T11:20&van=melding#/agenda/a-voetbal/2026-10-10');
  await expect(vel(page)).toContainText('Sportpark Noord');
  await page.keyboard.press('Escape');
  await page.goto('./?nu=2026-10-10T11:20&van=melding#/taak/bestaat-niet');
  await expect(page.getByText('Deze taak is er niet (meer).')).toBeVisible();
});

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test.describe('screenshots op een Android-telefoon', () => {
  test.use({ userAgent: ANDROID });
  test('screenshots @screenshot', async ({ page }) => {
    test.skip(!process.env.KG_SCREENSHOTS, 'alleen via npm run screenshots:meldingen');
    const pad = (s: string) => `screenshots/meldingen-390-${s}.png`;
    await nabootsen(page);
    await page.goto(START);
    await naarMeer(page);
    await page.getByRole('button', { name: /Persoonlijke instellingen/ }).click();
    await page.screenshot({ path: pad('1-persoonlijk'), fullPage: true });
    await page.getByRole('button', { name: /^Meldingen:/ }).click();
    await page.screenshot({ path: pad('2-meldingen-uit'), fullPage: true });
    await schakelaar(page).click();
    await page.screenshot({ path: pad('3-aanzetten') });
    await vel(page).getByRole('button', { name: 'Doorgaan' }).click();
    await expect(vel(page).getByRole('heading', { name: 'Meldingen staan aan' })).toBeVisible();
    await page.screenshot({ path: pad('4-staan-aan') });
    await vel(page).getByRole('button', { name: 'Klaar' }).click();
    await page.waitForTimeout(3700);   // de melding "Opgeslagen" laten verdwijnen
    await page.screenshot({ path: pad('5-meldingen-aan'), fullPage: true });
    await page.getByRole('button', { name: /^Afspraken:/ }).click();
    await page.screenshot({ path: pad('6-afspraken'), fullPage: true });
    await page.getByRole('button', { name: /Meldingen/ }).first().click();
    await page.getByRole('button', { name: /^Stille uren en vergrendelscherm/ }).click();
    await page.screenshot({ path: pad('7-rust'), fullPage: true });
    await page.evaluate(() => { window.location.hash = '#/instellingen/meldingen/toestellen'; });
    await expect(page.getByRole('switch', { name: 'Android' })).toBeVisible();
    await page.screenshot({ path: pad('8-toestellen'), fullPage: true });
    await page.evaluate(() => { window.location.hash = '#/instellingen/meldingen/vakantie'; });
    await page.screenshot({ path: pad('9-vakanties'), fullPage: true });
    for (const deel of ['profiel', 'taken', 'pauze']) {
      await page.evaluate(d => { window.location.hash = `#/instellingen/meldingen/${d}`; }, deel);
      await page.waitForTimeout(200);
      await page.screenshot({ path: pad(`12-${deel}`), fullPage: true });
    }
  });
});

test.describe('screenshots geweigerd en beginscherm', () => {
  test.use({ userAgent: ANDROID });
  test('geweigerd @screenshot', async ({ page }) => {
    test.skip(!process.env.KG_SCREENSHOTS, 'alleen via npm run screenshots:meldingen');
    await nabootsen(page, { toestemming: 'denied' });
    await page.goto(START);
    await naarMeldingen(page);
    await page.screenshot({ path: 'screenshots/meldingen-390-10-geweigerd.png', fullPage: true });
  });
  test.describe('iPhone', () => {
    test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' });
    test('beginscherm @screenshot', async ({ page }) => {
      test.skip(!process.env.KG_SCREENSHOTS, 'alleen via npm run screenshots:meldingen');
      await nabootsen(page, { zonderPush: true });
      await page.goto(START);
      await naarMeldingen(page);
      await page.screenshot({ path: 'screenshots/meldingen-390-11-beginscherm.png', fullPage: true });
    });
  });
});
