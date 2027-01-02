import { expect, test, type Page } from '@playwright/test';

// De zwevende glazen navigatiebalk (goedgekeurd ontwerp van 29 december 2026): de pagina loopt er zichtbaar achter en omheen
// door, nergens een dichte strook, en niets blijft onbereikbaar.
const smal = (p: Page) => p.viewportSize()!.width < 960;
const veilig = async (p: Page, bottom: number) => (await p.context().newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 0, bottom, left: 0, right: 0 } } as never);
const SCHERMEN = ['vandaag', 'agenda', 'boodschappen', 'meer', 'plannen', 'vakanties', 'spullen', 'instellingen/uiterlijk'];

test('maten uit het ontwerp op 393 px, en boven de veilige zone van de iPhone', async ({ page }) => {
  test.skip(!smal(page), 'op een groot scherm is het een zijbalk');
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('./?nu=2026-10-10T11:20#/meer');
  const kader = async (k: string) => (await page.locator(k).boundingBox())!;
  let balk = await kader('.nav');
  expect(balk).toMatchObject({ x: 9, width: 375, height: 59 });
  expect(852 - balk.y - balk.height).toBe(9);
  await veilig(page, 34);
  await expect.poll(async () => { balk = await kader('.nav'); return 852 - balk.y - balk.height; }).toBe(37);
  const actief = await kader('.nav-item[aria-current="page"]'), plus = await kader('.nav-plus');
  expect([Math.round(actief.width), actief.height, plus.width, plus.height]).toEqual([61, 44, 44, 44]);
  // Glas: doorschijnend met vervaging.
  const stijl = await page.locator('.nav').evaluate(e => { const s = getComputedStyle(e); return [s.backgroundColor, s.backdropFilter]; });
  expect(stijl[0]).toMatch(/(\/ 0\.|, 0\.)\d+\)$/);
  expect(stijl[1]).toContain('blur');
});

test('naast en onder de balk ligt de pagina zelf, en onderaan is alles op elk scherm bereikbaar', async ({ page }) => {
  test.skip(!smal(page), 'op een groot scherm is het een zijbalk');
  await page.goto('./?nu=2026-10-10T11:20#/vandaag');
  await veilig(page, 34);
  for (const s of SCHERMEN) {
    await page.evaluate(h => { location.hash = '#/' + h; }, s);
    await expect(page.locator('main')).toBeVisible();
    await page.waitForTimeout(150);
    const uit = await page.evaluate(() => {
      const b = document.querySelector('.nav')!.getBoundingClientRect();
      // Net buiten de balk ligt alleen de pagina: links, rechts, eronder en in de ronde hoeken.
      const punten: [number, number][] = [[3, b.top + 30], [innerWidth - 3, b.top + 30], [innerWidth / 2, b.bottom + 6], [b.left + 3, b.bottom - 3]];
      const strook = punten.some(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        for (let n = e; n && n !== document.body && !n.closest('main'); n = n.parentElement) if (getComputedStyle(n).position === 'fixed') return true;
        return false;
      });
      scrollTo(0, document.documentElement.scrollHeight);
      const laatste = [...document.querySelectorAll('main button, main a, main input, main p, main li')].filter(e => e.getClientRects().length && !e.closest('.vandaag-zwevend'))
        .reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
      return { strook, over: b.top - laatste };
    });
    expect(uit.strook, `${s}: strook`).toBe(false);
    expect(uit.over, `${s}: laatste onderdeel boven de balk`).toBeGreaterThanOrEqual(0);
  }
});

test('leesbaar in elke stijl, ook als er puur zwart of wit achter het glas schuift', async ({ page }) => {
  test.skip(!smal(page), 'op een groot scherm is het een zijbalk');
  await page.goto('./?nu=2026-10-10T11:20#/vandaag');
  for (const stijl of ['Standaard', 'Samen', 'Helder', 'Flow', 'Focus', 'Blokken']) for (const modus of ['Licht', 'Donker']) {
    await page.getByRole('button', { name: /^Weergave: / }).click();
    const menu = page.getByRole('dialog', { name: 'Weergave' });
    await menu.getByRole('group', { name: 'Stijl' }).getByRole('radio', { name: new RegExp(`^${stijl}`) }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('radio', { name: modus, exact: true }).evaluate((e: HTMLElement) => e.click());
    await menu.getByRole('button', { name: 'Sluiten' }).click();
    await expect.poll(() => page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const kleur = (l: string[]) => { c.clearRect(0, 0, 1, 1); for (const x of l) { c.fillStyle = x; c.fillRect(0, 0, 1, 1); } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const licht = (k: number[]) => { const [r, g, b] = k.map(x => x / 255).map(x => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
      const glas = getComputedStyle(document.querySelector('.nav')!).backgroundColor;
      return Math.min(...[...document.querySelectorAll('.nav-item')].flatMap(e => ['#000', '#fff'].map(achter => {
        const s = getComputedStyle(e), onder = [achter, glas, s.backgroundColor];
        const [a, b] = [licht(kleur([...onder, s.color])), licht(kleur(onder))].sort((x, y) => y - x);
        return (a + .05) / (b + .05);
      })));
    }), { message: `${stijl} ${modus}` }).toBeGreaterThanOrEqual(4.5);
  }
});

test('de plusknop staat precies in het midden, bij elke breedte, stijl, modus, lettergrootte en tekstlengte', async ({ page }) => {
  test.skip(!smal(page), 'op een groot scherm is het een zijbalk');
  await page.goto('./?nu=2026-10-10T11:20#/vandaag');
  await expect(page.locator('.nav-plus')).toBeVisible();
  const naast = () => page.evaluate(() => Math.max(...['.nav-plus', '.nav-plus svg'].map(k => {
    const r = document.querySelector(k)!.getBoundingClientRect();
    return Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2);
  })));
  for (const stijl of ['', 'samen', 'helder', 'flow', 'focus', 'blokken']) for (const modus of ['light', 'dark']) {
    await page.evaluate(([s, m]) => { const e = document.documentElement; if (s) e.dataset.stijl = s; else delete e.dataset.stijl; e.dataset.theme = m; }, [stijl, modus]);
    for (const width of [320, 360, 375, 393, 430, 600, 767]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await naast(), `${stijl} ${modus} ${width}`).toBeLessThanOrEqual(.1);
    }
  }
  await page.addStyleTag({ content: 'html { font-size: 28px !important; } .nav-item { font-size: 20px !important; }' });
  for (const [i, tekst] of ['Een heel erg lang label', 'X'].entries()) for (const width of [320, 393, 767]) {
    await page.setViewportSize({ width, height: 800 });
    await page.locator('.nav-naam').nth(i ? 0 : 3).evaluate((e, t) => { e.textContent = t; }, tekst);
    expect(await naast(), `${tekst} ${width}`).toBeLessThanOrEqual(.1);
  }
});

// Een pagina die breder is dan het scherm rekt op een telefoon ook de vaste balk op: de plus stond dan bij grote tekst tot
// 89 px naast het midden. De oorzaak was tekst die niet mocht afbreken; daarom telt hier ook de breedte van de pagina.
test('ook met tekst op 200% blijft elke pagina binnen het scherm en de plus precies in het midden', async ({ page }) => {
  test.skip(!smal(page), 'op een groot scherm is het een zijbalk');
  test.slow();
  for (const breed of [320, 375, 440]) {
    await page.setViewportSize({ width: breed, height: 850 });
    for (const s of SCHERMEN) {
      await page.goto('about:blank');
      await page.goto('./?nu=2026-10-10T11:20#/' + s);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(150);
      for (const stijl of ['', 'samen', 'helder', 'flow', 'focus', 'blokken']) {
        const uit = await page.evaluate(stijl => {
          const html = document.documentElement, alles = [...document.querySelectorAll<HTMLElement>('body *')].filter(e => e.style);
          for (const e of alles) e.style.removeProperty('font-size');
          if (stijl) html.dataset.stijl = stijl; else delete html.dataset.stijl;
          const maten = alles.map(e => parseFloat(getComputedStyle(e).fontSize));
          alles.forEach((e, i) => e.style.setProperty('font-size', maten[i] * 2 + 'px', 'important'));
          const midden = (k: string) => { const r = document.querySelector(k)!.getBoundingClientRect(); return r.left + r.width / 2; };
          return { breder: html.scrollWidth - screen.width, knop: Math.abs(midden('.nav-plus') - screen.width / 2), teken: Math.abs(midden('.nav-plus svg') - screen.width / 2) };
        }, stijl);
        const waar = `${breed} px, ${s}, ${stijl || 'standaard'}`;
        expect(uit.breder, `${waar}: pagina breder dan het scherm`).toBeLessThanOrEqual(0);
        expect(Math.max(uit.knop, uit.teken), `${waar}: plus naast het midden`).toBeLessThanOrEqual(0.5);
      }
    }
  }
});
