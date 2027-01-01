// Genereert thuisplanner-voortgang/workflow.json uit de geteste bron (kern.js + n8n-code.js).
// Gebruik: node maak-workflow.mjs            (schrijven)
//          node maak-workflow.mjs --controleer (faalt als workflow.json niet bij de bron past)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const map = join(dirname(fileURLToPath(import.meta.url)), 'thuisplanner-voortgang');

export function codeNode() {
  return `${readFileSync(join(map, 'kern.js'), 'utf8')}\n${readFileSync(join(map, 'n8n-code.js'), 'utf8')}`.replace(/\r\n/g, '\n'); // Git op Windows kan CRLF uitchecken
}

export function workflow() {
  return {
    id: 'TpVoortgang00001',
    name: 'thuisplanner · voortgang',
    active: false,
    nodes: [
      {
        id: '0b7a3c52-1f0e-4a51-9d0c-000000000001',
        name: 'Elk half uur (08–23)',
        type: 'n8n-nodes-base.scheduleTrigger',
        typeVersion: 1.2,
        position: [0, 0],
        parameters: {
          rule: {
            interval: [
              { field: 'cronExpression', expression: '0,30 8-22 * * *' },
              { field: 'cronExpression', expression: '0 23 * * *' },
            ],
          },
        },
      },
      {
        id: '0b7a3c52-1f0e-4a51-9d0c-000000000002',
        name: 'GitHub lezen en indelen',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [260, 0],
        parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: codeNode() },
      },
      {
        id: '0b7a3c52-1f0e-4a51-9d0c-000000000003',
        name: 'Naar JSON-bestand',
        type: 'n8n-nodes-base.convertToFile',
        typeVersion: 1.1,
        position: [520, 0],
        parameters: { operation: 'toJson', mode: 'each', options: { fileName: 'overzicht.json', format: true } },
      },
      {
        id: '0b7a3c52-1f0e-4a51-9d0c-000000000004',
        name: 'Overzicht wegschrijven',
        type: 'n8n-nodes-base.readWriteFile',
        typeVersion: 1,
        position: [780, 0],
        parameters: { operation: 'write', fileName: '/files/thuisplanner/overzicht.json', dataPropertyName: 'data', options: {} },
      },
    ],
    connections: {
      'Elk half uur (08–23)': { main: [[{ node: 'GitHub lezen en indelen', type: 'main', index: 0 }]] },
      'GitHub lezen en indelen': { main: [[{ node: 'Naar JSON-bestand', type: 'main', index: 0 }]] },
      'Naar JSON-bestand': { main: [[{ node: 'Overzicht wegschrijven', type: 'main', index: 0 }]] },
    },
    settings: { executionOrder: 'v1', timezone: 'Europe/Amsterdam', saveManualExecutions: true },
    pinData: {},
  };
}

const doel = join(map, 'workflow.json');
const tekst = `${JSON.stringify(workflow(), null, 2)}\n`;
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--controleer')) {
    let huidig = '';
    try { huidig = readFileSync(doel, 'utf8'); } catch {}
    if (huidig.replace(/\r\n/g, '\n') !== tekst) {
      console.error('workflow.json past niet bij de bron: draai node maak-workflow.mjs');
      process.exit(1);
    }
    console.log('workflow.json is actueel');
  } else {
    writeFileSync(doel, tekst);
    console.log(`geschreven: ${doel}`);
  }
}
