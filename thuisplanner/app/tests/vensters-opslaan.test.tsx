// Zelfde bevindingen als in de Codex-review van #127, nu voor plan, onderdeel, spul, document, vakantie en inpaklijst: nog eens klikken bij een trage verbinding
// mag niets dubbel maken, en mislukt het opslaan, dan blijft het venster open met je invoer.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { OnderdeelVenster, PlanVenster } from '../src/components/PlanVensters';
import { DocumentVenster, SpulVenster, SpullenLaag } from '../src/components/SpullenVensters';
import { PaklijstVenster, VakantieVenster } from '../src/components/VakantieVensters';
import { Ctx, type AppContext } from '../src/lib/context';
import { SpullenCtx, type SpullenContext } from '../src/lib/spullen/opslag';
import type { Document } from '../src/lib/spullen/types';
import type { Plan, PlanOnderdeel, Vakantie } from '../src/lib/types';

// jsdom kan geen deel van een bestand lezen; de rest van de controle blijft echt.
vi.mock('../src/lib/spullen/bestand', async echt => ({ ...(await echt<object>()), eersteBytes: async () => new TextEncoder().encode('%PDF-1.4 een test') }));

const PLAN = { id: 'p1', titel: 'Schuur', einddatum: null, versie: 1 } as Plan;
const ONDERDEEL = { id: 'o1', planId: 'p1', naam: 'Muren', volgorde: 1, versie: 1 } as PlanOnderdeel;
const VAKANTIE = { id: 'v1', naam: 'Texel', vertrek: null, terug: null, versie: 1 } as Vakantie;
const DOCUMENT = { id: 'd1', titel: 'Bon', soort: 'bon', zichtbaarheid: 'gedeeld', eigenaar: 'm-eva', versie: 1 } as Document;
const leden = [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'red', heeftAccount: true }];
const dlg = () => within(screen.getByRole('dialog'));

const FOUT = 'Opslaan lukte niet';
it.each([
  ['plan maken', 'planToevoegen', null, 'p2', (s: () => void) => <PlanVenster sluit={s} />, FOUT],
  ['plan aanpassen', 'planBijwerken', 'fout', 'ok', (s: () => void) => <PlanVenster bestaand={PLAN} sluit={s} />, FOUT],
  ['onderdeel maken', 'onderdeelToevoegen', null, 'o2', (s: () => void) => <OnderdeelVenster planId="p1" sluit={s} />, FOUT],
  ['onderdeel aanpassen', 'onderdeelHernoemen', 'fout', 'ok', (s: () => void) => <OnderdeelVenster planId="p1" bestaand={ONDERDEEL} sluit={s} />, FOUT],
  ['spul maken', 'spulBewaren', new Error('offline'), 's2', (s: () => void) => <SpulVenster sluit={s} />, null],
  ['document aanpassen', 'documentBijwerken', 'fout', 'ok', (s: () => void) => <DocumentVenster bestaand={DOCUMENT} sluit={s} magZichtbaarheid />, FOUT],
  ['vakantie maken', 'vakantieToevoegen', null, 'v2', (s: () => void) => <VakantieVenster sluit={s} />, FOUT],
  ['vakantie aanpassen', 'vakantieBijwerken', 'fout', 'ok', (s: () => void) => <VakantieVenster bestaand={VAKANTIE} sluit={s} />, FOUT],
  ['inpaklijst maken', 'paklijstToevoegen', null, 'l2', (s: () => void) => <PaklijstVenster vakantie={VAKANTIE} sluit={s} />, FOUT],
])('%s: één keer opslaan, bij een fout blijft je invoer staan, daarna opnieuw en dicht', async (_n, actie, fout, goed, venster, melding) => {
  const open: { ja: (v: unknown) => void; nee: (e: unknown) => void }[] = [];
  const doe = vi.fn((..._a: unknown[]) => new Promise((ja, nee) => { open.push({ ja, nee }); }));
  const sluit = vi.fn();
  const app = {
    staat: { items: [], plannen: [PLAN], onderdelen: [ONDERDEEL], planKoppelingen: [], vakanties: [VAKANTIE], paklijsten: [], pakitems: [], melding: null },
    huishouden: { naam: 'Gezin', ik: 'm-eva', leden }, vandaag: '2026-12-16', lid: () => undefined, meld: vi.fn(), openPlan: vi.fn(), openVakantie: vi.fn(), openSpullen: vi.fn(), [actie]: doe,
  } as unknown as AppContext;
  const sp = { soort: 'echt', ik: 'm-eva', gegevens: { spullen: [], documenten: [], koppelingen: [] }, [actie]: doe } as unknown as SpullenContext;
  render(<Ctx.Provider value={app}><SpullenCtx.Provider value={sp}>{venster(sluit)}</SpullenCtx.Provider></Ctx.Provider>);
  const user = userEvent.setup();
  const naam = dlg().getByRole('textbox', { name: /^(naam|titel)/i });
  const knop = () => dlg().getByRole('button', { name: /^(Plan maken|Opslaan|Onderdeel toevoegen|Bewaren|Vakantie toevoegen|Lijst toevoegen)$/ });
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

it('document uploaden: één upload tegelijk; bij een fout blijven het bestand en je invoer staan, en opnieuw gaat met dezelfde poging', async () => {
  const open: { ja: (v: unknown) => void; nee: (e: unknown) => void }[] = [];
  const documentBewaren = vi.fn((..._a: unknown[]) => new Promise((ja, nee) => { open.push({ ja, nee }); }));
  const sluit = vi.fn();
  const app = { staat: { items: [], melding: null }, huishouden: { naam: 'Gezin', ik: 'm-eva', leden }, vandaag: '2026-12-16', openSpullen: vi.fn() } as unknown as AppContext;
  const sp = { soort: 'echt', ik: 'm-eva', gegevens: { spullen: [], documenten: [], koppelingen: [] }, documentBewaren } as unknown as SpullenContext;
  const bytes = new TextEncoder().encode('%PDF-1.4 een test van genoeg bytes');
  const bestand = Object.assign(new File([bytes], 'factuur.pdf', { type: 'application/pdf' }), { arrayBuffer: async () => bytes.buffer });
  render(<Ctx.Provider value={app}><SpullenCtx.Provider value={sp}>
    <SpullenLaag invoer={{ bron: { soort: 'bestand', bestand }, sleutel: 7 }} sluit={sluit} />
  </SpullenCtx.Provider></Ctx.Provider>);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Alleen bewaren' }));
  const titel = screen.getByRole('textbox', { name: /^titel/i });
  await user.clear(titel);
  await user.type(titel, 'Factuur dak');
  const knop = () => screen.getByRole('button', { name: /^(Bewaren|Bezig…)$/ });
  await user.click(knop());
  await user.click(knop());
  await user.type(titel, '{Enter}');
  expect(documentBewaren).toHaveBeenCalledTimes(1);
  expect(sluit).not.toHaveBeenCalled();
  await act(async () => { open[0].nee(new Error('Geen verbinding')); });
  expect(sluit).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('Geen verbinding');
  expect(titel).toHaveValue('Factuur dak');
  expect(screen.getByText(/factuur\.pdf/)).toBeInTheDocument();
  await user.click(knop());
  // Dezelfde poging en hetzelfde bestand: de opslag gebruikt dan dezelfde UUID's (document-poging.test.tsx), en op de echte
  // stack blijft er één document en één bestand over (spullen-sync.test.mjs).
  const [een, twee] = documentBewaren.mock.calls.map(c => c[0] as { poging: string; bestand: Blob });
  expect(twee.poging).toBe(een.poging);
  expect(twee.bestand).toBe(een.bestand);
  await act(async () => { open[1].ja({ documentId: 'd2' }); });
  expect(sluit).toHaveBeenCalledTimes(1);
});
