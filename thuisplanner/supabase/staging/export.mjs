// Thuisplanner-staging: een controleerbare export van de gegevens vóór de migraties 12–16, en het terugzetten ervan in
// een LOKALE database (de hersteltoets). Zie docs/thuisplanner-staging-overstap.md, stap 2b.
//
// De export:
// - leest alleen, in één read-only transactie met één momentopname (repeatable read): de telling en de rijen horen dus
//   bij hetzelfde moment;
// - neemt alle gewone tabellen uit public en private mee, en uit auth alleen de accounts en identiteiten (geen sessies,
//   verversingstokens, eenmalige tokens of het auditlogboek);
// - schrijft per tabel één JSON-bestand en een manifest met de telling, de SHA-256 per bestand, de migratieversies en de
//   vingerafdruk van het schema. Het schema zelf is de repository: de migraties uit het manifest;
// - alleen naar een lege map buiten de repository: de export bevat persoonsgegevens (adressen, gehashte wachtwoorden).
//
// Het terugzetten (herstel) mag alleen in een database op deze computer (127.0.0.1 of localhost), met precies dezelfde
// migraties als in het manifest. Triggers en sleutelcontroles staan tijdens het terugzetten uit
// (session_replication_role = replica), zodat versies en tijden niet veranderen; daarna vergelijkt het per tabel de
// rijen met de export.
//
//   node export.mjs mapcontrole <map>    mag de export naar deze map? (vóór er verbinding is)
//   node export.mjs controleer <map>     controlesommen en tellingen van een export (zonder database)
//   DB_URL=postgresql://postgres:postgres@127.0.0.1:<poort>/postgres node export.mjs herstel <map>
//   DB_URL=... node export.mjs vergelijk <map>   alleen vergelijken, niets terugzetten
//   OPSLAG_URL=http://127.0.0.1:<poort> OPSLAG_SLEUTEL=<lokale service-rolsleutel> node export.mjs herstel-bestanden <map>
//   DB_URL=... OPSLAG_URL=... OPSLAG_SLEUTEL=... node export.mjs vergelijk-bestanden <map>   elk bestand op inhoud, niets extra
//
// Bestanden (Mijn spullen & Documenten, migratie 29): de Supabase-back-ups bevatten geen Storage-bestanden, dus de export
// neemt ze zelf mee. De lijst komt uit dezelfde momentopname (storage.objects in de bucket "documenten"); de bestanden
// zelf haalt de export daarna op met de service-rol (alleen als omgevingsvariabele, nooit in een bestand), naar
// <map>/bestanden/<pad>, met grootte en SHA-256 in het manifest. Zijn er bestanden en geen sleutel, dan weigert de
// export: een export zonder de bestanden is geen volledige export.
//
// Online terugzetten (F-2, de verhuizing van staging naar de bèta): alleen in het project van de omgeving "beta" uit
// thuisplanner/omgevingen.json. Gebruik herstel-online.ps1: die vraagt het wachtwoord (en de service-rolsleutel) bij een
// verborgen prompt en wist ze na afloop. Dezelfde terugzetlogica als herstel, en vóór er iets geschreven wordt:
// 1. het kenmerk uit DB_URL (db.<kenmerk>.supabase.co of de pooler-gebruiker postgres.<kenmerk>; een andere vorm wordt
//    geweigerd) moet precies beta.supabaseRef zijn: staging, productie, Huisplan, een ander kenmerk of een bèta zonder
//    vastgelegd kenmerk wordt geweigerd, vóór er verbinding is; TLS alleen met supabase-root-ca.crt;
// 2. precies de migraties en de schemavorm van het manifest;
// 3. het doel is leeg: elke tabel uit de export (public, private, auth.users, auth.identities) en de bucket documenten.
//    Alleen de vijf instellingentabellen die de migraties zelf vullen (SEED_TABELLEN) mogen die ene rij hebben; die
//    rij wordt, net als bij het lokale herstel, vervangen door de rij uit de export;
// 4. een getypte bevestiging "herstel beta <kenmerk>" (stdin, na de controles). De controles 2 en 3 lopen nog eens in de
//    schrijftransactie zelf, vóór het eerste delete.
//   DB_URL=postgresql://postgres.<kenmerk>@aws-…-eu-central-1.pooler.supabase.com:5432/postgres PGPASSWORD=… node export.mjs herstel-online <map>
//   DB_URL=... PGPASSWORD=... node export.mjs vergelijk-online <map>   alleen lezend
//   DB_URL=... PGPASSWORD=... node export.mjs proef-online <map>   (met bevestiging "proef beta <kenmerk>")
//   DB_URL=<lokaal> node export.mjs proefexport <map>   een export met alleen verzonnen gegevens, uit een lokale database
//
// proef-online is de generale repetitie (bundel V): precies dezelfde controles, hetzelfde schrijven en dezelfde vergelijking
// als herstel-online, maar alles in één transactie die altijd wordt teruggedraaid. Er hoeft dus niets te worden gewist.
// Alleen een proefexport mag erin; omgekeerd weigert herstel-online een proefexport.
//   OPSLAG_URL=https://<kenmerk>.supabase.co OPSLAG_SLEUTEL=… node export.mjs herstel-bestanden-online <map>   (met bevestiging)
//   DB_URL=... PGPASSWORD=... OPSLAG_URL=... OPSLAG_SLEUTEL=... node export.mjs vergelijk-bestanden-online <map>
// Bewust niet mee (zoals bij de export): sessies, verversingstokens, eenmalige tokens en het auditlogboek.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Kringverwijzing (verbinding-controle.mjs gebruikt de export): alleen functies, nooit bij het laden zelf aangeroepen.
import { isHuisplanRef, leesOmgevingen, omgevingFouten, supabaseRoots, verbindingFouten } from './verbinding-controle.mjs';

/** Headers voor de opslag met de service-rol: een nieuwe secret key (sb_secret_) alleen als apikey (in Authorization
 * weigert het platform hem), een oude service_role-sleutel ook als Bearer (F-1, de oude sleutels werken tot eind 2026). */
export const opslagKop = (sleutel) => (/^sb_secret_/.test(sleutel) ? { apikey: sleutel } : { apikey: sleutel, Authorization: `Bearer ${sleutel}` });

const HIER = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HIER, '../../..');
export const SOORT = 'thuisplanner-export';
export const AUTH_TABELLEN = ['auth.users', 'auth.identities'];
export const BUCKET = 'documenten';
export const BESTANDEN_MAP = 'bestanden';
/** Een pad zoals in de bucket: <uuid>/<uuid>/origineel. Iets anders wordt nooit gelezen of geschreven. */
const VEILIG_PAD = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/origineel$/;

const sha256 = s => createHash('sha256').update(s).digest('hex');
const ident = s => '"' + String(s).replace(/"/g, '""') + '"';
const tabelNaam = (schema, tabel) => `${ident(schema)}.${ident(tabel)}`;
const bestandVoor = naam => naam.replace(/[^a-z0-9_.]/gi, '_') + '.json';

/** Mag de export naar deze map? Leeg = in orde. Absoluut, buiten de repository, en nog niet bestaand of leeg. */
export function exportMapFouten(map, repo = REPO) {
  if (!map || !path.isAbsolute(map)) return ['Geef een absolute map op (buiten de repository).'];
  const m = path.resolve(map), r = path.resolve(repo);
  const binnen = (a, b) => { const rel = path.relative(b, a); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
  if (binnen(m, r) || binnen(r, m)) return ['De map ligt in (of boven) de repository: een export met persoonsgegevens hoort daar nooit.'];
  if (existsSync(m) && readdirSync(m).length) return ['De map bestaat al en is niet leeg.'];
  return [];
}

/** De tabellen in de export: alle gewone tabellen in public en private, plus de accounts en identiteiten uit auth. */
async function tabellen(client) {
  const { rows } = await client.query(`
    select n.nspname as schema, c.relname as tabel
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and not c.relispartition
      and (n.nspname in ('public', 'private') or (n.nspname || '.' || c.relname) = any ($1))
    order by (n.nspname = 'auth') desc, n.nspname, c.relname`, [AUTH_TABELLEN]);
  return rows;
}

/** Kolommen die terug te zetten zijn (geen gegenereerde kolommen), in volgorde. */
async function kolommen(client, schema, tabel) {
  const { rows } = await client.query(`
    select a.attname from pg_attribute a
    where a.attrelid = $1::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
    order by a.attnum`, [tabelNaam(schema, tabel)]);
  return rows.map(r => r.attname);
}

/** De rijen van één tabel, in een vaste volgorde, als JSON-tekst (dezelfde vorm bij export en vergelijken). */
async function rijenTekst(client, schema, tabel, kols) {
  const lijst = kols.map(ident).join(', ');
  const { rows } = await client.query(
    `select coalesce(json_agg(r order by r::text), '[]'::json)::text as rijen, count(*)::int as aantal
     from (select ${lijst} from only ${tabelNaam(schema, tabel)}) r`);
  return { tekst: rows[0].rijen, aantal: rows[0].aantal };
}

/**
 * De vorm van het Thuisplanner-schema: per schema (public, private) het aantal relaties, functies en policies, en per
 * tabel de kolommen. Die komt uit de migraties en is dus lokaal en online gelijk; andere schema's (extensies, auth)
 * verschillen tussen gehost en lokaal en tellen niet mee.
 */
export async function schemaVorm(client) {
  const { rows: tellingen } = await client.query(`
    select n.nspname as schema,
      (select count(*)::int from pg_class c where c.relnamespace = n.oid and c.relkind in ('r','v','m','p')) as relaties,
      (select count(*)::int from pg_proc p where p.pronamespace = n.oid) as functies,
      (select count(*)::int from pg_policy pol join pg_class c on c.oid = pol.polrelid where c.relnamespace = n.oid) as policies
    from pg_namespace n where n.nspname in ('public', 'private') order by 1`);
  const { rows: kols } = await client.query(`
    select n.nspname || '.' || c.relname as tabel, string_agg(a.attname || ':' || format_type(a.atttypid, a.atttypmod), ',' order by a.attnum) as kolommen
    from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where n.nspname in ('public', 'private') and c.relkind in ('r', 'p') group by 1 order by 1`);
  return { tellingen, kolommen: kols };
}

/** Lees alles voor de export, in één read-only momentopname. */
export async function leesExport(client) {
  await client.query('begin transaction isolation level repeatable read read only');
  try { return await leesInhoud(client); } finally { await client.query('rollback'); }
}

/** De inhoud van de export, binnen de lopende transactie van de aanroeper. */
async function leesInhoud(client) {
  const wie = (await client.query(`select current_setting('server_version') as versie, now() as moment`)).rows[0];
  const versies = (await client.query(`select to_regclass('supabase_migrations.schema_migrations') is not null as er`)).rows[0].er
    ? (await client.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r => r.version) : [];
  const uit = [];
  for (const { schema, tabel } of await tabellen(client)) {
    const kols = await kolommen(client, schema, tabel);
    const { tekst, aantal } = await rijenTekst(client, schema, tabel, kols);
    const telling = Number((await client.query(`select count(*) as n from only ${tabelNaam(schema, tabel)}`)).rows[0].n);
    if (telling !== aantal) throw new Error(`telling van ${schema}.${tabel} wijkt af binnen één momentopname`);
    uit.push({ naam: `${schema}.${tabel}`, kolommen: kols, rijenTekst: tekst, aantal });
  }
  return { versie: wie.versie, moment: new Date(wie.moment).toISOString(), versies, schema: await schemaVorm(client), tabellen: uit,
    bestanden: await bestandenLijst(client) };
}

/** De waarde van `omgeving` in het manifest van een proefexport. */
export const PROEF = 'proef';

/**
 * Een export met alleen verzonnen gegevens, uit een LOKALE database met alle migraties. In één transactie die altijd wordt
 * teruggedraaid: eerst alle tabellen leeg (dus niets van wat er lokaal stond gaat mee), dan een paar verzonnen rijen, dan
 * lezen. De instellingentabellen krijgen de standaardwaarden van de migraties. Zonder bestanden.
 *
 * eisLeeg (beta-inrichten.mjs, op het nog lege bètaproject zelf): eerst alle tabellen vergrendelen, en weigeren als er ook
 * maar één rij met gegevens staat. Zo wordt er nooit iets van een gebruiker verwijderd, ook niet binnen de transactie.
 */
export async function leesProefExport(client, { eisLeeg = false } = {}) {
  await client.query('begin');
  try {
    await client.query('set local session_replication_role = replica');
    await client.query("set local lock_timeout = '10s'");
    if (eisLeeg) {
      await client.query(`lock table ${(await tabellen(client)).map(t => `only ${tabelNaam(t.schema, t.tabel)}`).join(', ')} in exclusive mode`);
      const f = await leegFoutenVanProject(client);
      if (f.length) throw new Error('het project is niet leeg, er is niets geschreven: ' + f.join('; '));
    }
    const aanwezig = await tabellen(client);
    for (const { schema, tabel } of aanwezig) await client.query(`delete from only ${tabelNaam(schema, tabel)}`);
    // Een database die een migratie nog niet heeft, mist ook haar instellingentabel.
    for (const naam of SEED_TABELLEN.filter(n => aanwezig.some(t => `${t.schema}.${t.tabel}` === n))) await client.query(`insert into ${tabelNaam(...naam.split('.'))} (id) values (1)`);
    for (const sql of PROEF_RIJEN) await client.query(sql);
    return { ...await leesInhoud(client), bestanden: [] };
  } finally {
    await client.query('rollback');
  }
}

const proefId = n => `'00000000-0000-4000-8000-${String(n).padStart(12, '0')}'`;
/** Verzonnen rijen: twee accounts met identiteit, een huishouden met leden (ook een kind), boodschappen, taken en een afspraak. */
const PROEF_RIJEN = [
  ...[1, 2].flatMap(n => [
    `insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values (${proefId(n)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'proef${n}@example.invalid', now(),
        '{"provider":"email","providers":["email"]}', '{}', now(), now())`,
    `insert into auth.identities (id, user_id, provider, provider_id, identity_data, created_at, updated_at)
      values (${proefId(10 + n)}, ${proefId(n)}, 'email', ${proefId(n)}, jsonb_build_object('sub', ${proefId(n)}::text, 'email', 'proef${n}@example.invalid'), now(), now())`,
  ]),
  `insert into public.households (id, name, created_by) values (${proefId(20)}, 'Proefgezin "één" ☀', ${proefId(1)})`,
  `insert into public.household_members (id, household_id, user_id, display_name, kind, role, color, legacy_ids, linked_at) values
    (${proefId(31)}, ${proefId(20)}, ${proefId(1)}, 'Proef Een', 'adult', 'owner', '#336699', '{}', now()),
    (${proefId(32)}, ${proefId(20)}, ${proefId(2)}, 'Proef Twee', 'adult', 'member', null, '{}', now()),
    (${proefId(33)}, ${proefId(20)}, null, 'Proefkind', 'child', 'member', null, '{oud-1,oud-2}', null)`,
  `insert into public.shopping_items (id, household_id, name) values (${proefId(41)}, ${proefId(20)}, 'Proefmelk'), (${proefId(42)}, ${proefId(20)}, 'Crème ''fraîche''')`,
  `insert into public.tasks (id, household_id, title, due_date, assignee_member_id) values
    (${proefId(51)}, ${proefId(20)}, 'Proeftaak', '2026-12-21', ${proefId(31)}), (${proefId(52)}, ${proefId(20)}, 'Proeftaak ooit', null, null)`,
  `insert into public.events (id, household_id, owner_member_id, start_date, start_time, end_time) values
    (${proefId(61)}, ${proefId(20)}, ${proefId(31)}, '2026-12-21', '09:00', '10:30')`,
];

/** De bestanden in de bucket "documenten" (pad, grootte, type), in dezelfde momentopname. Zonder Storage: geen. */
export async function bestandenLijst(client) {
  if (!(await client.query(`select to_regclass('storage.objects') is not null as er`)).rows[0].er) return [];
  return (await client.query(`select name as pad, (metadata->>'size')::bigint as grootte, metadata->>'mimetype' as type
    from storage.objects where bucket_id = $1 order by name`, [BUCKET])).rows.map(x => ({ pad: x.pad, grootte: Number(x.grootte), type: x.type }));
}

/** De bestanden ophalen met de service-rol (url en sleutel alleen in het geheugen). Geeft een Map pad -> bytes. */
export async function haalBestanden(lijst, { url, sleutel, haal = fetch }) {
  const uit = new Map();
  for (const b of lijst) {
    if (!VEILIG_PAD.test(b.pad)) throw new Error('onverwacht pad in de bucket (niet <uuid>/<uuid>/origineel)');
    const r = await haal(`${url}/storage/v1/object/${BUCKET}/${b.pad}`, { headers: opslagKop(sleutel), cache: 'no-store' });
    if (!r.ok) throw new Error(`een bestand kon niet worden opgehaald (status ${r.status}); er is niets geschreven`);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length !== b.grootte) throw new Error('een bestand heeft niet de grootte uit de momentopname; maak de export opnieuw');
    uit.set(b.pad, bytes);
  }
  return uit;
}

/** Schrijf de export en het manifest, en controleer direct wat er staat. */
export function schrijfExport(map, exp, meta = {}) {
  const fouten = exportMapFouten(map);
  if (fouten.length) throw new Error(fouten.join(' '));
  mkdirSync(map, { recursive: true });
  const lijst = [];
  for (const t of exp.tabellen) {
    const bestand = bestandVoor(t.naam);
    const inhoud = `{"tabel":${JSON.stringify(t.naam)},"kolommen":${JSON.stringify(t.kolommen)},"rijen":${t.rijenTekst}}\n`;
    writeFileSync(path.join(map, bestand), inhoud);
    lijst.push({ naam: t.naam, bestand, rijen: t.aantal, sha256: sha256(inhoud) });
  }
  // Bestanden: alle bestanden uit de momentopname, of geen export.
  const bestanden = [];
  for (const b of exp.bestanden ?? []) {
    const bytes = exp.bestandenInhoud?.get(b.pad);
    if (!bytes) throw new Error('de export mist de bestanden van Mijn spullen & Documenten (geen service-rolsleutel meegegeven?)');
    const doel = path.join(map, BESTANDEN_MAP, ...b.pad.split('/'));
    mkdirSync(path.dirname(doel), { recursive: true });
    writeFileSync(doel, bytes);
    bestanden.push({ pad: b.pad, grootte: bytes.length, type: b.type, sha256: sha256(bytes) });
  }
  const manifest = { soort: SOORT, ...meta, gemaakt: exp.moment, postgres: exp.versie, migraties: exp.versies, schema: exp.schema, tabellen: lijst,
    ...(bestanden.length ? { bestanden } : {}) };
  writeFileSync(path.join(map, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  const c = controleerExport(map);
  if (c.fouten.length) throw new Error('De export klopt na het schrijven niet: ' + c.fouten.join('; '));
  return { manifest, sha256Manifest: sha256(readFileSync(path.join(map, 'manifest.json'))) };
}

/** Controlesommen, tellingen en vorm van een export (zonder database). */
export function controleerExport(map) {
  const fouten = [];
  let manifest;
  try { manifest = JSON.parse(readFileSync(path.join(map, 'manifest.json'), 'utf8')); } catch { return { fouten: ['manifest.json ontbreekt of is onleesbaar'] }; }
  if (manifest.soort !== SOORT) fouten.push('manifest.json is geen Thuisplanner-export');
  for (const t of manifest.tabellen ?? []) {
    let inhoud;
    try { inhoud = readFileSync(path.join(map, t.bestand)); } catch { fouten.push(`${t.bestand} ontbreekt`); continue; }
    if (sha256(inhoud) !== t.sha256) { fouten.push(`${t.bestand}: controlesom wijkt af`); continue; }
    const j = JSON.parse(inhoud.toString('utf8'));
    if (j.tabel !== t.naam || !Array.isArray(j.rijen) || j.rijen.length !== t.rijen) fouten.push(`${t.bestand}: telling of tabel wijkt af`);
  }
  for (const b of manifest.bestanden ?? []) {
    if (!VEILIG_PAD.test(b.pad)) { fouten.push('onverwacht pad in het manifest'); continue; }
    let bytes;
    try { bytes = readFileSync(path.join(map, BESTANDEN_MAP, ...b.pad.split('/'))); } catch { fouten.push(`bestand ${b.pad} ontbreekt`); continue; }
    if (bytes.length !== b.grootte || sha256(bytes) !== b.sha256) fouten.push(`bestand ${b.pad}: controlesom of grootte wijkt af`);
  }
  // Geen bestanden die niet in het manifest staan (ook niet in de bestandenmap).
  const bekend = new Set((manifest.bestanden ?? []).map(b => path.join(BESTANDEN_MAP, ...b.pad.split('/'))));
  const loop = (rel) => readdirSync(path.join(map, rel)).flatMap(f => { const p = path.join(rel, f); return statSync(path.join(map, p)).isDirectory() ? loop(p) : [p]; });
  const losse = existsSync(path.join(map, BESTANDEN_MAP)) ? loop(BESTANDEN_MAP).filter(p => !bekend.has(p)) : [];
  const extra = readdirSync(map).filter(f => f !== 'manifest.json' && f !== BESTANDEN_MAP && !(manifest.tabellen ?? []).some(t => t.bestand === f));
  if (extra.length || losse.length) fouten.push('onbekende bestanden in de map: ' + [...extra, ...losse].join(', '));
  return { fouten, manifest };
}

/**
 * De bestanden terugzetten in een LOKALE Storage (na herstel van de rijen), met de lokale service-rol. Nooit overschrijven:
 * staat er al een object op dat pad, dan moet het precies hetzelfde zijn (dan overgeslagen), anders stopt het.
 */
export async function herstelBestanden(map, { url, sleutel, haal = fetch, online = false, omgevingen }) {
  const uf = opslagUrlFouten(url, { online, omgevingen });
  if (uf.length) throw new Error(uf.join(' '));
  const { fouten, manifest } = controleerExport(map);
  if (fouten.length) throw new Error('de export klopt niet: ' + fouten.join('; '));
  let n = 0;
  const basis = url.replace(/\/$/, '');
  const kop = opslagKop(sleutel);
  for (const b of manifest.bestanden ?? []) {
    const bytes = readFileSync(path.join(map, BESTANDEN_MAP, ...b.pad.split('/')));
    const er = await haal(`${basis}/storage/v1/object/${BUCKET}/${b.pad}`, { headers: kop, cache: 'no-store' });
    if (er.ok) {
      if (sha256(Buffer.from(await er.arrayBuffer())) !== b.sha256) throw new Error('op een pad staat al een ander bestand; er is niets overschreven');
      continue;
    }
    const r = await haal(`${url.replace(/\/$/, '')}/storage/v1/object/${BUCKET}/${b.pad}`, { method: 'POST', body: bytes,
      headers: { ...opslagKop(sleutel), 'Content-Type': b.type || 'application/octet-stream', 'x-upsert': 'false' } });
    if (!r.ok) throw new Error(`een bestand kon niet worden teruggezet (status ${r.status})`);
    n++;
  }
  return n;
}

/**
 * Na het terugzetten van de bestanden: staat elk bestand uit de export er, met precies dezelfde bytes (SHA-256), en staat
 * er in de bucket niets anders (met `client`: de paden in storage.objects). Geeft de verschillen; leeg = gelijk.
 */
export async function vergelijkBestanden(map, { url, sleutel, haal = fetch, client = null, online = false, omgevingen }) {
  const uf = opslagUrlFouten(url, { online, omgevingen });
  if (uf.length) throw new Error(uf.join(' '));
  const { fouten, manifest } = controleerExport(map);
  if (fouten.length) throw new Error('de export klopt niet: ' + fouten.join('; '));
  const basis = url.replace(/\/$/, '');
  const kop = opslagKop(sleutel);
  const verschil = [];
  const verwacht = manifest.bestanden ?? [];
  for (const b of verwacht) {
    const r = await haal(`${basis}/storage/v1/object/${BUCKET}/${b.pad}`, { headers: kop, cache: 'no-store' });
    if (!r.ok) { verschil.push(`${b.pad}: ontbreekt (status ${r.status})`); continue; }
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length !== b.grootte || sha256(bytes) !== b.sha256) verschil.push(`${b.pad}: andere inhoud (grootte of SHA-256)`);
  }
  if (client) {
    const paden = (await client.query('select name from storage.objects where bucket_id = $1 order by name', [BUCKET])).rows.map(r => r.name);
    const bekend = new Set(verwacht.map(b => b.pad));
    for (const p of paden) if (!bekend.has(p)) verschil.push(`${p}: staat in de bucket maar niet in de export`);
    if (paden.length !== verwacht.length && !verschil.length) verschil.push(`aantal bestanden ${paden.length} in plaats van ${verwacht.length}`);
  }
  return verschil;
}

/** Alleen een database op deze computer. */
export function lokaalFouten(url) {
  if (!/^postgres(ql)?:\/\/[^@/]*@(127\.0\.0\.1|localhost):\d+\/postgres$/.test(url || '')) return ['DB_URL moet een database op deze computer zijn (127.0.0.1 of localhost).'];
  return [];
}

// ---- Online terugzetten (F-2): alleen in het bètaproject, en alleen als dat nog leeg is. Zuivere controles. ----

/** De enige omgeving waarin online teruggezet mag worden. */
export const ONLINE_DOEL = 'beta';

/**
 * De tabellen die de migraties zelf vullen met één rij (id = 1, de instellingen en grenzen van het project):
 * private.instellingen (20261021120000), private.k1_grenzen (20261022120000), private.uitnodigingsmail_grenzen
 * (20261125120000), private.k1_verzending (20261202120000) en private.meldingen_config (20261221120000). Een vers project heeft die rij al; daarom mag daar ten
 * hoogste één rij staan. Bij het terugzetten wordt die rij, net als bij het lokale herstel, vervangen door de rij uit de
 * export (dus de schakelaars, grenzen en de uitnodigingssleutel van staging). De nacontrole na de verhuizing toont de
 * schakelaars; zie het draaiboek. Een test houdt deze lijst gelijk aan de migraties.
 */
export const SEED_TABELLEN = Object.freeze(['private.instellingen', 'private.k1_grenzen', 'private.k1_verzending', 'private.meldingen_config', 'private.uitnodigingsmail_grenzen']);
/**
 * Bezorgmeldingen van Lettermint over een onbekende mail: alleen bericht-id, uitkomst en tijdstip, hoogstens een dag
 * bewaard. Staging en de bèta delen één Lettermint-project, dus een melding van staging kan hier op elk moment bijkomen.
 * Zulke rijen zijn geen gegevens van een gebruiker: ze maken een doel niet "vol" en mogen bij het terugzetten weg.
 */
export const VROEGE_MELDINGEN = 'private.uitnodigingsmail_vroege_meldingen';

/** Het projectkenmerk uit DB_URL: directe host db.<kenmerk>.supabase.co (gebruiker postgres) of de pooler-gebruiker postgres.<kenmerk>. Anders null. */
export function kenmerkUitDbUrl(url) {
  let u;
  try { u = new URL(url || ''); } catch { return null; }
  if (u.protocol !== 'postgresql:' && u.protocol !== 'postgres:') return null;
  const gebruiker = decodeURIComponent(u.username);
  const direct = u.hostname.match(/^db\.([a-z]{20})\.supabase\.co$/);
  if (direct && gebruiker === 'postgres') return { ref: direct[1], vorm: 'direct' };
  const pooler = gebruiker.match(/^postgres\.([a-z]{20})$/);
  if (pooler && u.hostname.endsWith('.pooler.supabase.com')) return { ref: pooler[1], vorm: 'pooler' };
  return null;
}

/** Hoort dit kenmerk bij het bètaproject (en is het geen Huisplan-project)? verwacht: KG_REF van de wrapper, als die er is. */
function betaKenmerkFouten(ref, { omgevingen, verwacht } = {}) {
  if (!/^[a-z]{20}$/.test(ref || '')) return ['het kenmerk is geen projectkenmerk van 20 kleine letters.'];
  if (isHuisplanRef(ref)) return ['het kenmerk is een Huisplan-project.'];
  const f = omgevingFouten(ONLINE_DOEL, ref, omgevingen);
  if (verwacht !== undefined && verwacht !== ref) f.push('KG_REF (-Ref) wijkt af van het kenmerk in de verbinding.');
  return f;
}

/** Mag er online worden teruggezet met deze DB_URL? Geeft { ref, fouten }; vóór er verbinding is. */
export function onlineDoelFouten(url, wachtwoord, { omgevingen, verwacht } = {}) {
  const k = kenmerkUitDbUrl(url);
  if (!k) return { ref: null, fouten: ['DB_URL heeft een onbekende vorm. Alleen postgresql://postgres@db.<kenmerk>.supabase.co:5432/postgres of de session pooler postgresql://postgres.<kenmerk>@aws-…-eu-central-1.pooler.supabase.com:5432/postgres, zonder wachtwoord.'] };
  const f = betaKenmerkFouten(k.ref, { omgevingen, verwacht });
  if (k.vorm === 'pooler') f.push(...verbindingFouten(url, k.ref, wachtwoord));
  else {
    const u = new URL(url);
    if (u.password) f.push('Er staat een wachtwoord in DB_URL; dat hoort alleen in PGPASSWORD.');
    if (u.port !== '5432') f.push('Poort 5432.');
    if (u.pathname !== '/postgres') f.push('De database moet postgres zijn.');
    if (u.search) f.push('Geen extra parameters in de verbinding.');
    if (!wachtwoord) f.push('PGPASSWORD is niet gezet (herstel-online.ps1 vraagt het wachtwoord).');
  }
  return { ref: k.ref, fouten: [...new Set(f)] };
}

/** OPSLAG_URL: lokaal (127.0.0.1/localhost) of, online, precies https://<bèta-kenmerk>.supabase.co. Leeg = in orde. */
export function opslagUrlFouten(url, { online = false, omgevingen, verwacht } = {}) {
  if (!online) return /^https?:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(url || '') ? [] : ['OPSLAG_URL moet een Supabase op deze computer zijn'];
  const m = String(url || '').match(/^https:\/\/([a-z]{20})\.supabase\.co\/?$/);
  if (!m) return ['OPSLAG_URL moet precies https://<bèta-kenmerk>.supabase.co zijn.'];
  return betaKenmerkFouten(m[1], { omgevingen, verwacht });
}

/** Precies dezelfde migratieversies als in het manifest. */
export function migratieFouten(versies, manifest, waar = 'lokale') {
  return Array.isArray(manifest?.migraties) && JSON.stringify(versies) === JSON.stringify(manifest.migraties) ? []
    : [`de ${waar} migraties ${JSON.stringify(versies)} zijn niet die van de export ${JSON.stringify(manifest?.migraties)}`];
}

/**
 * Bevat het doel nog geen gebruikersgegevens? tellingen: { '<schema>.<tabel>': rijen, 'storage.objects': bestanden in de
 * bucket documenten }. Elke tabel uit de export moet leeg zijn (SEED_TABELLEN: ten hoogste de ene rij van de migratie),
 * auth.users en auth.identities moeten in de export staan, en de bucket moet leeg zijn. Leeg = in orde.
 */
export function doelLeegFouten(tellingen, manifest) {
  const f = [];
  const namen = (manifest?.tabellen ?? []).map(t => t.naam);
  for (const a of AUTH_TABELLEN) if (!namen.includes(a)) f.push(`${a} staat niet in de export; de controle op een leeg doel kan dan niet`);
  for (const naam of namen) {
    const n = tellingen?.[naam];
    if (typeof n !== 'number') f.push(`${naam}: niet geteld in het doel`);
    else if (naam === VROEGE_MELDINGEN) continue;
    else if (SEED_TABELLEN.includes(naam) ? n > 1 : n > 0) f.push(`${naam}: ${n} rij(en) in het doel; het doel moet leeg zijn`);
  }
  if (tellingen?.['storage.objects'] !== 0) f.push(`storage.objects: ${tellingen?.['storage.objects'] ?? 'niet geteld'} bestand(en) in de bucket ${BUCKET}; die moet leeg zijn`);
  return f;
}

/** Een proefexport hoort alleen bij proef-online, en elke andere export juist nooit. Leeg = in orde. */
export function proefFouten(manifest, proef) {
  const is = manifest?.omgeving === PROEF;
  if (proef && !is) return ['proef-online neemt alleen een proefexport (export.mjs proefexport), nooit echte gegevens.'];
  if (!proef && is) return ['dit is een proefexport met verzonnen gegevens; die gaat alleen met proef-online.'];
  return [];
}

/** De getypte bevestiging: precies "herstel beta <kenmerk>" (bij proef-online: "proef beta <kenmerk>"). */
export function bevestigingFouten(antwoord, ref, werk = 'herstel') {
  if (!/^[a-z]{20}$/.test(ref || '')) return ['geen kenmerk om te bevestigen'];
  const verwacht = `${werk} ${ONLINE_DOEL} ${ref}`;
  return String(antwoord ?? '').trim() === verwacht ? [] : [`geen bevestiging: typ precies '${verwacht}'`];
}

/** De tellingen voor doelLeegFouten (alleen lezen). */
export async function doelTellingen(client, manifest) {
  const t = {};
  for (const { naam } of manifest.tabellen) {
    const [s, n] = naam.split('.');
    t[naam] = (await client.query(`select count(*)::int as n from only ${tabelNaam(s, n)}`)).rows[0].n;
  }
  t['storage.objects'] = (await client.query(`select to_regclass('storage.objects') is not null as er`)).rows[0].er
    ? (await client.query('select count(*)::int as n from storage.objects where bucket_id = $1', [BUCKET])).rows[0].n : 0;
  return t;
}

/** Staan er nog geen gegevens in dit project? Over alle tabellen die een export zou bevatten. Leeg = in orde. */
export async function leegFoutenVanProject(client) {
  const lijst = { tabellen: (await tabellen(client)).map(t => ({ naam: `${t.schema}.${t.tabel}` })) };
  return doelLeegFouten(await doelTellingen(client, lijst), lijst);
}

/** Alle controles op het doel (2 en 3): migraties, schemavorm en leeg. Vóór de bevestiging én in de schrijftransactie. */
export async function onlineDoelControle(client, manifest) {
  const versies = (await client.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r => r.version);
  const f = migratieFouten(versies, manifest, 'online');
  if (f.length) return f;
  if (!manifest.schema || JSON.stringify(await schemaVorm(client)) !== JSON.stringify(manifest.schema)) return ['de vorm van het schema in het doel wijkt af van de export'];
  return doelLeegFouten(await doelTellingen(client, manifest), manifest);
}

/**
 * Welke kolommen van de export bestaan in deze database? Voor public en private moeten het precies dezelfde zijn (het
 * schema komt uit de migraties). Voor auth kan het gehoste project een nieuwere versie van Supabase Auth hebben dan de
 * lokale stack: dan tellen alleen de gedeelde kolommen, en de rest wordt gemeld.
 */
async function gedeeldeKolommen(client, naam, exportKolommen) {
  const [schema, tabel] = naam.split('.');
  const lokaal = new Set(await kolommen(client, schema, tabel));
  const ontbreekt = exportKolommen.filter(k => !lokaal.has(k));
  if (ontbreekt.length && schema !== 'auth') throw new Error(`${naam}: kolommen ${ontbreekt.join(', ')} ontbreken lokaal; het schema wijkt af`);
  return { kols: exportKolommen.filter(k => lokaal.has(k)), ontbreekt };
}

/** Een rij met alleen deze kolommen, in de volgorde van de kolommen (zoals rijenTekst ze maakt). */
const alleen = (rij, kols) => Object.fromEntries(kols.map(k => [k, rij[k]]));

/** Vergelijk per tabel de rijen in de database met de export. Leeg = gelijk. */
export async function vergelijkExport(client, map, manifest, meldingen = []) {
  const f = [];
  for (const t of manifest.tabellen) {
    const j = JSON.parse(readFileSync(path.join(map, t.bestand), 'utf8'));
    const [schema, tabel] = t.naam.split('.');
    const { kols, ontbreekt } = await gedeeldeKolommen(client, t.naam, j.kolommen);
    if (ontbreekt.length) meldingen.push(`${t.naam}: ${ontbreekt.length} kolom(men) bestaan lokaal niet en zijn niet vergeleken (${ontbreekt.join(', ')})`);
    const { tekst, aantal } = await rijenTekst(client, schema, tabel, kols);
    const verwacht = ontbreekt.length
      ? j.rijen.map(r => alleen(r, kols)).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))
      : j.rijen;
    const lokaalRijen = JSON.parse(tekst);
    const gesorteerd = ontbreekt.length ? lokaalRijen.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : lokaalRijen;
    if (aantal !== t.rijen) f.push(`${t.naam}: ${aantal} rijen in plaats van ${t.rijen}`);
    else if (JSON.stringify(gesorteerd) !== JSON.stringify(verwacht)) f.push(`${t.naam}: inhoud wijkt af`);
  }
  return f;
}

/**
 * Zet een export terug in een database met precies dezelfde migraties; daarna vergelijken. Lokaal (herstel) of in het
 * bètaproject (herstel-online). controle: een extra controle in de schrijftransactie, vóór het eerste delete (online:
 * onlineDoelControle); geeft die fouten, dan wordt er niets geschreven. terugdraaien: de vergelijking loopt in dezelfde
 * transactie en daarna wordt alles teruggedraaid (proef-online); er blijft dan niets staan, ook niet bij een verschil.
 */
export async function herstelExport(client, map, meldingen = [], { controle = null, waar = 'lokale', terugdraaien = false } = {}) {
  const { fouten, manifest } = controleerExport(map);
  if (fouten.length) throw new Error('De export is niet in orde: ' + fouten.join('; '));
  const versies = (await client.query('select version from supabase_migrations.schema_migrations order by version')).rows.map(r => r.version);
  const mf = migratieFouten(versies, manifest, waar);
  if (mf.length) throw new Error(mf.join('; '));
  // Dezelfde migratienamen zijn niet genoeg (een aangepast manifest, of een migratie die lokaal anders is): de vorm van
  // het schema moet ook gelijk zijn, vóór er iets wordt teruggezet.
  if (!manifest.schema) throw new Error('het manifest heeft geen schemavorm; maak de export opnieuw');
  const lokaal = await schemaVorm(client);
  if (JSON.stringify(lokaal) !== JSON.stringify(manifest.schema)) {
    const anders = manifest.schema.kolommen.filter(k => !lokaal.kolommen.some(l => l.tabel === k.tabel && l.kolommen === k.kolommen)).map(k => k.tabel);
    throw new Error(`de vorm van het ${waar} schema wijkt af van de export (tellingen ${JSON.stringify(lokaal.tellingen)} tegen ${JSON.stringify(manifest.schema.tellingen)}${anders.length ? '; tabellen ' + anders.join(', ') : ''})`);
  }
  await client.query('begin');
  try {
    await client.query('set local session_replication_role = replica');
    if (controle) {
      // Eerst de doeltabellen vergrendelen (lezen mag nog, schrijven niet), dan pas de controle op een leeg doel: zo kan
      // er tussen de controle en het delete geen rij bijkomen die dan zou worden gewist (review Codex #120). Wacht niet
      // eindeloos op een slot: dan stopt het, zonder iets te schrijven.
      await client.query("set local lock_timeout = '10s'");
      await client.query(`lock table ${manifest.tabellen.map(t => { const [s, n] = t.naam.split('.'); return `only ${tabelNaam(s, n)}`; }).join(', ')} in exclusive mode`);
      const cf = await controle(client, manifest);
      if (cf.length) throw new Error('geweigerd in de transactie, er is niets geschreven: ' + cf.join('; '));
    }
    for (const t of [...manifest.tabellen].reverse()) { const [s, n] = t.naam.split('.'); await client.query(`delete from only ${tabelNaam(s, n)}`); }
    for (const t of manifest.tabellen) {
      const j = JSON.parse(readFileSync(path.join(map, t.bestand), 'utf8'));
      if (!j.rijen.length) continue;
      const [s, n] = t.naam.split('.');
      const { kols } = await gedeeldeKolommen(client, t.naam, j.kolommen);
      const lijst = kols.map(ident).join(', ');
      await client.query(`insert into ${tabelNaam(s, n)} (${lijst}) overriding system value
        select ${lijst} from json_populate_recordset(null::${tabelNaam(s, n)}, $1::json)`, [JSON.stringify(j.rijen)]);
    }
    if (terugdraaien) {
      const verschil = await vergelijkExport(client, map, manifest, meldingen);
      await client.query('rollback');
      return verschil;
    }
    await client.query('commit');
  } catch (e) {
    await client.query('rollback');
    throw e;
  }
  return vergelijkExport(client, map, manifest, meldingen);
}

const ONLINE_OPDRACHTEN = ['herstel-online', 'proef-online', 'vergelijk-online', 'herstel-bestanden-online', 'vergelijk-bestanden-online'];
const weiger = (f, code = 2) => { console.log('GEWEIGERD, er is niets geschreven:\n- ' + f.join('\n- ')); process.exit(code); };

/** Eén regel van stdin (de getypte bevestiging); leeg als stdin dicht is. */
async function leesRegel(vraag) {
  const { createInterface } = await import('node:readline');
  process.stdout.write(vraag);
  const rl = createInterface({ input: process.stdin });
  for await (const regel of rl) { rl.close(); return regel; }
  return '';
}

/** Verbinden met het bètaproject: eerst alle controles op de verbinding, dan TLS met alleen de Supabase-root. */
async function onlineVerbinding() {
  const { ref, fouten } = onlineDoelFouten(process.env.DB_URL, process.env.PGPASSWORD, { verwacht: process.env.KG_REF });
  if (fouten.length) weiger(fouten);
  const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
  const client = new Client({ connectionString: process.env.DB_URL, ssl: { rejectUnauthorized: true, ca: supabaseRoots() }, application_name: 'thuisplanner-herstel-online' });
  await client.connect();
  return { client, ref };
}

/** De online opdrachten (F-2). Elke weigering vóór er iets geschreven wordt. */
async function online(opdracht, map) {
  const { fouten, manifest } = controleerExport(map);
  if (fouten.length) weiger(['de export is niet in orde: ' + fouten.join('; ')]);
  const bestanden = manifest.bestanden ?? [];
  const rijen = manifest.tabellen.reduce((a, t) => a + t.rijen, 0);
  const proef = opdracht === 'proef-online';
  const pf = proefFouten(manifest, proef);
  if (pf.length) weiger(pf);
  if (opdracht === 'herstel-bestanden-online') {
    const opslag = { url: process.env.OPSLAG_URL, sleutel: process.env.OPSLAG_SLEUTEL, online: true };
    const uf = opslagUrlFouten(opslag.url, { online: true, verwacht: process.env.KG_REF });
    if (uf.length) weiger(uf);
    if (!opslag.sleutel) weiger(['OPSLAG_SLEUTEL is niet gezet (herstel-online.ps1 -MetBestanden vraagt de service-rolsleutel).']);
    const ref = opslag.url.match(/^https:\/\/([a-z]{20})\./)[1];
    console.log(`doel: bètaproject ${ref} (Storage), ${bestanden.length} bestand(en) uit de export`);
    const bf = bevestigingFouten(await leesRegel(`Typ precies 'herstel beta ${ref}' om de bestanden terug te zetten (iets anders stopt): `), ref);
    if (bf.length) weiger(bf);
    console.log(`BESTANDEN TERUGGEZET: ${await herstelBestanden(map, opslag)}`);
    return;
  }
  const { client, ref } = await onlineVerbinding();
  try {
    console.log(`verbonden met het bètaproject ${ref} (TLS met de Supabase-root)`);
    if (opdracht === 'vergelijk-bestanden-online') {
      const uf = opslagUrlFouten(process.env.OPSLAG_URL, { online: true, verwacht: ref });
      if (uf.length) weiger(uf);
      const verschil = await vergelijkBestanden(map, { url: process.env.OPSLAG_URL, sleutel: process.env.OPSLAG_SLEUTEL, client, online: true });
      if (verschil.length) { console.log('VERSCHIL IN DE BESTANDEN:\n- ' + verschil.join('\n- ')); process.exit(1); }
      console.log(`BESTANDEN GELIJK aan de export (${bestanden.length}, op inhoud, en niets extra in de bucket).`);
      return;
    }
    const meldingen = [];
    if (opdracht === 'vergelijk-online') {
      await client.query('begin transaction read only');
      let verschil;
      try { verschil = await vergelijkExport(client, map, manifest, meldingen); } finally { await client.query('rollback'); }
      for (const m of meldingen) console.log('LET OP: ' + m);
      if (verschil.length) { console.log('VERSCHIL:\n- ' + verschil.join('\n- ')); process.exit(1); }
      console.log('GELIJK aan de export.');
      return;
    }
    // herstel-online en proef-online: eerst alleen lezend controleren, dan de bevestiging, dan in één transactie (met dezelfde controle).
    const vf = await onlineDoelControle(client, manifest);
    if (vf.length) weiger(vf, 1);
    console.log(`IN ORDE: dezelfde ${manifest.migraties.length} migraties en schemavorm, en het doel is leeg. Terug te zetten: ${manifest.tabellen.length} tabellen, ${rijen} rijen`
      + (bestanden.length ? ` (daarna ${bestanden.length} bestand(en) met herstel-bestanden-online)` : '') + '.');
    const werk = proef ? 'proef' : 'herstel';
    const bf = bevestigingFouten(await leesRegel(`Typ precies '${werk} beta ${ref}' om ${proef ? 'de proef te doen (wordt altijd teruggedraaid)' : 'terug te zetten'} (iets anders stopt): `), ref, werk);
    if (bf.length) weiger(bf);
    const verschil = await herstelExport(client, map, meldingen, { controle: onlineDoelControle, waar: 'online', terugdraaien: proef });
    for (const m of meldingen) console.log('LET OP: ' + m);
    if (proef) {
      // Na de rollback moet het doel nog precies zo leeg zijn als ervoor.
      const na = await onlineDoelControle(client, manifest);
      if (na.length) { console.log('NA DE PROEF IS HET DOEL NIET LEEG:\n- ' + na.join('\n- ')); process.exit(1); }
      if (verschil.length) { console.log('VERSCHIL in de proef (teruggedraaid, er is niets blijven staan):\n- ' + verschil.join('\n- ')); process.exit(1); }
      console.log('PROEF GESLAAGD: geschreven, gelijk aan de export, en teruggedraaid. Het bètaproject is nog leeg.');
      return;
    }
    if (verschil.length) { console.log('VERSCHIL na het terugzetten:\n- ' + verschil.join('\n- ')); process.exit(1); }
    console.log('TERUGGEZET in het bètaproject en gelijk aan de export (alle tabellen, alle rijen).');
  } finally { await client.end(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [opdracht, map] = process.argv.slice(2);
  (async () => {
    if (opdracht === 'mapcontrole') {
      const f = exportMapFouten(map);
      if (f.length) { console.log('GEWEIGERD: ' + f.join(' ')); process.exit(2); }
      console.log('exportmap: ' + path.resolve(map) + ' (buiten de repository, leeg)');
      return;
    }
    if (opdracht === 'proefexport' && map) {
      const f = [...lokaalFouten(process.env.DB_URL), ...exportMapFouten(map)];
      if (f.length) { console.log('GEWEIGERD: ' + f.join(' ')); process.exit(2); }
      const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
      const client = new Client({ connectionString: process.env.DB_URL, application_name: 'thuisplanner-proefexport' });
      await client.connect();
      try {
        const { manifest } = schrijfExport(map, await leesProefExport(client), { omgeving: PROEF });
        console.log(`PROEFEXPORT: ${manifest.tabellen.length} tabellen, ${manifest.tabellen.reduce((a, t) => a + t.rijen, 0)} verzonnen rijen, ${manifest.migraties.length} migraties. De lokale database is niet gewijzigd.`);
      } finally { await client.end(); }
      return;
    }
    if (opdracht === 'controleer' && map) {
      const { fouten, manifest } = controleerExport(map);
      if (fouten.length) { console.log('NIET IN ORDE:\n- ' + fouten.join('\n- ')); process.exit(1); }
      console.log(`IN ORDE: ${manifest.tabellen.length} tabellen, ${manifest.tabellen.reduce((a, t) => a + t.rijen, 0)} rijen, migraties tot ${manifest.migraties.at(-1)}`);
      for (const t of manifest.tabellen) console.log(`  ${t.naam}: ${t.rijen}`);
      return;
    }
    if (opdracht === 'herstel-bestanden' && map) {
      const n = await herstelBestanden(map, { url: process.env.OPSLAG_URL, sleutel: process.env.OPSLAG_SLEUTEL });
      console.log(`BESTANDEN TERUGGEZET: ${n}`);
      return;
    }
    if (opdracht === 'vergelijk-bestanden' && map) {
      const f = lokaalFouten(process.env.DB_URL);
      if (f.length) { console.log('GEWEIGERD: ' + f.join(' ')); process.exit(2); }
      const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
      const client = new Client({ connectionString: process.env.DB_URL, application_name: 'thuisplanner-herstel' });
      await client.connect();
      try {
        const verschil = await vergelijkBestanden(map, { url: process.env.OPSLAG_URL, sleutel: process.env.OPSLAG_SLEUTEL, client });
        if (verschil.length) { console.log('VERSCHIL IN DE BESTANDEN:\n- ' + verschil.join('\n- ')); process.exit(1); }
        console.log(`BESTANDEN GELIJK aan de export (${controleerExport(map).manifest.bestanden?.length ?? 0}, op inhoud, en niets extra in de bucket).`);
      } finally { await client.end(); }
      return;
    }
    if (ONLINE_OPDRACHTEN.includes(opdracht) && map) { await online(opdracht, map); return; }
    if (!['herstel', 'vergelijk'].includes(opdracht) || !map) { console.log('gebruik: proefexport <map> | controleer <map> | herstel <map> | vergelijk <map>  (met DB_URL naar een lokale database) | ' + ONLINE_OPDRACHTEN.join(' | ') + ' <map>  (alleen het bètaproject; via herstel-online.ps1)'); process.exit(2); }
    const f = lokaalFouten(process.env.DB_URL);
    if (f.length) { console.log('GEWEIGERD: ' + f.join(' ')); process.exit(2); }
    const { Client } = createRequire(path.join(HIER, '../tests/integratie/package.json'))('pg');
    const client = new Client({ connectionString: process.env.DB_URL, application_name: 'thuisplanner-herstel' });
    await client.connect();
    try {
      const meldingen = [];
      const verschil = opdracht === 'herstel'
        ? await herstelExport(client, map, meldingen)
        : await vergelijkExport(client, map, controleerExport(map).manifest, meldingen);
      for (const m of meldingen) console.log('LET OP: ' + m);
      if (verschil.length) { console.log('VERSCHIL:\n- ' + verschil.join('\n- ')); process.exit(1); }
      console.log(opdracht === 'herstel' ? 'TERUGGEZET en gelijk aan de export (alle tabellen, alle rijen).' : 'GELIJK aan de export.');
    } finally { await client.end(); }
  })().catch(e => { console.log('FOUT: ' + String(e.message || e).replace(/password[^\s]*/gi, 'password ***')); process.exit(1); });
}
