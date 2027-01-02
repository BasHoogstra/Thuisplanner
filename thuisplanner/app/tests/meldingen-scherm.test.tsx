// Pushmeldingen fase 1, spoor 1c: het meldingenscherm (ontwerp §5.1–§5.5) in de demo met VITE_MELDINGEN=aan, de
// adressen uit een melding (contract §7), en de controle bij de start en bij uitloggen (ontwerp §6.6). De browser
// (toestemming en abonnement) is nagebootst; de RPC's lopen via de geheugenopslag.
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import type { Abonnement, MeldingenApi } from '../src/lib/meldingen/api';
import { endpointHash, geheugenApi } from '../src/lib/meldingen/api';
import type { PushToestel, ToestelStand } from '../src/lib/meldingen/toestel';
import { AFMELDEN_MS, geheugenOpslag, leesMerkje, useMeldingen, ZEG_OP_MS } from '../src/lib/meldingen/opslag';
import { afmeldenToestel } from '../src/lib/meldingen/afmelden';
import { STANDAARD } from '../src/lib/voorkeuren';
import type { VoorkeurenToegang } from '../src/lib/voorkeuren-opslag';

const APPLE = 'https://web.push.apple.com/QGuQyavXutnMH-proef';
const P256DH = `BOr${'p'.repeat(84)}`;   // het formaat van de database: 80–100 base64url-tekens
const AUTH = 'au-geheim-0123456789';

interface Nep {
  toestel: PushToestel;
  log: string[];
  zet: (s: Partial<ToestelStand> & { sub?: Abonnement | null; antwoord?: NotificationPermission }) => void;
}

function nepToestel(begin: Partial<ToestelStand> & { sub?: Abonnement | null; antwoord?: NotificationPermission } = {}): Nep {
  let stand: ToestelStand = { toestemming: 'default', ondersteund: true, beginscherm: false, label: 'iPhone', ...begin };
  let sub: Abonnement | null = begin.sub ?? null;
  let antwoord: NotificationPermission = begin.antwoord ?? 'granted';
  const log: string[] = [];
  return {
    log,
    zet: s => {
      const { sub: nieuwSub, antwoord: nieuwAntwoord, ...rest } = s;
      stand = { ...stand, ...rest };
      if (nieuwSub !== undefined) sub = nieuwSub;
      if (nieuwAntwoord) antwoord = nieuwAntwoord;
    },
    toestel: {
      stand: () => stand,
      vraagToestemming: async () => { log.push('vraag'); stand = { ...stand, toestemming: antwoord }; return antwoord; },
      abonnement: async () => sub,
      abonneer: async () => { log.push('abonneer'); sub ??= { endpoint: APPLE, p256dh: P256DH, auth: AUTH }; return sub; },
      zegOp: async () => { log.push('zegOp'); sub = null; },
    },
  };
}

let nep: Nep = nepToestel();
vi.mock('../src/lib/meldingen/toestel', async orig => ({
  ...(await orig<typeof import('../src/lib/meldingen/toestel')>()),
  browserToestel: () => nep.toestel,
}));

const nav = (naam: string) => within(screen.getByRole('navigation', { name: 'Hoofdnavigatie' })).getByRole('link', { name: naam });

async function naarMeldingen(user: ReturnType<typeof userEvent.setup>) {
  await user.click(nav('Meer'));
  await user.click(screen.getByRole('button', { name: /Persoonlijke instellingen/ }));
  await user.click(await screen.findByRole('button', { name: /^Meldingen:/ }));
  await screen.findByRole('heading', { level: 1, name: 'Meldingen' });
}

beforeEach(() => {
  localStorage.clear();
  nep = nepToestel();
  window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/vandaag');
});
afterEach(() => vi.unstubAllEnvs());

describe('zonder VITE_MELDINGEN=aan', () => {
  it('geen rij Meldingen, en een meldingenadres opent gewoon Persoonlijk', () => {
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen/meldingen/afspraken');
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Persoonlijke instellingen' })).toBeInTheDocument();
    expect(screen.queryByText(/Meldingen/)).not.toBeInTheDocument();
  });
});

describe('demo met VITE_MELDINGEN=aan', () => {
  beforeEach(() => vi.stubEnv('VITE_MELDINGEN', 'aan'));

  it('Persoonlijk krijgt een vierde rij; Waarover en Rust zijn gedimd tot meldingen aan staan', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    expect(window.location.hash).toBe('#/instellingen/meldingen');
    expect(screen.getByText('Herinneringen op je telefoon, zodat je minder hoeft te onthouden.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Op deze iPhone' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Meldingen' })).not.toBeChecked();
    expect(screen.getByRole('group', { name: 'Waarover' })).toBeDisabled();
    expect(screen.getByRole('group', { name: 'Rust' })).toBeDisabled();
    expect(screen.getByText('Zet meldingen aan om te kiezen waarover.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Afspraken: 30 min van tevoren' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stille uren en vergrendelscherm: 21:30–7:00 · zonder details' })).toBeInTheDocument();
    // Er is nog niets gevraagd: toestemming alleen na een tik (besluit 16).
    expect(nep.log).toEqual([]);
    await user.click(screen.getByRole('button', { name: /Persoonlijk/ }));
    expect(screen.getByRole('button', { name: 'Meldingen: Nog niet aangezet' })).toBeInTheDocument();
  });

  it('aanzetten: eerst onze uitleg met kort voorgeselecteerd, dan de systeemvraag, dan aan met proefmelding', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    const vel = screen.getByRole('dialog', { name: 'Meldingen aanzetten' });
    expect(nep.log).toEqual([]);   // nog geen systeemvraag
    expect(within(vel).getByText(/Thuisplanner herinnert je aan afspraken, .* en verjaardagen\. Niet 's nachts \(21:30–7:00\)\./)).toBeInTheDocument();
    expect(within(vel).getByRole('radio', { name: /Alleen de soort en tijd/ })).toBeChecked();
    expect(within(vel).getByRole('radio', { name: /Ook titel en naam/ })).not.toBeChecked();
    await user.click(within(vel).getByRole('radio', { name: /Ook titel en naam/ }));
    await user.click(within(vel).getByRole('button', { name: 'Doorgaan' }));
    const klaar = await screen.findByRole('dialog', { name: 'Meldingen staan aan' });
    expect(nep.log).toEqual(['vraag', 'abonneer']);
    expect(within(klaar).getByText('Meldingen staan aan op deze iPhone.')).toBeInTheDocument();
    await user.click(within(klaar).getByRole('button', { name: 'Stuur een testmelding' }));
    expect(await within(klaar).findByText('Proefmelding verstuurd. Hij komt zo binnen.')).toBeInTheDocument();
    await user.click(within(klaar).getByRole('button', { name: 'Stuur een testmelding' }));
    expect(await within(klaar).findByText(/één proefmelding per minuut/)).toBeInTheDocument();
    await user.click(within(klaar).getByRole('button', { name: 'Klaar' }));

    expect(screen.getByRole('switch', { name: 'Meldingen' })).toBeChecked();
    expect(screen.getByRole('group', { name: 'Waarover' })).toBeEnabled();
    expect(screen.queryByText('Zet meldingen aan om te kiezen waarover.')).not.toBeInTheDocument();
    // De keuze "details" is vastgelegd.
    expect(screen.getByRole('button', { name: /Stille uren en vergrendelscherm: .*met details/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Persoonlijk/ }));
    expect(screen.getByRole('button', { name: 'Meldingen: Aan op deze iPhone' })).toBeInTheDocument();
  });

  it('kort blijft kort: Doorgaan zonder te kiezen legt "kort" vast', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));
    await user.click(await screen.findByRole('button', { name: 'Klaar' }));
    expect(screen.getByRole('button', { name: /Stille uren en vergrendelscherm: .*zonder details/ })).toBeInTheDocument();
  });

  it('een soort wijzigen slaat direct op en zegt "Opgeslagen"', async () => {
    nep = nepToestel({ toestemming: 'granted' });
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));
    await user.click(await screen.findByRole('button', { name: 'Klaar' }));
    await user.click(screen.getByRole('button', { name: /^Afspraken:/ }));
    expect(window.location.hash).toBe('#/instellingen/meldingen/afspraken');
    // Zeven keuzes, zonder 10 minuten (ontwerp §5.4).
    const lijst = screen.getByRole('group', { name: 'Afspraken met een tijd' });
    expect(within(lijst).getAllByRole('checkbox')).toHaveLength(7);
    // Minstens één moment blijft aan; er kan er een bij.
    expect(within(lijst).getByRole('checkbox', { name: '30 minuten van tevoren' })).toBeDisabled();
    await user.click(within(lijst).getByRole('checkbox', { name: '1 uur van tevoren' }));
    expect(await screen.findByText('Opgeslagen')).toBeInTheDocument();
    // Hele dag: de avond ervoor krijgt een passende tijd.
    await user.click(screen.getByRole('radio', { name: 'De avond ervoor' }));
    expect(screen.getByRole('combobox', { name: 'Tijd de avond ervoor' })).toHaveValue('19:00');
    await user.click(screen.getByRole('button', { name: /Meldingen/ }));
    expect(screen.getByRole('button', { name: 'Afspraken: 30 min en 1 uur van tevoren' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Taken:/ }));
    await user.click(screen.getByRole('switch', { name: 'Een taak voor jou' }));
    expect(screen.getByRole('switch', { name: 'Een taak voor jou' })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: /Meldingen/ }));
    expect(screen.getByRole('button', { name: 'Hoeveel meldingen: Mijn voorkeuren' })).toBeInTheDocument();
  });

  it('profiel: Gebalanceerd als begin, wisselen vult de onderwerpen in, eigen tijden blijven staan', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen/meldingen/profiel');
    render(<App />);
    expect(await screen.findByRole('radio', { name: /^Gebalanceerd/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Mijn voorkeuren/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Alles volgen/ }));
    expect(await screen.findByText('Opgeslagen')).toBeInTheDocument();
    act(() => { window.location.hash = '#/instellingen/meldingen'; });
    expect(await screen.findByRole('button', { name: 'Vakanties: De avond voor vertrek' })).toBeInTheDocument();
    act(() => { window.location.hash = '#/instellingen/meldingen/profiel'; });
    await user.click(await screen.findByRole('radio', { name: /^Rustig/ }));
    act(() => { window.location.hash = '#/instellingen/meldingen'; });
    expect(await screen.findByRole('button', { name: 'Vakanties: Uit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Afspraken: 30 min van tevoren' })).toBeInTheDocument();
  });

  it('pauze: een uur stil met de eindtijd erbij, en meteen weer te stoppen', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen/meldingen/pauze');
    render(<App />);
    expect(await screen.findByText('Even geen meldingen, op al je toestellen.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '1 uur' }));
    expect(await screen.findByText(/^Gepauzeerd\. Tot (morgen )?\d{1,2}:\d{2} krijg je geen meldingen\.$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pauze stoppen' }));
    expect(await screen.findByText('Even geen meldingen, op al je toestellen.')).toBeInTheDocument();
  });

  it('toont niets wat nog niet werkt: geen meldingenlijst, wijzigingen of dagoverzicht', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    expect(document.body.textContent).not.toMatch(/dagoverzicht|weekoverzicht|in de app|geannuleerd|afgerond|boodschappen:/i);
  });

  it('uit op dit toestel en weer aan, zonder opnieuw te vragen', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));
    await user.click(await screen.findByRole('button', { name: 'Klaar' }));
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Meldingen' })).not.toBeChecked());
    expect(screen.getByRole('group', { name: 'Waarover' })).toBeDisabled();
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Meldingen' })).toBeChecked());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(nep.log.filter(x => x === 'vraag')).toHaveLength(1);
  });

  it('geweigerd: de schakelaar blijft uit, met één zin hoe je het terugdraait; niet opnieuw vragen', async () => {
    nep = nepToestel({ antwoord: 'denied' });
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('switch', { name: 'Meldingen' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Meldingen' })).toBeDisabled();
    expect(screen.getByText(/Je hebt meldingen geweigerd\. Thuisplanner vraagt het niet opnieuw\. Zet ze aan in Instellingen → Meldingen → Thuisplanner/)).toBeInTheDocument();
    expect(nep.log).toEqual(['vraag']);
  });

  it('iPhone buiten het beginscherm: één blok in plaats van de schakelaar', async () => {
    nep = nepToestel({ ondersteund: false, beginscherm: true, toestemming: 'niet-ondersteund' });
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    expect(screen.queryByRole('switch', { name: 'Meldingen' })).not.toBeInTheDocument();
    expect(screen.getByText(/Op de iPhone werken meldingen als je Thuisplanner op je beginscherm zet\. Tik op Deel en kies 'Zet op beginscherm'\./)).toBeInTheDocument();
  });

  it('een browser zonder push: een rustige regel, geen schakelaar', async () => {
    nep = nepToestel({ ondersteund: false, toestemming: 'niet-ondersteund', label: 'Computer' });
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    expect(screen.getByRole('heading', { name: 'Op deze computer' })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Meldingen' })).not.toBeInTheDocument();
    expect(screen.getByText(/Deze browser kan geen meldingen tonen/)).toBeInTheDocument();
  });

  it('rust: stille uren en de keuze kort/details, met de uitleg voor de iPhone', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen/meldingen/rust');
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Stille uren en vergrendelscherm' })).toBeInTheDocument();
    expect(screen.getByText('Herinneringen voor afspraken die zelf in je stille uren vallen, komen wel.')).toBeInTheDocument();
    expect(screen.getByText(/Toon voorvertoning/)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Van' }), '23:00');
    expect(await screen.findByText('Opgeslagen')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Stille uren' }));
    expect(screen.getByRole('combobox', { name: 'Van' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Meldingen/ }));
    expect(screen.getByRole('button', { name: 'Stille uren en vergrendelscherm: Geen stille uren · zonder details' })).toBeInTheDocument();
  });

  it('standaard meldingen herstellen, na één bevestiging', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen/meldingen/rust');
    render(<App />);
    await user.click(await screen.findByRole('radio', { name: /Ook titel en naam/ }));
    await user.click(screen.getByRole('button', { name: /Meldingen/ }));
    await user.click(screen.getByRole('button', { name: 'Standaard meldingen herstellen' }));
    const vraag = screen.getByRole('dialog', { name: 'Standaard meldingen herstellen?' });
    expect(within(vraag).getByText(/Je keuzes voor meldingen gaan terug naar de standaard/)).toBeInTheDocument();
    await user.click(within(vraag).getByRole('button', { name: 'Herstellen' }));
    expect(screen.getByRole('button', { name: /Stille uren en vergrendelscherm: .*zonder details/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Standaard meldingen herstellen' })).toBeDisabled();
  });

  it('je toestellen: dit toestel gemarkeerd, verwijderen zegt het abonnement op, alles uit bewaart je keuzes', async () => {
    const user = userEvent.setup();
    render(<App />);
    await naarMeldingen(user);
    await user.click(screen.getByRole('switch', { name: 'Meldingen' }));
    await user.click(screen.getByRole('button', { name: 'Doorgaan' }));
    await user.click(await screen.findByRole('button', { name: 'Klaar' }));
    // Met één toestel geen link (ontwerp §5.2); het adres werkt wel.
    expect(screen.queryByRole('button', { name: /Je toestellen/ })).not.toBeInTheDocument();
    act(() => { window.location.hash = '#/instellingen/meldingen/toestellen'; });
    expect(await screen.findByRole('switch', { name: 'iPhone' })).toBeChecked();
    expect(screen.getByText(/Dit toestel · nog niet bereikt/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Alle meldingen uit' }));
    expect(await screen.findByText(/Meldingen staan uit op al je toestellen/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Meldingen weer aan' }));
    await user.click(screen.getByRole('button', { name: 'iPhone (dit toestel) verwijderen' }));
    expect(await screen.findByText('Nog geen toestellen.')).toBeInTheDocument();
    expect(nep.log).toContain('zegOp');
  });

  it('een account dat niet meedoet (geen soorten) ziet niets van meldingen', async () => {
    const { geheugenApi: echt } = await vi.importActual<typeof import('../src/lib/meldingen/api')>('../src/lib/meldingen/api');
    const api = echt({ beschikbaar: { actief: true, soorten: [] } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: 'a', voorkeuren: null, aan: true, opslag: geheugenOpslag() }));
    await waitFor(() => expect(result.current?.geladen).toBe(true));
    expect(result.current?.zichtbaar).toBe(false);
  });
});

describe('adressen uit een melding (contract §7)', () => {
  it('#/agenda/<id>/<datum> opent die afspraak op die dag; ook een keer van een reeks', async () => {
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20&van=melding#/agenda/a-voetbal/2026-10-10');
    render(<App />);
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Zaterdag 10 oktober.*13:00 – 14:30.*Sportpark Noord/);
    expect(window.location.hash).toBe('#/agenda');
    expect(screen.getByRole('tab', { name: 'Dag' })).toHaveAttribute('aria-selected', 'true');
  });

  it('een keer van een herhalende afspraak', async () => {
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/agenda/a-zwem/2026-10-17');
    render(<App />);
    expect(await screen.findByRole('dialog')).toHaveTextContent(/Zaterdag 17 oktober.*09:15 – 10:00.*Sportfondsenbad/);
  });

  it('#/taak/<id> opent die taak in de takenweergave', async () => {
    window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/taak/t-plant');
    render(<App />);
    expect(await screen.findByRole('dialog', { name: 'Taak' })).toHaveTextContent(/Wie pakt het op Lotte/);
    expect(screen.getByRole('tab', { name: 'Taken' })).toHaveAttribute('aria-selected', 'true');
  });

  it('weg, onbekend of een privé-afspraak van een ander: één rustige regel, zonder te verraden wat het was', async () => {
    for (const [adres, regel] of [
      ['#/agenda/bestaat-niet/2026-10-10', 'Deze afspraak is er niet (meer).'],
      ['#/agenda/a-bezet/2026-10-10', 'Deze afspraak is er niet (meer).'],
      ['#/agenda/a-zwem/2026-10-11', 'Deze afspraak is er niet (meer).'],
      ['#/taak/bestaat-niet', 'Deze taak is er niet (meer).'],
    ] as const) {
      window.history.replaceState(null, '', `/?nu=2026-10-10T11:20${adres}`);
      const r = render(<App />);
      expect(await screen.findByText(regel)).toBeInTheDocument();
      // Geen venster, ook geen "Bezet"-venster: dezelfde regel als bij een onbekend id.
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      r.unmount();
    }
  });
});

describe('bij elke start en bij uitloggen (ontwerp §6.6)', () => {
  const ACCOUNT = 'acc-1';
  async function metToestel(api: MeldingenApi, opslag: Storage | ReturnType<typeof geheugenOpslag>) {
    const r = await api.registreer({ endpoint: APPLE, p256dh: P256DH, auth: AUTH }, 'iPhone', 'Europe/Amsterdam');
    if (!r.ok) throw new Error('registreren');
    opslag.setItem(`thuisplanner-meldingen:${ACCOUNT}`, JSON.stringify({ id: r.data.id, hash: r.data.endpointHash }));
    return r.data;
  }

  it('touch bij de start; de server kent dit toestel: aan', async () => {
    const log: string[] = [];
    const api = geheugenApi({ log: x => log.push(x) });
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
    expect(log).toContain('touch_push_device');
    expect(nep.log).toEqual([]);   // niets gevraagd, niets opnieuw
  });

  it('toestemming ingetrokken in de telefoon: het toestel weg bij de server en het abonnement opgezegd', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    nep = nepToestel({ toestemming: 'denied', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(api.inhoud()).toHaveLength(0));
    expect(nep.log).toEqual(['zegOp']);
    expect(leesMerkje(opslag, ACCOUNT)).toBeNull();
    expect(result.current?.stand).toBe('geweigerd');
  });

  it('de server kent het toestel niet meer: stil opnieuw registreren, alleen als dit account het had aangezet', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    opslag.setItem(`thuisplanner-meldingen:${ACCOUNT}`, JSON.stringify({ id: 'oud', hash: 'oud' }));
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
    expect(api.inhoud()).toHaveLength(1);
    expect(leesMerkje(opslag, ACCOUNT)?.hash).toBe(await endpointHash(APPLE));

    // Zonder merkje (bijvoorbeeld een abonnement van de pushproef): nooit vanzelf een meldingentoestel.
    const api2 = geheugenApi();
    const r2 = renderHook(() => useMeldingen({ api: api2, toestel: nep.toestel, account: 'ander', voorkeuren: null, aan: true, opslag: geheugenOpslag() }));
    await waitFor(() => expect(r2.result.current?.stand).toBe('uit'));
    expect(api2.inhoud()).toHaveLength(0);
  });

  it('review PR #98 (P2): een nieuw endpoint voor een toestel dat uit stond, blijft uit (nooit stil weer aan)', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    const oud = await metToestel(api, opslag);   // het oude endpoint (APPLE), met merkje
    await api.zetAan(oud.id, false);              // de gebruiker zette meldingen op dit toestel uit
    const NIEUW = `${APPLE}-vernieuwd`;
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: NIEUW, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    const nieuweHash = await endpointHash(NIEUW);
    await waitFor(() => expect(leesMerkje(opslag, ACCOUNT)?.hash).toBe(nieuweHash));
    await waitFor(() => expect(result.current?.stand).toBe('uit'));
    expect(api.inhoud()).toEqual([expect.objectContaining({ enabled: false, hash: nieuweHash })]);
  });

  it('review PR #98 (P2): mislukt het stil opnieuw registreren door het netwerk, dan opnieuw zodra er weer verbinding is', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    const NIEUW = `${APPLE}-vernieuwd`;
    const registreer = api.registreer;
    let offline = true;
    api.registreer = async (...a) => (offline ? { ok: false, fout: { code: 'NETWERK' } } : registreer(...a));
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: NIEUW, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.zichtbaar).toBe(true));
    await new Promise(r => setTimeout(r, 50));
    expect(result.current?.stand).toBe('laden');
    offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
    expect(leesMerkje(opslag, ACCOUNT)?.hash).toBe(await endpointHash(NIEUW));
  });

  it('een blijvende fout bij het stil opnieuw registreren: de regel "Meldingen opnieuw aanzetten", geen eeuwig laden', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    api.registreer = async () => ({ ok: false, fout: { code: '22023' } });
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: `${APPLE}-vernieuwd`, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('opnieuw'));
  });

  it('abonnement weg maar toestemming nog aan: stil opnieuw abonneren', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    nep = nepToestel({ toestemming: 'granted', sub: null });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
    expect(nep.log).toEqual(['abonneer']);
  });

  it('lukt opnieuw abonneren niet, dan één rustige regel: "Meldingen opnieuw aanzetten"', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    nep = nepToestel({ toestemming: 'granted', sub: null });
    nep.toestel.abonneer = async () => null;
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('opnieuw'));
  });

  it('uitloggen: eerst unregister_push_device, dan unsubscribe; daarna geen merkje meer', async () => {
    const log: string[] = [];
    const api = geheugenApi({ log: x => log.push(x) });
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const volgorde: string[] = [];
    const zegOp = nep.toestel.zegOp;
    nep.toestel.zegOp = async () => { volgorde.push('unsubscribe'); await zegOp(); };
    const verwijder = api.verwijder;
    api.verwijder = async id => { volgorde.push('unregister_push_device'); return verwijder(id); };
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
    await act(async () => { await result.current!.afmelden(); });
    expect(volgorde).toEqual(['unregister_push_device', 'unsubscribe']);
    expect(api.inhoud()).toHaveLength(0);
    expect(leesMerkje(opslag, ACCOUNT)).toBeNull();
  });

  it('review PR #98 (P1): overal uitloggen haalt ook de andere pushtoestellen van dit account weg', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    const ander = await api.registreer({ endpoint: 'https://fcm.googleapis.com/fcm/send/ander-toestel', p256dh: P256DH, auth: AUTH }, 'Android', 'Europe/Amsterdam');
    expect(ander.ok).toBe(true);
    expect(api.inhoud()).toHaveLength(2);
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    await afmeldenToestel({ api, toestel: nep.toestel, account: ACCOUNT, opslag, alleToestellen: true });
    expect(api.inhoud()).toHaveLength(0);
    expect(nep.log).toContain('zegOp');
    expect(leesMerkje(opslag, ACCOUNT)).toBeNull();
  });

  it('gewoon uitloggen laat de andere toestellen staan', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    await api.registreer({ endpoint: 'https://fcm.googleapis.com/fcm/send/ander-toestel', p256dh: P256DH, auth: AUTH }, 'Android', 'Europe/Amsterdam');
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    await afmeldenToestel({ api, toestel: nep.toestel, account: ACCOUNT, opslag });
    expect(api.inhoud()).toHaveLength(1);
  });

  it('uitloggen blijft nooit hangen op een trage verbinding', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const api = geheugenApi();
      const opslag = geheugenOpslag();
      await metToestel(api, opslag);
      nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
      const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
      await waitFor(() => expect(result.current?.stand).toBe('aan'));
      api.toestellen = () => new Promise(() => undefined);   // de server antwoordt nooit
      let klaar = false;
      const afmelding = result.current!.afmelden().then(() => { klaar = true; });
      await act(async () => { await vi.advanceTimersByTimeAsync(AFMELDEN_MS + 2 * ZEG_OP_MS + 10); });
      await afmelding;
      expect(klaar).toBe(true);
      expect(leesMerkje(opslag, ACCOUNT)).toBeNull();
      // Review PR #98 (P1): ook zonder antwoord van de server is het abonnement op dit toestel opgezegd.
      expect(nep.log).toContain('zegOp');
    } finally { vi.useRealTimers(); }
  });

  it('review PR #98 (P1): een abonnement dat de server zeker niet aan dit account koppelt, blijft bij uitloggen staan', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('uit'));
    await act(async () => { await result.current!.afmelden(); });
    expect(nep.log).not.toContain('zegOp');
  });

  it('review PR #98 (P2): mislukt de startcontrole, dan opnieuw zodra er weer verbinding is', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    const beschikbaar = api.beschikbaar;
    let offline = true;
    api.beschikbaar = async () => (offline ? { ok: false, fout: { code: 'NETWERK' } } : beschikbaar());
    nep = nepToestel({ toestemming: 'default', sub: null });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.geladen).toBe(true));
    expect(result.current?.zichtbaar).toBe(false);
    offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(result.current?.zichtbaar).toBe(true));
  });

  it('review PR #98 (P2): mislukt my_push_devices, dan geen "Uit" maar laden, en opnieuw zodra er weer verbinding is', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    await metToestel(api, opslag);
    const toestellen = api.toestellen;
    let offline = true;
    api.toestellen = async hash => (offline ? { ok: false, fout: { code: 'NETWERK' } } : toestellen(hash));
    nep = nepToestel({ toestemming: 'granted', sub: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren: null, aan: true, opslag }));
    await waitFor(() => expect(result.current?.zichtbaar).toBe(true));
    await new Promise(r => setTimeout(r, 50));
    expect(result.current?.stand).toBe('laden');   // nooit een ingeschakeld toestel als "Uit"
    offline = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(result.current?.stand).toBe('aan'));
  });

  it('review PR #98 (P2): lukt het vastleggen van de inhoud niet, dan geen toestel en meldingen.aan blijft zoals het was', async () => {
    const api = geheugenApi();
    const opslag = geheugenOpslag();
    nep = nepToestel({ toestemming: 'default', antwoord: 'granted', sub: null });
    const zet = vi.fn(async () => false);
    const voorkeuren = { voorkeuren: { ...STANDAARD, meldingen: { ...STANDAARD.meldingen, 'meldingen.aan': false } }, bijStart: null,
      kanWijzigen: true, reden: null, zet, herstel: async () => true } as unknown as VoorkeurenToegang;
    const { result } = renderHook(() => useMeldingen({ api, toestel: nep.toestel, account: ACCOUNT, voorkeuren, aan: true, opslag }));
    await waitFor(() => expect(result.current?.stand).toBe('uit'));
    let uitkomst = '';
    await act(async () => { uitkomst = await result.current!.aanzetten('details'); });
    expect(uitkomst).toBe('fout');
    expect(api.inhoud()).toHaveLength(0);
    expect(nep.log).not.toContain('abonneer');
    expect(zet).toHaveBeenCalledTimes(1);
    expect(zet).toHaveBeenCalledWith('meldingen.inhoud', 'details');
  });
});
