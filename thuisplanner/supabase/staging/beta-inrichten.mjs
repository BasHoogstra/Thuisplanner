#!/usr/bin/env node
// Thuisplanner: de bèta in één keer inrichten (B6, bundel III en de controles van bundel V die zonder app kunnen).
// Aangeroepen door beta-inrichten.ps1, die de geheimen bij verborgen vragen inleest. Zie het draaiboek §4b
// (docs/thuisplanner-beta-omgeving-draaiboek.md).
//
//   node beta-inrichten.mjs vooraf       alleen lezen: controles en het verschil oud/nieuw (nooit een geheim).
//                                        Uitkomst 0 = klaar om uit te voeren; 10 = idem, en K1_PEPPER moet nieuw gemaakt worden
//   node beta-inrichten.mjs uitvoeren    schrijven, teruglezen en controleren (na de getypte bevestiging, KG_BEVESTIGING)
//
// Invoer alleen via de omgeving van dit ene proces, nooit in argumenten of bestanden: KG_REF, KG_IN_TOKEN, PGPASSWORD,
// KG_IN_SITEKEY, KG_IN_TURNSTILE, KG_IN_LETTERMINT, KG_IN_WEBHOOK, bij uitvoeren ook KG_BEVESTIGING en (als die nog niet
// online staat) KG_IN_PEPPER. KG_IN_NIET_LEEG=1: er staan al testaccounts; dan geen proefverhuizing.
//
// Regels:
// - Alleen het kenmerk van `beta` in omgevingen.json; al het andere wordt geweigerd vóór er verbinding is.
// - Alle uitvoer gaat door `schoon`: elk bekend geheim wordt vervangen, ook in foutmeldingen van een dienst.
// - Opnieuw draaien mag. K1_PEPPER en K1_SLEUTEL blijven staan als ze er al zijn. Het wachtrijgeheim komt uit Vault als het
//   daar staat; anders krijgen Vault en WACHTRIJ_GEHEIM samen een nieuwe waarde. Het geheim van de mail-hook is elke keer
//   nieuw, in de functie en in Auth: alleen zo is zeker dat ze gelijk zijn.
// - Bij een fout stopt het, en meldt het wat wel en niet is gedaan. Het herstelt niets zelf.
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { herstelExport, leegFoutenVanProject, leesProefExport, onlineDoelControle, PROEF, schrijfExport } from './export.mjs';
import { FUNCTIES, kenmerkFouten, lijstFouten } from './functies.mjs';
import { leesRestanten, ruimRestantenOp, wisBestanden } from './scheiding.mjs';
import { leesOmgevingen, repoVersies, supabaseRoots, verbindingFouten } from './verbinding-controle.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
export const PEPPER_NODIG = 10;
export const CODES_TUSSENTIJD_S = 60;
export const MAILS_PER_UUR = 100;
export const VERVERSEN_MINSTENS = 150;
export const ALLE_GEHEIMEN = Object.freeze(['K1_PEPPER', 'K1_SLEUTEL', 'WACHTRIJ_GEHEIM', 'K1_HOOK_SECRET', 'K1_CAPTCHA', 'TURNSTILE_SECRET',
  'MAIL_ADAPTER', 'MAIL_AFZENDER', 'LETTERMINT_TOKEN', 'LETTERMINT_WEBHOOK_GEHEIM', 'APP_URL']);
/** Wachttijden (s) tussen pogingen: de functies krijgen nieuwe geheimen niet altijd meteen. */
const POGINGEN_S = [0, 3, 5, 10, 15, 30];

/** Een verwachte stop: de melding is voor het scherm. */
export class Stop extends Error {
  constructor(melding, status = null) { super(melding); this.status = status; }
}

// ---- Invoer ----------------------------------------------------------------------------------------

export const leesInvoer = env => ({
  ref: env.KG_REF, token: env.KG_IN_TOKEN, wachtwoord: env.PGPASSWORD, sitekey: env.KG_IN_SITEKEY, turnstile: env.KG_IN_TURNSTILE,
  lettermint: env.KG_IN_LETTERMINT, webhook: env.KG_IN_WEBHOOK, pepper: env.KG_IN_PEPPER || null, bevestiging: env.KG_BEVESTIGING ?? '',
  nietLeeg: env.KG_IN_NIET_LEEG === '1',
});

/** Vormfouten in de invoer, zonder ooit een waarde te noemen. Leeg = in orde. */
export function invoerFouten(i) {
  const f = [];
  const eis = (naam, waarde, ok, uitleg) => {
    if (!waarde) f.push(`${naam} ontbreekt`);
    else if (!ok(waarde)) f.push(`${naam}: ${uitleg} (${waarde.length} tekens ingevoerd)`);
  };
  eis('het Supabase-token', i.token, w => /^sbp_[0-9a-f]{40}$/.test(w), 'verwacht sbp_ en 40 tekens');
  eis('het databasewachtwoord', i.wachtwoord, w => w.length >= 8 && !/[\r\n]/.test(w), 'te kort');
  eis('de Turnstile-sitekey', i.sitekey, w => /^0x4[A-Za-z0-9_-]{15,27}$/.test(w), 'verwacht 0x4… van ongeveer 24 tekens; is dit de geheime sleutel?');
  eis('de geheime Turnstile-sleutel', i.turnstile, w => /^0x4[A-Za-z0-9_-]{28,60}$/.test(w), 'verwacht 0x4… van ongeveer 35 tekens; is dit de sitekey?');
  eis('het webhookgeheim van Lettermint', i.webhook, w => /^whsec_[A-Za-z0-9+/=_-]{16,}$/.test(w), 'verwacht whsec_…');
  eis('het Lettermint-token', i.lettermint, w => /^[A-Za-z0-9_.|-]{16,200}$/.test(w) && !/^(sbp_|sb_|whsec_|0x)/.test(w), 'dit lijkt geen Lettermint-token');
  return f;
}

const b64van32 = w => typeof w === 'string' && /^[A-Za-z0-9+/]{43}=$/.test(w);
export const nieuweWaarde = () => randomBytes(32).toString('base64');

/** Uitvoer zonder geheimen: elke bekende waarde (en alles wat op een geheim lijkt) wordt vervangen. */
export function maakUit(schrijf) {
  const geheimen = new Set();
  const schoon = tekst => {
    let t = String(tekst);
    for (const g of [...geheimen].sort((a, b) => b.length - a.length)) t = t.split(g).join('***');
    return t.replace(/\b(sbp_|sb_secret_|whsec_)[A-Za-z0-9+/=_-]+/g, '$1***').replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '***');
  };
  const geheim = (...w) => {
    for (const x of w) if (typeof x === 'string' && x.length >= 4) for (const v of [x, encodeURIComponent(x), JSON.stringify(x).slice(1, -1)]) geheimen.add(v);
  };
  return { uit: tekst => schrijf(schoon(tekst)), schoon, geheim };
}

// ---- Supabase Management API -------------------------------------------------------------------------

const API_PADEN = new Set(['', '/functions', '/secrets', '/api-keys?reveal=true', '/config/auth', '/config/database/pooler']);

/** Alleen deze paden, alleen dit project, nooit een omleiding. */
export function maakApi({ ref, token, haal = fetch, schoon = String }) {
  return async function api(methode, pad, body) {
    if (!API_PADEN.has(pad)) throw new Error(`onbekend API-pad ${pad}`);
    let r, tekst;
    try {
      r = await haal(`https://api.supabase.com/v1/projects/${ref}${pad}`, {
        method: methode, redirect: 'error', signal: AbortSignal.timeout(30000),
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      tekst = await r.text();
    } catch (e) { throw new Stop(`Supabase (${methode} ${pad || '/'}) gaf geen antwoord: ${schoon(e?.message ?? e).slice(0, 120)}`); }
    if (!r.ok) throw new Stop(`Supabase weigerde ${methode} ${pad || '/'} met ${r.status}: ${schoon(tekst).slice(0, 300)}`, r.status);
    try { return tekst ? JSON.parse(tekst) : null; } catch { return null; }
  };
}

/**
 * Alle toegang die het token nodig heeft: [methode, pad, body, recht zoals Supabase het bij het token noemt]. Uit de officiële
 * API-beschrijving (x-fga-permissions). Een test eist dat elk verzoek van dit programma hier in staat.
 * Het schrijfrecht wordt getoetst met een lege opdracht: nul geheimen, nul instellingen. Die verandert dus niets.
 */
export const RECHTEN = Object.freeze([
  ['GET', '', null, 'Project settings: Read and write'],
  ['GET', '/functions', null, 'Edge Functions: Read only'],
  ['GET', '/api-keys?reveal=true', null, 'API keys: Read only, en API key secrets: Read only'],
  ['GET', '/config/database/pooler', null, 'Connection pooling: Read only'],
  ['GET', '/config/auth', null, 'Auth config: Read and write'],
  ['GET', '/secrets', null, 'Edge function secrets: Read and write'],
  ['POST', '/secrets', [], 'Edge function secrets: Read and write'],
  ['PATCH', '/config/auth', {}, 'Auth config: Read and write, en Project settings: Read and write'],
]);

/** Toetst alle rechten in één keer en noemt alles wat ontbreekt. Wijzigt niets. */
export async function controleerRechten(api, uit) {
  const mist = new Map(), onzeker = [];
  for (const [methode, pad, body, recht] of RECHTEN) {
    try { await api(methode, pad, body); } catch (e) {
      if (e?.status === 401) throw new Stop('Supabase herkent het token niet (verlopen, ingetrokken of verkeerd geplakt)');
      if (e?.status === 403) mist.set(recht, [...(mist.get(recht) ?? []), `${methode} ${pad || '/'}`]);
      // Supabase keurt de lege opdracht zelf af: de toegang is dan al gecontroleerd, maar zeker is dat niet.
      else if (body && [400, 422].includes(e?.status)) onzeker.push(recht);
      else throw e;
    }
  }
  if (mist.size) {
    throw new Stop(['het Supabase-token mist rechten op dit project. Zet bij het token:', ...[...mist].map(([k, v]) => `${k}   (geweigerd: ${v.join(', ')})`)].join('\n- '));
  }
  uit(`tokenrechten: alle ${RECHTEN.length} verzoeken toegestaan${onzeker.length ? '; LET OP, niet helemaal zeker: ' + onzeker.join('; ') : ', ook schrijven'}`);
}

// ---- De gewenste stand ---------------------------------------------------------------------------------

export const functieUrl = (ref, naam) => `https://${ref}.supabase.co/functions/v1/${naam}`;

/**
 * De Auth-instellingen die moeten veranderen (zonder geheimen): { sleutel: [oud, nieuw] }. Strenger of ruimer dan het
 * gevraagde minimum blijft staan (tijd tussen codes, verversen). Elke andere inlogmethode die aan staat, gaat uit.
 */
export function authVerschil(nu, { ref, appUrl }) {
  const v = {};
  const zet = (k, w, goed = x => x === w) => { if (!goed(nu[k])) v[k] = [nu[k] ?? null, w]; };
  zet('site_url', appUrl, x => String(x ?? '').replace(/\/$/, '') === appUrl);
  zet('uri_allow_list', '', x => !x);
  zet('disable_signup', false);
  zet('external_email_enabled', true);
  zet('mailer_autoconfirm', false);
  zet('mailer_secure_email_change_enabled', true);
  zet('mailer_otp_exp', 600);
  zet('mailer_otp_length', 10);
  for (const k of Object.keys(nu)) if (/^external_.*_enabled$/.test(k) && k !== 'external_email_enabled') zet(k, false, x => !x);
  for (const k of ['saml_enabled', 'passkey_enabled']) if (k in nu) zet(k, false, x => !x);
  zet('jwt_exp', 3600);
  zet('refresh_token_rotation_enabled', true);
  zet('security_refresh_token_reuse_interval', 10);
  zet('sessions_timebox', 0, x => !x);
  zet('sessions_inactivity_timeout', 0, x => !x);
  zet('sessions_single_per_user', false, x => !x);
  zet('rate_limit_token_refresh', VERVERSEN_MINSTENS, x => x >= VERVERSEN_MINSTENS);
  zet('smtp_max_frequency', CODES_TUSSENTIJD_S, x => x >= CODES_TUSSENTIJD_S);
  zet('rate_limit_email_sent', MAILS_PER_UUR);
  zet('hook_send_email_enabled', true);
  zet('hook_send_email_uri', functieUrl(ref, 'stuur-code'));
  zet('security_captcha_enabled', true);
  zet('security_captcha_provider', 'turnstile');
  return v;
}

const VAULT = { url: 'thuisplanner_wachtrij_url', geheim: 'thuisplanner_wachtrij_geheim' };

export async function leesVault(db) {
  const { rows } = await db.query('select id, name, decrypted_secret as waarde from vault.decrypted_secrets where name = any($1)', [Object.values(VAULT)]);
  return Object.fromEntries(rows.map(r => [r.name, r]));
}

/** Beide Vault-waarden in één transactie; wat al goed staat, blijft staan. De waarden gaan als parameter mee. */
export async function zetVault(db, gewenst) {
  await db.query('begin');
  try {
    const nu = await leesVault(db);
    for (const [naam, waarde] of Object.entries(gewenst)) {
      if (!nu[naam]) await db.query('select vault.create_secret($1, $2)', [waarde, naam]);
      else if (nu[naam].waarde !== waarde) await db.query('select vault.update_secret($1, $2)', [nu[naam].id, waarde]);
    }
    await db.query('commit');
  } catch (e) { await db.query('rollback'); throw e; }
  const na = await leesVault(db);
  for (const [naam, waarde] of Object.entries(gewenst)) if (na[naam]?.waarde !== waarde) throw new Stop(`Vault: ${naam} staat er na het schrijven niet goed`);
}

// ---- Alleen lezen: de stand en het plan -------------------------------------------------------------------

/** Kent Cloudflare deze geheime sleutel? Met een nep-token: dat moet zelf worden geweigerd, de sleutel niet. */
async function turnstileFouten(geheim, haal) {
  let codes;
  try {
    const r = await haal('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({ secret: geheim, response: 'thuisplanner-controle' }) });
    codes = (await r.json())?.['error-codes'] ?? [];
  } catch { return ['de geheime Turnstile-sleutel kon niet bij Cloudflare worden gecontroleerd']; }
  if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret')) return ['Cloudflare kent de geheime Turnstile-sleutel niet'];
  return codes.includes('invalid-input-response') ? [] : ['Cloudflare gaf een onverwacht antwoord op de controle van de Turnstile-sleutel'];
}

/** Leest alles en geeft het plan; gooit Stop bij alles wat niet klopt. Wijzigt niets. */
export async function maakPlan(ctx) {
  const { invoer, api, uit, geheim } = ctx;
  const { ref } = invoer;
  const fouten = [...kenmerkFouten(ref, 'beta', ctx.omgevingen), ...invoerFouten(invoer)];
  if (fouten.length) throw new Stop(fouten.join('\n- '));
  const tf = await turnstileFouten(invoer.turnstile, ctx.haal);
  if (tf.length) throw new Stop(tf.join('\n- '));

  await controleerRechten(api, uit);
  const project = await api('GET', '');
  if ((project?.ref ?? project?.id) !== ref) throw new Stop('Supabase gaf een ander project terug dan het bètakenmerk');
  if (project.region !== 'eu-central-1') throw new Stop(`het project staat in ${project.region} in plaats van eu-central-1`);
  if (project.status !== 'ACTIVE_HEALTHY') throw new Stop(`het project is niet gezond (${project.status})`);
  uit(`project: ${project.name} (${ref}), ${project.region}, ${project.status}`);
  const lf = lijstFouten(await api('GET', '/functions'));
  if (lf.length) throw new Stop('de functies staan niet goed (eerst B5): ' + lf.join('; '));
  uit(`functies: ${FUNCTIES.length} actief`);

  const sleutels = await api('GET', '/api-keys?reveal=true') ?? [];
  geheim(...sleutels.filter(s => s.type !== 'publishable' && s.name !== 'anon').map(s => s.api_key));
  const kies = (soort, vorm) => {
    const k = sleutels.filter(s => s.type === soort && vorm.test(s.api_key ?? ''));
    return (k.find(s => s.name === 'default') ?? (k.length === 1 ? k[0] : null))?.api_key;
  };
  const publiek = kies('publishable', /^sb_publishable_[A-Za-z0-9_-]{8,}$/), beheer = kies('secret', /^sb_secret_[A-Za-z0-9_-]{8,}$/);
  if (!publiek || !beheer) throw new Stop('de nieuwe API-sleutels (publishable en secret, "default") zijn niet te lezen');

  const poolers = [await api('GET', '/config/database/pooler')].flat();
  const host = (poolers.find(p => p?.database_type === 'PRIMARY') ?? poolers[0])?.db_host;
  const dbUrl = `postgresql://postgres.${ref}@${host}:5432/postgres`;
  const vf = verbindingFouten(dbUrl, ref, invoer.wachtwoord);
  if (vf.length) throw new Stop(vf.join('\n- '));
  ctx.db = await ctx.verbind(dbUrl, invoer.wachtwoord);

  const versies = (await ctx.db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r => r.version);
  if (JSON.stringify(versies) !== JSON.stringify(ctx.versies ?? repoVersies())) throw new Stop(`online staan ${versies.length} migraties, en dat zijn niet precies die van deze repository`);
  const nietLeeg = await ctx.leeg(ctx.db);
  // Alleen restanten van een afgebroken scheidingsproef? Dan eerst bewijzen (teruggedraaid) dat het project daarna leeg is.
  let restanten = null;
  if (nietLeeg.length && !invoer.nietLeeg) {
    restanten = await ctx.restanten(ctx.db);
    if (restanten) {
      const over = await ctx.ruimOp(ctx.db, restanten, ctx.leeg);
      if (over.length) throw new Stop(`naast de verzonnen testgegevens staat er nog iets anders in het project; er wordt niets opgeruimd:\n- ${over.join('\n- ')}`);
    }
  }
  if (nietLeeg.length && !invoer.nietLeeg && !restanten) {
    throw new Stop(`het project is niet leeg. Staan er alleen testaccounts in, gebruik dan -NietLeeg (zonder proefverhuizing):\n- ${nietLeeg.join('\n- ')}`);
  }
  uit(`database: ${versies.length} migraties, ${restanten ? 'leeg, op verzonnen testgegevens na'
    : nietLeeg.length ? 'NIET leeg (toegestaan met -NietLeeg)' : 'leeg'}`);
  if (restanten) {
    uit(`  na je bevestiging eerst opgeruimd: ${restanten.accounts.length} testaccount(s) en ${restanten.huishoudens.length} testhuishouden(s) van run ${restanten.runs.join(', ')}`);
    uit('  proef vooraf (teruggedraaid): daarna is het project helemaal leeg');
  }

  const auth = await api('GET', '/config/auth');
  if (!auth || typeof auth.jwt_exp !== 'number') throw new Stop('de inloginstellingen zijn niet te lezen');
  const verschil = authVerschil(auth, { ref, appUrl: ctx.appUrl });
  const namen = new Set((await api('GET', '/secrets') ?? []).map(s => s.name));
  const er = n => namen.has(n);
  const vaultGeheim = (await leesVault(ctx.db))[VAULT.geheim]?.waarde ?? null;
  geheim(vaultGeheim);
  if (vaultGeheim !== null && !b64van32(vaultGeheim)) throw new Stop('het wachtrijgeheim in Vault heeft een onverwachte vorm; eerst overleggen');

  const regels = Object.entries(verschil).map(([k, [oud, nieuw]]) => `  ${k}: ${JSON.stringify(oud)} -> ${JSON.stringify(nieuw)}`);
  uit(`\nInloginstellingen die veranderen (${regels.length}):\n${regels.join('\n') || '  geen'}`);
  const wachtrij = vaultGeheim ? 'de waarde uit Vault, in beide gelijk'
    : er('WACHTRIJ_GEHEIM') ? 'WACHTRIJ_GEHEIM staat er, maar Vault mist het: beide krijgen samen een NIEUWE waarde' : 'nieuw, in beide gelijk';
  const eigen = ['TURNSTILE_SECRET', 'LETTERMINT_TOKEN', 'LETTERMINT_WEBHOOK_GEHEIM'];
  uit(['\nGeheimen (alleen namen):',
    `  K1_PEPPER: ${er('K1_PEPPER') ? 'staat er al, blijft staan' : 'nieuw, en te bewaren in je wachtwoordmanager'}`,
    `  K1_SLEUTEL: ${er('K1_SLEUTEL') ? 'staat er al, blijft staan' : 'nieuw'}`,
    `  WACHTRIJ_GEHEIM en Vault: ${wachtrij}`,
    '  K1_HOOK_SECRET en de mail-hook: samen een nieuwe waarde',
    `  ${eigen.join(', ')}: ${eigen.some(er) ? 'worden VERVANGEN door jouw invoer' : 'jouw invoer'}`,
    `  K1_CAPTCHA=aan, MAIL_ADAPTER=lettermint, MAIL_AFZENDER=${ctx.afzender}, APP_URL=${ctx.appUrl}`].join('\n'));
  return { publiek, beheer, dbUrl, verschil, namen, vaultGeheim, pepperNodig: !er('K1_PEPPER'), isLeeg: !nietLeeg.length || !!restanten, restanten };
}

// ---- Uitvoeren -------------------------------------------------------------------------------------------

/** Herhaalt een controle tot hij klopt; `probeer` geeft true of een uitleg. */
async function totGoed(ctx, naam, probeer) {
  let uitleg = '';
  for (const s of POGINGEN_S) {
    if (s) await ctx.wacht(s * 1000);
    try { const r = await probeer(); if (r === true) return; uitleg = r; } catch (e) { uitleg = ctx.schoon(e?.message ?? e).slice(0, 120); }
  }
  throw new Stop(`${naam}: ${uitleg}`);
}

const hmac = (sleutel, tekst, vorm) => createHmac('sha256', sleutel).update(tekst).digest(vorm);

/** De functies met de nieuwe geheimen: weigeren zonder handtekening, aannemen met de juiste. Er gaat geen mail uit. */
export async function controleerFuncties(ctx, g) {
  const post = (naam, kop, body, zoek = '') => ctx.haal(functieUrl(ctx.invoer.ref, naam) + zoek, { method: 'POST', redirect: 'error',
    signal: AbortSignal.timeout(20000), headers: { 'Content-Type': 'application/json', ...kop }, body });
  const status = async (verwacht, ...verzoek) => { const r = await post(...verzoek); return r.status === verwacht || `status ${r.status} in plaats van ${verwacht}`; };
  const nu = () => String(Math.floor(Date.now() / 1000));

  await totGoed(ctx, 'stuur-code zonder handtekening', () => status(401, 'stuur-code', {}, '{}'));
  // Een ondertekend verzoek voor een actie die Thuisplanner stil negeert: bewijst het hookgeheim, de servicesleutel en de
  // database, zonder mail. De functie bewaart de hash van het webhook-id 24 uur; die rij gaat meteen weer weg.
  const ids = [];
  try {
    await totGoed(ctx, 'stuur-code met handtekening', async () => {
      const id = `inrichten-${randomUUID()}`, t = nu(), body = JSON.stringify({ user: {}, email_data: { email_action_type: 'recovery' } });
      ids.push(id);
      const sleutel = Buffer.from(g.K1_HOOK_SECRET.replace(/^v1,whsec_/, ''), 'base64');
      const r = await post('stuur-code', { 'webhook-id': id, 'webhook-timestamp': t, 'webhook-signature': 'v1,' + hmac(sleutel, `${id}.${t}.${body}`, 'base64') }, body);
      const j = await r.json().catch(() => null);
      return (r.status === 200 && !!j && !j.error) || `status ${r.status}, fout ${j?.error?.http_code ?? 'onbekend'}`;
    });
  } finally {
    await ctx.db.query('delete from private.k1_webhooks where id_hash = any($1)', [ids.map(id => createHash('sha256').update(id).digest('hex'))]);
  }
  await totGoed(ctx, 'mail-bezorging met handtekening', () => {
    const t = nu(), body = JSON.stringify({ event: 'thuisplanner.inrichten', data: {} });
    const kop = { 'x-lettermint-delivery': t, 'x-lettermint-signature': `t=${t},v1=${hmac(g.LETTERMINT_WEBHOOK_GEHEIM, `${t}.${body}`, 'hex')}` };
    return status(200, 'mail-bezorging', kop, body, '?aanbieder=lettermint');
  });
  await totGoed(ctx, 'stuur-uitnodiging met het wachtrijgeheim', () => status(202, 'stuur-uitnodiging', { 'x-thuisplanner-wachtrij': g.WACHTRIJ_GEHEIM }, '{}'));
}

/**
 * De proefverhuizing: verzonnen gegevens schrijven, vergelijken en terugdraaien, met de code van export.mjs (proef-online).
 * De proefexport komt uit het lege project zelf, in een transactie die wordt teruggedraaid; er is dus geen lokale stack nodig.
 */
export async function proefverhuizing(db) {
  const map = mkdtempSync(path.join(os.tmpdir(), 'thuisplanner-proef-'));
  try {
    schrijfExport(map, await leesProefExport(db, { eisLeeg: true }), { omgeving: PROEF });
    const meldingen = [];
    const verschil = await herstelExport(db, map, meldingen, { controle: onlineDoelControle, waar: 'online', terugdraaien: true });
    if (verschil.length) throw new Stop('de proefverhuizing gaf verschillen (alles is teruggedraaid): ' + verschil.join('; '));
    return meldingen;
  } finally { rmSync(map, { recursive: true, force: true }); }
}

/** Alles, in vaste volgorde. Geeft de openbare waarden voor Pages; gooit Stop met wat wel en niet is gedaan. */
export async function uitvoeren(ctx) {
  const { invoer, api, uit, geheim } = ctx;
  const { ref } = invoer;
  if (invoer.bevestiging !== `inrichten beta ${ref}`) throw new Stop('geen bevestiging gegeven. Er is niets gewijzigd');
  const plan = await maakPlan(ctx);
  if (plan.pepperNodig && !b64van32(invoer.pepper)) throw new Stop('K1_PEPPER ontbreekt of heeft niet de juiste vorm. Er is niets gewijzigd');
  if (!plan.pepperNodig && invoer.pepper) throw new Stop('K1_PEPPER staat inmiddels al online en wordt niet vervangen. Er is niets gewijzigd; begin opnieuw');

  const g = {
    ...(plan.pepperNodig ? { K1_PEPPER: invoer.pepper } : {}),
    ...(plan.namen.has('K1_SLEUTEL') ? {} : { K1_SLEUTEL: nieuweWaarde() }),
    WACHTRIJ_GEHEIM: plan.vaultGeheim ?? nieuweWaarde(), K1_HOOK_SECRET: 'v1,whsec_' + nieuweWaarde(),
    K1_CAPTCHA: 'aan', TURNSTILE_SECRET: invoer.turnstile, MAIL_ADAPTER: 'lettermint', MAIL_AFZENDER: ctx.afzender,
    LETTERMINT_TOKEN: invoer.lettermint, LETTERMINT_WEBHOOK_GEHEIM: invoer.webhook, APP_URL: ctx.appUrl,
  };
  geheim(g.K1_PEPPER, g.K1_SLEUTEL, g.WACHTRIJ_GEHEIM, g.K1_HOOK_SECRET, g.K1_HOOK_SECRET.slice('v1,whsec_'.length));

  const alsLeeg = doe => (plan.isLeeg ? doe : null);
  const stappen = [
    ...(plan.restanten ? [['verzonnen testgegevens van de vorige poging opruimen', async () => {
      const over = await ctx.ruimOp(ctx.db, plan.restanten, ctx.leeg, { definitief: true,
        wis: paden => wisBestanden(paden, { url: `https://${ref}.supabase.co`, sleutel: plan.beheer, haal: ctx.haal }) });
      if (over.length) throw new Stop('er is niets opgeruimd, want er staat nog iets anders: ' + over.join('; '));
    }]] : []),
    ['Vault (wachtrij)', () => zetVault(ctx.db, { [VAULT.url]: functieUrl(ref, 'stuur-uitnodiging'), [VAULT.geheim]: g.WACHTRIJ_GEHEIM })],
    ['geheimen van de functies', async () => {
      await api('POST', '/secrets', Object.entries(g).map(([name, value]) => ({ name, value })));
      const er = new Set((await api('GET', '/secrets') ?? []).map(s => s.name));
      const mist = ALLE_GEHEIMEN.filter(n => !er.has(n));
      if (mist.length) throw new Stop('deze geheimen staan er niet: ' + mist.join(', '));
    }],
    ['inloginstellingen, mail-hook en captcha', async () => {
      // De mailgrens apart en als laatste: Supabase laat die pas toe als er een eigen verzending (de hook) is.
      const { rate_limit_email_sent: grens, ...rest } = Object.fromEntries(Object.entries(plan.verschil).map(([k, [, w]]) => [k, w]));
      await api('PATCH', '/config/auth', { ...rest, hook_send_email_enabled: true, hook_send_email_uri: functieUrl(ref, 'stuur-code'),
        hook_send_email_secrets: g.K1_HOOK_SECRET, security_captcha_enabled: true, security_captcha_provider: 'turnstile', security_captcha_secret: invoer.turnstile });
      if (grens !== undefined) await api('PATCH', '/config/auth', { rate_limit_email_sent: grens });
      const over = Object.entries(authVerschil(await api('GET', '/config/auth') ?? {}, { ref, appUrl: ctx.appUrl }));
      if (over.length) throw new Stop('na het schrijven wijkt nog af: ' + over.map(([k, [nu, w]]) => `${k} is ${JSON.stringify(nu)} in plaats van ${JSON.stringify(w)}`).join('; '));
    }],
    ['functies met de nieuwe geheimen', () => controleerFuncties(ctx, g)],
    ['nacontrole', () => ctx.nacontrole(plan)],
    ['proefverhuizing (wordt teruggedraaid)', alsLeeg(async () => { for (const m of await ctx.proef(ctx.db)) uit('  LET OP: ' + m); })],
    ['scheiding tussen twee verzonnen gezinnen', () => ctx.scheiding(plan, [])],
    ['tegenproef van de scheiding', () => ctx.scheiding(plan, ['--tegenproef', 'sessie'])],
    ['het project is nog leeg', alsLeeg(async () => {
      // De verbinding heeft tijdens de scheiding stilgestaan; is hij gesloten, dan een nieuwe.
      try { await ctx.db.query('select 1'); } catch { ctx.db = await ctx.verbind(plan.dbUrl, invoer.wachtwoord); }
      const f = await ctx.leeg(ctx.db);
      if (f.length) throw new Stop('niet leeg: ' + f.join('; '));
    })],
  ];
  const gedaan = [];
  for (const [n, [naam, doe]] of stappen.entries()) {
    if (!doe) { uit(`\n== ${n + 1}/${stappen.length} ${naam}: OVERGESLAGEN (project niet leeg)`); continue; }
    uit(`\n== ${n + 1}/${stappen.length} ${naam}`);
    try { await doe(); } catch (e) {
      throw new Stop([`bij "${naam}": ${e?.message ?? e}`, `WEL gedaan: ${gedaan.join('; ') || 'niets'}`, `NIET of maar deels gedaan: ${naam}`,
        `NIET gedaan: ${stappen.slice(n + 1).map(s => s[0]).join('; ') || 'niets'}`, 'Opnieuw proberen mag, na overleg: K1_PEPPER, K1_SLEUTEL en het wachtrijgeheim blijven staan als ze er al zijn.'].join('\n- '));
    }
    gedaan.push(naam);
    uit('   in orde');
  }
  return { VITE_SUPABASE_URL: `https://${ref}.supabase.co`, VITE_SUPABASE_ANON_KEY: plan.publiek, VITE_TURNSTILE_SITEKEY: invoer.sitekey };
}

// ---- Hoofdprogramma ----------------------------------------------------------------------------------------

/** Een ander script uit deze map, met in zijn omgeving alleen wat het nodig heeft; de uitvoer gaat door `uit`. */
export function draai(script, args, extra, uit, env = process.env) {
  const basis = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(KG_|PG|SUPABASE|DB_URL|OPSLAG_|LETTERMINT)/i.test(k)));
  return new Promise((klaar, mis) => {
    const p = spawn(process.execPath, [path.join(HIER, script), ...args], { env: { ...basis, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) {
      let rest = '';
      s.setEncoding('utf8');
      s.on('data', d => { const r = (rest + d).split('\n'); rest = r.pop(); for (const x of r) uit('  ' + x.trimEnd()); });
      s.on('end', () => { if (rest) uit('  ' + rest); });
    }
    p.on('error', mis);
    p.on('close', code => (code === 0 ? klaar() : mis(new Stop(`${[script, ...args].join(' ')} eindigde met ${code} (zie hierboven)`))));
  });
}

async function hoofd() {
  const opdracht = process.argv[2];
  if (!['vooraf', 'uitvoeren'].includes(opdracht)) { console.log('gebruik: vooraf | uitvoeren (via beta-inrichten.ps1)'); return 2; }
  const invoer = leesInvoer(process.env);
  const { uit, schoon, geheim } = maakUit(t => console.log(t));
  geheim(invoer.token, invoer.wachtwoord, invoer.turnstile, invoer.lettermint, invoer.webhook, invoer.pepper);
  const omgevingen = leesOmgevingen();
  const kindEnv = plan => ({ KG_OMGEVING: 'beta', KG_REF: invoer.ref, KG_DB_URL: plan.dbUrl, PGPASSWORD: invoer.wachtwoord, KG_ANON_KEY: plan.publiek });
  const ctx = {
    invoer, omgevingen, uit, schoon, geheim, haal: fetch, db: null,
    api: maakApi({ ref: invoer.ref, token: invoer.token, schoon }),
    appUrl: omgevingen.beta.appUrl.replace(/\/$/, ''), afzender: omgevingen.beta.mailAfzender,
    wacht: ms => new Promise(r => setTimeout(r, ms)),
    verbind: async (url, password) => {
      const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
      const c = new Client({ connectionString: url, password, ssl: { rejectUnauthorized: true, ca: supabaseRoots() }, application_name: 'thuisplanner-inrichten', keepAlive: true });
      c.on('error', () => { /* de volgende query meldt het */ });
      try { await c.connect(); } catch (e) { throw new Stop('verbinden met de database lukte niet (klopt het wachtwoord?): ' + schoon(e.message).slice(0, 160)); }
      return c;
    },
    leeg: leegFoutenVanProject, proef: proefverhuizing, restanten: leesRestanten, ruimOp: ruimRestantenOp,
    nacontrole: plan => draai('verbinding-controle.mjs', ['na'], kindEnv(plan), uit),
    scheiding: (plan, args) => draai('scheiding.mjs', args, { ...kindEnv(plan), KG_GEHEIME_SLEUTEL: plan.beheer }, uit),
  };
  try {
    if (opdracht === 'vooraf') {
      const plan = await maakPlan(ctx);
      uit('\nIN ORDE. Er is nog niets gewijzigd.');
      return plan.pepperNodig ? PEPPER_NODIG : 0;
    }
    const pages = await uitvoeren(ctx);
    uit('\nALLES GESLAAGD. Zet deze drie openbare waarden in Cloudflare Pages (thuisplanner-app, Production):');
    for (const [k, v] of Object.entries(pages)) uit(`  ${k} = ${v}`);
    return 0;
  } catch (e) {
    uit(`GESTOPT${opdracht === 'vooraf' ? ' (er is niets gewijzigd)' : ''}:\n- ${e instanceof Stop ? e.message : 'onverwachte fout: ' + (e?.message ?? e)}`);
    return 1;
  } finally { try { await ctx.db?.end(); } catch { /* al dicht */ } }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) hoofd().then(c => { process.exitCode = c; });
