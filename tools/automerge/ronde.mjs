// Automatisch mergen: één ronde (docs/automatisch-mergen.md).
//
// 1. Leest het logboek (historie, plafond per 24 uur) en de stand van de laatste staginguitrol.
// 2. Leest alle open PR's naar de basistak en beoordeelt ze (beslis.mjs). Een PR die niet te lezen is, gaat naar Bas.
// 3. Modus "aan": merget hoogstens één PR per ronde, met de commit-sha als slot (veranderde de PR intussen, dan weigert
//    GitHub), en alleen als de basis vlak voor de merge nog dezelfde is. Modus "proef" (standaard): merget niets.
// 4. Werkt het logboek-issue bij (één issue, door de bot beheerd): wat er gemerged is, de staginguitrol daarvan, en de
//    uitzonderingen die Bas' aandacht nodig hebben, ook als JSON voor de regie (die het op het regiebord zet). Dat
//    gebeurt ook als er onderweg iets misging, zodat een merge nooit uit het logboek valt.
// 5. Zet op een PR die naar Bas gaat (of gemerged wordt) één reactie met de redenen; die wordt bijgewerkt, niet herhaald.

import { BASISTAK, PLAFOND_PER_DAG } from './regels.mjs';
import { beoordeel, stagingUitrol } from './beslis.mjs';
import { openDraden } from './github.mjs';

export const LOG_MERKER = '<!-- automatisch-mergen-logboek:v1 -->';
export const PR_MERKER = '<!-- automatisch-mergen-oordeel:v1 -->';
// Het datablok staat direct na de logboekmerker, bovenaan; alleen dat blok wordt gelezen (titels staan pas daarna en
// zijn bovendien ontdaan van < en >).
const DATA = /^<!-- automatisch-mergen-logboek:v1 -->\r?\n<!-- automatisch-mergen-data:v1 ([^\r\n]*?) -->\r?\n/;
export const LOG_TITEL = 'Automatisch mergen: logboek en uitzonderingen';
const BOT = 'github-actions[bot]';
const MAX_HISTORIE = 25;
const SHA = /^[0-9a-f]{40}$/;
/** Zo lang na een merge telt een nog onzichtbare Cloudflare-check als "bezig" in plaats van "onbekend". */
const UITROL_WACHTTIJD_MS = 15 * 60 * 1000;
const DAG_MS = 24 * 60 * 60 * 1000;

/** Verzamelt alles wat beoordeel() nodig heeft voor één PR. Wat niet te lezen is, blijft null (= nooit groen). */
export async function verzamel(client, nummer, staging, vandaag, basisSha) {
  const pr = await client.get(`pulls/${nummer}`);
  const kop = pr.head.sha;
  const [bestanden, runs, status, reacties, reviews, draden, achter] = await Promise.all([
    client.alles(`pulls/${nummer}/files`),
    client.alles(`commits/${kop}/check-runs`, { sleutel: 'check_runs' }),
    client.get(`commits/${kop}/status?per_page=100`).catch(() => null),
    client.alles(`issues/${nummer}/comments`),
    client.alles(`pulls/${nummer}/reviews`),
    openDraden(client, nummer),
    // Vergeleken met de vastgelegde basiscommit (waarvan ook de staginguitrol is gelezen), niet met de taknaam.
    achterOp(client, basisSha ?? pr.base.ref, kop),
  ]);
  return {
    pr,
    repo: client.repo,
    bestanden: bestanden.items,
    bestandenVolledig: bestanden.volledig,
    checkRuns: runs.volledig ? runs.items : [...runs.items, { name: '(lijst onvolledig)', status: 'completed', conclusion: 'onbekend' }],
    statussen: statussenVan(status),
    reacties: reacties.items,
    reactiesVolledig: reacties.volledig === true,
    reviews: reviews.items,
    reviewsVolledig: reviews.volledig === true,
    onopgelosteDraden: draden,
    achterOpBasis: achter,
    staging,
    vandaag,
  };
}

/**
 * De commitstatussen. Zijn er meer dan op één pagina passen, of is de gecombineerde uitkomst niet groen terwijl de
 * gelezen statussen dat wel zijn, dan komt er een niet-geslaagde regel bij. Geen statussen (gecombineerd "pending"
 * zonder één status) is in orde.
 */
function statussenVan(status) {
  if (!status || !Array.isArray(status.statuses)) return [{ context: '(statussen onleesbaar)', state: 'onbekend' }];
  const lijst = [...status.statuses];
  if (typeof status.total_count !== 'number' || status.total_count > lijst.length) {
    lijst.push({ context: '(statussen onvolledig gelezen)', state: 'onbekend' });
  }
  if (lijst.length > 0 && status.state !== 'success') lijst.push({ context: '(gecombineerde status)', state: status.state ?? 'onbekend' });
  return lijst;
}

/** De commit waar de basistak nu naar wijst, of null. */
async function basisCommit(client) {
  const tak = await client.get(`branches/${encodeURIComponent(BASISTAK)}`).catch(() => null);
  const sha = tak?.commit?.sha;
  return SHA.test(String(sha)) ? sha : null;
}

// De titel die probeerMerge() aan de mergecommit geeft; zo is de historie ook zonder logboek uit Git te herleiden.
const AUTOMATISCHE_MERGE = /^Merge pull request #(\d+) \(automatisch, docs\/automatisch-mergen\.md\)/;

/**
 * Automatische merges van de laatste 24 uur op de basistak, uit Git (los van het logboek). Null als dat niet volledig
 * te lezen is.
 */
async function mergesUitGit(client, basisSha, nuMs) {
  try {
    const sinds = new Date(nuMs - DAG_MS).toISOString();
    const { items, volledig } = await client.alles(`commits?sha=${basisSha}&since=${encodeURIComponent(sinds)}`, { max: 500 });
    if (!volledig) return null;
    return items
      .map((c) => ({ c, m: String(c?.commit?.message ?? '').match(AUTOMATISCHE_MERGE) }))
      .filter(({ c, m }) => m && SHA.test(String(c.sha)))
      .map(({ c, m }) => ({ pr: Number(m[1]), sha: c.sha, tijd: c.commit?.committer?.date }));
  } catch {
    return null;
  }
}

async function achterOp(client, basis, kop) {
  const v = await client.get(`compare/${encodeURIComponent(basis)}...${kop}`).catch(() => null);
  return typeof v?.behind_by === 'number' ? v.behind_by : null;
}

const esc = (s) =>
  String(s ?? '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');

function oordeelTekst(o, modus) {
  const kop = {
    mergen: modus === 'aan' ? '✅ Automatisch gemerged' : '🧪 Proefmodus: deze PR zou nu automatisch gemerged worden',
    bas: '🔶 Niet automatisch: Bas beslist',
    wachten: '⏳ Nog niet klaar voor automatisch mergen',
  }[o.besluit];
  const regels = o.redenen.map((r) => `- ${r.soort === 'bas' ? '**Bas:** ' : ''}${esc(r.tekst)}`);
  return [
    PR_MERKER,
    `### ${kop}`,
    '',
    `Laatste commit: \`${String(o.samenvatting.kop).slice(0, 7)}\`. Een merge naar \`${BASISTAK}\` start meteen een staginguitrol (Cloudflare Pages).`,
    ...(regels.length ? ['', ...regels] : []),
    '',
    '<sub>Door de workflow "Automatisch mergen" (docs/automatisch-mergen.md). Deze reactie wordt bijgewerkt, niet herhaald.</sub>',
  ].join('\n');
}

/** Zet of werkt de oordeelreactie bij. Bij "wachten" alleen bijwerken als er al een reactie staat (geen ruis). */
async function zetPrReactie(client, nummer, reacties, tekst, nieuwMag) {
  const bestaand = reacties.find((r) => r.user?.login === BOT && r.body?.includes(PR_MERKER));
  if (bestaand?.body === tekst) return;
  if (bestaand) await client.patch(`issues/comments/${bestaand.id}`, { body: tekst });
  else if (nieuwMag) await client.post(`issues/${nummer}/comments`, { body: tekst });
}

/**
 * Het logboek-issue (door de bot aangemaakt, met de merker aan het begin), open of gesloten, of null. Een gesloten
 * logboek wordt dus gewoon verder gebruikt: de historie (en daarmee het plafond) gaat niet verloren.
 */
async function zoekLogboek(client) {
  const { items } = await client.alles(`issues?state=all&creator=${encodeURIComponent(BOT)}`, { max: 300 });
  return items.find((i) => !i.pull_request && i.user?.login === BOT && i.body?.startsWith(LOG_MERKER)) ?? null;
}

/**
 * Leest het datablok; onbruikbare regels (geen geldige sha of nummer) vallen weg. Een tekst die er wel is maar geen
 * leesbaar datablok heeft, geeft `onleesbaar: true` (dat is iets anders dan de eerste ronde zonder logboek).
 */
export function leesData(body) {
  let data;
  try {
    data = JSON.parse(String(body ?? '').match(DATA)?.[1] ?? 'null');
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { gemerged: [], uitzonderingen: [], onleesbaar: body != null && String(body) !== '' };
  }
  const gemerged = (Array.isArray(data.gemerged) ? data.gemerged : []).filter(
    (m) => m && SHA.test(String(m.sha)) && Number.isInteger(m.pr) && !Number.isNaN(Date.parse(m.tijd)),
  );
  const uitzonderingen = Array.isArray(data.uitzonderingen) ? data.uitzonderingen : [];
  return { ...data, gemerged, uitzonderingen, onleesbaar: !Array.isArray(data.gemerged) };
}

export function logboekTekst({ modus, tijd, staging, oordelen, gemerged, fouten = [] }) {
  const naarBas = oordelen.filter((o) => o.besluit === 'bas');
  const klaar = oordelen.filter((o) => o.besluit === 'mergen');
  const wacht = oordelen.filter((o) => o.besluit === 'wachten');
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
    fouten,
  };
  // JSON.stringify kan geen regeleinde opleveren; "--" en "<" worden ge-escaped zodat het commentaar heel blijft.
  const json = JSON.stringify(data).replace(/--/g, '\\u002d\\u002d').replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  return [
    LOG_MERKER,
    `<!-- automatisch-mergen-data:v1 ${json} -->`,
    `# ${LOG_TITEL}`,
    '',
    `Bijgewerkt: ${tijd} (UTC). Modus: **${modus === 'aan' ? 'aan (merget echt)' : 'proef (merget niets)'}**. Laatste staginguitrol: **${staging}**.`,
    '',
    '## Aandacht van Bas nodig',
    ...(naarBas.length
      ? naarBas.flatMap((o) => [`- ${pr(o)}`, ...o.redenen.filter((r) => r.soort === 'bas').map((r) => `  - ${esc(r.tekst)}`)])
      : ['- Geen.']),
    ...(staging === 'failure' ? ['- **De laatste staginguitrol (Cloudflare Pages) is mislukt.** Automatisch mergen staat stil tot die hersteld is.'] : []),
    ...fouten.map((f) => `- Fout in deze ronde: ${esc(f)}`),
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
      ? gemerged.map((m) => `| #${m.pr} ${esc(m.titel)} | ${esc(m.tijd)} | \`${String(m.sha).slice(0, 7)}\` | ${esc(m.uitrol)} |`)
      : ['| Nog niets | — | — | — |']),
    '',
    'De regie zet dit overzicht op het regiebord. Een merge, een migratie of een uitrol buiten deze regels vraagt altijd het',
    'eigen akkoord van Bas.',
  ].join('\n');
}

/** "onbekend" kort na een eigen merge betekent: Cloudflare heeft de check nog niet aangemaakt, dus "bezig". */
function uitrolMetWachttijd(stand, merge, nu) {
  if (stand === 'onbekend' && merge && nu - Date.parse(merge.tijd) < UITROL_WACHTTIJD_MS) return 'bezig';
  return stand;
}

/**
 * Eén ronde. `modus`: 'aan' merget echt, al het andere is 'proef'. `schrijven`: false = alleen lezen (lokale proef
 * tegen de echte repository, zonder reacties, logboek of merge).
 */
export async function ronde(client, { modus: m = 'proef', schrijven = true, nu = () => new Date(), log = console.log } = {}) {
  const modus = m === 'aan' ? 'aan' : 'proef';
  // Ook in de alleen-lezen-modus: anders telt elke gelogde merge uit Git als "ontbrekend" (600 regels) en geeft de
  // proef andere oordelen dan de echte ronde. Alleen de schrijfacties hangen van `schrijven` af.
  const logboek = await zoekLogboek(client);
  const vorige = leesData(logboek?.body);
  const historie = vorige.gemerged.map((x) => ({ ...x }));
  const nuMs = nu().getTime();
  const fouten = [];

  // De basis vastleggen: de staginguitrol en "bij met de basis" gaan over precies deze commit, en vlak voor de merge
  // moet de basistak hier nog steeds naar wijzen.
  const basisSha = await basisCommit(client);
  if (!basisSha) throw new Error(`De basistak ${BASISTAK} is niet te lezen.`);

  // Automatische merges uit Git die niet in het logboek staan (bijvoorbeeld omdat het schrijven van het logboek na een
  // merge mislukte), tellen alsnog mee, met de grootst mogelijke omvang: hun functionele regels zijn onbekend.
  const uitGit = await mergesUitGit(client, basisSha, nuMs);
  if (uitGit) {
    const bekend = new Set(historie.map((x) => x.sha));
    for (const m of uitGit.filter((m) => !bekend.has(m.sha))) {
      historie.push({ pr: m.pr, titel: '(hersteld uit Git; ontbrak in het logboek)', sha: m.sha, tijd: m.tijd, uitrol: 'bezig', functioneleRegels: PLAFOND_PER_DAG.functioneleRegels });
    }
    historie.sort((a, b) => Date.parse(b.tijd) - Date.parse(a.tijd));
  }
  // Zonder betrouwbare historie is het plafond niet te controleren: dan gaat alles naar Bas.
  const historieOnleesbaar = vorige.onleesbaar || !uitGit;
  if (vorige.onleesbaar) fouten.push(`Het logboek-issue #${logboek.number} heeft geen leesbaar datablok; het wordt niet overschreven. Herstel het datablok (of sluit en hernoem het issue) voordat er weer automatisch gemerged wordt.`);
  if (!uitGit) fouten.push('De automatische merges van de laatste 24 uur zijn niet uit Git te lezen.');

  // De uitrolstand van eerdere merges bijwerken zolang die nog niet vaststaat.
  for (const x of historie) {
    if (x.uitrol !== 'success' && x.uitrol !== 'failure') {
      const stand = stagingUitrol((await client.alles(`commits/${x.sha}/check-runs`, { sleutel: 'check_runs' })).items);
      x.uitrol = uitrolMetWachttijd(stand, x, nuMs);
    }
  }
  const basisRuns = (await client.alles(`commits/${basisSha}/check-runs`, { sleutel: 'check_runs' })).items;
  const staging = uitrolMetWachttijd(stagingUitrol(basisRuns), historie[0], nuMs);

  const recent = historie.filter((x) => nuMs - Date.parse(x.tijd) < DAG_MS);
  const vandaag = {
    merges: recent.length,
    functioneleRegels: recent.reduce((s, x) => s + (Number(x.functioneleRegels) || 0), 0),
    ...(historieOnleesbaar ? { onleesbaar: true } : {}),
  };

  const oordelen = [];
  let gemergedDezeRonde = null;
  try {
    const { items: prs } = await client.alles(`pulls?state=open&base=${encodeURIComponent(BASISTAK)}&sort=created&direction=asc`);
    for (const lijst of prs) {
      let g;
      let o;
      try {
        g = await verzamel(client, lijst.number, { uitrol: gemergedDezeRonde ? 'bezig' : staging }, vandaag, basisSha);
        o = beoordeel(g);
      } catch (fout) {
        // Niet te lezen = nooit groen; Bas ziet het in het logboek.
        o = {
          besluit: 'bas',
          redenen: [{ soort: 'bas', code: 'lezen-mislukt', tekst: `De PR was niet volledig te lezen (${fout.message}).` }],
          samenvatting: { nummer: lijst.number, titel: lijst.title, kop: lijst.head?.sha },
        };
        oordelen.push(o);
        log(`#${lijst.number}: lezen mislukt (${fout.message})`);
        continue;
      }
      oordelen.push(o);
      log(`#${lijst.number}: ${o.besluit}${o.redenen.length ? ' — ' + o.redenen.map((r) => r.code).join(', ') : ''}`);

      if (o.besluit === 'mergen' && modus === 'aan' && schrijven && !gemergedDezeRonde) {
        gemergedDezeRonde = await probeerMerge(client, lijst.number, g, o, nu, log, basisSha);
      }
      if (schrijven) {
        try {
          await zetPrReactie(client, lijst.number, g.reacties, oordeelTekst(o, modus), o.besluit !== 'wachten');
        } catch (fout) {
          fouten.push(`reactie op #${lijst.number}: ${fout.message}`);
        }
      }
    }
  } catch (fout) {
    fouten.push(fout.message);
    log(`Ronde afgebroken: ${fout.message}`);
  }

  if (!schrijven) return { modus, staging, oordelen, gemerged: gemergedDezeRonde, fouten, historieOnleesbaar };

  // Een bestaand maar onleesbaar logboek niet overschrijven (de historie zou verloren gaan). Er wordt dan ook niet
  // gemerged (zie historieOnleesbaar); de workflow faalt zichtbaar (start.mjs).
  if (vorige.onleesbaar) return { modus, staging, oordelen, gemerged: gemergedDezeRonde, logboek: logboek.number, fouten, historieOnleesbaar };

  // Logboek: altijd, ook na een fout, zodat een merge er nooit uit valt.
  const nieuweHistorie = [...(gemergedDezeRonde ? [gemergedDezeRonde] : []), ...historie].slice(0, MAX_HISTORIE);
  const stagingNu = gemergedDezeRonde ? 'bezig' : staging;
  const tekst = logboekTekst({ modus, tijd: nu().toISOString(), staging: stagingNu, oordelen, gemerged: nieuweHistorie, fouten });
  let nummer = logboek?.number;
  if (logboek) {
    if (logboek.body !== tekst) await client.patch(`issues/${logboek.number}`, { body: tekst });
  } else {
    nummer = (await client.post('issues', { title: LOG_TITEL, body: tekst })).number;
  }

  // Een melding (reactie) op het logboek alleen bij iets nieuws: een merge, een nieuwe uitzondering of een mislukte uitrol.
  const bekend = new Set(vorige.uitzonderingen.map((u) => `${u.pr}@${u.kop}`));
  const nieuw = oordelen.filter((o) => o.besluit === 'bas' && !bekend.has(`${o.samenvatting.nummer}@${o.samenvatting.kop}`));
  const eerderMislukt = new Set(vorige.gemerged.filter((v) => v.uitrol === 'failure').map((v) => v.sha));
  const meldingen = [
    ...(gemergedDezeRonde ? [`✅ Automatisch gemerged: #${gemergedDezeRonde.pr} ${esc(gemergedDezeRonde.titel)} (\`${gemergedDezeRonde.sha.slice(0, 7)}\`); de staginguitrol is gestart.`] : []),
    ...nieuw.map((o) => `🔶 Aandacht van Bas: #${o.samenvatting.nummer} ${esc(o.samenvatting.titel)} — ${o.redenen.filter((r) => r.soort === 'bas').map((r) => esc(r.tekst)).join(' ')}`),
    ...historie.filter((x) => x.uitrol === 'failure' && !eerderMislukt.has(x.sha)).map((x) => `❌ Staginguitrol mislukt na #${x.pr} (\`${x.sha.slice(0, 7)}\`).`),
  ];
  if (meldingen.length) await client.post(`issues/${nummer}/comments`, { body: meldingen.join('\n') });

  return { modus, staging: stagingNu, oordelen, gemerged: gemergedDezeRonde, logboek: nummer, fouten, historieOnleesbaar };
}

/** De merge zelf: eerst de basis opnieuw controleren, dan mergen met de sha als slot. Geeft de historieregel of null. */
async function probeerMerge(client, nummer, g, o, nu, log, basisSha) {
  const weiger = (code, tekst) => {
    o.besluit = 'wachten';
    o.redenen.push({ soort: 'wachten', code, tekst });
    log(`#${nummer}: ${tekst}`);
    return null;
  };
  // Is de basis sinds het oordeel veranderd (bijvoorbeeld een merge met de hand), dan niet mergen: de staginguitrol en
  // de vergelijking gingen over de vastgelegde basiscommit.
  const basisNu = await basisCommit(client);
  const achter = await achterOp(client, g.pr.base.ref, o.samenvatting.kop);
  if (basisNu !== basisSha || achter !== 0) return weiger('basis-veranderd', 'De basis veranderde vlak voor de merge; de volgende ronde beoordeelt opnieuw.');
  try {
    const resultaat = await client.put(`pulls/${nummer}/merge`, {
      merge_method: 'merge',
      sha: o.samenvatting.kop,
      commit_title: `Merge pull request #${nummer} (automatisch, docs/automatisch-mergen.md)`,
    });
    if (!SHA.test(String(resultaat?.sha))) return weiger('merge-onduidelijk', 'GitHub gaf geen mergecommit terug.');
    return {
      pr: nummer,
      titel: g.pr.title,
      sha: resultaat.sha,
      tijd: nu().toISOString(),
      uitrol: 'bezig',
      functioneleRegels: o.samenvatting.functioneleRegels,
    };
  } catch (fout) {
    return weiger('merge-geweigerd', `GitHub weigerde de merge (${fout.status ?? fout.message}).`);
  }
}
