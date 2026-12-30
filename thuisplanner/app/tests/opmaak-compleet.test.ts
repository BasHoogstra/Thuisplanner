import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Vangnet: valt er bij een ontwerpwijziging per ongeluk een stuk opmaak weg, dan werkt de app nog en slagen de browsertests,
// maar is een scherm wel zijn vorm kwijt. Elke vaste klasse in een scherm heeft daarom opmaak, of staat hier met opzet.
const SRC = path.resolve(__dirname, '../src');
const ZONDER_OPMAAK = new Set([
  'captcha', 'captcha-blok', 'herinvoer-uitleg', 'kolom-hoofd', 'later-lijst', 'nieuwe-versie', 'overzicht-blok', 'plan', 'plan-kaarten', 'plannen',
  'pushproef', 'pushproef-abonnement', 'pushproef-balk', 'pushproef-fout', 'pushproef-knoppen', 'pushproef-melding', 'pushproef-noot',
  'notitie-koppelingen', 'notities',
  'pushproef-stand', 'pushproef-terug', 'pushproef-uitleg', 'sp-docs', 'spullen', 'taken-onder',
  'vak-notitieblok', 'vak-paneel', 'vakanties', 'verder-blok', 'week-held-nu',
]);
const lees = (map: string, eind: string) => (readdirSync(path.join(SRC, map), { recursive: true }) as string[])
  .filter(f => f.endsWith(eind)).map(f => readFileSync(path.join(SRC, map, f), 'utf8'));

describe('opmaak', () => {
  it('elke vaste klasse in de schermen heeft opmaak', () => {
    const css = lees('styles', '.css').join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    const bekend = new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]));
    const gebruikt = new Set(lees('.', '.tsx').flatMap(t => [...t.matchAll(/className="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/))));
    expect(gebruikt.size).toBeGreaterThan(400);
    expect([...gebruikt].filter(k => k && !bekend.has(k) && !ZONDER_OPMAAK.has(k)).sort()).toEqual([]);
  });
});
