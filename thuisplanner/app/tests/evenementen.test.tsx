// Evenementen V1 (docs/thuisplanner-evenementen.md): een evenement met afvinklijsten, gedeeld binnen het huishouden.
// Afvinken is direct (geen venster); de voortgang per lijst en voor het hele evenement loopt mee; het evenement staat in
// de Agenda, de items niet (en ook niet in het Overzicht); online alleen met de schakelaar VITE_EVENEMENTEN.
// Vaste demo-klok: woensdag 21 oktober 2026; het (fictieve) voorbeeld "Verjaardag Daan" valt over 9 dagen (vrijdag 30 oktober).
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { EvenementItemVenster, EvenementVenster, LijstVenster } from '../src/components/EvenementVensters';
import { Ctx, type AppContext } from '../src/lib/context';
import { beginStaat, reducer } from '../src/lib/store';
import {
  aftelTekst, deadlineTekst, evenementenAan, evenementenOp, evenementSchermVoor, itemsVan, lijstenVan, telItems, verdeelEvenementen, voortgangEvenement,
} from '../src/lib/evenement';
import { naarEvenement, naarEvenementItem, naarEvenementLijst, naarEvenementVelden } from '../src/lib/lokaal/omzetten';
import { appConfig } from '../src/lib/lokaal/sessie';
import { ItemInvoer, ItemRij } from '../src/screens/Evenementen';
import type { Evenement, EvenementItem, EvenementLijst } from '../src/lib/types';

const V = '2026-10-21';
const naar = (hash: string) => window.history.replaceState(null, '', `/?nu=${V}T10:00${hash}`);
beforeEach(() => { naar('#/evenementen'); try { localStorage.clear(); } catch { /* geen opslag */ } });

const ev = (e: Partial<Evenement> = {}): Evenement => ({ id: 'e1', naam: 'Feest', datum: '2026-12-20', ...e });
const lijst = (l: Partial<EvenementLijst> = {}): EvenementLijst => ({ id: 'l1', evenementId: 'e1', naam: 'Lijst', deadline: null, volgorde: 1, ...l });
const item = (i: Partial<EvenementItem> = {}): EvenementItem => ({ id: 'i1', evenementId: 'e1', lijstId: 'l1', naam: 'Item', klaar: false, ...i });

describe('berekeningen', () => {
  it('voortgang per lijst en voor het hele evenement; nooit opgeslagen', () => {
    const lijsten = [lijst(), lijst({ id: 'l2', volgorde: 2 }), lijst({ id: 'lx', evenementId: 'e2' })];
    const items = [item({ klaar: true }), item({ id: 'i2' }), item({ id: 'i3', lijstId: 'l2', klaar: true }), item({ id: 'i4', lijstId: 'lx', evenementId: 'e2', klaar: true })];
    expect(telItems(itemsVan(items, 'l1'))).toEqual({ klaar: 1, totaal: 2 });
    expect(telItems(itemsVan(items, 'l2'))).toEqual({ klaar: 1, totaal: 1 });
    expect(voortgangEvenement(ev(), lijsten, items)).toEqual({ klaar: 2, totaal: 3 });
    expect(telItems([])).toEqual({ klaar: 0, totaal: 0 });
  });

  it('lijsten op volgorde; actief op datum, gearchiveerd apart', () => {
    expect(lijstenVan([lijst({ id: 'b', volgorde: 2 }), lijst({ id: 'a', volgorde: 1 })], 'e1').map(l => l.id)).toEqual(['a', 'b']);
    const { actief, archief } = verdeelEvenementen([ev({ id: 'laat', datum: '2027-01-01' }), ev({ id: 'oud', gearchiveerdOp: V }), ev({ id: 'vroeg', datum: '2026-11-01' })]);
    expect(actief.map(e => e.id)).toEqual(['vroeg', 'laat']);
    expect(archief.map(e => e.id)).toEqual(['oud']);
  });

  it('aftellen en deadlines in gewone woorden; te laat alleen met open items', () => {
    expect(aftelTekst(V, V)).toBe('Vandaag');
    expect(aftelTekst('2026-10-22', V)).toBe('Morgen');
    expect(aftelTekst('2026-10-30', V)).toBe('Over 9 dagen');
    expect(aftelTekst('2026-10-18', V)).toBe('3 dagen geleden');
    expect(deadlineTekst(lijst(), { klaar: 0, totaal: 1 }, V)).toBeNull();
    expect(deadlineTekst(lijst({ deadline: '2026-10-22' }), { klaar: 0, totaal: 1 }, V)).toEqual({ tekst: 'Uiterlijk morgen', teLaat: false });
    expect(deadlineTekst(lijst({ deadline: '2026-10-20' }), { klaar: 0, totaal: 1 }, V)?.teLaat).toBe(true);
    expect(deadlineTekst(lijst({ deadline: '2026-10-20' }), { klaar: 1, totaal: 1 }, V)?.teLaat).toBe(false);
  });

  it('in de Agenda alleen actieve evenementen op hun eigen dag', () => {
    const lijstje = [ev({ id: 'a', datum: V }), ev({ id: 'b', datum: V, gearchiveerdOp: V }), ev({ id: 'c', datum: '2026-10-22' })];
    expect(evenementenOp(lijstje, V).map(e => e.id)).toEqual(['a']);
  });
});

describe('demo en echt: Evenementen in de demo altijd, online alleen met de schakelaar (VITE_EVENEMENTEN)', () => {
  it('zonder Evenementen bestaat het scherm niet: terug naar Vandaag', () => {
    expect(evenementenAan({})).toBe(true);
    expect(evenementenAan({ lokaal: {} })).toBe(false);
    expect(evenementenAan({ lokaal: { evenementen: true } })).toBe(true);
    expect(evenementSchermVoor('evenementen', false)).toBe('vandaag');
    expect(evenementSchermVoor('evenementen', true)).toBe('evenementen');
    expect(evenementSchermVoor('agenda', false)).toBe('agenda');
  });

  it('de schakelaar staat standaard uit, ook online', () => {
    const basis = { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'publiek' };
    expect(appConfig(basis)?.evenementen).toBe(false);
    expect(appConfig({ ...basis, VITE_EVENEMENTEN: 'aan' })?.evenementen).toBe(true);
  });

  it('omzetten van en naar de rijen van de server', () => {
    expect(naarEvenement({ id: 'e1', name: 'Feest', occasion_date: '2026-12-20', description: null, archived_on: null, version: 3 }))
      .toEqual({ id: 'e1', naam: 'Feest', datum: '2026-12-20', gearchiveerdOp: null, versie: 3, sync: undefined });
    expect(naarEvenement({ id: 'e1', name: 'Feest', occasion_date: '2026-12-20', description: 'Thuis', archived_on: V, version: 1, wachtend: true }))
      .toMatchObject({ omschrijving: 'Thuis', gearchiveerdOp: V, sync: 'wachtend' });
    expect(naarEvenementVelden({ naam: 'Feest', datum: '2026-12-20', omschrijving: '  ' })).toEqual({ name: 'Feest', occasion_date: '2026-12-20', description: null });
    expect(naarEvenementLijst({ id: 'l1', occasion_id: 'e1', name: 'Boodschappen', due_date: '2026-12-18', position: 2, version: 1 }))
      .toEqual({ id: 'l1', evenementId: 'e1', naam: 'Boodschappen', deadline: '2026-12-18', volgorde: 2, versie: 1, sync: undefined });
    expect(naarEvenementItem({ id: 'i1', occasion_id: 'e1', list_id: 'l1', name: 'Chips', done_at: '2026-12-11T10:00:00Z', done_by_member_id: 'm1', version: 2 }))
      .toEqual({ id: 'i1', evenementId: 'e1', lijstId: 'l1', naam: 'Chips', klaar: true, klaarDoor: 'm1', versie: 2, sync: undefined });
  });
});

describe('de staat (demo)', () => {
  it('het voorbeeld: één evenement met twee lijsten en vijf items, fictief', () => {
    const s = beginStaat(V);
    expect(s.evenementen.map(e => e.naam)).toEqual(['Verjaardag Daan']);
    expect(s.evenementLijsten).toHaveLength(2);
    expect(voortgangEvenement(s.evenementen[0], s.evenementLijsten, s.evenementItems)).toEqual({ klaar: 1, totaal: 5 });
  });

  it('afvinken en heropenen legt vast wie het deed', () => {
    let s = reducer(beginStaat(V), { type: 'evenementItemAfvinken', id: 'evi-2', door: 'm-thomas' });
    expect(s.evenementItems.find(i => i.id === 'evi-2')).toMatchObject({ klaar: true, klaarDoor: 'm-thomas' });
    s = reducer(s, { type: 'evenementItemAfvinken', id: 'evi-2', door: 'm-thomas' });
    expect(s.evenementItems.find(i => i.id === 'evi-2')).toMatchObject({ klaar: false, klaarDoor: null });
  });

  it('verwijderen neemt lijsten en items mee; ongedaan maken zet alles terug', () => {
    const begin = beginStaat(V);
    let s = reducer(begin, { type: 'evenementVerwijderen', id: 'ev-daan', melding: 'weg' });
    expect(s.evenementen).toEqual([]);
    expect(s.evenementLijsten).toEqual([]);
    expect(s.evenementItems).toEqual([]);
    s = reducer(s, { type: 'ongedaan' });
    expect(s.evenementen).toEqual(begin.evenementen);
    expect(s.evenementItems).toEqual(begin.evenementItems);
  });

  it('de items zijn geen taken: het Overzicht en de taken blijven zoals ze waren', () => {
    const s = beginStaat(V);
    const namen = s.evenementItems.map(i => i.naam);
    expect(s.items.some(i => i.soort !== 'afspraak' && namen.includes(i.soort === 'taak' ? i.titel : i.naam))).toBe(false);
  });
});

describe('in de app', () => {
  it('via Meer naar het overzicht, met datum, aftellen en voortgang; Meer blijft gemarkeerd', async () => {
    naar('#/meer');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Evenementen: Verjaardag Daan' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Evenementen' })).toBeInTheDocument();
    const kaart = screen.getByRole('button', { name: /^Verjaardag Daan, Vrijdag 30 oktober · Over 9 dagen, 1 van 5 klaar/ });
    expect(within(kaart).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByRole('link', { name: 'Meer' })).toHaveAttribute('aria-current', 'page');
  });

  it('afvinken is één tik, zonder venster; de voortgang per lijst en in totaal loopt mee; heropenen kan ook', async () => {
    naar('#/evenementen/ev-daan');
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Verjaardag Daan' })).toBeInTheDocument();
    expect(screen.getByText('Uiterlijk woensdag 28 oktober')).toBeInTheDocument();
    const traktatie = screen.getByRole('region', { name: 'Traktatie school' });
    expect(within(traktatie).getByText('1 van 3')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Bekertjes kopen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Bekertjes kopen' })).toHaveAttribute('aria-checked', 'true');
    expect(within(traktatie).getByText('2 van 3')).toBeInTheDocument();
    expect(screen.getByText('2 van 5 klaar')).toBeInTheDocument();
    // Wie het afvinkte staat erbij (in de demo ben jij Eva).
    expect(within(screen.getByRole('checkbox', { name: 'Bekertjes kopen' }).closest('li')!).getByText('Eva')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Bekertjes kopen' }));
    expect(screen.getByRole('checkbox', { name: 'Bekertjes kopen' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('1 van 5 klaar')).toBeInTheDocument();
  });

  it('een evenement maken (naam en datum nodig), een lijst met deadline, en meteen items toevoegen', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Nieuw evenement' }));
    const v = screen.getByRole('dialog', { name: 'Nieuw evenement' });
    await user.click(within(v).getByRole('button', { name: 'Evenement maken' }));
    expect(within(v).getByRole('alert')).toHaveTextContent('naam');
    await user.type(within(v).getByLabelText('Naam'), 'Sinterklaas');
    await user.click(within(v).getByRole('button', { name: 'Evenement maken' }));
    expect(within(v).getByRole('alert')).toHaveTextContent('datum');
    await user.type(within(v).getByLabelText('Datum'), '2026-12-05');
    await user.click(within(v).getByRole('button', { name: 'Evenement maken' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Sinterklaas' })).toBeInTheDocument();
    expect(screen.getByText(/Nog geen lijsten/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lijst toevoegen' }));
    const lv = screen.getByRole('dialog', { name: 'Nieuwe lijst' });
    await user.type(within(lv).getByLabelText('Naam'), 'Cadeaus');
    await user.type(within(lv).getByLabelText(/^Deadline/), '2026-12-01');
    await user.click(within(lv).getByRole('button', { name: 'Lijst toevoegen' }));
    const cadeaus = screen.getByRole('region', { name: 'Cadeaus' });
    expect(within(cadeaus).getByText('Uiterlijk dinsdag 1 december')).toBeInTheDocument();

    const veld = within(cadeaus).getByLabelText('Item toevoegen aan Cadeaus');
    await user.type(veld, 'Boek kopen{Enter}');
    await user.type(veld, 'Inpakpapier{Enter}');
    expect(veld).toHaveValue('');
    expect(within(cadeaus).getByText('0 van 2')).toBeInTheDocument();
  });

  it('een item hernoemen en verwijderen (met ongedaan maken)', async () => {
    naar('#/evenementen/ev-daan');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Bekertjes kopen aanpassen' }));
    const v = screen.getByRole('dialog', { name: 'Item aanpassen' });
    await user.clear(within(v).getByLabelText('Naam'));
    await user.type(within(v).getByLabelText('Naam'), 'Roze bekertjes kopen');
    await user.click(within(v).getByRole('button', { name: 'Opslaan' }));
    expect(screen.getByRole('checkbox', { name: 'Roze bekertjes kopen' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Roze bekertjes kopen aanpassen' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Item aanpassen' })).getByRole('button', { name: 'Item verwijderen' }));
    expect(screen.queryByRole('checkbox', { name: 'Roze bekertjes kopen' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ongedaan maken' }));
    expect(screen.getByRole('checkbox', { name: 'Roze bekertjes kopen' })).toBeInTheDocument();
  });

  it('archiveren: weg uit het overzicht en de Agenda, terug te halen', async () => {
    naar('#/evenementen/ev-daan');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Verjaardag Daan aanpassen' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Evenement aanpassen' })).getByRole('button', { name: 'Archiveren' }));
    expect(screen.getByText('Dit evenement is gearchiveerd.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Item toevoegen aan Traktatie school')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Evenementen' }));
    expect(screen.queryByRole('button', { name: /^Verjaardag Daan, / })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Gearchiveerd/ }));
    await user.click(screen.getByRole('button', { name: /^Verjaardag Daan, / }));
    await user.click(screen.getByRole('button', { name: 'Weer actief maken' }));
    expect(screen.queryByText('Dit evenement is gearchiveerd.')).not.toBeInTheDocument();
  });

  it('verwijderen vraagt eerst, en is direct ongedaan te maken', async () => {
    naar('#/evenementen/ev-daan');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Verjaardag Daan aanpassen' }));
    const v = screen.getByRole('dialog', { name: 'Evenement aanpassen' });
    await user.click(within(v).getByRole('button', { name: 'Evenement verwijderen' }));
    expect(within(v).getByText(/De 2 lijsten gaan mee/)).toBeInTheDocument();
    await user.click(within(v).getByRole('button', { name: 'Ja, verwijderen' }));
    expect(screen.getByText('Nog geen evenementen.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ongedaan maken' }));
    expect(screen.getByRole('button', { name: /^Verjaardag Daan, / })).toBeInTheDocument();
  });

  it('de Agenda: het evenement op zijn dag (tik opent het), de items niet', async () => {
    naar('#/agenda');
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('tab', { name: 'Week' }));
    await user.click(screen.getByRole('button', { name: 'Volgende week' }));
    const vrijdag = screen.getByRole('region', { name: /vrijdag 30 oktober/ });
    expect(within(vrijdag).getByRole('button', { name: 'Evenement Verjaardag Daan. Openen' })).toBeInTheDocument();
    expect(screen.queryByText('Bekertjes kopen')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Taken' }));
    expect(screen.queryByText('Bekertjes kopen')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Week' }));
    await user.click(within(screen.getByRole('region', { name: /vrijdag 30 oktober/ })).getByRole('button', { name: 'Evenement Verjaardag Daan. Openen' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Verjaardag Daan' })).toBeInTheDocument();
  });

  it('het Overzicht blijft schoon: geen evenementitems', () => {
    naar('#/vandaag');
    render(<App />);
    for (const n of ['Bekertjes kopen', 'Traktatie maken', 'Slingers ophangen', 'Ballonnen opblazen']) expect(screen.queryByText(n)).not.toBeInTheDocument();
  });
});

describe('vensters: mislukt opslaan houdt het venster open met je invoer (review PR #103)', () => {
  const leden = [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'red', heeftAccount: true }];
  const ctx = (extra: Record<string, unknown>) => ({
    staat: { items: [], evenementen: [ev({ versie: 2 })], evenementLijsten: [lijst({ versie: 1 })], evenementItems: [item({ versie: 1 })], melding: null },
    huishouden: { naam: 'Gezin', ik: 'm-eva', leden }, vandaag: V, lid: (id: string) => leden.find(l => l.id === id), meld: vi.fn(), openEvenement: vi.fn(), ...extra,
  }) as unknown as AppContext;
  const dlg = () => within(screen.getByRole('dialog'));

  it('evenement aanpassen: fout → open, met melding en invoer; daarna ok → dicht', async () => {
    const evenementBijwerken = vi.fn().mockResolvedValueOnce('fout').mockResolvedValueOnce('ok');
    const sluit = vi.fn();
    render(<Ctx.Provider value={ctx({ evenementBijwerken })}><EvenementVenster bestaand={ev({ versie: 2 })} sluit={sluit} /></Ctx.Provider>);
    const user = userEvent.setup();
    await user.clear(dlg().getByLabelText('Naam'));
    await user.type(dlg().getByLabelText('Naam'), 'Groot feest');
    await user.click(dlg().getByRole('button', { name: 'Opslaan' }));
    expect(sluit).not.toHaveBeenCalled();
    expect(dlg().getByRole('alert')).toHaveTextContent('Opslaan lukte niet');
    expect(dlg().getByLabelText('Naam')).toHaveValue('Groot feest');
    await user.click(dlg().getByRole('button', { name: 'Opslaan' }));
    expect(sluit).toHaveBeenCalled();
  });

  it('dubbel tikken bewaart één keer, en een antwoord na het sluiten opent of sluit niets meer', async () => {
    let antwoord!: (id: string) => void;
    const evenementToevoegen = vi.fn(() => new Promise<string>(r => { antwoord = r; }));
    const sluit = vi.fn(), openEvenement = vi.fn();
    const { unmount } = render(<Ctx.Provider value={ctx({ evenementToevoegen, openEvenement })}><EvenementVenster sluit={sluit} /></Ctx.Provider>);
    const user = userEvent.setup();
    await user.type(dlg().getByLabelText('Naam'), 'Feest');
    await user.type(dlg().getByLabelText('Datum'), '2026-12-20');
    await user.dblClick(dlg().getByRole('button', { name: 'Evenement maken' }));
    expect(evenementToevoegen).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { antwoord('e9'); });
    expect(sluit).not.toHaveBeenCalled();
    expect(openEvenement).not.toHaveBeenCalled();
  });

  it('nieuw evenement: mislukt toevoegen → open; nieuwe lijst en item hernoemen idem', async () => {
    const user = userEvent.setup();
    const sluit = vi.fn();
    const { unmount } = render(<Ctx.Provider value={ctx({ evenementToevoegen: vi.fn().mockResolvedValue(null) })}><EvenementVenster sluit={sluit} /></Ctx.Provider>);
    await user.type(dlg().getByLabelText('Naam'), 'Feest');
    await user.type(dlg().getByLabelText('Datum'), '2026-12-20');
    await user.click(dlg().getByRole('button', { name: 'Evenement maken' }));
    expect(sluit).not.toHaveBeenCalled();
    expect(dlg().getByRole('alert')).toHaveTextContent('Opslaan lukte niet');
    unmount();
    const { unmount: weg2 } = render(<Ctx.Provider value={ctx({ evenementLijstToevoegen: vi.fn().mockResolvedValue(null) })}><LijstVenster evenementId="e1" sluit={sluit} /></Ctx.Provider>);
    await user.type(dlg().getByLabelText('Naam'), 'Cadeaus');
    await user.click(dlg().getByRole('button', { name: 'Lijst toevoegen' }));
    expect(sluit).not.toHaveBeenCalled();
    expect(dlg().getByLabelText('Naam')).toHaveValue('Cadeaus');
    weg2();
    render(<Ctx.Provider value={ctx({ evenementItemHernoemen: vi.fn().mockResolvedValue('fout') })}><EvenementItemVenster item={item({ versie: 1 })} sluit={sluit} /></Ctx.Provider>);
    await user.clear(dlg().getByLabelText('Naam'));
    await user.type(dlg().getByLabelText('Naam'), 'Ander item');
    await user.click(dlg().getByRole('button', { name: 'Opslaan' }));
    expect(sluit).not.toHaveBeenCalled();
    expect(dlg().getByRole('alert')).toHaveTextContent('Opslaan lukte niet');
  });
});

describe('items: tweede review PR #103', () => {
  const leden = [{ id: 'm-eva', naam: 'Eva', soort: 'volwassene', kleur: 'red', heeftAccount: true }];
  const ctx = (extra: Record<string, unknown>) => ({
    staat: { items: [], evenementen: [ev()], evenementLijsten: [lijst()], evenementItems: [item()], melding: null },
    huishouden: { naam: 'Gezin', ik: 'm-eva', leden }, vandaag: V, lid: (id: string) => leden.find(l => l.id === id), meld: vi.fn(), ...extra,
  }) as unknown as AppContext;

  it('mislukt toevoegen: de tekst gaat niet verloren, ook niet als je intussen verder typte; opnieuw proberen kan', async () => {
    let antwoord!: (u: string) => void;
    const evenementItemToevoegen = vi.fn().mockReturnValueOnce(new Promise(r => { antwoord = r; })).mockResolvedValue('ok');
    render(<Ctx.Provider value={ctx({ evenementItemToevoegen })}><ItemInvoer l={lijst()} /></Ctx.Provider>);
    const user = userEvent.setup();
    const veld = screen.getByLabelText('Item toevoegen aan Lijst');
    await user.type(veld, 'Slingers{Enter}');
    expect(evenementItemToevoegen).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }), 'Slingers');
    await user.type(veld, 'Ballon');
    await act(async () => { antwoord('fout'); });
    expect(veld).toHaveValue('Ballon');
    expect(screen.getByRole('alert')).toHaveTextContent('Niet opgeslagen: Slingers');
    await user.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(evenementItemToevoegen).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'l1' }), 'Slingers');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(veld).toHaveValue('Ballon');
  });

  it('afvinken kan niet zolang het item nog synchroniseert (geen inhaalrace tussen afvinken en heropenen)', async () => {
    const evenementItemAfvinken = vi.fn();
    const { rerender } = render(<Ctx.Provider value={ctx({ evenementItemAfvinken })}><ul><ItemRij i={item({ klaar: true, sync: 'wachtend' })} openen={vi.fn()} /></ul></Ctx.Provider>);
    expect(screen.getByRole('checkbox', { name: 'Item' })).toBeDisabled();
    rerender(<Ctx.Provider value={ctx({ evenementItemAfvinken })}><ul><ItemRij i={item({ klaar: true })} openen={vi.fn()} /></ul></Ctx.Provider>);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Item' }));
    expect(evenementItemAfvinken).toHaveBeenCalledTimes(1);
  });
});
