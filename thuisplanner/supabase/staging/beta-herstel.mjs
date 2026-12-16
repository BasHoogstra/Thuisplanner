#!/usr/bin/env node
// Thuisplanner: het inrichten van de bèta afmaken als het stopte bij de scheidingsproef. Aangeroepen door beta-herstel.ps1
// (verborgen vragen). Zie het draaiboek §4b.
//
//   node beta-herstel.mjs vooraf      controleert of de eerdere stappen nog goed staan en wat er opgeruimd moet worden
//   node beta-herstel.mjs uitvoeren   na de getypte bevestiging (KG_BEVESTIGING): opruimen, scheiding, tegenproef, leegcontrole
//
// Invoer alleen via de omgeving van dit proces: KG_REF, KG_IN_TOKEN, PGPASSWORD. De beheer-API wordt alleen gelezen: geen
// geheim, inloginstelling, functie of databaserecht verandert. Staat een eerdere stap niet goed, dan stopt het.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openProject, startProgramma, voerStappenUit } from './beta-gedeeld.mjs';
import { ALLE_GEHEIMEN, authVerschil, draai, functieUrl, leesVault, maakApi, Stop } from './beta-inrichten.mjs';
import { leegFoutenVanProject } from './export.mjs';
import { lijstFouten } from './functies.mjs';
import { leesRestanten, ruimRestantenOp, wisBestanden } from './scheiding.mjs';

export const leesInvoer = env => ({ ref: env.KG_REF, token: env.KG_IN_TOKEN, wachtwoord: env.PGPASSWORD, bevestiging: env.KG_BEVESTIGING ?? '' });

/** Staan de eerdere stappen nog zoals beta-inrichten ze zette? Alleen lezen; noemt nooit een waarde van een geheim. */
export async function configuratieFouten(api, vault, { ref, appUrl }) {
  const f = lijstFouten(await api('GET', '/functions')).map(x => `functies: ${x}`);
  const er = new Set((await api('GET', '/secrets') ?? []).map(s => s.name));
  f.push(...ALLE_GEHEIMEN.filter(n => !er.has(n)).map(n => `het geheim ${n} staat er niet`));
  const auth = await api('GET', '/config/auth');
  if (typeof auth?.jwt_exp !== 'number') f.push('de inloginstellingen zijn niet te lezen');
  else f.push(...Object.keys(authVerschil(auth, { ref, appUrl })).map(k => `de inloginstelling ${k} wijkt af`));
  if (vault.thuisplanner_wachtrij_url?.waarde !== functieUrl(ref, 'stuur-uitnodiging')) f.push('Vault: het adres van de wachtrij ontbreekt of wijkt af');
  if (!/^[A-Za-z0-9+/]{43}=$/.test(vault.thuisplanner_wachtrij_geheim?.waarde ?? '')) f.push('Vault: het wachtrijgeheim ontbreekt of heeft een onverwachte vorm');
  return f;
}

/** Controleert alles en geeft het plan. Het opruimen wordt alleen geprobeerd en teruggedraaid. */
export async function maakPlan(ctx, invoer) {
  const p = await openProject(ctx, 'beta', invoer);
  if (!p.publiek) throw new Stop('de publieke API-sleutel is niet te lezen');
  const api = maakApi({ ref: p.ref, token: invoer.token, haal: ctx.haal, schoon: ctx.schoon });
  const vault = await leesVault(p.db);
  ctx.geheim(vault.thuisplanner_wachtrij_geheim?.waarde);
  const f = await configuratieFouten(api, vault, { ref: p.ref, appUrl: ctx.omgevingen.beta.appUrl.replace(/\/$/, '') });
  if (f.length) throw new Stop('een eerdere stap staat niet (meer) goed. Er is niets gewijzigd; eerst overleggen:\n- ' + f.join('\n- '));
  ctx.uit(`eerdere stappen: functies, ${ALLE_GEHEIMEN.length} geheimen (alleen de namen), inloginstellingen en Vault staan goed en blijven zo`);

  const nietLeeg = await leegFoutenVanProject(p.db);
  if (!nietLeeg.length) { ctx.uit('testgegevens: geen; het project is al leeg'); return { p, restanten: null }; }
  const restanten = await leesRestanten(p.db);
  if (!restanten) throw new Stop(`er staat iets in de bèta dat niet van de scheidingsproef is. Er wordt niets verwijderd:\n- ${nietLeeg.join('\n- ')}`);
  const over = await ruimRestantenOp(p.db, restanten, leegFoutenVanProject);
  if (over.length) throw new Stop(`naast de verzonnen testgegevens staat er nog iets anders. Er wordt niets verwijderd:\n- ${over.join('\n- ')}`);
  ctx.uit(`testgegevens: ${restanten.accounts.length} testaccount(s), ${restanten.huishoudens.length} testhuishouden(s) en ${restanten.bestanden.length} testbestand(en) van run ${restanten.runs.join(', ')}`);
  ctx.uit('proef met opruimen (teruggedraaid): daarna is het project helemaal leeg');
  return { p, restanten };
}

export async function uitvoeren(ctx, invoer) {
  if (invoer.bevestiging !== `herstel beta ${invoer.ref}`) throw new Stop('geen bevestiging gegeven. Er is niets gewijzigd');
  const { p, restanten } = await maakPlan(ctx, invoer);
  const scheiding = ctx.scheiding ?? (args => draai('scheiding.mjs', args, { KG_OMGEVING: 'beta', KG_REF: p.ref, KG_DB_URL: p.dbUrl,
    PGPASSWORD: p.wachtwoord, KG_ANON_KEY: p.publiek, KG_GEHEIME_SLEUTEL: p.beheer }, ctx.uit));
  await voerStappenUit(ctx, [
    ['verzonnen testgegevens opruimen', restanten && (async () => {
      const over = await ruimRestantenOp(p.db, restanten, leegFoutenVanProject, { definitief: true,
        wis: paden => wisBestanden(paden, { url: p.opslag, sleutel: p.beheer, haal: ctx.haal }) });
      if (over.length) throw new Stop('niet opgeruimd, want er staat nog iets anders: ' + over.join('; '));
    })],
    ['scheiding tussen twee verzonnen gezinnen', () => scheiding([])],
    ['tegenproef: de proef moet een verkeerde sessie zien (veel keer NIET IN ORDE hoort hier)', () => scheiding(['--tegenproef', 'sessie'])],
    ['het project is leeg', async () => {
      // De verbinding heeft tijdens de scheiding stilgestaan; is hij gesloten, dan een nieuwe.
      try { await p.db.query('select 1'); } catch { p.db = await ctx.verbind(p.dbUrl, p.wachtwoord); }
      const f = await leegFoutenVanProject(p.db);
      if (f.length) throw new Stop('niet leeg: ' + f.join('; '));
    }],
  ]);
  ctx.uit(['\nALLES GESLAAGD. Zet deze drie openbare waarden in Cloudflare Pages (thuisplanner-app, Production):',
    `  VITE_SUPABASE_URL = https://${p.ref}.supabase.co`, `  VITE_SUPABASE_ANON_KEY = ${p.publiek}`,
    '  VITE_TURNSTILE_SITEKEY = de openbare Turnstile-sitekey (0x4...) die je al hebt'].join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const werk = { vooraf: maakPlan, uitvoeren }[process.argv[2]];
  if (!werk) { console.log('gebruik: vooraf | uitvoeren (via beta-herstel.ps1)'); process.exitCode = 2; }
  else {
    const invoer = leesInvoer(process.env);
    startProgramma([invoer.token, invoer.wachtwoord], ctx => werk(ctx, invoer)).then(c => { process.exitCode = c; });
  }
}
