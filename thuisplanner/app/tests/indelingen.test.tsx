// De indelingen van het Overzicht (UX-upgrade 2027, fase 2): dezelfde gegevens, dezelfde regels, een andere opbouw.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { aankomendeDag, bijzondereDagen, ietsGepland, overTijd, takenBuiten, vandaagPerLid, weekVan } from '../src/lib/overzicht';
import { Begin } from '../src/screens/overzicht/delen';
import type { Overzicht } from '../src/screens/overzicht/gegevens';
import type { Afspraak, Item, Lid, Taak } from '../src/lib/types';

const V = '2026-10-10';   // een zaterdag
const afspraak = (id: string, d: Partial<Afspraak> = {}): Afspraak => ({ id, soort: 'afspraak', titel: id, datum: V, wie: [], eigenaar: 'eva', zichtbaarheid: 'huishouden', ...d });
const taak = (id: string, d: Partial<Taak> = {}): Taak => ({ id, soort: 'taak', titel: id, datum: V, voor: null, klaar: false, ...d });
const leden: Lid[] = ['eva', 'tom'].map(id => ({ id, naam: id, soort: 'volwassene', kleur: 'red', heeftAccount: true }));

describe('rekenregels', () => {
  it('per gezinslid: wat nog komt, met te late taken; de rest en een oud-lid staan bij Samen', () => {
    const items: Item[] = [
      afspraak('voorbij', { start: '09:00', wie: ['eva'] }), afspraak('beiden', { start: '13:00', wie: ['eva', 'tom'] }),
      afspraak('gezin', { start: '18:00' }), afspraak('oud', { start: '19:00', wie: ['weg'] }),
      taak('laat', { datum: '2026-10-08', voor: 'tom', ookVoor: ['eva'] }), taak('klaar', { klaar: true, voor: 'tom' }), taak('later', { datum: '2026-10-12', voor: 'tom' }),
    ];
    const uit = vandaagPerLid(items, V, '11:00', leden).map(l => [l.lid?.id ?? null, l.afspraken.map(a => a.id), l.taken.map(t => t.id)]);
    expect(uit).toEqual([['eva', ['beiden'], ['laat']], ['tom', ['beiden'], ['laat']], [null, ['gezin', 'oud'], []]]);
  });
  it('bijzondere dag: elk jaar of zo genoemd, de hele dag, vandaag, en nooit de privé-afspraak van een ander', () => {
    const items: Item[] = [
      afspraak('Oma jarig'), afspraak('Trouwdag', { datum: '2020-10-10', herhaling: { freq: 'jaarlijks' } }), afspraak('Studiedag'),
      afspraak('Verjaardag Noor', { start: '14:00' }), afspraak('Opa jarig', { datum: '2026-10-11' }),
      afspraak('geheim', { titel: undefined, eigenaar: 'tom', zichtbaarheid: 'prive', herhaling: { freq: 'jaarlijks' } }),
    ];
    expect(bijzondereDagen(items, V, 'eva').map(a => a.titel)).toEqual(['Oma jarig', 'Trouwdag']);
  });
  it('aankomend: de eerstvolgende bijzondere dag na vandaag, hoogstens twee weken vooruit, nooit "Bezet" van een ander', () => {
    const items: Item[] = [
      afspraak('Oma jarig'), afspraak('Opa jarig', { datum: '2026-10-24' }), afspraak('Trouwdag', { datum: '2020-10-20', herhaling: { freq: 'jaarlijks' } }),
      afspraak('geheim', { titel: undefined, datum: '2026-10-12', eigenaar: 'tom', zichtbaarheid: 'prive', herhaling: { freq: 'jaarlijks' } }),
    ];
    expect(aankomendeDag(items, V, 'eva')).toMatchObject({ datum: '2026-10-20', dagen: 10, afspraak: { titel: 'Trouwdag' } });
    expect(aankomendeDag([items[0], items[1]], V, 'eva')).toMatchObject({ dagen: 14 });
    expect(aankomendeDag([afspraak('Opa jarig', { datum: '2026-10-25' })], V, 'eva')).toBeUndefined();
  });
  it('hoe lang het nog duurt, in gewone woorden', () => {
    expect(['11:25', '12:20', '13:00', '14:20', '11:20', '10:00'].map(t => overTijd('11:20', t))).toEqual(['over 5 min', 'over 1 uur', 'over 1 u 40', 'over 3 uur', '', '']);
  });
  it('een leeg huishouden krijgt een begin met drie knoppen; is er iets, dan niet', async () => {
    const openToevoegen = vi.fn(), o = (niets: boolean) => ({ niets, app: { openToevoegen } }) as unknown as Overzicht;
    const { rerender } = render(<Begin o={o(false)} />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    rerender(<Begin o={o(true)} />);
    for (const n of ['Afspraak', 'Taak', 'Boodschap']) await userEvent.click(screen.getByRole('button', { name: n }));
    expect(openToevoegen.mock.calls).toEqual([['afspraak'], ['taak'], ['boodschap']]);
  });
  it('leeg is pas leeg: ook een hele dag morgen, een reeks of een taak zonder datum telt (review PR #161)', () => {
    expect(ietsGepland([afspraak('Studiedag', { datum: '2026-10-11' })], V)).toBe(true);
    expect(ietsGepland([afspraak('Gym', { datum: '2026-01-05', herhaling: { freq: 'wekelijks' } })], V)).toBe(true);
    expect(ietsGepland([taak('ooit', { datum: null })], V)).toBe(true);
    expect(ietsGepland([], V)).toBe(false);
    expect(ietsGepland([afspraak('lang geleden', { datum: '2026-05-01' }), taak('oud', { klaar: true, klaarOp: '2026-05-01' })], V)).toBe(false);
  });
  it('de telregel telt elke open taak die niet in beeld staat, ook die van maandag op een zaterdag', () => {
    const items: Item[] = [taak('laat', { datum: '2026-10-08' }), taak('nu'), taak('zondag', { datum: '2026-10-11' }), taak('maandag', { datum: '2026-10-12' }), taak('ooit', { datum: null }), taak('ver', { datum: '2026-11-20' })];
    const week = (n: number) => takenBuiten(items, V, weekVan(items, V, n).map(d => d.datum));
    expect(week(0)).toEqual({ 'te-laat': 0, vandaag: 0, week: 1, 'zonder-datum': 1, later: 1 });
    // Bladeren naar volgende week: dan staan te laat, vandaag en zondag niet meer in beeld.
    expect(week(1)).toEqual({ 'te-laat': 1, vandaag: 1, week: 1, 'zonder-datum': 1, later: 1 });
    // Terugbladeren: wat te laat is, staat niet op de eigen dag, dus het telt mee.
    expect(takenBuiten([taak('oud', { datum: '2026-10-01' })], V, weekVan([], V, -1).map(d => d.datum))['te-laat']).toBe(1);
  });
  it('de week loopt van maandag tot en met zondag, ook als je bladert', () => {
    const grenzen = (n: number) => { const w = weekVan([], V, n); return [w[0].datum, w[6].datum]; };
    expect(grenzen(0)).toEqual(['2026-10-05', '2026-10-11']);
    expect(grenzen(1)).toEqual(['2026-10-12', '2026-10-18']);
    expect(grenzen(-1)).toEqual(['2026-09-28', '2026-10-04']);
  });
});

describe('in de app', () => {
  const NIEUW = ['Gezinshub', 'Dagritme', 'Weekplanner', 'Volgende actie', 'Tegels'];
  beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/vandaag'); });
  const start = () => { const user = userEvent.setup(); render(<App />); return user; };
  const knop = () => screen.getByRole('button', { name: /^Weergave: / });
  const main = () => within(screen.getByRole('main'));
  async function kies(user: ReturnType<typeof userEvent.setup>, groep: string, naam: string) {
    await user.click(knop());
    const menu = within(screen.getByRole('dialog', { name: 'Weergave' }));
    await user.click(within(menu.getByRole('group', { name: groep })).getByRole('radio', { name: new RegExp(`^${naam}`) }));
    await user.click(menu.getByRole('button', { name: 'Sluiten' }));
  }

  it('zonder keuze staat er het Overzicht van altijd', () => {
    start();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Goedemorgen, Eva');
    expect(knop()).toHaveAccessibleName('Weergave: stijl Standaard, indeling Lijst');
    expect(document.documentElement).not.toHaveAttribute('data-stijl');
  });

  it('stijl en indeling staan los van elkaar; een eigen indeling blijft staan tot je de stijl weer volgt', async () => {
    const user = start();
    await kies(user, 'Stijl', 'Samen');
    expect(knop()).toHaveAccessibleName('Weergave: stijl Samen, indeling Gezinshub');
    await kies(user, 'Indeling van je Overzicht', 'Tegels');
    await kies(user, 'Stijl', 'Flow');
    expect(knop()).toHaveAccessibleName('Weergave: stijl Flow, indeling Tegels');
    expect(document.documentElement).toHaveAttribute('data-stijl', 'flow');
    expect(document.documentElement).toHaveAttribute('data-palet', 'salie');
    await user.click(knop());
    await user.click(screen.getByRole('switch', { name: 'Indeling wisselt mee met de stijl' }));
    expect(knop()).toHaveAccessibleName('Weergave: stijl Flow, indeling Weekplanner');
  });

  it.each(NIEUW)('%s: toont de afspraak van een ander alleen als "Bezet", en afvinken werkt echt', async naam => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', naam);
    if (naam === 'Volgende actie') await user.click(main().getByRole('button', { name: 'Nog 2 vandaag' }));
    expect(main().getAllByRole('button', { name: /^Bezet, 15:00/ }).length).toBeGreaterThan(0);
    await user.click(main().getAllByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })[0]);
    expect(main().queryByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })).toBeNull();
    expect(main().getByRole('button', { name: /^2 afgerond vandaag/ })).toBeInTheDocument();
  });

  it.each(NIEUW)('%s: een verborgen onderdeel staat er niet', async naam => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', naam);
    await user.click(knop());
    await user.click(screen.getByRole('button', { name: 'Onderdelen aanpassen' }));
    for (const deel of ['Te doen', 'Boodschappen', 'Vakantie en suggestie']) await user.click(await screen.findByRole('switch', { name: deel }));
    await user.click(screen.getByRole('link', { name: 'Overzicht' }));
    expect(main().queryAllByRole('checkbox')).toEqual([]);
    expect(main().queryByText(/te halen/)).toBeNull();
    expect(main().queryByLabelText('Meegedacht')).toBeNull();
    expect(main().queryByText(/Toestemmingsformulier/)).toBeNull();
    expect(main().queryByText(/niets gepland/i)).toBeNull();   // verborgen is niet hetzelfde als leeg
  });

  it('Tegels: een leeg onderdeel heeft geen tegel, en de tegel komt terug zodra er iets is', async () => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', 'Tegels');
    const tegel = () => main().queryByRole('button', { name: /^Taken: / });
    expect(tegel()).toBeInTheDocument();
    for (let n = 0; n < 20 && tegel(); n++) await user.click(main().getAllByRole('checkbox', { checked: false })[0]);
    expect(tegel()).toBeNull();
    expect(document.querySelectorAll('.tegel').length).toBeGreaterThan(0);
    for (const t of document.querySelectorAll('.tegel-getal strong')) expect(Number(t.textContent)).toBeGreaterThan(0);
    await user.click(screen.getAllByRole('button', { name: 'Toevoegen' })[0]);
    await user.type(screen.getByLabelText('Wat wil je toevoegen?'), 'Planten water geven vandaag{Enter}');
    expect(tegel()).toBeInTheDocument();
  });

  it('Volgende actie: altijd een link naar de hele agenda en alle taken', async () => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', 'Volgende actie');
    expect(main().getByRole('button', { name: 'Hele agenda' })).toBeInTheDocument();
    await user.click(main().getByRole('button', { name: 'Alle taken' }));
    expect(window.location.hash).toMatch(/^#\/agenda/);
    expect(main().getByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })).toBeInTheDocument();
  });

  it('Gezinshub: een volle kaart opent voor de overige taken de takenlijst, ook voor wat te laat is', async () => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', 'Gezinshub');
    for (const naam of ['Een', 'Twee', 'Drie']) {
      await user.click(screen.getAllByRole('button', { name: 'Toevoegen' })[0]);
      await user.type(screen.getByLabelText('Wat wil je toevoegen?'), `${naam} vandaag{Enter}`);
    }
    await user.click(main().getByRole('button', { name: 'Nog 1 taak' }));
    expect(main().getByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })).toBeInTheDocument();
  });

  it.each(['Gezinshub', 'Weekplanner'])('%s: altijd een link naar alle taken', async naam => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', naam);
    await user.click(main().getByRole('button', { name: /^Nog .*alle taken$/ }));
    expect(main().getByRole('checkbox', { name: 'Toestemmingsformulier schoolreis' })).toBeInTheDocument();
  });

  it('Weekplanner: een dag kiezen en bladeren', async () => {
    const user = start();
    await kies(user, 'Indeling van je Overzicht', 'Weekplanner');
    await user.click(main().getByRole('button', { name: /^zondag 11 oktober:/ }));
    expect(main().getByRole('heading', { name: 'Zondag 11 oktober' })).toBeInTheDocument();
    await user.click(main().getByRole('button', { name: 'Een week verder' }));
    expect(main().getByRole('heading', { name: 'Volgende week' })).toBeInTheDocument();
    expect(main().getByRole('heading', { name: 'Maandag 12 oktober' })).toBeInTheDocument();
    await user.click(main().getByRole('button', { name: 'Nu' }));
    expect(main().getByRole('heading', { name: 'Deze week' })).toBeInTheDocument();
  });
});
