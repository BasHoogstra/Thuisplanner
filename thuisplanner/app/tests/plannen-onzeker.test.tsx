// Plannen online: valt het antwoord weg nadat de server een plan of onderdeel al opsloeg, dan meldt de sync-module
// { ok: false, melding: 'onzeker' }. Dezelfde invoer opnieuw gebruikt dan dezelfde UUID (de server kent die al: niets
// dubbel), tot de opslag bevestigd is. Daarna is dezelfde invoer weer nieuw.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import type { Momentopname, Sessie } from '../src/lib/lokaal/sessie';
import type { Huishouden, Plan, PlanOnderdeel } from '../src/lib/types';

const HH: Huishouden = { naam: 'Test', ik: 'm-eva', leden: [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }] };
const ZOLDER = { titel: 'Zolder', omschrijving: '', streefdatum: null, leden: [], geslotenOp: null } as unknown as Omit<Plan, 'id'>;
const ONZEKER = { ok: false, melding: { soort: 'onzeker', tekst: 'niet zeker' } };
type Hook = ReturnType<typeof useLokaleStaat>;

function opzet(uitkomsten: object[]) {
  const toestand: Record<string, unknown> = {
    status: 'verbonden', melding: null, laatstOpgehaald: null, opslagDuurzaam: true, lid: null, leden: [], boodschappen: [], afspraken: [], uitzonderingen: [],
    vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [], taken: [], plannen: [], planOnderdelen: [],
  };
  const toevoegen = vi.fn(async (..._a: unknown[]) => uitkomsten.shift() ?? { ok: true, data: [] });
  const weg = vi.fn(async () => ({ ok: true, data: [{ version: 2 }] }));
  const acties = { planToevoegen: toevoegen, onderdeelToevoegen: toevoegen, planVerwijderen: weg, onderdeelVerwijderen: weg };
  const sessie = { acties, syncObject: { toestand, vergeten: vi.fn() } } as unknown as Sessie;
  const { result } = renderHook(() => useLokaleStaat(sessie, { toestand } as unknown as Momentopname, '2026-12-15', HH));
  const doe = async <T,>(wat: (a: Hook) => T | Promise<T>) => {
    let r!: T;
    await act(async () => { r = await wat(result.current); });
    return r;
  };
  return { doe, toestand, ids: () => toevoegen.mock.calls.map(c => c[0] as string) };
}

const GEVALLEN = [
  { naam: 'plan', voegToe: (a: Hook) => a.planToevoegen(ZOLDER), lijst: 'plannen', rij: (id: string) => ({ id, title: 'Zolder', version: 1 }),
    verwijder: (a: Hook, id: string) => a.planVerwijderen({ ...ZOLDER, id } as Plan, false) },
  { naam: 'onderdeel', voegToe: (a: Hook) => a.onderdeelToevoegen('p1', 'Vloer'), lijst: 'planOnderdelen', rij: (id: string) => ({ id, plan_id: 'p1', name: 'Vloer', position: 1, version: 1 }),
    verwijder: (a: Hook, id: string) => a.onderdeelVerwijderen({ id, planId: 'p1', naam: 'Vloer' } as PlanOnderdeel) },
];

describe.each(GEVALLEN)('$naam toevoegen na een onzeker antwoord', ({ voegToe, lijst, rij, verwijder }) => {
  it('opnieuw proberen gebruikt dezelfde UUID en slaagt', async () => {
    const o = opzet([ONZEKER, ONZEKER]);
    expect(await o.doe(voegToe)).toBeNull();
    await o.doe(voegToe);
    const id = await o.doe(voegToe);
    expect(o.ids()).toEqual([id, id, id]);
  });
  it('na een bevestigde opslag is dezelfde invoer weer nieuw', async () => {
    const o = opzet([ONZEKER]);
    for (let i = 0; i < 3; i++) await o.doe(voegToe);
    const ids = o.ids();
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
  });
  it('tweemaal tegelijk dezelfde invoer, zonder fout: twee', async () => {
    const o = opzet([]);
    await o.doe(a => Promise.all([voegToe(a), voegToe(a)]));
    expect(new Set(o.ids()).size).toBe(2);
  });
  it('bleek het opgeslagen en is het daarna verwijderd, dan krijgt dezelfde invoer een nieuwe UUID', async () => {
    const o = opzet([ONZEKER]);
    await o.doe(voegToe);
    const id = o.ids()[0];
    o.toestand[lijst] = [rij(id)];
    await o.doe(a => { verwijder(a, id); });
    o.toestand[lijst] = [];
    await o.doe(voegToe);
    expect(o.ids()[1]).not.toBe(id);
  });
});
