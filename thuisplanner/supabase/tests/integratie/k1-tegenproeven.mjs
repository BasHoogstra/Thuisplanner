// Tegenproeven voor K1 en de uitnodigingsmail (D6): elke regel in de databasefuncties tijdelijk saboteren en nagaan dat
// de bijbehorende integratietest (k1.test.mjs of uitnodigingsmail.test.mjs) dan faalt. Alleen tegen een LOKALE stack; elke sabotage wordt teruggedraaid, ook bij
// een fout. Zelfde omgeving als k1.test.mjs (API_URL, ANON_KEY, SERVICE_ROLE_KEY, DB_URL).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const { DB_URL } = process.env;
if (!DB_URL || !/@(127\.0\.0\.1|localhost):\d+\//.test(DB_URL)) throw new Error('Weigering: alleen een lokale database');

const SABOTAGES = [
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'gelijktijdig', wat: 'geen grens per code',
    van: "if c.pogingen + 1 >= g.per_code then update private.k1_codes set status = 'vervallen' where id = c.id; end if;", naar: '' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'gelijktijdig', wat: 'code niet vergeleken',
    van: 'if c.code_hmac is distinct from p_code_hmac then', naar: 'if false then' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'harde grens', wat: 'geen harde grens per account',
    van: 'a.totaal >= g.h_totaal or ', naar: '' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'blokkadepoging', wat: 'geen onbekende emmer',
    van: 'or (not bekend and a.onbekend >= g.u_onbekend)', naar: '' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'eigen account', wat: 'toestel niet aan het account gebonden',
    van: 'and d.user_id = c.user_id ', naar: '' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'noodstops', wat: 'noodstop codes genegeerd bij controleren',
    van: "if not inst.codes_aan then return query select 'codes-uit'::text, null::text, null::text, null::uuid; return; end if;", naar: '' },
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', test: 'limiet op aanvragen', wat: 'geen limiet op aanvragen',
    van: 'if a.aanvragen_kwartier >= g.aanvragen_kwartier or a.aanvragen_dag >= g.aanvragen_dag then', naar: 'if false then' },
  // Sinds migratie 20261125120000 staat de schakelaar registratie_open in k1_registratie_toegestaan.
  { fn: 'private.k1_registratie_toegestaan(text)', test: 'noodstops', wat: 'registratie dicht genegeerd',
    van: 'or e is null or not inst.registratie_open then', naar: 'or e is null then' },
  // Review stap 3a: R1 (zonder instellingenrij dicht) en R2 (zonder actieve code niets tellen en geen rij).
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', test: 'zonder instellingenrij', wat: 'code verstuurd zonder instellingenrij',
    van: "registratie_open NULL en slaan ze over).\n  if not found then return query select 'codes-uit'::text, null::uuid; return; end if;",
    naar: 'registratie_open NULL en slaan ze over).' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'zonder instellingenrij', wat: 'gecontroleerd zonder instellingenrij',
    van: "if not found then return query select 'codes-uit'::text, null::text, null::text, null::uuid; return; end if;", naar: '' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'zonder actieve code', wat: 'een rij voor een adres zonder code',
    van: "if not exists (select 1 from private.k1_codes k where k.adres_hmac = p_adres_hmac and k.status = 'actief') then", naar: 'if false then' },
  { fn: 'private.k1_controleer(text,text,text,text,boolean)', test: 'zonder actieve code', wat: 'pogingen zonder code tellen mee (het oude gedrag)',
    van: "if not exists (select 1 from private.k1_codes k where k.adres_hmac = p_adres_hmac and k.status = 'actief') then", naar: 'if false then',
    extra: [['if c.id is null or c.verloopt <= now() then', 'if false then']] },
  { fn: 'private.k1_toestellen_intrekken(uuid)', test: 'intrekken', wat: 'toestellen niet ingetrokken',
    van: 'update private.k1_toestellen set ingetrokken = true where user_id = p_user_id and not ingetrokken;', naar: 'perform 1;' },
  // Besloten bèta (migratie 20261125120000, besloten.test.mjs): registratie op uitnodiging, L1, R4, L4, L5, de oude ingang
  // en de grenzenrij.
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'niet-uitgenodigd', wat: 'nieuw account zonder uitnodiging',
    van: "if p_soort = 'signup' and not private.k1_registratie_toegestaan(p_email) then", naar: 'if false then' },
  { fn: 'private.k1_registratie_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'testerslijst', wat: 'testerslijst niet meegeteld',
    van: 'or exists (select 1 from private.testers t where t.email = e)', naar: '' },
  { fn: 'private.k1_registratie_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'open uitnodiging', wat: 'open uitnodiging niet meegeteld',
    van: 'where i.invited_email = e and', naar: 'where false and' },
  { fn: 'private.k1_registratie_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'open uitnodiging', wat: 'verlopen uitnodiging telt mee',
    van: 'and i.expires_at > now());', naar: ');' },
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'L1', wat: 'uitlegmail zonder grens per adres',
    van: "if a.uitleg_op is not null and a.uitleg_op > now() - interval '24 hours' then", naar: 'if false then' },
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'L1', wat: 'registratiecontrole vóór de grenzen (het oude gedrag)',
    van: 'if a.aanvragen_kwartier >= g.aanvragen_kwartier or a.aanvragen_dag >= g.aanvragen_dag then',
    naar: "if (a.aanvragen_kwartier >= g.aanvragen_kwartier or a.aanvragen_dag >= g.aanvragen_dag) and not (p_soort = 'signup' and not private.k1_registratie_toegestaan(p_email)) then" },
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'daggrens uitlegmail', wat: 'uitlegmail zonder grens over alle adressen',
    van: ') >= g.uitleg_per_dag then', naar: ') >= 1000000 then' },
  { fn: 'private.uitnodigingsmail_plek(uuid,text)', bestand: 'besloten.test.mjs', test: 'R4 per account', wat: 'geen grens per account',
    van: ') < g.per_account', naar: ') < 1000000' },
  { fn: 'private.uitnodigingsmail_plek(uuid,text)', bestand: 'besloten.test.mjs', test: 'R4 per adres', wat: 'geen grens per ontvanger',
    van: ') < g.per_adres;', naar: ') < 1000000;' },
  { fn: 'private.uitnodigingsmail_plannen()', bestand: 'besloten.test.mjs', test: 'R4', wat: 'nieuwe uitnodiging zonder grens per account en adres',
    van: "when not plek then 'daglimiet'", naar: "when false then 'daglimiet'" },
  { fn: 'private.uitnodigingsmail_opnieuw(uuid)', bestand: 'besloten.test.mjs', test: 'R4 per account', wat: 'nog eens sturen zonder grens per account en adres',
    van: 'if not private.uitnodigingsmail_plek(uid, ontvanger) then', naar: 'if false then' },
  { fn: 'private.k1_webhook_nieuw(text)', bestand: 'besloten.test.mjs', test: 'L4', wat: 'geen geheugen voor webhook-ids',
    van: 'return n = 1;', naar: 'return true;' },
  { fn: 'private.wachtrij_url_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'L5', wat: 'wachtrij ook via http naar buiten',
    van: '|http://supabase_kong_[a-z0-9_]+:[0-9]{2,5})', naar: '|http://[^/@]+)' },
  { fn: 'private.wachtrij_url_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'L5', wat: 'wachtrij via http naar localhost (de oude uitzondering)',
    van: '|http://supabase_kong_[a-z0-9_]+:[0-9]{2,5})', naar: '|http://(localhost|supabase_kong_[a-z0-9_]+):[0-9]{2,5})' },
  { fn: 'private.wachtrij_url_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'L5', wat: 'wachtrij naar een andere functie of een ander pad',
    van: "/functions/v1/stuur-uitnodiging$'", naar: "/'" },
  { fn: 'private.uitnodigingsmail_aanroepen()', bestand: 'besloten.test.mjs', test: 'L5', wat: 'seintje zonder controle op het adres',
    van: 'or not private.wachtrij_url_toegestaan(url) then', naar: 'then' },
  { fn: 'private.documenten_opruimen_ronde()', bestand: 'besloten.test.mjs', test: 'L5', wat: 'opruimronde zonder controle op het adres',
    van: 'or not private.wachtrij_url_toegestaan(url) then', naar: 'then' },
  { fn: 'private.k1_nieuwe_code(text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'oude ingang', wat: 'oude ingang geeft registratie-stil door',
    van: "case when n.uitkomst = 'registratie-stil' then 'registratie-dicht' else n.uitkomst end", naar: 'n.uitkomst' },
  { fn: 'private.k1_nieuwe_code(text,text,uuid,text,text,text)', bestand: 'besloten.test.mjs', test: 'grenzenrij', wat: 'codes zonder grenzenrij',
    van: "where id = 1;\n  -- Zonder grenzenrij geen codes (fail-closed; anders zijn de grenzen NULL en telt niets mee).\n  if not found then return query select 'codes-uit'::text, null::uuid; return; end if;",
    naar: 'where id = 1;' },
  { fn: 'private.k1_registratie_toegestaan(text)', bestand: 'besloten.test.mjs', test: 'huishouden_open', wat: 'huishouden_open niet meegeteld',
    van: 'return inst.huishouden_open\n    or exists', naar: 'return exists' },
  // Een sabotage in een Edge Function (bron: het bestand). De Edge Runtime van de lokale stack wordt daarvoor herstart
  // (alleen de container van dit project, KG_PROJECT_ID), en na het terugzetten opnieuw.
  { bron: '../../functions/_gedeeld/antwoordtijd.ts', bestand: 'besloten.test.mjs', test: 'adresverraad via de tijd', wat: 'stille weg antwoordt direct',
    van: 'export const MINIMALE_DUUR_MS = TIJDSLIMIET_CODE_MS + 300;', naar: 'export const MINIMALE_DUUR_MS = 0;' },
  { bron: '../../functions/_gedeeld/antwoordtijd.ts', bestand: 'besloten.test.mjs', test: 'adresverraad via de tijd', wat: 'antwoordtijd onder de tijdslimiet van de aanbieder (de oude 1,5 s; Codex #64)',
    van: 'export const MINIMALE_DUUR_MS = TIJDSLIMIET_CODE_MS + 300;', naar: 'export const MINIMALE_DUUR_MS = 1500;' },
  { bron: '../../functions/stuur-code/index.ts', bestand: 'besloten.test.mjs', test: 'herstel en herbevestiging', wat: 'herstel geeft weer een 400 (de oude stand)',
    van: "if (actie === 'recovery' || actie === 'reauthentication' || actie === 'invite') {", naar: 'if (false) {' },
  { bron: '../../functions/stuur-code/index.ts', bestand: 'besloten.test.mjs', test: 'uitlegmail mislukt', wat: 'mislukte uitlegmail toch als succes (de oude stand)',
    van: "      return klaar(weiger(503, MISLUKT));\n    }\n    await meld(true);\n    return klaar(null);\n  }",
    naar: "      return klaar(null);\n    }\n    await meld(true);\n    return klaar(null);\n  }" },
  { bron: '../../functions/stuur-code/index.ts', bestand: 'besloten.test.mjs', test: 'uitlegmail mislukt', wat: 'mislukte uitleg blijft als verstuurd staan (Codex #64)',
    van: "try { await rpc('k1_uitleg_mislukt', { p_adres_hmac: adres }); } catch", naar: 'try { /* niets */ } catch' },
  { bron: '../../functions/stuur-code/index.ts', bestand: 'besloten.test.mjs', test: 'uitlegmail mislukt', wat: 'stille route negeert een storing (Codex #64)',
    van: 'return klaar(storing ? weiger(503, MISLUKT) : null);', naar: 'return klaar(null);' },
  { fn: 'private.k1_storing()', bestand: 'besloten.test.mjs', test: 'uitlegmail mislukt', wat: 'storing nooit gemeld',
    van: 'v.laatste_fout is not null and', naar: 'false and' },
  { fn: 'private.k1_uitleg_mislukt(text)', bestand: 'besloten.test.mjs', test: 'uitlegmail mislukt', wat: 'uitleg_op niet teruggezet',
    van: 'set uitleg_op = null where adres_hmac = p_adres_hmac', naar: 'set uitleg_op = uitleg_op where false' },
  { fn: 'private.uitnodigingsmail_plek(uuid,text)', bestand: 'besloten.test.mjs', test: 'R4 na verwijderen', wat: 'R4 telt de wachtrij, die met het huishouden verdwijnt (Codex #64)',
    van: 'private.uitnodigingsmail_tellingen t', naar: 'private.uitnodigingsmails t', extra: [['private.uitnodigingsmail_tellingen t', 'private.uitnodigingsmails t']] },
  { fn: 'private.uitnodigingsmail_tellen()', bestand: 'besloten.test.mjs', test: 'R4', wat: 'register niet bijgehouden',
    van: "if new.status not in ('vervallen', 'daglimiet') and (new.aanvrager", naar: 'if false and (new.aanvrager' },
  { fn: 'private.uitnodigingsmail_plek(uuid,text)', bestand: 'besloten.test.mjs', test: 'R4 tegelijk', wat: 'geen vergrendeling op het adres',
    van: "perform pg_advisory_xact_lock(hashtextextended('thuisplanner:uitnodigingsmail:adres:' || p_ontvanger, 0));", naar: 'perform 1;' },
  // D6, de uitnodigingsmail (uitnodigingsmail.test.mjs).
  { fn: 'private.uitnodigingsmail_opnieuw(uuid)', bestand: 'uitnodigingsmail.test.mjs', test: 'T17', wat: 'geen 10 minuten tussen mails',
    van: "if found and laatste.gevraagd > now() - interval '10 minutes' then", naar: 'if false then' },
  { fn: 'private.uitnodigingsmail_opnieuw(uuid)', bestand: 'uitnodigingsmail.test.mjs', test: 'T17', wat: 'geen grens van 3 mails',
    van: 'if found and laatste.nummer >= 3 then', naar: 'if false then' },
  { fn: 'private.uitnodigingsmail_opnieuw(uuid)', bestand: 'uitnodigingsmail.test.mjs', test: 'daglimiet', wat: 'geen daglimiet bij nog eens sturen',
    van: 'if private.uitnodigingsmails_vandaag(inv.household_id) >= private.uitnodigingsmail_daglimiet() then', naar: 'if false then' },
  { fn: 'private.uitnodigingsmail_plannen()', bestand: 'uitnodigingsmail.test.mjs', test: 'daglimiet', wat: 'geen daglimiet bij een nieuwe uitnodiging',
    van: 'case when private.uitnodigingsmails_vandaag(new.household_id) >= private.uitnodigingsmail_daglimiet()', naar: 'case when false' },
  // D6, automatische verzending (migratie 20261024120000).
  { fn: 'private.uitnodigingsmail_pak(integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: '^T16: ', wat: 'een vastgelopen poging opnieuw zonder idempotentie',
    van: "set status = case when p_idempotent and m.pogingen < 4 then 'wacht' else 'onzeker' end,", naar: "set status = 'wacht'," },
  { fn: 'private.uitnodigingsmail_pak(integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: 'ingetrokken', wat: 'mail voor een gesloten uitnodiging',
    van: 'if not private.uitnodiging_mailbaar(inv) then', naar: 'if false then' },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: '^T16: ', wat: 'uitkomst ook buiten "bezig"',
    van: "where m.id = p_id and m.status = 'bezig';", naar: 'where m.id = p_id;' },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: '^T16: ', wat: 'een verloren antwoord opnieuw zonder idempotentie',
    van: "else case when p_idempotent and m.pogingen < 4 then 'wacht' else 'onzeker' end end,", naar: "else 'wacht' end," },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: '^T16 met', wat: 'idempotente aanbieder: geen nieuwe poging',
    van: "else case when p_idempotent and m.pogingen < 4 then 'wacht' else 'onzeker' end end,", naar: "else 'onzeker' end," },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: 'opnieuw proberen', wat: 'geen wachttijd tussen pogingen',
    van: 'then now() + greatest(private.uitnodigingsmail_wachttijd(m.pogingen), make_interval(secs => least(coalesce(p_wacht_s, 0), 3600)))', naar: 'then now()' },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: 'opnieuw proberen', wat: 'Retry-After genegeerd',
    van: 'make_interval(secs => least(coalesce(p_wacht_s, 0), 3600))', naar: 'make_interval(secs => 0)' },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: 'opnieuw proberen', wat: 'geen maximum aantal pogingen',
    van: "when p_uitkomst = 'opnieuw' then case when m.pogingen >= 4 then 'mislukt' else 'wacht' end", naar: "when p_uitkomst = 'opnieuw' then 'wacht'" },
  { fn: 'private.uitnodigingsmail_klaar(uuid,text,text,integer,boolean)', bestand: 'uitnodigingsmail.test.mjs', test: 'opnieuw proberen', wat: 'een 4xx toch opnieuw',
    van: "when p_uitkomst = 'mislukt' then 'mislukt'", naar: "when p_uitkomst = 'mislukt' then 'wacht'" },
  { fn: 'private.uitnodigingsmail_bezorging(text,text)', bestand: 'uitnodigingsmail.test.mjs', test: '^V1', wat: 'bezorgd overschrijft niet bezorgd',
    van: "and (m.status in ('aangenomen', 'onzeker') or (m.status = 'bezorgd' and p_uitkomst = 'niet_bezorgd'));", naar: ';' },
  { fn: 'private.uitnodigingsmail_seintje()', bestand: 'uitnodigingsmail.test.mjs', test: '^V1', wat: 'geen seintje (alleen het vangnet)',
    van: 'perform private.uitnodigingsmail_aanroepen();', naar: 'perform 1;' },
  { fn: 'private.uitnodigingsmail_aanroepen()', bestand: 'uitnodigingsmail.test.mjs', test: '^V1', wat: 'het seintje zonder het juiste geheim',
    van: "'X-Thuisplanner-Wachtrij', geheim", naar: "'X-Thuisplanner-Wachtrij', 'fout'" },
  { fn: 'private.uitnodigingsmail_werk()', bestand: 'uitnodigingsmail.test.mjs', test: '^T16: ', wat: 'het vangnet ziet een vastgelopen poging niet',
    van: " or (m.status = 'bezig' and m.bezig_tot < now())", naar: '' },
];

const db = new pg.Client({ connectionString: DB_URL });
await db.connect();
let fouten = 0;
const herstartFuncties = async () => {
  const container = `supabase_edge_runtime_${process.env.KG_PROJECT_ID ?? 'thuisplanner'}`;
  const r = spawnSync('docker', ['restart', container], { encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error(`herstart van ${container} mislukt: ${r.stderr}`);
  await new Promise(klaar => setTimeout(klaar, 8000));
};
const draai = s => {
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-force-exit', '--test-reporter=tap', `--test-name-pattern=${s.test}`, s.bestand ?? 'k1.test.mjs'],
    { env: process.env, encoding: 'utf8', timeout: 600000 });
  return r.status !== 0 && /# fail [1-9]/.test(r.stdout);
};
for (const [i, s] of SABOTAGES.entries()) {
  if (s.bron) {
    const pad = new URL(s.bron, import.meta.url);
    const oud = readFileSync(pad, 'utf8');
    if (!oud.includes(s.van)) { console.log(`TEGENPROEF ${i + 1} ONGELDIG (${s.wat}): tekst niet gevonden`); fouten++; continue; }
    writeFileSync(pad, oud.replace(s.van, s.naar));
    try {
      await herstartFuncties();
      const gevangen = draai(s);
      console.log(`${gevangen ? 'tegenproef' : 'TEGENPROEF'} ${i + 1} ${gevangen ? 'gevangen' : 'NIET GEVANGEN'}: ${s.wat} (test: ${s.test})`);
      if (!gevangen) fouten++;
    } finally { writeFileSync(pad, oud); await herstartFuncties(); }
    continue;
  }
  const def = (await db.query('select pg_get_functiondef($1::regprocedure) d', [s.fn])).rows[0].d;
  // Een sabotage kan meer dan één plek tegelijk veranderen (extra): voor een bescherming die op twee plekken zit.
  const paren = [[s.van, s.naar], ...(s.extra ?? [])];
  if (paren.some(([van]) => !def.includes(van))) { console.log(`TEGENPROEF ${i + 1} ONGELDIG (${s.wat}): tekst niet gevonden`); fouten++; continue; }
  await db.query(paren.reduce((d, [van, naar]) => d.replace(van, naar), def));
  try {
    const gevangen = draai(s);
    console.log(`${gevangen ? 'tegenproef' : 'TEGENPROEF'} ${i + 1} ${gevangen ? 'gevangen' : 'NIET GEVANGEN'}: ${s.wat} (test: ${s.test})`);
    if (!gevangen) fouten++;
  } finally {
    await db.query(def);
  }
}
await db.end();
console.log(`K1-, D6- en bèta-tegenproeven gevangen: ${SABOTAGES.length - fouten} van ${SABOTAGES.length}`);
process.exit(fouten ? 1 : 0);
