// Thuisplanner: de controle van de blootgestelde schema's in de nacontrole (staging/verbinding-controle.mjs). Met de
// publieke sleutel; het hoofdadres /rest/v1/ geeft Supabase alleen nog aan de service-rol (401), dus de controle vraagt
// een gewoon tabel-adres met Accept-Profile: private. Zonder netwerk: een nagebootste fetch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leesSchemaFouten, schemaFouten } from '../../staging/verbinding-controle.mjs';

const antwoord = (status, body) => async (url, init) => {
  antwoord.gezien = { url, init };
  return { status, json: async () => body };
};
const PGRST106 = hint => ({ code: 'PGRST106', hint, message: 'Invalid schema: private' });

test('vraagt een tabel-adres (niet het hoofdadres /rest/v1/) met de publieke sleutel en Accept-Profile: private', async () => {
  const f = await leesSchemaFouten({ basis: 'https://x.supabase.co/', anon: 'publiek', fetchImpl: antwoord(406, PGRST106('Only the following schemas are exposed: public, graphql_public')) });
  assert.deepEqual(f, []);
  const u = new URL(antwoord.gezien.url);
  assert.notEqual(u.pathname, '/rest/v1/');
  assert.match(u.pathname, /^\/rest\/v1\/[a-z_]+$/);
  assert.equal(antwoord.gezien.init.headers.apikey, 'publiek');
  assert.equal(antwoord.gezien.init.headers['Accept-Profile'], 'private');
});

test('het antwoord van Supabase zelf (2 december 2026, staging): in orde', () => {
  assert.deepEqual(schemaFouten(406, { code: 'PGRST106', details: null, hint: 'Only the following schemas are exposed: public, graphql_public', message: 'Invalid schema: private' }), []);
});

test('401 (zoals het hoofdadres nu met de anon-sleutel), private bereikbaar of een extra schema: fout', async () => {
  assert.equal((await leesSchemaFouten({ basis: 'https://x.supabase.co', anon: 'a', fetchImpl: antwoord(401, { message: 'Only the `service_role` API key can be used for this endpoint.' }) })).length, 1);
  assert.equal((await leesSchemaFouten({ basis: 'https://x.supabase.co', anon: 'a', fetchImpl: antwoord(200, []) })).length, 1);
  assert.match((await leesSchemaFouten({ basis: 'https://x.supabase.co', anon: 'a', fetchImpl: antwoord(406, PGRST106('Only the following schemas are exposed: public, graphql_public, private')) }))[0], /private/);
});
