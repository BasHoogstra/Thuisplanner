// Pushmeldingen fase 1, spoor 1c: de voorkeurssleutels (contract §2), de RPC-laag (contract §3 en §8) en de
// nabootsing in het geheugen, plus de vaste labels en teksten. Pure regels, zonder scherm.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  heledagTijd, hersteld, isGeldig, isStandaard, kwartieren, MELDING_SLEUTELS, MELDINGEN_STANDAARD, meldingenStandaard, metWaarde,
  SLEUTELS, STANDAARD, uitOpslag,
} from '../src/lib/voorkeuren';
import { endpointHash, geheugenApi, isGeldigeSleutels, isTijdzone, isToegelatenEndpoint, serverApi } from '../src/lib/meldingen/api';
import { labelVan } from '../src/lib/meldingen/toestel';
import { afsprakenTekst, bereiktTekst, jaarlijksTekst, rustTekst, takenTekst, tijdKort, vakantieTekst } from '../src/screens/Meldingen';

const APPLE = 'https://web.push.apple.com/QGuQyavXutnMH';
const P256DH = `BOr_publiek${'p'.repeat(76)}`;   // het formaat van de database: 80–100 base64url-tekens
const AUTH = 'geheim-auth-0123456';
const sub = (endpoint = APPLE) => ({ endpoint, p256dh: P256DH, auth: AUTH });

describe('voorkeurssleutels meldingen.* (contract §2)', () => {
  it('precies de 18 sleutels van het contract, elk met een geldige standaard', () => {
    expect(MELDING_SLEUTELS.sort()).toEqual([
      'meldingen.aan', 'meldingen.afspraken', 'meldingen.afspraken.heledag', 'meldingen.afspraken.heledag.tijd',
      'meldingen.afspraken.vooraf', 'meldingen.inhoud', 'meldingen.jaarlijks', 'meldingen.jaarlijks.tijd',
      'meldingen.jaarlijks.vooraf', 'meldingen.stil', 'meldingen.stil.tot', 'meldingen.stil.van', 'meldingen.taken',
      'meldingen.taken.tijd', 'meldingen.toegewezen', 'meldingen.vakantie', 'meldingen.vakantie.tijd', 'meldingen.vakantie.vooraf',
    ]);
    for (const k of MELDING_SLEUTELS) expect(isGeldig(k, MELDINGEN_STANDAARD[k])).toBe(true);
    expect(Object.keys(SLEUTELS).filter(k => k.startsWith('meldingen.'))).toHaveLength(18);
  });

  it('vaste waarden: getallen, keuzes en tijden per kwartier binnen het bereik', () => {
    expect(SLEUTELS['meldingen.afspraken.vooraf']).toEqual([0, 5, 10, 15, 30, 60, 120, 1440]);
    expect(SLEUTELS['meldingen.jaarlijks.vooraf']).toEqual([0, 1, 7]);
    expect(SLEUTELS['meldingen.vakantie.vooraf']).toEqual([1, 3, 7]);
    expect(SLEUTELS['meldingen.afspraken.heledag']).toEqual(['uit', 'dag', 'avond']);
    expect(SLEUTELS['meldingen.inhoud']).toEqual(['kort', 'details']);
    expect(kwartieren('06:00', '07:00')).toEqual(['06:00', '06:15', '06:30', '06:45', '07:00']);
    expect(SLEUTELS['meldingen.taken.tijd'][0]).toBe('06:00');
    expect(SLEUTELS['meldingen.taken.tijd'].at(-1)).toBe('21:00');
    expect(SLEUTELS['meldingen.stil.van']).toHaveLength(96);
    expect(isGeldig('meldingen.taken.tijd', '08:10')).toBe(false);
    expect(isGeldig('meldingen.taken.tijd', '05:45')).toBe(false);
    expect(isGeldig('meldingen.afspraken.heledag.tijd', '12:00')).toBe(false);
    expect(isGeldig('meldingen.afspraken.heledag.tijd', '19:30')).toBe(true);
    expect(isGeldig('meldingen.afspraken.vooraf', '30')).toBe(false);   // een getal, geen tekst
    expect(isGeldig('meldingen.aan', 'true')).toBe(false);
  });

  it('ontbreekt een sleutel of is de waarde onbekend, dan geldt de standaard (geen backfill)', () => {
    expect(uitOpslag({}).meldingen).toEqual(MELDINGEN_STANDAARD);
    const v = uitOpslag({ 'meldingen.inhoud': 'details', 'meldingen.afspraken.vooraf': 60, 'meldingen.taken.tijd': '25:00' });
    expect(v.meldingen['meldingen.inhoud']).toBe('details');
    expect(v.meldingen['meldingen.afspraken.vooraf']).toBe(60);
    expect(v.meldingen['meldingen.taken.tijd']).toBe('08:00');
  });

  it('hele dag: een tijd die niet bij de keuze past (wissel op een ander toestel) wordt de standaard van die keuze', () => {
    const m = (heledag: string, tijd: string) => uitOpslag({ 'meldingen.afspraken.heledag': heledag, 'meldingen.afspraken.heledag.tijd': tijd }).meldingen;
    expect(heledagTijd(m('dag', '09:15'))).toBe('09:15');
    expect(heledagTijd(m('avond', '08:00'))).toBe('19:00');
    expect(heledagTijd(m('dag', '20:00'))).toBe('08:00');
    expect(heledagTijd(m('avond', '21:45'))).toBe('21:45');
  });

  it('herstellen: weergave en meldingen elk apart; isStandaard kijkt alleen naar de weergave', () => {
    const v = metWaarde(metWaarde(STANDAARD, 'startscherm', 'agenda'), 'meldingen.inhoud', 'details');
    expect(isStandaard(metWaarde(STANDAARD, 'meldingen.inhoud', 'details'))).toBe(true);
    expect(meldingenStandaard(v)).toBe(false);
    const weergave = hersteld(v, 'weergave');
    expect(weergave.startscherm).toBe('vandaag');
    expect(weergave.meldingen['meldingen.inhoud']).toBe('details');
    const meldingen = hersteld(v, 'meldingen');
    expect(meldingen.startscherm).toBe('agenda');
    expect(meldingenStandaard(meldingen)).toBe(true);
  });
});

describe('teksten op het scherm', () => {
  const m = (o: Record<string, unknown> = {}) => uitOpslag(o).meldingen;
  it('de standaard leest zoals het ontwerp (§5.2)', () => {
    expect(afsprakenTekst(m())).toBe('30 min van tevoren');
    expect(takenTekst(m())).toBe('Om 8:00, als er iets openstaat');
    expect(jaarlijksTekst(m())).toBe('Op de dag om 8:00');
    expect(vakantieTekst(m())).toBe('De avond voor vertrek');
    expect(rustTekst(m())).toBe('22:00–7:00 · zonder details');
  });
  it('andere keuzes en uit', () => {
    expect(afsprakenTekst(m({ 'meldingen.afspraken.vooraf': 1440 }))).toBe('1 dag van tevoren');
    expect(afsprakenTekst(m({ 'meldingen.afspraken': false }))).toBe('Uit');
    expect(vakantieTekst(m({ 'meldingen.vakantie.vooraf': 3, 'meldingen.vakantie.tijd': '09:00' }))).toBe('3 dagen ervoor om 9:00');
    expect(vakantieTekst(m({ 'meldingen.vakantie.tijd': '09:00' }))).toBe('De dag voor vertrek om 9:00');
    expect(rustTekst(m({ 'meldingen.stil': false, 'meldingen.inhoud': 'details' }))).toBe('Geen stille uren · met details');
    expect(tijdKort('07:45')).toBe('7:45');
    expect(tijdKort('19:00')).toBe('19:00');
  });
  it('laatst bereikt: vandaag, gisteren, dagen geleden of nog niet', () => {
    expect(bereiktTekst(null, '2026-12-03')).toBe('nog niet bereikt');
    expect(bereiktTekst(new Date(2026, 11, 3, 9).toISOString(), '2026-12-03')).toBe('vandaag');
    expect(bereiktTekst(new Date(2026, 11, 2, 22).toISOString(), '2026-12-03')).toBe('gisteren');
    expect(bereiktTekst(new Date(2026, 10, 30, 12).toISOString(), '2026-12-03')).toBe('3 dagen geleden');
  });
});

describe('toestel: label en hash', () => {
  it('alleen de vaste labels, nooit een modelnaam', () => {
    expect(labelVan('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)')).toBe('iPhone');
    expect(labelVan('Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X)')).toBe('iPad');
    expect(labelVan('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iPad');
    expect(labelVan('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('Android');
    expect(labelVan('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Computer');
  });
  it('endpoint_hash: lowercase hex SHA-256 van de UTF-8-bytes (zoals de database)', async () => {
    expect(await endpointHash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(await endpointHash(APPLE)).toMatch(/^[0-9a-f]{64}$/);
  });
  it('alleen https en de bekende pushdiensten, hoogstens 1.000 tekens', () => {
    for (const e of [APPLE, 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) {
      expect(isToegelatenEndpoint(e)).toBe(true);
    }
    for (const e of ['http://web.push.apple.com/x', 'https://push.apple.com.example.com/x', 'https://example.com/x', 'https://fcm.googleapis.com:8443/x',
      `https://fcm.googleapis.com/${'x'.repeat(1000)}`, 'niet-een-adres',
      // Integratie 1d: zo streng als register_push_device (geen gebruiker, geen backslash, een subdomein bij Apple).
      'https://iemand@web.push.apple.com/x', 'https://web.push.apple.com/a\\b', 'https://push.apple.com/x', 'https://fcm.googleapis.com/a b']) {
      expect(isToegelatenEndpoint(e)).toBe(false);
    }
  });
  it('integratie 1d: de sleutels en de tijdzone in het formaat van de database, anders 22023 (net als register_push_device)', async () => {
    expect(isGeldigeSleutels({ p256dh: P256DH, auth: AUTH })).toBe(true);
    expect(isGeldigeSleutels({ p256dh: `${P256DH}==`, auth: `${AUTH}=` })).toBe(true);
    for (const s of [{ p256dh: 'BE2E-publiek', auth: AUTH }, { p256dh: P256DH, auth: 'e2e-auth' }, { p256dh: `${P256DH}+/`, auth: AUTH },
      { p256dh: 'x'.repeat(101), auth: AUTH }, { p256dh: P256DH, auth: 'a'.repeat(41) }]) {
      expect(isGeldigeSleutels(s)).toBe(false);
    }
    expect(isTijdzone('Europe/Amsterdam')).toBe(true);
    expect(isTijdzone('Europa/Nergens')).toBe(false);
    const api = geheugenApi();
    expect(await api.registreer({ endpoint: APPLE, p256dh: 'BE2E-publiek', auth: 'e2e-auth' }, 'iPhone', 'Europe/Amsterdam'))
      .toEqual({ ok: false, fout: { code: '22023' } });
    expect(await api.registreer(sub(), 'iPhone', 'Europa/Nergens')).toEqual({ ok: false, fout: { code: '22023' } });
    expect((await api.registreer(sub(), 'iPhone', 'Europe/Amsterdam')).ok).toBe(true);
  });
});

describe('RPC\'s naar de server (contract §3)', () => {
  function nepClient(antwoord: (rpc: string, args: unknown) => { data: unknown; error: unknown }) {
    const rpc = vi.fn(async (naam: string, args?: unknown) => antwoord(naam, args));
    return { rpc, client: { rpc } as unknown as SupabaseClient };
  }

  it('de namen en parameters van het contract; de uitvoer zonder endpoint of sleutels', async () => {
    const { rpc, client } = nepClient(naam => ({
      register_push_device: { data: [{ id: 'd1', endpoint_hash: 'h1' }], error: null },
      touch_push_device: { data: false, error: null },
      meldingen_beschikbaar: { data: [{ actief: true, soorten: ['s1', 's3', 'x9'] }], error: null },
      my_push_devices: { data: [{ id: 'd1', label: 'iPhone', enabled: true, last_ok_at: null, is_dit_toestel: true, endpoint: 'lek' }], error: null },
    } as Record<string, { data: unknown; error: unknown }>)[naam] ?? { data: null, error: null });
    const api = serverApi(client);
    expect(await api.registreer(sub(), 'iPhone', 'Europe/Amsterdam')).toEqual({ ok: true, data: { id: 'd1', endpointHash: 'h1' } });
    expect(rpc).toHaveBeenLastCalledWith('register_push_device', { p_endpoint: APPLE, p_p256dh: P256DH, p_auth: AUTH, p_label: 'iPhone', p_timezone: 'Europe/Amsterdam' });
    expect(await api.touch('h1', 'Europe/Amsterdam')).toEqual({ ok: true, data: false });
    expect(rpc).toHaveBeenLastCalledWith('touch_push_device', { p_endpoint_hash: 'h1', p_timezone: 'Europe/Amsterdam' });
    expect(await api.beschikbaar()).toEqual({ ok: true, data: { actief: true, soorten: ['s1', 's3'] } });
    const lijst = await api.toestellen('h1');
    expect(lijst).toEqual({ ok: true, data: [{ id: 'd1', label: 'iPhone', enabled: true, lastOkAt: null, isDitToestel: true }] });
    expect(rpc).toHaveBeenLastCalledWith('my_push_devices', { p_endpoint_hash: 'h1' });
    await api.zetAan('d1', false);
    expect(rpc).toHaveBeenLastCalledWith('set_push_device_enabled', { p_id: 'd1', p_enabled: false });
    await api.verwijder('d1');
    expect(rpc).toHaveBeenLastCalledWith('unregister_push_device', { p_id: 'd1' });
    await api.proefmelding('h1');
    expect(rpc).toHaveBeenLastCalledWith('stuur_proefmelding', { p_endpoint_hash: 'h1' });
  });

  it('foutcodes: TPM01 uit een RAISE (P0001), een eigen code, of geen verbinding', async () => {
    const tpm = serverApi(nepClient(() => ({ data: null, error: { code: 'P0001', message: 'TPM01' } })).client);
    expect(await tpm.proefmelding('h')).toEqual({ ok: false, fout: { code: 'TPM01' } });
    const ongeldig = serverApi(nepClient(() => ({ data: null, error: { code: '22023', message: 'onbekend endpoint' } })).client);
    expect(await ongeldig.registreer(sub(), 'iPhone', 'Europe/Amsterdam')).toEqual({ ok: false, fout: { code: '22023' } });
    const weg = serverApi({ rpc: async () => { throw new TypeError('Failed to fetch'); } } as unknown as SupabaseClient);
    expect(await weg.touch('h', 'x')).toEqual({ ok: false, fout: { code: 'NETWERK' } });
  });
});

describe('nabootsing in het geheugen', () => {
  it('registreren, herkennen via de hash, aan/uit en verwijderen; nooit het endpoint terug', async () => {
    const api = geheugenApi();
    const r = await api.registreer(sub(), 'iPhone', 'Europe/Amsterdam');
    expect(r.ok).toBe(true);
    const hash = await endpointHash(APPLE);
    expect(r.ok && r.data.endpointHash).toBe(hash);
    expect(await api.touch(hash, 'Europe/Brussels')).toEqual({ ok: true, data: true });
    expect(await api.touch('onbekend', 'x')).toEqual({ ok: true, data: false });
    const lijst = await api.toestellen(hash);
    expect(lijst.ok && lijst.data).toEqual([{ id: expect.any(String), label: 'iPhone', enabled: true, lastOkAt: null, isDitToestel: true }]);
    expect(JSON.stringify(lijst)).not.toContain('apple.com');
    const id = lijst.ok ? lijst.data[0].id : '';
    await api.zetAan(id, false);
    expect(api.inhoud()[0]).toMatchObject({ enabled: false, tijdzone: 'Europe/Brussels' });
    // Opnieuw registreren (hetzelfde endpoint): hetzelfde toestel, weer aan.
    await api.registreer(sub(), 'iPhone', 'Europe/Amsterdam');
    expect(api.inhoud()).toHaveLength(1);
    expect(api.inhoud()[0].enabled).toBe(true);
    expect(await api.verwijder(id)).toEqual({ ok: true, data: undefined });
    expect(await api.verwijder('bestaat-niet')).toEqual({ ok: true, data: undefined });   // geen fout, niets gebeurt
    expect(api.inhoud()).toHaveLength(0);
  });

  it('weigert een onbekende pushdienst en een vrij label (22023)', async () => {
    const api = geheugenApi();
    expect(await api.registreer(sub('https://example.com/x'), 'iPhone', 'Europe/Amsterdam')).toEqual({ ok: false, fout: { code: '22023' } });
    expect(await api.registreer(sub(), 'iPhone 15 Pro' as never, 'Europe/Amsterdam')).toEqual({ ok: false, fout: { code: '22023' } });
  });

  it('hoogstens 10 toestellen: het oudste valt weg', async () => {
    const api = geheugenApi();
    for (let i = 0; i < 11; i++) await api.registreer(sub(`https://fcm.googleapis.com/fcm/send/${i}`), 'Android', 'Europe/Amsterdam');
    expect(api.inhoud()).toHaveLength(10);
    expect(api.inhoud().map(t => t.id)).not.toContain('toestel-1');
  });

  it('één proefmelding per minuut per toestel (TPM01)', async () => {
    let klok = 1_000_000;
    const api = geheugenApi({ nu: () => klok });
    await api.registreer(sub(), 'iPhone', 'Europe/Amsterdam');
    const hash = await endpointHash(APPLE);
    expect((await api.proefmelding(hash)).ok).toBe(true);
    expect(await api.proefmelding(hash)).toEqual({ ok: false, fout: { code: 'TPM01' } });
    klok += 60_000;
    expect((await api.proefmelding(hash)).ok).toBe(true);
    expect(await api.proefmelding('onbekend')).toEqual({ ok: false, fout: { code: '42501' } });
  });

  it('meldingen_beschikbaar volgt de instelling: leeg als het account niet meedoet', async () => {
    const api = geheugenApi({ beschikbaar: { actief: true, soorten: [] } });
    expect(await api.beschikbaar()).toEqual({ ok: true, data: { actief: true, soorten: [] } });
    api.zetBeschikbaar({ actief: false, soorten: ['s1'] });
    expect(await api.beschikbaar()).toEqual({ ok: true, data: { actief: false, soorten: ['s1'] } });
  });
});
