import { expect, type Locator, type Page } from '@playwright/test';

export const STIJLEN = ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken'];

/** Doet iets in elke stijl, in licht en donker (gekozen via het menu Weergave op het Overzicht). */
export async function inElkeStijl(page: Page, doe: (naam: string) => Promise<void>) {
  for (const stijl of STIJLEN) for (const modus of ['Licht', 'Donker']) {
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('radio', { name: modus, exact: true }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    await doe(`${stijl} ${modus}`);
  }
}

/** Elke tekst op een venster van glas haalt contrast 4,5, op de donkerste en de lichtste kant van het glas. */
export async function leesbaarOpGlas(vel: Locator, kiezer: string, naam: string, /** false: gewoon op de pagina. */ opGlas = true) {
  await vel.page().waitForTimeout(300);
  const laagst = await vel.evaluate((v, kies) => {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const kleur = (lagen: string[]) => { c.clearRect(0, 0, 1, 1); for (const l of lagen) { c.fillStyle = l; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const licht = (k: number[]) => { const [r, g, b] = k.map(x => x / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
    // De donkerste en lichtste kant van het glas, met de pagina eronder.
    const body = getComputedStyle(document.body).backgroundColor;
    const glas = getComputedStyle(v).backgroundImage.match(/(?:color|rgba?)\([^()]*\)/g) ?? ['transparent'];
    let min = 99, wie = '';
    for (const e of v.querySelectorAll<HTMLElement>(kies)) for (const g of glas) {
      const lagen: string[] = [];
      for (let x: HTMLElement | null = e; x && x !== v; x = x.parentElement) lagen.unshift(getComputedStyle(x).backgroundColor);
      const onder = [body, g, ...lagen];
      const [a, b] = [licht(kleur([...onder, getComputedStyle(e).color])), licht(kleur(onder))].sort((p, q) => q - p);
      const k = (a + .05) / (b + .05);
      if (k < min) { min = k; wie = e.className + ' ' + e.textContent; }
    }
    return { min, wie, glas: glas.length };
  }, kiezer);
  expect(laagst.glas).toBe(opGlas ? 2 : 1);
  expect(laagst.min, `${naam}: ${laagst.wie}`).toBeGreaterThanOrEqual(4.5);
}
