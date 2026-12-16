// Een nieuw spul zonder document: valt het antwoord weg nadat de server het al opsloeg, dan blijft het venster open. Opnieuw
// bewaren gebruikt dezelfde UUID (niets dubbel), tot de opslag bevestigd is. Met een document: tests/document-poging.test.tsx.
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('../../sync/spullen-opslag.js', () => ({ maakSpullenOpslag: () => ({}) }));
import { useSupabaseSpullen } from '../src/lib/spullen/opslag-supabase';
import type { Sessie } from '../src/lib/lokaal/sessie';
import type { Toestand } from '../../sync/thuisplanner-sync.js';

const ONZEKER = { ok: false, melding: { soort: 'onzeker', tekst: 'niet zeker' } };
const BOOR = { naam: 'Boormachine', zichtbaarheid: 'gedeeld' as const };
function opzet(uitkomsten: object[]) {
  const spulToevoegen = vi.fn(async (..._a: unknown[]) => uitkomsten.shift() ?? { ok: true, data: [] });
  const sessie = { syncObject: {}, client: {}, acties: { spulToevoegen, spulVerwijderen: async () => ({ ok: true }) } } as unknown as Sessie;
  const meld = vi.fn();
  const basis = { lid: { household_id: 'h', member_id: 'm-eva' }, spullen: [], documenten: [], documentKoppelingen: [] };
  const { result, rerender } = renderHook(({ t }) => useSupabaseSpullen(sessie, t as unknown as Toestand, meld), { initialProps: { t: basis as object } });
  return {
    ids: () => spulToevoegen.mock.calls.map(c => c[0] as string),
    bewaar: async () => { let id: string | null = null; await act(async () => { id = await result.current.spulBewaren(BOOR).catch(() => null); }); return id; },
    // Een nieuwe ronde van de sync: de hook maakt zijn acties dan opnieuw.
    toon: (spullen: object[]) => rerender({ t: { ...basis, spullen } }),
    verwijder: (id: string) => act(async () => { result.current.spulVerwijderen(id); }),
  };
}

it('opnieuw bewaren gebruikt dezelfde UUID, ook als de gegevens intussen zijn ververst', async () => {
  const o = opzet([ONZEKER, ONZEKER]);
  expect(await o.bewaar()).toBeNull();
  o.toon([]);
  await o.bewaar();
  const id = await o.bewaar();
  expect(o.ids()).toEqual([id, id, id]);
});
it('na een bevestigde opslag is hetzelfde spul weer nieuw', async () => {
  const o = opzet([]);
  await o.bewaar();
  await o.bewaar();
  expect(new Set(o.ids()).size).toBe(2);
});
it('bleek het opgeslagen en is het daarna verwijderd, dan krijgt dezelfde invoer een nieuwe UUID', async () => {
  const o = opzet([ONZEKER]);
  await o.bewaar();
  const id = o.ids()[0];
  o.toon([{ id, name: 'Boormachine', visibility: 'household', owner_member_id: 'm-eva', version: 1, deleted_at: null, field_status: {} }]);
  await o.verwijder(id);
  await o.bewaar();
  expect(o.ids()[1]).not.toBe(id);
});
