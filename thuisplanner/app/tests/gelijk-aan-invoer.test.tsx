// "Gelijk aan je invoer = gelukt": de vergelijking zelf (lib/lokaal/gelijk.ts), en het opnieuw invoeren van een onbevestigde
// toevoeging waarvan de inhoud niet op dit toestel staat (het venster wacht en houdt bij een fout je invoer vast).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ItemVenster } from '../src/components/ItemVenster';
import { Ctx, type AppContext } from '../src/lib/context';
import { OPSLAAN_MISLUKT } from '../src/lib/een-keer';
import { zelfdeVelden } from '../src/lib/lokaal/gelijk';

describe('zelfdeVelden', () => {
  it('leeg en null zijn gelijk, net als een tijd met en zonder seconden en personen in een andere volgorde', () => {
    expect(zelfdeVelden({ location: '', notes: null, start_time: '10:00', participant_ids: ['b', 'a'] },
      { location: null, notes: null, start_time: '10:00:00', participant_ids: ['a', 'b'] })).toBe(true);
    expect(zelfdeVelden({ participant_ids: [] }, { participant_ids: null })).toBe(true);
  });
  it('één afwijkend veld, of een veld dat de rij niet heeft: niet gelijk', () => {
    expect(zelfdeVelden({ title: 'Kaas', due_date: '2026-12-20' }, { title: 'Kaas', due_date: '2026-12-21' })).toBe(false);
    expect(zelfdeVelden({ title: 'Kaas', plan_id: null }, { title: 'Kaas' })).toBe(false);
    expect(zelfdeVelden({ start_time: '10:00' }, { start_time: '10:30:00' })).toBe(false);
    // Codex P2-2: seconden weglaten geldt alleen voor tijdvelden.
    expect(zelfdeVelden({ title: '10:00' }, { title: '10:00:00' })).toBe(false);
    expect(zelfdeVelden({ end_time: '18:30' }, { end_time: '18:30:00' })).toBe(true);
  });
});

describe('een onbevestigde toevoeging opnieuw invoeren', () => {
  it('mislukt het, dan blijft het venster open met je invoer; opnieuw proberen gebruikt dezelfde opdracht-ID', async () => {
    const herinvoeren = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const sluit = vi.fn();
    const leden = [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'x', heeftAccount: true }];
    const ctx = {
      staat: { items: [{ id: 'op-1', soort: 'taak', titel: '', datum: null, voor: null, klaar: false, klaarOp: null, sync: 'zonder-inhoud' }], vakanties: [], plannen: [] },
      huishouden: { naam: 'Test', ik: 'm-eva', leden }, vandaag: '2026-12-16', lid: (x: string) => leden.find(l => l.id === x), meld: vi.fn(),
      lokaal: { herinvoeren, plannen: false },
    } as unknown as AppContext;
    render(<Ctx.Provider value={ctx}><ItemVenster opdracht={{ type: 'bewerk', id: 'op-1' }} sluit={sluit} /></Ctx.Provider>);
    const user = userEvent.setup();
    const venster = within(screen.getByRole('dialog'));
    await user.type(venster.getByRole('textbox', { name: /Wat/ }), 'Fietsband plakken');
    await user.click(venster.getByRole('button', { name: 'Opslaan' }));
    expect(sluit).not.toHaveBeenCalled();
    expect(venster.getByText(OPSLAAN_MISLUKT)).toBeInTheDocument();
    expect(venster.getByRole('textbox', { name: /Wat/ })).toHaveValue('Fietsband plakken');
    await user.click(venster.getByRole('button', { name: 'Opslaan' }));
    expect(sluit).toHaveBeenCalled();
    expect(herinvoeren.mock.calls.map(c => [c[0], (c[1] as { titel: string }).titel])).toEqual([['op-1', 'Fietsband plakken'], ['op-1', 'Fietsband plakken']]);
  });
});
