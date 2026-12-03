// Tests van een hele ronde tegen een nagebootste GitHub-API (geen netwerk): proefmodus merget nooit, modus "aan"
// merget hoogstens één PR met de sha als slot, en het logboek meldt merges en uitzonderingen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maakClient } from '../github.mjs';
import { leesData, LOG_MERKER, PR_MERKER, ronde } from '../ronde.mjs';
import { codexReactie } from './fixtures.mjs';

const REPO = 'BasHoogstra/Thuisplanner';
const sha = (c) => c.repeat(40);

const BASIS = '9'.repeat(40);

function nepGitHub({ prs, uitrol = 'success', mergeStatus = 200, achter = () => 0, faalOp = null, issues: beginIssues = [], basis = () => BASIS, commits = [], status = null }) {
  let vergelijkingen = 0;
  let basisLezingen = 0;
  const verzoeken = [];
  const issues = beginIssues;
  const reacties = new Map(); // issuenummer -> reacties
  let volgendId = 100;
  const pr = (n) => prs.find((p) => p.number === n);
  const cf = (conclusion) => [{ name: 'Cloudflare Pages', app: { slug: 'cloudflare-workers-and-pages' }, status: 'completed', conclusion }];

  const fetch = async (url, opties = {}) => {
    const u = new URL(url);
    const pad = u.pathname.replace(`/repos/${REPO}/`, '');
    const methode = opties.method ?? 'GET';
    const body = opties.body ? JSON.parse(opties.body) : null;
    verzoeken.push({ methode, pad, body });
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
    let m;
    if (u.pathname === '/graphql') {
      const p = pr(body.variables.nummer);
      return json({ data: { repository: { pullRequest: { reviewThreads: { totalCount: p.draden ?? 0, pageInfo: { hasNextPage: false }, nodes: Array.from({ length: p.draden ?? 0 }, () => ({ isResolved: false })) } } } } });
    }
    if (methode === 'GET' && pad === 'branches/thuisplanner-staging') return json({ commit: { sha: basis(basisLezingen++) } });
    if (methode === 'GET' && (m = pad.match(/^commits\/([0-9a-f]{40})\/check-runs$/)) && m[1] === basis(-1)) return json({ check_runs: uitrol ? cf(uitrol) : [] });
    if (methode === 'GET' && pad === 'commits') return json(commits);
    if (methode === 'GET' && (m = pad.match(/^commits\/([0-9a-f]{40})\/check-runs$/))) {
      const p = prs.find((x) => x.head.sha === m[1]);
      return json({ check_runs: p ? p.checks : cf('success') });
    }
    if (methode === 'GET' && pad.match(/^commits\/[0-9a-f]{40}\/status$/)) return json(status ?? { state: 'pending', total_count: 0, statuses: [] });
    if (methode === 'GET' && pad === 'pulls') return json(prs.map((p) => ({ number: p.number, title: p.title, head: p.head })));
    if (methode === 'GET' && (m = pad.match(/^pulls\/(\d+)$/))) return +m[1] === faalOp ? json({ message: 'Bad gateway' }, 502) : json(pr(+m[1]));
    if (methode === 'GET' && (m = pad.match(/^pulls\/(\d+)\/files$/))) return json(pr(+m[1]).bestanden);
    if (methode === 'GET' && (m = pad.match(/^pulls\/(\d+)\/reviews$/))) return json([]);
    if (methode === 'GET' && (m = pad.match(/^issues\/(\d+)\/comments$/))) return json([...(pr(+m[1])?.reacties ?? []), ...(reacties.get(+m[1]) ?? [])]);
    if (methode === 'GET' && pad.startsWith('compare/')) return json({ behind_by: achter(vergelijkingen++) });
    if (methode === 'GET' && pad === 'issues') return json(u.searchParams.get('state') === 'all' ? issues : issues.filter((i) => i.state === 'open'));
    if (methode === 'POST' && pad === 'issues') {
      const i = { number: 500 + issues.length, state: 'open', title: body.title, body: body.body, user: { login: 'github-actions[bot]' } };
      issues.push(i);
      return json(i, 201);
    }
    if (methode === 'PATCH' && (m = pad.match(/^issues\/(\d+)$/))) {
      Object.assign(issues.find((i) => i.number === +m[1]), body);
      return json({});
    }
    if (methode === 'POST' && (m = pad.match(/^issues\/(\d+)\/comments$/))) {
      const lijst = reacties.get(+m[1]) ?? [];
      lijst.push({ id: volgendId++, user: { login: 'github-actions[bot]', type: 'Bot' }, body: body.body });
      reacties.set(+m[1], lijst);
      return json({}, 201);
    }
    if (methode === 'PATCH' && (m = pad.match(/^issues\/comments\/(\d+)$/))) {
      for (const lijst of reacties.values()) for (const r of lijst) if (r.id === +m[1]) r.body = body.body;
      return json({});
    }
    if (methode === 'PUT' && (m = pad.match(/^pulls\/(\d+)\/merge$/))) {
      if (mergeStatus !== 200) return json({ message: 'Head branch was modified' }, mergeStatus);
      if (body.sha !== pr(+m[1]).head.sha) return json({ message: 'sha mismatch' }, 409);
      return json({ sha: sha('f'), merged: true });
    }
    return json({ message: `niet nagebootst: ${methode} ${pad}` }, 404);
  };
  return { fetch, verzoeken, issues, reacties };
}

function maakPr(nummer, letter, over = {}) {
  return {
    number: nummer,
    title: `PR ${nummer}`,
    state: 'open',
    draft: false,
    base: { ref: 'thuisplanner-staging' },
    head: { sha: sha(letter), repo: { full_name: REPO } },
    labels: [],
    mergeable: true,
    mergeable_state: 'clean',
    bestanden: [{ filename: 'docs/iets.md', status: 'modified', additions: 3, deletions: 1, patch: '+tekst' }],
    checks: [{ name: 'migraties-online', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }],
    reacties: [codexReactie({ sha: sha(letter) })],
    ...over,
  };
}

const client = (nep) => maakClient({ token: 't', repo: REPO, api: 'https://api.test', fetch: nep.fetch });
const stil = () => {};
const vast = () => new Date('2026-12-02T12:00:00Z');

test('proefmodus: merget nooit, maar meldt wat er zou gebeuren', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a'), maakPr(2, 'b', { bestanden: [{ filename: 'thuisplanner/supabase/migrations/x.sql', status: 'added', additions: 5, deletions: 0 }] })] });
  const u = await ronde(client(nep), { modus: 'proef', log: stil, nu: vast });
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.equal(u.gemerged, null);
  assert.deepEqual(u.oordelen.map((o) => o.besluit), ['mergen', 'bas']);
  const log = nep.issues[0];
  assert.ok(log.body.includes(LOG_MERKER) && log.body.includes('proef (merget niets)'));
  const data = leesData(log.body);
  assert.deepEqual(data.klaar.map((k) => k.pr), [1]);
  assert.deepEqual(data.uitzonderingen.map((k) => k.pr), [2]);
  assert.ok(nep.reacties.get(1)[0].body.includes('Proefmodus'));
  assert.ok(nep.reacties.get(2)[0].body.includes('Bas beslist'));
});

test('een onbekende modus is proef', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a')] });
  const u = await ronde(client(nep), { modus: 'ja', log: stil, nu: vast });
  assert.equal(u.modus, 'proef');
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
});

test('modus aan: hoogstens één merge per ronde, met de sha als slot; daarna wacht de rest op de uitrol', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a'), maakPr(2, 'b')] });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  const merges = nep.verzoeken.filter((v) => v.methode === 'PUT');
  assert.equal(merges.length, 1);
  assert.equal(merges[0].pad, 'pulls/1/merge');
  assert.equal(merges[0].body.sha, sha('a'));
  assert.equal(merges[0].body.merge_method, 'merge');
  assert.equal(u.gemerged.pr, 1);
  assert.equal(u.oordelen[1].besluit, 'wachten');
  assert.ok(u.oordelen[1].redenen.some((r) => r.code === 'staging-bezig'));
  const data = leesData(nep.issues[0].body);
  assert.equal(data.gemerged[0].pr, 1);
  assert.equal(data.gemerged[0].uitrol, 'bezig');
  const melding = nep.reacties.get(nep.issues[0].number).at(-1).body;
  assert.ok(melding.includes('Automatisch gemerged: #1'));
});

test('modus aan: niets bij een mislukte vorige staginguitrol', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], uitrol: 'failure' });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.equal(u.oordelen[0].besluit, 'bas');
  assert.ok(nep.issues[0].body.includes('Automatisch mergen staat stil'));
});

test('modus aan: geweigerde merge (PR intussen veranderd) laat de ronde niet vallen', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], mergeStatus: 409 });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.gemerged, null);
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'merge-geweigerd'));
});

test('alleen lezen: geen enkele schrijfactie', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a'), maakPr(2, 'b', { draft: true })] });
  await ronde(client(nep), { modus: 'aan', schrijven: false, log: stil, nu: vast });
  assert.deepEqual(nep.verzoeken.filter((v) => v.methode !== 'GET' && v.pad !== '/graphql'), []);
});

test('tweede ronde: logboek bijgewerkt (geen tweede issue), PR-reactie niet herhaald, uitzondering één keer gemeld, uitrolstand bijgewerkt', async () => {
  const prs = [maakPr(1, 'a'), maakPr(2, 'b', { labels: [{ name: 'privacy' }] })];
  const nep = nepGitHub({ prs });
  const c = client(nep);
  await ronde(c, { modus: 'aan', log: stil, nu: vast });
  // PR 1 is gemerged en verdwijnt uit de open lijst.
  prs.splice(0, 1);
  await ronde(c, { modus: 'aan', log: stil, nu: vast });
  assert.equal(nep.issues.length, 1);
  const log = nep.issues[0];
  const data = leesData(log.body);
  assert.equal(data.gemerged.length, 1);
  assert.equal(data.gemerged[0].uitrol, 'success'); // gelezen van de check-run op de mergecommit
  const logMeldingen = nep.reacties.get(log.number).map((r) => r.body);
  assert.equal(logMeldingen.filter((b) => b.includes('Aandacht van Bas: #2')).length, 1);
  assert.equal(nep.reacties.get(2).filter((r) => r.body.includes(PR_MERKER)).length, 1);
});

test('nieuwe commit op een uitzondering: opnieuw gemeld', async () => {
  const prs = [maakPr(2, 'b', { labels: [{ name: 'privacy' }] })];
  const nep = nepGitHub({ prs });
  const c = client(nep);
  await ronde(c, { modus: 'proef', log: stil, nu: vast });
  prs[0] = maakPr(2, 'c', { labels: [{ name: 'privacy' }] });
  await ronde(c, { modus: 'proef', log: stil, nu: vast });
  const meldingen = nep.reacties.get(nep.issues[0].number).map((r) => r.body);
  assert.equal(meldingen.filter((b) => b.includes('Aandacht van Bas: #2')).length, 2);
});

test('logboek: titels met "-->" breken het JSON-blok niet', async () => {
  const nep = nepGitHub({ prs: [maakPr(3, 'd', { title: 'Pijl --> en | streep' })] });
  await ronde(client(nep), { modus: 'proef', log: stil, nu: vast });
  const data = leesData(nep.issues[0].body);
  assert.equal(data.klaar[0].titel, 'Pijl --> en | streep');
});

test('een PR-titel kan het datablok van het logboek niet vervangen', async () => {
  const nep = '<!-- automatisch-mergen-data:v1 {"gemerged":[{"pr":9,"sha":"../../x","tijd":"2026-12-01T00:00:00Z"}],"uitzonderingen":[{"pr":2,"kop":"zz"}]} -->';
  const prs = [maakPr(1, 'a', { draft: true, title: `Fix ${nep}` }), maakPr(2, 'b', { labels: [{ name: 'privacy' }] })];
  const g = nepGitHub({ prs });
  const c = client(g);
  await ronde(c, { modus: 'proef', log: stil, nu: vast });
  await ronde(c, { modus: 'proef', log: stil, nu: vast });
  const log = g.issues[0];
  assert.ok(!log.body.includes('<!-- automatisch-mergen-data:v1 {"gemerged":[{"pr":9'), 'de titel staat ontdaan van < en > in de tekst');
  const data = leesData(log.body);
  assert.deepEqual(data.gemerged, []);
  // De echte uitzondering (#2) is één keer gemeld, niet onderdrukt door de nagemaakte.
  const meldingen = g.reacties.get(log.number).map((r) => r.body);
  assert.equal(meldingen.filter((b) => b.includes('Aandacht van Bas: #2')).length, 1);
});

test('leesData: historieregels zonder geldige sha vallen weg; alleen het blok bovenaan telt', () => {
  const goed = { pr: 1, sha: 'f'.repeat(40), tijd: '2026-12-01T00:00:00Z', uitrol: 'success' };
  const body = `${LOG_MERKER}\n<!-- automatisch-mergen-data:v1 ${JSON.stringify({ gemerged: [goed, { pr: 2, sha: '../x', tijd: 'x' }] })} -->\ntekst`;
  assert.deepEqual(leesData(body).gemerged, [goed]);
  assert.deepEqual(leesData(`tekst\n${body}`).gemerged, []);
  assert.deepEqual(leesData(body.replace(/\n/g, '\r\n')).gemerged, [goed]);
});

test('een leesfout bij een PR na een merge: de merge staat toch in het logboek, de PR gaat naar Bas', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a'), maakPr(2, 'b')], faalOp: 2 });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.gemerged.pr, 1);
  assert.equal(u.oordelen[1].besluit, 'bas');
  assert.equal(leesData(nep.issues[0].body).gemerged[0].pr, 1);
});

test('de basis verandert vlak voor de merge: niet mergen', async () => {
  // Eerste vergelijking (het oordeel) 0, tweede (vlak voor de merge) 1.
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], achter: (i) => (i === 0 ? 0 : 1) });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.equal(u.gemerged, null);
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'basis-veranderd'));
});

test('plafond: drie automatische merges in 24 uur uit het logboek, dan naar Bas', async () => {
  const merge = (i, uur) => ({ pr: 10 + i, titel: 't', sha: String(i).repeat(40).slice(0, 40).replace(/\d/g, 'e'), tijd: `2026-12-02T0${uur}:00:00.000Z`, uitrol: 'success', functioneleRegels: 10 });
  const body = `${LOG_MERKER}\n<!-- automatisch-mergen-data:v1 ${JSON.stringify({ gemerged: [merge(1, 9), merge(2, 8), merge(3, 7)], uitzonderingen: [] })} -->\n`;
  const issues = [{ number: 700, state: 'open', title: 't', body, user: { login: 'github-actions[bot]' } }];
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], issues });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.oordelen[0].besluit, 'bas');
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'plafond'));
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
});

test('kort na een eigen merge telt een nog ontbrekende Cloudflare-check als "bezig", niet als onbekend', async () => {
  const body = `${LOG_MERKER}\n<!-- automatisch-mergen-data:v1 ${JSON.stringify({ gemerged: [{ pr: 5, titel: 't', sha: 'e'.repeat(40), tijd: '2026-12-02T11:55:00.000Z', uitrol: 'bezig', functioneleRegels: 0 }], uitzonderingen: [] })} -->\n`;
  const issues = [{ number: 700, state: 'open', title: 't', body, user: { login: 'github-actions[bot]' } }];
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], issues, uitrol: null });
  // uitrol: null → de nagebootste basis heeft geen Cloudflare-check (stand "onbekend").
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.staging, 'bezig');
  assert.equal(u.oordelen[0].besluit, 'wachten');
});

// Bevindingen van de Codex-review van 3 december 2026.
const logboekMet = (data, state = 'open') => [{ number: 700, state, title: 't', body: `${LOG_MERKER}\n<!-- automatisch-mergen-data:v1 ${JSON.stringify(data)} -->\n`, user: { login: 'github-actions[bot]' } }];
const recenteMerge = (i) => ({ pr: 10 + i, titel: 't', sha: String.fromCharCode(97 + i).repeat(40), tijd: `2026-12-02T0${i}:00:00.000Z`, uitrol: 'success', functioneleRegels: 10 });

test('Codex: commitstatussen buiten de eerste pagina of een rode gecombineerde status: niet mergen', async () => {
  const groen30 = Array.from({ length: 30 }, (_, i) => ({ context: `s${i}`, state: 'success' }));
  for (const status of [{ state: 'failure', total_count: 31, statuses: groen30 }, { state: 'failure', total_count: 30, statuses: groen30 }]) {
    const nep = nepGitHub({ prs: [maakPr(1, 'a')], status });
    const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
    assert.notEqual(u.oordelen[0].besluit, 'mergen');
    assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  }
  // Alles groen en volledig: wel.
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], status: { state: 'success', total_count: 30, statuses: groen30 } });
  assert.equal((await ronde(client(nep), { modus: 'proef', log: stil, nu: vast })).oordelen[0].besluit, 'mergen');
});

test('Codex: bestaand logboek zonder leesbaar datablok: Bas, niet overschreven, niet gemerged', async () => {
  const issues = [{ number: 700, state: 'open', title: 't', body: `${LOG_MERKER}\n<!-- automatisch-mergen-data:v1 {kapot -->\n`, user: { login: 'github-actions[bot]' } }];
  const voor = issues[0].body;
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], issues });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.historieOnleesbaar, true);
  assert.equal(u.oordelen[0].besluit, 'bas');
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'historie-onleesbaar'));
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.equal(nep.issues.length, 1);
  assert.equal(nep.issues[0].body, voor);
  assert.equal(leesData(undefined).onleesbaar, false);
});

test('Codex: automatische merge die in het logboek ontbreekt (schrijffout), telt via Git toch mee voor het plafond', async () => {
  const commits = [{ sha: 'c'.repeat(40), commit: { message: 'Merge pull request #41 (automatisch, docs/automatisch-mergen.md)\n\nx', committer: { date: '2026-12-02T11:00:00Z' } } }];
  const functioneel = { bestanden: [{ filename: 'tools/regiebord/regiebord.html', status: 'modified', additions: 5, deletions: 0, patch: '@@ -1 +1,2 @@\n x\n+const rustig = 1;' }], checks: [...maakPr(1, 'a').checks, { name: 'bord', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }] };
  const nep = nepGitHub({ prs: [maakPr(1, 'a', functioneel)], commits, issues: logboekMet({ gemerged: [], uitzonderingen: [] }) });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(u.oordelen[0].besluit, 'bas');
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'plafond'));
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  // De herstelde merge staat nu in het logboek.
  assert.equal(leesData(nep.issues[0].body).gemerged[0].pr, 41);
  // Drie automatische merges alleen in Git: ook het aantal telt.
  const drie = [0, 1, 2].map((i) => ({ sha: String(i + 1).repeat(40), commit: { message: `Merge pull request #${50 + i} (automatisch, docs/automatisch-mergen.md)`, committer: { date: '2026-12-02T10:00:00Z' } } }));
  const nep2 = nepGitHub({ prs: [maakPr(1, 'a')], commits: drie });
  assert.ok((await ronde(client(nep2), { modus: 'aan', log: stil, nu: vast })).oordelen[0].redenen.some((r) => r.code === 'plafond'));
});

test('Codex: de basistak verschuift na het lezen van de uitrol: niet mergen', async () => {
  // Eerste lezing (begin van de ronde) de vastgelegde basis, vlak voor de merge een nieuwere; "achter" blijft 0.
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], basis: (i) => (i >= 1 ? sha('8') : BASIS) });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'basis-veranderd'));
  // De vergelijking gaat over de vastgelegde basiscommit, niet over de taknaam.
  assert.ok(nep.verzoeken.some((v) => v.pad === `compare/${BASIS}...${sha('a')}`));
});

test('Codex: een gesloten logboek wordt verder gebruikt (plafond blijft gelden, geen nieuw issue)', async () => {
  const nep = nepGitHub({ prs: [maakPr(1, 'a')], issues: logboekMet({ gemerged: [recenteMerge(1), recenteMerge(2), recenteMerge(3)], uitzonderingen: [] }, 'closed') });
  const u = await ronde(client(nep), { modus: 'aan', log: stil, nu: vast });
  assert.ok(u.oordelen[0].redenen.some((r) => r.code === 'plafond'));
  assert.equal(nep.verzoeken.filter((v) => v.methode === 'PUT').length, 0);
  assert.equal(nep.issues.length, 1);
});

test('Codex (#92): alleen lezen leest het logboek ook, en geeft hetzelfde oordeel als de echte ronde', async () => {
  const gelogd = { pr: 41, titel: 't', sha: 'c'.repeat(40), tijd: '2026-12-02T11:00:00.000Z', uitrol: 'success', functioneleRegels: 10 };
  const commits = [{ sha: gelogd.sha, commit: { message: 'Merge pull request #41 (automatisch, docs/automatisch-mergen.md)', committer: { date: gelogd.tijd } } }];
  const functioneel = { bestanden: [{ filename: 'tools/regiebord/regiebord.html', status: 'modified', additions: 5, deletions: 0, patch: '@@ -1 +1,2 @@\n x\n+const rustig = 1;' }], checks: [...maakPr(1, 'a').checks, { name: 'bord', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' } }] };
  const oordeel = async (schrijven) => {
    const nep = nepGitHub({ prs: [maakPr(1, 'a', functioneel)], commits, issues: logboekMet({ gemerged: [gelogd], uitzonderingen: [] }) });
    const u = await ronde(client(nep), { modus: 'proef', schrijven, log: stil, nu: vast });
    if (!schrijven) assert.deepEqual(nep.verzoeken.filter((v) => v.methode !== 'GET' && v.pad !== '/graphql'), []);
    return u.oordelen[0].besluit;
  };
  assert.equal(await oordeel(false), 'mergen');
  assert.equal(await oordeel(true), 'mergen');
});
