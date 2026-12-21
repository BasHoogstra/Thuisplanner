// Productreview 19 december 2026: in Chrome 159 geeft window.scrollTo een Promise terug. Een effect dat die uitkomst
// teruggeeft (`useLayoutEffect(() => window.scrollTo(...))`) laat React de Promise als opruimfunctie aanroepen:
// "TypeError: destroy is not a function", en de Agenda toonde "Dit scherm liep vast" bij elke andere weergave en bij het
// verlaten via de tabbalk. Deze test bootst die browser na: scrollTo, scrollBy en scrollIntoView geven een Promise terug.
// De statische test eronder houdt het patroon (een effect of ref-callback met een pijl zonder accolades) uit src/.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { App } from '../src/App';

const naar = (hash: string) => window.history.replaceState(null, '', `/?nu=2026-10-21T10:00${hash}`);

/** Een smal scherm (iPhone): matchMedia zegt "niet breed". Zonder matchMedia geldt jsdom als breed (laptop). */
function smalScherm() {
  window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

let stil: ReturnType<typeof vi.spyOn>;
const oud = { scrollTo: window.scrollTo, scrollBy: window.scrollBy, scrollIntoView: Element.prototype.scrollIntoView };
beforeEach(() => {
  naar('#/agenda');
  try { localStorage.clear(); } catch { /* geen opslag */ }
  stil = vi.spyOn(console, 'error').mockImplementation(() => {});
  // Zoals Chrome 159: de scroll-aanroepen geven een Promise terug.
  window.scrollTo = vi.fn(() => Promise.resolve()) as unknown as typeof window.scrollTo;
  window.scrollBy = vi.fn(() => Promise.resolve()) as unknown as typeof window.scrollBy;
  Element.prototype.scrollIntoView = vi.fn(() => Promise.resolve()) as unknown as typeof Element.prototype.scrollIntoView;
});
afterEach(() => {
  stil.mockRestore();
  Object.assign(window, { scrollTo: oud.scrollTo, scrollBy: oud.scrollBy });
  Element.prototype.scrollIntoView = oud.scrollIntoView;
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const vastgelopen = () => screen.queryByRole('heading', { name: /liep vast/ });

async function verlaatViaTabbalk(user: ReturnType<typeof userEvent.setup>) {
  const nav = screen.getByRole('navigation', { name: 'Hoofdnavigatie' });
  await user.click(within(nav).getByRole('link', { name: 'Overzicht' }));
  expect(vastgelopen()).not.toBeInTheDocument();
  expect(window.location.hash).toBe('#/vandaag');
}

async function kies(user: ReturnType<typeof userEvent.setup>, naam: string) {
  await user.click(screen.getByRole('button', { name: /^Weergave: / }));
  await user.click(within(screen.getByRole('dialog', { name: 'Weergave' })).getByRole('button', { name: new RegExp(`^${naam}`) }));
  expect(vastgelopen()).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: `Weergave: ${naam}` })).toBeInTheDocument();
}

// Op de bèta gemeld bij Dag en Taken, in de review bij Maand: elke wisseling ruimt het vorige effect op, dus elk apart.
it.each(['Dag', 'Maand', 'Taken'])('iPhone: Week → %s en terug, en Agenda → Overzicht, lopen niet vast', async naam => {
  smalScherm();
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByRole('button', { name: 'Weergave: Week' })).toBeInTheDocument();
  await kies(user, naam);
  await kies(user, 'Week');
  expect(window.scrollTo).toHaveBeenCalled();
  await verlaatViaTabbalk(user);
});

// De doorlopende maand van A is in jsdom te zwaar; e2e/agenda-a.spec.ts en agenda-scroll.spec.ts openen die in een browser.
it('iPhone, indeling A: Dag, Meerdaags, Lijst en Taken na elkaar en daarna Overzicht lopen niet vast', async () => {
  window.history.replaceState(null, '', '/?nu=2026-10-21T10:00&agenda=a#/agenda');
  smalScherm();
  const user = userEvent.setup();
  render(<App />);
  for (const naam of ['Dag', 'Meerdaags', 'Lijst', 'Taken']) await kies(user, naam);
  await verlaatViaTabbalk(user);
});

it('laptop: alle weergaven na elkaar en daarna Overzicht lopen niet vast', async () => {
  const user = userEvent.setup();
  render(<App />);
  for (const naam of ['Week', 'Dag', 'Maand', 'Taken', 'Week']) {
    await user.click(screen.getByRole('tab', { name: naam }));
    expect(vastgelopen()).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: naam })).toHaveAttribute('aria-selected', 'true');
  }
  await verlaatViaTabbalk(user);
});

// Statisch: een effect of ref-callback met een pijl zonder accolades geeft de uitkomst van zijn aanroep terug. Bij een
// effect moet dat niets of een functie zijn, bij een ref-callback in React 19 ook. Met accolades kan dat niet misgaan.
// Bewust toegestaan: een effect dat direct een opruimfunctie teruggeeft, `useEffect(() => () => ..., [...])`.
const effect = /\buse(Layout|Insertion)?Effect\(\s*\(\)\s*=>\s*(?![{\s]|\(\)\s*=>)/;
const ref = /\bref=\{\s*\(?\s*\w+(\s*:\s*[\w<>| ]+)?\s*\)?\s*=>\s*(?![{\s])/;

function bestanden(map: string): string[] {
  return readdirSync(map).flatMap(n => {
    const pad = join(map, n);
    return statSync(pad).isDirectory() ? bestanden(pad) : /\.(ts|tsx)$/.test(n) ? [pad] : [];
  });
}

it('src/ heeft geen effect of ref-callback met een pijl zonder accolades', () => {
  const src = join(__dirname, '..', 'src');
  const fouten = bestanden(src).flatMap(pad => readFileSync(pad, 'utf8').split('\n')
    .map((regel, i) => (effect.test(regel) || ref.test(regel)) ? `${relative(src, pad)}:${i + 1}: ${regel.trim()}` : null)
    .filter((r): r is string => r !== null));
  expect(fouten).toEqual([]);
});

it('de statische test herkent het patroon (tegenproef)', () => {
  expect(effect.test('useLayoutEffect(() => window.scrollTo({ top: 0 }), [bij]);')).toBe(true);
  expect(effect.test('useEffect(() => zetOpen(false), [x]);')).toBe(true);
  expect(ref.test("ref={el => el?.scrollIntoView?.({ block: 'nearest' })}")).toBe(true);
  expect(effect.test('useLayoutEffect(() => { window.scrollTo({ top: 0 }); }, [bij]);')).toBe(false);
  expect(effect.test('useEffect(() => () => zetAgenda({ datum }), [zetAgenda]);')).toBe(false);
  expect(ref.test("ref={el => { el?.scrollIntoView?.({ block: 'nearest' }); }}")).toBe(false);
});
