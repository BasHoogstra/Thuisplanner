#!/usr/bin/env node
// Automatisch mergen: startpunt voor de workflow en voor een lokale proef.
//
//   node tools/automerge/start.mjs                 # alleen lezen: beoordeelt de open PR's, schrijft niets
//   node tools/automerge/start.mjs --schrijven     # zoals de workflow: reacties en logboek; mergen alleen als
//                                                  # AUTOMERGE_MODUS=aan (anders proefmodus)
//
// Omgeving: GITHUB_TOKEN (of GH_TOKEN), GITHUB_REPOSITORY, optioneel GITHUB_API_URL, AUTOMERGE_MODUS, GITHUB_STEP_SUMMARY.

import { appendFileSync } from 'node:fs';
import { maakClient } from './github.mjs';
import { ronde } from './ronde.mjs';

const schrijven = process.argv.includes('--schrijven');
const client = maakClient({
  token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
  repo: process.env.GITHUB_REPOSITORY || 'BasHoogstra/Thuisplanner',
  api: process.env.GITHUB_API_URL || 'https://api.github.com',
});

const uitkomst = await ronde(client, { modus: process.env.AUTOMERGE_MODUS, schrijven });

const regels = [
  `## Automatisch mergen (${uitkomst.modus}${schrijven ? '' : ', alleen lezen'})`,
  '',
  `Laatste staginguitrol: ${uitkomst.staging}.`,
  '',
  '| PR | Oordeel | Redenen |',
  '|---|---|---|',
  ...uitkomst.oordelen.map(
    (o) => `| #${o.samenvatting.nummer} | ${o.besluit} | ${o.redenen.map((r) => r.tekst.replace(/\|/g, '\\|')).join('<br>') || '—'} |`,
  ),
  '',
  uitkomst.gemerged ? `Gemerged: #${uitkomst.gemerged.pr} (${uitkomst.gemerged.sha}).` : 'Niets gemerged.',
  ...(uitkomst.fouten?.length ? ['', '**Fouten:**', ...uitkomst.fouten.map((f) => `- ${f}`)] : []),
];
console.log(regels.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, regels.join('\n') + '\n');
// Zonder betrouwbare historie merget de ronde niets; de workflow faalt zichtbaar tot het logboek hersteld is.
if (uitkomst.historieOnleesbaar) {
  console.error('De historie van automatische merges is niet betrouwbaar te lezen; zie de fouten hierboven.');
  process.exitCode = 1;
}
