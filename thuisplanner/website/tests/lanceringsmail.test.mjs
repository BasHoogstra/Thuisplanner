// De lanceringsmail versturen en wissen (achterkant/lanceringsmail.mjs), de nachtelijke opruiming
// (achterkant/opruimen-worker.mjs) en D1 via de API (achterkant/d1-api.mjs). Zonder netwerk: een echte SQLite en
// nagebootste Lettermint, site en Cloudflare-API. Alleen verzonnen adressen op voorbeeld.nl.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';
import { d1ViaApi } from '../achterkant/d1-api.mjs';
import { geheugenJournaal } from '../achterkant/journaal.mjs';
import { aanmeldingStaatUit, lanceringsmail, verstuurLanceringsmail } from '../achterkant/lanceringsmail.mjs';
import { ruimOp } from '../achterkant/lanceringsmelding.mjs';
import opruimWorker from '../achterkant/opruimen-worker.mjs';
import { d1, nieuweDatabase } from '../testhulp/d1-sqlite.mjs';

const BASIS = 'https://mijnthuisplanner.nl';
const ENV = { BASIS_URL: BASIS, LETTERMINT_TOKEN: 'geheim-lettermint', MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>' };
let s, db, mails, mailStatus, siteStatus, journaal;

const fetcher = async (url, init = {}) => {
  if (url === 'https://api.lettermint.co/v1/send') {
    const body = JSON.parse(init.body);
    const status = typeof mailStatus === 'function' ? mailStatus(body.to[0]) : mailStatus;
    mails.push({ headers: init.headers, body, status });
    return new Response('{}', { status });
  }
  if (url.startsWith(`${BASIS}/api/lanceringsmelding/bevestig`)) return new Response('', { status: siteStatus });
  throw new Error('onverwacht verzoek naar ' + url);
};

/** Een aanmelding rechtstreeks in de database (zoals na aanmelden en bevestigen). */
function voegToe(email, status = 'bevestigd', aangemeld = '2026-11-01T10:00:00.000Z') {
  s.prepare(`INSERT INTO aanmelding (email, status, toestemming_versie, aangemeld_op, bevestigd_op, bevestig_hash, bevestig_verloopt, afmeld_hash, laatste_mail_op)
    VALUES (?, ?, '2026-10-26', ?, ?, ?, ?, ?, ?)`).run(email, status, aangemeld, status === 'bevestigd' ? aangemeld : null,
    status === 'bevestigd' ? null : 'h-' + email, status === 'bevestigd' ? null : '2026-11-03T10:00:00.000Z', 'a-' + email, aangemeld);
}
const adressen = () => s.prepare('SELECT email, status FROM aanmelding ORDER BY id').all().map(r => `${r.email}:${r.status}`);

beforeEach(() => {
  journaal = geheugenJournaal();
  s = nieuweDatabase();
  db = d1(s);
  mails = []; mailStatus = 202; siteStatus = 503;
});

describe('de lanceringsmail', () => {
  test('de tekst: één mail, het adres is al gewist, geen reclame, geen tracking of afbeeldingen; afmeldlink en contact', () => {
    const m = lanceringsmail({ basisUrl: BASIS, afmeldUrl: `${BASIS}/api/lanceringsmelding/afmelden?t=abc`, contact: 'hallo@mijnthuisplanner.nl' });
    assert.equal(m.onderwerp, 'Thuisplanner is live');
    for (const deel of [m.tekst, m.html]) {
      assert.match(deel, /Dit is die ene e-mail/);
      assert.match(deel, /enige e-mail die je van ons krijgt over de lancering/);
      assert.match(deel, /adres na het versturen van deze mail verwijderd/);
      assert.match(deel, /hallo@mijnthuisplanner\.nl/);
      assert.doesNotMatch(deel, /nieuwsbrief|aanbieding|korting|gratis|AI\b/i);
    }
    assert.doesNotMatch(m.html, /<img|<script|utm_|pixel/i);
    assert.match(m.html, /afmelden\?t=abc/);
    // Alleen links naar de eigen site of het contactadres.
    for (const [, url] of m.html.matchAll(/href="([^"]+)"/g)) assert.match(url, /^(https:\/\/mijnthuisplanner\.nl|mailto:hallo@mijnthuisplanner\.nl)/);
    // Zonder contactadres geen lege regel "Vragen?".
    assert.doesNotMatch(lanceringsmail({ basisUrl: BASIS, afmeldUrl: 'x' }).tekst, /Vragen\?/);
  });

  test('proefronde (standaard): telt en toont de mail, maar verstuurt niets, vraagt de site niets en wijzigt niets', async () => {
    voegToe('eva@voorbeeld.nl'); voegToe('thomas@voorbeeld.nl'); voegToe('nieuw@voorbeeld.nl', 'onbevestigd');
    const u = await verstuurLanceringsmail({ db, env: { BASIS_URL: BASIS }, fetcher });
    assert.equal(u.proef, true);
    assert.deepEqual([u.bevestigd, u.onbevestigd, u.verstuurd], [2, 1, 0]);
    assert.match(u.voorbeeld.tekst, /Thuisplanner is nu voor iedereen beschikbaar\./);
    assert.equal(mails.length, 0);
    assert.equal(adressen().length, 3);
  });

  test('weigert zolang de aanmelding openstaat, en zonder token, eigen afzender of eigen site', async () => {
    voegToe('eva@voorbeeld.nl');
    siteStatus = 303;
    await assert.rejects(verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal }), /aanmelding staat nog open/);
    siteStatus = 503;
    await assert.rejects(verstuurLanceringsmail({ db, env: { ...ENV, LETTERMINT_TOKEN: '' }, fetcher, proef: false, journaal }), /LETTERMINT_TOKEN/);
    await assert.rejects(verstuurLanceringsmail({ db, env: { ...ENV, MAIL_AFZENDER: 'x <a@elders.example>' }, fetcher, proef: false, journaal }), /MAIL_AFZENDER/);
    await assert.rejects(verstuurLanceringsmail({ db, env: { ...ENV, BASIS_URL: 'https://thuisplanner-staging.pages.dev' }, fetcher, proef: false, journaal }), /BASIS_URL/);
    assert.equal(mails.length, 0);
    assert.deepEqual(adressen(), ['eva@voorbeeld.nl:bevestigd']);
    // De controle zelf: alleen 503 telt als "uit"; een netwerkfout niet.
    assert.equal(await aanmeldingStaatUit(BASIS, async () => { throw new Error('weg'); }), false);
  });

  test('versturen: precies één mail per bevestigd adres, onbevestigd krijgt niets; daarna is de database leeg', async () => {
    voegToe('eva@voorbeeld.nl'); voegToe('thomas@voorbeeld.nl'); voegToe('nieuw@voorbeeld.nl', 'onbevestigd');
    const u = await verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.mislukt.length, u.gewistOnbevestigd], [2, 0, 1]);
    assert.deepEqual(mails.map(m => m.body.to), [['eva@voorbeeld.nl'], ['thomas@voorbeeld.nl']]);
    for (const m of mails) {
      assert.equal(m.body.from, ENV.MAIL_AFZENDER);
      assert.equal(m.body.subject, 'Thuisplanner is live');
      assert.equal(m.headers['x-lettermint-token'], 'geheim-lettermint');
      assert.match(m.headers['Idempotency-Key'], /^lancering-\d+-0$/);
      assert.match(m.body.headers['List-Unsubscribe'], /^<https:\/\/mijnthuisplanner\.nl\/api\/lanceringsmelding\/afmelden\?t=[A-Za-z0-9_-]{43}>$/);
      assert.equal(m.body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    }
    assert.notEqual(mails[0].headers['Idempotency-Key'], mails[1].headers['Idempotency-Key']);
    assert.deepEqual(adressen(), []);
    // Nog eens draaien: niemand krijgt een tweede mail.
    await verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal });
    assert.equal(mails.length, 2);
  });

  test('zeker geweigerd: dat adres blijft staan (de rest is gewist); opnieuw draaien verstuurt alleen dat adres, met een nieuwe sleutel', async () => {
    voegToe('eva@voorbeeld.nl'); voegToe('kapot@voorbeeld.nl'); voegToe('thomas@voorbeeld.nl');
    mailStatus = aan => (aan === 'kapot@voorbeeld.nl' ? 422 : 202);
    const u = await verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.mislukt.length, u.afgebroken], [2, 1, false]);
    assert.deepEqual(adressen(), ['kapot@voorbeeld.nl:bevestigd']);
    const sleutel = mails.find(m => m.body.to[0] === 'kapot@voorbeeld.nl').headers['Idempotency-Key'];
    mailStatus = 202;
    const v = await verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal });
    assert.equal(v.verstuurd, 1);
    // De eerste sleutel is zeker nooit aangenomen; een nieuwe ronde voorkomt dat een bewaarde weigering 24 uur blijft hangen.
    assert.equal(sleutel.replace(/-0$/, '-1'), mails.at(-1).headers['Idempotency-Key']);
    assert.deepEqual(adressen(), []);
    // Eva en Thomas kregen er elk precies één.
    assert.equal(mails.filter(m => m.status === 202 && m.body.to[0] === 'eva@voorbeeld.nl').length, 1);
  });

  test('Lettermint weigert alles: na 3 keer achter elkaar stopt het; niemand wordt gewist zonder mail', async () => {
    for (const n of [1, 2, 3, 4, 5]) voegToe(`gezin${n}@voorbeeld.nl`);
    mailStatus = 401;
    const u = await verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.mislukt.length, u.afgebroken], [0, 3, true]);
    assert.equal(mails.length, 3);
    assert.equal(adressen().length, 5);
  });
});

describe('de nachtelijke opruiming', () => {
  test('ruimOp: onbevestigd ouder dan 7 dagen weg, jonger en bevestigd blijven; los van nieuwe aanmeldingen', async () => {
    voegToe('oud@voorbeeld.nl', 'onbevestigd', '2026-11-01T10:00:00.000Z');
    voegToe('jong@voorbeeld.nl', 'onbevestigd', '2026-11-05T10:00:00.000Z');
    voegToe('bevestigd@voorbeeld.nl', 'bevestigd', '2026-10-01T10:00:00.000Z');
    assert.equal(await ruimOp(db, new Date('2026-11-08T10:00:01Z')), 1);
    assert.deepEqual(adressen(), ['jong@voorbeeld.nl:onbevestigd', 'bevestigd@voorbeeld.nl:bevestigd']);
  });

  test('de Worker: de cron ruimt op met het tijdstip van de cron; van buiten alleen 404; zonder database een fout', async () => {
    voegToe('oud@voorbeeld.nl', 'onbevestigd', '2026-11-01T10:00:00.000Z');
    const wachten = [];
    await opruimWorker.scheduled({ scheduledTime: Date.parse('2026-11-09T03:17:00Z') }, { DB: db }, { waitUntil: p => wachten.push(p) });
    await Promise.all(wachten);
    assert.deepEqual(adressen(), []);
    assert.equal((await opruimWorker.fetch()).status, 404);
    await assert.rejects(opruimWorker.scheduled({ scheduledTime: Date.now() }, {}, { waitUntil() {} }), /D1/);
    // De configuratie: alleen een cron, geen adres, alleen de database van de website.
    const toml = readFileSync(new URL('../achterkant/opruimen-worker.wrangler.toml', import.meta.url), 'utf8');
    assert.match(toml, /crons = \["17 3 \* \* \*"\]/);
    assert.match(toml, /workers_dev = false/);
    assert.doesNotMatch(toml, /routes?\s*=|staging|supabase/i);
    assert.match(toml, /database_name = "thuisplanner-lanceringsmelding"/);
    // De productiedatabase (EU), nooit de proefdatabase.
    assert.match(toml, /database_id = "59187b41-06a0-43e8-b5db-49530229df6e"/);
    assert.doesNotMatch(toml, /55613fbe-660e-44d7-94d7-a82cd752324a|-proef"/);
  });
});

describe('D1 via de Cloudflare-API', () => {
  const ACC = '0'.repeat(32);
  const DBID = '00000000-0000-4000-8000-000000000000';
  test('waarden gaan als parameters, nooit in de SQL; fouten worden niet ingeslikt; onvolledige instellingen geweigerd', async () => {
    const verzoeken = [];
    const api = d1ViaApi({ accountId: ACC, databaseId: DBID, token: 'tok', fetcher: async (url, init) => {
      verzoeken.push({ url, init, body: JSON.parse(init.body) });
      return Response.json({ success: true, result: [{ success: true, results: [{ n: 2 }], meta: { changes: 1, last_row_id: 7 } }] });
    } });
    assert.deepEqual(await api.prepare('SELECT count(*) AS n FROM aanmelding WHERE status = ?').bind("x'; DROP TABLE aanmelding; --").first(), { n: 2 });
    assert.equal(verzoeken[0].url, `https://api.cloudflare.com/client/v4/accounts/${ACC}/d1/database/${DBID}/query`);
    assert.equal(verzoeken[0].init.headers.authorization, 'Bearer tok');
    assert.deepEqual(verzoeken[0].body, { sql: 'SELECT count(*) AS n FROM aanmelding WHERE status = ?', params: ["x'; DROP TABLE aanmelding; --"] });
    assert.deepEqual(await api.prepare('DELETE FROM aanmelding WHERE id = ?').bind(3).run(), { success: true, meta: { changes: 1, last_row_id: 7 } });

    const kapot = d1ViaApi({ accountId: ACC, databaseId: DBID, token: 'tok', fetcher: async () => Response.json({ success: false, errors: [{ message: 'geen rechten' }] }, { status: 403 }) });
    await assert.rejects(kapot.prepare('SELECT 1').all(), /403.*geen rechten/);
    assert.throws(() => d1ViaApi({ accountId: 'x', databaseId: DBID, token: 't' }), /ACCOUNT/);
    assert.throws(() => d1ViaApi({ accountId: ACC, databaseId: 'x', token: 't' }), /DATABASE/);
    assert.throws(() => d1ViaApi({ accountId: ACC, databaseId: DBID, token: '' }), /TOKEN/);
  });
});
