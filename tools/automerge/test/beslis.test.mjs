// Tests van het oordeel (node --test). Elke voorwaarde van Bas heeft een eigen tegenproef: precies die ene voorwaarde
// niet vervuld, dan geen merge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beoordeel, codexStaat, deelIn, stagingUitrol } from '../beslis.mjs';
import { codexReactie } from './fixtures.mjs';

const REPO = 'BasHoogstra/Thuisplanner';
const KOP = 'a'.repeat(40);

/** Een PR die aan alle voorwaarden voldoet; elke test verandert precies één ding. */
export function groen(over = {}) {
  return {
    repo: REPO,
    pr: {
      number: 90,
      title: 'Regiebord: rustiger tellers',
      state: 'open',
      draft: false,
      base: { ref: 'thuisplanner-staging' },
      head: { sha: KOP, repo: { full_name: REPO } },
      labels: [],
      mergeable: true,
      mergeable_state: 'clean',
    },
    bestanden: [
      { filename: 'tools/regiebord/regiebord.html', status: 'modified', additions: 40, deletions: 10 },
      { filename: 'tools/regiebord/test/bord.spec.mjs', status: 'modified', additions: 30, deletions: 0 },
      { filename: 'docs/regiebord-werkpakketten.md', status: 'modified', additions: 5, deletions: 1 },
    ],
    bestandenVolledig: true,
    checkRuns: [
      { name: 'migraties-online', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } },
      { name: 'bord', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } },
    ],
    statussen: [],
    reacties: [codexReactie()],
    reviews: [],
    onopgelosteDraden: 0,
    achterOpBasis: 0,
    staging: { uitrol: 'success' },
    ...over,
  };
}

const met = (pad, waarde) => {
  const g = groen();
  const delen = pad.split('.');
  let o = g;
  for (const d of delen.slice(0, -1)) o = o[d];
  o[delen.at(-1)] = waarde;
  return g;
};
const codes = (o) => o.redenen.map((r) => r.code);

test('alle voorwaarden vervuld: mergen, en de staginguitrol wordt gemeld', () => {
  const o = beoordeel(groen());
  assert.equal(o.besluit, 'mergen', JSON.stringify(o.redenen));
  assert.equal(o.samenvatting.staginguitrol, true);
  assert.deepEqual(o.samenvatting.verplichteChecks.sort(), ['bord', 'migraties-online']);
});

test('alleen documentatie: mergen met alleen migraties-online', () => {
  const g = groen({
    bestanden: [{ filename: 'docs/thuisplanner-agenda.md', status: 'modified', additions: 900, deletions: 0 }],
    checkRuns: [{ name: 'migraties-online', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }],
  });
  assert.equal(beoordeel(g).besluit, 'mergen');
});

// --- CI ---
test('CI rood: wachten', () => {
  const g = groen();
  g.checkRuns[1].conclusion = 'failure';
  assert.equal(beoordeel(g).besluit, 'wachten');
  assert.ok(codes(beoordeel(g)).includes('check-rood'));
});
test('CI loopt nog: wachten', () => {
  const g = groen();
  g.checkRuns[0].status = 'in_progress';
  g.checkRuns[0].conclusion = null;
  assert.ok(codes(beoordeel(g)).includes('check-bezig'));
});
test('verplichte check ontbreekt (bijvoorbeeld door een padfilter of een niet gestarte run): wachten', () => {
  const g = groen({ checkRuns: [{ name: 'migraties-online', status: 'completed', conclusion: 'success' }] });
  const o = beoordeel(g);
  assert.equal(o.besluit, 'wachten');
  assert.ok(o.redenen.some((r) => r.code === 'check-ontbreekt' && r.tekst.includes('"bord"')));
});
test('app-code vraagt app, database, integratie en tegenproeven', () => {
  const g = groen({ bestanden: [{ filename: 'thuisplanner/app/src/screens/Vandaag.tsx', status: 'modified', additions: 10, deletions: 2 }] });
  const o = beoordeel(g);
  for (const c of ['app', 'database', 'supabase-integratie', 'supabase-tegenproeven', 'migraties-online']) {
    assert.ok(o.samenvatting.verplichteChecks.includes(c), c);
  }
  assert.equal(o.besluit, 'wachten');
});
test('een check met de juiste naam van een andere app telt niet als verplichte check', () => {
  const g = groen();
  g.checkRuns[1].app = { slug: 'iemand-anders' };
  const o = beoordeel(g);
  assert.equal(o.besluit, 'wachten');
  assert.ok(o.redenen.some((r) => r.code === 'check-ontbreekt' && r.tekst.includes('"bord"')));
});
test('geannuleerde of verlopen check telt niet als groen', () => {
  for (const conclusie of ['cancelled', 'timed_out', 'action_required', 'stale', null]) {
    const g = groen();
    g.checkRuns[1].conclusion = conclusie;
    assert.notEqual(beoordeel(g).besluit, 'mergen', String(conclusie));
  }
});
test('een rode commit-status (oude stijl) blokkeert ook', () => {
  assert.equal(beoordeel(groen({ statussen: [{ context: 'x', state: 'failure' }] })).besluit, 'wachten');
});

// --- Codex ---
test('geen Codex-review: wachten', () => {
  assert.ok(codes(beoordeel(groen({ reacties: [] }))).includes('codex-ontbreekt'));
});
test('Codex-review hoort bij een oudere commit: wachten', () => {
  assert.ok(codes(beoordeel(groen({ reacties: [codexReactie({ sha: 'b'.repeat(40) })] }))).includes('codex-oud'));
});
test('Codex-review nog bezig of mislukt: wachten', () => {
  for (const status of ['in_progress', 'failed', null]) {
    assert.ok(codes(beoordeel(groen({ reacties: [codexReactie({ status })] }))).includes('codex-bezig'), String(status));
  }
});
test('Codex heeft bevindingen op de laatste commit: wachten', () => {
  assert.ok(codes(beoordeel(groen({ reacties: [codexReactie({ any: true })] }))).includes('codex-bevindingen'));
  assert.ok(codes(beoordeel(groen({ reacties: [codexReactie({ open: true })] }))).includes('codex-bevindingen'));
});
test('Claude kan Codex niet nabootsen: dezelfde tekst van een ander account telt niet', () => {
  const nep = codexReactie({ login: 'BasHoogstra', type: 'User' });
  assert.ok(codes(beoordeel(groen({ reacties: [nep] }))).includes('codex-ontbreekt'));
  const nepBot = codexReactie({ login: 'chatgpt-codex-connector[bot]', type: 'User' });
  assert.ok(codes(beoordeel(groen({ reacties: [nepBot] }))).includes('codex-ontbreekt'));
});
test('de laatst bijgewerkte Codex-status telt', () => {
  const oud = { ...codexReactie({ any: true }), updated_at: '2026-12-01T09:00:00Z' };
  const nieuw = { ...codexReactie(), id: 2, updated_at: '2026-12-01T11:00:00Z' };
  assert.equal(beoordeel(groen({ reacties: [nieuw, oud] })).besluit, 'mergen');
  assert.equal(codexStaat([nieuw, oud]).code_review.has_any_findings, false);
});
test('bevindingen van de Codex-beveiligingsreview: Bas', () => {
  const r = codexReactie({ security: { commit_sha: KOP, has_any_findings: true, has_unresolved_findings: false, status: 'completed' } });
  assert.equal(beoordeel(groen({ reacties: [r] })).besluit, 'bas');
});
test('onleesbare Codex-status: Bas', () => {
  const r = codexReactie();
  r.body = '<!-- codex-review-state:v1 {kapot} -->';
  assert.equal(beoordeel(groen({ reacties: [r] })).besluit, 'bas');
});

// --- Reviewbevindingen ---
test('open reviewdraad: wachten', () => {
  assert.ok(codes(beoordeel(groen({ onopgelosteDraden: 1 }))).includes('open-draden'));
});
test('draden niet te lezen: Bas (nooit stil goedkeuren)', () => {
  assert.equal(beoordeel(groen({ onopgelosteDraden: null })).besluit, 'bas');
});
test('iemand vraagt wijzigingen: wachten; een latere goedkeuring van dezelfde persoon heft dat op', () => {
  const r1 = { user: { login: 'BasHoogstra' }, state: 'CHANGES_REQUESTED' };
  assert.ok(codes(beoordeel(groen({ reviews: [r1] }))).includes('wijzigingen-gevraagd'));
  const r2 = { user: { login: 'BasHoogstra' }, state: 'APPROVED' };
  assert.equal(beoordeel(groen({ reviews: [r1, r2] })).besluit, 'mergen');
});

// --- Mergeconflicten en basis ---
test('mergeconflict: wachten', () => {
  assert.ok(codes(beoordeel(met('pr.mergeable', false))).includes('conflict'));
  assert.ok(codes(beoordeel(met('pr.mergeable_state', 'dirty'))).includes('conflict'));
});
test('mergebaarheid nog onbekend: wachten', () => {
  assert.ok(codes(beoordeel(met('pr.mergeable', null))).includes('mergebaar-onbekend'));
});
test('achter op de basis: wachten (CI en Codex zagen een oude basis)', () => {
  assert.ok(codes(beoordeel(groen({ achterOpBasis: 2 }))).includes('achter'));
  assert.ok(codes(beoordeel(groen({ achterOpBasis: null }))).includes('basis-onbekend'));
});

// --- Uitzonderingen voor Bas ---
const basBij = (pad) => {
  const g = groen({ bestanden: [...groen().bestanden, { filename: pad, status: 'modified', additions: 1, deletions: 1 }] });
  return beoordeel(g);
};
test('databasewijzigingen: Bas', () => {
  for (const pad of [
    'thuisplanner/supabase/migrations/20261210120000_iets.sql',
    'thuisplanner/supabase/functions/push/index.ts',
    'thuisplanner/supabase/tests/rls_tests.sql',
    'supabase/migrations/x.sql',
    'iets/anders.sql',
  ]) assert.equal(basBij(pad).besluit, 'bas', pad);
});
test('beveiliging en privacy (ook in app-code): Bas', () => {
  for (const pad of [
    'thuisplanner/app/src/lib/lokaal/sessie.ts',
    'thuisplanner/app/src/lib/auth.ts',
    'thuisplanner/app/src/screens/Inloggen.tsx',
    'thuisplanner/app/src/lib/privacy.ts',
    'thuisplanner/app/src/lib/omgeving.ts',
    'thuisplanner/app/src/pwa/push.ts',
    'thuisplanner/app/src/screens/Account.tsx',
    'thuisplanner/app/src/lib/leden.ts',
    'thuisplanner/app/src/lib/export.ts',
    'thuisplanner/app/public/_headers',
    'thuisplanner/app/public/sw.js',
    'SECURITY.md',
  ]) assert.equal(basBij(pad).besluit, 'bas', pad);
});
test('uitrol, build en afhankelijkheden: Bas', () => {
  for (const pad of [
    '.github/workflows/thuisplanner-app.yml',
    'tools/automerge/regels.mjs',
    'thuisplanner/app/package.json',
    'thuisplanner/app/package-lock.json',
    'tools/regiebord/package.json',
    'thuisplanner/app/vite.config.ts',
    'thuisplanner/app/playwright.staging.config.ts',
    'thuisplanner/app/scripts/staging-kenmerk.mjs',
    'thuisplanner/omgevingen.json',
    'thuisplanner/app/.env.staging',
  ]) assert.equal(basBij(pad).besluit, 'bas', pad);
});
test('productkompas, roadmap en agentinstructies: Bas', () => {
  for (const pad of ['PRODUCT_PRINCIPLES.md', 'docs/productkompas-beslissingen.md', 'docs/roadmap.md', 'AGENTS.md', 'CLAUDE.md']) {
    assert.equal(basBij(pad).besluit, 'bas', pad);
  }
});
test('onbekend pad (Huisplan-site, website, root): Bas', () => {
  for (const pad of ['index.html', 'sw.js', 'thuisplanner/website/index.html', '.gitattributes', 'tests/huisplan.test.js']) {
    assert.equal(basBij(pad).besluit, 'bas', pad);
  }
});
test('hernoemen vanuit een gevoelig pad telt ook', () => {
  const g = groen({ bestanden: [{ filename: 'thuisplanner/app/src/lib/hulp.ts', previous_filename: 'thuisplanner/app/src/lib/auth.ts', status: 'renamed', additions: 0, deletions: 0 }] });
  assert.equal(beoordeel(g).besluit, 'bas');
});
test('een testbestand verwijderen: Bas (tests niet verzwakken)', () => {
  const g = groen({ bestanden: [...groen().bestanden, { filename: 'tools/regiebord/test/oud.spec.mjs', status: 'removed', additions: 0, deletions: 80 }] });
  assert.equal(beoordeel(g).besluit, 'bas');
});
test('grote functionele wijziging: Bas', () => {
  const g = groen();
  g.bestanden[0].additions = 290; // 290 + 10 = 300: precies op de grens, nog toegestaan
  assert.equal(beoordeel(g).besluit, 'mergen');
  g.bestanden[0].additions = 291;
  assert.equal(beoordeel(g).besluit, 'bas');
  const veel = groen({ bestanden: Array.from({ length: 13 }, (_, i) => ({ filename: `thuisplanner/app/src/screens/S${i}.tsx`, status: 'modified', additions: 1, deletions: 0 })) });
  assert.ok(codes(beoordeel(veel)).includes('groot'));
});
test('documentatie en tests tellen niet mee voor "groot"', () => {
  const g = groen();
  g.bestanden[1].additions = 2000;
  g.bestanden[2].additions = 2000;
  assert.equal(beoordeel(g).besluit, 'mergen');
});
test('labels en titelwoorden: Bas', () => {
  for (const label of ['niet-automatisch', 'database', 'Privacy', 'beveiliging', 'uitrol']) {
    assert.equal(beoordeel(met('pr.labels', [{ name: label }])).besluit, 'bas', label);
  }
  for (const titel of ['Migratie voor taken', 'Bèta: inloggen', 'Uitrol naar productie', 'RLS aanscherpen']) {
    assert.equal(beoordeel(met('pr.title', titel)).besluit, 'bas', titel);
  }
  assert.equal(beoordeel(met('pr.title', 'Regiebord: urls korter')).besluit, 'mergen');
});
test('productie-uitrol: alleen naar thuisplanner-staging, nooit naar main of de bèta', () => {
  for (const basis of ['main', 'thuisplanner-beta', 'thuisplanner-besloten-beta']) {
    const o = beoordeel(met('pr.base', { ref: basis }));
    assert.equal(o.besluit, 'bas', basis);
    assert.ok(codes(o).includes('basistak'));
  }
});
test('PR uit een vork: Bas', () => {
  assert.equal(beoordeel(met('pr.head', { sha: KOP, repo: { full_name: 'iemand/Thuisplanner' } })).besluit, 'bas');
  assert.equal(beoordeel(met('pr.head', { sha: KOP, repo: null })).besluit, 'bas');
});
test('concept (draft): wachten', () => {
  assert.ok(codes(beoordeel(met('pr.draft', true))).includes('concept'));
});
test('onvolledige of lege bestandenlijst: Bas', () => {
  assert.equal(beoordeel(groen({ bestandenVolledig: false })).besluit, 'bas');
  assert.equal(beoordeel(groen({ bestanden: [] })).besluit, 'bas');
});

// --- Staginguitrol ---
test('vorige staginguitrol mislukt: Bas; bezig: wachten; onbekend: Bas', () => {
  assert.equal(beoordeel(groen({ staging: { uitrol: 'failure' } })).besluit, 'bas');
  assert.equal(beoordeel(groen({ staging: { uitrol: 'bezig' } })).besluit, 'wachten');
  assert.equal(beoordeel(groen({ staging: { uitrol: 'onbekend' } })).besluit, 'bas');
});
test('stagingUitrol leest alleen de check-run van de Cloudflare-app', () => {
  const cf = (status, conclusion) => ({ name: 'Cloudflare Pages', app: { slug: 'cloudflare-workers-and-pages' }, status, conclusion });
  assert.equal(stagingUitrol([cf('completed', 'success')]), 'success');
  assert.equal(stagingUitrol([cf('completed', 'failure')]), 'failure');
  assert.equal(stagingUitrol([cf('in_progress', null)]), 'bezig');
  assert.equal(stagingUitrol([{ name: 'Cloudflare Pages', app: { slug: 'iemand-anders' }, status: 'completed', conclusion: 'success' }]), 'onbekend');
  assert.equal(stagingUitrol([]), 'onbekend');
});

test('deelIn: soorten', () => {
  assert.equal(deelIn({ filename: 'docs/x.md' }).soort, 'documentatie');
  assert.equal(deelIn({ filename: 'docs/thuisplanner-meldingen.md' }).soort, 'documentatie'); // gevoelige woorden tellen niet in docs
  assert.equal(deelIn({ filename: 'thuisplanner/app/tests/vandaag.test.tsx' }).soort, 'test');
  assert.equal(deelIn({ filename: 'thuisplanner/app/src/screens/Vandaag.tsx' }).soort, 'functioneel');
  assert.equal(deelIn({ filename: 'thuisplanner/app/README.md' }).soort, 'documentatie');
});
