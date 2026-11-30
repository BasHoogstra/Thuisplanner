// @vitest-environment node
// De echte stagingbuild (`npm run build:staging`) bouwt alleen tegen het vastgelegde stagingproject uit
// thuisplanner/omgevingen.json (scripts/staging-kenmerk.mjs), en (uitrolblokkade, laag 2) alleen als alle migraties van deze
// stand online staan. Zonder echt netwerk: de online stand komt van een nagebootste PostgREST op 127.0.0.1; de
// Huisplan-kenmerken komen uit de Huisplan-README, net als in omgeving.test.ts.
import { spawn, spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const omgevingen = JSON.parse(readFileSync(path.resolve(__dirname, '../../omgevingen.json'), 'utf8'));
const VAST: string = omgevingen.staging.supabaseRef;
const huisplanRefs = [...readFileSync(path.resolve(__dirname, '../../../supabase/README.md'), 'utf8')
  .matchAll(/`([a-z]{20})`/g)].map(m => m[1]);

function draai(url: string | undefined) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.VITE_SUPABASE_URL;
  if (url !== undefined) env.VITE_SUPABASE_URL = url;
  return spawnSync(process.execPath, [path.resolve(__dirname, '../scripts/staging-kenmerk.mjs')],
    { cwd: path.resolve(__dirname, '..'), env, encoding: 'utf8' });
}

// De nagebootste online stand (rpc/schema_versie): per test een antwoord.
let server: Server, nep = '', antwoord = { status: 200, body: '"20991231235959"' };
beforeAll(async () => {
  server = createServer((_req, res) => { res.writeHead(antwoord.status, { 'Content-Type': 'application/json' }).end(antwoord.body); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  nep = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(r => server.close(() => r())));
/** Asynchroon, zodat de nagebootste server in dit proces kan antwoorden. */
function bouw(extra: NodeJS.ProcessEnv) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>(klaar => {
    const env: NodeJS.ProcessEnv = { ...process.env, VITE_SUPABASE_URL: `https://${VAST}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'publiek', KG_MIGRATIES_ONLINE_URL: nep, ...extra };
    const p = spawn(process.execPath, [path.resolve(__dirname, '../scripts/staging-kenmerk.mjs')], { cwd: path.resolve(__dirname, '..'), env });
    let stdout = '', stderr = '';
    p.stdout.on('data', d => { stdout += d; });
    p.stderr.on('data', d => { stderr += d; });
    p.on('close', status => klaar({ status, stdout, stderr }));
  });
}

describe('stagingbuild: alleen het vastgelegde stagingproject', () => {
  it('het vastgelegde kenmerk is een kenmerk en geen Huisplan-project', () => {
    expect(VAST).toMatch(/^[a-z]{20}$/);
    expect(huisplanRefs.length).toBeGreaterThan(0);
    expect(huisplanRefs).not.toContain(VAST);
  });

  it('bouwt met het vastgelegde project, als alle migraties online staan', { timeout: 120_000 }, async () => {
    antwoord = { status: 200, body: '"20991231235959"' };
    const r = await bouw({});
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('vastgelegde kenmerk');
    expect(r.stdout).toContain('staan online');
  });

  it('weigert een ander project, een Huisplan-project, een andere schrijfwijze of geen adres', () => {
    for (const url of ['https://abcdefghijklmnopqrst.supabase.co', ...huisplanRefs.map(r => `https://${r}.supabase.co`),
      `http://${VAST}.supabase.co`, `https://${VAST}.supabase.co/`, `https://${VAST}.supabase.co.evil.nl`, '', undefined]) {
      const r = draai(url);
      expect(r.status, String(url)).toBe(1);
      expect(r.stderr).toContain('Stagingbuild geweigerd');
    }
  });
});

// Elke bouw start een eigen Node-proces dat Vite laadt: ruim de tijd, ook op een drukke machine.
describe('stagingbuild: het vangnet van de uitrolblokkade (laag 2)', { timeout: 180_000 }, () => {
  it('weigert als een migratie van deze stand nog niet online staat (het incident van #68)', async () => {
    antwoord = { status: 200, body: '"20261125120000"' };
    const r = await bouw({});
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('de vorige uitrol blijft staan');
    expect(r.stderr).toContain('20261127120000');
  });
  it('weigert als de online stand niet te lezen is: schema_versie ontbreekt, de sleutel klopt niet of geen verbinding', async () => {
    for (const a of [{ status: 404, body: '{"code":"PGRST202"}' }, { status: 401, body: '{"message":"Invalid API key"}' }, { status: 500, body: 'x' }]) {
      antwoord = a;
      const r = await bouw({});
      expect(r.status, a.body).toBe(1);
      expect(r.stderr).toContain('Stagingbuild geweigerd');
    }
    expect((await bouw({ KG_MIGRATIES_ONLINE_URL: 'http://127.0.0.1:9' })).status).toBe(1);
    expect((await bouw({ VITE_SUPABASE_ANON_KEY: '' })).status).toBe(1);
  });
  it('de testingang wijst alleen naar 127.0.0.1, nooit naar een ander adres', async () => {
    antwoord = { status: 200, body: '"20991231235959"' };
    const r = await bouw({ KG_MIGRATIES_ONLINE_URL: 'https://voorbeeld.invalid' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('alleen naar 127.0.0.1');
  });
});
