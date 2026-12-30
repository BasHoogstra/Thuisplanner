// "Ongedaan maken" van een nieuwe boodschap, online (review PR #170): koppelde iemand haar intussen aan een vakantie, dan
// blijft ze staan. Zo'n koppeling verhoogt de versie van de boodschap niet. Met een nagebootste sync-module.
import { act, renderHook } from '@testing-library/react';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import type { Momentopname, Sessie } from '../src/lib/lokaal/sessie';
import type { Huishouden } from '../src/lib/types';

const HH: Huishouden = { naam: 'Test', ik: 'm-eva', leden: [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }] };

async function terugNa(koppeling: string | null, vakantie?: string) {
  const toestand = {
    status: 'verbonden', melding: null, laatstOpgehaald: null, opslagDuurzaam: true, lid: null, leden: [], afspraken: [], uitzonderingen: [], taken: [],
    boodschappen: [{ id: 'b1', household_id: 'h', name: 'Kaas', checked_at: null, deferred: false, version: 1 }],
    vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [] as object[], plannen: [], planOnderdelen: [],
  };
  // De koppeling komt pas binnen bij het ophalen vóór het terugdraaien.
  const vernieuw = vi.fn(async () => { if (koppeling) toestand.vakantieKoppelingen = [{ id: 'k1', trip_id: koppeling, shopping_item_id: 'b1', settled_at: null, version: 1 }]; });
  const acties = {
    boodschapToevoegen: vi.fn(async () => ({ ok: true, data: [{ id: 'b1', name: 'Kaas', outcome: 'nieuw' }] })),
    boodschapVerwijderen: vi.fn(async () => ({ ok: true })),
  };
  const sessie = { acties, syncObject: { toestand, vernieuw, vergeten: vi.fn() } } as unknown as Sessie;
  const { result } = renderHook(() => useLokaleStaat(sessie, { toestand } as unknown as Momentopname, '2026-11-11', HH));
  await act(async () => { await result.current.voegBoodschappenToe(['Kaas'], vakantie); });
  await act(async () => { result.current.ongedaan!(); });
  return { weg: acties.boodschapVerwijderen.mock.calls.length, melding: result.current.staat.melding?.tekst };
}

it('niets veranderd: weg', async () => { expect(await terugNa(null)).toEqual({ weg: 1, melding: 'Teruggezet' }); });
it('intussen aan een vakantie gekoppeld: blijft staan', async () => {
  expect(await terugNa('v-ander')).toEqual({ weg: 0, melding: 'Dit is intussen aangepast en blijft daarom staan' });
});
it('de vakantie waarvoor ze zelf werd toegevoegd, houdt niets tegen; een andere wel', async () => {
  expect((await terugNa('v1', 'v1')).weg).toBe(1);
  expect((await terugNa('v2', 'v1')).weg).toBe(0);
});
