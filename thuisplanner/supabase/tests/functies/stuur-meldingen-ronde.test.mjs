// Pushmeldingen fase 1, spoor 1b: de ronde van stuur-meldingen (functions/_gedeeld/meldingronde.ts), zonder netwerk,
// database of Deno. Een klein model van de werk-RPC's van contract §4 (pak met token en termijn, los, klaar per token),
// met een nepklok en vertraging per aanroep, zoals tests/functies/verzendronde.test.mjs. Tot spoor 1a klaar is, zijn de
// RPC's hier nagebootst.
//   node --experimental-strip-types --test tests/functies/stuur-meldingen-ronde.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { BATCH, foutCodes, meldingronde } = await import('../../functions/_gedeeld/meldingronde.ts');
const { CLAIM_MS, MARGE_MS, RpcFout, VASTLEG_MS } = await import('../../functions/_gedeeld/verzendronde.ts');
const { PUSH_MS } = await import('../../functions/_gedeeld/webpush.ts');

/**
 * Het model. `fouten[naam]`: per aanroep 'voor' (fout, niet uitgevoerd), 'na' (uitgevoerd, antwoord kwijt), of null.
 * `kost[naam]`: vertraging per aanroep (ms). `uitkomsten`: per verzending de uitkomst (of een functie van de rij);
 * standaard verzonden. 'opnieuw' komt meteen weer in de wachtrij (het slechtste geval voor herhalen in één aanroep).
 */
function model({ meldingen = 0, ttl = 600, fouten = {}, kost = {}, verstuurKost = 0, uitkomsten = [] } = {}) {
  const t = { nu: 0, rijen: new Map(), verstuurd: [], aanroepen: [], logs: [], tokens: 0 };
  for (let i = 0; i < meldingen; i++) t.rijen.set('m' + i, { status: 'wacht', pogingen: 0, token: null, claim_tot: null, volgorde: i, uitkomst: null, code: null, ttl_s: ttl });
  const termijn = () => {
    for (const r of t.rijen.values()) if (r.status === 'geclaimd' && r.claim_tot < t.nu) { r.status = 'verlopen-claim'; r.claim_tot = null; }
  };
  const db = {
    meldingen_pak: a => {
      termijn();
      const eigen = [...t.rijen.entries()].filter(([, r]) => r.token === a.p_token && r.status === 'geclaimd' && r.claim_tot > t.nu);
      const kies = eigen.length ? eigen : [...t.rijen.entries()].filter(([, r]) => r.status === 'wacht').sort((x, y) => x[1].volgorde - y[1].volgorde).slice(0, a.p_max);
      if (!eigen.length) for (const [, r] of kies) Object.assign(r, { status: 'geclaimd', claim_tot: t.nu + CLAIM_MS, pogingen: r.pogingen + 1, token: a.p_token });
      return kies.map(([id, r]) => ({ id, endpoint: 'https://fcm.googleapis.com/fcm/send/' + id, p256dh: 'p', auth: 'a',
        payload: { title: 'Thuisplanner', body: 'geheim-' + id, url: '#/vandaag', tag: 's2:bundel:2026-12-17', ts: 1 }, ttl_s: r.ttl_s, urgentie: 'normal' }));
    },
    meldingen_los: a => {
      let n = 0;
      for (const [id, r] of t.rijen) if (r.token === a.p_token && r.status === 'geclaimd' && r.claim_tot > t.nu && (!a.p_ids || a.p_ids.includes(id))) {
        Object.assign(r, { status: 'wacht', pogingen: Math.max(r.pogingen - 1, 0), claim_tot: null, token: null }); n++;
      }
      return n;
    },
    meldingen_klaar: a => {
      const r = t.rijen.get(a.p_id);
      if (!r || r.token !== a.p_token || r.status !== 'geclaimd') return false;
      Object.assign(r, { status: a.p_uitkomst === 'opnieuw' && r.pogingen < 3 ? 'wacht' : a.p_uitkomst, uitkomst: a.p_uitkomst, code: a.p_code, claim_tot: null, token: null });
      return true;
    },
  };
  const o = {
    nu: () => t.nu, wacht: async ms => { t.nu += ms; }, log: g => t.logs.push(g),
    nieuweId: () => 'token-' + (++t.tokens),
    rpc: async (naam, args, opties = {}) => {
      const limiet = opties.tijdslimietMs ?? Infinity;
      const a = { naam, args, start: t.nu, limiet };
      t.aanroepen.push(a);
      const f = (fouten[naam] ?? []).shift() ?? null;
      if (f === 'voor') { a.eind = t.nu; throw new RpcFout(naam, 502, null); }
      const k = kost[naam] ?? 0;
      if (k > limiet) { t.nu += limiet; db[naam](args); a.eind = t.nu; throw new RpcFout(naam, null, null); }
      t.nu += k;
      const uit = db[naam](args);
      a.eind = t.nu;
      if (f === 'na') throw new RpcFout(naam, 503, null);
      return uit;
    },
    verstuur: async (r, ttlS) => {
      const rij = t.rijen.get(r.id);
      const begin = t.nu;
      t.nu += verstuurKost;
      const u = uitkomsten.length ? uitkomsten.shift() : { uitkomst: 'verzonden', code: '201' };
      const v = typeof u === 'function' ? u(r) : u;
      t.verstuurd.push({ id: r.id, begin, eind: t.nu, ttlS, claimTot: rij.claim_tot, status: rij.status, uitkomst: v.uitkomst });
      return v;
    },
  };
  const standen = () => Object.fromEntries([...t.rijen].map(([id, r]) => [id, r.status]));
  return { o, t, standen };
}
const nooitNaClaim = t => { for (const v of t.verstuurd) assert.ok(v.status === 'geclaimd' && v.eind <= v.claimTot, `${v.id} buiten de claim verstuurd`); };

test('gewoon: alles in porties gepakt, verstuurd en vastgelegd met token, uitkomst en code', async () => {
  const { o, t, standen } = model({ meldingen: BATCH + 3 });
  const telling = await meldingronde(o);
  assert.equal(telling.verzonden, BATCH + 3);
  assert.ok(Object.values(standen()).every(s => s === 'verzonden'));
  const klaar = t.aanroepen.filter(a => a.naam === 'meldingen_klaar');
  assert.equal(klaar.length, BATCH + 3);
  assert.deepEqual(Object.keys(klaar[0].args).sort(), ['p_code', 'p_id', 'p_token', 'p_uitkomst']);
  assert.equal(klaar[0].args.p_code, '201');
  const pak = t.aanroepen.filter(a => a.naam === 'meldingen_pak');
  assert.equal(pak.length, 3, 'twee porties en een lege');
  assert.ok(pak.every(a => a.args.p_max === BATCH && a.args.p_max <= 200));
  assert.notEqual(pak[0].args.p_token, pak[1].args.p_token, 'elke portie een eigen token');
  nooitNaClaim(t);
});

test('elke uitkomst gaat ongewijzigd naar meldingen_klaar: verzonden, verlopen, geweigerd, opnieuw', async () => {
  const { o, t } = model({ meldingen: 4, uitkomsten: [
    { uitkomst: 'verzonden', code: '201' }, { uitkomst: 'verlopen', code: '410' }, { uitkomst: 'geweigerd', code: '403' }, { uitkomst: 'opnieuw', code: '429' }] });
  const telling = await meldingronde(o);
  assert.deepEqual(t.aanroepen.filter(a => a.naam === 'meldingen_klaar').map(a => [a.args.p_uitkomst, a.args.p_code]),
    [['verzonden', '201'], ['verlopen', '410'], ['geweigerd', '403'], ['opnieuw', '429']]);
  assert.equal(telling.verzonden + telling.verlopen + telling.geweigerd + telling.opnieuw, 4);
});

test('opnieuw (429/5xx) wordt in dezelfde aanroep niet meteen nog eens verstuurd: terug, voor de volgende ronde', async () => {
  const { o, t, standen } = model({ meldingen: 1, uitkomsten: Array(5).fill({ uitkomst: 'opnieuw', code: '503' }) });
  const telling = await meldingronde(o);
  assert.equal(t.verstuurd.length, 1, 'één verzending per aanroep');
  assert.equal(telling.opnieuw, 1);
  assert.equal(standen().m0, 'wacht', 'weer in de wachtrij, niet geclaimd');
  assert.ok(t.logs.some(l => l.uitkomst === 'al behandeld'));
});

test('onzeker: hoogstens één keer herhaald; daarna de uitkomst van de herhaling', async () => {
  const a = model({ meldingen: 1, uitkomsten: [{ uitkomst: 'onzeker', code: 'TIJD' }, { uitkomst: 'verzonden', code: '201' }] });
  const ta = await meldingronde(a.o);
  assert.equal(a.t.verstuurd.length, 2);
  assert.deepEqual([ta.verzonden, ta.onzeker, ta.herhaald], [1, 0, 1]);
  assert.equal(a.t.rijen.get('m0').code, '201');

  const b = model({ meldingen: 1, uitkomsten: Array(5).fill({ uitkomst: 'onzeker', code: 'TIJD' }) });
  const tb = await meldingronde(b.o);
  assert.equal(b.t.verstuurd.length, 2, 'nooit een derde verzending');
  assert.deepEqual([tb.onzeker, tb.herhaald], [1, 1]);
  assert.equal(b.standen().m0, 'onzeker');
  nooitNaClaim(b.t);
});

test('onzeker, dan opnieuw (503 of geen verbinding): blijft onzeker; nooit een derde verzending, ook niet later', async () => {
  for (const tweede of [{ uitkomst: 'opnieuw', code: '503' }, { uitkomst: 'opnieuw', code: 'NET' }]) {
    const { o, t, standen } = model({ meldingen: 1, uitkomsten: [{ uitkomst: 'onzeker', code: 'TIJD' }, tweede, ...Array(5).fill({ uitkomst: 'verzonden', code: '201' })] });
    const telling = await meldingronde(o);
    assert.deepEqual([telling.onzeker, telling.opnieuw, telling.herhaald], [1, 0, 1], tweede.code);
    assert.deepEqual(t.aanroepen.filter(a => a.naam === 'meldingen_klaar').map(a => [a.args.p_uitkomst, a.args.p_code]), [['onzeker', tweede.code]]);
    assert.equal(standen().m0, 'onzeker', 'niet terug in de wachtrij');
    await meldingronde(o);                                        // volgende ronde: niets meer te versturen
    assert.equal(t.verstuurd.length, 2, 'nooit een derde verzending');
  }
});

test('onzeker zonder ruimte: geen herhaling als de TTL op is of de claim het niet meer toelaat', async () => {
  // TTL van 3 s en een verzending die 2,5 s duurt: daarna is de TTL op.
  const a = model({ meldingen: 1, ttl: 3, verstuurKost: 2_500, uitkomsten: Array(3).fill({ uitkomst: 'onzeker', code: 'TIJD' }) });
  await meldingronde(a.o);
  assert.equal(a.t.verstuurd.length, 1);
  // Claim: de eerste verzending duurt zo lang dat er geen PUSH_MS + VASTLEG_MS meer over is.
  const lang = CLAIM_MS - MARGE_MS - PUSH_MS - VASTLEG_MS + 1;
  const b = model({ meldingen: 1, ttl: 900, verstuurKost: lang, uitkomsten: Array(3).fill({ uitkomst: 'onzeker', code: 'TIJD' }) });
  await meldingronde(b.o);
  assert.equal(b.t.verstuurd.length, 1);
  assert.equal(b.standen().m0, 'onzeker');
});

test('TTL: de resterende geldigheid, min de verstreken tijd, hoogstens 15 minuten; op = niets versturen (opnieuw, TTL)', async () => {
  const a = model({ meldingen: 1, ttl: 3600 });
  await meldingronde(a.o);
  assert.equal(a.t.verstuurd[0].ttlS, 900);
  // Een trage pak (4 s) gaat van de TTL af.
  const b = model({ meldingen: 1, ttl: 120, kost: { meldingen_pak: 4_000 } });
  await meldingronde(b.o);
  assert.equal(b.t.verstuurd[0].ttlS, 116);
  // Geldigheid op: geen verzending, wel vastgelegd, zodat de database 'gemist' zet.
  for (const ttl of [0, -30, 1]) {
    const c = model({ meldingen: 1, ttl, kost: { meldingen_pak: 1_000 } });
    const telling = await meldingronde(c.o);
    assert.equal(c.t.verstuurd.length, 0, `ttl ${ttl}`);
    assert.equal(telling.opnieuw, 1);
    assert.deepEqual([c.t.rijen.get('m0').uitkomst, c.t.rijen.get('m0').code], ['opnieuw', 'TTL']);
  }
});

test('claim te kort: wat niet meer veilig weg kan, gaat terug (telt niet als poging); nooit verstuurd buiten de claim', async () => {
  const per = 2 * PUSH_MS;  // elke verzending zo lang dat na een paar de claim op is
  const { o, t, standen } = model({ meldingen: BATCH, verstuurKost: per });
  const telling = await meldingronde(o);
  nooitNaClaim(t);
  assert.ok(telling.verzonden > 0 && telling.verzonden < BATCH);
  assert.equal(telling.terug, BATCH - telling.verzonden);
  const s = Object.values(standen());
  assert.equal(s.filter(x => x === 'wacht').length, BATCH - telling.verzonden);
  for (const r of t.rijen.values()) if (r.status === 'wacht') assert.equal(r.pogingen, 0, 'teruggeven telt niet als poging');
  assert.ok(t.logs.some(l => l.uitkomst === 'claim te kort'));
});

test('pak geeft geen antwoord (uitgevoerd, antwoord kwijt): opnieuw pakken met hetzelfde token geeft dezelfde claim', async () => {
  const { o, t, standen } = model({ meldingen: 3, fouten: { meldingen_pak: ['na'] } });
  const telling = await meldingronde(o);
  const pak = t.aanroepen.filter(a => a.naam === 'meldingen_pak');
  assert.equal(pak[0].args.p_token, pak[1].args.p_token, 'herhaling met hetzelfde token');
  assert.equal(telling.verzonden, 3);
  assert.equal(t.verstuurd.length, 3, 'niets dubbel');
  assert.ok(Object.values(standen()).every(s => s === 'verzonden'));
});

test('pak faalt blijvend: alles van dit token terug (los met null), de fout gaat door', async () => {
  const { o, t, standen } = model({ meldingen: 3, fouten: { meldingen_pak: ['na', ...Array(10).fill('voor')] } });
  await assert.rejects(meldingronde(o), e => e instanceof RpcFout && e.naam === 'meldingen_pak');
  const los = t.aanroepen.filter(a => a.naam === 'meldingen_los');
  assert.equal(los.length, 1);
  assert.equal(los[0].args.p_ids, null);
  assert.ok(Object.values(standen()).every(s => s === 'wacht'));
  assert.equal(t.verstuurd.length, 0);
});

test('klaar faalt blijvend: de verstuurde melding blijft geclaimd (database beslist), de rest gaat terug', async () => {
  const { o, t, standen } = model({ meldingen: 3, fouten: { meldingen_klaar: Array(10).fill('voor') } });
  await assert.rejects(meldingronde(o), e => e instanceof RpcFout && e.naam === 'meldingen_klaar');
  assert.equal(t.verstuurd.length, 1);
  assert.deepEqual(standen(), { m0: 'geclaimd', m1: 'wacht', m2: 'wacht' });
});

test('klaar zegt false (claim niet meer van dit token): geteld als niet vastgelegd, de ronde gaat door', async () => {
  const { o } = model({ meldingen: 2 });
  const rpc = o.rpc;
  let eerst = true;
  o.rpc = async (naam, args, opties) => {
    if (naam === 'meldingen_klaar' && eerst) { eerst = false; await rpc(naam, args, opties); return false; }
    return rpc(naam, args, opties);
  };
  const telling = await meldingronde(o);
  assert.equal(telling.niet_vastgelegd, 1);
  assert.equal(telling.verzonden, 2);
});

test('logregels en foutcodes: alleen codes en aantallen, nooit een titel, tekst of endpoint', async () => {
  const { o, t } = model({ meldingen: BATCH + 2, verstuurKost: 2 * PUSH_MS, uitkomsten: [{ uitkomst: 'onzeker', code: 'TIJD' }] });
  const telling = await meldingronde(o);
  const alles = JSON.stringify([t.logs, telling]);
  assert.ok(t.logs.length > 0);
  assert.doesNotMatch(alles, /geheim-|fcm\.googleapis|Thuisplanner|#\//);
  for (const l of t.logs) for (const w of Object.values(l)) assert.ok(w === null || typeof w === 'number' || typeof w === 'boolean' || /^[a-z_ A-Z0-9]{0,40}$/.test(w), JSON.stringify(l));
  assert.deepEqual(foutCodes(new RpcFout('meldingen_pak', 503, 'PGRST')), { fout: 'meldingen_pak', status: 503, code: 'PGRST' });
  assert.deepEqual(foutCodes(new TypeError('https://fcm.googleapis.com/fcm/send/geheim')), { fout: 'TypeError' });
  assert.deepEqual(foutCodes({ name: 'https://evil' }), { fout: 'onbekend' });
});
