// F-1 (14 december 2026): de Edge Functions kiezen de nieuwe API-sleutels van Supabase (secret en publishable key)
// als die er zijn, en vallen anders terug op de oude (service_role en anon, tot het einde van 2026). Een secret key
// gaat nooit in "Authorization: Bearer" (het platform weigert dat), een oude service_role-sleutel wel. Een kapotte
// nieuwe sleutelset weigert (fail-closed), zonder stil terug te vallen.
//   node --test tests/functies/
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';

const ENV = new Map();
globalThis.Deno = { env: { get: k => ENV.get(k) } };
const { serviceHeaders, publiekeSleutel, rpc, opslagObject } = await import('../../functions/_gedeeld/k1.ts');

// De waarden worden hier samengesteld, zodat de controle op geheime sleutels in de repository (statisch.js) niet afgaat:
// het zijn verzonnen testwaarden, geen echte sleutels.
const nep = (rol) => ['ey' + 'J0ZXN0Ijp0cnVlfQ', Buffer.from(JSON.stringify({ role: rol })).toString('base64url'), 'nep'].join('.');
const OUD_SERVICE = nep('service_role');
const OUD_ANON = nep('anon');
const NIEUW_SECRET = ['sb', 'secret', 'nepnepnepnep1234'].join('_');
const NIEUW_PUBLIEK = ['sb', 'publishable', 'nepnepnep1234'].join('_');

let server, basis, laatste;
before(async () => {
  server = createServer((req, res) => {
    laatste = { url: req.url, headers: req.headers };
    req.resume();
    req.on('end', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  basis = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(ok => server.close(ok)));
beforeEach(() => { ENV.clear(); laatste = null; ENV.set('SUPABASE_URL', basis); });

test('alleen de oude sleutel: apikey en Bearer (zoals tot nu toe)', () => {
  ENV.set('SUPABASE_SERVICE_ROLE_KEY', OUD_SERVICE);
  assert.deepEqual(serviceHeaders(), { apikey: OUD_SERVICE, Authorization: `Bearer ${OUD_SERVICE}` });
});

test('de nieuwe secret key gaat voor, en alleen in apikey', () => {
  ENV.set('SUPABASE_SERVICE_ROLE_KEY', OUD_SERVICE);
  ENV.set('SUPABASE_SECRET_KEYS', JSON.stringify({ default: NIEUW_SECRET }));
  assert.deepEqual(serviceHeaders(), { apikey: NIEUW_SECRET });
});

test('een secret key in de oude variabele gaat ook niet in Bearer', () => {
  ENV.set('SUPABASE_SERVICE_ROLE_KEY', NIEUW_SECRET);
  assert.deepEqual(serviceHeaders(), { apikey: NIEUW_SECRET });
});

test('een kapotte of onvolledige nieuwe sleutelset weigert, zonder terugval', () => {
  ENV.set('SUPABASE_SERVICE_ROLE_KEY', OUD_SERVICE);
  for (const fout of ['geen json', '{}', '{"default":""}', '{"default":42}', JSON.stringify({ default: OUD_SERVICE }), JSON.stringify({ anders: NIEUW_SECRET }), 'null']) {
    ENV.set('SUPABASE_SECRET_KEYS', fout);
    assert.throws(() => serviceHeaders(), /ongeldige instelling SUPABASE_SECRET_KEYS/, fout);
  }
});

test('geen enkele service-sleutel: weigert', () => {
  assert.throws(() => serviceHeaders(), /ontbrekende instelling SUPABASE_SERVICE_ROLE_KEY/);
});

test('publieke sleutel: nieuw gaat voor, anders oud; kapot weigert; niets weigert', () => {
  ENV.set('SUPABASE_ANON_KEY', OUD_ANON);
  assert.equal(publiekeSleutel(), OUD_ANON);
  ENV.set('SUPABASE_PUBLISHABLE_KEYS', JSON.stringify({ default: NIEUW_PUBLIEK }));
  assert.equal(publiekeSleutel(), NIEUW_PUBLIEK);
  ENV.set('SUPABASE_PUBLISHABLE_KEYS', JSON.stringify({ default: NIEUW_SECRET }));
  assert.throws(() => publiekeSleutel(), /ongeldige instelling SUPABASE_PUBLISHABLE_KEYS/);
  ENV.clear();
  assert.throws(() => publiekeSleutel(), /ontbrekende instelling SUPABASE_ANON_KEY/);
});

test('rpc en opslag sturen met de nieuwe sleutel geen Authorization-header mee', async () => {
  ENV.set('SUPABASE_SECRET_KEYS', JSON.stringify({ default: NIEUW_SECRET }));
  await rpc('iets', {});
  assert.equal(laatste.url, '/rest/v1/rpc/iets');
  assert.equal(laatste.headers.apikey, NIEUW_SECRET);
  assert.equal(laatste.headers.authorization, undefined);
  await opslagObject('documenten', 'a/b.pdf', 'GET');
  assert.equal(laatste.headers.apikey, NIEUW_SECRET);
  assert.equal(laatste.headers.authorization, undefined);
});

test('rpc en opslag met de oude sleutel: apikey en Bearer, zoals tot nu toe', async () => {
  ENV.set('SUPABASE_SERVICE_ROLE_KEY', OUD_SERVICE);
  await rpc('iets', {});
  assert.equal(laatste.headers.apikey, OUD_SERVICE);
  assert.equal(laatste.headers.authorization, `Bearer ${OUD_SERVICE}`);
  await opslagObject('documenten', 'a/b.pdf', 'DELETE');
  assert.equal(laatste.headers.authorization, `Bearer ${OUD_SERVICE}`);
});
