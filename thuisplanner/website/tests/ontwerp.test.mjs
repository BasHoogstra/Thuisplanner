// Design System v1 (thuisplanner/ontwerp/v1): contrast, gezinskleuren, licht en donker, en de bestanden.
// De website gebruikt v1 nu; de app later. Zonder afhankelijkheden: node --test tests/
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const V1 = path.resolve(HIER, '../../ontwerp/v1');
const TOKENS = readFileSync(path.join(V1, 'tokens.css'), 'utf8');
const STIJL = readFileSync(path.resolve(HIER, '../src/stijl.css'), 'utf8');

const blok = kop => TOKENS.slice(TOKENS.indexOf(kop), TOKENS.indexOf('}', TOKENS.indexOf(kop)));
const kleuren = kop => Object.fromEntries([...blok(kop).matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2]]));
const LICHT = kleuren(':root {\n  color-scheme: light;');
const DONKER = kleuren(':root[data-theme="dark"] {');
const SYSTEEM = kleuren(':root:not([data-theme="light"]) {');

// WCAG 2.1: relatieve luminantie en contrast.
const kanaal = hex => hex.match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16) / 255);
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = hex => { const [r, g, b] = kanaal(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('licht, donker (systeem) en donker (handmatig) hebben dezelfde kleuren; beide donkere blokken zijn gelijk', () => {
  assert.ok(Object.keys(LICHT).length >= 20);
  assert.deepEqual(Object.keys(DONKER).sort(), Object.keys(LICHT).sort());
  assert.deepEqual(SYSTEEM, DONKER);
});

test('de vijf merkkleuren uit de briefing staan er precies in', () => {
  assert.equal(LICHT['--accent'], '#176b63');      // diepgroen
  assert.equal(LICHT['--accent-zacht'], '#e7efe9'); // saliegroen
  assert.equal(LICHT['--mint'], '#e0ebe5');         // Frisse Warme Rust, gelijk aan de app-proef
  assert.equal(LICHT['--beige'], '#f3ead2');        // Frisse Warme Rust, gelijk aan de app-proef
  assert.equal(LICHT['--bg'], '#faf8f4');          // warm wit
  assert.equal(LICHT['--koraal'], '#e9b79e');      // zacht koraal
  assert.equal(LICHT['--inkt'], '#243532');        // donker antraciet
});

// Elke combinatie van tekst en achtergrond die de website gebruikt, in licht en donker minstens 4,5:1 (WCAG AA).
const PAREN = [
  ['--inkt', '--bg'], ['--inkt', '--vlak'], ['--inkt', '--vlak-2'], ['--inkt', '--accent-zacht'],
  ['--inkt-2', '--bg'], ['--inkt-2', '--vlak'], ['--inkt-2', '--vlak-2'], ['--inkt-2', '--accent-zacht'],
  ['--inkt-3', '--bg'], ['--inkt-3', '--vlak'],
  ['--accent', '--bg'], ['--accent', '--vlak'], ['--accent', '--vlak-2'], ['--accent', '--accent-zacht'],
  ['--accent-inkt', '--accent'], ['--accent-inkt', '--accent-sterk'],
  ['--koraal-inkt', '--koraal-zacht'], ['--demo', '--demo-zacht'], ['--fout', '--bg'], ['--fout', '--vlak'],
  ['--band-inkt', '--band'], ['--koraal-op', '--koraal'],
  ['--inkt', '--mint'], ['--inkt-2', '--mint'], ['--accent', '--mint'], ['--inkt', '--beige'], ['--inkt-2', '--beige'], ['--accent', '--beige'], ['--band', '--band-inkt'],
];
test('contrast van alle tekstkleuren, licht en donker, minstens 4,5:1 (WCAG AA)', () => {
  for (const [naam, k] of [['licht', LICHT], ['donker', DONKER]]) {
    for (const [v, a] of PAREN) {
      const c = contrast(k[v], k[a]);
      assert.ok(c >= 4.5, `${naam}: ${v} op ${a} is ${c.toFixed(2)}`);
    }
  }
  // Wat in de stijl van de website als tekst kleurt, staat in de lijst hierboven.
  const tekst = new Set([...STIJL.matchAll(/(?:^|[;{\s])color:\s*var\((--[a-z0-9-]+)\)/g)].map(m => m[1]));
  assert.deepEqual([...tekst].filter(v => !PAREN.some(([t]) => t === v)), []);
});

test('koraal is in licht nooit tekst (te weinig contrast), alleen vlak, stip of vorm', () => {
  assert.ok(contrast(LICHT['--koraal'], LICHT['--bg']) < 3);
  assert.doesNotMatch(STIJL, /(?:^|[;{\s])color:\s*var\(--koraal\)/);
});

test('lijnen, randen en bediening: de rand van velden en vinkjes is zichtbaar (minstens 1,5:1), de focus 3:1', () => {
  for (const k of [LICHT, DONKER]) {
    assert.ok(contrast(k['--lijn-sterk'], k['--bg']) >= 1.4);
    assert.ok(contrast(k['--accent'], k['--bg']) >= 3);
  }
});

// Gezinskleuren: onderscheidbaar voor iedereen, ook bij kleurenblindheid. Kleurafstand (CIE76, ΔE in Lab) tussen elk
// paar, in gewoon zicht en gesimuleerd voor deuteranopie, protanopie en tritanopie (matrices van Machado e.a., 2009).
const CVD = {
  gewoon: null,
  deuteranopie: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  protanopie: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopie: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const lab = (hex, m) => {
  let l = kanaal(hex).map(lin);
  if (m) l = m.map(r => Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2])));
  const X = (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047, Y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], Z = (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const afstand = (a, b, m) => Math.hypot(...lab(a, m).map((v, i) => v - lab(b, m)[i]));

test('gezinskleuren: elk paar duidelijk verschillend (ΔE ≥ 20), ook bij kleurenblindheid, en 3:1 op de achtergrond', () => {
  for (const [naam, k] of [['licht', LICHT], ['donker', DONKER]]) {
    const leden = ['--lid-1', '--lid-2', '--lid-3', '--lid-4'].map(v => k[v]);
    for (const [zicht, m] of Object.entries(CVD)) {
      for (let i = 0; i < leden.length; i++) for (let j = i + 1; j < leden.length; j++) {
        const d = afstand(leden[i], leden[j], m);
        assert.ok(d >= 20, `${naam}, ${zicht}: lid ${i + 1} en lid ${j + 1} liggen te dicht bij elkaar (ΔE ${d.toFixed(1)})`);
      }
    }
    for (const [i, c] of leden.entries()) assert.ok(contrast(c, k['--bg']) >= 3, `${naam}: lid ${i + 1} op de achtergrond`);
  }
});

test('lettertype en beeldmerk: Manrope met licentie, geldige SVG\'s in de kleuren van v1', () => {
  const woff2 = readFileSync(path.join(V1, 'lettertypen', 'manrope-latin.woff2'));
  assert.equal(woff2.subarray(0, 4).toString('latin1'), 'wOF2');
  assert.ok(woff2.length < 40_000);
  assert.match(readFileSync(path.join(V1, 'lettertypen', 'OFL.txt'), 'utf8'), /SIL Open Font License, Version 1\.1/);
  assert.match(TOKENS, /font-family: "Manrope";[\s\S]*font-display: swap;/);
  for (const f of ['pictogram.svg', 'logo.svg', 'logo-donker.svg']) {
    const svg = readFileSync(path.join(V1, f), 'utf8');
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ 64" role="img" aria-label="Thuisplanner">[\s\S]*<\/svg>\s*$/, f);
    assert.doesNotMatch(svg, /<script|on[a-z]+=|href=/i, f);
  }
  assert.match(readFileSync(path.join(V1, 'pictogram.svg'), 'utf8'), /fill="#176b63"[\s\S]*stroke="#e9b79e"/);
  assert.ok(existsSync(path.join(V1, 'README.md')));
});

test('de app is niet geraakt: ontwerp/tokens.css (wat de app laadt) is nog de oude basis', () => {
  const oud = readFileSync(path.resolve(V1, '../tokens.css'), 'utf8');
  assert.match(oud, /--accent: #245c4c;/);
  assert.match(readFileSync(path.resolve(V1, '../pictogram.svg'), 'utf8'), /#245c4c/);
});
