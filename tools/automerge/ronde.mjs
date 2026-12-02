// Automatisch mergen: één ronde (docs/automatisch-mergen.md).
//
// 1. Leest alle open PR's naar de basistak en beoordeelt ze (beslis.mjs).
// 2. Modus "aan": merget hoogstens één PR per ronde, met de commit-sha als slot (veranderde de PR intussen, dan weigert
//    GitHub). Modus "proef" (standaard): merget niets en meldt alleen wat er zou gebeuren.
// 3. Werkt het logboek-issue bij (één issue, door de bot beheerd): wat er gemerged is, de staginguitrol daarvan, en de
//    uitzonderingen die Bas' aandacht nodig hebben, ook als JSON voor de regie (die het op het regiebord zet).
// 4. Zet op een PR die naar Bas gaat (of gemerged wordt) één reactie met de redenen; die wordt bijgewerkt, niet herhaald.

import { BASISTAK } from './regels.mjs';
import { beoordeel, stagingUitrol } from './beslis.mjs';
import { openDraden } from './github.mjs';

export const LOG_MERKER = '<!-- automatisch-mergen-logboek:v1 -->';
export const PR_MERKER = '<!-- automatisch-mergen-oordeel:v1 -->';
const DATA = /<!-- automatisch-mergen-data:v1 ([\s\S]*?) -->/;
export const LOG_TITEL = 'Automatisch mergen: logboek en uitzonderingen';
const BOT = 'github-actions[bot]';
const MAX_HISTORIE = 25;

/** Verzamelt alles wat beoordeel() nodig heeft voor één PR. Wat niet te lezen is, blijft null (= nooit groen). */
export async function verzamel(client, nummer, staging) {
  const pr = await client.get(`pulls/${nummer}`);
  const kop = pr.head.sha;
  const [bestanden, runs, status, reacties, reviews, draden, vergelijking] = await Promise.all([
    client.alles(`pulls/${nummer}/files`),
    client.alles(`commits/${kop}/check-runs`, { sleutel: 'check_runs' }),
    client.get(`commits/${kop}/status`).catch(() => null),
    client.alles(`issues/${nummer}/comments`),
    client.alles(`pulls/${nummer}/reviews`),
    openDraden(client, nummer),
    client.get(`compare/${encodeURIComponent(pr.base.ref)}...${kop}`).catch(() => null),
  ]);
  return {
    pr,
    repo: client.repo,
    bestanden: bestanden.items,
    bestandenVolledig: bestanden.volledig,
    checkRuns: runs.volledig ? runs.items : [...runs.items, { name: '(lijst onvolledig)', status: 'completed', conclusion: 'onbekend' }],
    statussen: status ? status.statuses ?? [] : [{ context: '(statussen onleesbaar)', state: 'onbekend' }],
    reacties: reacties.items,
    reviews: reviews.items,
    onopgelosteDraden: draden,
    achterOpBasis: typeof vergelijking?.behind_by === 'number' ? vergelijking.behind_by : null,
    staging,
  };
}

function oordeelTekst(o, modus, extra = '') {
  const kop = {
    mergen: modus === 'aan' ? '✅ Automatisch gemerged' : '🧪 Proefmodus: deze PR zou nu automatisch gemerged worden',
    bas: '🔶 Niet automatisch: Bas beslist',
    wachten: '⏳ Nog niet klaar voor automatisch mergen',
  }[o.besluit];
  const regels = o.redenen.map((r) => `- ${r.soort === 'bas' ? '**Bas:** ' : ''}${r.tekst}`);
  return [
    PR_MERKER,
    `### ${kop}`,
    '',
    `Laatste commit: \`${String(o.samenvatting.kop).slice(0, 7)}\`. Een merge naar \`${BASISTAK}\` start meteen een staginguitrol (Cloudflare Pages).`,
    ...(regels.length ? ['', ...regels] : []),
    ...(extra ? ['', extra] : []),
    '',
    '<sub>Door de workflow "Automatisch mergen" (docs/automatisch-mergen.md). Deze reactie wordt bijgewerkt, niet herhaald.</sub>',
  ].join('\n');
}

async function zetPrReactie(client, nummer, reacties, tekst) {
  const bestaand = reacties.find((r) => r.user?.login === BOT && r.body?.includes(PR_MERKER));
  if (bestaand?.body === tekst) return;
  if (bestaand) await client.patch(`issues/comments/${bestaand.id}`, { body: tekst });
  else await client.post(`issues/${nummer}/comments`, { body: tekst });
}

/** Het logboek-issue (door de bot aangemaakt, met de merker in de tekst), of null. */
async function zoekLogboek(client) {
  const { items } = await client.alles(`issues?state=open&creator=${encodeURIComponent(BOT)}`, { max: 300 });
  return items.find((i) => !i.pull_request && i.body?.includes(LOG_MERKER)) ?? null;
}

export function leesData(body) {
  try {
    return JSON.parse(body?.match(DATA)?.[1] ?? 'null') ?? { gemerged: [] };
  } catch {
    return { gemerged: [] };
  }
}

export function logboekTekst({ modus, tijd, staging, oordelen, gemerged }) {
  const naarBas = oordelen.filter((o) => o.besluit === 'bas');
  const klaar = oordelen.filter((o) => o.besluit === 'mergen');
  const wacht = oordelen.filter((o) => o.besluit === 'wachten');
  const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const pr = (o) => `#${o.samenvatting.nummer} ${esc(o.samenvatting.titel)}`;
  const data = {
    versie: 1,
    bijgewerkt: tijd,
    modus,
    staging,
    gemerged,
    uitzonderingen: naarBas.map((o) => ({ pr: o.samenvatting.nummer, titel: o.samenvatting.titel, kop: o.samenvatting.kop, redenen: o.redenen.filter((r) => r.soort === 'bas').map((r) => r.tekst) })),
    klaar: klaar.map((o) => ({ pr: o.samenvatting.nummer, titel: o.samenvatting.titel, kop: o.samenvatting.kop })),
    wachten: wacht.map((o) => ({ pr: o.samenvatting.nummer, titel: o.samenvatting.titel, redenen: o.redenen.map((r) => r.code) })),
  };
  return [
    LOG_MERKER,
    `# ${LOG_TITEL}`,
    '',
    `Bijgewerkt: ${tijd} (UTC). Modus: **${modus === 'aan' ? 'aan (merget echt)' : 'proef (merget niets)'}**. Laatste staginguitrol: **${staging}**.`,
    '',
    '## Aandacht van Bas nodig',
    ...(naarBas.length
      ? naarBas.flatMap((o) => [`- ${pr(o)}`, ...o.redenen.filter((r) => r.soort === 'bas').map((r) => `  - ${esc(r.tekst)}`)])
      : ['- Geen.']),
    ...(staging === 'failure' ? ['- **De laatste staginguitrol (Cloudflare Pages) is mislukt.** Automatisch mergen staat stil tot die hersteld is.'] : []),
    '',
    `## ${modus === 'aan' ? 'Klaar om te mergen' : 'Zou automatisch gemerged worden'}`,
    ...(klaar.length ? klaar.map((o) => `- ${pr(o)}`) : ['- Geen.']),
    '',
    '## Wacht op de maker (CI, Codex, open draden, bijwerken)',
    ...(wacht.length ? wacht.map((o) => `- ${pr(o)}: ${o.redenen.map((r) => esc(r.tekst)).join(' ')}`) : ['- Geen.']),
    '',
    '## Automatisch gemerged',
    '| PR | Gemerged (UTC) | Mergecommit | Staginguitrol |',
    '|---|---|---|---|',
    ...(gemerged.length
      ? gemerged.map((m) => `| #${m.pr} ${esc(m.titel)} | ${m.tijd} | \`${String(m.sha).slice(0, 7)}\` | ${m.uitrol} |`)
      : ['| Nog niets | — | — | — |']),
    '',
    'De regie zet dit overzicht op het regiebord. Een merge, een migratie of een uitrol buiten deze regels vraagt altijd het',
    'eigen akkoord van Bas.',
    '',
    `<!-- automatisch-mergen-data:v1 ${JSON.stringify(data).replace(/--/g, '\\u002d\\u002d')} -->`,
  ].join('\n');
}

/**
 * Eén ronde. `modus`: 'aan' merget echt, al het andere is 'proef'. `schrijven`: false = alleen lezen (lokale proef
 * tegen de echte repository, zonder reacties, logboek of merge).
 */
export async function ronde(client, { modus: m = 'proef', schrijven = true, nu = () => new Date(), log = console.log } = {}) {
  const modus = m === 'aan' ? 'aan' : 'proef';
  const staging = stagingUitrol((await client.alles(`commits/${encodeURIComponent(BASISTAK)}/check-runs`, { sleutel: 'check_runs' })).items);
  const { items: prs } = await client.alles(`pulls?state=open&base=${encodeURIComponent(BASISTAK)}&sort=created&direction=asc`);

  const oordelen = [];
  let gemergedDezeRonde = null;
  for (const lijst of prs) {
    const g = await verzamel(client, lijst.number, { uitrol: gemergedDezeRonde ? 'bezig' : staging });
    const o = beoordeel(g);
    oordelen.push(o);
    log(`#${lijst.number}: ${o.besluit}${o.redenen.length ? ' — ' + o.redenen.map((r) => r.code).join(', ') : ''}`);

    if (o.besluit === 'mergen' && modus === 'aan' && schrijven && !gemergedDezeRonde) {
      // De sha is het slot: is de PR na het oordeel veranderd, dan weigert GitHub de merge (409).
      try {
        const resultaat = await client.put(`pulls/${lijst.number}/merge`, {
          merge_method: 'merge',
          sha: o.samenvatting.kop,
          commit_title: `Merge pull request #${lijst.number} (automatisch, docs/automatisch-mergen.md)`,
        });
        gemergedDezeRonde = { pr: lijst.number, titel: g.pr.title, sha: resultaat.sha, tijd: nu().toISOString(), uitrol: 'bezig' };
      } catch (fout) {
        log(`#${lijst.number}: merge geweigerd (${fout.message}); volgende ronde opnieuw beoordelen.`);
        o.besluit = 'wachten';
        o.redenen.push({ soort: 'wachten', code: 'merge-geweigerd', tekst: `GitHub weigerde de merge (${fout.status ?? 'fout'}).` });
        continue;
      }
    }
    if (schrijven && (o.besluit === 'bas' || o.besluit === 'mergen')) {
      await zetPrReactie(client, lijst.number, g.reacties, oordeelTekst(o, modus));
    }
  }

  if (!schrijven) return { modus, staging, oordelen, gemerged: gemergedDezeRonde };

  // Logboek: historie uit het issue zelf, met de uitrolstand van eerdere merges bijgewerkt.
  const logboek = await zoekLogboek(client);
  const vorige = leesData(logboek?.body);
  const historie = [...(gemergedDezeRonde ? [gemergedDezeRonde] : []), ...(vorige.gemerged ?? [])].slice(0, MAX_HISTORIE);
  for (const m of historie) {
    if (m.uitrol === 'bezig' && m !== gemergedDezeRonde) {
      m.uitrol = stagingUitrol((await client.alles(`commits/${m.sha}/check-runs`, { sleutel: 'check_runs' })).items);
    }
  }
  const tekst = logboekTekst({ modus, tijd: nu().toISOString(), staging, oordelen, gemerged: historie });
  let nummer = logboek?.number;
  if (logboek) {
    if (logboek.body !== tekst) await client.patch(`issues/${logboek.number}`, { body: tekst });
  } else {
    nummer = (await client.post('issues', { title: LOG_TITEL, body: tekst })).number;
  }

  // Een melding (reactie) op het logboek alleen bij iets nieuws: een merge, of een nieuwe uitzondering voor Bas.
  const bekend = new Set((vorige.uitzonderingen ?? []).map((u) => `${u.pr}@${u.kop}`));
  const nieuw = oordelen.filter((o) => o.besluit === 'bas' && !bekend.has(`${o.samenvatting.nummer}@${o.samenvatting.kop}`));
  const meldingen = [
    ...(gemergedDezeRonde ? [`✅ Automatisch gemerged: #${gemergedDezeRonde.pr} ${gemergedDezeRonde.titel} (\`${gemergedDezeRonde.sha.slice(0, 7)}\`); de staginguitrol is gestart.`] : []),
    ...nieuw.map((o) => `🔶 Aandacht van Bas: #${o.samenvatting.nummer} ${o.samenvatting.titel} — ${o.redenen.filter((r) => r.soort === 'bas').map((r) => r.tekst).join(' ')}`),
    ...historie.filter((m) => m.uitrol === 'failure' && !(vorige.gemerged ?? []).some((v) => v.sha === m.sha && v.uitrol === 'failure')).map((m) => `❌ Staginguitrol mislukt na #${m.pr} (\`${String(m.sha).slice(0, 7)}\`).`),
  ];
  if (meldingen.length) await client.post(`issues/${nummer}/comments`, { body: meldingen.join('\n') });

  return { modus, staging, oordelen, gemerged: gemergedDezeRonde, logboek: nummer };
}
