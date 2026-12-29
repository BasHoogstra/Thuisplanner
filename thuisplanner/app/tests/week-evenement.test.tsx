// Codex-review #127 (1b44fb8): op telefoon en tablet hoort een evenement later in de week ook in beeld te staan.
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Weekstrip } from '../src/components/Weekstrip';
import { Ctx, type AppContext } from '../src/lib/context';
import { WeekWeergave } from '../src/screens/agenda/WeekWeergave';

beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })); });
afterEach(() => { vi.unstubAllGlobals(); });

it('een dag met alleen een evenement is niet "niets gepland", in de weeklijst en in de weekstrip', () => {
  const ctx = {
    staat: { items: [], vakanties: [], evenementen: [{ id: 'e1', naam: 'Verjaardag Lotte', datum: '2026-12-18' }] },
    agenda: { weergave: 'week', datum: '2026-12-15', filter: null }, vandaag: '2026-12-15', nu: '09:00',
    zetAgenda: vi.fn(), openToevoegen: vi.fn(), openVakantie: vi.fn(), openEvenement: vi.fn(), lid: () => undefined,
  } as unknown as AppContext;
  const { container } = render(<Ctx.Provider value={ctx}><Weekstrip /><WeekWeergave /></Ctx.Provider>);
  const dag = within(container.querySelector<HTMLElement>('#week-2026-12-18')!);
  expect(dag.getByRole('button', { name: 'Evenement Verjaardag Lotte. Openen' })).toBeInTheDocument();
  expect(dag.queryByText(/niets gepland/i)).not.toBeInTheDocument();
  expect(within(screen.getByRole('group', { name: 'Kies een dag' })).getByRole('button', { name: /18 december.*Evenement Verjaardag Lotte/ })).toBeInTheDocument();
});
