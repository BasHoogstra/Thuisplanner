// De centrale + volgens Plus Designlab variant B: persoonlijke snelacties, direct verwerken, één vraag bij twijfel of als er iets
// nodigs ontbreekt, en onthouden wat iemand eerder koos.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ItemVenster, type VensterOpdracht } from '../src/components/ItemVenster';
import { Ctx, type AppContext } from '../src/lib/context';
import { bewaarSnelacties, leerNaam, leerSoort, leesGeheugen, leesSnelacties, vergeetPlus } from '../src/lib/plus';
import { begrijp } from '../src/lib/zin';

const EVA = 'm-eva', LYNN = 'm-lynn', V = '2026-10-20';   // dinsdag
const LEDEN = [
  { id: EVA, naam: 'Eva', soort: 'volwassene', kleur: 'red', heeftAccount: true },
  { id: LYNN, naam: 'Lynn', soort: 'kind', kleur: 'green', heeftAccount: false }] as AppContext['huishouden']['leden'];

function opzet(opdracht: VensterOpdracht = { type: 'nieuw' }) {
  const toevoegen = vi.fn(async (..._a: any[]) => []), voegBoodschappenToe = vi.fn(async (..._a: any[]) => []), sluit = vi.fn();
  const ctx = {
    staat: { scenario: 'gewoon', items: [], weggeklikt: new Set(), vorige: null, melding: null },
    huishouden: { naam: 'Familie De Boer', ik: EVA, leden: LEDEN }, vandaag: V, nu: '09:00', uur: 9,
    lid: (id: string) => LEDEN.find(l => l.id === id), toevoegen, voegBoodschappenToe, bijwerken: vi.fn(), meld: vi.fn(),
  } as unknown as AppContext;
  const { unmount } = render(<Ctx.Provider value={ctx}><ItemVenster opdracht={opdracht} sluit={sluit} /></Ctx.Provider>);
  return { toevoegen, voegBoodschappenToe, sluit, unmount, user: userEvent.setup() };
}
type O = ReturnType<typeof opzet>;
const d = () => within(screen.getByRole('dialog'));
const knop = (naam: string) => d().getByRole('button', { name: naam });
const typ = (o: O, zin: string) => o.user.type(d().getByLabelText('Wat wil je toevoegen?'), zin);

it('snelacties kiezen: de keuze is persoonlijk en blijft staan', async () => {
  const o = opzet();
  expect(within(d().getByRole('region', { name: 'Mijn snelacties' })).getAllByRole('button').map(b => b.textContent)).toEqual(['Aanpassen', 'Boodschappen', 'Agenda', 'Taken', 'Verjaardagen']);
  await o.user.click(knop('Aanpassen'));
  await o.user.click(d().getByRole('checkbox', { name: 'Agenda' }));
  await o.user.click(d().getByRole('checkbox', { name: 'Vakantie' }));
  await o.user.click(knop('Opslaan'));
  expect(d().queryByRole('button', { name: 'Agenda' })).not.toBeInTheDocument();
  expect(knop('Vakantie')).toBeInTheDocument();
  expect(leesSnelacties(EVA, false)).not.toContain('agenda');
  expect(leesSnelacties(LYNN, false)).toContain('agenda');
});

it('Terug zonder opslaan laat de snelacties zoals ze waren', async () => {
  const o = opzet();
  await o.user.click(knop('Aanpassen'));
  await o.user.click(d().getByRole('checkbox', { name: 'Taken' }));
  await o.user.click(knop('Terug'));
  expect(knop('Taken')).toBeInTheDocument();
});

it('de snelactie Boodschappen: wat je typt, is een boodschap', async () => {
  const o = opzet();
  await o.user.click(knop('Boodschappen'));
  expect(d().getByLabelText('Wat wil je toevoegen?')).toHaveFocus();
  await typ(o, 'schroefjes{Enter}');
  expect(o.voegBoodschappenToe).toHaveBeenCalledWith(['Schroefjes']);
  expect(o.sluit).toHaveBeenCalled();
});

it('Verjaardagen: zonder dag eerst de vraag, dan één jaarlijkse afspraak; de naam van een gezinslid blijft staan', async () => {
  const o = opzet();
  await o.user.click(knop('Verjaardagen'));
  await typ(o, 'Lynn');
  expect(knop('Toevoegen')).toBeDisabled();
  expect(d().getByRole('group', { name: 'Op welke dag?' })).toBeInTheDocument();
  await typ(o, ' 12 maart');
  await o.user.click(knop('Toevoegen'));
  expect(o.toevoegen.mock.calls[0][0]).toEqual([expect.objectContaining({ soort: 'afspraak', titel: 'Verjaardag Lynn', datum: '2027-03-12', herhaling: expect.objectContaining({ freq: 'jaarlijks' }) })]);
});

it('een tijd die vandaag nog komt, is vandaag; een tijd die voorbij is, vraagt om de dag', async () => {
  const o = opzet();
  await typ(o, 'kapper om 11:00');
  expect(knop('Toevoegen')).toBeEnabled();
  await o.user.clear(d().getByLabelText('Wat wil je toevoegen?'));
  await typ(o, 'kapper om 08:00');
  expect(knop('Toevoegen')).toBeDisabled();
  await o.user.click(within(d().getByRole('group', { name: 'Op welke dag' })).getByRole('button', { name: 'Morgen' }));
  await o.user.click(knop('Toevoegen'));
  expect(o.toevoegen.mock.calls[0][0][0]).toMatchObject({ datum: '2026-10-21', start: '08:00' });
});

it('een boodschap met een dag: één vraag, één item, en de volgende keer zonder vraag', async () => {
  const o = opzet();
  await typ(o, 'luiers halen vanmiddag');
  expect(knop('Toevoegen')).toBeDisabled();
  await o.user.click(knop('Taak voor vandaag'));
  await o.user.click(knop('Toevoegen'));
  expect(o.toevoegen).toHaveBeenCalledTimes(1);
  expect(o.toevoegen.mock.calls[0][0]).toEqual([expect.objectContaining({ soort: 'taak', titel: 'Luiers halen', datum: V })]);
  expect(o.voegBoodschappenToe).not.toHaveBeenCalled();
  o.unmount();
  const p = opzet();
  await typ(p, 'Luiers halen morgen');
  expect(d().getByText('Taak, zoals je eerder koos.')).toBeInTheDocument();
  await p.user.click(knop('Toevoegen'));
  expect(p.toevoegen.mock.calls[0][0][0]).toMatchObject({ soort: 'taak', datum: '2026-10-21' });
});

it('een bijna-naam: het antwoord wordt onthouden en is weer te vergeten', async () => {
  const o = opzet();
  await typ(o, 'schoenen passen met Lyn');
  await o.user.click(knop('Nee'));
  await o.user.click(knop('Toevoegen'));
  o.unmount();
  const p = opzet();
  await typ(p, 'jas passen met Lyn');
  expect(d().queryByRole('group', { name: 'Bedoel je Lynn?' })).not.toBeInTheDocument();
  await p.user.clear(d().getByLabelText('Wat wil je toevoegen?'));
  await p.user.click(knop('Aanpassen'));
  await p.user.click(knop('Eerdere keuzes vergeten'));
  await p.user.click(knop('Terug'));
  await typ(p, 'jas passen met Lyn');
  expect(d().getByRole('group', { name: 'Bedoel je Lynn?' })).toBeInTheDocument();
});

it('een naam wordt pas onthouden na opslaan, en nooit van een privé-afspraak (review PR #170)', async () => {
  const o = opzet();
  await typ(o, 'schoenen passen met Lyn morgen om 15:00 privé');
  await o.user.click(within(d().getByRole('group', { name: 'Bedoel je Lynn?' })).getByRole('button', { name: 'Lynn' }));
  expect(d().queryByRole('group', { name: 'Bedoel je Lynn?' })).not.toBeInTheDocument();   // in dit venster geldt het meteen
  await o.user.click(knop('Toevoegen'));
  expect(o.toevoegen.mock.calls[0][0][0]).toMatchObject({ titel: 'Schoenen passen', wie: [LYNN], zichtbaarheid: 'prive' });
  expect(leesGeheugen(EVA, false).naam).toEqual({});
  o.unmount();
  const p = opzet();
  await typ(p, 'jas passen met Lyn');
  await p.user.click(within(d().getByRole('group', { name: 'Bedoel je Lynn?' })).getByRole('button', { name: 'Lynn' }));
  expect(leesGeheugen(EVA, false).naam).toEqual({});   // weggaan zonder opslaan laat niets achter
  await p.user.click(knop('Toevoegen'));
  expect(leesGeheugen(EVA, false).naam).toEqual({ lyn: LYNN });
});

it('Verjaardagen en meteen Formulier: ook dan elk jaar (review PR #170)', async () => {
  const o = opzet();
  await o.user.click(knop('Verjaardagen'));
  await o.user.click(knop('Formulier'));
  await o.user.type(d().getAllByRole('textbox')[0], 'Verjaardag Oma');
  await o.user.click(d().getByRole('button', { name: /^(Toevoegen|Opslaan|Bewaren)$/ }));
  expect(o.toevoegen.mock.calls[0][0][0]).toMatchObject({ soort: 'afspraak', titel: 'Verjaardag Oma', herhaling: { freq: 'jaarlijks' } });
});

it('een privé-afspraak wordt nooit onthouden', async () => {
  const o = opzet();
  await typ(o, 'verrassing regelen morgen');
  await o.user.click(knop('Aanpassen'));
  await o.user.click(knop('Soort: Taak'));
  await o.user.click(knop('Afspraak'));
  await o.user.click(knop('Gedeeld met het huishouden'));
  await o.user.click(knop('Toevoegen'));
  expect(o.toevoegen.mock.calls[0][0][0]).toMatchObject({ zichtbaarheid: 'prive' });
  expect(leesGeheugen(EVA, false).soort).toEqual({});
});

it('wat er nu staat, gaat voor wat iemand eerder koos', () => {
  const ctx = { vandaag: V, leden: LEDEN, geleerd: { soort: { 'band plakken': 'boodschap' as const }, naam: { lyn: LYNN } } };
  expect(begrijp('band plakken', ctx)).toMatchObject({ soort: 'boodschap', geleerd: true });
  expect(begrijp('band plakken om 15:00', ctx)).toMatchObject({ soort: 'afspraak', geleerd: false });
  expect(begrijp('band plakken', ctx, { soort: 'taak' })).toMatchObject({ soort: 'taak', geleerd: false });
  expect(begrijp('jas passen met Lyn', ctx)).toMatchObject({ titel: 'Jas passen', wie: [LYNN], suggesties: [] });
});

it('een snelactie is een eigen keuze voor de soort, en laat een tijdstip of verjaardag niet vallen (review PR #170)', () => {
  const ctx = { vandaag: V, leden: LEDEN }, via = (tekst: string, soort: 'taak' | 'boodschap' | 'afspraak') => begrijp(tekst, ctx, { soort, viaActie: true });
  expect(via('container morgen om 09:00', 'taak')).toMatchObject({ soort: 'taak', titel: 'Container om 09:00', start: undefined });
  expect(via('kaas halen morgen', 'taak')).toMatchObject({ soort: 'taak', titel: 'Kaas halen' });
  expect(via('kaas halen morgen', 'afspraak')).toMatchObject({ soort: 'afspraak', titel: 'Kaas halen' });
  expect(via('kaas halen', 'boodschap')).toMatchObject({ soort: 'boodschap', boodschappen: ['Kaas'] });
  expect(via('Oma jarig 12 maart', 'afspraak')).toMatchObject({ soort: 'afspraak', herhaling: { freq: 'jaarlijks' } });
});

it('de snelactie Taken laat een herhaling nooit stil vallen: gezegd, en de woorden blijven in de titel (review PR #170)', () => {
  const ctx = { vandaag: V, leden: LEDEN }, via = (tekst: string, soort: 'taak' | 'boodschap' | 'afspraak') => begrijp(tekst, ctx, { soort, viaActie: true });
  for (const [tekst, titel] of [['stofzuigen elke vrijdag', 'Stofzuigen elke vrijdag'], ['planten water om de week', 'Planten water om de week'],
    ['planten water elke dinsdag en donderdag', 'Planten water elke dinsdag en donderdag'], ['stofzuigen elke week tot 1 december', 'Stofzuigen elke week tot 1 december']]) {
    const v = via(tekst, 'taak');
    expect(v).toMatchObject({ soort: 'taak', titel, herhaling: undefined });
    expect(v.meldingen[0]).toMatchObject({ soort: 'herhaling-kan-niet' });
    expect(v.herkend).not.toContain('herhaling');
  }
  expect(via('melk elke week', 'boodschap')).toMatchObject({ soort: 'boodschap', boodschappen: ['Melk elke week'] });
  expect(via('stofzuigen elke vrijdag', 'afspraak')).toMatchObject({ soort: 'afspraak', titel: 'Stofzuigen', herhaling: { freq: 'wekelijks' } });
});

it('een geleerde naam blijft ook staan bij meer mensen op een taak (review PR #170)', () => {
  const ctx = { vandaag: V, leden: LEDEN, geleerd: { soort: {}, naam: { lyn: LYNN } } };
  expect(begrijp('schoenen passen met Lyn en Eva', ctx)).toMatchObject({ soort: 'taak', titel: 'Schoenen passen met Lyn en Eva', wie: [] });
});

it('op het toestel per gezinslid; kapotte opslag telt niet, en afmelden wist alles', () => {
  leerSoort(EVA, 'kaarsen', 'boodschap', true);
  leerNaam(EVA, 'Lyn', LYNN, true);
  bewaarSnelacties(EVA, ['taken'], true);
  expect(leesGeheugen(EVA, true)).toEqual({ soort: { kaarsen: 'boodschap' }, naam: { lyn: LYNN } });
  expect(leesGeheugen(LYNN, true)).toEqual({ soort: {}, naam: {} });
  localStorage.setItem('thuisplanner-geleerd:' + LYNN, '{"soort":{"x":"onzin"},"naam":7}');
  expect(leesGeheugen(LYNN, true)).toEqual({ soort: {}, naam: {} });
  localStorage.setItem('iets-anders', '1');
  vergeetPlus();
  expect(Object.keys(localStorage)).toEqual(['iets-anders']);
  expect(leesSnelacties(EVA, true)).toHaveLength(6);
});
