// Fase 2 van de lanceringsmelding: de bewaartermijn (24 maanden), de daglimiet op bevestigingsmails, het beheer en de
// export, en de online controle met de melding aan of uit. Zonder netwerk naar buiten: een echte SQLite, lokale servers
// (voorbeeld.mjs en de proefserver) en alleen verzonnen adressen.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { csvCel, exporteer, tel, veiligExportPad, verwijder } from '../achterkant/beheer.mjs';
import { aanmelden, mailsPerDagMax, ruimOp } from '../achterkant/lanceringsmelding.mjs';
import opruimWorker from '../achterkant/opruimen-worker.mjs';
import { bouw } from '../bouw.mjs';
import { controleerOnline } from '../controleer-online.mjs';
import { startVoorbeeld } from '../voorbeeld.mjs';
import { d1, nieuweDatabase } from '../testhulp/d1-sqlite.mjs';
import { startProef } from '../testhulp/melding-proefserver.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ECHT = JSON.parse(readFileSync(path.resolve(HIER, '../gegevens.json'), 'utf8'));
const OPENBAAR = { ...ECHT, publicatieVrijgegeven: true, bedrijf: { ...ECHT.bedrijf, ingeschreven: false, naam: 'Proefpersoon', email: 'contact@test.invalid' } };
const BASIS = 'https://mijnthuisplanner.nl';
let s, db;

function voegToe(email, status, moment) {
  s.prepare(`INSERT INTO aanmelding (email, status, toestemming_versie, aangemeld_op, bevestigd_op, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op)
    VALUES (?, ?, '2026-10-26', ?, ?, ?, ?, ?, ?)`).run(email, status, moment, status === 'bevestigd' ? moment : null,
    status === 'bevestigd' ? null : 'h-' + email, status === 'bevestigd' ? null : '2099-01-01T00:00:00.000Z', 'a-' + email, moment);
}
const adressen = () => s.prepare('SELECT email FROM aanmelding ORDER BY id').all().map(r => r.email);

beforeEach(() => { s = nieuweDatabase(); db = d1(s); });

describe('bewaartermijn: bevestigd uiterlijk 24 maanden na de bevestiging', () => {
  test('ouder dan 24 maanden weg, jonger blijft; onbevestigd na 7 dagen; los van nieuwe aanmeldingen', async () => {
    const nu = new Date('2028-11-15T12:00:00.000Z');
    voegToe('oud@voorbeeld.nl', 'bevestigd', '2026-11-15T11:59:59.000Z');      // net ouder dan 24 maanden
    voegToe('grens@voorbeeld.nl', 'bevestigd', '2026-11-15T12:00:01.000Z');    // net jonger
    voegToe('jong@voorbeeld.nl', 'bevestigd', '2028-01-01T00:00:00.000Z');
    voegToe('onbevestigd@voorbeeld.nl', 'onbevestigd', '2028-11-01T00:00:00.000Z');
    assert.equal(await ruimOp(db, nu), 2);
    assert.deepEqual(adressen(), ['grens@voorbeeld.nl', 'jong@voorbeeld.nl']);
  });

  test('de nachtelijke Worker dwingt het af, ook zonder bezoekers', async () => {
    voegToe('oud@voorbeeld.nl', 'bevestigd', '2026-01-01T00:00:00.000Z');
    const wachten = [];
    await opruimWorker.scheduled({ scheduledTime: Date.parse('2028-01-02T03:17:00Z') }, { DB: db }, { waitUntil: p => wachten.push(p) });
    await Promise.all(wachten);
    assert.deepEqual(adressen(), []);
  });

  test('de privacyverklaring (met de melding aan) noemt dezelfde termijnen', () => {
    const uit = mkdtempSync(path.join(tmpdir(), 'tp-fase2-'));
    bouw({ uit, gegevens: { ...OPENBAAR, lanceringsmelding: { ...ECHT.lanceringsmelding, modus: 'aan', turnstileSitekey: '0x4AAAAAAAproefsleutel' } } });
    const p = readFileSync(path.join(uit, 'privacy.html'), 'utf8');
    assert.match(p, /niet bevestigt, wissen we na 7 dagen/);
    assert.match(p, /nooit langer dan 24 maanden na je bevestiging; daarna wordt je adres automatisch gewist/);
    assert.match(p, /Na het versturen van de lanceringsmelding wissen we alle adressen/);
    // De herstelfunctie van D1 (Time Travel: 7 dagen gratis, 30 dagen betaald): de bewering gaat alleen over D1.
    assert.match(p, /uiterlijk 30 dagen in de automatische herstelfunctie van de database \(Cloudflare D1\)/);
    assert.match(p, /alleen om de database na een storing te herstellen/);
  });
});

describe('daglimiet op bevestigingsmails (Lettermint-tegoed gedeeld met de app)', () => {
  const env = extra => ({
    LANCERINGSMELDING_AAN: 'ja', DB: db, TURNSTILE_SECRET: 'g', LETTERMINT_TOKEN: 'l', MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>',
    BASIS_URL: BASIS, TOESTEMMING_VERSIE: '2026-10-26', ...extra,
  });
  let mails;
  const fetcher = async (url, init) => {
    if (url.includes('turnstile')) return Response.json({ success: true, action: 'lanceringsmelding', hostname: 'mijnthuisplanner.nl' });
    mails.push(JSON.parse(init.body)); return new Response('{}', { status: 202 });
  };
  const aanmelding = email => new Request(`${BASIS}/api/lanceringsmelding`, { method: 'POST', headers: { origin: BASIS, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, toestemming: 'ja', versie: '2026-10-26', website: '', 'cf-turnstile-response': 't' }).toString() });

  test('boven het maximum: geen mail, niets opgeslagen, de bezoeker ziet "lukte niet"; na 24 uur weer ruimte', async () => {
    mails = [];
    const nu = new Date('2026-11-01T10:00:00Z');
    for (const n of [1, 2]) assert.match((await aanmelden(aanmelding(`gezin${n}@voorbeeld.nl`), env({ MAILS_PER_DAG_MAX: '2' }), { fetcher, nu })).headers.get('location'), /melding-bijna/);
    const derde = await aanmelden(aanmelding('gezin3@voorbeeld.nl'), env({ MAILS_PER_DAG_MAX: '2' }), { fetcher, nu });
    assert.match(derde.headers.get('location'), /melding-fout/);
    assert.equal(mails.length, 2);
    assert.deepEqual(adressen(), ['gezin1@voorbeeld.nl', 'gezin2@voorbeeld.nl']);
    const later = await aanmelden(aanmelding('gezin3@voorbeeld.nl'), env({ MAILS_PER_DAG_MAX: '2' }), { fetcher, nu: new Date('2026-11-02T10:00:01Z') });
    assert.match(later.headers.get('location'), /melding-bijna/);
  });

  test('instelling: een geldig getal, anders de standaard van 10', () => {
    assert.equal(mailsPerDagMax({}), 10);
    assert.equal(mailsPerDagMax({ MAILS_PER_DAG_MAX: '25' }), 25);
    for (const fout of ['0', '-3', 'veel', '2.5', '100000']) assert.equal(mailsPerDagMax({ MAILS_PER_DAG_MAX: fout }), 10, fout);
  });
});

describe('de bevestigingsmail (afleverbaarheid: wie stuurt hem en waarom)', () => {
  test('onderwerp, reden, afzendervermelding met contactadres; links en afmelden ongewijzigd; geen tracking', async () => {
    const { bevestigingsmail, CONTACT_MAIL } = await import('../achterkant/lanceringsmelding.mjs');
    const m = bevestigingsmail({ bevestigUrl: `${BASIS}/api/lanceringsmelding/bevestig?t=abc`, afmeldUrl: `${BASIS}/api/lanceringsmelding/afmelden?t=def` });
    assert.equal(m.onderwerp, 'Bevestig je aanmelding bij Thuisplanner');
    for (const deel of [m.tekst, m.html]) {
      assert.match(deel, /omdat dit e-mailadres op mijnthuisplanner\.nl is ingevuld/);
      assert.match(deel, /Thuisplanner · mijnthuisplanner\.nl/);
      assert.match(deel, /Vragen\? Mail ons op <?[^>]*contact@mijnthuisplanner\.nl/);
      assert.match(deel, /bevestig\?t=abc/);
      assert.match(deel, /afmelden\?t=def/);
      assert.match(deel, /48 uur/);
    }
    assert.doesNotMatch(m.html, /<img|<script|utm_|pixel/i);
    assert.ok(!m.tekst.includes('\r') && m.tekst.split('\n').length > 10);
    // Het contactadres in de mail is hetzelfde als op de website.
    assert.equal(CONTACT_MAIL, ECHT.bedrijf.email || 'contact@mijnthuisplanner.nl');
  });
});

describe('beheer en export', () => {
  test('tel: alleen aantallen, geen adressen', async () => {
    voegToe('eva@voorbeeld.nl', 'bevestigd', '2026-11-01T10:00:00.000Z');
    voegToe('nieuw@voorbeeld.nl', 'onbevestigd', '2026-11-20T10:00:00.000Z');
    const t = await tel(db, new Date('2026-11-21T00:00:00Z'));
    assert.deepEqual(t, { bevestigd: 1, onbevestigd: 1, mailsDezeMaandMinstens: 2, oudsteBevestiging: '2026-11-01T10:00:00.000Z', bewaartermijnMaanden: 24 });
    assert.doesNotMatch(JSON.stringify(t), /@/);
  });

  test('export: alleen bevestigde adressen, alleen de nodige kolommen, veilig voor spreadsheets', async () => {
    voegToe('eva@voorbeeld.nl', 'bevestigd', '2026-11-01T10:00:00.000Z');
    voegToe('=hyperlink@voorbeeld.nl', 'bevestigd', '2026-11-02T10:00:00.000Z');
    voegToe('nieuw@voorbeeld.nl', 'onbevestigd', '2026-11-03T10:00:00.000Z');
    const { aantal, csv } = await exporteer(db);
    assert.equal(aantal, 2);
    assert.equal(csv, `email,bevestigd_op,toestemming_versie\r\neva@voorbeeld.nl,2026-11-01T10:00:00.000Z,2026-10-26\r\n"'=hyperlink@voorbeeld.nl",2026-11-02T10:00:00.000Z,2026-10-26\r\n`);
    assert.doesNotMatch(csv, /nieuw@|afmeld|bevestig_hash|h-/);
    assert.equal(csvCel('+1'), `"'+1"`);
    assert.equal(csvCel('a"b'), '"a""b"');
  });

  test('verwijder: genormaliseerd adres; ongeldig adres geweigerd; onbekend adres wist niets', async () => {
    voegToe('eva@voorbeeld.nl', 'bevestigd', '2026-11-01T10:00:00.000Z');
    voegToe('thomas@voorbeeld.nl', 'onbevestigd', '2026-11-01T10:00:00.000Z');
    assert.equal(await verwijder(db, '  Eva@Voorbeeld.NL '), 1);
    assert.equal(await verwijder(db, 'onbekend@voorbeeld.nl'), 0);
    await assert.rejects(verwijder(db, "x' OR 1=1 --"), /geen geldig/);
    assert.deepEqual(adressen(), ['thomas@voorbeeld.nl']);
  });

  test('exportpad: alleen een nieuw .csv-bestand buiten de repository', () => {
    const repo = path.resolve(HIER, '../../..');
    const buiten = mkdtempSync(path.join(tmpdir(), 'tp-export-'));
    const nieuw = path.join(buiten, 'aanmeldingen.csv');
    assert.equal(veiligExportPad(nieuw, { repo, bestaat: () => false }), nieuw);
    assert.throws(() => veiligExportPad(path.join(repo, 'thuisplanner', 'export.csv'), { repo, bestaat: () => false }), /binnen de repository/);
    assert.throws(() => veiligExportPad(path.join(buiten, 'export.txt'), { repo, bestaat: () => false }), /\.csv/);
    writeFileSync(nieuw, 'x');
    assert.throws(() => veiligExportPad(nieuw, { repo, bestaat: () => true }), /bestaat al/);
    assert.throws(() => veiligExportPad(undefined, { repo, bestaat: () => false }), /--bestand/);
  });
});

describe('online controle (controleer-online.mjs) tegen lokale servers', () => {
  let uitServer, uitBasis, proef;
  before(async () => {
    const uit = mkdtempSync(path.join(tmpdir(), 'tp-fase2-uit-'));
    bouw({ publicatie: true, uit, gegevens: OPENBAAR });
    uitServer = await startVoorbeeld(5791, uit);
    uitBasis = 'http://127.0.0.1:5791';
    proef = await startProef({ poort: 5792, publicatie: true });
  });
  after(() => { uitServer.close(); proef.server.close(); });

  test('melding uit (de huidige live site): alle 67 controles in orde', async () => {
    const { goed, fouten } = await controleerOnline(uitBasis);
    assert.deepEqual(fouten, []);
    assert.equal(goed.length, 67);
  });

  test('een ingevoegd script (zoals Email Address Obfuscation van Cloudflare) wordt gevonden', async () => {
    const fetcher = async (url, init) => {
      const r = await fetch(url, init);
      if (!/text\/html/.test(r.headers.get('content-type') ?? '')) return r;
      const tekst = (await r.text()).replace('</body>', '<script data-cfasync="false" src="/cdn-cgi/scripts/x/email-decode.min.js"></script></body>');
      return new Response(tekst, { status: r.status, headers: r.headers });
    };
    const { fouten } = await controleerOnline(uitBasis, { fetcher });
    assert.ok(fouten.some(f => /geen script, formulier of frame/.test(f)), fouten.join('\n'));
  });

  test('melding aan: formulier, functies, meldingpagina\'s en privacytekst in orde, zonder iets op te slaan of te mailen', async () => {
    proef.reset();
    const { goed, fouten } = await controleerOnline(proef.eigen, { melding: true });
    assert.deepEqual(fouten, []);
    assert.ok(goed.length >= 75, String(goed.length));
    assert.deepEqual(proef.rijen(), []);
    assert.deepEqual(proef.mails(), []);
  });

  test('de verkeerde modus valt op: een site met formulier als "uit" gecontroleerd, en een site zonder functies als "aan"', async () => {
    assert.ok((await controleerOnline(proef.eigen)).fouten.some(f => /geen functies online|geen script, formulier/.test(f)));
    assert.ok((await controleerOnline(uitBasis, { melding: true })).fouten.some(f => /\/api\/lanceringsmelding/.test(f)));
  });
});
