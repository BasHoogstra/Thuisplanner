// Releasecontrole: een update mag niemand uitloggen. Twee gebruikers, elk op een eigen toestel, krijgen een reeks
// uitrollen na elkaar: overdag, na een nacht (het toegangstoken is verlopen) en met een oude pagina die zichzelf bijwerkt.
// Het nepproject wisselt het vernieuwingstoken bij elke vernieuwing en weigert een onbekend token. Alleen het
// token van vlak daarvoor geeft opnieuw de actieve sessie terug: zo vangt Supabase Auth een verloren antwoord op.
//
// Standaard is elke "uitrol" dezelfde build met andere bestandsnamen. Met KG_UPDATE_BUILDS (mappen, gescheiden door ;)
// worden builds van verschillende versies na elkaar uitgerold; `npm run e2e:update` maakt ze met het verzonnen project.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect as basis, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { PROJECT, sessie } from '../e2e-staging/hulp';

/** Ruim: op een drukke computer duurt openen soms langer dan de gewone vijf seconden. */
const expect = basis.configure({ timeout: 20_000 });

const HIER = path.dirname(fileURLToPath(import.meta.url));
const EIGEN = 'http://127.0.0.1:5183';
const BUILDS = process.env.KG_UPDATE_BUILDS?.split(';').filter(Boolean) ?? [];
const SOORT: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

interface Uitrol { naam: string; bestand: (pad: string) => Buffer | null }

const uitMap = (map: string, pad: string): Buffer | null => {
  const f = path.join(map, pad === '/' ? 'index.html' : decodeURIComponent(pad));
  return existsSync(f) ? readFileSync(f) : null;
};

/** Dezelfde build met een eigen naam voor het hoofdbestand, zoals bij elke uitrol. */
function nagebootst(n: number): Uitrol {
  const map = path.resolve(HIER, '../dist-beta');
  return {
    naam: `uitrol-${n}`,
    bestand: pad => {
      if (pad === '/') return Buffer.from(readFileSync(path.join(map, 'index.html'), 'utf8').replace(/assets\/index-([\w-]+)\.js/g, `assets/index-$1_u${n}.js`));
      return uitMap(map, pad.replace(new RegExp(`_u${n}\\.js$`), '.js'));
    },
  };
}
// Een gewone releasebuild heeft het echte project in de bundel; de proef zou daar dan verzoeken heen sturen.
for (const map of BUILDS) {
  const adressen = new Set(readdirSync(path.join(map, 'assets')).filter(f => f.endsWith('.js'))
    .flatMap(f => readFileSync(path.join(map, 'assets', f), 'utf8').match(/https:\/\/[a-z]{20}\.supabase\.co/g) ?? []));
  if (adressen.size !== 1 || !adressen.has(PROJECT)) throw new Error(`Deze build gebruikt niet (alleen) het verzonnen project: ${map}. Gebruik npm run e2e:update.`);
}
const UITROLLEN: Uitrol[] = BUILDS.length
  ? BUILDS.map(m => ({ naam: m, bestand: (p: string) => uitMap(m, p) }))
  : [1, 2, 3, 4].map(nagebootst);

const HUIS = '00000000-0000-4000-8000-0000000000a1';
const LID = '00000000-0000-4000-8000-0000000000b1';

class Omgeving {
  live = UITROLLEN[0];
  /** Alleen de eerstvolgende keer openen: de pagina van deze oudere uitrol (zoals iOS die terugzet). */
  oudePagina: Uitrol | null = null;
  geladen: string[] = [];
  /** Cloudflare Access vraagt opnieuw aan te melden: elke opvraging krijgt de aanmeldpagina in plaats van de app. */
  poortDicht = false;
}

class Gebruiker {
  page!: Page;
  geldig = 'verversing-0';
  vernieuwd = 0;
  /** Het token vóór het geldige: bij Supabase geeft dat opnieuw de actieve sessie terug (het antwoord ging verloren). */
  vorige: string | null = null;
  verlorenAntwoord = 0;
  /** Zoveel ms wacht de server met zijn antwoord op vernieuwen. */
  traag = 0;
  /** Wat de server bij vernieuwen antwoordt in plaats van een nieuwe sessie. */
  storing: { status: number; json: unknown } | null = null;
  constructor(readonly context: BrowserContext, readonly email: string, readonly omg: Omgeving) {}

  async start() {
    this.page = await this.context.newPage();
    await this.page.route(`${EIGEN}/**`, async route => {
      const pad = new URL(route.request().url()).pathname;
      const document = route.request().resourceType() === 'document';
      if (this.omg.poortDicht) return route.fulfill({ status: 200, contentType: SOORT['.html'], body: '<!doctype html><title>Access</title><h1>Aanmelden bij de poort</h1>' });
      const u = document && this.omg.oudePagina ? this.omg.oudePagina : this.omg.live;
      if (document) { this.omg.geladen.push(u.naam); this.omg.oudePagina = null; }
      // Cloudflare Pages laat bestanden van de vorige uitrol nog opvragen; de pagina verwijst naar haar eigen bestanden.
      const inhoud = u.bestand(pad) ?? UITROLLEN.map(x => x.bestand(pad)).find(Boolean) ?? null;
      if (!inhoud) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, body: inhoud, headers: { 'content-type': SOORT[path.extname(pad)] ?? (pad === '/' ? SOORT['.html'] : 'application/octet-stream') } });
    });
    await this.page.route(`${PROJECT}/**`, async route => {
      const req = route.request();
      const headers = { 'access-control-allow-origin': EIGEN, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const u = new URL(req.url());
      const a = this.antwoord(u.pathname, req.postData() ?? '', u.searchParams.getAll('id').some(x => x.startsWith('gt.')));
      if (this.traag && u.pathname === '/auth/v1/token') await new Promise(r => setTimeout(r, this.traag));
      return route.fulfill({ status: a.status, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(a.json) });
    });
    // Realtime: elk kanaal mag meedoen, zodat het gezin echt geladen is.
    await this.page.routeWebSocket(/\/realtime\/v1\//, ws => {
      ws.onMessage(ruw => {
        const m = JSON.parse(String(ruw));
        const antwoord = { status: 'ok', response: {} };
        ws.send(JSON.stringify(Array.isArray(m) ? [m[0], m[1], m[2], 'phx_reply', antwoord] : { ...m, event: 'phx_reply', payload: antwoord }));
      });
    });
    await this.page.goto(`${EIGEN}/`);
    await this.page.evaluate(s => localStorage.setItem('thuisplanner-auth', s), JSON.stringify({ ...sessie(this.email), refresh_token: this.geldig }));
    await this.page.reload();
    await this.ingelogd();
  }

  private antwoord(pad: string, body: string, volgendePagina: boolean): { status: number; json: unknown } {
    if (pad === '/auth/v1/token') {
      if (this.storing) return this.storing;
      const token = JSON.parse(body).refresh_token;
      if (token === this.vorige) {
        this.verlorenAntwoord++;
        return { status: 200, json: { ...sessie(this.email), refresh_token: this.geldig } };
      }
      if (token !== this.geldig) return { status: 400, json: { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' } };
      this.vorige = this.geldig;
      this.geldig = `verversing-${++this.vernieuwd}`;
      return { status: 200, json: { ...sessie(this.email), refresh_token: this.geldig } };
    }
    if (pad === '/rest/v1/rpc/mijn_toegang') return { status: 200, json: 'ok' };
    if (pad === '/rest/v1/rpc/my_memberships') return { status: 200, json: [{ household_id: HUIS, member_id: LID, role: 'owner' }] };
    if (pad === '/rest/v1/rpc/household_channel') return { status: 200, json: `household:${HUIS}:1` };
    if (pad === '/rest/v1/households') return { status: 200, json: [{ id: HUIS, name: 'Proefgezin' }] };
    if (volgendePagina) return { status: 200, json: [] };
    if (pad === '/rest/v1/household_members') return { status: 200, json: [{ id: LID, household_id: HUIS, display_name: 'Eva', kind: 'adult', role: 'owner', status: 'active', color: null, sort: 0, legacy_ids: [], has_account: true }] };
    if (pad.startsWith('/rest/v1/')) return { status: 200, json: [] };
    return { status: 404, json: {} };
  }

  async ingelogd() {
    await expect(this.page.getByRole('navigation').first()).toBeVisible();
    await expect(this.page.getByRole('heading', { name: 'Inloggen' })).toHaveCount(0);
    await expect(this.page.getByText(/Laden…|Even geduld/)).toHaveCount(0);
    const s = await this.bewaard();
    expect(s?.refresh_token).toBe(this.geldig);
    expect(s?.user.email).toBe(this.email);
  }
  bewaard() { return this.page.evaluate(() => JSON.parse(localStorage.getItem('thuisplanner-auth') ?? 'null') as { refresh_token: string; user: { email: string } } | null); }

  /** Een nacht niet gebruikt: het toegangstoken is verlopen, en de pauze voor vanzelf bijwerken is voorbij. */
  async nacht() {
    await this.page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('thuisplanner-auth')!);
      localStorage.setItem('thuisplanner-auth', JSON.stringify({ ...s, expires_at: Math.floor(Date.now() / 1000) - 8 * 3600 }));
      sessionStorage.removeItem('thuisplanner-bijgewerkt');
    });
  }

  /** De telefoon wegleggen en later terugkomen: de pagina blijft staan, zoals op het beginscherm van een iPhone. */
  async terugkomen() {
    await this.page.evaluate(() => {
      const stand = (v: string) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
      const echt = Date.now.bind(Date);
      stand('hidden');
      Date.now = () => echt() + 2 * 60_000;
      stand('visible');
    });
  }
}

test('opeenvolgende uitrollen: twee gebruikers blijven ingelogd, ook na een nacht en als de app zichzelf bijwerkt', async ({ browser }) => {
  test.setTimeout(400_000);
  const omg = new Omgeving();
  const contexten = [await browser.newContext(), await browser.newContext()];
  const gebruikers = [new Gebruiker(contexten[0], 'eva@example.com', omg), new Gebruiker(contexten[1], 'thomas@example.com', omg)];
  for (const g of gebruikers) await g.start();

  for (let i = 1; i < UITROLLEN.length; i++) {
    omg.live = UITROLLEN[i];
    for (const g of gebruikers) {
      // Overdag staat de oude pagina nog open: terug in de app haalt hij zelf de nieuwe versie op.
      omg.geladen = [];
      await g.page.evaluate(() => sessionStorage.removeItem('thuisplanner-bijgewerkt'));
      await g.terugkomen();
      await expect.poll(() => omg.geladen, { timeout: 20_000 }).toEqual([UITROLLEN[i].naam]);
      await g.ingelogd();
      // Na een nacht opent eerst nog de oude pagina, met een verlopen toegangstoken; daarna de nieuwe versie.
      const eerder = g.vernieuwd;
      await g.nacht();
      omg.oudePagina = UITROLLEN[i - 1];
      await g.page.reload();
      await g.ingelogd();
      expect(g.vernieuwd).toBeGreaterThan(eerder);
      await g.nacht();
      await g.page.reload();
      await g.ingelogd();
      expect(g.vernieuwd).toBeGreaterThan(eerder + 1);
    }
  }
  for (const c of contexten) await c.close();
});

async function naEenNacht(browser: Browser, storing: Gebruiker['storing']) {
  const context = await browser.newContext();
  const g = new Gebruiker(context, 'eva@example.com', new Omgeving());
  await g.start();
  await g.nacht();
  g.storing = storing;
  await g.page.reload();
  return { g, context };
}

test('een storing van de server na een nacht: de sessie blijft bewaard en werkt daarna weer', async ({ browser }) => {
  test.setTimeout(150_000);
  const { g, context } = await naEenNacht(browser, { status: 503, json: {} });
  // auth-js probeert het zelf eerst een halve minuut opnieuw; daarna zegt de app dat er geen verbinding is.
  await expect(g.page.getByText(/verbinding/i).first()).toBeVisible({ timeout: 60_000 });
  await expect(g.page.getByRole('heading', { name: 'Inloggen' })).toHaveCount(0);
  expect((await g.bewaard())?.refresh_token).toBe(g.geldig);
  g.storing = null;
  await g.page.reload();
  await g.ingelogd();
  await context.close();
});

test('een sessie die de server echt heeft ingetrokken, komt op het inlogscherm uit', async ({ browser }) => {
  const { g, context } = await naEenNacht(browser, { status: 400, json: { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' } });
  await expect(g.page.getByRole('heading', { name: 'Inloggen' })).toBeVisible();
  expect(await g.bewaard()).toBeNull();
  await context.close();
});

test('een verlopen aanmelding bij Cloudflare raakt de sessie van de app niet', async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext();
  const omg = new Omgeving();
  const g = new Gebruiker(context, 'eva@example.com', omg);
  await g.start();
  // Terug in de app: de aanmeldpagina telt niet als nieuwe versie, dus de app herlaadt niet.
  omg.poortDicht = true;
  omg.geladen = [];
  await g.terugkomen();
  await g.page.waitForTimeout(6_000);
  await g.ingelogd();
  // Helemaal opnieuw openen: nu staat de poort ervoor. Na aanmelden daar is de app nog ingelogd.
  await g.page.reload();
  await expect(g.page.getByRole('heading', { name: 'Aanmelden bij de poort' })).toBeVisible();
  omg.poortDicht = false;
  await g.page.reload();
  await g.ingelogd();
  await context.close();
});

test('herladen midden in het vernieuwen: het verloren antwoord kost de sessie niet', async ({ browser }) => {
  test.setTimeout(150_000);
  const context = await browser.newContext();
  const g = new Gebruiker(context, 'eva@example.com', new Omgeving());
  await g.start();
  await g.nacht();
  g.traag = 1_500;
  await g.terugkomen();
  // De server heeft het token al gewisseld, maar de pagina is weg voordat het antwoord er is.
  await expect.poll(() => g.vernieuwd, { timeout: 20_000 }).toBe(1);
  await g.page.reload();
  await g.ingelogd();
  expect(g.verlorenAntwoord).toBe(1);
  await context.close();
});

// Bekende fout (P0, 2 januari 2027): bij deze tijdelijke antwoorden wist auth-js de sessie. Zodra dat hersteld is, slaagt
// de test en moet `fail` weg.
for (const [naam, storing] of [
  ['te veel verzoeken (429)', { status: 429, json: { code: 'over_request_rate_limit', message: 'Request rate limit reached' } }],
  ['time-out (408)', { status: 408, json: {} }],
] as const) {
  test.fail(`tijdelijk antwoord na een nacht logt niet uit: ${naam}`, async ({ browser }) => {
    const { g, context } = await naEenNacht(browser, storing);
    await g.page.waitForTimeout(3_000);
    const bewaard = await g.bewaard();
    await context.close();
    basis(bewaard?.refresh_token).toBe('verversing-0');
  });
}
