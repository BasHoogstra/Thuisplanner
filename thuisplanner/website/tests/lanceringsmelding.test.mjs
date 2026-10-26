// De achterkant van de lanceringsmelding (achterkant/lanceringsmelding.mjs), zonder netwerk: een echte SQLite
// (node:sqlite) met het D1-schema in plaats van D1, en nagebootste Turnstile, Lettermint en statische bestanden.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { actief, aanmelden, afmelden, bevestigen, hash, normaliseerEmail } from '../achterkant/lanceringsmelding.mjs';
import { bouw } from '../bouw.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA = readFileSync(path.resolve(HIER, '../achterkant/schema.sql'), 'utf8');
const BASIS = 'https://mijnthuisplanner.nl';
const ECHT = JSON.parse(readFileSync(path.resolve(HIER, '../gegevens.json'), 'utf8'));

// De pagina's zoals ze met de melding aan gebouwd worden (verzonnen bedrijfsgegevens, alleen voor de test).
const DIST = mkdtempSync(path.join(tmpdir(), 'tp-melding-'));
bouw({ uit: DIST, gegevens: { ...ECHT, bedrijf: { ...ECHT.bedrijf, email: 'contact@test.invalid' }, lanceringsmelding: { ...ECHT.lanceringsmelding, modus: 'aan', turnstileSitekey: '0x4AAAAAAAproefsleutel' } } });

/** D1 nagebootst op SQLite: prepare().bind().first()/run()/all(), zoals Cloudflare D1. */
function d1(db) {
  return {
    prepare(sql) {
      let args = [];
      const st = db.prepare(sql);
      return {
        bind(...a) { args = a; return this; },
        async first() { return st.get(...args) ?? null; },
        async run() { const r = st.run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
        async all() { return { results: st.all(...args) }; },
      };
    },
  };
}

let db, env, mails, turnstile, mailStatus;
const fetcher = async (url, init) => {
  if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
    const b = new URLSearchParams(init.body);
    turnstile.push(Object.fromEntries(b));
    const ok = b.get('response') === 'goed-token' && b.get('secret') === 'geheim-turnstile';
    return Response.json({ success: ok, action: 'lanceringsmelding', hostname: 'mijnthuisplanner.nl' });
  }
  if (url === 'https://api.lettermint.co/v1/send') {
    mails.push({ headers: init.headers, body: JSON.parse(init.body) });
    return new Response('{}', { status: mailStatus });
  }
  throw new Error('onverwacht verzoek naar ' + url);
};

beforeEach(() => {
  const s = new DatabaseSync(':memory:');
  s.exec(SCHEMA);
  db = s;
  mails = []; turnstile = []; mailStatus = 202;
  env = {
    LANCERINGSMELDING_AAN: 'ja', DB: d1(s), TURNSTILE_SECRET: 'geheim-turnstile', LETTERMINT_TOKEN: 'geheim-lettermint',
    MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>', BASIS_URL: BASIS, TOESTEMMING_VERSIE: '2026-10-26',
    ASSETS: { fetch: async req => new Response(readFileSync(path.join(DIST, new URL(req.url).pathname.slice(1) + '.html'), 'utf8')) },
  };
});

const formulier = (velden, { origin = BASIS } = {}) => new Request(`${BASIS}/api/lanceringsmelding`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', ...(origin ? { origin } : {}) },
  body: new URLSearchParams(velden).toString(),
});
const GOED = { email: '  Eva@Voorbeeld.NL ', toestemming: 'ja', versie: '2026-10-26', website: '', 'cf-turnstile-response': 'goed-token' };
const rijen = () => db.prepare('SELECT * FROM aanmelding').all();
const naar = r => [r.status, r.headers.get('location')];
const tokens = mail => ({
  bevestig: mail.body.text.match(/bevestig\?t=([A-Za-z0-9_-]{43})/)[1],
  afmeld: mail.body.text.match(/afmelden\?t=([A-Za-z0-9_-]{43})/)[1],
});
const post = (pad, velden, extra = {}) => new Request(`${BASIS}${pad}`, {
  method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: BASIS, ...extra }, body: new URLSearchParams(velden).toString(),
});

describe('lanceringsmelding', () => {
  test('uit of onvolledig ingesteld: elk pad 503, niets opgeslagen, niets verstuurd', async () => {
    for (const anders of [{ LANCERINGSMELDING_AAN: 'nee' }, { DB: undefined }, { TURNSTILE_SECRET: '' }, { LETTERMINT_TOKEN: '' },
      { MAIL_AFZENDER: 'iemand@elders.example' }, { BASIS_URL: 'https://elders.example' }, { TOESTEMMING_VERSIE: '' }]) {
      const e = { ...env, ...anders };
      assert.equal(actief(e), false, JSON.stringify(anders));
      assert.equal((await aanmelden(formulier(GOED), e, { fetcher })).status, 503);
      assert.equal((await bevestigen(new Request(`${BASIS}/api/lanceringsmelding/bevestig?t=x`), e)).status, 503);
      assert.equal((await afmelden(new Request(`${BASIS}/api/lanceringsmelding/afmelden?t=x`), e)).status, 503);
    }
    assert.equal(rijen().length, 0);
    assert.equal(mails.length + turnstile.length, 0);
    // Alleen het echte domein of het eigen Pages-project (voor de proef vóór de domeinkoppeling).
    assert.equal(actief({ ...env, BASIS_URL: 'https://thuisplanner-website.pages.dev' }), true);
    assert.equal(actief({ ...env, BASIS_URL: 'https://abc123.thuisplanner-website.pages.dev' }), true);
    for (const fout of ['http://mijnthuisplanner.nl', 'https://mijnthuisplanner.nl/', 'https://ander-project.pages.dev', 'https://thuisplanner-website.pages.dev.elders.example']) {
      assert.equal(actief({ ...env, BASIS_URL: fout }), false, fout);
    }
  });

  test('aanmelden: genormaliseerd adres, onbevestigd, toestemmingsversie en tijd vastgelegd, tokens alleen als hash, één bevestigingsmail', async () => {
    const nu = new Date('2026-11-02T10:00:00Z');
    assert.deepEqual(naar(await aanmelden(formulier(GOED), env, { fetcher, nu })), [303, `${BASIS}/melding-bijna`]);
    const [r] = rijen();
    assert.equal(r.email, 'eva@voorbeeld.nl');
    assert.equal(r.status, 'onbevestigd');
    assert.equal(r.toestemming_versie, '2026-10-26');
    assert.equal(r.aangemeld_op, nu.toISOString());
    assert.equal(r.bevestig_verloopt, '2026-11-04T10:00:00.000Z');
    assert.equal(mails.length, 1);
    const m = mails[0];
    assert.deepEqual(m.body.to, ['eva@voorbeeld.nl']);
    assert.equal(m.body.from, 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>');
    assert.match(m.body.subject, /Bevestig je aanmelding/);
    assert.match(m.body.text, /precies één e-mail/);
    assert.equal(m.headers['x-lettermint-token'], 'geheim-lettermint');
    assert.ok(m.headers['Idempotency-Key']);
    const t = tokens(m);
    assert.equal(r.bevestig_hash, await hash(t.bevestig));
    assert.equal(r.afmeld_hash, await hash(t.afmeld));
    assert.ok(!JSON.stringify(r).includes(t.bevestig) && !JSON.stringify(r).includes(t.afmeld), 'geen token zelf in de database');
    assert.equal(m.body.headers['List-Unsubscribe'], `<${BASIS}/api/lanceringsmelding/afmelden?t=${t.afmeld}>`);
    assert.equal(m.body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    // Aan Turnstile gaan alleen het geheim en het antwoord, geen IP-adres.
    assert.deepEqual(Object.keys(turnstile[0]).sort(), ['response', 'secret']);
  });

  test('geen toestemming, ongeldig adres, oude toestemmingstekst of geen geldige Turnstile: niets opgeslagen, geen mail', async () => {
    for (const anders of [{ toestemming: '' }, { toestemming: 'nee' }, { email: 'geen-adres' }, { email: 'a@b' }, { email: 'x'.repeat(250) + '@voorbeeld.nl' },
      { versie: '2025-01-01' }, { 'cf-turnstile-response': '' }, { 'cf-turnstile-response': 'nep' }]) {
      const r = await aanmelden(formulier({ ...GOED, ...anders }), env, { fetcher });
      assert.deepEqual(naar(r), [303, `${BASIS}/melding-fout`], JSON.stringify(anders));
    }
    assert.equal(rijen().length, 0);
    assert.equal(mails.length, 0);
  });

  test('honeypot ingevuld: dezelfde uitkomst als gelukt, maar niets opgeslagen en geen Turnstile of mail', async () => {
    assert.deepEqual(naar(await aanmelden(formulier({ ...GOED, website: 'http://spam.example' }), env, { fetcher })), [303, `${BASIS}/melding-bijna`]);
    assert.equal(rijen().length + mails.length + turnstile.length, 0);
  });

  test('alleen van onze eigen site: een andere Origin wordt geweigerd; een te grote aanvraag ook', async () => {
    assert.equal((await aanmelden(formulier(GOED, { origin: 'https://elders.example' }), env, { fetcher })).status, 403);
    assert.equal((await aanmelden(formulier(GOED, { origin: null }), env, { fetcher })).status, 403);
    assert.deepEqual(naar(await aanmelden(formulier({ ...GOED, website: '', extra: 'x'.repeat(5000) }), env, { fetcher })), [303, `${BASIS}/melding-fout`]);
    assert.equal(rijen().length, 0);
  });

  test('geen opsomming van adressen en geen mailbom: opnieuw aanmelden geeft dezelfde uitkomst; pas na 10 minuten een nieuwe mail', async () => {
    const t0 = new Date('2026-11-02T10:00:00Z');
    await aanmelden(formulier(GOED), env, { fetcher, nu: t0 });
    assert.deepEqual(naar(await aanmelden(formulier(GOED), env, { fetcher, nu: new Date('2026-11-02T10:05:00Z') })), [303, `${BASIS}/melding-bijna`]);
    assert.equal(mails.length, 1);
    await aanmelden(formulier(GOED), env, { fetcher, nu: new Date('2026-11-02T10:11:00Z') });
    assert.equal(mails.length, 2);
    assert.equal(rijen().length, 1);
    // Het oude bevestigingstoken werkt niet meer, het nieuwe wel.
    assert.deepEqual(naar(await bevestigen(post('/api/lanceringsmelding/bevestig', { t: tokens(mails[0]).bevestig }), env, { nu: new Date('2026-11-02T10:12:00Z') })), [303, `${BASIS}/melding-link`]);
    assert.deepEqual(naar(await bevestigen(post('/api/lanceringsmelding/bevestig', { t: tokens(mails[1]).bevestig }), env, { nu: new Date('2026-11-02T10:12:00Z') })), [303, `${BASIS}/melding-bevestigd`]);
    // Al bevestigd: nog steeds dezelfde uitkomst, en geen nieuwe mail.
    assert.deepEqual(naar(await aanmelden(formulier(GOED), env, { fetcher, nu: new Date('2026-11-03T10:00:00Z') })), [303, `${BASIS}/melding-bijna`]);
    assert.equal(mails.length, 2);
  });

  test('mail niet aangenomen: de aanmelding wordt niet stil bewaard en de bezoeker ziet dat het niet lukte', async () => {
    mailStatus = 500;
    assert.deepEqual(naar(await aanmelden(formulier(GOED), env, { fetcher })), [303, `${BASIS}/melding-fout`]);
    assert.equal(rijen().length, 0);
  });

  test('bevestigen: GET toont alleen een knop (een mailscanner bevestigt niets); POST bevestigt één keer; verlopen werkt niet', async () => {
    const nu = new Date('2026-11-02T10:00:00Z');
    await aanmelden(formulier(GOED), env, { fetcher, nu });
    const { bevestig } = tokens(mails[0]);
    const pagina = await bevestigen(new Request(`${BASIS}/api/lanceringsmelding/bevestig?t=${bevestig}`), env, { nu });
    assert.equal(pagina.status, 200);
    const html = await pagina.text();
    assert.match(html, new RegExp(`name="t" value="${bevestig}"`));
    assert.match(html, /action="\/api\/lanceringsmelding\/bevestig" method="post"/);
    assert.equal(pagina.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(pagina.headers.get('cache-control'), 'no-store');
    assert.match(pagina.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(rijen()[0].status, 'onbevestigd', 'GET verandert niets');
    // Een ongeldig token in de link: geen pagina met dat token.
    assert.deepEqual(naar(await bevestigen(new Request(`${BASIS}/api/lanceringsmelding/bevestig?t=%22%3E%3Cscript%3E`), env)), [303, `${BASIS}/melding-link`]);
    // Te laat (na 48 uur).
    assert.deepEqual(naar(await bevestigen(post('/api/lanceringsmelding/bevestig', { t: bevestig }), env, { nu: new Date('2026-11-04T10:00:01Z') })), [303, `${BASIS}/melding-link`]);
    // Op tijd.
    const later = new Date('2026-11-03T09:00:00Z');
    assert.deepEqual(naar(await bevestigen(post('/api/lanceringsmelding/bevestig', { t: bevestig }), env, { nu: later })), [303, `${BASIS}/melding-bevestigd`]);
    const [r] = rijen();
    assert.equal(r.status, 'bevestigd');
    assert.equal(r.bevestigd_op, later.toISOString());
    assert.equal(r.bevestig_hash, null);
    // Een tweede keer: de link is gebruikt.
    assert.deepEqual(naar(await bevestigen(post('/api/lanceringsmelding/bevestig', { t: bevestig }), env, { nu: later })), [303, `${BASIS}/melding-link`]);
    // Van een andere site: geweigerd.
    assert.equal((await bevestigen(post('/api/lanceringsmelding/bevestig', { t: bevestig }, { origin: 'https://elders.example' }), env)).status, 403);
  });

  test('afmelden: met de knop of met "one-click" uit het mailprogramma; het adres is daarna weg; altijd dezelfde uitkomst', async () => {
    await aanmelden(formulier(GOED), env, { fetcher });
    await aanmelden(formulier({ ...GOED, email: 'thomas@voorbeeld.nl' }), env, { fetcher });
    const eva = tokens(mails[0]);
    const thomas = tokens(mails[1]);
    const pagina = await afmelden(new Request(`${BASIS}/api/lanceringsmelding/afmelden?t=${eva.afmeld}`), env);
    assert.match(await pagina.text(), new RegExp(`name="t" value="${eva.afmeld}"`));
    assert.equal(rijen().length, 2, 'GET verwijdert niets');
    assert.deepEqual(naar(await afmelden(post('/api/lanceringsmelding/afmelden', { t: eva.afmeld }), env)), [303, `${BASIS}/melding-afgemeld`]);
    assert.deepEqual(rijen().map(r => r.email), ['thomas@voorbeeld.nl']);
    // RFC 8058: POST naar de URL uit List-Unsubscribe, zonder Origin, met List-Unsubscribe=One-Click.
    const een = new Request(`${BASIS}/api/lanceringsmelding/afmelden?t=${thomas.afmeld}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
    assert.equal((await afmelden(een, env)).status, 200);
    assert.equal(rijen().length, 0);
    // Onbekend of al gebruikt: dezelfde uitkomst.
    assert.deepEqual(naar(await afmelden(post('/api/lanceringsmelding/afmelden', { t: eva.afmeld }), env)), [303, `${BASIS}/melding-afgemeld`]);
    assert.equal((await afmelden(post('/api/lanceringsmelding/afmelden', { t: eva.afmeld }, { origin: 'https://elders.example' }), env)).status, 403);
  });

  test('opruimen: onbevestigde aanmeldingen ouder dan 7 dagen verdwijnen; bevestigde blijven', async () => {
    await aanmelden(formulier({ ...GOED, email: 'oud@voorbeeld.nl' }), env, { fetcher, nu: new Date('2026-11-01T10:00:00Z') });
    await aanmelden(formulier({ ...GOED, email: 'bevestigd@voorbeeld.nl' }), env, { fetcher, nu: new Date('2026-11-01T10:00:00Z') });
    await bevestigen(post('/api/lanceringsmelding/bevestig', { t: tokens(mails[1]).bevestig }), env, { nu: new Date('2026-11-01T11:00:00Z') });
    await aanmelden(formulier({ ...GOED, email: 'nieuw@voorbeeld.nl' }), env, { fetcher, nu: new Date('2026-11-08T10:00:01Z') });
    assert.deepEqual(rijen().map(r => r.email).sort(), ['bevestigd@voorbeeld.nl', 'nieuw@voorbeeld.nl']);
  });

  test('het schema bewaakt zichzelf: geen hoofdletters, geen onbekende status, bevestigd alleen met tijdstip', () => {
    const ins = (email, status, bevestigd) => db.prepare("INSERT INTO aanmelding (email, status, toestemming_versie, aangemeld_op, bevestigd_op, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op) VALUES (?, ?, '2026-10-26', 'x', ?, 'h', 'v', ?, 'x')").run(email, status, bevestigd, Math.random().toString());
    assert.throws(() => ins('Eva@voorbeeld.nl', 'onbevestigd', null), /CHECK/);
    assert.throws(() => ins('eva@voorbeeld.nl', 'misschien', null), /CHECK/);
    assert.throws(() => ins('eva@voorbeeld.nl', 'bevestigd', null), /CHECK/);
    assert.throws(() => ins('eva@voorbeeld.nl', 'onbevestigd', 'x'), /CHECK/);
  });

  test('e-mailadressen normaliseren', () => {
    assert.equal(normaliseerEmail(' Eva@Voorbeeld.NL '), 'eva@voorbeeld.nl');
    for (const fout of ['', 'eva', 'eva@', '@voorbeeld.nl', 'eva@voorbeeld', 'eva voorbeeld@nl.nl', 'a<b>@c.nl', null, 42]) assert.equal(normaliseerEmail(fout), null, String(fout));
  });
});
