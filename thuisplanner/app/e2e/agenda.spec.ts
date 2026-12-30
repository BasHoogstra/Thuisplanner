import { expect, test, type Page } from '@playwright/test';
import { kiesFilter, kiesWeergave, weergaveIs, filterIs } from './hulp-agenda';

// Agenda, stap 1 (docs/thuisplanner-agenda.md): visuele rust. Geen woordbreuk (A12), de lidkleur in een streepje of
// rondje in plaats van een extra stip (A6), een rustige maand zonder legenda (A5) en informatieve tekst met genoeg
// contrast. Vaste demo-klok: zaterdag 10 oktober 2026, 11:20.
const START = './?nu=2026-10-10T11:20';
const isDesktop = (p: Page) => (p.viewportSize()?.width ?? 0) >= 960;
const weergave = kiesWeergave;

/** Woorden die over twee regels zijn verdeeld (midden in het woord afgebroken), alleen in zichtbare tekst. */
async function gebrokenWoorden(p: Page): Promise<string[]> {
  return p.locator('.agenda').evaluate(root => {
    const uit: string[] = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode as Text;
      if (!n.parentElement || !n.parentElement.offsetParent) continue;
      for (const m of n.data.matchAll(/\S+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
        const vakken = [...r.getClientRects()].filter(x => x.width > 0);
        if (vakken.length > 1 && Math.abs(vakken[0].top - vakken[vakken.length - 1].top) > 4) uit.push(m[0]);
      }
    }
    return uit;
  });
}

async function geenHorizontaleScroll(p: Page) {
  const { breed, scherm } = await p.evaluate(() => ({ breed: document.documentElement.scrollWidth, scherm: window.innerWidth }));
  expect(breed, 'pagina is breder dan het scherm').toBeLessThanOrEqual(scherm);
}

/** Het laagste contrast (WCAG) van de zichtbare elementen die bij de selector horen, tegen hun werkelijke achtergrond. */
async function laagsteContrast(p: Page, selector: string): Promise<{ waarde: number; tekst: string } | null> {
  return p.evaluate(sel => {
    const kanaal = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const lees = (k: string): [number, number, number, number] => {
      const getallen = (k.match(/[\d.]+/g) ?? []).map(Number);
      if (k.startsWith('color(')) { const [r, g, b, a = 1] = getallen; return [r * 255, g * 255, b * 255, a]; }
      const [r, g, b, a = 1] = getallen; return [r, g, b, a];
    };
    const meng = (boven: number[], onder: number[]) => boven.slice(0, 3).map((c, i) => c * boven[3] + onder[i] * (1 - boven[3]));
    const achtergrond = (el: Element | null): number[] => {
      const lagen: number[][] = [];
      for (let e = el; e; e = e.parentElement) {
        const k = lees(getComputedStyle(e).backgroundColor);
        if (k[3] > 0) { lagen.push(k); if (k[3] >= 1) break; }
      }
      let kleur = lees(getComputedStyle(document.body).backgroundColor).slice(0, 3);
      for (const laag of lagen.reverse()) kleur = meng(laag, kleur);
      return kleur;
    };
    const licht = (k: number[]) => 0.2126 * kanaal(k[0]) + 0.7152 * kanaal(k[1]) + 0.0722 * kanaal(k[2]);
    let laagste: { waarde: number; tekst: string } | null = null;
    for (const el of document.querySelectorAll(sel)) {
      if (!(el as HTMLElement).offsetParent || !el.textContent?.trim()) continue;
      const stijl = getComputedStyle(el);
      const ondergrond = achtergrond(el);   // inclusief een eigen achtergrond (zoals het gevulde nummer van de gekozen dag)
      // Doorzichtigheid van het element en zijn voorouders maakt de tekst lichter: die telt mee.
      let doorzicht = 1;
      for (let e: Element | null = el; e; e = e.parentElement) doorzicht *= Number(getComputedStyle(e).opacity);
      const tekstKleur = lees(stijl.color);
      const voor = meng([...tekstKleur.slice(0, 3), tekstKleur[3] * doorzicht], ondergrond);
      const [a, b] = [licht(voor), licht(ondergrond)].sort((x, y) => y - x);
      const waarde = (a + 0.05) / (b + 0.05);
      if (!laagste || waarde < laagste.waarde) laagste = { waarde, tekst: el.textContent.trim() };
    }
    return laagste;
  }, selector);
}

test.beforeEach(async ({ page }) => {
  page.on('request', r => {
    const u = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !['data:', 'file:'].includes(u.protocol)) throw new Error('Externe aanvraag: ' + r.url());
  });
  await page.goto(START);
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await kiesWeergave(page, 'Week');   // de Agenda opent op de maand; de meeste tests hier gaan over de week
});

test('geen woord breekt midden in het woord af, in Week, Dag en Maand (A12)', async ({ page }) => {
  for (const w of ['Week', 'Dag', 'Maand'] as const) {
    await weergave(page, w);
    await weergaveIs(page, w);
    expect(await gebrokenWoorden(page), `afgebroken woorden in ${w}`).toEqual([]);
    await geenHorizontaleScroll(page);
  }
  // Ook de volgende week, met andere (langere) titels.
  await weergave(page, 'Week');
  await page.getByRole('button', { name: 'Volgende week' }).click();
  expect(await gebrokenWoorden(page), 'afgebroken woorden in week 42').toEqual([]);
});

test('lidkleur: een afspraak heeft een streepje, een taak een rondje, en er staat geen extra stip (A6)', async ({ page }) => {
  await weergave(page, 'Week');
  const zwemles = page.locator('li.week-rij.afspraak').filter({ has: page.getByRole('button', { name: /^Zwemles, 09:15/ }) });
  await expect(zwemles).toHaveAttribute('style', /--kleur:\s*var\(--lid-4\)/);
  await expect(zwemles).toContainText('Daan');
  const randKleur = await zwemles.evaluate(li => {
    const el = getComputedStyle(li.querySelector('.week-inhoud')!).display === 'contents' ? li.querySelector('.week-rij-knop')! : li.querySelector('.week-inhoud')!;
    return getComputedStyle(el).borderLeftWidth;
  });
  expect(randKleur).toBe('3px');
  const plantenbak = page.getByRole('checkbox', { name: 'Plantenbak water geven' });
  await expect(plantenbak.locator('.vinkje')).toHaveAttribute('style', /--ring:\s*var\(--lid-3\)/);
  await expect(page.locator('.week .week-wie .stip')).toHaveCount(0);
  // Een afspraak voor het hele huishouden (Pizza bakken, vandaag) heeft geen streepje en geen naam.
  await expect(page.locator('li.week-rij.afspraak:not([style])').filter({ hasText: 'Pizza bakken met de buren' })).toBeVisible();
});

test('maand: geen legenda; mobiel een balkje per afspraak, desktop titels met "nog" en "taken" (A5)', async ({ page }) => {
  await weergave(page, 'Maand');
  const dag = page.getByRole('cell').filter({ has: page.getByRole('button', { name: /^zaterdag 10 oktober \(vandaag\): 4 afspraken, 3 taken$/ }) });
  await expect(page.locator('.maand-legenda')).toHaveCount(0);
  await expect(page.locator('.maand-stip')).toHaveCount(0);
  if (isDesktop(page)) {
    await expect(dag.locator('.maand-titels')).toContainText('nog 2');
    await expect(dag.locator('.maand-titels')).toContainText('3 taken');
    await expect(dag.locator('.maand-balkjes')).toHaveCount(0);
  } else {
    await expect(dag.locator('.maand-balkjes i')).toHaveCount(3);   // hoogstens drie; het aantal staat in de beschrijving
    await expect(dag.locator('.maand-titels')).toHaveCount(0);
  }
  await geenHorizontaleScroll(page);
});

test('iPhone en tablet: een tik in de maand toont die dag eronder, zonder van scherm te wisselen; terug naar vandaag met één tik', async ({ page }) => {
  await weergave(page, 'Maand');
  if (isDesktop(page)) { await expect(page.locator('.maand-gekozen')).toHaveCount(0); return; }
  const cel = (d: string) => page.getByRole('cell').getByRole('button', { name: new RegExp(`^${d}`) });
  await expect(cel('zaterdag 10 oktober')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'zaterdag 10 oktober, vandaag' })).toContainText('Bezet');
  await cel('zaterdag 17 oktober').click();
  await weergaveIs(page, 'Maand');
  await expect(cel('zaterdag 17 oktober')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'zaterdag 17 oktober' })).toContainText('Zwemles');
  for (const b of await page.locator('.maand-knop').all()) {
    const v = (await b.boundingBox())!;
    expect(v.height).toBeGreaterThanOrEqual(44);
    expect(v.width).toBeGreaterThanOrEqual(44);
  }
  for (const sel of ['.maand-dag.gekozen .maand-nr', '.maand-koppen span']) expect((await laagsteContrast(page, sel))!.waarde).toBeGreaterThanOrEqual(4.5);
  // Een lege dag: één regel met de + erbij.
  await cel('woensdag 7 oktober').click();
  await expect(page.getByRole('region', { name: 'woensdag 7 oktober' })).toContainText('Niets gepland');
  await expect(page.getByRole('button', { name: 'Toevoegen op woensdag 7 oktober' })).toBeVisible();
  await page.getByRole('button', { name: 'Naar vandaag' }).click();
  await expect(cel('zaterdag 10 oktober')).toHaveAttribute('aria-pressed', 'true');
  await geenHorizontaleScroll(page);
});

test('informatieve tekst in de Agenda heeft minstens 4,5:1 contrast, ook voorbije afspraken en lege dagen', async ({ page }) => {
  await weergave(page, 'Week');
  for (const sel of ['.week-tijd', '.week-sub', '.week-leeg', '.week-dag-naam', '.week-dag-nr', '.week-rij-titel']) {
    const c = await laagsteContrast(page, sel);
    if (c) expect(c.waarde, `${sel} ("${c.tekst}")`).toBeGreaterThanOrEqual(4.5);
  }
  await weergave(page, 'Dag');
  for (const sel of ['.rij-tijd', '.rij-tijd small', '.rij-titel', '.rij-sub', '.plek']) {
    const c = await laagsteContrast(page, '.dagblok ' + sel);
    if (c) expect(c.waarde, `${sel} ("${c.tekst}")`).toBeGreaterThanOrEqual(4.5);
  }
  await weergave(page, 'Maand');
  for (const sel of ['.maand-koppen span', '.maand-dag:not(.buiten) .maand-nr', '.maand-titels span']) {
    const c = await laagsteContrast(page, sel);
    if (c) expect(c.waarde, `${sel} ("${c.tekst}")`).toBeGreaterThanOrEqual(4.5);
  }
});

// ---------- Stap 2: het dagblok (A4) en afgerond ingeklapt (A7) ----------
const dag = (p: Page) => p.getByRole('region', { name: /^Dagoverzicht/ });

test('Dag: één blok, afspraken vóór taken, zonder kopjes; een lege dag is één zin (A4)', async ({ page }) => {
  await weergave(page, 'Dag');
  await expect(dag(page).locator('.dagblok')).toHaveCount(1);
  await expect(dag(page).getByRole('heading', { name: /^(Afspraken|Taken)$/ })).toHaveCount(0);
  const afspraken = dag(page).getByRole('list', { name: 'Afspraken' });
  const taken = dag(page).getByRole('list', { name: 'Taken' });
  await expect(afspraken.getByRole('listitem')).toHaveCount(4);
  await expect(afspraken).toContainText('Bezet');
  await expect(taken.getByRole('checkbox')).toHaveCount(3);
  const [a, t] = await Promise.all([afspraken.boundingBox(), taken.boundingBox()]);
  expect(a!.y, 'afspraken staan boven de taken').toBeLessThan(t!.y);
  await expect(dag(page).locator('.dagblok-scheiding')).toBeVisible();
  await expect(taken.getByRole('checkbox', { name: 'Plantenbak water geven' }).locator('.vinkje')).toHaveAttribute('style', /--ring:\s*var\(--lid-3\)/);
  // Woensdag 7 oktober is leeg: één rustige zin in plaats van "Geen afspraken." en "Geen taken.".
  for (let n = 0; n < 3; n++) await page.getByRole('button', { name: 'Vorige dag' }).click();
  await expect(dag(page)).toContainText('Niets gepland.');
  await expect(dag(page).locator('.dagblok')).toHaveCount(0);
  await expect(dag(page)).not.toContainText('Geen afspraken');
  const c = await laagsteContrast(page, '.dagblok-leeg');
  expect(c!.waarde).toBeGreaterThanOrEqual(4.5);
  await geenHorizontaleScroll(page);
});

test('Dag: afgerond staat ingeklapt; afvinken verplaatst de taak, en terug (A7)', async ({ page }) => {
  await weergave(page, 'Dag');
  const taken = dag(page).getByRole('list', { name: 'Taken' });
  const knop = dag(page).getByRole('button', { name: /afgerond ·/ });
  await expect(knop).toHaveText('1 afgerond · tonen');
  await expect(knop).toHaveAttribute('aria-expanded', 'false');
  await expect(dag(page).getByRole('list', { name: 'Afgerond' })).toHaveCount(0);
  await expect(dag(page)).not.toContainText('Groene container');
  await knop.click();
  await expect(knop).toHaveText('1 afgerond · verbergen');
  await expect(dag(page).getByRole('list', { name: 'Afgerond' })).toContainText('Groene container');
  // Afvinken: de taak verhuist van "Taken" naar "Afgerond".
  await taken.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' }).click();
  await expect(taken).not.toContainText('Cadeautje voor Noor kopen');
  await expect(knop).toHaveText('2 afgerond · verbergen');
  const afgerond = dag(page).getByRole('list', { name: 'Afgerond' });
  await expect(afgerond.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveAttribute('aria-checked', 'true');
  await afgerond.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' }).click();
  await expect(taken.getByRole('checkbox', { name: 'Cadeautje voor Noor kopen' })).toHaveAttribute('aria-checked', 'false');
  await expect(knop).toHaveText('1 afgerond · verbergen');
  const c = await laagsteContrast(page, '.dagblok .afgerond-knop');
  expect(c!.waarde).toBeGreaterThanOrEqual(4.5);
  // Een andere dag begint weer ingeklapt.
  await page.getByRole('button', { name: 'Volgende dag' }).click();
  await page.getByRole('button', { name: 'Vorige dag' }).click();
  await expect(dag(page).getByRole('button', { name: /afgerond ·/ })).toHaveAttribute('aria-expanded', 'false');
});

test('Week: afgerond staat per dag ingeklapt en is per dag open te klappen (A7)', async ({ page }) => {
  await weergave(page, 'Week');
  await expect(page.getByRole('checkbox', { name: 'Groene container buiten zetten' })).toBeHidden();
  const knop = page.getByRole('button', { name: '1 afgerond op zaterdag 10 oktober, tonen' });
  await expect(knop).toHaveText('1 afgerond');
  await knop.click();
  await expect(page.getByRole('checkbox', { name: 'Groene container buiten zetten' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: '1 afgerond op zaterdag 10 oktober, verbergen' })).toHaveAttribute('aria-expanded', 'true');
  const c = await laagsteContrast(page, '.week-afgerond .afgerond-knop');
  expect(c!.waarde).toBeGreaterThanOrEqual(4.5);
  expect(await gebrokenWoorden(page)).toEqual([]);
  await geenHorizontaleScroll(page);
});

// ---------- Stap 3: taken zonder datum ingeklapt (A8) ----------
const zdKnop = (p: Page) => p.getByRole('button', { name: /^Zonder datum · / });
const zdLijst = (p: Page) => p.getByRole('list', { name: 'Taken zonder datum' });

test('Zonder datum: standaard ingeklapt met een zichtbare telling; de stand blijft staan tijdens het navigeren (A8)', async ({ page }) => {
  await weergave(page, 'Week');
  await expect(page.getByRole('heading', { name: /^Zonder datum · 2 open · 9 uit plannen/ })).toBeVisible();
  await expect(zdKnop(page)).toHaveText('Zonder datum · 2 open · 9 uit plannen');
  await expect(zdKnop(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(zdLijst(page)).toBeHidden();
  await zdKnop(page).click();
  await expect(zdKnop(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(zdLijst(page)).toContainText('Aanslag gemeentebelasting nakijken');
  // De voorbereiding van een vakantie zonder datum staat er ook, met de vakantie erbij (F8).
  await expect(zdLijst(page).getByRole('button', { name: 'Kattenoppas vragen openen' })).toContainText('Frankrijk');
  // Naar Vandaag en terug, en via de Dag terug naar de Week: nog steeds open.
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Overzicht' }).click();
  await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Agenda' }).click();
  await expect(zdKnop(page)).toHaveAttribute('aria-expanded', 'true');
  await weergave(page, 'Dag');
  await expect(zdLijst(page)).toBeVisible();
  await weergave(page, 'Week');
  await zdKnop(page).click();
  await expect(zdLijst(page)).toBeHidden();
  // Ook onder de Maand, want daar opent de Agenda nu op.
  await weergave(page, 'Maand');
  await expect(page.getByRole('heading', { name: /^Zonder datum/ })).toHaveCount(1);
  const c = await (async () => { await weergave(page, 'Week'); return laagsteContrast(page, '.zd-knop, .zd-telling'); })();
  expect(c!.waarde).toBeGreaterThanOrEqual(4.5);
  const knop = await zdKnop(page).boundingBox();
  expect(knop!.height, 'de knop is groot genoeg om te raken').toBeGreaterThanOrEqual(44);
  await geenHorizontaleScroll(page);
});

test('Zonder datum op de Dag: laptop in een zijkolom, altijd open; mobiel en tablet ingeklapt onder de dag (A8)', async ({ page }) => {
  await weergave(page, 'Dag');
  const blok = await page.locator('.dagblok').boundingBox();
  if (isDesktop(page)) {
    await expect(zdLijst(page)).toBeVisible();
    await expect(zdKnop(page)).toBeHidden();
    await expect(page.getByRole('heading', { name: /^Zonder datum · 2 open · 9 uit plannen/ })).toBeVisible();
    const zij = await page.locator('.zonder-datum.zij').boundingBox();
    expect(zij!.x, 'de zijkolom staat rechts van de dag').toBeGreaterThan(blok!.x + blok!.width);
  } else {
    await expect(zdKnop(page)).toHaveAttribute('aria-expanded', 'false');
    await expect(zdLijst(page)).toBeHidden();
    const knop = await zdKnop(page).boundingBox();
    expect(knop!.y, 'de knop staat onder de dag').toBeGreaterThan(blok!.y + blok!.height);
  }
  expect(await gebrokenWoorden(page)).toEqual([]);
  await geenHorizontaleScroll(page);
});

test('Zonder datum: afvinken gaat naar een eigen ingeklapte groep afgerond; de telling blijft zichtbaar; taken zonder persoon blijven bij elk filter', async ({ page }) => {
  await weergave(page, 'Week');
  await zdKnop(page).click();
  await zdLijst(page).getByRole('checkbox', { name: 'Aanslag gemeentebelasting nakijken' }).click();
  await expect(zdKnop(page)).toHaveText('Zonder datum · 1 open · 9 uit plannen');
  const sectie = page.locator('section.zonder-datum');
  const afgerond = sectie.getByRole('button', { name: '2 afgerond · tonen' });
  await expect(afgerond).toHaveAttribute('aria-expanded', 'false');
  await afgerond.click();
  const lijst = page.getByRole('list', { name: 'Afgerond zonder datum' });
  await lijst.getByRole('checkbox', { name: 'Aanslag gemeentebelasting nakijken' }).click();
  await expect(zdKnop(page)).toHaveText('Zonder datum · 2 open · 9 uit plannen');
  // O7 (26 oktober 2026), gebouwd met besluit 20: een taak zonder persoon hoort bij het hele gezin en blijft ook met één
  // lid gekozen zichtbaar (taakPast).
  await kiesFilter(page, 'Daan');
  await expect(zdLijst(page).getByRole('checkbox', { name: 'Aanslag gemeentebelasting nakijken' })).toBeVisible();
  await kiesFilter(page, 'Iedereen');
  await expect(zdKnop(page)).toHaveText('Zonder datum · 2 open · 9 uit plannen');
});

// ---------- Agenda 2.0: de weekstrip, de weeklijst (K2) en het filter (K4) ----------
const strip = (p: Page) => p.getByRole('group', { name: 'Kies een dag' });
const stripDag = (p: Page, dag: string) => strip(p).getByRole('button', { name: new RegExp(`^${dag}(, vandaag)?:`) });

test('iPhone en tablet: weekstrip met een stip per persoon; bladeren begint op maandag, terug bij vandaag (K2)', async ({ page }) => {
  await weergave(page, 'Week');
  if (isDesktop(page)) { await expect(strip(page)).toHaveCount(0); await expect(page.locator('section.week-dag')).toHaveCount(7); return; }
  await expect(strip(page).getByRole('button')).toHaveCount(7);
  await expect(strip(page).getByRole('button', { name: 'zaterdag 10 oktober, vandaag: 4 afspraken, 3 taken' })).toHaveAttribute('aria-pressed', 'true');
  await expect(stripDag(page, 'maandag 5 oktober')).toHaveAccessibleName('maandag 5 oktober: niets gepland');
  await expect(stripDag(page, 'zaterdag 10 oktober').locator('i')).toHaveCount(4);   // Daan, Lotte, Thomas en het gezin
  await expect(stripDag(page, 'maandag 5 oktober').locator('i')).toHaveCount(0);
  await page.getByRole('button', { name: 'Volgende week' }).click();
  await expect(page.getByText('12 – 18 oktober · week 42')).toBeVisible();
  await expect(stripDag(page, 'maandag 12 oktober')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('button', { name: 'Naar vandaag' }).click();
  await expect(stripDag(page, 'zaterdag 10 oktober')).toHaveAttribute('aria-pressed', 'true');
  // De gekozen dag gaat mee naar de Dag.
  await stripDag(page, 'vrijdag 9 oktober').click();
  await weergave(page, 'Dag');
  await expect(page.locator('.week-titel')).toContainText('Gisteren');
  await weergave(page, 'Week');
  await expect(stripDag(page, 'vrijdag 9 oktober')).toHaveAttribute('aria-pressed', 'true');
});

test('iPhone en tablet: stippen en balkjes staan voor afspraken, ook op voorbije dagen; een dag met alleen taken heeft er geen', async ({ page }) => {
  await weergave(page, 'Week');
  if (isDesktop(page)) return;
  // Vrijdag 9 heeft alleen een taak: geen stip, wel in de beschrijving en in de lijst.
  await expect(stripDag(page, 'vrijdag 9 oktober')).toHaveAccessibleName('vrijdag 9 oktober: 1 taak');
  await expect(stripDag(page, 'vrijdag 9 oktober').locator('i')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'vrijdag 9 oktober' })).toContainText('Toestemmingsformulier schoolreis');
  // Zaterdag 3 is voorbij en houdt de stippen van Daan en Thomas.
  await page.getByRole('button', { name: 'Vorige week' }).click();
  await expect(stripDag(page, 'zaterdag 3 oktober')).toHaveAccessibleName('zaterdag 3 oktober: 2 afspraken');
  await expect(stripDag(page, 'zaterdag 3 oktober').locator('i')).toHaveCount(2);
  await weergave(page, 'Maand');
  const cel = (d: string) => page.getByRole('cell').getByRole('button', { name: new RegExp(`^${d}`) });
  await expect(cel('vrijdag 9 oktober').locator('.maand-balkjes i')).toHaveCount(0);
  await expect(cel('zaterdag 3 oktober').locator('.maand-balkjes i')).toHaveCount(2);
});

test('iPhone en tablet: alle zeven dagen in één lijst; een tik in de strip brengt de dag bovenin en de kop blijft staan (K2)', async ({ page }) => {
  await weergave(page, 'Week');
  if (isDesktop(page)) return;
  await page.getByRole('button', { name: 'Volgende week' }).click();
  await expect(page.locator('section.week-dag')).toHaveCount(7);
  const dinsdag = page.getByRole('region', { name: 'dinsdag 13 oktober' });
  await stripDag(page, 'dinsdag 13 oktober').click();
  const kop = (await page.locator('.agenda-kop').boundingBox())!;
  const top = (await dinsdag.boundingBox())!.y;
  const opEinde = await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1);
  expect(top, 'de dag verdwijnt niet achter de kop').toBeGreaterThanOrEqual(kop.y + kop.height - 2);   // hoogstens de scheidingslijn
  if (!opEinde) {
    expect(top).toBeLessThanOrEqual(kop.y + kop.height + 1);
    expect(kop.y, 'de kop staat vast bovenaan').toBeLessThanOrEqual(1);
  }
  // Bij het openen staat vandaag bovenin; de eerste afspraak begint op of boven 200 px (beslispakket §10, op 390 × 844).
  await page.getByRole('button', { name: 'Naar vandaag' }).click();
  if (page.viewportSize()!.width === 390) {
    expect((await page.getByRole('button', { name: /^Zwemles, 09:15/ }).boundingBox())!.y).toBeLessThanOrEqual(200);
  }
  // Een lege dag is één regel van hoogstens 32 px zonder knoppen; gekozen krijgt hij de dagknop en de +.
  const maandag = page.getByRole('region', { name: 'maandag 5 oktober' });
  await expect(maandag).toContainText('niets gepland');
  expect((await maandag.boundingBox())!.height).toBeLessThanOrEqual(32);
  await expect(maandag.getByRole('button')).toHaveCount(0);
  await stripDag(page, 'maandag 5 oktober').click();
  await expect(maandag.getByRole('button', { name: 'Toevoegen op maandag 5 oktober' })).toBeVisible();
  // Tikvlakken van de strip: minstens 40 × 44 px (zeven naast elkaar op 320 px).
  for (const b of await strip(page).getByRole('button').all()) {
    const v = (await b.boundingBox())!;
    expect(v.width).toBeGreaterThanOrEqual(40);
    expect(v.height).toBeGreaterThanOrEqual(44);
  }
  for (const sel of ['.strip-naam', '.strip-nr', '.week-dag.kort h2', '.week-leeg']) {
    const c = await laagsteContrast(page, sel);
    if (c) expect(c.waarde, `${sel} ("${c.tekst}")`).toBeGreaterThanOrEqual(4.5);
  }
  expect(await gebrokenWoorden(page)).toEqual([]);
  await geenHorizontaleScroll(page);
});

test('gezinsfilter: één tik, ook "Kinderen"; nog een tik zet het uit (A6, K4, O7)', async ({ page }) => {
  await weergave(page, 'Week');
  // Laptop: een rij knoppen. iPhone en tablet: een compact uitklapmenu (premium-upgrade).
  const groep = page.getByRole('group', { name: 'Wiens agenda' });
  const menu = page.getByRole('button', { name: /^Wiens agenda: / });
  const namen = ['Iedereen', 'Kinderen', 'Eva', 'Thomas', 'Lotte', 'Daan'];
  if (isDesktop(page)) await expect(groep.getByRole('button')).toHaveText(namen);
  else {
    await menu.click();
    await expect(page.getByRole('dialog', { name: 'Wiens agenda' }).locator('.lijst button')).toHaveText(namen);
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
  }
  await filterIs(page, 'Iedereen');
  const vandaag = page.getByRole('region', { name: 'zaterdag 10 oktober, vandaag' });
  await kiesFilter(page, 'Lotte');
  await expect(vandaag).not.toContainText('Zwemles');
  await expect(vandaag).toContainText('Voetbal');
  await kiesFilter(page, 'Kinderen');
  await expect(vandaag).toContainText('Zwemles');            // Daan
  await expect(vandaag).toContainText('Voetbal');            // Lotte
  await expect(vandaag).toContainText('Pizza bakken');       // voor iedereen
  await expect(vandaag).not.toContainText('Bezet');          // Thomas
  const c = await laagsteContrast(page, isDesktop(page) ? '.filter-rij .keuze' : '.weergave-knop');
  expect(c!.waarde).toBeGreaterThanOrEqual(4.5);
  if (isDesktop(page)) await groep.getByRole('button', { name: 'Kinderen' }).click();
  else await kiesFilter(page, 'Iedereen');
  await filterIs(page, 'Iedereen');
  await expect(vandaag).toContainText('Bezet');
  await geenHorizontaleScroll(page);
});

test('iPhone en tablet: kop met één weergaveknop; "Vandaag" zweeft binnen duimbereik als vandaag niet in beeld is (K1)', async ({ page }) => {
  if (isDesktop(page)) { await expect(page.getByRole('tab')).toHaveCount(4); return; }
  await expect(page.getByRole('tab')).toHaveCount(0);
  const knop = page.getByRole('button', { name: 'Weergave: Week' });
  await knop.click();
  const keuze = page.getByRole('dialog', { name: 'Weergave' });
  await expect(keuze.getByRole('button', { name: /^Week/ })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(keuze).toHaveCount(0);
  await expect(knop).toBeFocused();
  // Tikvlakken in de kop: minstens 44 px hoog.
  for (const b of await page.locator('.agenda-titelrij button, .agenda-balk button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await kiesFilter(page, 'Eva');
  await kiesFilter(page, 'Iedereen');
  const vandaag = page.getByRole('button', { name: 'Naar vandaag, zaterdag 10 oktober' });
  await expect(vandaag).toHaveCount(0);
  await page.getByRole('button', { name: 'Volgende week' }).click();
  await expect(vandaag).toHaveText('Vandaag · za 10');
  const [b, nav] = [(await vandaag.boundingBox())!, (await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).boundingBox())!];
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.y + b.height, 'de knop staat boven de tabbalk').toBeLessThanOrEqual(nav.y);
  await vandaag.click();
  await expect(vandaag).toHaveCount(0);
  await expect(page.getByText('5 – 11 oktober · week 41')).toBeVisible();
});
