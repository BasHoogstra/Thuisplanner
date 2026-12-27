// Uiterlijk: de paletten (compleet, leesbaar, alleen variabelen) en het bewaren per account op dit toestel.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, renderHook } from '@testing-library/react';
import {
  herstelLaatsteUiterlijk, leesUiterlijk, PALETTEN, pasUiterlijkToe, UITERLIJK_STANDAARD, useUiterlijk, vergeetUiterlijk,
} from '../src/lib/uiterlijk';

const lees = (p: string) => readFileSync(path.resolve(__dirname, p), 'utf8').replace(/\r\n/g, '\n');
const tokens = lees('../../ontwerp/tokens.css');
const css = lees('../src/styles/uiterlijk.css').replace(/\/\*[\s\S]*?\*\//g, '');
function blok(bron: string, selector: string): Record<string, string> {
  const i = bron.indexOf(selector + ' {');
  if (i < 0) throw new Error('Geen blok ' + selector);
  return Object.fromEntries([...bron.slice(i, bron.indexOf('}', i)).matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1], m[2]]));
}
const eigen = PALETTEN.filter(p => p.id !== 'groen').map(p => p.id);
const licht = (p: string) => blok(css, `:root[data-palet="${p}"]`);
const donker = (p: string) => blok(css, `:root[data-palet="${p}"][data-theme="dark"]`);

function helderheid(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [x, y] = [helderheid(a), helderheid(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#f2f4f1" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#121614" media="(prefers-color-scheme: dark)">';
  pasUiterlijkToe(UITERLIJK_STANDAARD);
});
const html = () => [document.documentElement.getAttribute('data-theme'), document.documentElement.getAttribute('data-palet')];
const balk = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(m => m.content);

describe('paletten', () => {
  it('alleen variabelen op :root, geen regels voor componenten', () => {
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map(m => m[1].trim()).filter(s => !s.startsWith('@media'));
    expect(selectors.length).toBe(eigen.length * 3);
    for (const s of selectors) expect(s).toMatch(/^:root\[data-palet="[a-z]+"\](:not\(\[data-theme="light"\]\)|\[data-theme="dark"\])?$/);
    expect([...css.matchAll(/^\s+([a-z-]+):/gm)].map(m => m[1]).filter(n => !n.startsWith('--'))).toEqual([]);
  });
  it.each(eigen)('%s: licht en donker compleet, en donker is gelijk voor het toestel en de eigen keuze', p => {
    const vast = /^--(fout|demo|demo-zacht|lid-\d|radius|radius-klein|font|font-kop)$/;
    const nodig = Object.keys(blok(tokens, ':root')).filter(k => !vast.test(k)).sort();
    expect(Object.keys(licht(p)).sort()).toEqual(nodig);
    expect(Object.keys(donker(p)).sort()).toEqual(nodig);
    expect(blok(css, `:root[data-palet="${p}"]:not([data-theme="light"])`)).toEqual(donker(p));
  });
  it.each(eigen.flatMap(p => [[p, 'licht'], [p, 'donker']]))('%s %s: tekst is overal leesbaar (4,5 op 1)', (p, modus) => {
    const basis = blok(tokens, modus === 'licht' ? ':root' : ':root[data-theme="dark"]');
    const k = { ...basis, ...(modus === 'licht' ? licht(p) : donker(p)) };
    const paren: [string, string][] = [
      ...['--inkt', '--inkt-2', '--inkt-3', '--accent', '--fout'].flatMap(t => ['--bg', '--vlak', '--vlak-2'].map((v): [string, string] => [t, v])),
      ['--accent-inkt', '--accent'], ['--inkt', '--accent-zacht'], ['--inkt-2', '--accent-zacht'], ['--accent', '--accent-zacht'],
      ['--demo', '--demo-zacht'],
    ];
    expect(paren.map(([t, v]) => ({ t, v, c: contrast(k[t], k[v]) })).filter(x => x.c < 4.5)).toEqual([]);
  });
  it('de kleuren in de code (statusbalk, stalen) zijn die uit de CSS', () => {
    for (const p of PALETTEN) {
      const l = p.id === 'groen' ? blok(tokens, ':root') : licht(p.id), d = p.id === 'groen' ? blok(tokens, ':root[data-theme="dark"]') : donker(p.id);
      expect([p.licht, p.accent, p.donker]).toEqual([l['--bg'], l['--accent'], d['--bg']]);
    }
  });
});

describe('toepassen en bewaren', () => {
  it('de standaard zet niets op de pagina; een keuze ook de statusbalk', () => {
    expect(html()).toEqual([null, null]);
    expect(balk()).toEqual(['#f2f4f1', '#121614']);
    pasUiterlijkToe({ modus: 'toestel', palet: 'bordeaux' });
    expect(html()).toEqual([null, 'bordeaux']);
    expect(balk()).toEqual(['#faf4e9', '#2a1923']);
    pasUiterlijkToe({ modus: 'donker', palet: 'blauw' });
    expect(html()).toEqual(['dark', 'blauw']);
    expect(balk()).toEqual(['#142348', '#142348']);
  });
  it('ongeldig of onbekend geeft de standaard', () => {
    for (const x of [null, 'x', [], { modus: 'paars', palet: 4 }]) expect(leesUiterlijk(x)).toEqual(UITERLIJK_STANDAARD);
    localStorage.setItem('thuisplanner-uiterlijk:laatst', '{kapot');
    herstelLaatsteUiterlijk();
    expect(html()).toEqual([null, null]);
  });
  it('twee accounts op één toestel houden elk hun eigen keuze', () => {
    const { result, rerender } = renderHook(({ a }) => useUiterlijk(a, true), { initialProps: { a: 'bas' } });
    act(() => result.current!.zet({ palet: 'blauw' }));
    rerender({ a: 'sanne' });
    expect(result.current!.uiterlijk).toEqual(UITERLIJK_STANDAARD);
    expect(html()).toEqual([null, null]);
    act(() => result.current!.zet({ palet: 'bordeaux', modus: 'donker' }));
    rerender({ a: 'bas' });
    expect(result.current!.uiterlijk).toEqual({ modus: 'toestel', palet: 'blauw' });
    expect(html()).toEqual([null, 'blauw']);
  });
  it('opnieuw openen: de laatste keuze staat er vóór het inloggen; uitloggen wist alles', () => {
    const { result, unmount } = renderHook(() => useUiterlijk('bas', true));
    act(() => result.current!.zet({ palet: 'blauw', modus: 'licht' }));
    unmount();
    document.documentElement.removeAttribute('data-theme'); document.documentElement.removeAttribute('data-palet');
    herstelLaatsteUiterlijk();
    expect(html()).toEqual(['light', 'blauw']);
    vergeetUiterlijk();
    expect(html()).toEqual([null, null]);
    expect(Object.keys(localStorage).filter(k => k.startsWith('thuisplanner-uiterlijk'))).toEqual([]);
  });
  it('schakelaar uit: geen keuze, en de pagina en de opslag blijven onaangeroerd; de demo bewaart niets', () => {
    localStorage.setItem('thuisplanner-uiterlijk:bas', '{"palet":"blauw","modus":"donker"}');
    const uit = renderHook(() => useUiterlijk('bas', false));
    expect(uit.result.current).toBeNull();
    expect(html()).toEqual([null, null]);
    localStorage.clear();
    const demo = renderHook(() => useUiterlijk(null, true));
    act(() => demo.result.current!.zet({ palet: 'blauw' }));
    expect(html()).toEqual([null, 'blauw']);
    expect(localStorage.length).toBe(0);
  });
});
