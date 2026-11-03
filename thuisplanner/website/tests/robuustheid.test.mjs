// Robuustheid van de lanceringsmelding: onzekere uitkomsten bij Lettermint (time-out na acceptatie, 5xx, 409),
// gelijktijdige aanvragen voor hetzelfde adres, terugzetten dat nooit iets nieuwers overschrijft, de blokkade na een
// herstel van de database, en de lanceringsmail die bij een nieuwe poging geen tweede mail geeft. Zonder netwerk: een echte
// SQLite en een nagebootste Lettermint die de Idempotency-Key respecteert (dezelfde sleutel en inhoud: eerder antwoord,
// geen tweede mail; dezelfde sleutel met andere inhoud: 422). Alleen verzonnen adressen.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { exporteer, legHerstelpuntVast, tel } from '../achterkant/beheer.mjs';
import { geheugenJournaal } from '../achterkant/journaal.mjs';
import { verstuurLanceringsmail } from '../achterkant/lanceringsmail.mjs';
import { aanmelden, bevestigen, hash, providerUitkomst } from '../achterkant/lanceringsmelding.mjs';
import { d1, nieuweDatabase } from '../testhulp/d1-sqlite.mjs';

const BASIS = 'https://mijnthuisplanner.nl';
let s, db, bezorgd, script, sleutels, tijdensVersturen, journaal;

/** Nagebootste Lettermint. script: een rij gedragingen per aanroep ('ok', '400', '429', '503', '409', 'timeout-voor',
 *  'timeout-na', '503-na'); daarna 'ok'. tijdensVersturen: een functie die vóór het antwoord draait (gelijktijdigheid). */
async function lettermint(init) {
  const sleutel = init.headers['Idempotency-Key'];
  const body = init.body;
  if (tijdensVersturen) { const f = tijdensVersturen; tijdensVersturen = null; await f(); }
  const gedrag = script.length ? script.shift() : 'ok';
  const eerder = sleutels.get(sleutel);
  if (eerder && gedrag === 'ok') return new Response('{}', { status: eerder === body ? 200 : 422 });
  if (gedrag === 'timeout-voor') throw new Error('time-out');
  if (/^\d+$/.test(gedrag)) return new Response('{}', { status: Number(gedrag) });
  // 'ok', 'timeout-na' en '503-na': Lettermint neemt de mail aan.
  if (!eerder) { sleutels.set(sleutel, body); bezorgd.push(JSON.parse(body)); }
  if (gedrag === 'timeout-na') throw new Error('time-out na acceptatie');
  if (gedrag === '503-na') return new Response('{}', { status: 503 });
  return new Response('{}', { status: 202 });
}
const fetcher = async (url, init) => {
  if (url.includes('turnstile')) return Response.json({ success: true, action: 'lanceringsmelding', hostname: 'mijnthuisplanner.nl' });
  if (url.startsWith(`${BASIS}/api/lanceringsmelding/bevestig`)) return new Response('', { status: 503 }); // aanmelding staat uit
  return lettermint(init);
};
const env = () => ({
  LANCERINGSMELDING_AAN: 'ja', DB: db, TURNSTILE_SECRET: 'g', LETTERMINT_TOKEN: 'l', MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>',
  BASIS_URL: BASIS, TOESTEMMING_VERSIE: '2026-10-26', MAILS_PER_DAG_MAX: '50',
});
const aanmelding = email => new Request(`${BASIS}/api/lanceringsmelding`, { method: 'POST', headers: { origin: BASIS, 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ email, toestemming: 'ja', versie: '2026-10-26', website: '', 'cf-turnstile-response': 't' }).toString() });
const bevestig = (t, nu) => bevestigen(new Request(`${BASIS}/api/lanceringsmelding/bevestig`, { method: 'POST', headers: { origin: BASIS, 'content-type': 'application/x-www-form-urlencoded' }, body: `t=${t}` }), env(), { nu });
const plekken = () => s.prepare('SELECT count(*) AS n FROM verzending').get().n;
const rijen = () => s.prepare('SELECT email, status, bevestig_hash FROM aanmelding ORDER BY id').all();
const token = m => m.text.match(/bevestig\?t=([A-Za-z0-9_-]{43})/)[1];
const waar = r => r.headers.get('location').replace(BASIS, '');
const T0 = new Date('2026-11-02T10:00:00Z');
const later = min => new Date(T0.getTime() + min * 60_000);

beforeEach(() => { s = nieuweDatabase(); db = d1(s); bezorgd = []; script = []; sleutels = new Map(); tijdensVersturen = null; journaal = geheugenJournaal(); });

describe('uitkomst bij Lettermint: geweigerd of onzeker', () => {
  test('indeling: 200/202 verzonden; 408, 409, 5xx onzeker; overige 4xx geweigerd', () => {
    assert.deepEqual([200, 202].map(providerUitkomst), ['verzonden', 'verzonden']);
    assert.deepEqual([408, 409, 500, 502, 503].map(providerUitkomst), Array(5).fill('onzeker'));
    assert.deepEqual([400, 401, 403, 404, 413, 422, 429].map(providerUitkomst), Array(7).fill('geweigerd'));
  });

  test('time-out ná acceptatie: de herhaling met dezelfde sleutel geeft het eerdere antwoord; één mail, en de link werkt', async () => {
    script = ['timeout-na'];
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 })), '/melding-bijna');
    assert.equal(bezorgd.length, 1);
    assert.equal(plekken(), 1);
    assert.equal(waar(await bevestig(token(bezorgd[0]), later(1))), '/melding-bevestigd');
  });

  test('twee keer onzeker (maar wel bezorgd): de aanmelding en de plek blijven; de ontvangen link werkt', async () => {
    script = ['timeout-na', '503-na'];
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 })), '/melding-bijna');
    assert.equal(bezorgd.length, 1);
    assert.equal(plekken(), 1);
    assert.equal(rijen().length, 1);
    assert.equal(waar(await bevestig(token(bezorgd[0]), later(1))), '/melding-bevestigd');
  });

  test('twee keer onzeker zonder bezorging: aanmelding en plek blijven (voorzichtig geteld); na 10 minuten kan de bezoeker opnieuw', async () => {
    script = ['timeout-voor', 'timeout-voor'];
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 })), '/melding-bijna');
    assert.deepEqual([bezorgd.length, plekken(), rijen().length], [0, 1, 1]);
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(11) })), '/melding-bijna');
    assert.deepEqual([bezorgd.length, plekken()], [1, 2]);
    assert.equal(waar(await bevestig(token(bezorgd[0]), later(12))), '/melding-bevestigd');
  });

  test('409 (hetzelfde verzoek loopt nog) en 503 zonder acceptatie: onzeker, en de herhaling verstuurt precies één keer', async () => {
    for (const eerst of ['409', '503']) {
      bezorgd = []; script = [eerst];
      await aanmelden(aanmelding(`${eerst}@voorbeeld.nl`), env(), { fetcher, nu: T0 });
      assert.equal(bezorgd.length, 1, eerst);
    }
  });

  test('zeker geweigerd (400, 429): plek vrij, nieuwe aanmelding weg, de bezoeker ziet "lukte niet"', async () => {
    for (const status of ['400', '429']) {
      script = [status];
      assert.equal(waar(await aanmelden(aanmelding(`w${status}@voorbeeld.nl`), env(), { fetcher, nu: T0 })), '/melding-fout');
    }
    assert.deepEqual([bezorgd.length, plekken(), rijen().length], [0, 0, 0]);
  });
});

describe('gelijktijdige aanvragen voor hetzelfde adres', () => {
  test('nieuw adres, twee keer tegelijk: één aanmelding, één mail, geen fout', async () => {
    const r = await Promise.all([1, 2].map(() => aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 })));
    assert.deepEqual(r.map(waar), ['/melding-bijna', '/melding-bijna']);
    assert.deepEqual([bezorgd.length, plekken(), rijen().length], [1, 1, 1]);
  });

  test('bestaand adres na 11 minuten, drie keer tegelijk: één nieuwe mail', async () => {
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 });
    await Promise.all([1, 2, 3].map(() => aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(11) })));
    assert.deepEqual([bezorgd.length, plekken()], [2, 2]);
    assert.equal(waar(await bevestig(token(bezorgd[1]), later(12))), '/melding-bevestigd');
  });

  test('een mislukte aanvraag naast een bevestiging: terugzetten overschrijft de bevestiging niet', async () => {
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 });
    script = ['400'];
    // Tijdens het (mislukkende) versturen bevestigt de bezoeker: hier nagebootst als een gelijktijdige wijziging.
    tijdensVersturen = async () => { s.prepare("UPDATE aanmelding SET status = 'bevestigd', bevestigd_op = ?, bevestig_hash = NULL, bevestig_verloopt = NULL").run(later(11).toISOString()); };
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(11) })), '/melding-fout');
    assert.equal(rijen()[0].status, 'bevestigd');
  });

  test('een mislukte aanvraag naast een nieuwere aanvraag: terugzetten overschrijft de nieuwere gegevens niet', async () => {
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 });
    script = ['400'];
    tijdensVersturen = async () => { s.prepare("UPDATE aanmelding SET bevestig_hash = 'nieuwer', laatste_mail_op = ?").run(later(12).toISOString()); };
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(11) });
    assert.equal(rijen()[0].bevestig_hash, 'nieuwer');
  });

  test('een mislukte nieuwe aanmelding naast een andere: wissen raakt alleen de eigen aanmelding', async () => {
    script = ['400'];
    tijdensVersturen = async () => { s.prepare("UPDATE aanmelding SET bevestig_hash = 'van-een-ander'").run(); };
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 });
    assert.deepEqual(rijen().map(r => r.bevestig_hash), ['van-een-ander']);
  });

  test('een geslaagde terugzetting houdt de link uit de eerdere mail werkend', async () => {
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: T0 });
    script = ['400'];
    await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(11) });
    assert.equal(waar(await bevestig(token(bezorgd[0]), later(12))), '/melding-bevestigd');
  });
});

describe('na een herstel van de database: geblokkeerd tot de bezoeker zelf opnieuw bevestigt', () => {
  async function bevestigdAdres(email, nu) {
    await aanmelden(aanmelding(email), env(), { fetcher, nu });
    await bevestig(token(bezorgd.at(-1)), new Date(nu.getTime() + 60_000));
  }

  test('geblokkeerd: geen lanceringsmail, niet in de export, wel geteld; aan het eind gewist', async () => {
    await bevestigdAdres('oud@voorbeeld.nl', T0);
    await legHerstelpuntVast(db, later(30).toISOString(), later(60), { journaal });
    await bevestigdAdres('nieuw@voorbeeld.nl', later(90));
    const t = await tel(db, later(120));
    assert.deepEqual([t.bevestigd, t.geblokkeerd, t.herstelpunt], [1, 1, later(30).toISOString()]);
    assert.doesNotMatch((await exporteer(db)).csv, /oud@/);
    const voor = bezorgd.length;
    const u = await verstuurLanceringsmail({ db, env: env(), fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.geblokkeerd, u.gewistGeblokkeerd], [1, 1, 1]);
    assert.deepEqual(bezorgd.slice(voor).map(m => m.to[0]), ['nieuw@voorbeeld.nl']);
    assert.deepEqual(rijen(), []);
  });

  test('de bezoeker zelf heft de blokkade op: opnieuw aanmelden geeft een nieuwe bevestigingsmail, en na bevestigen telt hij weer mee', async () => {
    await bevestigdAdres('eva@voorbeeld.nl', T0);
    await legHerstelpuntVast(db, later(30).toISOString(), later(60));
    assert.equal(waar(await aanmelden(aanmelding('eva@voorbeeld.nl'), env(), { fetcher, nu: later(90) })), '/melding-bijna');
    assert.equal(rijen()[0].status, 'onbevestigd');
    await bevestig(token(bezorgd.at(-1)), later(91));
    assert.deepEqual([(await tel(db, later(92))).bevestigd, (await tel(db, later(92))).geblokkeerd], [1, 0]);
  });

  test('de beheerder kan de blokkade niet opheffen: geen eerder punt, geen punt in de toekomst, geen ongeldig tijdstip', async () => {
    await legHerstelpuntVast(db, later(30).toISOString(), later(60));
    await assert.rejects(legHerstelpuntVast(db, later(10).toISOString(), later(60)), /later herstelpunt/);
    await assert.rejects(legHerstelpuntVast(db, later(600).toISOString(), later(60)), /toekomst/);
    await assert.rejects(legHerstelpuntVast(db, 'gisteren', later(60)), /UTC/);
    assert.equal((await tel(db, later(61))).herstelpunt, later(30).toISOString());
    await legHerstelpuntVast(db, later(40).toISOString(), later(60)); // later mag (blokkeert meer)
    assert.equal((await tel(db, later(61))).herstelpunt, later(40).toISOString());
  });
});

describe('de lanceringsmail bij onzekerheid', () => {
  async function bevestigd(email) {
    await aanmelden(aanmelding(email), env(), { fetcher, nu: T0 });
    await bevestig(token(bezorgd.at(-1)), later(1));
  }

  test('dezelfde inhoud bij elke poging, zodat Lettermint een herhaling herkent', async () => {
    await bevestigd('eva@voorbeeld.nl');
    const voor = bezorgd.length;
    script = ['timeout-na', 'timeout-na'];
    const u = await verstuurLanceringsmail({ db, env: env(), fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.onzeker.length], [0, 1]);
    assert.equal(bezorgd.length - voor, 1);
    assert.equal(rijen().length, 1); // onzeker: blijft staan
    const v = await verstuurLanceringsmail({ db, env: env(), fetcher, proef: false, journaal });
    assert.equal(v.verstuurd, 1); // eerder antwoord (200), geen tweede mail
    assert.equal(bezorgd.length - voor, 1);
    assert.deepEqual(rijen(), []);
  });

  test('zeker geweigerd: geteld als mislukt, het adres blijft staan voor een nieuwe poging', async () => {
    await bevestigd('eva@voorbeeld.nl');
    script = ['422'];
    const u = await verstuurLanceringsmail({ db, env: env(), fetcher, proef: false, journaal });
    assert.deepEqual([u.verstuurd, u.mislukt.length, u.onzeker.length, rijen().length], [0, 1, 0, 1]);
  });

  test('de afmeldlink in de lanceringsmail is per aanmelding vast en geldig van vorm', async () => {
    await bevestigd('eva@voorbeeld.nl');
    await verstuurLanceringsmail({ db, env: env(), fetcher, proef: false, journaal });
    const m = bezorgd.at(-1);
    assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/mijnthuisplanner\.nl\/api\/lanceringsmelding\/afmelden\?t=[A-Za-z0-9_-]{43}>$/);
    assert.notEqual(m.headers['List-Unsubscribe'].slice(-45, -1), await hash('x'));
  });
});
