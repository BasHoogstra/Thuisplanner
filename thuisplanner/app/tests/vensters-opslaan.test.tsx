// Zelfde bevindingen als in de Codex-review van #127, nu voor plan, onderdeel en spul: nog eens klikken bij een trage verbinding
// mag niets dubbel maken, en mislukt het opslaan, dan blijft het venster open met je invoer.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { OnderdeelVenster, PlanVenster } from '../src/components/PlanVensters';
import { SpulVenster } from '../src/components/SpullenVensters';
import { Ctx, type AppContext } from '../src/lib/context';
import { SpullenCtx, type SpullenContext } from '../src/lib/spullen/opslag';
import type { Plan, PlanOnderdeel } from '../src/lib/types';

const PLAN = { id: 'p1', titel: 'Schuur', einddatum: null, versie: 1 } as Plan;
const ONDERDEEL = { id: 'o1', planId: 'p1', naam: 'Muren', volgorde: 1, versie: 1 } as PlanOnderdeel;
const leden = [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'red', heeftAccount: true }];
const dlg = () => within(screen.getByRole('dialog'));

const FOUT = 'Opslaan lukte niet';
it.each([
  ['plan maken', 'planToevoegen', null, 'p2', (s: () => void) => <PlanVenster sluit={s} />, FOUT],
  ['plan aanpassen', 'planBijwerken', 'fout', 'ok', (s: () => void) => <PlanVenster bestaand={PLAN} sluit={s} />, FOUT],
  ['onderdeel maken', 'onderdeelToevoegen', null, 'o2', (s: () => void) => <OnderdeelVenster planId="p1" sluit={s} />, FOUT],
  ['onderdeel aanpassen', 'onderdeelHernoemen', 'fout', 'ok', (s: () => void) => <OnderdeelVenster planId="p1" bestaand={ONDERDEEL} sluit={s} />, FOUT],
  ['spul maken', 'spulBewaren', new Error('offline'), 's2', (s: () => void) => <SpulVenster sluit={s} />, null],
])('%s: één keer opslaan, bij een fout blijft je invoer staan, daarna opnieuw en dicht', async (_n, actie, fout, goed, venster, melding) => {
  const open: { ja: (v: unknown) => void; nee: (e: unknown) => void }[] = [];
  const doe = vi.fn((..._a: unknown[]) => new Promise((ja, nee) => { open.push({ ja, nee }); }));
  const sluit = vi.fn();
  const app = {
    staat: { items: [], plannen: [PLAN], onderdelen: [ONDERDEEL], planKoppelingen: [], vakanties: [], melding: null },
    huishouden: { naam: 'Gezin', ik: 'm-eva', leden }, vandaag: '2026-12-16', lid: () => undefined, meld: vi.fn(), openPlan: vi.fn(), [actie]: doe,
  } as unknown as AppContext;
  const sp = { soort: 'echt', ik: 'm-eva', gegevens: { spullen: [], documenten: [], koppelingen: [] }, [actie]: doe } as unknown as SpullenContext;
  render(<Ctx.Provider value={app}><SpullenCtx.Provider value={sp}>{venster(sluit)}</SpullenCtx.Provider></Ctx.Provider>);
  const user = userEvent.setup();
  const naam = dlg().getByRole('textbox', { name: /^naam/i });
  const knop = () => dlg().getByRole('button', { name: /^(Plan maken|Opslaan|Onderdeel toevoegen|Bewaren)$/ });
  await user.clear(naam);
  await user.type(naam, 'Zolder');
  await user.click(knop());
  await user.click(knop());
  await user.type(naam, '{Enter}');
  expect(doe).toHaveBeenCalledTimes(1);
  expect(sluit).not.toHaveBeenCalled();
  await act(async () => { if (fout instanceof Error) open[0].nee(fout); else open[0].ja(fout); });
  expect(sluit).not.toHaveBeenCalled();
  expect(naam).toHaveValue('Zolder');
  if (melding) expect(dlg().getByRole('alert')).toHaveTextContent(melding);
  await user.click(knop());
  expect(doe).toHaveBeenCalledTimes(2);
  await act(async () => { open[1].ja(goed); });
  expect(sluit).toHaveBeenCalledTimes(1);
});
