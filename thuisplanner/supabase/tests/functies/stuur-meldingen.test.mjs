// Pushmeldingen fase 1, spoor 1b: de bouwstenen van stuur-meldingen (functions/_gedeeld/webpush.ts). Zonder stack en
// zonder netwerk naar buiten: versleuteling en VAPID met een testpaar dat hier wordt gemaakt (nooit het echte paar), de
// lijst met toegelaten endpoints, de testvlag, en een nep-pushdienst op 127.0.0.1 die echt ontsleutelt.
//   node --experimental-strip-types --test tests/functies/stuur-meldingen.test.mjs
import assert from 'node:assert/strict';
import { createECDH, webcrypto } from 'node:crypto';
import { createServer } from 'node:http';
import { test } from 'node:test';

const W = await import('../../functions/_gedeeld/webpush.ts');
// De referentie van de pushproef (node:crypto, PR P0): dezelfde bytes bij hetzelfde zout en dezelfde afzender.
const stuur = await import('../../../app/scripts/pushproef-stuur.mjs');

const subtle = webcrypto.subtle;
const b64u = b => Buffer.from(b).toString('base64url');
const privaat32 = e => { const d = e.getPrivateKey(); return d.length === 32 ? d : Buffer.concat([Buffer.alloc(32 - d.length), d]); };

/** Een toestel: een eigen sleutelpaar en auth-geheim, zoals de browser dat bij subscribe() maakt. */
function toestel(endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  const auth = Buffer.from(webcrypto.getRandomValues(new Uint8Array(16)));
  return { ua, auth, abonnement: { endpoint, p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) } };
}
/** Een VAPID-testpaar, hier gemaakt. */
function testpaar() {
  const e = createECDH('prime256v1');
  e.generateKeys();
  return { publiek: b64u(e.getPublicKey()), privaat: b64u(privaat32(e)) };
}
const vapid = async (onderwerp = 'mailto:test@voorbeeld.invalid') => { const p = testpaar(); return W.vapidSleutels(p.publiek, p.privaat, onderwerp); };

/** Onafhankelijke ontsleuteling met WebCrypto (RFC 8291), zoals de browser het doet (zelfde als app/tests/pwa.test.ts). */
async function ontsleutel(body, ua, auth) {
  body = Buffer.from(body);
  const zout = body.subarray(0, 16);
  const rs = body.readUInt32BE(16);
  const idlen = body[20];
  const asPubliek = body.subarray(21, 21 + idlen);
  const versleuteld = body.subarray(21 + idlen);
  assert.equal(rs, 4096);
  assert.equal(idlen, 65);
  const uaPub = ua.getPublicKey();
  const jwk = { kty: 'EC', crv: 'P-256', d: b64u(privaat32(ua)), x: b64u(uaPub.subarray(1, 33)), y: b64u(uaPub.subarray(33)) };
  const priv = await subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  const pub = await subtle.importKey('raw', asPubliek, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const gedeeld = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
  const hkdf = async (ikm, salt, info, lengte) => {
    const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
    return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, lengte * 8));
  };
  const enc = s => new TextEncoder().encode(s);
  const ikm = await hkdf(gedeeld, auth, Buffer.concat([enc('WebPush: info\0'), uaPub, asPubliek]), 32);
  const cek = await hkdf(ikm, zout, enc('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(ikm, zout, enc('Content-Encoding: nonce\0'), 12);
  const sleutel = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const tekst = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, sleutel, versleuteld));
  assert.equal(tekst[tekst.length - 1], 0x02);
  return new TextDecoder().decode(tekst.subarray(0, -1));
}

const PAYLOAD = { title: 'Thuisplanner', body: 'Afspraak om 15:30', url: '#/agenda/11111111-1111-4111-8111-111111111111/2026-12-17', tag: 's1:11111111-1111-4111-8111-111111111111:2026-12-17', ts: 1765981800000 };

test('versleutelen en ontsleutelen rond: het toestel leest de inhoud met zijn eigen sleutel (aes128gcm, RFC 8291)', async () => {
  const t = toestel();
  const inhoud = JSON.stringify(PAYLOAD);
  const body = await W.versleutel(inhoud, t.abonnement.p256dh, t.abonnement.auth);
  assert.deepEqual(JSON.parse(await ontsleutel(body, t.ua, t.auth)), PAYLOAD);
  // Elk bericht een eigen zout en een eigen afzendersleutel.
  const tweede = await W.versleutel(inhoud, t.abonnement.p256dh, t.abonnement.auth);
  assert.notDeepEqual(Buffer.from(tweede.subarray(0, 86)), Buffer.from(body.subarray(0, 86)));
  // Een ander toestel kan het niet lezen.
  const ander = toestel();
  await assert.rejects(ontsleutel(body, ander.ua, ander.auth));
});

test('dezelfde bytes als de referentie van de pushproef (node:crypto) bij hetzelfde zout en dezelfde afzender', async () => {
  const t = toestel();
  const afzenderNode = createECDH('prime256v1');
  afzenderNode.generateKeys();
  const pub = afzenderNode.getPublicKey();
  const jwk = { kty: 'EC', crv: 'P-256', d: b64u(privaat32(afzenderNode)), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) };
  const afzender = {
    privateKey: await subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']),
    publicKey: await subtle.importKey('raw', pub, { name: 'ECDH', namedCurve: 'P-256' }, true, []),
  };
  const zout = webcrypto.getRandomValues(new Uint8Array(16));
  const inhoud = JSON.stringify(PAYLOAD);
  const referentie = stuur.versleutel(inhoud, { p256dh: Buffer.from(t.abonnement.p256dh, 'base64url'), auth: t.auth }, { zout: Buffer.from(zout), afzender: afzenderNode });
  const nieuw = await W.versleutel(inhoud, t.abonnement.p256dh, t.abonnement.auth, { zout, afzender });
  assert.deepEqual(Buffer.from(nieuw), referentie);
});

test('versleutelen weigert een ongeldige toestelsleutel of een te grote inhoud, met alleen een code', async () => {
  const t = toestel();
  const code = c => e => e instanceof W.PushFout && e.code === c && !e.message.includes(t.abonnement.p256dh);
  await assert.rejects(W.versleutel('x', t.abonnement.p256dh.slice(0, 20), t.abonnement.auth), code('P256DH'));
  await assert.rejects(W.versleutel('x', t.abonnement.p256dh, b64u(Buffer.alloc(8))), code('AUTH'));
  await assert.rejects(W.versleutel('x', 'niet+base64', t.abonnement.auth), code('P256DH'));
  await assert.rejects(W.versleutel('x'.repeat(W.MAX_INHOUD + 1), t.abonnement.p256dh, t.abonnement.auth), code('GROOT'));
});

test('VAPID: een ES256-handtekening van het testpaar, voor de origin van de pushdienst, 12 uur geldig', async () => {
  const v = await vapid();
  const nu = Date.UTC(2026, 11, 17, 12);
  const { kop, exp } = await W.vapidKop('https://web.push.apple.com/QGuQyavXutnMH', v, nu);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(kop);
  assert.ok(m);
  assert.equal(m[4], v.publiek);
  assert.deepEqual(JSON.parse(Buffer.from(m[1], 'base64url').toString()), { typ: 'JWT', alg: 'ES256' });
  assert.deepEqual(JSON.parse(Buffer.from(m[2], 'base64url').toString()), { aud: 'https://web.push.apple.com', exp: nu / 1000 + 12 * 3600, sub: 'mailto:test@voorbeeld.invalid' });
  assert.equal(exp, nu / 1000 + 12 * 3600);
  const pub = await subtle.importKey('raw', Buffer.from(v.publiek, 'base64url'), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.equal(await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(m[3], 'base64url'), Buffer.from(`${m[1]}.${m[2]}`)), true);
});

test('VAPID: sleutels die niet bij elkaar horen, een ongeldig onderwerp of een kapotte sleutel: geweigerd, met alleen een code', async () => {
  const a = testpaar(), b = testpaar();
  const code = c => e => e instanceof W.PushFout && e.code === c && !e.message.includes(a.privaat);
  await assert.rejects(W.vapidSleutels(a.publiek, b.privaat, 'mailto:x@y.invalid'), code('VAPID_PAAR'));
  await assert.rejects(W.vapidSleutels(a.publiek, a.privaat, 'x@y.invalid'), code('VAPID_SUBJECT'));
  await assert.rejects(W.vapidSleutels(a.publiek, b64u(Buffer.alloc(33, 1)), 'mailto:x@y.invalid'), code('VAPID_PRIVATE'));
  await assert.rejects(W.vapidSleutels(a.publiek, 'geen+base64', 'mailto:x@y.invalid'), code('VAPID_PRIVATE'));
  await assert.rejects(W.vapidSleutels(a.publiek.slice(1), a.privaat, 'mailto:x@y.invalid'), code('VAPID_PUBLIC'));
  // Een sleutel zonder voorloopnul (31 bytes) is dezelfde sleutel.
  let e;
  do { e = createECDH('prime256v1'); e.generateKeys(); } while (privaat32(e)[0] !== 0);
  await W.vapidSleutels(b64u(e.getPublicKey()), b64u(privaat32(e).subarray(1)), 'https://mijnthuisplanner.nl');
});

test('VAPID-token: per pushdienst-origin hergebruikt, vernieuwd als er minder dan een uur van de 12 uur over is', async () => {
  const buffer = new W.VapidBuffer(await vapid());
  const nu = Date.UTC(2026, 11, 17, 8);
  const apple1 = await buffer.kop('https://web.push.apple.com/a', nu);
  assert.equal(await buffer.kop('https://web.push.apple.com/b', nu + 10 * 3600_000), apple1, 'zelfde origin, na 10 uur: hetzelfde token');
  const fcm = await buffer.kop('https://fcm.googleapis.com/fcm/send/x', nu);
  assert.notEqual(fcm, apple1, 'een andere origin: een eigen token');
  assert.equal(buffer.aangemaakt, 2);
  const apple2 = await buffer.kop('https://web.push.apple.com/a', nu + 11 * 3600_000 + 1000);
  assert.notEqual(apple2, apple1, 'na 11 uur: een nieuw token');
  assert.equal(buffer.aangemaakt, 3);
});

test('toegelaten endpoints: alleen https naar Apple, Google, Mozilla of Microsoft; al het andere geweigerd', () => {
  for (const goed of ['https://web.push.apple.com/QGuQ', 'https://api.push.apple.com/3/device/x', 'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/gAAA', 'https://wns2-db5p.notify.windows.com/w/?token=AwYA']) assert.equal(W.endpointToegestaan(goed), true, goed);
  for (const fout of ['https://voorbeeld.nl/push', 'http://fcm.googleapis.com/fcm/send/x', 'https://fcm.googleapis.com:8443/fcm/send/x',
    'https://fcm.googleapis.com.evil.nl/x', 'https://evilfcm.googleapis.com/x', 'https://push.apple.com/x', 'https://web.push.apple.com.evil.nl/x',
    'https://evil.nl/web.push.apple.com', 'https://user:pw@fcm.googleapis.com/x', 'https://notify.windows.com/x', 'https://169.254.169.254/latest',
    'http://127.0.0.1:54321/push', 'http://localhost:9999/push', 'file:///etc/passwd', 'geen adres', '', null,
    'https://fcm.googleapis.com/' + 'x'.repeat(1000)]) assert.equal(W.endpointToegestaan(fout), false, String(fout).slice(0, 60));
});

test('testvlag: de nep-pushdienst telt alleen met een lokaal adres én een lokale stack; online nooit', () => {
  const lokaal = 'http://host.docker.internal:54399';
  assert.equal(W.testdienstBasis(lokaal, 'http://kong:8000'), lokaal);
  assert.equal(W.testdienstBasis('http://127.0.0.1:54399', 'http://127.0.0.1:54321'), 'http://127.0.0.1:54399');
  assert.equal(W.testdienstBasis(lokaal, 'https://abcdefghijklmnopqrst.supabase.co'), null, 'online stack');
  assert.equal(W.testdienstBasis(lokaal, undefined), null);
  for (const fout of ['https://host.docker.internal:54399', 'http://evil.nl:80', 'http://127.0.0.1', 'http://127.0.0.1:54399/pad', '', undefined])
    assert.equal(W.testdienstBasis(fout, 'http://kong:8000'), null, String(fout));
  // Met de vlag: alleen die origin erbij, niet een andere lokale poort.
  assert.equal(W.endpointToegestaan('http://host.docker.internal:54399/push/1', lokaal), true);
  assert.equal(W.endpointToegestaan('http://host.docker.internal:54398/push/1', lokaal), false);
  assert.equal(W.endpointToegestaan('http://host.docker.internal:54399/push/1', null), false);
});

test('TTL: afgerond naar beneden, hoogstens 15 minuten; ongeldig = 0', () => {
  assert.equal(W.ttlSeconden(59.9), 59);
  assert.equal(W.ttlSeconden(3600), 900);
  assert.equal(W.ttlSeconden(0), 0);
  assert.equal(W.ttlSeconden(-5), -5);
  assert.equal(W.ttlSeconden(null), 0);
  assert.equal(W.ttlSeconden('600'), 0);
});

test('uitkomsten volgens contract §4: 201/202 verzonden, 404/410 verlopen, 400/403/413 geweigerd, 429/5xx opnieuw', () => {
  const verwacht = { 200: 'verzonden', 201: 'verzonden', 202: 'verzonden', 404: 'verlopen', 410: 'verlopen', 400: 'geweigerd', 401: 'geweigerd',
    403: 'geweigerd', 413: 'geweigerd', 301: 'geweigerd', 302: 'geweigerd', 429: 'opnieuw', 500: 'opnieuw', 502: 'opnieuw', 503: 'opnieuw' };
  for (const [s, u] of Object.entries(verwacht)) assert.equal(W.uitkomstVanStatus(Number(s)), u, s);
});

/**
 * De nep-pushdienst: alleen op 127.0.0.1, alleen in deze test. Ontsleutelt elk verzoek met de sleutel van het toestel en
 * antwoordt met de status die de test kiest ('hang' = nooit antwoorden).
 */
async function nepDienst(t) {
  const ontvangen = [];
  let antwoord = 201;
  const server = createServer(async (req, res) => {
    const delen = [];
    for await (const d of req) delen.push(d);
    const body = Buffer.concat(delen);
    ontvangen.push({ pad: req.url, headers: req.headers, inhoud: body.length ? JSON.parse(await ontsleutel(body, t.ua, t.auth)) : null });
    const a = typeof antwoord === 'function' ? antwoord(req) : antwoord;
    if (a === 'hang') return;
    if (typeof a === 'object') { res.writeHead(a.status, a.headers); res.end(); return; }
    res.writeHead(a, { 'Content-Type': 'text/plain' });
    res.end('geheime tekst van de dienst die nergens terecht mag komen');
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const basis = `http://127.0.0.1:${server.address().port}`;
  return { basis, ontvangen, zet: a => { antwoord = a; }, dicht: () => new Promise(ok => { server.closeAllConnections(); server.close(() => ok()); }) };
}

test('nep-pushdienst achter de testvlag: echte verzending, ontsleuteld, met TTL, Urgency en VAPID; elke status naar een uitkomst', async () => {
  const t = toestel();
  const dienst = await nepDienst(t);
  try {
    t.abonnement.endpoint = `${dienst.basis}/push/toestel-1`;
    const testBasis = W.testdienstBasis(dienst.basis, 'http://127.0.0.1:54321');
    const v = await vapid();
    const verstuur = W.maakVerstuur({ vapid: new W.VapidBuffer(v), testBasis, tijdslimietMs: 1_000 });
    const rij = { id: 'r1', ...t.abonnement, payload: PAYLOAD, ttl_s: 600, urgentie: 'high' };
    assert.deepEqual(await verstuur(rij, 540), { uitkomst: 'verzonden', code: '201' });
    const [eerste] = dienst.ontvangen;
    assert.deepEqual(eerste.inhoud, PAYLOAD);
    assert.equal(eerste.pad, '/push/toestel-1');
    assert.equal(eerste.headers.ttl, '540');
    assert.equal(eerste.headers.urgency, 'high');
    assert.equal(eerste.headers['content-encoding'], 'aes128gcm');
    assert.match(eerste.headers.authorization, new RegExp(`^vapid t=[^.]+\\.[^.]+\\.[^,]+, k=${v.publiek}$`));
    // Een onbekende urgentie wordt normal.
    await verstuur({ ...rij, urgentie: 'meteen!' }, 60);
    assert.equal(dienst.ontvangen.at(-1).headers.urgency, 'normal');
    for (const [status, uitkomst] of [[202, 'verzonden'], [404, 'verlopen'], [410, 'verlopen'], [400, 'geweigerd'], [403, 'geweigerd'],
      [413, 'geweigerd'], [429, 'opnieuw'], [500, 'opnieuw'], [503, 'opnieuw']]) {
      dienst.zet(status);
      assert.deepEqual(await verstuur(rij, 60), { uitkomst, code: String(status) }, String(status));
    }
    // Een doorverwijzing wordt niet gevolgd (geen doorgeefluik): geweigerd, en het doel krijgt niets.
    const voor = dienst.ontvangen.length;
    dienst.zet(req => (req.url === '/push/toestel-1' ? { status: 307, headers: { Location: `${dienst.basis}/elders` } } : 201));
    assert.deepEqual(await verstuur(rij, 60), { uitkomst: 'geweigerd', code: '307' });
    assert.equal(dienst.ontvangen.length, voor + 1);
    assert.ok(!dienst.ontvangen.some(o => o.pad === '/elders'));
  } finally { await dienst.dicht(); }
});

test('nep-pushdienst: geen antwoord binnen de tijdslimiet = onzeker (TIJD); geen verbinding = opnieuw (NET)', async () => {
  const t = toestel();
  const dienst = await nepDienst(t);
  const testBasis = W.testdienstBasis(dienst.basis, 'http://kong:8000');
  const verstuur = W.maakVerstuur({ vapid: new W.VapidBuffer(await vapid()), testBasis, tijdslimietMs: 150 });
  const rij = { id: 'r1', ...t.abonnement, endpoint: `${dienst.basis}/push/t`, payload: PAYLOAD, ttl_s: 600, urgentie: 'normal' };
  try {
    dienst.zet('hang');
    const begin = Date.now();
    assert.deepEqual(await verstuur(rij, 60), { uitkomst: 'onzeker', code: 'TIJD' });
    assert.ok(Date.now() - begin < 1_500, 'binnen de tijdslimiet afgebroken');
    assert.equal(dienst.ontvangen.length, 1, 'het verzoek kwam wél aan: daarom onzeker');
  } finally { await dienst.dicht(); }
  // Dezelfde poort, nu dicht: geen verbinding.
  assert.deepEqual(await verstuur(rij, 60), { uitkomst: 'opnieuw', code: 'NET' });
});

test('een endpoint buiten de lijst: niets versturen (geen verzoek), geweigerd met code ENDPOINT', async () => {
  let aanroepen = 0;
  const haal = async () => { aanroepen++; return new Response(null, { status: 201 }); };
  const t = toestel();
  const verstuur = W.maakVerstuur({ vapid: new W.VapidBuffer(await vapid()), haal });
  for (const endpoint of ['https://voorbeeld.nl/push', 'http://127.0.0.1:9/push', 'https://169.254.169.254/'])
    assert.deepEqual(await verstuur({ id: 'r', ...t.abonnement, endpoint, payload: PAYLOAD, ttl_s: 600, urgentie: 'normal' }, 60), { uitkomst: 'geweigerd', code: 'ENDPOINT' });
  assert.equal(aanroepen, 0);
  // Een kapotte toestelsleutel of een lege inhoud: ook geweigerd, zonder verzoek.
  assert.deepEqual(await verstuur({ id: 'r', ...t.abonnement, p256dh: 'AAAA', payload: PAYLOAD, ttl_s: 600, urgentie: 'normal' }, 60), { uitkomst: 'geweigerd', code: 'P256DH' });
  assert.deepEqual(await verstuur({ id: 'r', ...t.abonnement, payload: null, ttl_s: 600, urgentie: 'normal' }, 60), { uitkomst: 'geweigerd', code: 'INHOUD' });
  assert.equal(aanroepen, 0);
  // Op de lijst: wel een verzoek.
  assert.deepEqual(await verstuur({ id: 'r', ...t.abonnement, payload: PAYLOAD, ttl_s: 600, urgentie: 'normal' }, 60), { uitkomst: 'verzonden', code: '201' });
  assert.equal(aanroepen, 1);
});
