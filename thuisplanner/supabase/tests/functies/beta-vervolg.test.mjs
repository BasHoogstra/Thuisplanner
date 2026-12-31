// beta-afronden en beta-verhuizen: de weigeringen vóór elke verbinding, het verwijderen van de export, en de twee
// PowerShell-scripts. Zonder netwerk en database; het echte werk test integratie/beta-vervolg.sh op een eigen stack.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as herstel from '../../staging/beta-herstel.mjs';
import * as afronden from '../../staging/beta-afronden.mjs';
import { mapFouten, voerStappenUit, zonderAdressen } from '../../staging/beta-gedeeld.mjs';
import { ALLE_GEHEIMEN, maakUit, Stop } from '../../staging/beta-inrichten.mjs';
import * as verhuizen from '../../staging/beta-verhuizen.mjs';
import { schrijfExport } from '../../staging/export.mjs';
import { FUNCTIES } from '../../staging/functies.mjs';
import { databaseOpties, leesOmgevingen } from '../../staging/verbinding-controle.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url)), STAGINGMAP = path.join(HIER, '../../staging');
const O = leesOmgevingen();
const HUISPLAN = [...readFileSync(path.join(HIER, '../../../../supabase/README.md'), 'utf8').matchAll(/`([a-z]{20})`/g)].map(m => m[1]);
const tmp = mkdtempSync(path.join(os.tmpdir(), 'tp-vervolg-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
const TOKEN = 'sbp_' + 'a1'.repeat(20);
const maakCtx = () => ({ ...maakUit(() => {}), omgevingen: O, projecten: [], haal: async () => { throw new Error('er mag geen verbinding zijn'); }, verbind: async () => { throw new Error('er mag geen verbinding zijn'); } });
const af = o => ({ ref: O.beta.supabaseRef, token: TOKEN, wachtwoord: 'lang-genoeg', pepper: Buffer.alloc(32, 1).toString('base64'), adressen: ['a@test.invalid'], map: path.join(tmp, 'af'), ...o });
const ver = o => ({ ref: O.beta.supabaseRef, token: TOKEN, wwStaging: 'lang-genoeg', wwBeta: 'lang-genoeg', map: path.join(tmp, 'ver'), ...o });

test('alleen de bèta: staging, Huisplan en elk ander kenmerk geweigerd vóór elke verbinding', async () => {
  assert.ok(HUISPLAN.length);
  for (const ref of [O.staging.supabaseRef, ...HUISPLAN, 'abcdefghijklmnopqrst', '', undefined]) {
    await assert.rejects(afronden.uitvoeren(maakCtx(), af({ ref, bevestiging: `verwijder testaccounts beta ${ref}` })), e => e instanceof Stop && !/verbinding zijn/.test(e.message));
    await assert.rejects(herstel.uitvoeren(maakCtx(), { ref, token: TOKEN, wachtwoord: 'lang-genoeg', bevestiging: `herstel beta ${ref}` }), e => e instanceof Stop && !/verbinding zijn/.test(e.message));
    await assert.rejects(verhuizen.uitvoeren(maakCtx(), ver({ ref, bevestiging: `verhuis staging naar beta ${ref}` })), e => e instanceof Stop && !/verbinding zijn/.test(e.message));
  }
});

test('de databaseverbinding: het wachtwoord uit het geheugen, zonder connectionString die het overschrijft', () => {
  const o = databaseOpties('postgresql://postgres.abc@aws-1-eu-central-1.pooler.supabase.com:5432/postgres', 'p@ss:w/ord', 'proef');
  assert.ok(!('connectionString' in o), 'node-postgres laat een connectionString voorgaan op password');
  assert.deepEqual([o.host, o.port, o.user, o.database, o.password], ['aws-1-eu-central-1.pooler.supabase.com', 5432, 'postgres.abc', 'postgres', 'p@ss:w/ord']);
  assert.equal(o.ssl.rejectUnauthorized, true);
  assert.ok(o.ssl.ca, 'alleen de Supabase-root');
});

test('zonder de precieze bevestiging gebeurt er niets', async () => {
  for (const bevestiging of ['', 'ja', undefined]) {
    await assert.rejects(afronden.uitvoeren(maakCtx(), af({ bevestiging })), /geen bevestiging/);
    await assert.rejects(verhuizen.uitvoeren(maakCtx(), ver({ bevestiging })), /geen bevestiging/);
    await assert.rejects(herstel.uitvoeren(maakCtx(), { ref: O.beta.supabaseRef, token: TOKEN, wachtwoord: 'lang-genoeg', bevestiging }), /geen bevestiging/);
  }
});

test('invoer: adressen, pepper en een exportmap buiten de repository en de cloud', () => {
  assert.deepEqual(afronden.leesInvoer({ KG_IN_ADRESSEN: ' A@test.invalid, b@test.invalid;a@test.invalid ' }).adressen, ['a@test.invalid', 'b@test.invalid']);
  assert.deepEqual(afronden.invoerFouten(af()), []);
  for (const o of [{ adressen: [] }, { adressen: ['geen-adres'] }, { pepper: 'kort' }, { map: undefined }, { map: HIER }]) assert.equal(afronden.invoerFouten(af(o)).length, 1, JSON.stringify(o));
  assert.match(mapFouten(path.join(tmp, 'OneDrive - Thuis', 'x')).join(), /cloudmap/);
});

test('een fout halverwege noemt wat wel en niet is gedaan, en stopt de rest', async () => {
  const gedaan = [];
  const e = await voerStappenUit(maakCtx(), [['een', () => gedaan.push(1)], ['over', null], ['twee', () => { throw new Error('stuk'); }], ['drie', () => gedaan.push(3)]], () => ['extra']).catch(x => x);
  assert.deepEqual(gedaan, [1]);
  assert.equal(e.message, 'bij "twee": stuk\n- WEL gedaan: een\n- NIET of maar deels gedaan: twee\n- NIET gedaan: drie\n- extra');
});

test('de export gaat pas weg na een geslaagde vergelijking van precies die export, en na bevestiging', () => {
  const nieuw = (naam, meta = { omgeving: 'staging', ref: O.staging.supabaseRef }) => {
    const map = path.join(tmp, naam);
    const { sha256Manifest } = schrijfExport(map, { tabellen: [{ naam: 'public.x', kolommen: ['a'], rijenTekst: '[]', aantal: 0 }], versies: [] }, meta);
    return { map, som: sha256Manifest, bewijs: map + '.vergeleken.json', bevestiging: 'verwijder export ' + naam };
  };
  const weg = i => verhuizen.verwijderExport(maakCtx(), i);
  const x = nieuw('x');
  assert.throws(() => weg(x), /geen geslaagde vergelijking/);
  writeFileSync(x.bewijs, JSON.stringify({ manifest: 'van een andere export' }));
  assert.throws(() => weg(x), /geen geslaagde vergelijking/);
  writeFileSync(x.bewijs, JSON.stringify({ manifest: x.som }));
  assert.throws(() => weg({ ...x, bevestiging: 'ja' }), /geen bevestiging/);
  writeFileSync(path.join(x.map, 'foto.jpg'), 'van Bas');
  assert.throws(() => weg(x), /onbekende bestanden/, 'een map met iets anders erin blijft staan');
  rmSync(path.join(x.map, 'foto.jpg'));
  weg(x);
  assert.ok(!existsSync(x.map) && !existsSync(x.bewijs));
  const b = nieuw('back-up', { omgeving: 'beta', ref: O.beta.supabaseRef });
  assert.throws(() => weg(b), /geen export van staging/);
  assert.throws(() => weg({ map: tmp, bevestiging: '' }), /manifest\.json ontbreekt/);
});

test('de programma\'s zelf: staging geweigerd, en geen geheim in de uitvoer', () => {
  for (const s of ['beta-afronden.mjs', 'beta-verhuizen.mjs']) {
    const r = spawnSync(process.execPath, [path.join(STAGINGMAP, s), 'vooraf'], { encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, KG_REF: O.staging.supabaseRef,
      KG_IN_TOKEN: TOKEN, PGPASSWORD: 'geheim-ww-1', KG_IN_WW_STAGING: 'geheim-ww-2', KG_IN_WW_BETA: 'geheim-ww-3', KG_IN_PEPPER: af().pepper, KG_IN_ADRESSEN: 'a@test.invalid', KG_IN_MAP: path.join(tmp, 'nieuw') } });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /GESTOPT[\s\S]*staging/);
    for (const g of [TOKEN, 'geheim-ww', af().pepper]) assert.ok(!(r.stdout + r.stderr).includes(g));
  }
});

const bron = naam => readFileSync(path.join(STAGINGMAP, naam), 'utf8').replace(/\r\n/g, '\n');
const SCRIPTS = { 'beta-afronden.ps1': ['KG_IN_TOKEN', 'PGPASSWORD', 'KG_IN_PEPPER'], 'beta-verhuizen.ps1': ['KG_IN_TOKEN', 'KG_IN_WW_STAGING', 'KG_IN_WW_BETA'], 'beta-herstel.ps1': ['KG_IN_TOKEN', 'PGPASSWORD'] };

test('de scripts: geheimen verborgen, niets in argumenten of bestanden, alles gewist, en nooit vanzelf stoppen', () => {
  for (const [naam, geheim] of Object.entries(SCRIPTS)) {
    const s = bron(naam), namen = s.split('\n').find(r => r.startsWith('$namen'));
    const vragen = [...s.matchAll(/^ {2}@\{ naam = '(\w+)'.*$/gm)];
    assert.deepEqual(vragen.filter(v => !v[0].includes('open = $true')).map(v => v[1]), geheim, naam);
    for (const n of [...vragen.map(v => v[1]), ...[...s.matchAll(/\$env:(\w+) =/g)].map(m => m[1])]) assert.match(namen, new RegExp(`'${n}'`), n);
    for (const m of s.matchAll(/^\s*node (.*)$/gm)) assert.match(m[1].trim(), /^\$programma (vooraf|uitvoeren|verwijder-export)$/);
    assert.match(s, /finally \{\s*foreach \(\$n in \$namen\) \{ Remove-Item "Env:\$n"/);
    assert.match(s, /TreatControlCAsInput = \$true[\s\S]*while \(\$true\) \{[\s\S]*Remove-Item Env:KG_BEVESTIGING[\s\S]*\$programma vooraf[\s\S]*Read-Bevestiging[\s\S]*\$programma uitvoeren[\s\S]*Read-Herstel \$vragen/);
  }
  for (const naam of ['beta-afronden.ps1', 'beta-verhuizen.ps1']) assert.match(bron(naam), /\$programma vooraf[\s\S]*if \(-not \$Uitvoeren\) \{[\s\S]*?throw 'thuisplanner-gestopt'[\s\S]*\$programma uitvoeren/);
  for (const naam of [...Object.keys(SCRIPTS), 'beta-vragen.ps1']) {
    const s = bron(naam);
    assert.ok(!/Set-Content|Out-File|Add-Content|Start-Transcript|Read-Host|foreach \(\$poging/.test(s), naam);
    assert.ok(/^[\x00-\x7F]*$/.test(s), 'alleen ASCII (Windows PowerShell 5.1 zonder BOM)');
  }
});

test('herstel: leest de beheer-API alleen, en noemt elke eerdere stap die niet goed staat zonder een waarde', async () => {
  const ref = O.beta.supabaseRef, app = { ref, appUrl: 'https://app.mijnthuisplanner.nl' }, geheim = Buffer.alloc(32, 7).toString('base64');
  const auth = { site_url: app.appUrl, uri_allow_list: '', disable_signup: false, external_email_enabled: true, mailer_autoconfirm: false, mailer_secure_email_change_enabled: true,
    mailer_otp_exp: 600, mailer_otp_length: 10, jwt_exp: 3600, refresh_token_rotation_enabled: true, security_refresh_token_reuse_interval: 10, rate_limit_token_refresh: 150,
    smtp_max_frequency: 60, rate_limit_email_sent: 100, hook_send_email_enabled: true, hook_send_email_uri: `https://${ref}.supabase.co/functions/v1/stuur-code`,
    security_captcha_enabled: true, security_captcha_provider: 'turnstile' };
  const vault = { thuisplanner_wachtrij_url: { waarde: `https://${ref}.supabase.co/functions/v1/stuur-uitnodiging` }, thuisplanner_wachtrij_geheim: { waarde: geheim } };
  const api = (o = {}) => async (m, pad) => {
    assert.equal(m, 'GET');
    return { '/functions': FUNCTIES.map(slug => ({ slug, status: 'ACTIVE', verify_jwt: false })), '/secrets': ALLE_GEHEIMEN.map(name => ({ name })), '/config/auth': auth, ...o }[pad];
  };
  assert.deepEqual(await herstel.configuratieFouten(api(), vault, app), []);
  for (const [o, v, reden] of [[{ '/functions': [] }, vault, /functies/], [{ '/secrets': ALLE_GEHEIMEN.slice(1).map(name => ({ name })) }, vault, /K1_PEPPER staat er niet/],
    [{ '/config/auth': { ...auth, security_captcha_enabled: false } }, vault, /security_captcha_enabled wijkt af/], [{ '/config/auth': null }, vault, /niet te lezen/],
    [{}, {}, /wachtrijgeheim ontbreekt/], [{}, { ...vault, thuisplanner_wachtrij_geheim: { waarde: 'GEHEIM' } }, /onverwachte vorm/]]) {
    const f = (await herstel.configuratieFouten(api(o), v, app)).join();
    assert.match(f, reden);
    assert.ok(!f.includes('GEHEIM') && !f.includes(geheim));
  }
  const bron = readFileSync(path.join(STAGINGMAP, 'beta-herstel.mjs'), 'utf8');
  assert.ok(!/api\('(POST|PATCH|PUT|DELETE)'/.test(bron) && !/zetVault|\b(grant|create policy)\b/i.test(bron), 'geen instelling, geheim of recht wijzigen');
});

test('e-mailadressen komen nooit volledig in de uitvoer, ook niet uit een foutmelding van een dienst', () => {
  const t = zonderAdressen('Key (email)=(Jan.Jansen+test@voorbeeld.nl) already exists; "piet@voorbeeld.nl", a@b.nl; zonder adres @ niets');
  assert.ok(!/Jansen|piet@/.test(t), t);
  assert.match(t, /J…@voorbeeld\.nl.*p…@voorbeeld\.nl.*zonder adres @ niets/);
  const url = 'https://rnyw.supabase.co/functions/v1/stuur-code: 29 migraties';
  assert.equal(zonderAdressen(url), url);
});
