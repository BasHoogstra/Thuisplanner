// De gegenereerde workflow: actueel, alleen lezen, en de Code-node werkt in een nagebootste n8n-omgeving.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { codeNode, workflow } from '../maak-workflow.mjs';

const pad = fileURLToPath(new URL('../thuisplanner-voortgang/workflow.json', import.meta.url));

test('workflow.json is gegenereerd uit de huidige bron', () => {
  const opgeslagen = JSON.parse(readFileSync(pad, 'utf8'));
  assert.deepEqual(opgeslagen, workflow());
});

test('de workflow leest alleen: geen schrijvende GitHub-verzoeken, geen credentials, geen webhook', () => {
  const wf = workflow();
  const tekst = JSON.stringify(wf);
  assert.ok(!/credentials/.test(tekst));
  assert.ok(!wf.nodes.some((n) => /webhook|githubTrigger|n8n-nodes-base\.github$/i.test(n.type)));
  const code = codeNode();
  assert.ok(!/method:\s*'(POST|PUT|PATCH|DELETE)'/i.test(code));
  assert.ok(!/authorization/i.test(code));
  assert.equal(wf.nodes.find((n) => n.type === 'n8n-nodes-base.readWriteFile').parameters.fileName, '/files/thuisplanner/overzicht.json');
  assert.equal(wf.settings.timezone, 'Europe/Amsterdam');
});

test('de Code-node draait in een nagebootste n8n-omgeving en bewaart alleen de cache', async () => {
  const verzoeken = [];
  const staat = {};
  const helpers = {
    httpRequest: async (o) => {
      verzoeken.push(o);
      assert.equal(o.method, 'GET');
      assert.ok(o.url.startsWith('https://api.github.com/repos/BasHoogstra/Thuisplanner/'));
      const body = o.url.includes('/issues/95')
        ? { body: `<!-- automatisch-mergen-logboek:v1 -->\n<!-- automatisch-mergen-data:v1 ${JSON.stringify({ versie: 1, bijgewerkt: new Date().toISOString(), uitzonderingen: [], klaar: [], wachten: [], fouten: [] })} -->\n` }
        : [];
      return { statusCode: 200, headers: { 'x-ratelimit-remaining': '50' }, body };
    },
  };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const fn = new AsyncFunction('$getWorkflowStaticData', '$execution', codeNode());
  const uit = await fn.call({ helpers }, () => staat, { id: 42 });
  assert.equal(uit.length, 1);
  assert.equal(uit[0].json.volledig, true);
  assert.equal(uit[0].json.run_id, '42');
  assert.equal(verzoeken.length, 3);
  assert.deepEqual(Object.keys(staat), ['cache']);
});
