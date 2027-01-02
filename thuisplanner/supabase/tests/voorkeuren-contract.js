#!/usr/bin/env node
// Thuisplanner · het voorkeurencontract (docs/thuisplanner-pushmeldingen-contract.md §2): de sleutels van de app
// (app/src/lib/voorkeuren.ts, SLEUTELS, van spoor 1c) en die van de database (private.voorkeur_geldig, van spoor 1a)
// blijven gelijk. Zonder database, browser of netwerk; ook aangeroepen door statisch.js. De waarden zelf toetst
// integratie/meldingen.test.mjs tegen de echte functie.
//   node thuisplanner/supabase/tests/voorkeuren-contract.js
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const APP = path.join(ROOT, 'thuisplanner', 'app', 'src', 'lib', 'voorkeuren.ts');
const MIG = path.join(ROOT, 'thuisplanner', 'supabase', 'migrations');

// De meldingensleutels van contract §2 (ontwerp §3.3): precies deze, niet meer en niet minder.
const MELDINGEN_SLEUTELS = [
  'meldingen.aan', 'meldingen.kanaal.agenda', 'meldingen.kanaal.taken',
  'meldingen.kanaal.boodschappen', 'meldingen.kanaal.verjaardagen', 'meldingen.kanaal.vakanties',
  'meldingen.kanaal.spullen', 'meldingen.kanaal.gezin', 'meldingen.gebeurtenis.agenda.herinnering',
  'meldingen.gebeurtenis.agenda.nieuw', 'meldingen.gebeurtenis.agenda.gewijzigd', 'meldingen.gebeurtenis.agenda.geannuleerd',
  'meldingen.gebeurtenis.taken.toegewezen', 'meldingen.gebeurtenis.taken.deadline', 'meldingen.gebeurtenis.taken.verlopen',
  'meldingen.gebeurtenis.taken.afgerond', 'meldingen.agenda.vooraf', 'meldingen.agenda.heledag',
  'meldingen.agenda.heledag.tijd', 'meldingen.taken.tijd', 'meldingen.verjaardagen.vooraf',
  'meldingen.verjaardagen.tijd', 'meldingen.vakanties.vooraf', 'meldingen.vakanties.tijd',
  'meldingen.stil', 'meldingen.stil.van', 'meldingen.stil.tot',
  'meldingen.pauze.van', 'meldingen.pauze.tot', 'meldingen.inhoud',
];
// voorkeur_geldig wordt door elke instellingenmigratie in zijn geheel vervangen: een sleutel van een ander onderdeel mag
// daarbij nooit verdwijnen. agenda.stijl komt uit 20261219120000 (agenda-indeling), die hieraan voorafgaat.
const BLIJVENDE_SLEUTELS = ['agenda.stijl'];

// SLEUTELS uit de app: { sleutel: [waarden] }, of { sleutel: null } als de waarden geen letterlijke lijst zijn (bijvoorbeeld
// tijden die in code worden opgebouwd). Alleen sleutels op het eerste niveau van het object.
function leesAppSleutels(bron) {
  if (bron === undefined) bron = fs.readFileSync(APP, 'utf8');
  const start = bron.search(/export const SLEUTELS\s*=\s*\{/);
  if (start < 0) throw new Error('SLEUTELS niet gevonden in app/src/lib/voorkeuren.ts');
  let i = bron.indexOf('{', start) + 1; let diepte = 1; const begin = i;
  for (; i < bron.length && diepte > 0; i++) {
    if (bron[i] === '{' || bron[i] === '[' || bron[i] === '(') diepte++;
    else if (bron[i] === '}' || bron[i] === ']' || bron[i] === ')') diepte--;
  }
  const blok = bron.slice(begin, i - 1).replace(/\/\/[^\n]*/g, '');
  // Splits op komma's op het eerste niveau.
  const delen = []; let d = 0; let huidig = '';
  for (const ch of blok) {
    if ('[{('.includes(ch)) d++;
    if (']})'.includes(ch)) d--;
    if (ch === ',' && d === 0) { delen.push(huidig); huidig = ''; } else huidig += ch;
  }
  if (huidig.trim()) delen.push(huidig);
  const uit = {};
  for (const deel of delen.map(s => s.trim()).filter(Boolean)) {
    const m = deel.match(/^(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*([\s\S]*)$/);
    if (!m) { if (/^\.\.\./.test(deel)) throw new Error(`SLEUTELS: spreiding (${deel.slice(0, 40)}) kan de contracttest niet lezen`); continue; }
    const sleutel = m[1] ?? m[2] ?? m[3];
    const waarde = m[4].trim();
    const lijst = waarde.match(/^\[([\s\S]*)\]$/);
    if (!lijst) { uit[sleutel] = null; continue; }
    const items = lijst[1].split(',').map(s => s.trim()).filter(Boolean);
    const waarden = [];
    let letterlijk = true;
    for (const it of items) {
      if (/^'[^']*'$|^"[^"]*"$/.test(it)) waarden.push(it.slice(1, -1));
      else if (it === 'true' || it === 'false') waarden.push(it === 'true');
      else if (/^-?\d+(\.\d+)?$/.test(it)) waarden.push(Number(it));
      else letterlijk = false;
    }
    uit[sleutel] = letterlijk ? waarden : null;
  }
  return uit;
}

// De sleutels van de laatste definitie van private.voorkeur_geldig in de migraties.
function leesDatabaseSleutels() {
  const bestanden = fs.readdirSync(MIG).filter(f => f.endsWith('.sql')).sort();
  let laatste = null;
  for (const f of bestanden) {
    const sql = fs.readFileSync(path.join(MIG, f), 'utf8');
    const re = /create (?:or replace )?function private\.voorkeur_geldig\s*\([\s\S]*?\$\$([\s\S]*?)\$\$/gi;
    let m;
    while ((m = re.exec(sql))) laatste = { bestand: f, body: m[1] };
  }
  if (!laatste) throw new Error('private.voorkeur_geldig niet gevonden in de migraties');
  const sleutels = [...laatste.body.replace(/--[^\n]*/g, '').matchAll(/when\s+'([^']+)'\s+then/g)].map(m => m[1]);
  return { bestand: laatste.bestand, sleutels };
}

// Geeft de afwijkingen (leeg = in orde). Voor de tegenproeven kunnen de app-bron en de databasesleutels worden meegegeven.
function controleer({ appBron, dbSleutels } = {}) {
  const app = leesAppSleutels(appBron);
  const { bestand, sleutels: db } = dbSleutels ? { bestand: 'tegenproef', sleutels: dbSleutels } : leesDatabaseSleutels();
  const fouten = [];
  for (const s of Object.keys(app)) if (!db.includes(s)) fouten.push(`app-sleutel ${s} ontbreekt in private.voorkeur_geldig (${bestand})`);
  for (const s of BLIJVENDE_SLEUTELS) if (!db.includes(s)) fouten.push(`sleutel ${s} is verdwenen uit private.voorkeur_geldig (${bestand})`);
  const dbMeldingen = db.filter(s => s.startsWith('meldingen.')).sort();
  const verwacht = [...MELDINGEN_SLEUTELS].sort();
  if (JSON.stringify(dbMeldingen) !== JSON.stringify(verwacht)) {
    fouten.push(`meldingensleutels in de database wijken af van contract §2: extra ${dbMeldingen.filter(s => !verwacht.includes(s)).join(', ') || '-'}, ontbrekend ${verwacht.filter(s => !dbMeldingen.includes(s)).join(', ') || '-'}`);
  }
  // Heeft de app (spoor 1c) de meldingensleutels al, dan precies dezelfde lijst.
  const appMeldingen = Object.keys(app).filter(s => s.startsWith('meldingen.')).sort();
  if (appMeldingen.length && JSON.stringify(appMeldingen) !== JSON.stringify(verwacht)) {
    fouten.push(`meldingensleutels in de app wijken af van contract §2: extra ${appMeldingen.filter(s => !verwacht.includes(s)).join(', ') || '-'}, ontbrekend ${verwacht.filter(s => !appMeldingen.includes(s)).join(', ') || '-'}`);
  }
  return { fouten, app: Object.keys(app).length, db: db.length, appMeldingen: appMeldingen.length };
}

module.exports = { leesAppSleutels, leesDatabaseSleutels, controleer, MELDINGEN_SLEUTELS };

if (require.main === module) {
  const { fouten, app, db, appMeldingen } = controleer();
  if (fouten.length) { for (const f of fouten) console.error('CONTRACT: ' + f); process.exit(1); }
  console.log(`voorkeurencontract: ${app} app-sleutels (waarvan ${appMeldingen} meldingen) en ${db} databasesleutels kloppen`);
}
