// Thuisplanner, de bèta inrichten (staging/beta-inrichten.mjs): alles met een nagebootste Supabase-API, Cloudflare, functies
// en database. Zonder netwerk en zonder echte geheimen; alle waarden hier worden ter plekke verzonnen.
//   node --test thuisplanner/supabase/tests/functies/beta-inrichten.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ALLE_GEHEIMEN, authVerschil, controleerRechten, functieUrl, invoerFouten, leesInvoer, maakApi, maakPlan, maakUit, nieuweWaarde, RECHTEN, Stop, uitvoeren, zetVault } from '../../staging/beta-inrichten.mjs';
import { FUNCTIES } from '../../staging/functies.mjs';
import { kanaalGeweigerd, openKanaal, leesRestanten, ruimRestantenOp } from '../../staging/scheiding.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const O = JSON.parse(readFileSync(path.join(HIER, '../../../omgevingen.json'), 'utf8'));
const HUISPLAN = [...readFileSync(path.join(HIER, '../../../../supabase/README.md'), 'utf8').matchAll(/`([a-z]{20})`/g)].map(m => m[1]);
const BETA = 'bbbbbbbbbbbbbbbbbbbb';
const OMGEVINGEN = { ...O, beta: { ...O.beta, supabaseRef: BETA } };
const APP = 'https://app.mijnthuisplanner.nl';
const hex = n => randomBytes(n).toString('hex');

const nieuweInvoer = (o = {}) => ({
  ref: BETA, token: 'sbp_' + hex(20), wachtwoord: 'Ww"' + hex(8), sitekey: '0x4AAAAAAA' + hex(7), turnstile: '0x4AAAAAAA' + hex(13),
  lettermint: 'lt' + hex(20), webhook: 'whsec_' + hex(16), pepper: nieuweWaarde(), bevestiging: `inrichten beta ${BETA}`, nietLeeg: false, ...o,
});

/** De Auth-instellingen van een nieuw project (wat Supabase standaard geeft, voor zover het telt). */
const standaardAuth = () => ({
  site_url: 'http://localhost:3000', uri_allow_list: '', disable_signup: false, external_email_enabled: true, external_phone_enabled: false,
  external_google_enabled: false, external_anonymous_users_enabled: false, mailer_autoconfirm: false, mailer_secure_email_change_enabled: true,
  mailer_otp_exp: 3600, mailer_otp_length: 8, jwt_exp: 3600, refresh_token_rotation_enabled: true, security_refresh_token_reuse_interval: 10,
  sessions_timebox: 0, sessions_inactivity_timeout: 0, sessions_single_per_user: false, rate_limit_token_refresh: 150, rate_limit_email_sent: 2,
  smtp_max_frequency: 60, hook_send_email_enabled: false, hook_send_email_uri: null, hook_send_email_secrets: null, security_captcha_enabled: false,
  security_captcha_provider: null, security_captcha_secret: null,
});

/** Een nagebootst online project. `kapot(methode, url)` mag een antwoord afdwingen of een fout gooien. */
function wereld({ invoer = nieuweInvoer(), kapot = () => null, leeg = [] } = {}) {
  const w = { auth: standaardAuth(), secrets: new Map(), vault: new Map(), verzoeken: [], sql: [], regels: [], stappen: [], webhooks: 0,
    publiek: 'sb_publishable_' + hex(12), beheer: 'sb_' + 'secret_' + hex(12), leeg };
  const antw = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
  const ondertekend = (kop, body) => {
    const s = w.secrets.get('K1_HOOK_SECRET');
    if (!s) return antw(200, { error: { http_code: 500, message: 'Niet ingesteld' } });
    const goed = 'v1,' + createHmac('sha256', Buffer.from(s.replace('v1,whsec_', ''), 'base64')).update(`${kop['webhook-id']}.${kop['webhook-timestamp']}.${body}`).digest('base64');
    if (kop['webhook-signature'] !== goed) return antw(401, { error: { http_code: 401, message: 'Ongeldige handtekening' } });
    w.webhooks++;
    return antw(200, {});
  };
  w.haal = async (url, init = {}) => {
    const methode = init.method ?? 'GET', kop = init.headers ?? {};
    w.verzoeken.push({ methode, url, body: init.body });
    assert.equal(init.redirect, 'error', 'nooit een omleiding volgen');
    const af = kapot(methode, url, init, w);
    if (af) return af;
    if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      return antw(200, { success: false, 'error-codes': [init.body.get('secret') === invoer.turnstile ? 'invalid-input-response' : 'invalid-input-secret'] });
    }
    const fn = functieUrl(BETA, '');
    if (url.startsWith(fn)) {
      const naam = url.slice(fn.length);
      if (naam === 'stuur-code') return ondertekend(kop, init.body);
      if (naam === 'stuur-uitnodiging') return antw(kop['x-thuisplanner-wachtrij'] === w.secrets.get('WACHTRIJ_GEHEIM') ? 202 : 401, {});
      if (naam === 'mail-bezorging?aanbieder=lettermint') {
        const t = kop['x-lettermint-delivery'];
        const goed = `t=${t},v1=` + createHmac('sha256', w.secrets.get('LETTERMINT_WEBHOOK_GEHEIM')).update(`${t}.${init.body}`).digest('hex');
        return antw(kop['x-lettermint-signature'] === goed ? 200 : 401, {});
      }
      throw new Error('onbekende functie ' + naam);
    }
    const basis = `https://api.supabase.com/v1/projects/${BETA}`;
    assert.ok(url.startsWith(basis), 'alleen het bètaproject: ' + url);
    assert.equal(kop.Authorization, `Bearer ${invoer.token}`);
    const body = init.body ? JSON.parse(init.body) : null;
    switch (`${methode} ${url.slice(basis.length)}`) {
      case 'GET ': return antw(200, { id: BETA, ref: BETA, name: 'thuisplanner-beta', region: 'eu-central-1', status: 'ACTIVE_HEALTHY' });
      case 'GET /functions': return antw(200, FUNCTIES.map(slug => ({ slug, status: 'ACTIVE', verify_jwt: false })));
      case 'GET /api-keys?reveal=true': return antw(200, [{ type: 'legacy', name: 'anon', api_key: 'x' }, { type: 'publishable', name: 'default', api_key: w.publiek }, { type: 'secret', name: 'default', api_key: w.beheer }]);
      case 'GET /config/database/pooler': return antw(200, [{ database_type: 'PRIMARY', db_host: 'aws-1-eu-central-1.pooler.supabase.com', db_port: 6543 }]);
      case 'GET /config/auth': return antw(200, w.auth);
      case 'PATCH /config/auth':
        if ('rate_limit_email_sent' in body && !w.auth.hook_send_email_enabled) return antw(400, { message: 'custom email provider required' });
        Object.assign(w.auth, body);
        return antw(200, w.auth);
      case 'GET /secrets': return antw(200, [...w.secrets.keys()].map(name => ({ name, value: 'hash' })));
      case 'POST /secrets': for (const s of body) w.secrets.set(s.name, s.value); return antw(201);
      default: throw new Error(`onverwacht verzoek ${methode} ${url}`);
    }
  };
  w.db = { query: async (sql, p = []) => {
    w.sql.push(sql);
    for (const x of p.flat()) if (typeof x === 'string' && x.length >= 40) assert.ok(!sql.includes(x), 'waarden alleen als parameter');
    if (/schema_migrations/.test(sql)) return { rows: [{ version: '1' }] };
    if (/from vault\.decrypted_secrets/.test(sql)) return { rows: [...w.vault].filter(([n]) => p[0].includes(n)).map(([name, waarde]) => ({ id: name, name, waarde })) };
    if (/vault\.create_secret/.test(sql)) { assert.ok(!w.vault.has(p[1])); w.vault.set(p[1], p[0]); }
    if (/vault\.update_secret/.test(sql)) w.vault.set(p[0], p[1]);
    if (/delete from private\.k1_webhooks/.test(sql)) w.webhooks -= p[0].length;
    return { rows: [] };
  } };
  const u = maakUit(t => w.regels.push(t));
  u.geheim(invoer.token, invoer.wachtwoord, invoer.turnstile, invoer.lettermint, invoer.webhook, invoer.pepper);
  w.ctx = (i = invoer) => ({ invoer: i, omgevingen: OMGEVINGEN, ...u, haal: w.haal, versies: ['1'], appUrl: APP, afzender: O.beta.mailAfzender, db: null,
    api: maakApi({ ref: i.ref, token: i.token, haal: w.haal, schoon: u.schoon }), wacht: async () => {}, verbind: async () => { w.verbonden = true; return w.db; },
    leeg: async () => w.leeg, restanten: async () => null, ruimOp: async () => { throw new Error('niet verwacht'); }, proef: async () => { w.stappen.push('proef'); return []; }, nacontrole: async () => { w.stappen.push('nacontrole'); },
    scheiding: async (_, args) => { w.stappen.push(['scheiding', ...args].join(' ')); } });
  w.schrijvend = () => w.verzoeken.filter(v => v.url.includes('api.supabase.com') && v.methode !== 'GET' && !['[]', '{}'].includes(v.body)).length + w.sql.filter(s => !/^select (version|id, name)|^select 1/.test(s)).length;
  w.invoer = invoer;
  return w;
}
/** Alles wat nooit zichtbaar mag zijn. */
const geheimenVan = w => [w.invoer.token, w.invoer.wachtwoord, w.invoer.turnstile, w.invoer.lettermint, w.invoer.webhook, w.invoer.pepper, w.beheer, ...w.vault.values(),
  ...['K1_PEPPER', 'K1_SLEUTEL', 'WACHTRIJ_GEHEIM', 'K1_HOOK_SECRET'].map(n => w.secrets.get(n))].filter(x => x && !x.startsWith('https://'));
const geenGeheim = (w, ...meer) => { const t = [...w.regels, ...meer].join('\n'); for (const g of geheimenVan(w)) assert.ok(!t.includes(g), 'een geheim staat in de uitvoer'); };

test('ander kenmerk (staging, Huisplan, onbekend) geweigerd vóór elke verbinding', async () => {
  assert.ok(HUISPLAN.length > 0);
  for (const ref of [O.staging.supabaseRef, ...HUISPLAN, 'abcdefghijklmnopqrst', '', undefined, `${BETA}/../x`]) {
    const w = wereld({ invoer: nieuweInvoer({ ref, bevestiging: `inrichten beta ${ref}` }) });
    await assert.rejects(uitvoeren(w.ctx()), Stop);
    assert.equal(w.verzoeken.length, 0);
    assert.ok(!w.verbonden);
  }
});

test('invoer: elke verkeerde of verwisselde waarde geweigerd, zonder de waarde te noemen', async () => {
  assert.deepEqual(invoerFouten(nieuweInvoer()), []);
  const g = nieuweInvoer();
  for (const [k, v] of [['token', 'sbp_kort'], ['token', undefined], ['wachtwoord', 'q7Zx'], ['sitekey', g.turnstile], ['turnstile', g.sitekey], ['lettermint', g.webhook],
    ['lettermint', g.token], ['webhook', g.lettermint]]) {
    const f = invoerFouten({ ...g, [k]: v });
    assert.equal(f.length, 1, k);
    if (v) assert.ok(!f[0].includes(v), k);
  }
  const w = wereld({ invoer: nieuweInvoer({ webhook: 'fout' }) });
  await assert.rejects(maakPlan(w.ctx()), /webhookgeheim/);
  assert.equal(w.verzoeken.length, 0);
});

test('onbekende Turnstile-sleutel geweigerd, en zonder antwoord van Cloudflare ook', async () => {
  const cf = codes => wereld({ kapot: (m, u) => (u.includes('siteverify') ? Response.json({ 'error-codes': codes }) : null) });
  for (const codes of [['invalid-input-secret'], []]) { const w = cf(codes); await assert.rejects(uitvoeren(w.ctx()), /Cloudflare/); assert.equal(w.schrijvend(), 0); }
});

test('vooraf leest alleen, en toont geen enkel geheim', async () => {
  const w = wereld();
  const plan = await maakPlan(w.ctx());
  assert.equal(w.schrijvend(), 0);
  assert.equal(plan.pepperNodig, true);
  assert.match(w.regels.join('\n'), /mailer_otp_length: 8 -> 10/);
  geenGeheim(w);
});

test('zonder bevestiging, of met een ongeldige pepper: niets gewijzigd', async () => {
  for (const o of [{ bevestiging: '' }, { bevestiging: 'ja' }, { pepper: null }, { pepper: 'kort' }]) {
    const w = wereld({ invoer: nieuweInvoer(o) });
    await assert.rejects(uitvoeren(w.ctx()), /niets gewijzigd/);
    assert.equal(w.schrijvend(), 0);
  }
});

test('niet leeg: geweigerd; met -NietLeeg wel, zonder proefverhuizing', async () => {
  const w = wereld({ leeg: ['auth.users: 1 rij'] });
  await assert.rejects(uitvoeren(w.ctx()), /niet leeg/);
  assert.equal(w.schrijvend(), 0);
  await uitvoeren(w.ctx({ ...w.invoer, nietLeeg: true }));
  assert.deepEqual(w.stappen, ['nacontrole', 'scheiding', 'scheiding --tegenproef sessie']);
});

test('alles: instellingen, elf geheimen en Vault staan goed; controles in volgorde; alleen openbare waarden terug', async () => {
  const w = wereld();
  const pages = await uitvoeren(w.ctx());
  assert.deepEqual([...w.secrets.keys()].sort(), [...ALLE_GEHEIMEN].sort());
  assert.equal(w.secrets.get('K1_PEPPER'), w.invoer.pepper);
  const eigen = ['K1_PEPPER', 'K1_SLEUTEL', 'WACHTRIJ_GEHEIM'].map(n => w.secrets.get(n));
  assert.equal(new Set(eigen).size, 3);
  for (const x of eigen) assert.equal(Buffer.from(x, 'base64').length, 32);
  assert.equal(w.vault.get('thuisplanner_wachtrij_geheim'), w.secrets.get('WACHTRIJ_GEHEIM'));
  assert.equal(w.vault.get('thuisplanner_wachtrij_url'), functieUrl(BETA, 'stuur-uitnodiging'));
  assert.equal(w.auth.hook_send_email_secrets, w.secrets.get('K1_HOOK_SECRET'));
  assert.equal(w.auth.security_captcha_secret, w.invoer.turnstile);
  assert.deepEqual(authVerschil(w.auth, { ref: BETA, appUrl: APP }), {});
  assert.equal(w.auth.rate_limit_email_sent, 100);
  assert.deepEqual(w.stappen, ['nacontrole', 'proef', 'scheiding', 'scheiding --tegenproef sessie']);
  assert.equal(w.webhooks, 0, 'de controlerij is weg');
  assert.deepEqual(pages, { VITE_SUPABASE_URL: `https://${BETA}.supabase.co`, VITE_SUPABASE_ANON_KEY: w.publiek, VITE_TURNSTILE_SITEKEY: w.invoer.sitekey });
  geenGeheim(w, JSON.stringify(pages));
});

test('opnieuw draaien: pepper, sleutel en wachtrijgeheim blijven staan; de hook blijft gelijk aan de functie', async () => {
  const w = wereld();
  await uitvoeren(w.ctx());
  const voor = new Map(w.secrets);
  await assert.rejects(uitvoeren(w.ctx()), /wordt niet vervangen/);
  await uitvoeren(w.ctx({ ...w.invoer, pepper: null }));
  for (const n of ['K1_PEPPER', 'K1_SLEUTEL', 'WACHTRIJ_GEHEIM']) assert.equal(w.secrets.get(n), voor.get(n), n);
  assert.equal(w.vault.get('thuisplanner_wachtrij_geheim'), w.secrets.get('WACHTRIJ_GEHEIM'));
  assert.equal(w.auth.hook_send_email_secrets, w.secrets.get('K1_HOOK_SECRET'));
});

test('tokenrechten: alles wat ontbreekt in één keer gemeld, vóór de database en zonder iets te wijzigen', async () => {
  const geweigerd = (m, u) => (m !== 'GET' && u.includes('api.supabase.com') ? new Response('{"message":"Missing required permission"}', { status: 403 }) : null);
  const w = wereld({ kapot: geweigerd });
  const e = await maakPlan(w.ctx()).then(() => null, x => x);
  assert.ok(e instanceof Stop);
  assert.match(e.message, /Edge function secrets: Read and write {3}\(geweigerd: POST \/secrets\)/);
  assert.match(e.message, /Auth config: Read and write, en Project settings: Read and write {3}\(geweigerd: PATCH \/config\/auth\)/);
  assert.ok(!w.verbonden);
  assert.equal(w.schrijvend(), 0);
  geenGeheim(w, e.message);
  await assert.rejects(maakPlan(wereld({ kapot: (m, u) => (u.includes('api.supabase.com') ? new Response('{}', { status: 401 }) : null) }).ctx()), /herkent het token niet/);
  await assert.rejects(maakPlan(wereld({ kapot: (m, u) => (m === 'POST' && u.endsWith('/secrets') ? new Response('{}', { status: 500 }) : null) }).ctx()), /met 500/);
  const o = wereld({ kapot: (m, u) => (m === 'POST' && u.endsWith('/secrets') ? new Response('{}', { status: 400 }) : null) });
  await controleerRechten(o.ctx().api, o.ctx().uit);
  assert.match(o.regels.join('\n'), /niet helemaal zeker: Edge function secrets/);
});

test('tokenrechten: de toets zelf verandert niets, en dekt elk verzoek van het programma', async () => {
  const w = wereld();
  const voor = JSON.stringify(w.auth);
  await maakPlan(w.ctx());
  assert.equal(JSON.stringify(w.auth), voor);
  assert.equal(w.secrets.size, 0);
  assert.equal(w.schrijvend(), 0);
  await uitvoeren(w.ctx());
  const basis = `https://api.supabase.com/v1/projects/${BETA}`;
  const gedekt = new Set(RECHTEN.map(([m, p]) => `${m} ${p}`));
  for (const v of w.verzoeken.filter(x => x.url.startsWith(basis))) assert.ok(gedekt.has(`${v.methode} ${v.url.slice(basis.length)}`), v.url);
});

test('restanten van een afgebroken scheidingsproef: vooraf alleen bewezen, na de bevestiging opgeruimd, dan alles', async () => {
  const restanten = { runs: ['21f51f4e84'], accounts: ['a', 'b'], huishoudens: ['h1', 'h2'] };
  const w = wereld({ leeg: ['auth.users: 2 rij(en)'] });
  const ctx = (over = []) => ({ ...w.ctx(), restanten: async () => restanten, ruimOp: async (_, r, __, o = {}) => {
    assert.equal(r, restanten);
    w.stappen.push(o.definitief ? 'opgeruimd' : 'proef-opruimen');
    if (o.definitief && !over.length) w.leeg = [];
    return over;
  } });
  await assert.rejects(maakPlan(ctx(['public.tasks: 1 rij(en)'])), /nog iets anders in het project; er wordt niets opgeruimd:\n- public\.tasks/);
  w.stappen.length = 0;
  assert.equal((await maakPlan(ctx())).isLeeg, true);
  assert.deepEqual(w.stappen, ['proef-opruimen']);
  assert.match(w.regels.join('\n'), /2 testaccount\(s\) en 2 testhuishouden\(s\) van run 21f51f4e84/);
  w.stappen.length = 0;
  await uitvoeren(ctx());
  assert.deepEqual(w.stappen.slice(0, 2), ['proef-opruimen', 'opgeruimd']);
  assert.equal(w.stappen.at(-1), 'scheiding --tegenproef sessie');
});

test('restanten: alleen als elk account en elk huishouden van de scheidingsproef is', async () => {
  const db = (mails, namen, testers = [], bestanden = []) => ({ query: async sql => ({ rows: /private\.testers/.test(sql) ? testers.map(email => ({ email }))
    : /storage\.objects/.test(sql) ? bestanden.map(name => ({ name })) : /auth\.users/.test(sql) ? mails.map((email, i) => ({ id: 'u' + i, email })) : namen.map((name, i) => ({ id: 'h' + i, name })) }) });
  const m = 'scheiding-a1-21f51f4e84@test.invalid', n = 'Scheiding A 21f51f4e84';
  assert.deepEqual(await leesRestanten(db([m], [n])), { runs: ['21f51f4e84'], accounts: ['u0'], huishoudens: ['h0'], bestanden: [] });
  assert.deepEqual((await leesRestanten(db([], [], [m]))).runs, ['21f51f4e84'], 'alleen een achtergebleven testpoortregel');
  assert.deepEqual((await leesRestanten(db([m], [n], [], ['h0/x/origineel']))).bestanden, ['h0/x/origineel']);
  assert.equal(await leesRestanten(db([m], [n], ['iemand@voorbeeld.nl'])), null);
  assert.equal(await leesRestanten(db([m], [n], [], ['h0/x/origineel', 'ander/x/origineel'])), null, 'een bestand van een ander huishouden');
  for (const [a, h] of [[[], []], [[m, 'iemand@voorbeeld.nl'], [n]], [[m], [n, 'Ons gezin']], [[m, null], [n]], [['x' + m], []], [[m + '.nl'], []], [[m], [n + ' '], []]]) {
    assert.equal(await leesRestanten(db(a, h)), null, JSON.stringify([a, h]));
  }
});

test('restanten opruimen: pas definitief als het project daarna leeg is, anders alles terug', async () => {
  let testers = null, bestanden = [];
  const speelOp = async (over, opties, stuk) => {
    const sql = [];
    const db = { query: async (s, p) => { sql.push(s); if (/private\.testers/.test(s)) testers = p[0]; if (stuk && /auth\.users/.test(s)) throw new Error('stuk'); return { rows: [] }; } };
    const uit = await ruimRestantenOp(db, { runs: ['21f51f4e84'], accounts: ['u'], huishoudens: ['h'], bestanden }, async () => (typeof over === 'function' ? over() : over), opties).catch(e => e.message);
    return [uit, sql[0], sql.at(-1)];
  };
  assert.deepEqual(await speelOp([], { definitief: true }), [[], 'begin', 'commit']);
  assert.deepEqual(testers, ['a1', 'a2', 'b1', 'b2'].map(n => `scheiding-${n}-21f51f4e84@test.invalid`), 'ook de testpoort, alleen van deze run');
  assert.deepEqual(await speelOp([]), [[], 'begin', 'rollback'], 'zonder definitief altijd terug');
  assert.deepEqual(await speelOp(['x'], { definitief: true }), [['x'], 'begin', 'rollback']);
  assert.deepEqual(await speelOp([], { definitief: true }, true), ['stuk', 'begin', 'rollback']);
  // Met bestanden: eerst de proef, dan pas de bestanden, dan definitief.
  bestanden = ['h/x/origineel'];
  let gewist = [];
  const wis = async p => { gewist = p; };
  const opslag = () => (gewist.length ? [] : ['storage.objects: 1 bestand(en)']);
  assert.deepEqual((await speelOp(opslag))[0], [], 'de proef rekent de herkende bestanden niet mee');
  assert.deepEqual(gewist, []);
  assert.deepEqual((await speelOp(() => ['public.tasks: 1', ...opslag()], { definitief: true, wis }))[0], ['public.tasks: 1']);
  assert.deepEqual(gewist, [], 'staat er iets anders, dan gaat er ook geen bestand weg');
  assert.deepEqual(await speelOp(opslag, { definitief: true, wis }), [[], 'begin', 'commit']);
  assert.deepEqual(gewist, bestanden);
});

test('het scheidingsscript leest en wijzigt geen tabellen met de beheersleutel', () => {
  const s = readFileSync(path.join(HIER, '../../staging/scheiding.mjs'), 'utf8');
  assert.ok(!/admin\s*\.(from|rpc)\(/.test(s), 'een nieuw Supabase-project geeft de service-rol geen tabelrechten');
});

test('halverwege gestopt: zegt wat wel en niet is gedaan; daarna opnieuw draaien maakt het af', async () => {
  for (const [naam, raak, wel] of [
    ['geheimen van de functies', (m, u, b) => m === 'POST' && u.endsWith('/secrets') && b !== '[]', /WEL gedaan: Vault/],
    ['inloginstellingen', (m, u, b) => m === 'PATCH' && b !== '{}', /WEL gedaan: Vault.*geheimen van de functies/],
  ]) {
    let stuk = true;
    const w = wereld({ kapot: (m, u, init, x) => (stuk && raak(m, u, init.body) ? new Response(`storing met ${x.invoer.token} en ${init.body}`, { status: 500 }) : null) });
    const e = await uitvoeren(w.ctx()).then(() => null, x => x);
    assert.ok(e instanceof Stop, naam);
    assert.match(e.message, wel);
    assert.match(e.message, /NIET gedaan: .*scheiding/);
    geenGeheim(w, e.message);
    assert.deepEqual(w.stappen, []);
    const vault = w.vault.get('thuisplanner_wachtrij_geheim');
    stuk = false;
    await uitvoeren(w.ctx({ ...w.invoer, pepper: w.secrets.has('K1_PEPPER') ? null : w.invoer.pepper }));
    assert.equal(w.secrets.get('WACHTRIJ_GEHEIM'), vault, 'het wachtrijgeheim uit Vault is hergebruikt');
    assert.equal(w.secrets.get('K1_PEPPER'), w.invoer.pepper);
  }
});

test('WACHTRIJ_GEHEIM zonder Vault: gemeld, en beide krijgen samen een nieuwe waarde', async () => {
  const w = wereld();
  w.secrets.set('WACHTRIJ_GEHEIM', 'oud');
  await uitvoeren(w.ctx());
  assert.match(w.regels.join('\n'), /Vault mist het: beide krijgen samen een NIEUWE waarde/);
  assert.notEqual(w.secrets.get('WACHTRIJ_GEHEIM'), 'oud');
  assert.equal(w.vault.get('thuisplanner_wachtrij_geheim'), w.secrets.get('WACHTRIJ_GEHEIM'));
});

test('een instelling die niet blijft staan, of een functie die de handtekening niet aanneemt: stop', async () => {
  const a = wereld({ kapot: (m, u, init, x) => { if (m === 'GET' && u.endsWith('/config/auth') && x.auth.hook_send_email_enabled) x.auth.mailer_otp_exp = 3600; return null; } });
  await assert.rejects(uitvoeren(a.ctx()), /mailer_otp_exp is 3600 in plaats van 600/);
  const b = wereld({ kapot: (m, u) => (u.includes('/functions/v1/mail-bezorging') ? new Response('{}', { status: 401 }) : null) });
  await assert.rejects(uitvoeren(b.ctx()), /mail-bezorging met handtekening: status 401/);
  assert.deepEqual(b.stappen, []);
  assert.equal(b.webhooks, 0);
});

test('een mislukte controle (nacontrole of scheiding) stopt de rest', async () => {
  const w = wereld();
  await assert.rejects(uitvoeren({ ...w.ctx(), nacontrole: async () => { throw new Stop('afwijking'); } }), /bij "nacontrole": afwijking/);
  assert.deepEqual(w.stappen, []);
});

test('inloginstellingen: andere methoden uit; strenger of ruimer dan het minimum blijft staan', () => {
  const v = authVerschil({ ...standaardAuth(), external_google_enabled: true, external_anonymous_users_enabled: true, saml_enabled: true, rate_limit_token_refresh: 300, smtp_max_frequency: 30 }, { ref: BETA, appUrl: APP });
  for (const k of ['external_google_enabled', 'external_anonymous_users_enabled', 'saml_enabled']) assert.deepEqual(v[k], [true, false], k);
  assert.ok(!('rate_limit_token_refresh' in v));
  assert.deepEqual(v.smtp_max_frequency, [30, 60]);
  assert.ok(!Object.keys(v).some(k => /secret/.test(k)), 'geheime velden worden niet getoond');
});

test('Vault: een fout draait beide waarden terug', async () => {
  const sql = [];
  const db = { query: async s => { sql.push(s); if (/create_secret/.test(s)) throw new Error('stuk'); return { rows: [] }; } };
  await assert.rejects(zetVault(db, { a: 'x', b: 'y' }), /stuk/);
  assert.equal(sql.at(-1), 'rollback');
});

test('het programma zelf: zonder invoer geweigerd, en staging nooit', () => {
  const draai = env => spawnSync(process.execPath, [path.join(HIER, '../../staging/beta-inrichten.mjs'), 'vooraf'], { encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env } });
  const g = nieuweInvoer();
  const r = draai({ KG_REF: O.staging.supabaseRef, KG_IN_TOKEN: g.token, PGPASSWORD: g.wachtwoord });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /niets gewijzigd[\s\S]*staging/);
  assert.ok(!(r.stdout + r.stderr).includes(g.token) && !(r.stdout + r.stderr).includes(g.wachtwoord));
  assert.equal(leesInvoer({}).pepper, null);
});

test('het script: elk geheim verborgen gevraagd, niets in argumenten of bestanden, alles gewist', () => {
  const s = readFileSync(path.join(HIER, '../../staging/beta-inrichten.ps1'), 'utf8');
  for (const n of ['KG_IN_TOKEN', 'PGPASSWORD', 'KG_IN_TURNSTILE', 'KG_IN_LETTERMINT', 'KG_IN_WEBHOOK']) assert.match(s, new RegExp(`\\$env:${n} = Read-Geheim `), n);
  assert.deepEqual([...s.matchAll(/^\s*node (.*)$/gm)].map(m => m[1].trim()), ['$programma vooraf', '$programma uitvoeren']);
  assert.match(s, /if \(-not \$Uitvoeren\) \{[\s\S]*?throw 'thuisplanner-gestopt'[\s\S]*\$programma uitvoeren/, 'de proefstand is standaard');
  assert.ok(!/Set-Content|Out-File|Add-Content|Start-Transcript|\$script\s*=/.test(s));
  assert.match(s, /finally \{\s*foreach \(\$n in \$namen\) \{ Remove-Item "Env:\$n"/);
  for (const m of s.matchAll(/\$env:(\w+) =/g)) assert.match(s.split('\n').find(r => r.startsWith('$namen')), new RegExp(`'${m[1]}'`), m[1]);
  // Het klembord alleen via de korte eigen thread: anders blijft het script eigenaar en hangt de wachtwoordmanager.
  const buiten = s.replace(/\r/g, '').replace(/Invoke-Klembord @'\n[\s\S]*?\n'@/g, '').replace(/Invoke-Klembord '[^'\n]*'/g, '');
  assert.ok(!buiten.includes('Windows.Forms.Clipboard'), 'klembord buiten Invoke-Klembord');
  assert.match(s, /ThreadOptions = 'UseNewThread'/);
  assert.ok(/^[\x00-\x7F]*$/.test(s), 'alleen ASCII (Windows PowerShell 5.1 zonder BOM)');
});

const PWSH = ['pwsh', 'powershell'].find(p => spawnSync(p, ['-NoProfile', '-Command', 'exit 0']).status === 0);
// De echte functies uit het script, met nagebootste vragen en een nagebootst klembord. Geeft de uitkomst en wat er gebeurde.
const speel = (opdracht, keuzes, plakken = [], stuk = 0) => {
  const pad = path.join(HIER, '../../staging/beta-inrichten.ps1').replace(/'/g, "''");
  const lijst = x => `[Collections.Queue]@(${x.map(w => `'${w}'`).join(',')})`;
  const r = spawnSync(PWSH, ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'
    $ast = [Management.Automation.Language.Parser]::ParseFile('${pad}', [ref]$null, [ref]$null)
    foreach ($f in $ast.FindAll({ param($a) $a -is [Management.Automation.Language.FunctionDefinitionAst] }, $true)) { . ([scriptblock]::Create($f.Extent.Text)) }
    $script:keuzes = ${lijst(keuzes)}; $script:plakken = ${lijst(plakken)}; $script:log = @(); $script:stuk = ${stuk}
    function Set-KlembordGeheim($w) { if ($script:stuk-- -gt 0) { throw 'bezet' }; $script:log += "zet:$w" }
    function Clear-Klembord { $script:log += 'wis' }
    function Read-Tekst($v) { if (-not $script:keuzes.Count) { throw 'te veel vragen' }; $script:keuzes.Dequeue() }
    function Read-Geheim($v) { if (-not $script:plakken.Count) { throw 'te veel vragen' }; $script:log += "vraag:$($v.Substring(0, 3))"; $script:plakken.Dequeue() }
    function Stop-Hier($reden) { throw "GESTOPT $reden" }
    $uit = try { ${opdracht}; 'goed' } catch { "$_" }
    'RESULTAAT ' + (@($uit) -join '/') + ' | ' + ($script:log -join ',')`], { encoding: 'utf8', env: { ...process.env, KG_IN_TOKEN: 'oud', KG_IN_WEBHOOK: 'oud' } });
  const regels = r.stdout.split(/\r?\n/);
  const uit = regels.find(x => x.startsWith('RESULTAAT '));
  assert.ok(uit, r.stdout + r.stderr);
  const scherm = regels.filter(x => x !== uit).join('\n');
  assert.ok(!/WaardeA/.test(scherm), 'de waarde staat op het scherm');
  return [...uit.slice('RESULTAAT '.length).split(' | '), scherm];
};
const skip = PWSH ? false : 'geen PowerShell';

test('K1_PEPPER bewaren: dezelfde waarde opnieuw kopiëren, verkeerd plakken en stoppen', { skip }, () => {
  const bewaar = "Confirm-Bewaard 'WaardeA'";
  assert.deepEqual(speel(bewaar, ['B'], ['WaardeA']).slice(0, 2), ['goed', 'zet:WaardeA,wis,vraag:Kop,wis']);
  assert.deepEqual(speel(bewaar, ['K', '', 'b'], ['WaardeA']).slice(0, 2), ['goed', 'zet:WaardeA,wis,zet:WaardeA,wis,zet:WaardeA,wis,vraag:Kop,wis'], 'K of alleen Enter: dezelfde waarde opnieuw');
  const [uit, , scherm] = speel(bewaar, ['B', 'B'], ['fout', 'WaardeA']);
  assert.equal(uit, 'goed', 'verkeerd plakken stopt niet meer');
  assert.match(scherm, /je plakte 4 tekens, het moeten er 7 zijn/);
  assert.match(speel(bewaar, ['B', 'S'], ['waardea'])[0], /^GESTOPT gestopt op jouw verzoek/, 'hoofdletters tellen');
  assert.equal(speel(bewaar, ['K', 'B'], ['WaardeA'], 1)[0], 'goed', 'een bezet klembord is te herhalen');
  assert.match(speel(bewaar, Array(10).fill('B'), Array(10).fill(''))[0], /^GESTOPT .*na tien keer/);
});

test('een bewaarde K1_PEPPER opnieuw gebruiken: alleen een waarde met de juiste vorm', { skip }, () => {
  const p = nieuweWaarde();
  assert.equal(speel('Read-Pepper', ['J'], [p])[0], p + '/goed');
  assert.equal(speel('Read-Pepper', ['N'])[0], '/goed', 'leeg = een nieuwe maken');
  const [uit, log, scherm] = speel('Read-Pepper', ['', 'J', 'j'], ['verkeerd', p]);
  assert.equal(uit, p + '/goed');
  assert.match(log, /^vraag:Kop,wis,vraag:Kop,wis$/, 'het klembord wordt na elke keer plakken gewist');
  assert.match(scherm, /je plakte 8 tekens, het moeten er 44 zijn/);
  assert.match(speel('Read-Pepper', ['S'])[0], /^GESTOPT/);
});

test('na een mislukte controle: één waarde opnieuw, de andere blijven staan', { skip }, () => {
  const herstel = 'Read-Herstel "melding" "gestopt, niets gewijzigd"; "$env:KG_IN_TOKEN+$env:KG_IN_WEBHOOK"';
  assert.deepEqual(speel(herstel, ['1', 'C'], ['nieuw']).slice(0, 2), ['nieuw+oud/goed', 'vraag:1/6']);
  assert.equal(speel(herstel, ['9', '6', 'c'], ['nieuw'])[0], 'oud+nieuw/goed');
  assert.equal(speel(herstel, [...Array(12).fill('x'), 'C'])[0], 'oud+oud/goed', 'veel andere antwoorden sluiten het script niet');
  assert.match(speel(herstel, ['S'])[0], /^GESTOPT .*niets gewijzigd/);
});

test('de bevestiging: een typefout mag over, zonder de precieze tekst wordt er niets uitgevoerd', { skip }, () => {
  const bevestig = "Confirm-Uitvoeren 'inrichten beta x'";
  assert.equal(speel(bevestig, ['Inrichten beta x', '', 'inrichten beta x'])[0], 'goed');
  assert.match(speel(bevestig, ['S'])[0], /^GESTOPT geen bevestiging/);
  assert.match(speel(bevestig, Array(5).fill('ja'))[0], /^GESTOPT geen bevestiging/);
});

test('scheiding: een opstartend Realtime mag opnieuw, een weigering telt meteen en een storing is geen bewijs', async () => {
  const fout = m => ['CHANNEL_ERROR', new Error(m)];
  const weigering = fout('Unauthorized: You do not have permissions to read from this Channel topic: household:x:0');
  const partitie = fout('MissingPartition: Realtime was unable to find the expected messages partition');
  const speel = async (antwoorden, o) => {
    let n = 0, weg = 0;
    const r = await openKanaal(() => ({ subscribe: cb => cb(...antwoorden[Math.min(n++, antwoorden.length - 1)]) }), async () => { weg++; }, { pauze: 0, ...o });
    return [r, n, weg];
  };
  let [r, n, weg] = await speel([partitie, fout('InitializingProjectConnection: Connecting to the project database'), ['TIMED_OUT'], ['SUBSCRIBED']]);
  assert.deepEqual([r.status, n, weg], ['SUBSCRIBED', 4, 3]);
  [r, n] = await speel([weigering, ['SUBSCRIBED']]);
  assert.deepEqual([r.status, n, kanaalGeweigerd(r)], ['CHANNEL_ERROR', 1, true], 'een weigering wordt nooit opnieuw geprobeerd');
  [r, n] = await speel([fout('iets anders'), ['SUBSCRIBED']]);
  assert.deepEqual([r.status, n, kanaalGeweigerd(r)], ['CHANNEL_ERROR', 1, false]);
  [r, n] = await speel([partitie], { ms: 0 });
  assert.deepEqual([r.status, n, kanaalGeweigerd(r)], ['CHANNEL_ERROR', 1, false], 'blijft het zo, dan faalt de controle');
  for (const s of ['SUBSCRIBED', 'TIMED_OUT', 'GEEN_ANTWOORD', 'CLOSED']) assert.equal(kanaalGeweigerd({ status: s }), false);
});
