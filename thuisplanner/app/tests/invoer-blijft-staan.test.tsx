// Verdwijnt wat je typt als het opslaan mislukt? De hele online app (schermen, staat en de echte sync-module) tegen een kleine
// nagebootste server in het geheugen. Na elke storing moet de tekst nog ergens zijn: op de server, op het scherm of in een veld.
//   offline        het toestel weet dat er geen verbinding is: er gaat niets de deur uit
//   geweigerd      de server zegt nee: er is niets opgeslagen
//   verloren       de server sloeg het op, maar het antwoord kwam niet aan
//   niet aangekomen  het verzoek zelf ging verloren: er is niets opgeslagen en de app weet dat niet
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LokaleConfig, Sessie } from '../src/lib/lokaal/sessie';
import { CONFLICT_IN_VENSTER } from '../src/lib/acties';
import { OPSLAAN_MISLUKT } from '../src/lib/een-keer';

const bak = vi.hoisted(() => ({ sessie: null as unknown }));
const CONFIG: LokaleConfig = { omgeving: 'lokaal', url: 'http://127.0.0.1:54321', anonKey: 'x', accounts: [], plannen: true };
vi.mock('../src/lib/lokaal/sessie', async echt => ({ ...(await echt<object>()), appConfig: () => CONFIG, sessieVoor: () => bak.sessie }));
import { App } from '../src/App';

const V = '2026-12-16', H = '00000000-0000-4000-8000-0000000000a1', EVA = '00000000-0000-4000-8000-0000000000b1';
const id = (n: number) => `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`;
const TAAK = id(1), AFSPRAAK = id(2), BOODSCHAP = id(3), VAKANTIE = id(4), PAKITEM = id(5), LIJST = id(6), PLAN = id(7), REEKS = id(8);
const ANNA = '00000000-0000-4000-8000-0000000000b2';
/** Zoals de database een tijd teruggeeft: met seconden. */
const tijd = (t: unknown) => (typeof t === 'string' && /^\d\d:\d\d$/.test(t) ? `${t}:00` : t ?? null);

type Storing = 'geen' | 'offline' | 'geweigerd' | 'verloren' | 'niet aangekomen';
type Rij = Record<string, unknown> & { id: string };
type Antwoord = { data: unknown; error: unknown; status: number };
const WEG: Antwoord = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
const NEE: Antwoord = { data: null, error: { code: '42501', message: 'permission denied' }, status: 403 };

// Elke test een eigen account: de sync houdt onbevestigde toevoegingen per account vast, ook na het stoppen.
let account = 0;

function maakServer() {
  const gebruiker = `u-${++account}`;
  const basis = { household_id: H, version: 1, deleted_at: null, created_at: `${V}T08:00:00Z`, updated_at: `${V}T08:00:00Z` };
  const t: Record<string, Rij[]> = {
    households: [{ id: H, name: 'Test' }],
    household_members: [{ ...basis, id: EVA, display_name: 'Eva', kind: 'adult', role: 'owner', status: 'active', color: null, has_account: true, sort: 0 },
      { ...basis, id: ANNA, display_name: 'Anna', kind: 'adult', role: 'member', status: 'active', color: null, has_account: true, sort: 1 }],
    tasks: [{ ...basis, id: TAAK, title: 'Vuilnis', due_date: V, assignee_member_id: null, done_on: null, trip_id: null, plan_id: null, plan_section_id: null, started_on: null }],
    events: [{ ...basis, id: AFSPRAAK, title: 'Tandarts', visibility: 'household', owner_member_id: EVA, start_date: V, start_time: '10:00:00', end_date: null, end_time: null, recurrence_freq: null, recurrence_until: null, series_id: null, original_date: null, is_busy: false, location: null, notes: null, preparation: null, participant_ids: [ANNA, EVA] },
      { ...basis, id: REEKS, title: 'Zwemles', visibility: 'household', owner_member_id: EVA, start_date: '2026-12-02', start_time: '16:00:00', end_date: null, end_time: null, recurrence_freq: 'weekly', recurrence_until: null, series_id: null, original_date: null, is_busy: false, location: null, notes: null, preparation: null, participant_ids: [] }],
    event_exceptions: [],
    shopping_items: [{ ...basis, id: BOODSCHAP, name: 'Melk', checked_at: null, deferred: false }],
    trips: [{ ...basis, id: VAKANTIE, name: 'Texel', start_date: '2027-01-10', end_date: '2027-01-17', destination: null, notes: null, task_visibility: 'two_weeks' }],
    trip_packing_lists: [{ ...basis, id: LIJST, trip_id: VAKANTIE, name: 'Strandspullen' }],
    trip_packing_items: [{ ...basis, id: PAKITEM, trip_id: VAKANTIE, member_id: EVA, list_id: null, name: 'Tandenborstel', packed_at: null }],
    plans: [{ ...basis, id: PLAN, title: 'Schuur', description: null, due_date: null, member_ids: [], closed_on: null }],
  };
  const net = { storing: 'geen' as Storing, vertraag: false, schrijfacties: 0, los: [] as (() => void)[] };
  const schrijf = async (doe: () => Antwoord): Promise<Antwoord> => {
    net.schrijfacties++;
    if (net.vertraag) await new Promise<void>(r => { net.los.push(r); });
    if (net.storing === 'geweigerd') return NEE;
    if (net.storing === 'niet aangekomen') return WEG;
    const r = doe();
    return net.storing === 'verloren' ? WEG : r;
  };
  const tabel = (naam: string) => (t[naam === 'event_overview' ? 'events' : naam] ??= []);
  const from = (naam: string) => {
    const voorwaarden: ((r: Rij) => boolean)[] = [];
    let nieuw: Rij | null = null, patch: object | null = null, enkel = false;
    const k: Record<string, unknown> = {};
    for (const m of ['select', 'order', 'limit', 'not']) k[m] = () => k;
    // Alleen de keyset van de uitzonderingen (alleUitzonderingen): "series_id.gt.X,and(series_id.eq.X,occurrence_date.gt.D)".
    k.or = (f: string) => {
      const m = /^series_id\.gt\.([^,]+),and\(series_id\.eq\.[^,]+,occurrence_date\.gt\.([^)]+)\)$/.exec(f);
      if (m) voorwaarden.push(r => String(r.series_id) > m[1] || (r.series_id === m[1] && String(r.occurrence_date) > m[2]));
      return k;
    };
    k.eq = (c: string, v: unknown) => { voorwaarden.push(r => r[c] === v); return k; };
    k.is = (c: string, v: unknown) => { voorwaarden.push(r => (r[c] ?? null) === v); return k; };
    k.in = (c: string, v: unknown[]) => { voorwaarden.push(r => v.includes(r[c])); return k; };
    k.gt = (c: string, v: string) => { voorwaarden.push(r => String(r[c]) > v); return k; };
    k.insert = (r: Rij) => { nieuw = r; return k; };
    k.update = (p: object) => { patch = p; return k; };
    k.maybeSingle = () => { enkel = true; return k; };
    const past = () => tabel(naam).filter(r => voorwaarden.every(f => f(r)));
    const lees = (): Antwoord => (enkel ? { data: past()[0] ?? null, error: null, status: 200 } : { data: past().sort((a, b) => (a.id < b.id ? -1 : 1)).map(r => ({ ...r })), error: null, status: 200 });
    const uit = async (): Promise<Antwoord> => {
      if (nieuw) return schrijf(() => voegToe(naam, nieuw!));
      if (patch) return schrijf(() => { const l = past(); for (const r of l) Object.assign(r, patch, { version: Number(r.version) + 1 }); return { data: l.map(r => ({ ...r })), error: null, status: 200 }; });
      return lees();
    };
    k.then = (goed: (x: unknown) => unknown, fout: (e: unknown) => unknown) => uit().then(goed, fout);
    return k;
  };
  const voegToe = (naam: string, r: Rij): Antwoord => {
    if (tabel(naam).some(x => x.id === r.id)) return { data: null, error: { code: '23505', message: 'duplicate key' }, status: 409 };
    tabel(naam).push({ ...basis, ...r });
    return { data: [{ id: r.id }], error: null, status: 201 };
  };
  const rpc = async (naam: string, p: Record<string, unknown> = {}): Promise<Antwoord> => {
    const goed = (data: unknown): Antwoord => ({ data, error: null, status: 200 });
    if (naam === 'my_memberships') return goed([{ household_id: H, member_id: EVA, role: 'owner' }]);
    if (naam === 'household_channel') return goed(`household:${H}:1`);
    if (naam === 'add_shopping_items') return schrijf(() => {
      const ids = p.p_ids as string[], namen = p.p_names as string[];
      ids.forEach((x, i) => voegToe('shopping_items', { id: x, name: namen[i], checked_at: null, deferred: !!p.p_later }));
      return goed(ids.map((x, i) => ({ id: x, name: namen[i], outcome: 'nieuw' })));
    });
    if (naam === 'save_event') return schrijf(() => {
      const v: Record<string, unknown> = Object.fromEntries(['start_date', 'start_time', 'end_date', 'end_time', 'visibility', 'title', 'location', 'notes', 'preparation', 'recurrence_freq', 'recurrence_until'].map(c => [c, p[`p_${c}`] ?? null]));
      v.start_time = tijd(v.start_time); v.end_time = tijd(v.end_time);
      // De database bewaart personen in haar eigen volgorde.
      v.participant_ids = [...((p.p_participants as string[] | null) ?? [])].reverse();
      const er = tabel('events').find(r => r.id === p.p_id);
      if (p.p_version == null) return voegToe('events', { owner_member_id: EVA, is_busy: false, series_id: null, original_date: null, participant_ids: [], ...v, id: p.p_id as string });
      if (!er || er.deleted_at || er.version !== p.p_version) return { data: null, error: { code: 'PT409', message: 'Iemand anders heeft dit net aangepast' }, status: 400 };
      Object.assign(er, v, { version: Number(er.version) + 1 });
      return goed([{ id: er.id, version: er.version }]);
    });
    if (naam === 'edit_occurrence') return schrijf(() => {
      const reeks = tabel('events').find(r => r.id === p.p_series)!;
      if (tabel('event_exceptions').some(x => x.series_id === p.p_series && x.occurrence_date === p.p_original_date)) {
        return { data: null, error: { code: '23505', message: 'Dit voorkomen is al aangepast of verwijderd' }, status: 409 };
      }
      tabel('event_exceptions').push({ id: `${p.p_series}@${p.p_original_date}`, series_id: p.p_series, occurrence_date: p.p_original_date, household_id: H });
      tabel('events').push({ ...basis, id: p.p_id as string, owner_member_id: EVA, visibility: reeks.visibility, series_id: p.p_series, original_date: p.p_original_date,
        start_date: p.p_start_date, start_time: tijd(p.p_start_time), end_date: p.p_end_date ?? null, end_time: tijd(p.p_end_time), title: p.p_title, location: p.p_location ?? null,
        notes: p.p_notes ?? null, preparation: p.p_preparation ?? null, participant_ids: [...((p.p_participants as string[] | null) ?? [])].reverse(),
        recurrence_freq: null, recurrence_until: null, is_busy: false });
      return goed(1);
    });
    return goed([]);
  };
  const kanaal = { state: 'joined', on: () => kanaal, subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; }, unsubscribe: async () => 'ok' };
  const client = {
    rpc, from, channel: () => kanaal, removeChannel: async () => 'ok', getChannels: () => [],
    auth: { getSession: async () => ({ data: { session: { user: { id: gebruiker, email: 'eva@test.invalid' }, access_token: 't' } }, error: null }), signOut: async () => ({ error: null }) },
    realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
  } as unknown as SupabaseClient;
  return {
    net, client, heeft: (tekst: string) => JSON.stringify(t).includes(tekst), aantal: (tekst: string) => JSON.stringify(t).split(tekst).length - 1,
    rij: (naam: string, rid: string) => tabel(naam).find(x => x.id === rid),
    rijen: (naam: string) => tabel(naam),
    /** Iemand anders wijzigt de rij (nieuwe versie). */
    ander: (naam: string, rid: string, patch: Record<string, unknown>) => { const x = tabel(naam).find(y => y.id === rid)!; Object.assign(x, patch, { version: Number(x.version) + 1 }); },
  };
}

let sessie: Sessie | null = null;
const online = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);
afterEach(async () => { cleanup(); online.mockReturnValue(true); await (sessie?.syncObject as { stop: () => Promise<void> } | null)?.stop(); sessie = null; });

const rust = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

async function opzet(hash: string) {
  localStorage.clear(); sessionStorage.clear();
  window.history.replaceState(null, '', `/?nu=${V}T09:00${hash}`);
  const server = maakServer();
  const { Sessie: Echt } = await vi.importActual<typeof import('../src/lib/lokaal/sessie')>('../src/lib/lokaal/sessie');
  sessie = new Echt(CONFIG, { maakClient: () => server.client });
  bak.sessie = sessie;
  render(<App />);
  await waitFor(() => expect(sessie!.momentopname().toestand?.status).toBe('verbonden'));
  await rust();
  const user = userEvent.setup();
  return {
    user, server,
    storing: (s: Storing) => { server.net.storing = s; online.mockReturnValue(s !== 'offline'); },
    /** Waar de tekst nog is: op de server, zichtbaar op het scherm, of in een invoerveld. */
    waar: (tekst: string) => [
      server.heeft(tekst) && 'server', document.body.textContent?.includes(tekst) && 'scherm',
      [...document.querySelectorAll<HTMLInputElement>('input,textarea')].some(v => v.value.includes(tekst)) && 'veld',
    ].filter(Boolean).join(' + ') || 'NERGENS',
  };
}
type App_ = Awaited<ReturnType<typeof opzet>>;
const dlg = () => within(screen.getAllByRole('dialog').at(-1)!);
const regel = (label: string | RegExp) => async (o: App_, tekst: string) => {
  const veld = await screen.findByLabelText(label, { selector: 'input' });
  await o.user.type(veld, tekst);
  return async () => { await o.user.click(within(veld.closest('form')!).getByRole('button')); };
};
const snel = (voor: string) => async (o: App_, tekst: string) => {
  await o.user.click(screen.getAllByRole('button', { name: 'Toevoegen' })[0]);
  await o.user.type(dlg().getByRole('textbox'), voor + tekst);
  return async () => { await o.user.click(dlg().getByRole('button', { name: 'Toevoegen' })); };
};
const titel = (knop = 'Opslaan') => async (o: App_, tekst: string) => {
  const veld = (await waitFor(() => dlg().getAllByRole('textbox')))[0];
  await o.user.clear(veld);
  await o.user.type(veld, tekst);
  return async () => { await o.user.click(dlg().getByRole('button', { name: knop })); };
};

type Geval = [string, string, (o: App_, tekst: string) => Promise<() => Promise<void>>];
const TOEVOEGEN: Geval[] = [
  ['boodschap (Boodschappen)', '#/boodschappen', regel('Boodschappen toevoegen')],
  ['taak (snelle invoer)', '#/vandaag', snel('')],
  ['afspraak (snelle invoer)', '#/vandaag', snel('morgen 15:00 ')],
  ['taak (formulier)', '#/vandaag', async (o, tekst) => {
    await o.user.click(screen.getAllByRole('button', { name: 'Toevoegen' })[0]);
    await o.user.click(dlg().getByRole('button', { name: 'Formulier' }));
    await o.user.click(dlg().getByRole('tab', { name: 'Taak' }));
    return titel('Toevoegen')(o, tekst);
  }],
  ['taak bij een plan', `#/plannen/${PLAN}`, regel('Taak toevoegen')],
  ['voorbereiding bij een vakantie', `#/vakanties/${VAKANTIE}`, regel('Voorbereiding toevoegen')],
  ['pakitem', `#/vakanties/${VAKANTIE}`, async (o, tekst) => {
    await o.user.click(screen.getByRole('tab', { name: /paklijst|inpakken/i }));
    return regel(/^Toevoegen voor/)(o, tekst);
  }],
];
const AANPASSEN: Geval[] = [
  ['boodschap', '#/boodschappen', async (o, tekst) => { await o.user.click(screen.getByRole('button', { name: 'Melk aanpassen' })); return titel()(o, tekst); }],
  ['taak (overzicht)', `#/taak/${TAAK}`, titel()],
  ['taak (Alles bewerken)', `#/taak/${TAAK}`, async (o, tekst) => { await o.user.click(await waitFor(() => dlg().getByRole('button', { name: 'Alles bewerken' }))); return titel()(o, tekst); }],
  ['afspraak (overzicht)', `#/agenda/${AFSPRAAK}/${V}`, titel()],
  ['pakitem', `#/vakanties/${VAKANTIE}`, async (o, tekst) => {
    await o.user.click(screen.getByRole('tab', { name: /paklijst|inpakken/i }));
    await o.user.click(screen.getByRole('button', { name: /^Tandenborstel aanpassen/ }));
    return titel()(o, tekst);
  }],
  ['inpaklijst (naam)', `#/vakanties/${VAKANTIE}`, async (o, tekst) => {
    await o.user.click(screen.getByRole('tab', { name: /paklijst|inpakken/i }));
    await o.user.click(screen.getByRole('radio', { name: /Strandspullen/ }));
    await o.user.click(screen.getByRole('button', { name: 'Lijst Strandspullen aanpassen' }));
    return titel()(o, tekst);
  }],
];
const TEKST = 'Zonnescherm';

describe.each([['toevoegen', TOEVOEGEN], ['aanpassen', AANPASSEN]] as const)('%s', (_s, gevallen) => {
  describe.each([...gevallen])('%s', (_n, hash, invoeren) => {
    it('zonder storing: opgeslagen, precies één keer', async () => {
      const o = await opzet(hash);
      const bewaar = await invoeren(o, TEKST);
      await bewaar();
      await rust();
      expect(o.server.aantal(TEKST)).toBe(1);
    });
    it.each(['offline', 'geweigerd', 'verloren', 'niet aangekomen'] as const)('%s: wat je typte is er nog', async storing => {
      const o = await opzet(hash);
      const bewaar = await invoeren(o, TEKST);
      o.storing(storing);
      await bewaar();
      await rust();
      expect(o.waar(TEKST)).not.toBe('NERGENS');
    });
    it('trage verbinding: nog eens klikken verstuurt niets extra', async () => {
      const o = await opzet(hash);
      const bewaar = await invoeren(o, TEKST);
      o.server.net.vertraag = true;
      await bewaar();
      await bewaar().catch(() => undefined);   // de knop kan al weg of uit zijn
      await rust(20);
      expect(o.server.net.schrijfacties).toBe(1);
      o.server.net.vertraag = false;
      await act(async () => { for (const f of o.server.net.los.splice(0)) f(); });
      await rust();
    });
  });
});

// "Gelijk aan je invoer = gelukt" (besluit bèta-integrator, 16 december): alleen na een versieconflict, alleen als álle velden die
// je probeerde op te slaan zo op de server staan. Dan was het je eigen eerdere poging, waarvan het antwoord wegviel. Het toestel
// heeft hier nog de oude versie (de server is via `ander` al verder), zoals na een weggevallen antwoord zonder verse ophaalronde.
describe('gelijk aan je invoer = gelukt', () => {
  const opnieuw = (hash: string) => act(async () => { window.location.hash = '#/vandaag'; await new Promise(r => setTimeout(r, 20)); window.location.hash = hash; await new Promise(r => setTimeout(r, 60)); });

  it('de server had je invoer al: opslaan lukt zonder conflictmelding, en de volgende wijziging botst niet', async () => {
    const o = await opzet(`#/taak/${TAAK}`);
    const bewaar = await titel()(o, TEKST);
    o.server.ander('tasks', TAAK, { title: TEKST });
    await bewaar();
    await rust();
    expect(screen.queryByText(CONFLICT_IN_VENSTER)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(o.server.rij('tasks', TAAK)).toMatchObject({ title: TEKST, version: 2 });
    // De app werkt verder met de serverversie: een volgende wijziging gaat gewoon door.
    await opnieuw(`#/taak/${TAAK}`);
    await (await titel()(o, 'Parasol'))();
    await rust();
    expect(o.server.rij('tasks', TAAK)).toMatchObject({ title: 'Parasol', version: 3 });
  });

  it('iemand anders zette iets anders in hetzelfde veld: het conflict blijft en niets wordt overschreven', async () => {
    const o = await opzet(`#/taak/${TAAK}`);
    const bewaar = await titel()(o, TEKST);
    o.server.ander('tasks', TAAK, { title: 'Tuinstoel' });
    await bewaar();
    await rust();
    expect(screen.getByText(CONFLICT_IN_VENSTER)).toBeInTheDocument();
    expect(o.server.rij('tasks', TAAK)).toMatchObject({ title: 'Tuinstoel', version: 2 });
  });

  it('iemand anders wijzigde ook een ánder veld: jouw wijziging telt als gelukt, en die van de ander blijft staan en zichtbaar', async () => {
    const o = await opzet('#/boodschappen');
    await o.user.click(screen.getByRole('button', { name: 'Melk aanpassen' }));
    const bewaar = await titel()(o, TEKST);
    o.server.ander('shopping_items', BOODSCHAP, { name: TEKST, deferred: true });
    await bewaar();
    await rust();
    expect(screen.queryByText(CONFLICT_IN_VENSTER)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(o.server.rij('shopping_items', BOODSCHAP)).toMatchObject({ name: TEKST, deferred: true, version: 2 });
    await o.user.click(screen.getByRole('button', { name: /Later nodig/ }));
    expect(screen.getByRole('list', { name: 'Later nodig' })).toHaveTextContent(TEKST);
  });

  it('intussen verwijderd: dat telt niet als gelukt', async () => {
    const o = await opzet(`#/taak/${TAAK}`);
    const bewaar = await titel()(o, TEKST);
    o.server.ander('tasks', TAAK, { title: TEKST, deleted_at: `${V}T09:30:00Z` });
    await bewaar();
    await rust();
    expect(screen.queryByText(`${TEKST} aangepast`)).toBeNull();
    expect(o.server.rij('tasks', TAAK)).toMatchObject({ deleted_at: `${V}T09:30:00Z`, version: 2 });
  });

  it('vergelijkt zoals de server bewaart: tijd met seconden en personen in een andere volgorde', async () => {
    const o = await opzet(`#/agenda/${AFSPRAAK}/${V}`);
    const bewaar = await titel()(o, TEKST);
    o.server.ander('events', AFSPRAAK, { title: TEKST, participant_ids: [EVA, ANNA] });
    expect(o.server.rij('events', AFSPRAAK)).toMatchObject({ start_time: '10:00:00' });
    await bewaar();
    await rust();
    expect(screen.queryByText(CONFLICT_IN_VENSTER)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(o.server.rij('events', AFSPRAAK)).toMatchObject({ title: TEKST, version: 2 });
  });

  it('het antwoord viel weg en het venster toont al wat de server heeft: geen foutmelding over iets dat wel gelukt is', async () => {
    const o = await opzet(`#/taak/${TAAK}`);
    const bewaar = await titel()(o, TEKST);
    o.storing('verloren');
    await bewaar();
    await rust();
    expect(o.server.rij('tasks', TAAK)).toMatchObject({ title: TEKST });
    expect(screen.queryByText(OPSLAAN_MISLUKT)).toBeNull();
    expect(dlg().getAllByRole('textbox')[0]).toHaveValue(TEKST);
  });
});

describe('één keer van een herhalende afspraak wijzigen', () => {
  const losse = (o: App_) => o.server.rijen('events').filter(x => x.series_id === REEKS);
  it('het antwoord viel weg, maar de server had het: gelukt, en er staat maar één los voorkomen', async () => {
    const o = await opzet(`#/agenda/${REEKS}/${V}`);
    const bewaar = await titel('Alleen deze opslaan')(o, TEKST);
    o.storing('verloren');
    await bewaar();
    await rust();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(losse(o)).toHaveLength(1);
    expect(losse(o)[0]).toMatchObject({ title: TEKST, original_date: V });
  });
  it('het verzoek kwam niet aan: het venster blijft open met je invoer; opnieuw proberen maakt er precies één', async () => {
    const o = await opzet(`#/agenda/${REEKS}/${V}`);
    const bewaar = await titel('Alleen deze opslaan')(o, TEKST);
    o.storing('niet aangekomen');
    await bewaar();
    await rust();
    expect(screen.getByText(OPSLAAN_MISLUKT)).toBeInTheDocument();
    expect(screen.queryByText(CONFLICT_IN_VENSTER)).toBeNull();
    expect(losse(o)).toHaveLength(0);
    o.storing('geen');
    await bewaar();
    await rust();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(losse(o)).toHaveLength(1);
  });
  it('iemand anders paste dit voorkomen al anders aan: niet gelukt, niets overschreven', async () => {
    const o = await opzet(`#/agenda/${REEKS}/${V}`);
    const bewaar = await titel('Alleen deze opslaan')(o, TEKST);
    o.server.rijen('event_exceptions').push({ id: 'x', series_id: REEKS, occurrence_date: V, household_id: H });
    o.server.rijen('events').push({ id: id(9), household_id: H, version: 1, deleted_at: null, series_id: REEKS, original_date: V, start_date: V, start_time: '16:00:00',
      title: 'Zwemles vervalt', visibility: 'household', owner_member_id: EVA, participant_ids: [], recurrence_freq: null } as never);
    await bewaar();
    await rust();
    expect(screen.queryByText(`${TEKST} aangepast`, { exact: false })).toBeNull();
    expect(losse(o).map(x => x.title)).toEqual(['Zwemles vervalt']);
  });
});

// Codex-review op a720e8a (PR 146).
describe('Codex-review op a720e8a', () => {
  // P2-1 staat in tests/vakanties-lokaal.test.tsx: in de hele app draait de sync haar eigen laag al terug vóór de vergelijking.
  it('P2-3: een trage opslag sluit later niet het venster dat je intussen opende', async () => {
    const o = await opzet('#/vandaag');
    o.server.net.vertraag = true;
    const bewaar = await snel('')(o, TEKST);
    await bewaar();
    await o.user.click(dlg().getByRole('button', { name: 'Sluiten' }));
    await o.user.click(screen.getAllByRole('button', { name: 'Toevoegen' })[0]);
    await o.user.type(dlg().getByRole('textbox'), 'Parasol');
    o.server.net.vertraag = false;
    await act(async () => { for (const los of o.server.net.los.splice(0)) los(); });
    await rust();
    expect(dlg().getByRole('textbox')).toHaveValue('Parasol');
  });

  it('4f15e21: zolang de opslag loopt, kun je de zin niet aanpassen en niet naar het formulier; wat je zag, is wat bewaard wordt', async () => {
    const o = await opzet('#/vandaag');
    o.server.net.vertraag = true;
    const bewaar = await snel('')(o, TEKST);
    await bewaar();
    const zin = dlg().getByRole('textbox');
    await o.user.type(zin, ' en parasol');
    expect(zin).toHaveValue(TEKST);
    expect(dlg().getByRole('button', { name: 'Formulier' })).toBeDisabled();
    o.server.net.vertraag = false;
    await act(async () => { for (const los of o.server.net.los.splice(0)) los(); });
    await rust();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(o.server.aantal(TEKST)).toBe(1);
    expect(o.server.heeft('parasol')).toBe(false);
  });

  // Codex op 0953f01: elk venster dat op het antwoord wacht en dan sluit, legt de invoer zo lang vast (Venster vast).
  const VENSTERS = [TOEVOEGEN.find(([n]) => n === 'taak (formulier)')!, ...AANPASSEN];
  it.each(VENSTERS)('0953f01: %s — zolang opslaan loopt, verandert typen niets; bewaard wordt wat je zag', async (_naam, hash, open) => {
    const o = await opzet(hash);
    const bewaar = await open(o, TEKST);
    o.server.net.vertraag = true;
    await bewaar();
    const veld = dlg().getAllByRole('textbox')[0];
    await o.user.type(veld, 'XYZ');
    expect((veld as HTMLInputElement).value).not.toContain('XYZ');
    o.server.net.vertraag = false;
    await act(async () => { for (const los of o.server.net.los.splice(0)) los(); });
    await rust();
    expect(o.server.heeft('XYZ')).toBe(false);
    expect(o.server.heeft(TEKST)).toBe(true);
  });

  // Codex op 99dcb02: het open-zijn houdt Vakanties zelf bij (niet App). Een antwoord na het sluiten sluit niets meer.
  it('99dcb02: een trage pakitemopslag sluit niet het pakitemvenster dat je daarna opende', async () => {
    const o = await opzet(`#/vakanties/${VAKANTIE}`);
    await o.user.click(screen.getByRole('tab', { name: /paklijst|inpakken/i }));
    await o.user.click(screen.getByRole('button', { name: /^Tandenborstel aanpassen/ }));
    const bewaar = await titel()(o, TEKST);
    o.server.net.vertraag = true;
    await bewaar();
    await o.user.click(dlg().getByRole('button', { name: 'Sluiten' }));
    // Optimistisch staat het al onder de nieuwe naam in de lijst.
    await o.user.click(screen.getByRole('button', { name: new RegExp(`^(Tandenborstel|${TEKST}) aanpassen`) }));
    await o.user.clear(dlg().getAllByRole('textbox')[0]);
    await o.user.type(dlg().getAllByRole('textbox')[0], 'Parasol');
    o.server.net.vertraag = false;
    await act(async () => { for (const los of o.server.net.los.splice(0)) los(); });
    await rust();
    expect(dlg().getAllByRole('textbox')[0]).toHaveValue('Parasol');
    expect(o.server.rij('trip_packing_items', PAKITEM)).toMatchObject({ name: TEKST });
  });

  it('P2-5: na een conflict gaat bewust opnieuw opslaan met de actuele versie; de wijziging van de ander blijft staan', async () => {
    const o = await opzet(`#/vakanties/${VAKANTIE}`);
    await o.user.click(screen.getByRole('tab', { name: /paklijst|inpakken/i }));
    await o.user.click(screen.getByRole('button', { name: /^Tandenborstel aanpassen/ }));
    const bewaar = await titel()(o, TEKST);
    o.server.ander('trip_packing_items', PAKITEM, { packed_at: `${V}T09:30:00Z` });
    await bewaar();
    await rust();
    expect(screen.getByText(CONFLICT_IN_VENSTER)).toBeInTheDocument();
    await bewaar();
    await rust();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(o.server.rij('trip_packing_items', PAKITEM)).toMatchObject({ name: TEKST, packed_at: `${V}T09:30:00Z`, version: 3 });
  });
});
