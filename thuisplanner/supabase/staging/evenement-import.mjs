#!/usr/bin/env node
// Evenementen V1: één evenement met lijsten en items importeren in één bestaand huishouden, uit een eigen JSON-bestand.
//
// Waarom zo: persoonlijke gegevens (zoals de verjaardagslijst van een kind) horen niet in de repository en niet in
// testdata. Het bestand staat daarom BUITEN de repository (het script weigert een pad erbinnen), en het script maakt
// alleen SQL: het verbindt met niets en verandert niets. Uitvoeren gebeurt pas na het expliciete akkoord van de
// producteigenaar, in het juiste huishouden (zie docs/thuisplanner-evenementen.md §7).
//
//   node evenement-import.mjs --bestand <pad buiten de repo>.json --project <project-ref> --huishouden <uuid> > import.sql
//   node evenement-import.mjs zelftest
// De zelftest kijkt naar de tekst; tests/integratie/evenement-import.test.mjs voert de SQL echt uit op een lokale database.
//
// Het JSON-bestand:
//   { "naam": "…", "datum": "2026-12-20", "omschrijving": "… (optioneel)",
//     "lijsten": [ { "naam": "…", "deadline": "2026-12-18 (optioneel)", "items": ["…", "…"] } ] }
//
// De SQL is één transactie: eerst de controle dat het huishouden bestaat, dan het evenement, de
// lijsten (op volgorde) en de items. Zelfde grenzen als de database (naam 1–100, lijst 1–60, item 1–200 tekens). Nieuwe
// UUID's per run: tweemaal uitvoeren maakt het evenement tweemaal (dan één verwijderen in de app).
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HIER, '../../..');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

const schoon = s => String(s ?? '').trim().replace(/\s+/g, ' ');
const sql = s => `'${String(s).replace(/'/g, "''")}'`;
const geldigeDatum = s => DATUM.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

/** Controleert de invoer; geeft { fouten, evenement } (evenement opgeschoond). */
export function controleer(invoer) {
  const fouten = [];
  const e = invoer ?? {};
  const naam = schoon(e.naam);
  if (!naam || naam.length > 100) fouten.push('naam: 1 tot 100 tekens');
  if (!geldigeDatum(e.datum ?? '')) fouten.push('datum: JJJJ-MM-DD');
  const omschrijving = e.omschrijving == null ? null : String(e.omschrijving).trim() || null;
  if (omschrijving && omschrijving.length > 4000) fouten.push('omschrijving: hooguit 4000 tekens');
  if (!Array.isArray(e.lijsten) || !e.lijsten.length) fouten.push('lijsten: minstens één');
  const lijsten = (Array.isArray(e.lijsten) ? e.lijsten : []).map((l, n) => {
    const ln = schoon(l?.naam);
    if (!ln || ln.length > 60) fouten.push(`lijst ${n + 1}: naam 1 tot 60 tekens`);
    const deadline = l?.deadline ?? null;
    if (deadline !== null && !geldigeDatum(deadline)) fouten.push(`lijst ${n + 1}: deadline JJJJ-MM-DD of leeg`);
    const items = (Array.isArray(l?.items) ? l.items : []).map(schoon);
    items.forEach((i, m) => { if (!i || i.length > 200) fouten.push(`lijst ${n + 1}, item ${m + 1}: 1 tot 200 tekens`); });
    return { naam: ln, deadline, items };
  });
  return { fouten, evenement: { naam, datum: e.datum, omschrijving, lijsten } };
}

/** Eén transactie met de controle op het huishouden; nieuwe UUID's (of uit `id`, voor de zelftest). */
export function maakSql(evenement, huishouden, id = randomUUID, project = '(onbekend)') {
  const e = id();
  const r = [
    '-- Evenementen V1: import van één evenement (gemaakt door evenement-import.mjs). Alleen uitvoeren na akkoord.',
    `-- Doel: project ${project}, huishouden ${huishouden}. Alleen in de SQL-editor van precies dit project.`,
    'begin;',
    'do $$ begin',
    `  if not exists (select 1 from public.households where id = ${sql(huishouden)}) then`,
    "    raise exception 'Huishouden niet gevonden: niets geïmporteerd';",
    '  end if;',
    'end $$;',
    `insert into public.occasions (id, household_id, name, occasion_date, description) values (${sql(e)}, ${sql(huishouden)}, ${sql(evenement.naam)}, ${sql(evenement.datum)}, ${evenement.omschrijving ? sql(evenement.omschrijving) : 'null'});`,
  ];
  evenement.lijsten.forEach((l, n) => {
    const lid = id();
    r.push(`insert into public.occasion_lists (id, household_id, occasion_id, name, due_date, position) values (${sql(lid)}, ${sql(huishouden)}, ${sql(e)}, ${sql(l.naam)}, ${l.deadline ? sql(l.deadline) : 'null'}, ${n + 1});`);
    // In één transactie krijgen alle rijen dezelfde created_at; de app sorteert dan op id. Daarom begint de UUID van elk
    // item met zijn volgnummer: zo staan de items in de app in de volgorde van het bestand.
    l.items.forEach((i, m) => {
      const iid = `${String(n * 1000 + m + 1).padStart(8, '0')}${id().slice(8)}`;
      r.push(`insert into public.occasion_items (id, household_id, occasion_id, list_id, name) values (${sql(iid)}, ${sql(huishouden)}, ${sql(e)}, ${sql(lid)}, ${sql(i)});`);
    });
  });
  const aantal = evenement.lijsten.reduce((s, l) => s + l.items.length, 0);
  r.push(`select (select name from public.households where id = ${sql(huishouden)}) as huishouden, ${sql(evenement.naam)} as evenement, ${evenement.lijsten.length} as lijsten, ${aantal} as items;`, 'commit;');
  return r.join('\n') + '\n';
}

function binnenRepo(p) {
  const echt = realpathSync(p);
  const rel = path.relative(realpathSync(REPO), echt);
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

function zelftest() {
  let fouten = 0;
  const is = (wat, ok) => { console.log((ok ? 'ok   ' : 'FOUT ') + wat); if (!ok) fouten++; };
  const voorbeeld = { naam: ' Verjaardag  Daan ', datum: '2026-10-30', lijsten: [{ naam: 'Traktatie', deadline: '2026-10-28', items: ["Bekers 'roze'", 'Rietjes'] }, { naam: 'Mee', items: [] }] };
  const c = controleer(voorbeeld);
  is('een geldig (fictief) voorbeeld', c.fouten.length === 0 && c.evenement.naam === 'Verjaardag Daan');
  is('datum verplicht', controleer({ ...voorbeeld, datum: '' }).fouten.some(f => f.startsWith('datum')));
  is('ongeldige datum', controleer({ ...voorbeeld, datum: '2026-02-30' }).fouten.length > 0);
  is('te lang item', controleer({ ...voorbeeld, lijsten: [{ naam: 'x', items: ['a'.repeat(201)] }] }).fouten.length > 0);
  is('zonder lijsten', controleer({ ...voorbeeld, lijsten: [] }).fouten.length > 0);
  let n = 0;
  const vast = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const s = maakSql(c.evenement, '11111111-1111-4111-8111-111111111111', vast, 'abcdefghijklmnopqrst');
  is('het doel staat bovenaan, en de naam van het huishouden als controle', s.includes('-- Doel: project abcdefghijklmnopqrst, huishouden 11111111')
    && s.includes('select name from public.households'));
  is('één transactie met controle op het huishouden', s.includes('begin;') && s.trim().endsWith('commit;') && s.includes('raise exception'));
  is('aanhalingstekens veilig', s.includes("'Bekers ''roze'''") && !s.includes("'Bekers 'roze''"));
  is('lijsten op volgorde, deadline leeg als null', s.includes(", '2026-10-28', 1);") && s.includes(', null, 2);'));
  is('items in volgorde, ook op id (zelfde created_at in één transactie)', s.indexOf("'Bekers") < s.indexOf("'Rietjes'")
    && /values \('00000001-0000-4000-8000-\d{12}'[^\n]*Bekers/.test(s) && /values \('00000002-0000-4000-8000-\d{12}'[^\n]*Rietjes/.test(s));
  is('het script zelf ligt in de repo (het weigert zo een bestand erin)', binnenRepo(fileURLToPath(import.meta.url)));
  console.log(fouten ? `ZELFTEST MISLUKT: ${fouten}` : 'ZELFTEST GESLAAGD');
  process.exit(fouten ? 1 : 0);
}

function hoofd() {
  const args = process.argv.slice(2);
  if (args[0] === 'zelftest') return zelftest();
  const waarde = naam => { const i = args.indexOf(naam); return i >= 0 ? args[i + 1] : undefined; };
  const bestand = waarde('--bestand'), huishouden = waarde('--huishouden'), project = waarde('--project');
  if (!bestand || !huishouden || !project) { console.error('Gebruik: node evenement-import.mjs --bestand <pad>.json --project <project-ref> --huishouden <uuid>'); process.exit(2); }
  if (!/^([a-z0-9]{20}|lokaal)$/.test(project)) { console.error('Weigering: --project is geen project-ref (20 tekens) of "lokaal".'); process.exit(2); }
  if (!UUID.test(huishouden)) { console.error('Weigering: --huishouden is geen UUID.'); process.exit(2); }
  if (binnenRepo(bestand)) { console.error('Weigering: het bestand staat in de repository. Persoonlijke gegevens horen daar niet; zet het erbuiten.'); process.exit(2); }
  const { fouten, evenement } = controleer(JSON.parse(readFileSync(bestand, 'utf8')));
  if (fouten.length) { console.error('Weigering: het bestand klopt niet:\n- ' + fouten.join('\n- ')); process.exit(2); }
  process.stdout.write(maakSql(evenement, huishouden.toLowerCase(), randomUUID, project));
}

hoofd();
