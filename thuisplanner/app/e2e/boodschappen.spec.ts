import { expect, test, type Page } from '@playwright/test';

// Premium-upgrade: twee lijsten (Nu te kopen en Later nodig), compacte regels met een snelmenu, en drie weergaven.
const START = './?nu=2026-10-10T11:20#/boodschappen';
const kies = async (p: Page, naam: RegExp) => {
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: naam }).click();
};
const lijst = (p: Page, naam: RegExp) => p.getByRole('group', { name: 'Welke lijst' }).getByRole('button', { name: naam });

test('toevoegen komt op de lijst die je ziet: nu of later', async ({ page }) => {
  await page.goto(START);
  await expect(lijst(page, /^Nu te kopen/)).toHaveText('Nu te kopen 5');
  await lijst(page, /^Later nodig/).click();
  await page.getByLabel('Boodschappen voor later toevoegen').fill('Koffiefilters');
  await page.getByLabel('Boodschappen voor later toevoegen').press('Enter');
  await expect(page.getByRole('list', { name: 'Later nodig' }).getByRole('checkbox', { name: 'Koffiefilters' })).toBeVisible();
  await expect(lijst(page, /^Later nodig/)).toHaveText('Later nodig 5');
  await expect(lijst(page, /^Nu te kopen/)).toHaveText('Nu te kopen 5');
});

test('snelmenu: naar Later nodig, ongedaan maken en verwijderen; met het toetsenbord terug op de knop', async ({ page }) => {
  await page.goto(START);
  const meer = page.getByRole('button', { name: 'Meer voor Melk' });
  await meer.click();
  await page.keyboard.press('Escape');
  await expect(meer).toBeFocused();
  await meer.click();
  await page.getByRole('dialog', { name: 'Melk' }).getByRole('button', { name: /^Later nodig/ }).click();
  await expect(lijst(page, /^Later nodig/)).toHaveText('Later nodig 5');
  await expect(page.getByRole('checkbox', { name: 'Melk' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ongedaan maken' }).click();
  await expect(page.getByRole('checkbox', { name: 'Melk' })).toBeVisible();
  await meer.click();
  await page.getByRole('dialog', { name: 'Melk' }).getByRole('button', { name: 'Verwijderen' }).click();
  await expect(page.getByRole('checkbox', { name: 'Melk' })).toHaveCount(0);
  await expect(lijst(page, /^Nu te kopen/)).toHaveText('Nu te kopen 4');
});

test('drie weergaven tonen dezelfde boodschappen; de keuze blijft op dit toestel', async ({ page }) => {
  await page.goto(START);
  await kies(page, /^Van A tot Z/);
  await expect(page.getByRole('list', { name: 'Van A tot Z' }).locator('.rij-titel')).toHaveText(['Bananen', 'Melk', 'Mozzarella', 'Pizzadeeg', 'Tomaten']);
  await kies(page, /^Winkelmodus/);
  await expect(page.getByText('1 van 6 in het mandje')).toBeVisible();
  await expect(page.getByLabel('Boodschappen toevoegen')).toHaveCount(0);
  const vink = page.getByRole('checkbox', { name: 'Melk' });
  expect((await vink.boundingBox())!.height).toBeGreaterThanOrEqual(56);
  await vink.click();
  await expect(page.getByText('2 van 6 in het mandje')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Weergave: Winkelmodus' })).toBeVisible();
});

test('alles gehaald en mandje leeg: een rustig leeg scherm', async ({ page }) => {
  await page.goto(START);
  for (const n of ['Tomaten', 'Bananen', 'Melk', 'Mozzarella', 'Pizzadeeg']) await page.getByRole('checkbox', { name: n }).click();
  await page.getByRole('button', { name: 'Mandje leegmaken' }).click();
  await expect(page.getByText('Niets meer nodig')).toBeVisible();
  await expect(page.getByText('Alles is in huis.')).toBeVisible();
});

for (const stijl of ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken']) {
  test(`${stijl}: niets overlapt of valt buiten beeld, ook op 320 px; tikvlakken van minstens 44 px`, async ({ page }) => {
    await page.goto('./?nu=2026-10-10T11:20#/vandaag');
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    await page.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Boodschappen' }).click();
    const maten = page.viewportSize()!.width < 960 ? [page.viewportSize()!.width, 320] : [1280];
    // Ook met een breder lettertype: elk toestel heeft zijn eigen letter, dus krap passen telt niet.
    for (const ruim of [false, true]) for (const width of maten) {
      await page.setViewportSize({ width, height: 800 });
      if (ruim) await page.addStyleTag({ content: '.rij-titel, .rij-sub, .rij-actie { letter-spacing: .06em !important; }' });
      for (const l of [/^Nu te kopen/, /^Later nodig/]) {
        await lijst(page, l).click();
        // De titel zelf (niet het blok) blijft binnen de kop, en geen naam breekt midden in een woord.
        expect(await page.locator('h1').evaluate(h => { const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().right <= h.parentElement!.getBoundingClientRect().right + 1; })).toBe(true);
        expect(await page.locator('.rij-titel').evaluateAll(els => els.filter(e => {
          const t = e.firstChild!, regels = (a: number, b: number) => { const r = document.createRange(); r.setStart(t, a); r.setEnd(t, b); return r.getClientRects().length; };
          return [...e.textContent!.matchAll(/\S+/g)].some(m => regels(m.index, m.index + m[0].length) > 1);
        }).map(e => e.textContent))).toEqual([]);
        expect(await page.locator('.boodschappen .vink-knop, .rij-meer, .rij-actie, .boodschap-lijsten button, .boodschap-snel button').evaluateAll(els => els
          .map(e => ({ naam: e.getAttribute('aria-label') ?? e.textContent, v: e.getBoundingClientRect() }))
          .filter(({ v }) => v.width > 0 && Math.min(v.width, v.height) < 43.5).map(x => x.naam))).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
  });
}
