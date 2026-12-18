// Herhalende taken op het scherm (besluit 15), achter VITE_HERHAALTAKEN: maken, afvinken per keer, "alleen deze" en "hele reeks".
// Eerst de rekenkant van lijsten en verplaatsen, dan de demo, dan de serverkant met een nagebootste sync. Fictieve gegevens.
import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { useLokaleStaat } from '../src/lib/lokaal/staat';
import { lokaleConfig, type Momentopname, type Sessie } from '../src/lib/lokaal/sessie';
import { beginStaat, reducer } from '../src/lib/store';
import { keuzeVan, metKeren, nieuwRitme, regelUitKeuze, staatErAl, verplaatsReeks, vindTaak } from '../src/lib/taakreeks';
import type { HerhaalTaak, Huishouden, Item, Taak } from '../src/lib/types';
import { takenOp, takenOverzicht } from '../src/lib/vandaag';
import { begrijp } from '../src/lib/zin';

const DO = '2026-12-03', VR = '2026-12-04';   // donderdag en vrijdag
const reeks = (x: Partial<HerhaalTaak> = {}): HerhaalTaak => ({ id: 'r1', soort: 'taakreeks', titel: 'Stofzuigen', datum: VR, voor: null,
  regel: { freq: 'weekly', interval: 1, until: null }, afwijkingen: [], versie: 3, ...x });
const taken = (items: Item[]) => items.filter((i): i is Taak => i.soort === 'taak').map(t => `${t.datum}${t.klaar ? ' klaar' : ''}`);

afterEach(() => vi.unstubAllEnvs());

describe('lijsten en de Agenda', () => {
  it('een lijst toont alleen de eerstvolgende keer; de Agenda elke keer op haar dag', () => {
    const items = metKeren([reeks()], DO);
    expect(taken(items)).toEqual([VR]);
    expect(takenOverzicht(items, DO).rest.later).toBe(0);
    expect(takenOp(items, VR)).toHaveLength(1);               // niet dubbel: de lijstkeer telt hier niet mee
    expect(takenOp(items, '2027-03-05')).toHaveLength(1);
    expect(takenOp(items, '2027-03-06')).toHaveLength(0);
    expect(vindTaak(items, 'r1@2027-03-05', DO)?.titel).toBe('Stofzuigen');
    expect(vindTaak(items, 'r1@2027-03-06', DO)).toBeUndefined();
  });
  it('gemist blijft naast de volgende keer staan; afgevinkt verhuist naar klaar', () => {
    expect(taken(metKeren([reeks()], '2026-12-06'))).toEqual([VR, '2026-12-11']);
    expect(taken(metKeren([reeks()], '2026-12-11'))).toEqual(['2026-12-11']);   // de nieuwe keer vervangt de gemiste
    expect(taken(metKeren([reeks({ afwijkingen: [{ datum: VR, staat: 'gedaan', klaarOp: VR }] })], VR))).toEqual([`${VR} klaar`, '2026-12-11']);
  });
  it('codex: vooruit afgevinkt terwijl de keer van vandaag nog openstaat, staat ook bij afgerond', () => {
    const r = reeks({ datum: DO, regel: { freq: 'daily', interval: 1, until: null }, afwijkingen: [{ datum: '2026-12-05', staat: 'gedaan', klaarOp: DO }] });
    expect(taken(metKeren([r], DO))).toEqual([DO, '2026-12-05 klaar']);
  });
  it('zonder reeksen blijft de lijst precies hetzelfde object', () => {
    const items: Item[] = [{ id: 'b', soort: 'boodschap', naam: 'Melk', afgevinkt: false }];
    expect(metKeren(items, DO)).toBe(items);
  });
});

describe('de regel kiezen en de reeks verplaatsen', () => {
  it('weekdagen: de eerste keer is de eerste gekozen dag; keuze en regel gaan heen en terug', () => {
    const uit = regelUitKeuze({ soort: 'twee-weken', dagen: ['MO', 'TH'], tot: '' }, VR)!;
    expect(uit).toEqual({ datum: '2026-12-07', regel: { freq: 'weekly', interval: 2, byday: ['MO', 'TH'], until: null } });
    expect(keuzeVan(uit.regel)).toMatchObject({ soort: 'twee-weken', dagen: ['MO', 'TH'] });
    expect(keuzeVan({ freq: 'monthly', interval: 1, byday: ['2TU'] }).soort).toBe('zo-laten');
  });
  it('een ander ritme geldt vanaf nu; alleen een einddatum laat de eerste keer staan', () => {
    const r = reeks({ datum: '2026-11-06' });
    expect(nieuwRitme(r, r.datum, { ...r.regel, until: '2027-01-01' }, DO).datum).toBe('2026-11-06');
    expect(nieuwRitme(r, '2026-11-07', r.regel, DO).datum).toBe('2026-12-05');
  });
  it('hele reeks van vrijdag naar zaterdag, ook vanuit een latere keer: geen week valt weg', () => {
    const r = reeks({ datum: '2026-11-06' });
    expect(verplaatsReeks(r, VR, '2026-12-05', DO).datum).toBe('2026-12-05');
    expect(verplaatsReeks(r, '2027-01-01', '2027-01-02', DO).datum).toBe('2026-12-05');
  });
  it('om de twee weken naar een dag in de andere week: het ritme schuift mee', () => {
    const r = reeks({ regel: { freq: 'weekly', interval: 2, until: null } });   // 4 en 18 december
    expect(verplaatsReeks(r, VR, '2026-12-08', DO).datum).toBe('2026-12-08');
    expect(verplaatsReeks(r, VR, '2026-12-05', DO).datum).toBe('2026-12-05');
  });
  it('meer dagen: alleen de verplaatste dag verandert; een reeks die later begint, begint niet eerder', () => {
    const r = reeks({ datum: '2027-01-04', regel: { freq: 'weekly', interval: 1, byday: ['MO', 'TH'], until: null } });
    expect(verplaatsReeks(r, '2027-01-07', '2027-01-08', DO)).toEqual({ datum: '2027-01-04', regel: { freq: 'weekly', interval: 1, byday: ['MO', 'FR'], until: null } });
  });
  it('maandelijks schuift evenveel dagen', () => {
    const r = reeks({ datum: '2026-10-05', regel: { freq: 'monthly', interval: 1, until: null } });
    expect(verplaatsReeks(r, '2027-01-05', '2027-01-07', DO).datum).toBe('2026-12-07');
  });
  it('een dag waarop de reeks al staat, is bezet; een verwijderde keer niet', () => {
    expect(staatErAl([], reeks(), VR, '2026-12-11')).toBe(true);
    expect(staatErAl([], reeks({ afwijkingen: [{ datum: '2026-12-11', staat: 'overgeslagen' }] }), VR, '2026-12-11')).toBe(false);
  });
  it('codex: een tweede losgemaakte keer naar dezelfde dag is ook dubbel', () => {
    const los: Taak = { id: 'r1@2026-12-04', soort: 'taak', titel: 'Stofzuigen', datum: '2026-12-05', voor: null, klaar: false, klaarOp: null, reeksId: 'r1' };
    const r = reeks({ afwijkingen: [{ datum: VR, staat: 'losgemaakt' }] });
    expect(staatErAl([r, los], r, '2026-12-11', '2026-12-05')).toBe(true);
    expect(staatErAl([r], r, '2026-12-11', '2026-12-05')).toBe(false);
  });
  it('codex: de hele reeks verplaatsen begint nooit vóór de eerste keer', () => {
    const r = reeks({ datum: '2027-01-07', regel: { freq: 'weekly', interval: 1, byday: ['MO', 'TH'], until: null } });
    expect(verplaatsReeks(r, '2027-01-11', '2027-01-12', DO)).toEqual({ datum: '2027-01-07', regel: { freq: 'weekly', interval: 1, byday: ['TU', 'TH'], until: null } });
    // Gaat de eerste keer zelf naar voren, dan mag dat wel.
    expect(verplaatsReeks(reeks({ datum: '2027-01-07' }), '2027-01-07', '2027-01-06', DO).datum).toBe('2027-01-06');
  });
});

describe('de zin', () => {
  const ctx = { vandaag: DO, leden: [], vakanties: [{ id: 'v1', naam: 'Texel' }] };
  it('zonder de schakelaar zoals nu: een afspraak voor de hele dag', () => {
    expect(begrijp('elke vrijdag stofzuigen', ctx).soort).toBe('afspraak');
  });
  it('met de schakelaar: zonder tijd of plek een taak, met een tijd een afspraak', () => {
    const aan = { ...ctx, herhaalTaken: true };
    expect(begrijp('elke vrijdag stofzuigen', aan)).toMatchObject({ soort: 'taak', titel: 'Stofzuigen', datum: VR, herhaling: { freq: 'wekelijks', tot: null }, meldingen: [] });
    expect(begrijp('elke dag planten water geven', aan)).toMatchObject({ soort: 'taak', datum: DO });
    expect(begrijp('elke vrijdag om 16:00 zwemles', aan).soort).toBe('afspraak');
    expect(begrijp('oma jarig 12 maart', aan).soort).toBe('afspraak');
    expect(begrijp('elke week inpakken voor Texel', aan)).toMatchObject({ soort: 'taak', vakantie: null });
  });
});

describe('demo', () => {
  async function maak() {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));
    const v = within(screen.getByRole('dialog'));
    await user.type(v.getByLabelText('Wat wil je regelen?'), 'elke vrijdag stofzuigen');
    return { user, v };
  }
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Stofzuigen openen' }));
    return within(screen.getByRole('dialog'));
  };
  beforeEach(() => { vi.stubEnv('VITE_HERHAALTAKEN', 'aan'); window.history.replaceState(null, '', '/?nu=2026-12-03T09:00#/agenda'); });

  it('maken met de +, en één keer afvinken laat de reeks doorgaan', async () => {
    const { user, v } = await maak();
    expect(screen.getByRole('dialog').querySelector('.kaart-regel')).toHaveTextContent('Elke week op vrijdag');
    await user.click(v.getByRole('button', { name: 'Toevoegen' }));
    await user.click(screen.getByRole('tab', { name: 'Taken' }));
    expect(screen.getAllByRole('checkbox', { name: 'Stofzuigen' })).toHaveLength(1);
    await user.click(screen.getByRole('checkbox', { name: 'Stofzuigen' }));
    const vakjes = screen.getAllByRole('checkbox', { name: 'Stofzuigen' });
    expect(vakjes.filter(x => x.getAttribute('aria-checked') === 'false')).toHaveLength(1);   // de week erna
  });
  it('alleen deze wijzigen, en de hele reeks verwijderen neemt die keer mee', async () => {
    const { user, v } = await maak();
    await user.click(v.getByRole('button', { name: 'Toevoegen' }));
    await user.click(screen.getByRole('tab', { name: 'Taken' }));
    let d = await open(user);
    expect(d.getByRole('button', { name: /^Herhaalt Elke week op vrijdag/ })).toBeInTheDocument();
    expect(d.queryByRole('button', { name: /^Plan / })).not.toBeInTheDocument();
    await user.type(d.getByLabelText('Wat?'), ' boven');
    await user.click(d.getByRole('button', { name: 'Alleen deze opslaan' }));
    expect(screen.getByRole('checkbox', { name: 'Stofzuigen boven' })).toBeInTheDocument();
    d = await open(user);
    await user.click(d.getByRole('button', { name: 'Verwijderen' }));
    await user.click(d.getByRole('button', { name: 'Hele reeks verwijderen' }));
    expect(screen.queryByRole('checkbox', { name: /Stofzuigen/ })).not.toBeInTheDocument();
  });
  it('het formulier: de hele reeks naar twee dagen per week, en weer een gewone taak', async () => {
    const { user, v } = await maak();
    await user.click(v.getByRole('button', { name: 'Formulier' }));
    let d = within(screen.getByRole('dialog'));
    expect(d.getByRole('button', { name: 'Elke week' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(d.getByRole('button', { name: 'maandag' }));
    expect(d.getByText(/Elke week op maandag en vrijdag/)).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Toevoegen' }));
    await user.click(screen.getByRole('tab', { name: 'Taken' }));
    d = await open(user);
    await user.click(d.getByRole('button', { name: 'Alles bewerken' }));
    d = within(screen.getByRole('dialog'));   // een ander venster
    expect(d.queryByRole('group', { name: 'Herhalen?' })).not.toBeInTheDocument();   // bij "Alleen deze" geen herhaling
    await user.click(d.getByRole('radio', { name: 'Hele reeks' }));
    await user.click(d.getByRole('button', { name: 'Niet' }));
    await user.click(d.getByRole('button', { name: 'Hele reeks opslaan' }));
    expect(screen.getAllByRole('checkbox', { name: 'Stofzuigen' })).toHaveLength(1);
    d = await open(user);
    expect(d.queryByRole('button', { name: /^Herhaalt/ })).not.toBeInTheDocument();
  });
  it('een gewone taak: herhalen staat achter één knop, en maakt er een reeks van', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Toevoegen' }));
    await user.type(screen.getByLabelText('Wat wil je regelen?'), 'stofzuigen');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Formulier' }));
    const d = within(screen.getByRole('dialog'));
    expect(d.queryByRole('button', { name: 'Elke dag' })).not.toBeInTheDocument();
    await user.click(d.getByRole('button', { name: /^Herhalen/ }));
    await user.click(d.getByRole('button', { name: 'Elke dag' }));
    expect(d.getByRole('button', { name: 'Vandaag' })).toHaveAttribute('aria-pressed', 'true');   // "Ooit" kan niet herhalen
    await user.click(d.getByRole('button', { name: 'Toevoegen' }));
    await user.click(screen.getByRole('tab', { name: 'Taken' }));
    expect(screen.getAllByRole('checkbox', { name: 'Stofzuigen' })).toHaveLength(1);
  });
  it('zonder de schakelaar is er nergens iets over herhalende taken', async () => {
    vi.stubEnv('VITE_HERHAALTAKEN', '');
    const { user, v } = await maak();
    expect(v.getByText('Herhalende taken kunnen nog niet; dit wordt een afspraak voor de hele dag.')).toBeInTheDocument();
    await user.click(v.getByRole('button', { name: 'Formulier' }));
    await user.click(screen.getByRole('tab', { name: 'Taak' }));
    expect(within(screen.getByRole('dialog')).queryByText('Herhalen?')).not.toBeInTheDocument();
  });
  it('ongedaan maken zet precies één keer terug', () => {
    const s = { ...beginStaat(DO), items: [reeks()] as Item[] };
    const na = reducer(s, { type: 'wissel', id: `r1@${VR}`, vandaag: DO, melding: 'x' });
    expect(na.items[0]).toMatchObject({ afwijkingen: [{ datum: VR, staat: 'gedaan', klaarOp: DO }] });
    expect(reducer(na, { type: 'ongedaan' }).items).toEqual([reeks()]);
  });
});

describe('online (nagebootste sync)', () => {
  const HH: Huishouden = { naam: 'Test', ik: 'm1', leden: [] };
  const rij = { id: 'r1', household_id: 'h', title: 'Stofzuigen', due_date: VR, assignee_member_id: null, trip_id: null, done_on: null, done_by_member_id: null,
    version: 3, recurrence_freq: 'weekly', recurrence_interval: 1, recurrence_byday: null, recurrence_until: null, series_task_id: null, original_date: null };
  function opzet(taakKeren: object[] = [], taak: object = rij) {
    const toestand = { status: 'verbonden', melding: null, laatstOpgehaald: null, opslagDuurzaam: true, lid: null, leden: [], boodschappen: [], afspraken: [],
      uitzonderingen: [], vakanties: [], pakitems: [], paklijsten: [], vakantieKoppelingen: [], taken: [taak], taakKeren };
    const ok = () => vi.fn(async (..._a: unknown[]): Promise<{ ok: boolean; onzeker?: boolean }> => ({ ok: true }));
    const acties = { taakKeerZetten: ok(), taakKeerWijzigen: ok(), taakBijwerken: ok(), taakToevoegen: ok(), taakVerwijderen: ok() };
    const sessie = { acties, syncObject: { toestand } } as unknown as Sessie;
    const { result } = renderHook(() => useLokaleStaat(sessie, { toestand } as unknown as Momentopname, DO, HH));
    return { acties, nu: () => result.current, reeks: () => result.current.staat.items.find((i): i is HerhaalTaak => i.soort === 'taakreeks')! };
  }
  it('afvinken en weer openzetten gaan per keer, ook ver vooruit; nooit via de taak zelf', async () => {
    const o = opzet();
    await act(async () => o.nu().wissel(`r1@${VR}`));
    await act(async () => o.nu().wissel('r1@2027-03-05'));
    expect(o.acties.taakKeerZetten.mock.calls).toEqual([['r1', VR, 'done', DO], ['r1', '2027-03-05', 'done', DO]]);
    const klaar = opzet([{ id: 'k', task_id: 'r1', occurrence_date: VR, state: 'done', done_on: DO, done_by_member_id: null, version: 1 }]);
    await act(async () => klaar.nu().wissel(`r1@${VR}`));
    expect(klaar.acties.taakKeerZetten).toHaveBeenCalledWith('r1', VR, 'open', DO);
  });
  it('alleen deze: opnieuw proberen na een weggevallen antwoord houdt hetzelfde id', async () => {
    const o = opzet();
    const t = vindTaak(o.nu().staat.items, `r1@${VR}`, DO)!;
    o.acties.taakKeerWijzigen.mockResolvedValueOnce({ ok: false, onzeker: true });
    await act(async () => { await o.nu().wijzigTaakKeer('r1', VR, { ...t, titel: 'Boven' }); });
    await act(async () => { await o.nu().wijzigTaakKeer('r1', VR, { ...t, titel: 'Boven' }); });
    const [a, b] = o.acties.taakKeerWijzigen.mock.calls;
    expect(a[2]).toBe(b[2]);
    expect(a[3]).toEqual({ title: 'Boven', due_date: VR, assignee_member_id: null });
    await act(async () => o.nu().verwijderTaakKeer('r1', VR));
    expect(o.acties.taakKeerZetten).toHaveBeenCalledWith('r1', VR, 'skipped', DO);
  });
  it('de hele reeks gaat met de regel en de versie; niet meer herhalen maakt de vier velden leeg', async () => {
    const o = opzet();
    await act(async () => { await o.nu().bijwerken({ ...o.reeks(), titel: 'Zuigen' }); });
    expect(o.acties.taakBijwerken.mock.calls[0].slice(1)).toEqual([expect.objectContaining({ title: 'Zuigen', recurrence_freq: 'weekly', recurrence_interval: 1, recurrence_byday: null }), 3]);
    await act(async () => { await o.nu().bijwerken({ id: 'r1', soort: 'taak', titel: 'Zuigen', datum: VR, voor: null, klaar: false, versie: 3 }); });
    expect(o.acties.taakBijwerken.mock.calls[1][1]).toMatchObject({ recurrence_freq: null, recurrence_interval: null, recurrence_byday: null, recurrence_until: null });
  });
  it('een gewone taak bijwerken stuurt geen herhaalvelden (ook niet met de schakelaar uit)', async () => {
    const { recurrence_freq: _a, recurrence_interval: _b, recurrence_byday: _c, recurrence_until: _d, series_task_id: _e, original_date: _f, ...kaal } = rij;
    const o = opzet([], kaal);
    await act(async () => { await o.nu().bijwerken(o.nu().staat.items[0]); });
    expect(Object.keys(o.acties.taakBijwerken.mock.calls[0][1] as object).filter(k => k.startsWith('recurrence'))).toEqual([]);
  });
  it('de schakelaar: zonder VITE_HERHAALTAKEN staat de optie niet in de configuratie', () => {
    const env = { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'x' };
    expect(lokaleConfig(env)).not.toHaveProperty('herhaaltaken');
    expect(lokaleConfig({ ...env, VITE_HERHAALTAKEN: 'aan' })).toMatchObject({ herhaaltaken: true });
  });
});
