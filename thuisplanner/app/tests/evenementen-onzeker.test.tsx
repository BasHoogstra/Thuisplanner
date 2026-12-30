// Evenementen online (Codex-review #127): valt het antwoord weg nadat de server een evenement, lijst of item al opsloeg,
// dan meldt de sync-module { ok: false, melding: 'onzeker' } en blijft de invoer staan. Opnieuw proberen gebruikt dan
// dezelfde UUID (de server kent die al: niets dubbel). Een bewust tweede, zelfde item na een bevestigde opslag is nieuw.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import type { Momentopname, Sessie } from '../src/lib/lokaal/sessie';
import type { EvenementLijst, Huishouden } from '../src/lib/types';

const HH: Huishouden = { naam: 'Test', ik: 'm-eva', leden: [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }] };
const LIJST: EvenementLijst = { id: 'l1', evenementId: 'e1', naam: 'Traktatie', deadline: null, volgorde: 1 };
const FEEST = { naam: 'Verjaardag Daan', datum: '2026-12-24', omschrijving: '', gearchiveerdOp: null };
const ONZEKER = { ok: false, melding: { soort: 'onzeker', tekst: 'niet zeker' } };
type Actie = 'evenementToevoegen' | 'evenementLijstToevoegen' | 'evenementItemToevoegen';

function opzet(actie: Actie, uitkomsten: object[]) {
  const toestand: Record<string, unknown> = {
    status: 'verbonden', melding: null, laatstOpgehaald: null, opslagDuurzaam: true, lid: null, leden: [], boodschappen: [], afspraken: [], uitzonderingen: [],
    vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [], taken: [], plannen: [], planOnderdelen: [], evenementen: [], evenementLijsten: [], evenementItems: [],
  };
  const f = vi.fn(async (..._a: unknown[]) => uitkomsten.shift() ?? { ok: true, data: [] });
  const weg = vi.fn(async () => ({ ok: true, data: [{ version: 2 }] }));
  const acties = { [actie]: f, evenementItemBijwerken: weg };
  const sessie = { acties, syncObject: { toestand, vergeten: vi.fn() } } as unknown as Sessie;
  const { result } = renderHook(() => useLokaleStaat(sessie, { toestand } as unknown as Momentopname, '2026-12-15', HH));
  const doe = async <T,>(wat: (a: typeof result.current) => Promise<T>) => {
    let r!: T;
    await act(async () => { r = await wat(result.current); });
    return r;
  };
  return { doe, ids: () => f.mock.calls.map(c => c[0] as string), toestand };
}

const GEVALLEN: [string, Actie, (a: ReturnType<typeof useLokaleStaat>) => Promise<unknown>][] = [
  ['evenement', 'evenementToevoegen', a => a.evenementToevoegen(FEEST as never)],
  ['lijst', 'evenementLijstToevoegen', a => a.evenementLijstToevoegen('e1', 'Boodschappen', null)],
  ['item', 'evenementItemToevoegen', a => a.evenementItemToevoegen(LIJST, 'Bekers')],
];

describe.each(GEVALLEN)('toevoegen na een onzeker antwoord: %s', (_naam, actie, voegToe) => {
  it('opnieuw proberen gebruikt dezelfde UUID en slaagt', async () => {
    const o = opzet(actie, [ONZEKER, ONZEKER, { ok: true, data: [] }]);
    expect(await o.doe(voegToe)).toBe(actie === 'evenementItemToevoegen' ? 'fout' : null);   // de invoer blijft staan
    await o.doe(voegToe);
    const uit = await o.doe(voegToe);
    const ids = o.ids();
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(1);
    expect(uit).toBe(actie === 'evenementItemToevoegen' ? 'ok' : ids[0]);
  });
  it('na een bevestigde opslag is dezelfde invoer weer nieuw', async () => {
    const o = opzet(actie, [ONZEKER]);
    await o.doe(voegToe);
    await o.doe(voegToe);
    await o.doe(voegToe);
    const ids = o.ids();
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });
});

it('tweemaal hetzelfde item vlak na elkaar, zonder fout: twee items', async () => {
  const o = opzet('evenementItemToevoegen', []);
  await o.doe(a => Promise.all([a.evenementItemToevoegen(LIJST, 'Bekers'), a.evenementItemToevoegen(LIJST, 'Bekers')]));
  expect(new Set(o.ids()).size).toBe(2);
});

it('het onzekere item bleek opgeslagen en is daarna verwijderd: opnieuw toevoegen krijgt een nieuwe UUID', async () => {
  const o = opzet('evenementItemToevoegen', [ONZEKER]);
  await o.doe(a => a.evenementItemToevoegen(LIJST, 'Bekers'));
  const id = o.ids()[0];
  o.toestand.evenementItems = [{ id, occasion_id: 'e1', list_id: 'l1', name: 'Bekers', done_at: null, done_by_member_id: null, version: 1 }];
  await o.doe(async a => { a.evenementItemVerwijderen({ id, evenementId: 'e1', lijstId: 'l1', naam: 'Bekers', klaar: false, klaarDoor: null }); });
  o.toestand.evenementItems = [];
  await o.doe(a => a.evenementItemToevoegen(LIJST, 'Bekers'));
  expect(o.ids()[1]).not.toBe(id);
});
