// Thuisplanner-staging, stap 5, en de bèta: de controles rond het deployen van de Edge Functions (staging/functies.mjs). Zonder
// netwerk. De Huisplan-kenmerken komen uit de Huisplan-README (ze staan nergens in thuisplanner/).
//   node --test thuisplanner/supabase/tests/functies/functies-deploy.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { configFouten, FUNCTIES, gitFouten, kenmerkFouten, lijstFouten, mapFouten, OMGEVINGEN } from '../../staging/functies.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const STAGING = JSON.parse(readFileSync(path.join(HIER, '../../../omgevingen.json'), 'utf8')).staging.supabaseRef;
const HUISPLAN = [...readFileSync(path.join(HIER, '../../../../supabase/README.md'), 'utf8').matchAll(/`([a-z]{20})`/g)].map(m => m[1]);
// Een verzonnen bètakenmerk (staat bij geen enkele omgeving).
const BETA = 'bbbbbbbbbbbbbbbbbbbb';
const CONFIG = readFileSync(path.join(HIER, '../../config.toml'), 'utf8').replace(/\r\n/g, '\n');

test('kenmerk: alleen het vastgelegde stagingproject; nooit Huisplan, een ander project of een andere omgeving', () => {
  assert.deepEqual(kenmerkFouten(STAGING), []);
  assert.ok(HUISPLAN.length > 0);
  for (const r of HUISPLAN) assert.match(kenmerkFouten(r).join(), /Huisplan/);
  assert.match(kenmerkFouten('abcdefghijklmnopqrst').join(), /wijkt af/);
  assert.match(kenmerkFouten(STAGING, 'beta').join(), /hoort bij de omgeving staging/);
  for (const r of ['', undefined, 'KORT', STAGING.toUpperCase(), STAGING + 'x']) assert.ok(kenmerkFouten(r).length, String(r));
});

/** Het verzonnen bètakenmerk geweigerd: er staat nog geen bètaproject in omgevingen.json, of een ander. */
const GEEN_BETA = /Voor beta staat nog geen projectkenmerk|wijkt af/;

test('bèta (-Omgeving beta): alleen het vastgelegde bètaproject; zolang dat ontbreekt, geweigerd', () => {
  const O = JSON.parse(readFileSync(path.join(HIER, '../../../omgevingen.json'), 'utf8'));
  // Zonder vastgelegd bètaproject: elk kenmerk geweigerd (ook het verzonnen bètakenmerk hieronder).
  const ZONDER = { ...O, beta: { ...O.beta, supabaseRef: null } };
  assert.match(kenmerkFouten(BETA, 'beta', ZONDER).join(), /Voor beta staat nog geen projectkenmerk/);
  assert.match(kenmerkFouten(STAGING, 'beta', ZONDER).join(), /hoort bij de omgeving staging/);
  // Zoals het bestand nu is, met of zonder vastgelegd kenmerk: het verzonnen kenmerk en staging nooit.
  assert.match(kenmerkFouten(BETA, 'beta').join(), GEEN_BETA);
  assert.match(kenmerkFouten(STAGING, 'beta').join(), /hoort bij de omgeving staging/);
  // Met vastgelegd project (zoals na stap C3), met een verzonnen bètakenmerk: alleen dat project, staging en bèta nooit door elkaar.
  const MET_BETA = { ...O, beta: { ...O.beta, supabaseRef: BETA } };
  assert.deepEqual(kenmerkFouten(BETA, 'beta', MET_BETA), []);
  assert.match(kenmerkFouten(STAGING, 'beta', MET_BETA).join(), /hoort bij de omgeving staging/);
  assert.match(kenmerkFouten(BETA, 'staging', MET_BETA).join(), /hoort bij de omgeving beta/);
  assert.match(kenmerkFouten('abcdefghijklmnopqrst', 'beta', MET_BETA).join(), /wijkt af/);
  for (const r of HUISPLAN) assert.match(kenmerkFouten(r, 'beta', MET_BETA).join(), /Huisplan/);
  // Tegenproef: productie of een onbekende omgeving kan hier niet (zelfde lijst als -Omgeving in functies.ps1).
  assert.deepEqual(OMGEVINGEN, ['staging', 'beta']);
  for (const o of ['productie', 'acceptatie', '']) assert.match(kenmerkFouten(STAGING, o).join(), /omgeving moet staging of beta zijn/);
  assert.match(readFileSync(path.join(HIER, '../../staging/functies.ps1'), 'utf8'), /\[ValidateSet\('staging', 'beta'\)\]\[string\]\$Omgeving = 'staging'/);
});

test('de opdracht zelf: geweigerd vóór er iets gebeurt (bèta zonder kenmerk, productie, een Huisplan-project)', () => {
  const draai = (...a) => spawnSync(process.execPath, [path.join(HIER, '../../staging/functies.mjs'), ...a], { encoding: 'utf8' });
  for (const [args, tekst] of [[['vooraf', BETA, 'beta'], GEEN_BETA], [['vooraf', STAGING, 'beta'], /hoort bij de omgeving staging/],
    [['vooraf', STAGING, 'productie'], /omgeving moet staging of beta zijn/], [['na', BETA, 'beta'], GEEN_BETA],
    ...HUISPLAN.map(r => [['vooraf', r, 'beta'], /Huisplan/])]) {
    const r = draai(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stdout, /GEWEIGERD/);
    assert.match(r.stdout, tekst);
  }
});

test('functiemappen: precies de vier functies (gedeelde code telt niet mee)', () => {
  assert.deepEqual(mapFouten(['_gedeeld', ...FUNCTIES]), []);
  assert.match(mapFouten(['_gedeeld', ...FUNCTIES, 'proef']).join(), /functiemappen/);
  assert.match(mapFouten(['_gedeeld', 'stuur-code']).join(), /functiemappen/);
});

test('config.toml: elke functie met verify_jwt = false; de echte config klopt', () => {
  assert.deepEqual(configFouten(CONFIG), []);
  assert.match(configFouten(CONFIG.replace(/(\[functions\.mail-bezorging\]\n)verify_jwt = false/, '$1verify_jwt = true')).join(), /mail-bezorging zonder verify_jwt/);
  assert.match(configFouten(CONFIG.replace('[functions.stuur-code]', '[functions.iets-anders]')).join(), /mist \[functions\.stuur-code\]/);
});

test('git: niets ongecommit in functions/ of config.toml', () => {
  assert.deepEqual(gitFouten(''), []);
  assert.match(gitFouten(' M thuisplanner/supabase/functions/stuur-code/index.ts\n').join(), /niet-gecommitte/);
});

test('na het deployen: precies de functies van FUNCTIES, actief, verify_jwt uit; elke afwijking gemeld', () => {
  const goed = FUNCTIES.map((slug, i) => ({ slug, name: slug, status: 'ACTIVE', version: i + 1, verify_jwt: false }));
  assert.deepEqual(lijstFouten(goed), []);
  assert.match(lijstFouten(goed.slice(1)).join(), /functies online/);
  assert.match(lijstFouten([...goed, { slug: 'oud', status: 'ACTIVE', verify_jwt: false }]).join(), /functies online/);
  assert.match(lijstFouten(goed.map((x, i) => (i ? x : { ...x, verify_jwt: true }))).join(), /verify_jwt staat niet uit/);
  assert.match(lijstFouten(goed.map((x, i) => (i ? x : { ...x, verify_jwt: undefined }))).join(), /verify_jwt staat niet uit/);
  assert.match(lijstFouten(goed.map((x, i) => (i ? x : { ...x, status: 'THROTTLED' }))).join(), /status THROTTLED/);
  assert.match(lijstFouten({}).join(), /geen lijst/);
});

// Stap C op staging (29 november 2026) stopte met "Invalid hook config: auth.hook.send_email.secrets ...": de CLI leest de
// lokale config.toml (env(K1_HOOK_SECRET)), en in een werkmap zonder supabase/.env ontbrak die waarde. functies.ps1 zet nu,
// net als verbinding.ps1, alleen als er geen waarde is een eenmalige waarde in dit proces, en wist alleen die aan het eind.
const PS1 = readFileSync(path.join(HIER, '../../staging/functies.ps1'), 'utf8').replace(/\r\n/g, '\n');
test('functies.ps1: eenmalige hookwaarde voor de CLI vóór deploy en list, alleen de eigen waarde gewist', () => {
  const zet = PS1.indexOf('$script:tijdelijkHookGeheim = Zet-TijdelijkHookGeheim');
  assert.ok(zet > 0, 'Zet-TijdelijkHookGeheim wordt aangeroepen');
  assert.ok(zet > PS1.indexOf("if ($ok -cne \"deploy $Omgeving $Ref\")"), 'pas na de getypte bevestiging');
  assert.ok(zet < PS1.indexOf('functions deploy @functies --project-ref'), 'vóór functions deploy');
  assert.ok(zet < PS1.indexOf('functions list --project-ref'), 'vóór functions list');
  const eind = PS1.slice(PS1.indexOf('finally {\n  Remove-Item Env:SUPABASE_ACCESS_TOKEN'));
  assert.match(eind, /if \(\$script:tijdelijkHookGeheim\) \{ Remove-Item Env:K1_HOOK_SECRET/);
  // Nooit config push of iets anders dat Auth-instellingen naar het online project stuurt.
  const code = PS1.split('\n').filter(r => !r.trimStart().startsWith('#')).join('\n');
  assert.doesNotMatch(code, /config push|secrets set|--include-config/);
});

const PWSH = ['pwsh', 'powershell'].find(p => spawnSync(p, ['-NoProfile', '-Command', 'exit 0']).status === 0);
test('Zet-TijdelijkHookGeheim: juiste vorm voor de CLI (minstens 32 tekens), en een bestaande waarde blijft staan', { skip: !PWSH && 'geen PowerShell' }, () => {
  const fn = PS1.slice(PS1.indexOf('function Zet-TijdelijkHookGeheim'), PS1.indexOf('$script:tijdelijkHookGeheim = $false'));
  const draai = (env) => spawnSync(PWSH, ['-NoProfile', '-Command', `${fn}\n$g = Zet-TijdelijkHookGeheim; Write-Output "$g|$env:K1_HOOK_SECRET"`],
    { encoding: 'utf8', env: { ...process.env, K1_HOOK_SECRET: '', ...env } });
  const [gezet, waarde] = draai({}).stdout.trim().split('|');
  assert.equal(gezet, 'True');
  assert.match(waarde, /^v1,whsec_[A-Za-z0-9+/]{43}=$/);
  assert.notEqual(draai({}).stdout.trim().split('|')[1], waarde, 'elke keer een nieuwe waarde');
  assert.deepEqual(draai({ K1_HOOK_SECRET: 'v1,whsec_bestaand' }).stdout.trim().split('|'), ['False', 'v1,whsec_bestaand']);
});
