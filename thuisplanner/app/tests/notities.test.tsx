// Notities (besluit 22, docs/thuisplanner-notities-voorstel.md). Vaste demo-klok: woensdag 21 oktober 2026.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { Ctx, type AppContext } from '../src/lib/context';
import { NieuweNotitieVenster } from '../src/screens/Notities';
import { begrijpNotitie, gekoppeldAan, notitiesAan, samenvatting, sorteerNotities, splitRegels, overnemen, geheugenVoor } from '../src/lib/notitie';
import { naarNotities } from '../src/lib/lokaal/omzetten';
import type { Notitie } from '../src/lib/types';

const V = '2026-10-21';
const naar = (hash: string) => window.history.replaceState(null, '', `/?nu=${V}T10:00${hash}`);
beforeEach(() => { naar('#/notities'); try { localStorage.clear(); } catch { /* geen opslag */ } });

const n = (p: Partial<Notitie>): Notitie => ({ id: 'n', titel: 'N', tekst: '', zichtbaarheid: 'huishouden', eigenaar: 'm', vastgepind: false, gewijzigd: '2026-10-01', ...p });

describe('berekeningen', () => {
  it('meerdere regels: komma\'s en nieuwe regels, niet op "en" en niet binnen een getal', () => {
    expect(splitRegels('kerk, molen\n  bakkerij en brug ;1,5 liter lijm,')).toEqual(['kerk', 'molen', 'bakkerij en brug', '1,5 liter lijm']);
  });
  it('vastgepind eerst, daarna laatst gewijzigd; verwijderd niet', () => {
    const lijst = [n({ id: 'a' }), n({ id: 'b', gewijzigd: '2026-10-05' }), n({ id: 'c', vastgepind: true }), n({ id: 'd', verwijderdOp: '2026-10-02' })];
    expect(sorteerNotities(lijst).map(x => x.id)).toEqual(['c', 'b', 'a']);
  });
  it('tweede regel: stand van de lijst, anders het begin van de tekst; koppelingen per doel', () => {
    expect(samenvatting(n({ tekst: 'eerste\ntweede' }), [])).toBe('eerste');
    expect(samenvatting(n({}), [{ id: 'r', notitieId: 'n', naam: 'x', volgorde: 1, afgevinkt: true }])).toBe('1 van 1 afgevinkt');
    const k = [{ id: 'k', notitieId: 'n', doel: { soort: 'vakantie' as const, id: 'v1' } }];
    expect(gekoppeldAan([n({})], k, { soort: 'vakantie', id: 'v1' })).toHaveLength(1);
    expect(gekoppeldAan([n({})], k, { soort: 'vakantie', id: 'v2' })).toHaveLength(0);
    expect(gekoppeldAan([n({})], k, { soort: 'boodschappen' })).toHaveLength(0);
  });
  it('online: alleen met VITE_NOTITIES; de volgorde volgt ook uit de regels, en pins zijn persoonlijk', () => {
    expect(notitiesAan({})).toBe(true);
    expect(notitiesAan({ lokaal: {} })).toBe(false);
    expect(notitiesAan({ lokaal: { notities: true } })).toBe(true);
    const basis = { household_id: 'h', created_at: '', version: 1, deleted_at: null };
    const r = naarNotities({
      notities: [{ ...basis, id: 'n', title: 'T', body: null, visibility: 'private', owner_member_id: 'm', updated_at: '2026-10-01' }] as never,
      notitieRegels: [{ ...basis, id: 'r', note_id: 'n', name: 'x', position: 1, checked_at: '2026-10-02', updated_at: '2026-10-03' }] as never,
      notitiePins: [{ note_id: 'n', pinned: true }] as never,
    });
    expect(r.notities[0]).toMatchObject({ tekst: '', zichtbaarheid: 'prive', vastgepind: true, gewijzigd: '2026-10-03' });
    expect(r.notitieRegels[0]).toMatchObject({ naam: 'x', afgevinkt: true });
  });
});

describe('de centrale +: alleen op een uitdrukkelijk signaal een notitie', () => {
  it('"notitie …: …" wordt titel en regels', () => {
    expect(begrijpNotitie('notitie kerstdorp: kerk, molen, bakkerij', false)).toEqual({ titel: 'Kerstdorp', regels: ['kerk', 'molen', 'bakkerij'] });
    expect(begrijpNotitie('Notitie: bel de tandarts', false)).toEqual({ titel: 'Bel de tandarts', regels: [] });
  });
  it('gewone zinnen blijven gewone zinnen', () => {
    for (const zin of ['Notitie maken voor school', 'notities: opruimen', 'melk, brood', 'morgen 19:30 eten', 'notitie ouderavond om 19:30', 'kerstdorp: kerk'])
      expect(begrijpNotitie(zin, false), zin).toBeNull();
  });
  it('gekozen (soort of het scherm Notities): de hele zin is de titel; met dubbele punt komen er regels', () => {
    expect(begrijpNotitie('cadeaus', true)).toEqual({ titel: 'Cadeaus', regels: [] });
    expect(begrijpNotitie('bouwmarkt: verf, kwast', true)).toEqual({ titel: 'Bouwmarkt', regels: ['verf', 'kwast'] });
    expect(begrijpNotitie('eten om 19:30', true)).toEqual({ titel: 'Eten om 19:30', regels: [] });
  });
});

describe('schermen (demo)', () => {
  const user = () => userEvent.setup();

  it('lijst: vastgepind en overig; een privénotitie heeft een slotje in haar naam', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Notities', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Kerstdorpactie, 2 van 4 afgevinkt, Openen/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cadeau-ideeën, .*alleen voor jou/ })).toBeInTheDocument();
  });

  it('nieuwe notitie: standaard gedeeld, met de waarschuwing; regels toevoegen, dubbel vragen, afvinken', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Nieuwe notitie' }));
    const venster = screen.getByRole('dialog', { name: 'Nieuwe notitie' });
    expect(within(venster).getByRole('button', { name: 'Huishouden' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(venster).getByText(/geen wachtwoorden/)).toBeInTheDocument();
    await u.type(within(venster).getByLabelText('Titel'), 'Bouwmarkt');
    await u.click(within(venster).getByRole('button', { name: 'Notitie maken' }));
    expect(screen.getByLabelText('Titel')).toHaveValue('Bouwmarkt');
    const invoer = screen.getByRole('textbox', { name: 'Regel toevoegen' });
    await u.type(invoer, 'verf, kwast{Enter}');
    expect(screen.getByRole('button', { name: 'verf afvinken' })).toBeInTheDocument();
    await u.type(invoer, 'Verf{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('staat er al');
    await u.click(screen.getByRole('button', { name: 'Niet' }));
    await u.click(screen.getByRole('button', { name: 'kwast afvinken' }));
    expect(screen.queryByRole('button', { name: 'kwast afvinken' })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Afgevinkt \(1\)/ }));
    expect(screen.getByRole('button', { name: 'kwast weer openzetten' })).toBeInTheDocument();
  });

  it('verwijderen, ongedaan maken en terugzetten', async () => {
    const u = user();
    naar('#/notities/n-kerstdorp');
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Meer over deze notitie' }));
    await u.click(screen.getByRole('button', { name: 'Notitie verwijderen' }));
    expect(screen.queryByRole('button', { name: /^Kerstdorpactie, / })).toBeNull();
    await u.click(screen.getByRole('button', { name: /Onlangs verwijderd \(1\)/ }));
    await u.click(screen.getByRole('button', { name: 'Kerstdorpactie terugzetten' }));
    expect(screen.getByRole('button', { name: /^Kerstdorpactie, / })).toBeInTheDocument();
  });

  it('Boodschappen toont de gekoppelde notitie, en geen boodschap erbij', () => {
    naar('#/boodschappen');
    render(<App />);
    expect(screen.getByRole('button', { name: 'Kerstdorpactie · 2 open' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alle notities' })).toBeInTheDocument();
    expect(screen.queryByText('Molen')).toBeNull();
  });

  it('de + op het scherm Notities maakt een notitie met regels, privé als je dat kiest', async () => {
    const u = user();
    render(<App />);
    await u.click(screen.getByRole('button', { name: 'Toevoegen' }));
    const venster = screen.getByRole('dialog', { name: 'Iets toevoegen' });
    await u.type(within(venster).getByLabelText('Wat wil je toevoegen?'), 'tuin: aarde, zaad');
    await u.click(within(venster).getByRole('button', { name: 'Gedeeld met het huishouden' }));
    await u.click(within(venster).getByRole('button', { name: 'Toevoegen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /^Tuin, 0 van 2 afgevinkt, alleen voor jou/ })).toBeInTheDocument();
  });
});

describe('overnemen van de serverstand', () => {
  const concept = { titel: 'Lijst', tekst: 'mijn tekst', zichtbaarheid: 'huishouden' as const };
  it('neemt een nieuwere versie over, en dezelfde versie met andere inhoud', () => {
    expect(overnemen(concept, 2, { ...concept, tekst: 'van de ander', versie: 3 })).toBe(true);
    expect(overnemen(concept, 3, { ...concept, tekst: 'van de ander', versie: 3 })).toBe(true);
  });
  it('negeert een oudere versie en een gelijke stand', () => {
    expect(overnemen(concept, 3, { ...concept, tekst: 'oud', versie: 2 })).toBe(false);
    expect(overnemen(concept, 3, { ...concept, tekst: 'mijn tekst ', versie: 3 })).toBe(false);
  });
});

describe('geheugen voor niet-opgeslagen invoer', () => {
  it('blijft bij hetzelfde lid en is leeg bij een ander lid of huishouden (geen privénotitie voor een volgend account)', () => {
    const a = geheugenVoor(null, 'lid-eva');
    a.concepten.set('n1', { concept: { titel: 'Cadeau', tekst: 'geheim', zichtbaarheid: 'prive' }, versie: 2, status: 'fout' });
    a.regels.set('n1', 'zaad');
    expect(geheugenVoor(a, 'lid-eva')).toBe(a);
    const ander = geheugenVoor(a, 'lid-thomas');
    expect(ander).not.toBe(a);
    expect(ander.concepten.size).toBe(0);
    expect(ander.regels.size).toBe(0);
  });
});

describe('nieuwe notitie op een trage verbinding', () => {
  it('dubbel tikken bewaart één keer, en een antwoord na het sluiten opent of sluit niets meer', async () => {
    let antwoord!: (id: string) => void;
    const notitieToevoegen = vi.fn(() => new Promise<string>(r => { antwoord = r; }));
    const sluit = vi.fn(), openNotitie = vi.fn();
    const ctx = { notitieToevoegen, openNotitie, meld: vi.fn(), staat: { melding: null } } as unknown as AppContext;
    const { unmount } = render(<Ctx.Provider value={ctx}><NieuweNotitieVenster sluit={sluit} /></Ctx.Provider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Titel'), 'Klusjes');
    await user.dblClick(screen.getByRole('button', { name: 'Notitie maken' }));
    expect(notitieToevoegen).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => { antwoord('n9'); });
    expect(sluit).not.toHaveBeenCalled();
    expect(openNotitie).not.toHaveBeenCalled();
  });
});
