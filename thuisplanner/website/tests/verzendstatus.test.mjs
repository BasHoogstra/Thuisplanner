// De verzendstatus van de lanceringsmail: geen dubbele mail na het idempotentievenster van Lettermint, bij uitval van het
// proces, bij twee rondes tegelijk en na een herstel van de database. Zonder netwerk: een echte SQLite en een
// nagebootste Lettermint die een Idempotency-Key 24 uur onthoudt en daarna vergeet (zoals de echte), met een eigen klok.
// "Bezorgd" telt wat Lettermint werkelijk zou versturen. Alleen verzonnen adressen.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, test } from 'node:test';
import { handelControleAf, lanceringControle, legHerstelpuntVast, tel } from '../achterkant/beheer.mjs';
import { bestandsJournaal, controleerJournaal, geheugenJournaal, neemJournaalOver } from '../achterkant/journaal.mjs';
import { CLAIM_GELDIG_MINUTEN, HERHAAL_VENSTER_UUR, verstuurLanceringsmail } from '../achterkant/lanceringsmail.mjs';
import { aanmelden, ruimOp } from '../achterkant/lanceringsmelding.mjs';
import { d1, nieuweDatabase } from '../testhulp/d1-sqlite.mjs';

const BASIS = 'https://mijnthuisplanner.nl';
const UUR = 3600_000;
const ENV = { BASIS_URL: BASIS, LETTERMINT_TOKEN: 'l', MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>' };
let s, db, klok, sleutels, bezorgd, verzoeken, script, journaal, idempotent, hangend;

/** Nagebootste Lettermint. Gedrag per aanroep uit script ('ok', 'timeout-voor', 'timeout-na', 'hang-na', of een
 *  statuscode); daarna 'ok'. Een sleutel wordt 24 uur na het eerste gebruik vergeten. idempotent=false: elke aanroep is
 *  een nieuwe mail (om te bewijzen dat de claim alleen al dubbel versturen voorkomt). */
async function lettermint(init) {
  const sleutel = init.headers['Idempotency-Key'];
  verzoeken.push(sleutel);
  const e = sleutels.get(sleutel);
  if (e && klok - e.op >= 24 * UUR) sleutels.delete(sleutel);
  const gedrag = script.length ? script.shift() : 'ok';
  const eerder = idempotent ? sleutels.get(sleutel) : null;
  if (gedrag === 'timeout-voor') throw new Error('time-out');
  if (/^\d+$/.test(gedrag)) return new Response('{}', { status: Number(gedrag) });
  if (!eerder) { sleutels.set(sleutel, { body: init.body, op: klok }); bezorgd.push({ aan: JSON.parse(init.body).to[0], sleutel }); }
  if (gedrag === 'timeout-na') throw new Error('time-out na acceptatie'); // het antwoord gaat verloren
  if (gedrag === 'hang-na') { hangend?.(); return new Promise(() => {}); } // het proces valt hier uit
  return new Response('{}', { status: eerder ? (eerder.body === init.body ? 200 : 422) : 202 });
}
const fetcher = async (url, init) => {
  if (url.startsWith(`${BASIS}/api/lanceringsmelding/bevestig`)) return new Response('', { status: 503 }); // aanmelding uit
  if (url.includes('turnstile')) return Response.json({ success: true, action: 'lanceringsmelding', hostname: 'mijnthuisplanner.nl' });
  return lettermint(init);
};
const ronde = (o = {}) => verstuurLanceringsmail({ db, env: ENV, fetcher, proef: false, journaal, klok: () => new Date(klok), ...o });
const T0 = Date.parse('2026-11-10T10:00:00Z');
function bevestigd(email, op = '2026-11-01T10:00:00.000Z') {
  s.prepare(`INSERT INTO aanmelding (email, status, toestemming_versie, aangemeld_op, bevestigd_op, afmeld_hash, laatste_mail_op)
    VALUES (?, 'bevestigd', '2026-10-26', ?, ?, ?, ?)`).run(email, op, op, 'a' + Math.random(), op);
}
const adressen = () => s.prepare('SELECT email FROM aanmelding ORDER BY id').all().map(r => r.email);
const status = () => s.prepare('SELECT aanmelding_id AS id, ronde, status FROM lanceringspoging ORDER BY aanmelding_id').all().map(r => ({ ...r }));
const aantalBezorgd = email => bezorgd.filter(b => b.aan === email).length;

beforeEach(() => {
  s = nieuweDatabase(); db = d1(s); klok = T0; sleutels = new Map(); bezorgd = []; verzoeken = []; script = [];
  journaal = geheugenJournaal(); idempotent = true; hangend = null;
});

describe('het idempotentievenster: alleen binnen 23 uur herhalen, daarna handmatig', () => {
  assert.equal(HERHAAL_VENSTER_UUR, 23);

  for (const [naam, uren, herhaalt] of [['22 uur 59', 22 + 59 / 60, true], ['23 uur', 23, false], ['24 uur', 24, false], ['25 uur', 25, false]]) {
    test(`aangenomen maar onzeker, nieuwe ronde na ${naam}: ${herhaalt ? 'herhaald met dezelfde sleutel, Lettermint herkent hem' : 'geen verzoek meer, op de controlelijst'}; precies één mail`, async () => {
      bevestigd('eva@voorbeeld.nl');
      script = ['timeout-na', 'timeout-na'];
      const a = await ronde();
      assert.deepEqual([a.verstuurd, a.onzeker.length], [0, 1]);
      assert.deepEqual(status(), [{ id: 1, ronde: 0, status: 'onzeker' }]);
      const voor = verzoeken.length;
      klok += uren * UUR;
      const b = await ronde();
      assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
      if (herhaalt) {
        assert.deepEqual(verzoeken.slice(voor), ['lancering-1-0']);
        assert.equal(b.verstuurd, 1);
        assert.deepEqual([adressen(), status()], [[], []]);
      } else {
        assert.equal(verzoeken.length, voor, 'geen enkel verzoek na het venster');
        assert.deepEqual([b.verstuurd, b.controle], [0, [1]]);
        assert.deepEqual(status(), [{ id: 1, ronde: 0, status: 'controle' }]);
        assert.deepEqual(adressen(), ['eva@voorbeeld.nl']);
        // Ook latere rondes versturen niets meer automatisch.
        klok += 48 * UUR;
        await ronde();
        assert.equal(verzoeken.length, voor);
        assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
      }
    });
  }

  test('nooit aangekomen (time-out vóór Lettermint), herhaald na 22 uur: dan wordt hij één keer bezorgd', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-voor', 'timeout-voor'];
    await ronde();
    assert.equal(bezorgd.length, 0);
    klok += 22 * UUR;
    assert.equal((await ronde()).verstuurd, 1);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('het venster telt vanaf de eerste poging, niet vanaf de laatste: herhalen schuift het niet op', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-na', 'timeout-na'];
    await ronde();
    klok += 12 * UUR; script = ['503', '503'];
    await ronde();
    klok += 12 * UUR; // 24 uur na de eerste poging, 12 na de laatste
    const voor = verzoeken.length;
    assert.deepEqual((await ronde()).controle, [1]);
    assert.equal(verzoeken.length, voor);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('andere inhoud dan bij de eerste poging (bijvoorbeeld een ander contactadres): nooit met dezelfde sleutel, maar op de controlelijst', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-na', 'timeout-na'];
    await ronde({ contact: 'contact@mijnthuisplanner.nl' });
    const voor = verzoeken.length;
    klok += UUR;
    assert.deepEqual((await ronde({ contact: '' })).controle, [1]);
    assert.equal(verzoeken.length, voor);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('na een onzekere poging is een weigering geen bewijs (429): het blijft onzeker, geen nieuwe sleutel', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-na', '429'];
    const a = await ronde();
    assert.deepEqual([a.onzeker, a.mislukt], [[1], []]);
    klok += UUR; script = ['429'];
    const b = await ronde(); // herhaling binnen het venster, weer 429: nog steeds onzeker
    assert.deepEqual([b.onzeker, b.mislukt], [[1], []]);
    klok += 23 * UUR;
    await ronde();
    assert.deepEqual(status(), [{ id: 1, ronde: 0, status: 'controle' }]);
    assert.ok(verzoeken.every(k => k === 'lancering-1-0'));
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('zeker geweigerd bij de eerste poging: de volgende ronde krijgt een nieuwe sleutel en een nieuw venster, en bezorgt één keer', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['422'];
    assert.deepEqual((await ronde()).mislukt, [1]);
    klok += 30 * UUR;
    assert.equal((await ronde()).verstuurd, 1);
    assert.deepEqual(verzoeken, ['lancering-1-0', 'lancering-1-1']);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });
});

describe('handmatige controle', () => {
  async function opDeLijst() {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-na', 'timeout-na'];
    await ronde();
    klok += 24 * UUR;
    await ronde();
  }

  test('de lijst toont id, sleutel en tijdstippen, geen adres; "bezorgd" wist het adres zonder tweede mail', async () => {
    await opDeLijst();
    const lijst = await lanceringControle(db);
    assert.deepEqual(lijst.map(r => [r.id, r.sleutel, r.eerste_poging_op]), [[1, 'lancering-1-0', new Date(T0).toISOString()]]);
    assert.doesNotMatch(JSON.stringify(lijst), /@/);
    assert.deepEqual([(await tel(db, new Date(klok))).lanceringControle], [1]);
    await handelControleAf(db, 1, 'bezorgd');
    assert.deepEqual([adressen(), status()], [[], []]);
    await ronde();
    assert.equal(bezorgd.length, 1);
  });

  test('"niet-bezorgd" (aantoonbaar nooit aangenomen): de volgende ronde verstuurt met een nieuwe sleutel', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-voor', 'timeout-voor'];
    await ronde();
    klok += 25 * UUR;
    await ronde();
    await handelControleAf(db, 1, 'niet-bezorgd');
    assert.equal((await ronde()).verstuurd, 1);
    assert.equal(verzoeken.at(-1), 'lancering-1-1');
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('alleen aanmeldingen op de lijst, en alleen de twee uitkomsten', async () => {
    await assert.rejects(handelControleAf(db, 1, 'bezorgd'), /niet op de controlelijst/);
    await opDeLijst();
    await assert.rejects(handelControleAf(db, 1, 'misschien'), /bezorgd of niet-bezorgd/);
    await assert.rejects(handelControleAf(db, 0, 'bezorgd'), /id/);
  });
});

describe('uitval van het proces', () => {
  /** Start een ronde die bij Lettermint blijft hangen (het proces "valt uit"); wacht tot het verzoek is aangenomen. */
  async function valtUitNaAcceptatie() {
    script = ['hang-na'];
    const bereikt = new Promise(ok => { hangend = ok; });
    ronde(); // nooit afgewacht: dit proces bestaat niet meer
    await bereikt;
  }

  test('uitgevallen na acceptatie: binnen de claimtijd raakt niemand het aan; daarna herhaald binnen het venster, één mail', async () => {
    bevestigd('eva@voorbeeld.nl');
    await valtUitNaAcceptatie();
    assert.deepEqual(status(), [{ id: 1, ronde: 0, status: 'bezig' }]);
    klok += (CLAIM_GELDIG_MINUTEN - 1) * 60_000;
    const a = await ronde();
    assert.deepEqual([a.bezig, verzoeken.length], [[1], 1]);
    klok += 2 * 60_000;
    assert.equal((await ronde()).verstuurd, 1);
    assert.deepEqual(verzoeken, ['lancering-1-0', 'lancering-1-0']);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
    assert.deepEqual(adressen(), []);
  });

  test('uitgevallen na acceptatie, pas na 25 uur opnieuw: geen verzoek, op de controlelijst; één mail', async () => {
    bevestigd('eva@voorbeeld.nl');
    await valtUitNaAcceptatie();
    klok += 25 * UUR;
    assert.deepEqual((await ronde()).controle, [1]);
    assert.equal(verzoeken.length, 1);
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  /** De database valt uit bij de eerste opdracht die op patroon lijkt (daarna werkt zij weer). */
  function dbDieUitvalt(patroon) {
    let uitgevallen = false;
    return { prepare(sql) {
      const st = db.prepare(sql);
      if (!uitgevallen && patroon.test(sql)) { uitgevallen = true; return { bind() { return this; }, async run() { throw new Error('proces gestopt'); }, async first() { throw new Error('proces gestopt'); }, async all() { throw new Error('proces gestopt'); } }; }
      return st;
    } };
  }

  for (const [moment, patroon] of [
    ['na de claim, vóór het volgnummer', /INSERT INTO lanceringslog/],
    ['na het verzenden, vóór het wissen van de aanmelding', /DELETE FROM aanmelding WHERE id/],
    ['tussen het wissen van de aanmelding en van de status', /DELETE FROM lanceringspoging WHERE aanmelding_id = \?$/],
    ['na een onzekere uitkomst, vóór het bijwerken van de status', /UPDATE lanceringspoging SET status = \? /],
  ]) {
    // Hervatten na een half uur (Lettermint kent de sleutel nog) én pas na 25 uur (Lettermint is hem vergeten).
    for (const hervat of [[0.5, 25, 50], [25, 50]]) {
      test(`uitval ${moment}, hervat na ${hervat[0]} uur: nooit een tweede mail`, async () => {
        bevestigd('eva@voorbeeld.nl');
        if (/onzekere/.test(moment)) script = ['timeout-na', 'timeout-na'];
        await assert.rejects(verstuurLanceringsmail({ db: dbDieUitvalt(patroon), env: ENV, fetcher, proef: false, journaal, klok: () => new Date(klok) }), /proces gestopt/);
        for (const uren of hervat) { klok = T0 + uren * UUR; await ronde(); }
        assert.ok(aantalBezorgd('eva@voorbeeld.nl') <= 1);
        // Niet bezorgd: dan staat het op de controlelijst (buiten het venster), of het is binnen het venster na de
        // claimtijd alsnog één keer verstuurd.
        if (/vóór het volgnummer/.test(moment) && hervat[0] < 1) assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
        if (aantalBezorgd('eva@voorbeeld.nl') === 0) assert.deepEqual(status().map(r => r.status), ['controle']);
        await ruimOp(db, new Date(klok));
        if (!adressen().length) assert.deepEqual(status(), []); // geen status zonder aanmelding
      });
    }
  }
});

describe('twee rondes tegelijk', () => {
  test('zonder hulp van Lettermint (elke aanroep een nieuwe mail): elke aanmelding precies één keer verstuurd', async () => {
    idempotent = false;
    for (const n of [1, 2, 3, 4, 5, 6]) bevestigd(`gezin${n}@voorbeeld.nl`);
    const [a, b] = await Promise.all([ronde(), ronde()]);
    assert.equal(a.verstuurd + b.verstuurd, 6);
    assert.equal(bezorgd.length, 6);
    assert.equal(new Set(bezorgd.map(x => x.aan)).size, 6);
    assert.deepEqual(adressen(), []);
  });

  test('afgemeld nadat de ronde haar lijst had opgehaald: geen mail (de claim kijkt opnieuw)', async () => {
    bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
    const metAfmelding = { prepare(sql) {
      if (sql.startsWith('INSERT INTO lanceringspoging')) s.prepare("DELETE FROM aanmelding WHERE email = 'thomas@voorbeeld.nl'").run();
      return db.prepare(sql);
    } };
    const u = await ronde({ db: metAfmelding });
    assert.equal(u.verstuurd, 1);
    assert.deepEqual(bezorgd.map(b => b.aan), ['eva@voorbeeld.nl']);
    assert.deepEqual(status(), []);
  });

  test('drie rondes tegelijk na een onzekere ronde, binnen het venster: elk adres één keer', async () => {
    for (const n of [1, 2, 3]) bevestigd(`gezin${n}@voorbeeld.nl`);
    script = ['timeout-na', 'timeout-na', 'timeout-na', 'timeout-na', 'timeout-na', 'timeout-na'];
    await ronde({ maxFoutenOpRij: 10 });
    klok += 2 * UUR;
    idempotent = false; // ook als Lettermint de herhaling niet zou herkennen, mag er maar één ronde herhalen
    sleutels.clear();
    await Promise.all([ronde(), ronde(), ronde()]);
    for (const n of [1, 2, 3]) assert.equal(aantalBezorgd(`gezin${n}@voorbeeld.nl`), 2, 'één eerste poging en hoogstens één herhaling');
    assert.equal(verzoeken.length, 6 + 3);
  });
});

describe('herstel van de database: het journaal buiten de database', () => {
  const TABELLEN = ['aanmelding', 'verzending', 'herstel', 'lanceringspoging', 'lanceringslog', 'sqlite_sequence'];
  /** D1 Time Travel nagebootst: alles terug naar de momentopname, ook herstel, lanceringslog en het volgnummer. */
  const momentopname = () => Object.fromEntries(TABELLEN.map(t => [t, s.prepare(`SELECT * FROM ${t}`).all().map(r => ({ ...r }))]));
  function zetTerug(m) {
    for (const t of TABELLEN) {
      s.prepare(`DELETE FROM ${t}`).run();
      for (const r of m[t]) s.prepare(`INSERT INTO ${t} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`).run(...Object.values(r));
    }
  }

  test('teruggezet na een ronde: versturen weigert; een te vroeg herstelpunt ook; met "nu" geblokkeerd en gewist; niemand een tweede mail', async () => {
    bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
    const m = momentopname();
    klok += UUR;
    assert.equal((await ronde()).verstuurd, 2);
    klok += UUR;
    zetTerug(m);
    assert.deepEqual(adressen(), ['eva@voorbeeld.nl', 'thomas@voorbeeld.nl']);
    await assert.rejects(ronde(), /teruggezet: volgnummer 0, het journaal kent 2/);
    // Een herstelpunt van vóór de laatste poging uit het journaal zou die adressen vrijgeven: geweigerd.
    await assert.rejects(legHerstelpuntVast(db, new Date(T0).toISOString(), new Date(klok), { journaal }), /op of na/);
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    const u = await ronde();
    assert.deepEqual([u.verstuurd, u.geblokkeerd, u.gewistGeblokkeerd], [0, 2, 2]);
    assert.equal(bezorgd.length, 2);
    assert.deepEqual(adressen(), []);
  });

  test('de tabel herstel zelf teruggezet (herstelpunt kwijt of ouder): versturen weigert tot het punt opnieuw is vastgelegd', async () => {
    bevestigd('eva@voorbeeld.nl');
    const m = momentopname(); // nog zonder herstelpunt
    klok += UUR;
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    klok += UUR;
    zetTerug(m);
    await assert.rejects(ronde(), /teruggezet/);
    await assert.rejects(legHerstelpuntVast(db, new Date(T0).toISOString(), new Date(klok), { journaal }), /op of na/);
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    const c = await controleerJournaal(db, journaal);
    assert.equal(c.herstelpunt, new Date(klok).toISOString());
    assert.deepEqual([(await ronde()).verstuurd, bezorgd.length], [0, 0]); // eva was vóór het punt bevestigd: geblokkeerd
  });

  test('onzeker vóór het herstel, status teruggezet: het adres is geblokkeerd, dus geen tweede mail na 25 uur', async () => {
    bevestigd('eva@voorbeeld.nl');
    const m = momentopname();
    klok += UUR;
    script = ['timeout-na', 'timeout-na'];
    await ronde();
    zetTerug(m); // de status 'onzeker' is weg
    klok += 25 * UUR;
    await assert.rejects(ronde(), /teruggezet/);
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    await ronde();
    assert.equal(aantalBezorgd('eva@voorbeeld.nl'), 1);
  });

  test('zonder journaal, of een leeg journaal bij een database met pogingen: weigert; overnemen alleen als het journaal achterloopt', async () => {
    bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
    script = ['422'];
    await ronde({ maxFoutenOpRij: 1 });
    await assert.rejects(ronde({ journaal: undefined }), /Geen journaal/);
    const nieuw = geheugenJournaal();
    await assert.rejects(ronde({ journaal: nieuw }), /journaal ontbreekt/);
    const r = await neemJournaalOver(db, nieuw, new Date(klok));
    assert.equal(r.log, 1);
    await assert.rejects(neemJournaalOver(db, nieuw), /al bij/);
    assert.equal((await ronde({ journaal: nieuw })).verstuurd, 2);
  });

  test('het journaal als bestand: buiten de database, per regel op schijf; een half geschreven laatste regel telt niet, een kapotte middelste wel', async () => {
    const map = mkdtempSync(path.join(os.tmpdir(), 'journaal-'));
    try {
      const pad = path.join(map, 'sub', 'j.jsonl');
      const j = bestandsJournaal(pad);
      assert.deepEqual(await j.lees(), []);
      bevestigd('eva@voorbeeld.nl');
      await ronde({ journaal: j });
      const regels = await j.lees();
      assert.deepEqual(regels.map(r => [r.soort, r.log]), [['poging', 1]]);
      assert.doesNotMatch(readFileSync(pad, 'utf8'), /@/);
      writeFileSync(pad, readFileSync(pad, 'utf8') + '{"soort":"pog', { flag: 'w' });
      assert.equal((await j.lees()).length, 1);
      writeFileSync(pad, 'kapot\n' + readFileSync(pad, 'utf8'));
      await assert.rejects(j.lees(), /beschadigd/);
    } finally { rmSync(map, { recursive: true, force: true }); }
  });
});

describe('de bevestigingsmail blijft zoals hij was', () => {
  const env = { LANCERINGSMELDING_AAN: 'ja', TURNSTILE_SECRET: 'g', LETTERMINT_TOKEN: 'l', MAIL_AFZENDER: ENV.MAIL_AFZENDER, BASIS_URL: BASIS, TOESTEMMING_VERSIE: '2026-10-26', MAILS_PER_DAG_MAX: '5' };
  const verzoek = email => new Request(`${BASIS}/api/lanceringsmelding`, { method: 'POST', headers: { origin: BASIS, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, toestemming: 'ja', versie: '2026-10-26', website: '', 'cf-turnstile-response': 't' }).toString() });

  test('onzeker en daarna 429: "Bijna klaar", aanmelding en plek blijven (een weigering na een onzekere poging is geen bewijs)', async () => {
    script = ['timeout-na', '429'];
    const r = await aanmelden(verzoek('eva@voorbeeld.nl'), { ...env, DB: db }, { fetcher, nu: new Date(klok) });
    assert.equal(r.headers.get('location'), `${BASIS}/melding-bijna`);
    assert.deepEqual([adressen(), s.prepare('SELECT count(*) n FROM verzending').get().n, bezorgd.length], [['eva@voorbeeld.nl'], 1, 1]);
  });

  test('uitval tijdens het versturen: geen automatische herhaling; alleen een nieuwe aanvraag van de bezoeker (na 10 minuten) geeft één nieuwe mail', async () => {
    script = ['hang-na'];
    const bereikt = new Promise(ok => { hangend = ok; });
    aanmelden(verzoek('eva@voorbeeld.nl'), { ...env, DB: db }, { fetcher, nu: new Date(klok) });
    await bereikt;
    await ruimOp(db, new Date(klok + 60 * UUR / 60));
    assert.equal(bezorgd.length, 1);
    await aanmelden(verzoek('eva@voorbeeld.nl'), { ...env, DB: db }, { fetcher, nu: new Date(klok + 5 * 60_000) });
    assert.equal(bezorgd.length, 1); // binnen 10 minuten: niets
    await aanmelden(verzoek('eva@voorbeeld.nl'), { ...env, DB: db }, { fetcher, nu: new Date(klok + 11 * 60_000) });
    assert.equal(bezorgd.length, 2);
    assert.notEqual(bezorgd[0].sleutel, bezorgd[1].sleutel);
  });

  test('de daglimiet en de privacy: lanceringspoging, lanceringslog en het journaal bevatten geen adres', async () => {
    bevestigd('eva@voorbeeld.nl');
    script = ['timeout-na', 'timeout-na'];
    await ronde();
    const inhoud = JSON.stringify([s.prepare('SELECT * FROM lanceringspoging').all(), s.prepare('SELECT * FROM lanceringslog').all(), journaal.regels]);
    assert.doesNotMatch(inhoud, /@|voorbeeld/);
    // De lanceringsmail telt niet mee in de daglimiet van de bevestigingsmails.
    assert.equal(s.prepare('SELECT count(*) n FROM verzending').get().n, 0);
  });
});

describe('het externe journaal: ontbrekend, beschadigd of verouderd blokkeert altijd', () => {
  let map;
  beforeEach(() => { map = mkdtempSync(path.join(os.tmpdir(), 'journaal-')); });
  const opruimen = () => rmSync(map, { recursive: true, force: true });
  /** Een eerste ronde met een journaal op schijf: één adres verstuurd, één blijft (zeker geweigerd, wacht op een nieuwe ronde). */
  async function eersteRonde(pad) {
    bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
    script = ['ok', '422'];
    await ronde({ journaal: bestandsJournaal(pad) });
    assert.deepEqual([bezorgd.length, adressen()], [1, ['thomas@voorbeeld.nl']]);
    return verzoeken.length;
  }

  test('ontbrekend: een niet bestaand journaalbestand bij een database met pogingen: niets verstuurd', async () => {
    try {
      const voor = await eersteRonde(path.join(map, 'j.jsonl'));
      await assert.rejects(ronde({ journaal: bestandsJournaal(path.join(map, 'ander.jsonl')) }), /journaal ontbreekt/);
      await assert.rejects(ronde({ journaal: undefined }), /Geen journaal/);
      assert.equal(verzoeken.length, voor);
    } finally { opruimen(); }
  });

  test('beschadigd: een onleesbare regel (midden of laatste volledige regel) blokkeert; niets verstuurd', async () => {
    try {
      const pad = path.join(map, 'j.jsonl');
      const voor = await eersteRonde(pad);
      const goed = readFileSync(pad, 'utf8');
      writeFileSync(pad, 'kapot\n' + goed);
      await assert.rejects(ronde({ journaal: bestandsJournaal(pad) }), /beschadigd/);
      writeFileSync(pad, goed + '{"soort":"poging","log":\n');
      await assert.rejects(ronde({ journaal: bestandsJournaal(pad) }), /beschadigd/);
      assert.equal(verzoeken.length, voor);
    } finally { opruimen(); }
  });

  test('half geschreven laatste regel (uitval tijdens het schrijven): telt niet, en dan loopt het journaal achter: blokkeert', async () => {
    try {
      const pad = path.join(map, 'j.jsonl');
      const voor = await eersteRonde(pad);
      const regels = readFileSync(pad, 'utf8').trimEnd().split('\n');
      writeFileSync(pad, regels.slice(0, -1).map(r => r + '\n').join('') + regels.at(-1).slice(0, 12));
      await assert.rejects(ronde({ journaal: bestandsJournaal(pad) }), /loopt achter/);
      assert.equal(verzoeken.length, voor);
    } finally { opruimen(); }
  });

  test('verouderd: een oude kopie van het journaal (of van een andere computer) blokkeert; overnemen is de bewuste uitweg', async () => {
    try {
      const pad = path.join(map, 'j.jsonl');
      bevestigd('eva@voorbeeld.nl');
      await ronde({ journaal: bestandsJournaal(pad) });
      const kopie = readFileSync(pad, 'utf8');
      bevestigd('thomas@voorbeeld.nl', '2026-11-02T10:00:00.000Z');
      await ronde({ journaal: bestandsJournaal(pad) });
      writeFileSync(pad, kopie);
      const voor = verzoeken.length;
      bevestigd('lotte@voorbeeld.nl', '2026-11-03T10:00:00.000Z');
      await assert.rejects(ronde({ journaal: bestandsJournaal(pad) }), /loopt achter/);
      assert.equal(verzoeken.length, voor);
      await neemJournaalOver(db, bestandsJournaal(pad), new Date(klok));
      await ronde({ journaal: bestandsJournaal(pad) });
      // SQLite geeft een gewiste id opnieuw uit; dezelfde sleutel met andere inhoud weigert Lettermint (422, dus zeker niet
      // verstuurd), en de volgende ronde gebruikt een nieuwe sleutel. Ieder krijgt er precies één.
      for (const a of ['eva@voorbeeld.nl', 'thomas@voorbeeld.nl', 'lotte@voorbeeld.nl']) assert.equal(aantalBezorgd(a), 1, a);
    } finally { opruimen(); }
  });

  test('verouderd herstelpunt: de database heeft een later herstelpunt dan het journaal: blokkeert', async () => {
    bevestigd('eva@voorbeeld.nl');
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    const oud = geheugenJournaal(journaal.regels.map(r => ({ ...r })));
    klok += UUR;
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    await assert.rejects(ronde({ journaal: oud }), /loopt achter/);
    assert.equal(verzoeken.length, 0);
  });

  test('de database geeft geen volgnummer terug (zoals een API zonder last_row_id): niets verstuurd, niets in het journaal', async () => {
    bevestigd('eva@voorbeeld.nl');
    const zonderNummer = { prepare(sql) {
      const st = db.prepare(sql);
      if (!sql.startsWith('INSERT INTO lanceringslog')) return st;
      return { bind(...a) { st.bind(...a); return this; }, async run() { const r = await st.run(); return { success: true, meta: { changes: r.meta.changes } }; } };
    } };
    await assert.rejects(ronde({ db: zonderNummer }), /geen volgnummer/);
    assert.deepEqual([verzoeken.length, journaal.regels.length], [0, 0]);
    // De volgende ronde (met een werkende database) blokkeert: de database heeft een poging die het journaal niet kent.
    await assert.rejects(ronde(), /journaal ontbreekt|loopt achter/);
    assert.equal(verzoeken.length, 0);
  });

  test('herstelpunt met de hand gewist of verlaagd in de database (zonder herstel, volgnummer ongewijzigd): blokkeert', async () => {
    bevestigd('eva@voorbeeld.nl');
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    s.prepare('DELETE FROM herstel').run();
    await assert.rejects(ronde(), /tabel herstel is teruggezet/);
    s.prepare("INSERT INTO herstel (id, herstelpunt, vastgelegd_op) VALUES (1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')").run();
    await assert.rejects(ronde(), /tabel herstel is teruggezet/);
    assert.equal(verzoeken.length, 0);
  });

  test('databaseherstel vóór de eerste verzending, met een vastgelegd herstelpunt: blokkeert tot het opnieuw is vastgelegd; daarna geblokkeerd', async () => {
    bevestigd('eva@voorbeeld.nl');
    const tabellen = ['aanmelding', 'herstel', 'lanceringslog', 'sqlite_sequence'];
    const m = Object.fromEntries(tabellen.map(t => [t, s.prepare(`SELECT * FROM ${t}`).all().map(r => ({ ...r }))]));
    klok += UUR;
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal }); // een eerder herstel
    klok += UUR;
    for (const t of tabellen) { // tweede herstel, naar vóór het eerste: ook de tabel herstel gaat terug
      s.prepare(`DELETE FROM ${t}`).run();
      for (const r of m[t]) s.prepare(`INSERT INTO ${t} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`).run(...Object.values(r));
    }
    assert.equal((await tel(db, new Date(klok))).herstelpunt, null);
    await assert.rejects(ronde(), /teruggezet/);
    assert.equal(verzoeken.length, 0);
    await legHerstelpuntVast(db, new Date(klok).toISOString(), new Date(klok), { journaal });
    const u = await ronde();
    assert.deepEqual([u.verstuurd, u.geblokkeerd, verzoeken.length], [0, 1, 0]);
  });
});

describe('de keten claim → journaal → Lettermint → wissen → status, bij uitval op elke stap', () => {
  /** Telt de database- en journaalstappen; valt uit bij stap k (daarna is het proces weg). */
  function metUitval(k) {
    let n = 0;
    const stap = () => { if (++n === k) throw new Error('proces gestopt bij stap ' + k); };
    const dbU = { prepare(sql) { const st = db.prepare(sql); return {
      bind(...a) { st.bind(...a); return this; },
      async run() { stap(); return st.run(); }, async first() { stap(); return st.first(); }, async all() { stap(); return st.all(); },
    }; } };
    const jU = { lees: () => journaal.lees(), async schrijf(r) { stap(); return journaal.schrijf(r); } };
    return { dbU, jU, stappen: () => n };
  }
  /** Hervat zoals een beheerder zou doen: blokkeert het journaal na uitval tussen database en journaal, dan overnemen
   *  (er is dan aantoonbaar niets verstuurd: het verzoek komt pas na het journaal). */
  async function hervat() {
    try { return await ronde({ maxFoutenOpRij: 10 }); } catch (e) {
      if (!/loopt achter|journaal ontbreekt/.test(e.message)) throw e;
      await neemJournaalOver(db, journaal, new Date(klok));
      return ronde({ maxFoutenOpRij: 10 });
    }
  }

  let totaal = 0;
  test('aantal stappen in een volledige ronde met twee adressen', async t => {
    bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
    const { dbU, jU, stappen } = metUitval(Infinity);
    await verstuurLanceringsmail({ db: dbU, env: ENV, fetcher, proef: false, journaal: jU, klok: () => new Date(klok) });
    totaal = stappen();
    assert.ok(totaal > 10, 'stappen: ' + totaal);
    t.diagnostic(`${totaal} database- en journaalstappen; elke stap wordt hieronder één keer de plek van uitval`);
  });

  for (const lettermintGedrag of ['ok', 'onzeker']) {
    for (const hervatNa of [[0.5, 25, 50], [25, 50]]) {
      test(`uitval op elke stap (Lettermint ${lettermintGedrag}, hervat na ${hervatNa[0]} uur): elk adres hoogstens één keer; wat overblijft staat op de controlelijst`, async () => {
        assert.ok(totaal > 0);
        for (let k = 1; k <= totaal + 1; k++) {
          s = nieuweDatabase(); db = d1(s); klok = T0; sleutels = new Map(); bezorgd = []; verzoeken = []; journaal = geheugenJournaal();
          bevestigd('eva@voorbeeld.nl'); bevestigd('thomas@voorbeeld.nl');
          script = lettermintGedrag === 'onzeker' ? Array(4).fill('timeout-na') : [];
          const { dbU, jU } = metUitval(k);
          await verstuurLanceringsmail({ db: dbU, env: ENV, fetcher, proef: false, journaal: jU, klok: () => new Date(klok), maxFoutenOpRij: 10 })
            .catch(e => assert.match(e.message, /proces gestopt/));
          script = [];
          for (const uren of hervatNa) { klok = T0 + uren * UUR; await hervat(); }
          for (const a of ['eva@voorbeeld.nl', 'thomas@voorbeeld.nl']) assert.ok(aantalBezorgd(a) <= 1, `stap ${k}: ${a} kreeg ${aantalBezorgd(a)} mails`);
          // Wat nog in de database staat, wordt niet automatisch nog eens verstuurd: het staat op de controlelijst.
          for (const r of s.prepare('SELECT a.id, p.status FROM aanmelding a LEFT JOIN lanceringspoging p ON p.aanmelding_id = a.id').all()) {
            assert.equal(r.status, 'controle', `stap ${k}: aanmelding ${r.id} staat op ${r.status}`);
          }
        }
      });
    }
  }

  test('gelijktijdig: 200 willekeurige volgordes van drie rondes (Lettermint herkent niets): elk adres hoogstens één keer', async t => {
    const telling = { geblokkeerd: 0, bezig: 0, weg: 0 };
    for (let zaad = 1; zaad <= 200; zaad++) {
      s = nieuweDatabase(); db = d1(s); klok = T0; sleutels = new Map(); bezorgd = []; verzoeken = []; journaal = geheugenJournaal();
      idempotent = false;
      for (const n of [1, 2, 3, 4]) bevestigd(`gezin${n}@voorbeeld.nl`);
      let x = zaad;
      const toeval = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
      // Een willekeurig aantal beurten (0 tot 5) afstaan aan de andere rondes, zonder timers.
      const wacht = async () => { for (let i = Math.floor(toeval() * 6); i > 0; i--) await new Promise(ok => setImmediate(ok)); };
      const dbW = { prepare(sql) { const st = db.prepare(sql); return {
        bind(...a) { st.bind(...a); return this; },
        async run() { await wacht(); return st.run(); }, async first() { await wacht(); return st.first(); }, async all() { await wacht(); return st.all(); },
      }; } };
      const uit = await Promise.allSettled([1, 2, 3].map(() => ronde({ db: dbW })));
      // Een ronde die start terwijl een andere net een volgnummer heeft vastgelegd, blokkeert veilig.
      for (const u of uit) {
        if (u.status === 'rejected') { assert.match(u.reason.message, /loopt achter|journaal ontbreekt/); telling.geblokkeerd++; } else telling.bezig += u.value.bezig.length;
      }
      for (const n of [1, 2, 3, 4]) assert.ok(aantalBezorgd(`gezin${n}@voorbeeld.nl`) <= 1, `zaad ${zaad}`);
      // Wat over is, verstuurt een latere ronde (na de claimtijd) zonder dubbele mail.
      klok += 20 * 60_000;
      try { await ronde(); } catch (e) { assert.match(e.message, /loopt achter|journaal ontbreekt/); await neemJournaalOver(db, journaal, new Date(klok)); await ronde(); }
      for (const n of [1, 2, 3, 4]) assert.equal(aantalBezorgd(`gezin${n}@voorbeeld.nl`), 1, `zaad ${zaad}`);
    }
    t.diagnostic(`600 rondes: ${telling.geblokkeerd} veilig geblokkeerd (journaal van een andere ronde nog niet bij), ${telling.bezig} keer een adres overgeslagen omdat een andere ronde het had geclaimd`);
  });
});
