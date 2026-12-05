// Codex-review PR #64: de vaste antwoordtijd van stuur-code moet langer zijn dan een verzending kan duren (de tijdslimiet
// van de aanbieder). Anders duurt een verstuurde inlogcode bij een trage aanbieder langer dan het stille antwoord, en
// verraadt de tijd welk adres een code krijgt.
//   node --test tests/functies/
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

const ENV = new Map();
globalThis.Deno = { env: { get: k => ENV.get(k) } };
const { verstuur, TIJDSLIMIET_CODE_MS } = await import('../../functions/_gedeeld/aanbieder.ts');
const { MINIMALE_DUUR_MS, minstens } = await import('../../functions/_gedeeld/antwoordtijd.ts');

let server, basis, vertraging = 0;
const open = new Set();
before(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on('end', () => setTimeout(() => {
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end('{"message_id":"lm-traag","status":"pending"}');
    }, vertraging));
  });
  server.on('connection', s => { open.add(s); s.on('close', () => open.delete(s)); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  basis = `http://127.0.0.1:${server.address().port}`;
  for (const [k, v] of Object.entries({ MAIL_ADAPTER: 'lettermint', LETTERMINT_API_URL: basis, LETTERMINT_TOKEN: 'lm-token-test',
    LETTERMINT_WEBHOOK_GEHEIM: 'whsec_testgeheim', MAIL_AFZENDER: 'Thuisplanner <noreply@mail.mijnthuisplanner.nl>' })) ENV.set(k, v);
});
after(() => new Promise(ok => { for (const s of open) s.destroy(); server.close(ok); }));

const MAIL = { aan: 'gast@test.invalid', onderwerp: 'Onderwerp', tekst: 'Tekst', html: '<p>Tekst</p>' };
// Zoals stuur-code: de begintijd, dan (wel of niet) versturen, dan opvullen tot de vaste antwoordtijd.
async function antwoord(versturen) {
  const begin = performance.now();
  if (versturen) { try { await verstuur(MAIL); } catch { /* ook een fout wordt opgevuld */ } }
  await minstens(begin);
  return performance.now() - begin;
}

test('de vaste antwoordtijd is langer dan de tijdslimiet van de hook, en laat ruim tijd binnen de 5 s van Supabase Auth', () => {
  assert.ok(MINIMALE_DUUR_MS > TIJDSLIMIET_CODE_MS, `${MINIMALE_DUUR_MS} ms tegenover ${TIJDSLIMIET_CODE_MS} ms`);
  // Opstarten van de functie, de database en het netwerk moeten er nog bij passen (gemeten lokaal: een koude start ~2 s).
  assert.ok(MINIMALE_DUUR_MS <= 2500, `${MINIMALE_DUUR_MS} ms laat te weinig over van de 5 s`);
});

for (const ms of [0, 1500, 4000]) {
  test(`een aanbieder die ${ms} ms nodig heeft: versturen duurt even lang als niets versturen`, { timeout: 20000 }, async () => {
    vertraging = ms;
    const stil = await antwoord(false);
    const code = await antwoord(true);
    assert.ok(stil >= MINIMALE_DUUR_MS - 20, `stil ${Math.round(stil)} ms`);
    assert.ok(Math.abs(code - stil) < 300, `met mail ${Math.round(code)} ms tegenover stil ${Math.round(stil)} ms`);
  });
}

test('zonder begintijd (email_change) wordt niet opgevuld', async () => {
  const t = performance.now();
  await minstens(null);
  assert.ok(performance.now() - t < 50);
});
