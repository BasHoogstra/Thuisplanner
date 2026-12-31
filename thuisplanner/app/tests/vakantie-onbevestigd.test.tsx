// Een nieuwe vakantie of inpaklijst die (nog) niet is bevestigd, staat al op het scherm onder haar UUID. Het venster krijgt dan
// die UUID en mag dicht; alleen als er niets bewaard is (offline, geweigerd door de server), blijft het open met je invoer.
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import type { Momentopname, Sessie } from '../src/lib/lokaal/sessie';
import type { Huishouden } from '../src/lib/types';

const HH: Huishouden = { naam: 'Test', ik: 'm-eva', leden: [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }] };
type Hook = ReturnType<typeof useLokaleStaat>;
const melding = { soort: 'x', tekst: 'x' };

it.each([
  ['vakantie', (a: Hook) => a.vakantieToevoegen({ naam: 'Texel', vertrek: null, terug: null })],
  ['inpaklijst', (a: Hook) => a.paklijstToevoegen('v1', 'Strandspullen')],
])('%s: bewaard op dit toestel geeft de UUID, niets bewaard geeft null', async (_n, voegToe) => {
  const toestand = { status: 'verbonden', melding: null, lid: null, leden: [], boodschappen: [], afspraken: [], uitzonderingen: [], vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [], taken: [] };
  const uitkomst = vi.fn();
  const sessie = { acties: { vakantieToevoegen: uitkomst, paklijstToevoegen: uitkomst, meldingWeg: vi.fn() }, syncObject: { toestand } } as unknown as Sessie;
  const { result } = renderHook(() => useLokaleStaat(sessie, { toestand } as unknown as Momentopname, '2026-12-16', HH));
  const doe = async (r: object) => { uitkomst.mockResolvedValueOnce(r); let id: string | null = null; await act(async () => { id = await voegToe(result.current); }); return id; };
  expect(await doe({ ok: true, id: 'a' })).toBe('a');
  expect(await doe({ ok: false, onzeker: true, id: 'b', melding })).toBe('b');
  expect(await doe({ ok: false, geweigerd: true, id: 'c', melding })).toBe('c');
  expect(await doe({ ok: false, mogelijkDubbel: 'd', melding })).toBe('d');
  expect(await doe({ ok: false, melding: { soort: 'offline', tekst: 'Geen verbinding' } })).toBeNull();
});
