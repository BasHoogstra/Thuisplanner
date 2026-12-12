// Pushmeldingen fase 1, spoor 1b: de Edge Function stuur-meldingen zelf (functions/stuur-meldingen/index.ts), in Node
// met een nagebootste Deno-omgeving (Deno.env en Deno.serve). Zonder stack: de werk-RPC's van contract §4 draaien op een
// kleine server op 127.0.0.1 (tot spoor 1a klaar is), en de pushdienst is een nep-pushdienst achter de lokale testvlag
// (PUSH_TESTDIENST_URL). Het VAPID-paar wordt hier gemaakt; het echte paar komt nergens in voor.
//   node --experimental-strip-types --test tests/functies/stuur-meldingen-functie.test.mjs
import assert from 'node:assert/strict';
import { createECDH, webcrypto } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const b64u = b => Buffer.from(b).toString('base64url');
const privaat32 = e => { const d = e.getPrivateKey(); return d.length === 32 ? d : Buffer.concat([Buffer.alloc(32 - d.length), d]); };
const GEHEIM = 'w'.repeat(40);
const TITEL = 'Tandarts-Merkteken-7Q';

async function luister(behandel) {
  const server = createServer(behandel);
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { server, basis: `http://127.0.0.1:${server.address().port}`, dicht: () => new Promise(ok => { server.closeAllConnections(); server.close(() => ok()); }) };
}
const leesBody = async req => { const d = []; for await (const x of req) d.push(x); return Buffer.concat(d); };

// De nep-pushdienst: telt verzoeken per pad en antwoordt per pad met een vaste status.
const push = { ontvangen: [], status: {} };
// De nagebootste RPC's: een wachtrij in het geheugen (pak/klaar/los zoals contract §4).
const db = { rijen: [], klaar: [], los: [], aanroepen: [], fout: null };

let pushdienst, rest, handler;
const env = {};
const logs = [];
const origLog = console.log;

before(async () => {
  pushdienst = await luister(async (req, res) => {
    await leesBody(req);
    push.ontvangen.push({ pad: req.url, ttl: req.headers.ttl, urgency: req.headers.urgency });
    res.writeHead(push.status[req.url] ?? 201);
    res.end();
  });
  rest = await luister(async (req, res) => {
    const naam = req.url.replace('/rest/v1/rpc/', '');
    const args = JSON.parse((await leesBody(req)).toString() || '{}');
    db.aanroepen.push({ naam, sleutel: req.headers.authorization, args });
    if (db.fout) { res.writeHead(db.fout, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: 'PGRST202', message: `geheim-${TITEL}` })); return; }
    let uit = null;
    if (naam === 'meldingen_pak') {
      uit = db.rijen.filter(r => !r.token || r.token === args.p_token).slice(0, args.p_max);
      for (const r of uit) r.token = args.p_token;
      db.rijen = db.rijen.filter(r => !uit.includes(r));
      uit = uit.map(({ token, ...r }) => r);
    } else if (naam === 'meldingen_klaar') { db.klaar.push(args); uit = true; }
    else if (naam === 'meldingen_los') { db.los.push(args); uit = 0; }
    else { res.writeHead(404); res.end('{}'); return; }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(uit));
  });
  const vapid = createECDH('prime256v1');
  vapid.generateKeys();
  Object.assign(env, {
    WACHTRIJ_GEHEIM: GEHEIM, SUPABASE_URL: rest.basis, SUPABASE_SERVICE_ROLE_KEY: 'service-rol-test',
    VAPID_PUBLIC_KEY: b64u(vapid.getPublicKey()), VAPID_PRIVATE_KEY: b64u(privaat32(vapid)), VAPID_SUBJECT: 'mailto:test@voorbeeld.invalid',
    PUSH_TESTDIENST_URL: pushdienst.basis,
  });
  globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } };
  console.log = (...a) => { logs.push(a.join(' ')); };
  await import('../../functions/stuur-meldingen/index.ts');
  assert.equal(typeof handler, 'function');
});
after(async () => {
  console.log = origLog;
  delete globalThis.Deno;
  await pushdienst.dicht();
  await rest.dicht();
});

function abonnement(pad) {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  return { endpoint: `${pushdienst.basis}${pad}`, p256dh: b64u(ua.getPublicKey()), auth: b64u(webcrypto.getRandomValues(new Uint8Array(16))) };
}
const rij = (id, pad, extra = {}) => ({ id, ...abonnement(pad), ttl_s: 600, urgentie: 'normal',
  payload: { title: TITEL, body: `${TITEL} om 15:30`, url: `#/agenda/${id}/2026-12-17`, tag: `s1:${id}:2026-12-17`, ts: 1765981800000 }, ...extra });
const aanroep = (headers = {}, method = 'POST') => handler(new Request('http://functie.test/functions/v1/stuur-meldingen', { method, headers, body: method === 'POST' ? '{}' : undefined }));
const leeg = () => { db.rijen = []; db.klaar = []; db.los = []; db.aanroepen = []; db.fout = null; push.ontvangen = []; push.status = {}; logs.length = 0; };

test('zonder het juiste geheim: 401, en er gebeurt niets (geen RPC, geen push)', async () => {
  leeg();
  db.rijen = [rij('a1', '/p/a1')];
  for (const h of [{}, { 'x-thuisplanner-wachtrij': '' }, { 'x-thuisplanner-wachtrij': GEHEIM.slice(1) }, { 'x-thuisplanner-wachtrij': GEHEIM + 'x' },
    { 'x-thuisplanner-wachtrij': 'v'.repeat(40) }, { authorization: `Bearer ${GEHEIM}` }]) {
    const r = await aanroep(h);
    assert.equal(r.status, 401, JSON.stringify(h));
    assert.deepEqual(await r.json(), {});
  }
  assert.equal((await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM }, 'GET')).status, 405);
  assert.equal(db.aanroepen.length, 0);
  assert.equal(push.ontvangen.length, 0);
});

test('zonder wachtrijgeheim in de omgeving of met een te kort geheim: weigeren (fail-closed)', async () => {
  leeg();
  const oud = env.WACHTRIJ_GEHEIM;
  try {
    delete env.WACHTRIJ_GEHEIM;
    assert.equal((await aanroep({ 'x-thuisplanner-wachtrij': oud })).status, 503);
    env.WACHTRIJ_GEHEIM = 'kort';
    assert.equal((await aanroep({ 'x-thuisplanner-wachtrij': 'kort' })).status, 401);
  } finally { env.WACHTRIJ_GEHEIM = oud; }
  assert.equal(db.aanroepen.length, 0);
});

test('met het geheim: pakken, versturen via de nep-pushdienst en per melding de uitkomst volgens contract §4', async () => {
  leeg();
  push.status = { '/p/weg': 410, '/p/oud': 404, '/p/fout': 400, '/p/vapid': 403, '/p/druk': 429, '/p/stuk': 503 };
  db.rijen = [rij('m1', '/p/goed', { urgentie: 'high', ttl_s: 3600 }), rij('m2', '/p/weg'), rij('m3', '/p/oud'), rij('m4', '/p/fout'), rij('m5', '/p/vapid'),
    rij('m6', '/p/druk'), rij('m7', '/p/stuk'), rij('m8', '/p/goed', { endpoint: 'https://voorbeeld.nl/push/m8' }), rij('m9', '/p/goed', { ttl_s: 0 })];
  const r = await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  assert.equal(r.status, 200);
  const per = Object.fromEntries(db.klaar.map(k => [k.p_id, [k.p_uitkomst, k.p_code]]));
  assert.deepEqual(per, {
    m1: ['verzonden', '201'], m2: ['verlopen', '410'], m3: ['verlopen', '404'], m4: ['geweigerd', '400'], m5: ['geweigerd', '403'],
    m6: ['opnieuw', '429'], m7: ['opnieuw', '503'], m8: ['geweigerd', 'ENDPOINT'], m9: ['opnieuw', 'TTL'],
  });
  assert.ok(db.klaar.every(k => k.p_token === db.klaar[0].p_token && /^[0-9a-f-]{36}$/.test(k.p_token)));
  // m8 (buiten de lijst) en m9 (TTL op) gaan niet weg; de rest wel, met TTL en Urgency.
  assert.equal(push.ontvangen.length, 7);
  const goed = push.ontvangen.find(p => p.pad === '/p/goed');
  assert.deepEqual([goed.ttl, goed.urgency], ['900', 'high']);
  assert.ok(Number(push.ontvangen.find(p => p.pad === '/p/weg').ttl) <= 600);
  // De service-rol alleen naar de eigen database.
  assert.ok(db.aanroepen.every(a => a.sleutel === 'Bearer service-rol-test'));
});

test('logregels: alleen codes en aantallen; nooit een titel, tekst, endpoint, sleutel of item-id', async () => {
  leeg();
  push.status = { '/p/x': 500 };
  const r1 = rij('3f2a9c1e-0000-4000-8000-00000000abcd', '/p/x'), r2 = rij('3f2a9c1e-0000-4000-8000-00000000abce', '/p/y', { endpoint: 'https://evil.voorbeeld.nl/geheim-endpoint' });
  db.rijen = [r1, r2];
  await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  assert.ok(logs.length >= 1);
  const alles = logs.join('\n');
  for (const verboden of [TITEL, r1.endpoint, r2.endpoint, '/p/x', 'evil.voorbeeld', r1.p256dh, r1.auth, r1.id, r2.id, env.VAPID_PRIVATE_KEY, GEHEIM, '#/agenda'])
    assert.ok(!alles.includes(verboden), `logregel bevat ${verboden.slice(0, 20)}`);
  for (const regel of logs) {
    const l = JSON.parse(regel);
    assert.equal(l.functie, 'stuur-meldingen');
    for (const [k, w] of Object.entries(l)) assert.ok(w === null || typeof w === 'number' || typeof w === 'boolean' || /^[a-z_ A-Z0-9-]{0,40}$/.test(w), `${k}: ${w}`);
  }
  const slot = JSON.parse(logs.at(-1));
  assert.equal(slot.opnieuw, 1);
  assert.equal(slot.geweigerd, 1);
  assert.equal(slot.testdienst, true);
});

test('een storing (de database weigert pak): alles van dit token terug, één logregel met alleen codes, geen bericht', async () => {
  leeg();
  db.fout = 400;
  const r = await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  assert.equal(r.status, 200);
  assert.deepEqual(db.aanroepen.map(a => a.naam), ['meldingen_pak', 'meldingen_los']);
  assert.equal(db.aanroepen[1].args.p_ids, null);
  assert.equal(db.aanroepen[1].args.p_token, db.aanroepen[0].args.p_token);
  assert.deepEqual(JSON.parse(logs.at(-1)), { functie: 'stuur-meldingen', uitkomst: 'storing', fout: 'meldingen_pak', status: 400, code: 'PGRST202' });
  assert.ok(!logs.join('').includes(TITEL));
});

test('zonder geldig VAPID-paar: niets pakken, één logregel met een code', async () => {
  leeg();
  db.rijen = [rij('v1', '/p/v1')];
  const oud = env.VAPID_PRIVATE_KEY;
  const ander = createECDH('prime256v1');
  ander.generateKeys();
  try {
    env.VAPID_PRIVATE_KEY = b64u(privaat32(ander));               // hoort niet bij de publieke sleutel
    await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
    delete env.VAPID_PRIVATE_KEY;
    await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  } finally { env.VAPID_PRIVATE_KEY = oud; }
  assert.equal(db.aanroepen.length, 0);
  assert.equal(push.ontvangen.length, 0);
  assert.deepEqual(logs.map(l => JSON.parse(l)), [
    { functie: 'stuur-meldingen', uitkomst: 'geen vapid', code: 'VAPID_PAAR' },
    { functie: 'stuur-meldingen', uitkomst: 'geen vapid', code: 'ONTBREEKT' },
  ]);
  assert.ok(!logs.join('').includes(b64u(privaat32(ander))));
});

test('zonder testvlag (of online) is de nep-pushdienst een gewoon endpoint buiten de lijst: geweigerd, niets verstuurd', async () => {
  leeg();
  db.rijen = [rij('t1', '/p/t1')];
  const oud = env.PUSH_TESTDIENST_URL;
  try {
    delete env.PUSH_TESTDIENST_URL;
    await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  } finally { env.PUSH_TESTDIENST_URL = oud; }
  assert.deepEqual(db.klaar.map(k => [k.p_id, k.p_uitkomst, k.p_code]), [['t1', 'geweigerd', 'ENDPOINT']]);
  assert.equal(push.ontvangen.length, 0);
  assert.equal(JSON.parse(logs.at(-1)).testdienst, false);
});

test('het VAPID-token wordt over aanroepen heen hergebruikt per pushdienst-origin', async () => {
  leeg();
  db.rijen = [rij('h1', '/p/h1')];
  await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  const eerst = JSON.parse(logs.at(-1)).tokens;
  db.rijen = [rij('h2', '/p/h2')];
  await aanroep({ 'x-thuisplanner-wachtrij': GEHEIM });
  assert.equal(JSON.parse(logs.at(-1)).tokens, eerst, 'geen nieuw token voor dezelfde origin');
  assert.ok(eerst >= 1);
});
