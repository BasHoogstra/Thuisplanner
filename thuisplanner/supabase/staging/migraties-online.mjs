// Thuisplanner · De uitrolblokkade (P1-vervolg §2; docs/thuisplanner-uitrolblokkade.md): staat elke migratie van deze
// stand al online? Zo niet, dan mag de app niet naar die omgeving (eerst de migratie, dan de merge; zie het incident met #68
// op 29 november 2026).
//
// Twee lagen gebruiken dezelfde regels:
//  1. vóór de merge: de GitHub-job `migraties-online` (.github/workflows/thuisplanner-migraties-online.yml), met --basis;
//  2. vóór de uitrol: de Pages-build (app/scripts/staging-kenmerk.mjs), het vangnet.
//
// De online stand komt uit public.schema_versie() (migratie 20261201120000): de hoogste toegepaste versie, opgevraagd met de
// publieke (anon-)sleutel. Er gaat geen databasewachtwoord of service-rolsleutel naar GitHub of Pages.
//
//   node migraties-online.mjs [--omgeving staging] [--basis <git-ref>] [--url https://…]
//     sleutel uit THUISPLANNER_ANON_KEY (of VITE_SUPABASE_ANON_KEY); zonder --url de URL van omgevingen.json
//
// De eerste keer (voordat schema_versie online staat) blokkeert de controle niet onterecht: zonder de functie wordt een PR
// zonder nieuwe migraties doorgelaten (met een waarschuwing), en een PR mét nieuwe migraties niet (die migraties staan dan
// zeker niet online). De build kent geen basis: daar is een ontbrekende functie altijd een fout.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIES = path.join(HIER, '..', 'migrations');
const VERSIE = /^(\d{14})_[a-z0-9_]+\.sql$/;

/** De versies van de migratiebestanden in een map, oplopend. */
export function migratieVersies(map = MIGRATIES) {
  return readdirSync(map).map(f => VERSIE.exec(f)?.[1]).filter(Boolean).sort();
}

/**
 * Het oordeel, zonder netwerk.
 *  repo:       de versies in deze stand van de repository;
 *  online:     { versie: '2026…' } of { ontbreekt: true } (schema_versie bestaat online niet);
 *  nieuwInPr:  de versies die deze PR toevoegt (alleen bij de controle vóór de merge; ontbreekt bij de build).
 * Geeft { fouten, waarschuwingen }; geen fouten = in orde.
 */
export function migratieOordeel({ repo, online, nieuwInPr }) {
  const fouten = [], waarschuwingen = [];
  const lijst = v => v.map(x => `  - ${x}`).join('\n');
  if (online?.ontbreekt) {
    if (!nieuwInPr) {
      fouten.push('Online bestaat public.schema_versie() niet: de stand van de database is niet te controleren. '
        + 'Pas eerst de migratie 20261201120000 (schema_versie) toe.');
    } else if (nieuwInPr.length) {
      fouten.push(`Deze PR voegt migraties toe, en online is de stand nog niet te lezen (public.schema_versie() ontbreekt). `
        + `Deze migraties staan dus nog niet online:\n${lijst(nieuwInPr)}\nEerst de migratie(s) toepassen, dan mergen.`);
    } else {
      waarschuwingen.push('Online bestaat public.schema_versie() nog niet. Deze PR voegt geen migraties toe, dus hij wordt niet tegengehouden.');
    }
    return { fouten, waarschuwingen };
  }
  if (!online || typeof online.versie !== 'string' || !/^\d{14}$/.test(online.versie)) {
    fouten.push(`Onverwacht antwoord van public.schema_versie(): ${JSON.stringify(online?.versie ?? null)}.`);
    return { fouten, waarschuwingen };
  }
  const ontbrekend = repo.filter(v => v > online.versie);
  if (ontbrekend.length) {
    fouten.push(`Deze migraties staan nog niet online (hoogste online: ${online.versie}):\n${lijst(ontbrekend)}\n`
      + 'Eerst de migratie(s) toepassen (verbinding.ps1 -Bijwerken, met akkoord), dan mergen of uitrollen.');
  }
  return { fouten, waarschuwingen };
}

/**
 * Leest de hoogste online versie via PostgREST. { versie } of { ontbreekt: true }; elke andere fout (netwerk, sleutel,
 * server) gooit: dan is de stand niet vast te stellen en stopt de controle (veilige kant).
 */
export async function leesOnlineVersie({ url, sleutel, fetchImpl = globalThis.fetch }) {
  if (!url || !/^https?:\/\/[^/]+$/.test(url.replace(/\/$/, ''))) throw new Error('Geen geldige Supabase-URL.');
  if (!sleutel) throw new Error('Geen publieke sleutel (THUISPLANNER_ANON_KEY of VITE_SUPABASE_ANON_KEY).');
  let r;
  try {
    r = await fetchImpl(`${url.replace(/\/$/, '')}/rest/v1/rpc/schema_versie`, {
      // De klassieke anon-sleutel (een JWT) mag ook als Bearer; een nieuwe publishable key (sb_publishable_…) alleen als apikey.
      method: 'POST', headers: { apikey: sleutel, ...(sleutel.startsWith('eyJ') ? { Authorization: `Bearer ${sleutel}` } : {}), 'Content-Type': 'application/json' }, body: '{}',
      signal: AbortSignal.timeout(20_000),
    });
  } catch (e) { throw new Error(`Supabase niet bereikbaar (${e?.name ?? 'fout'}).`); }
  const tekst = await r.text();
  let body = null;
  try { body = JSON.parse(tekst); } catch { /* geen JSON */ }
  if (r.ok) return { versie: body };
  if (r.status === 404 && (body?.code === 'PGRST202' || body?.code === '42883')) return { ontbreekt: true };
  throw new Error(`Supabase antwoordde ${r.status}${body?.code ? ` (${body.code})` : ''}.`);
}

/** De versies die HEAD toevoegt ten opzichte van de basis (git), alleen nieuwe migratiebestanden. */
export function nieuweVersies(basis, cwd = HIER) {
  const uit = execFileSync('git', ['diff', '--name-only', '--diff-filter=A', `${basis}...HEAD`, '--', 'thuisplanner/supabase/migrations'],
    { cwd: path.join(HIER, '..', '..', '..'), encoding: 'utf8' });
  return uit.split('\n').map(f => VERSIE.exec(path.basename(f.trim()))?.[1]).filter(Boolean).sort();
}

const OMGEVINGEN = () => JSON.parse(readFileSync(path.join(HIER, '..', '..', 'omgevingen.json'), 'utf8'));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const waarde = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const omgeving = waarde('--omgeving') ?? 'staging';
  const ref = OMGEVINGEN()[omgeving]?.supabaseRef;
  const url = waarde('--url') ?? (ref ? `https://${ref}.supabase.co` : undefined);
  const basis = waarde('--basis');
  try {
    if (!url) throw new Error(`Voor ${omgeving} staat geen projectkenmerk in omgevingen.json.`);
    const online = await leesOnlineVersie({ url, sleutel: process.env.THUISPLANNER_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY });
    const repo = migratieVersies();
    const nieuwInPr = basis ? nieuweVersies(basis) : undefined;
    const { fouten, waarschuwingen } = migratieOordeel({ repo, online, nieuwInPr });
    for (const w of waarschuwingen) console.log(`Let op: ${w}`);
    // Exitcode zetten in plaats van process.exit(): zo sluit Node netjes af, ook met een lopende fetch-timer (Windows).
    if (fouten.length) { console.error(`Migraties niet online (${omgeving}):\n- ` + fouten.join('\n- ')); process.exitCode = 1; }
    else console.log(online.ontbreekt
      ? `Migraties online (${omgeving}): doorgelaten zonder vergelijking. Deze PR voegt geen migraties toe, en de online stand is nog niet te lezen.`
      : `Migraties online (${omgeving}): alle ${repo.length} migraties van deze stand staan online (hoogste online: ${online.versie}).`);
  } catch (e) {
    console.error(`Migraties online (${omgeving}): niet te controleren. ${e.message}`);
    process.exitCode = 1;
  }
}
