// Proef zonder n8n: draait dezelfde kern met Node's fetch tegen de echte openbare GitHub-API (alleen GET, geen token).
// Gebruik: node proef-lokaal.mjs <uitvoerbestand.json>
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { verzamel } = createRequire(import.meta.url)('./thuisplanner-voortgang/kern.js');
const doel = process.argv[2];
if (!doel) { console.error('Gebruik: node proef-lokaal.mjs <uitvoerbestand.json>'); process.exit(2); }

const haal = async (pad) => {
  const r = await fetch(`https://api.github.com${pad}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'n8n-voortgang', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  const headers = Object.fromEntries(r.headers.entries());
  return { status: r.status, headers, body: r.ok ? await r.json() : null };
};

const { overzicht } = await verzamel({
  repo: 'BasHoogstra/Thuisplanner', project: 'thuisplanner', logboekIssue: 95, haal, cache: {},
  nu: new Date().toISOString(), runId: `proef-${Date.now()}`,
});
writeFileSync(doel, `${JSON.stringify(overzicht, null, 2)}\n`);
console.log(JSON.stringify({
  volledig: overzicht.volledig, fouten: overzicht.fouten, bas: overzicht.bas_acties.length, ai: overzicht.ai_werk.length,
  onbekend: overzicht.onbekend, opgeleverd: overzicht.opgeleverd.length, over: overzicht.github_verzoeken_over,
}));
