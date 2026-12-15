// @vitest-environment node
// De uitrolblokkade (P1-vervolg §2): de vergelijking tussen de migraties in de repository en de online stand
// (supabase/staging/migraties-online.mjs), zonder echt Supabase: het oordeel zelf, het lezen via een nagebootste PostgREST
// (lokaal, 127.0.0.1) en het script zoals de GitHub-job en de Pages-build het aanroepen.
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { leesOnlineVersie, migratieOordeel, migratieVersies } from '../../supabase/staging/migraties-online.mjs';

const REPO = ['20261124120000', '20261125120000', '20261127120000', '20261201120000'];
const SCRIPT = path.resolve(__dirname, '../../supabase/staging/migraties-online.mjs');
// De laatste migratie in de repository (de indeling van de agenda). Gaat mee met elke nieuwe migratie.
const LAATSTE = '20261215120000';

describe('het oordeel', () => {
  it('repository gelijk aan online: in orde', () => {
    expect(migratieOordeel({ repo: REPO, online: { versie: '20261201120000' } })).toEqual({ fouten: [], waarschuwingen: [] });
  });
  it('repository achter op online (online al verder, bijvoorbeeld een migratie van een andere PR eerst toegepast): in orde', () => {
    expect(migratieOordeel({ repo: REPO.slice(0, 3), online: { versie: '20261201120000' } }).fouten).toEqual([]);
  });
  it('repository vóór op online (een migratie staat nog niet online): fout, met precies de ontbrekende versies', () => {
    const { fouten } = migratieOordeel({ repo: REPO, online: { versie: '20261125120000' } });
    expect(fouten).toHaveLength(1);
    expect(fouten[0]).toContain('20261127120000');
    expect(fouten[0]).toContain('20261201120000');
    expect(fouten[0]).not.toContain('- 20261125120000');
  });
  it('de incidentstand van 29 november (#68): P7c in de repository, online nog niet', () => {
    expect(migratieOordeel({ repo: REPO.slice(0, 3), online: { versie: '20261125120000' } }).fouten[0]).toContain('20261127120000');
  });
  it('schema_versie ontbreekt online, PR zonder nieuwe migraties: niet tegenhouden (met waarschuwing)', () => {
    const o = migratieOordeel({ repo: REPO, online: { ontbreekt: true }, nieuwInPr: [] });
    expect(o.fouten).toEqual([]);
    expect(o.waarschuwingen[0]).toContain('schema_versie');
  });
  it('schema_versie ontbreekt online, PR mét nieuwe migraties (ook de PR die schema_versie zelf toevoegt): fout', () => {
    const o = migratieOordeel({ repo: REPO, online: { ontbreekt: true }, nieuwInPr: ['20261201120000'] });
    expect(o.fouten[0]).toContain('20261201120000');
  });
  it('schema_versie ontbreekt online bij de build (geen basis): fout', () => {
    expect(migratieOordeel({ repo: REPO, online: { ontbreekt: true } }).fouten[0]).toContain('niet te controleren');
  });
  it('een onverwacht antwoord (null, geen versie): fout', () => {
    expect(migratieOordeel({ repo: REPO, online: { versie: null as unknown as string } }).fouten).toHaveLength(1);
    expect(migratieOordeel({ repo: REPO, online: { versie: 'x' } }).fouten).toHaveLength(1);
  });
  it('de versies van de repository zelf: oplopend, alleen geldige namen, met de indeling van de agenda als laatste (de pushmeldingen ervoor)', () => {
    const v = migratieVersies();
    expect(v).toEqual([...v].sort());
    expect(v.at(-1)).toBe(LAATSTE);
    expect(v.at(-2)).toBe('20261203120000');
    expect(v.every(x => /^\d{14}$/.test(x))).toBe(true);
  });
});

// Een nagebootste PostgREST op 127.0.0.1: per test een antwoord.
let server: Server, url = '', antwoord: { status: number; body: string } = { status: 200, body: '"20261201120000"' };
const gezien: { sleutel?: string; pad?: string; bearer?: string }[] = [];
beforeAll(async () => {
  server = createServer((req, res) => {
    gezien.push({ sleutel: req.headers.apikey as string, pad: req.url, bearer: req.headers.authorization });
    res.writeHead(antwoord.status, { 'Content-Type': 'application/json' }).end(antwoord.body);
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(r => server.close(() => r())));

describe('lezen van de online stand', () => {
  it('een versie: via rpc/schema_versie, met de publieke sleutel', async () => {
    antwoord = { status: 200, body: '"20261127120000"' };
    expect(await leesOnlineVersie({ url, sleutel: 'publiek' })).toEqual({ versie: '20261127120000' });
    expect(gezien.at(-1)).toEqual({ sleutel: 'publiek', pad: '/rest/v1/rpc/schema_versie', bearer: undefined });
  });
  it('de klassieke anon-sleutel (JWT) gaat ook als Bearer mee; een publishable key alleen als apikey', async () => {
    antwoord = { status: 200, body: '"20261127120000"' };
    await leesOnlineVersie({ url, sleutel: 'eyJhbGciOiJIUzI1NiJ9.x.y' });
    expect(gezien.at(-1)?.bearer).toBe('Bearer eyJhbGciOiJIUzI1NiJ9.x.y');
    await leesOnlineVersie({ url, sleutel: 'sb_publishable_abc' });
    expect(gezien.at(-1)).toMatchObject({ sleutel: 'sb_publishable_abc', bearer: undefined });
  });
  it('de functie bestaat niet (PGRST202): ontbreekt', async () => {
    antwoord = { status: 404, body: '{"code":"PGRST202","message":"x"}' };
    expect(await leesOnlineVersie({ url, sleutel: 'publiek' })).toEqual({ ontbreekt: true });
  });
  it('een andere fout (sleutel, server) of geen verbinding: gooit, nooit stil goedkeuren', async () => {
    antwoord = { status: 401, body: '{"message":"Invalid API key"}' };
    await expect(leesOnlineVersie({ url, sleutel: 'fout' })).rejects.toThrow('401');
    antwoord = { status: 500, body: 'oeps' };
    await expect(leesOnlineVersie({ url, sleutel: 'publiek' })).rejects.toThrow('500');
    await expect(leesOnlineVersie({ url: 'http://127.0.0.1:9', sleutel: 'publiek' })).rejects.toThrow('niet bereikbaar');
    await expect(leesOnlineVersie({ url, sleutel: '' })).rejects.toThrow('publieke sleutel');
  });
});

// Elke aanroep start een eigen Node-proces: ruim de tijd, ook op een drukke machine.
describe('het script, zoals de GitHub-job en de build het aanroepen', { timeout: 120_000 }, () => {
  // Asynchroon: de nagebootste server draait in dit proces en moet kunnen antwoorden terwijl het script loopt.
  const draai = (args: string[], env: Record<string, string> = { THUISPLANNER_ANON_KEY: 'publiek' }) =>
    new Promise<{ status: number | null; stdout: string; stderr: string }>(klaar => {
      const p = spawn(process.execPath, [SCRIPT, '--url', url, ...args], { env: { ...process.env, VITE_SUPABASE_ANON_KEY: '', ...env } });
      let stdout = '', stderr = '';
      p.stdout.on('data', d => { stdout += d; });
      p.stderr.on('data', d => { stderr += d; });
      p.on('close', status => klaar({ status, stdout, stderr }));
    });
  it('online gelijk: exit 0', async () => {
    antwoord = { status: 200, body: `"${LAATSTE}"` };
    const r = await draai([]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('staan online');
  });
  it('online achter (een migratie van deze stand staat er nog niet): exit 1, met de versie in de melding', async () => {
    antwoord = { status: 200, body: '"20261127120000"' };
    const r = await draai([]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('20261201120000');
    expect(r.stderr).toContain(LAATSTE);
  });
  it('schema_versie ontbreekt en de basis is deze stand zelf (geen nieuwe migraties): exit 0 met waarschuwing', async () => {
    antwoord = { status: 404, body: '{"code":"PGRST202"}' };
    const r = await draai(['--basis', 'HEAD']);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('schema_versie');
    expect(r.stdout).toContain('doorgelaten zonder vergelijking');
    expect(r.stdout).not.toContain('staan online');
  });
  it('schema_versie ontbreekt zonder basis (de build): exit 1', async () => {
    antwoord = { status: 404, body: '{"code":"PGRST202"}' };
    expect((await draai([])).status).toBe(1);
  });
  it('zonder sleutel: exit 1, niet te controleren', async () => {
    const r = await draai([], { THUISPLANNER_ANON_KEY: '' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('niet te controleren');
  });
});
