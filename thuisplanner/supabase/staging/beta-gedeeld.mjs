// Thuisplanner: wat beta-afronden.mjs en beta-verhuizen.mjs delen. Het zware werk zit in de bestaande scripts (export.mjs,
// verwijderen.mjs, beta-inrichten.mjs); hier staat alleen het openen van een project, het stappenplan en de exportmap.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { draai, maakApi, maakUit, Stop } from './beta-inrichten.mjs';
import { exportMapFouten, haalBestanden, leesExport, schrijfExport } from './export.mjs';
import { kenmerkFouten } from './functies.mjs';
import { leesOmgevingen, repoVersies, supabaseRoots, verbindingFouten } from './verbinding-controle.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));

/**
 * Tabellen met alleen technische tellers en hashes van hoogstens enkele dagen (codes, grenzen, herhaalde verzoeken). Ze
 * ruimen zichzelf op, en mogen dus tussen een export en een vergelijking veranderen.
 */
export const TECHNISCH = Object.freeze(['private.k1_codes', 'private.k1_accounts', 'private.k1_webhooks', 'private.uitnodigingsmail_tellingen',
  'private.uitnodigingsmail_vroege_meldingen']);

/** Lezen in een transactie die de database zelf op alleen-lezen zet. */
export async function alleenLezend(db, doe) {
  await db.query('begin transaction isolation level repeatable read read only');
  try { return await doe(); } finally { await db.query('rollback'); }
}

/**
 * Opent het project van een omgeving: kenmerk en invoer eerst, dan de beheer-API (uitsluitend GET), dan de database.
 * ctx.projecten onthoudt de verbindingen, zodat het hoofdprogramma ze altijd sluit.
 */
export async function openProject(ctx, omgeving, { ref, token, wachtwoord }) {
  const fouten = kenmerkFouten(ref, omgeving, ctx.omgevingen);
  if (!/^sbp_[0-9a-f]{40}$/.test(token ?? '')) fouten.push('het Supabase-token: verwacht sbp_ en 40 tekens');
  if (!wachtwoord || wachtwoord.length < 8) fouten.push(`het databasewachtwoord van ${omgeving} ontbreekt of is te kort`);
  if (fouten.length) throw new Stop(fouten.join('\n- '));
  const api = maakApi({ ref, token, haal: ctx.haal, schoon: ctx.schoon });
  const project = await api('GET', '');
  if ((project?.ref ?? project?.id) !== ref) throw new Stop(`Supabase gaf een ander project terug dan het kenmerk van ${omgeving}`);
  if (project.region !== 'eu-central-1' || project.status !== 'ACTIVE_HEALTHY') throw new Stop(`${omgeving}: regio ${project.region}, status ${project.status}`);

  const sleutels = await api('GET', '/api-keys?reveal=true') ?? [];
  ctx.geheim(...sleutels.filter(s => s.type !== 'publishable' && s.name !== 'anon').map(s => s.api_key));
  const kies = soort => { const k = sleutels.filter(s => s.type === soort && s.api_key); return (k.find(s => s.name === 'default') ?? (k.length === 1 ? k[0] : null))?.api_key; };
  const beheer = kies('secret') ?? sleutels.find(s => s.type === 'legacy' && s.name === 'service_role')?.api_key;
  if (!beheer) throw new Stop(`${omgeving}: geen geheime API-sleutel te lezen (nodig voor de bestanden)`);

  const poolers = [await api('GET', '/config/database/pooler')].flat();
  const dbUrl = `postgresql://postgres.${ref}@${(poolers.find(p => p?.database_type === 'PRIMARY') ?? poolers[0])?.db_host}:5432/postgres`;
  const vf = verbindingFouten(dbUrl, ref, wachtwoord);
  if (vf.length) throw new Stop(vf.join('\n- '));
  const db = await ctx.verbind(dbUrl, wachtwoord);
  const p = { omgeving, ref, db, dbUrl, wachtwoord, publiek: kies('publishable'), beheer, opslag: `https://${ref}.supabase.co`, aangemaakt: project.created_at };
  ctx.projecten.push(p);
  const versies = (await db.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r => r.version);
  if (JSON.stringify(versies) !== JSON.stringify(repoVersies())) throw new Stop(`${omgeving}: ${versies.length} migraties online, en dat zijn niet precies die van deze repository`);
  ctx.uit(`${omgeving}: ${project.name} (${ref}), ${project.status}, ${versies.length} migraties`);
  return p;
}

/** Een export van alles, met de bestanden: één momentopname, alleen lezend, gecontroleerd na het schrijven. */
export async function maakExport(ctx, p, map) {
  const exp = await leesExport(p.db);
  if (exp.bestanden.length) exp.bestandenInhoud = await haalBestanden(exp.bestanden, { url: p.opslag, sleutel: p.beheer, haal: ctx.haal });
  mkdirSync(path.dirname(map), { recursive: true });
  const { manifest, sha256Manifest } = schrijfExport(map, exp, { omgeving: p.omgeving, ref: p.ref });
  ctx.uit(`   ${manifest.tabellen.reduce((a, t) => a + t.rijen, 0)} rijen en ${manifest.bestanden?.length ?? 0} bestand(en) in ${map}`);
  return { manifest, sha256Manifest };
}

/** Een export bevat persoonsgegevens: buiten de repository, en niet in een map die naar de cloud gaat. */
export function mapFouten(map, { nieuw = true } = {}) {
  const f = nieuw ? exportMapFouten(map) : (map && path.isAbsolute(map) ? [] : ['Geef een absolute map op.']);
  if (/[\\/](onedrive|dropbox|google drive|icloud)/i.test(String(map))) f.push('De map ligt in een cloudmap (OneDrive of vergelijkbaar); kies een map die alleen op deze computer staat.');
  return f;
}

/** Voert [naam, functie | null (overslaan)] uit. Een fout stopt alles, met wat wel en niet is gedaan. */
export async function voerStappenUit(ctx, stappen, extra = () => []) {
  const gedaan = [];
  for (const [n, [naam, doe]] of stappen.entries()) {
    ctx.uit(`\n== ${n + 1}/${stappen.length} ${naam}${doe ? '' : ': OVERGESLAGEN (niet nodig)'}`);
    if (!doe) continue;
    try { await doe(); } catch (e) {
      throw new Stop([`bij "${naam}": ${e?.message ?? e}`, `WEL gedaan: ${gedaan.join('; ') || 'niets'}`, `NIET of maar deels gedaan: ${naam}`,
        `NIET gedaan: ${stappen.slice(n + 1).filter(s => s[1]).map(s => s[0]).join('; ') || 'niets'}`, ...extra()].join('\n- '));
    }
    gedaan.push(naam);
    ctx.uit('   in orde');
  }
}

/** De nacontrole van verbinding-controle.mjs op de bèta (alleen lezend). */
export const nacontrole = (ctx, p) => draai('verbinding-controle.mjs', ['na'], { KG_OMGEVING: 'beta', KG_REF: p.ref, KG_DB_URL: p.dbUrl, PGPASSWORD: p.wachtwoord, KG_ANON_KEY: p.publiek ?? '' }, ctx.uit);

export const verberg = a => String(a ?? '(geen adres)').replace(/^(.).*@/, '$1…@');
/** Vangnet voor alle uitvoer, ook foutmeldingen van een dienst: van elk e-mailadres blijft alleen de eerste letter en het domein. */
export const zonderAdressen = tekst => String(tekst).replace(/[^\s@"'`<>()=,;:]+@[^\s@"'`<>()=,;:]+\.[^\s@"'`<>()=,;:]+/g, verberg);

/** Het hoofdprogramma om een opdracht heen: invoer verbergen, verbindingen sluiten, uitkomst 0, 1 of de `uitgang` van een Stop. */
export async function startProgramma(geheimen, werk) {
  const { uit, schoon, geheim } = maakUit(t => console.log(zonderAdressen(t)));
  geheim(...geheimen);
  const ctx = {
    uit, schoon, geheim, haal: fetch, omgevingen: leesOmgevingen(), projecten: [], nacontrole: p => nacontrole(ctx, p),
    verbind: async (url, password) => {
      const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
      const c = new Client({ connectionString: url, password, ssl: { rejectUnauthorized: true, ca: supabaseRoots() }, application_name: 'thuisplanner-beta', keepAlive: true });
      c.on('error', () => { /* de volgende query meldt het */ });
      try { await c.connect(); } catch (e) { throw new Stop('verbinden met de database lukte niet (klopt het wachtwoord?): ' + schoon(e.message).slice(0, 160)); }
      return c;
    },
  };
  try { await werk(ctx); return 0; } catch (e) {
    uit(`GESTOPT:\n- ${e instanceof Stop ? e.message : 'onverwachte fout: ' + (e?.message ?? e)}`);
    return e?.uitgang ?? 1;
  } finally { for (const p of ctx.projecten) { try { await p.db.end(); } catch { /* al dicht */ } } }
}
