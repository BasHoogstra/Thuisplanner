// Werkpakket A (13 december 2026): Bas en Sanne zagen in de boodschappenlijst een net afgevinkt product heel kort
// terugkomen en dan pas verdwijnen. Oorzaak: een ophaalronde die al liep vóórdat de server het vinkje had (een seintje,
// het vangnet van 30 s, een eerdere eigen wijziging of een wijziging van de partner), kwam pas ná het afvinken binnen en
// verving de optimistische stand door de oude serverrij. De volgende ronde zette het vinkje weer goed: de flikkering.
//
// Deze tests draaien de synchronisatiemodule tegen een kleine nagebootste Supabase-server (geen netwerk), met poorten om
// antwoorden op te houden. Per toestel wordt elke stand die de app te zien krijgt vastgelegd. Acceptatiecriterium: een
// boodschap die succesvol is afgevinkt, verschijnt daarna niet opnieuw op de lijst (tot iemand hem bewust weer openzet).
// Vier situaties: normaal gebruik, een vertraagde verbinding, offline en beide partners tegelijk.
import { afterEach, describe, expect, it } from 'vitest';
import { maakSync, STATUS } from '../../sync/thuisplanner-sync.js';

const H = '00000000-0000-4000-8000-0000000000a1';

interface Rij { id: string; household_id: string; name: string; checked_at: string | null; deferred: boolean; version: number;
  created_at: string; updated_at: string; deleted_at: string | null }
type Antwoord = { data: unknown; error: unknown; status?: number };

function poort() {
  let open!: () => void;
  const p = new Promise<void>(r => { open = r; });
  return { p, open };
}

/** De nagebootste server: één tabel shopping_items met versies, gedeeld door alle toestellen, en seintjes zoals Realtime. */
function nepServer(namen: string[]) {
  const rijen = new Map<string, Rij>();
  namen.forEach((name, i) => {
    const id = `00000000-0000-4000-8000-00000000000${i + 1}`;
    rijen.set(id, { id, household_id: H, name, checked_at: null, deferred: false, version: 1,
      created_at: '2026-12-13T08:00:00Z', updated_at: '2026-12-13T08:00:00Z', deleted_at: null });
  });
  const toestellen: { seintje: (b: unknown) => void; net: Net }[] = [];
  const kopie = (r: Rij) => ({ ...r });

  interface Net {
    uit: boolean;                    // geen verbinding: elk verzoek faalt met een netwerkfout
    leesPoort: Promise<void> | null; // antwoorden op leesverzoeken komen pas binnen als de poort opengaat
    schrijfPoort: Promise<void> | null; // een wijziging bereikt de server pas als de poort opengaat
    seintjePoort: Promise<void> | null; // seintjes komen pas binnen als de poort opengaat
    gelezen: number;                 // aantal momentopnamen van shopping_items (de server las op dat moment)
  }

  function client() {
    const net: Net = { uit: false, leesPoort: null, schrijfPoort: null, seintjePoort: null, gelezen: 0 };
    const netwerkFout: Antwoord = { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
    const keten = (tabel: string) => {
      const filters: [string, string, unknown][] = [];
      let wijziging: Partial<Rij> | null = null;
      const k: Record<string, unknown> = {};
      k.select = () => k;
      k.update = (v: Partial<Rij>) => { wijziging = v; return k; };
      k.eq = (c: string, v: unknown) => { filters.push(['eq', c, v]); return k; };
      k.is = (c: string, v: unknown) => { filters.push(['is', c, v]); return k; };
      k.gt = (c: string, v: unknown) => { filters.push(['gt', c, v]); return k; };
      for (const m of ['or', 'in', 'order', 'limit']) k[m] = () => k;
      const past = (r: Rij) => filters.every(([op, c, v]) => {
        const w = (r as unknown as Record<string, unknown>)[c];
        return op === 'eq' ? w === v : op === 'is' ? w === v : String(w) > String(v);
      });
      const voer = async (): Promise<Antwoord> => {
        if (net.uit) return netwerkFout;
        if (wijziging) {
          if (net.schrijfPoort) await net.schrijfPoort;
          if (net.uit) return netwerkFout;
          const r = tabel === 'shopping_items' ? [...rijen.values()].find(past) : undefined;
          if (!r) return { data: [], error: null, status: 200 };   // 0 rijen: verouderde versie (conflict)
          Object.assign(r, wijziging, { version: r.version + 1, updated_at: new Date().toISOString() });
          const sein = { payload: { t: 'shopping_items', id: r.id, v: r.version, op: 'UPDATE' } };
          for (const t of toestellen) {
            void (async () => { if (t.net.seintjePoort) await t.net.seintjePoort; if (!t.net.uit) t.seintje(sein); })();
          }
          return { data: [{ id: r.id, version: r.version }], error: null, status: 200 };
        }
        // Lezen: de server neemt nu een momentopname; het antwoord kan daarna nog onderweg zijn.
        const data = tabel === 'shopping_items' ? [...rijen.values()].filter(past).sort((a, b) => a.id.localeCompare(b.id)).map(kopie) : [];
        if (tabel === 'shopping_items') net.gelezen++;
        if (net.leesPoort) await net.leesPoort;
        if (net.uit) return netwerkFout;
        return { data, error: null, status: 200 };
      };
      k.then = (ok: (r: Antwoord) => unknown, fout?: (e: unknown) => unknown) => voer().then(ok, fout);
      return k;
    };
    const toestel = { seintje: (_b: unknown) => {}, net };
    toestellen.push(toestel);
    const kanaal = {
      state: 'joined',
      on: (_t: string, _f: unknown, cb: (b: unknown) => void) => { toestel.seintje = cb; return kanaal; },
      subscribe: (cb: (s: string) => void) => { cb('SUBSCRIBED'); return kanaal; },
      unsubscribe: async () => 'ok',
    };
    const supabase = {
      rpc: async (naam: string): Promise<Antwoord> => {
        if (net.uit) return netwerkFout;
        if (naam === 'my_memberships') return { data: [{ household_id: H, member_id: 'm-1', role: 'owner' }], error: null };
        if (naam === 'household_channel') return { data: `household:${H}:1`, error: null };
        return { data: [], error: null };
      },
      from: (t: string) => keten(t),
      channel: () => kanaal,
      removeChannel: async () => 'ok',
      getChannels: () => [],
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u-1' }, access_token: 't' } } }) },
      realtime: { setAuth: async () => {}, isConnected: () => true, connect: () => {}, disconnect: () => {}, channels: [] },
    };
    return { supabase, net };
  }
  return { rijen, client, id: (naam: string) => [...rijen.values()].find(r => r.name === naam)!.id };
}

const wacht = (ms: number) => new Promise(r => setTimeout(r, ms));
async function totdat(f: () => boolean, ms = 3000) {
  const eind = Date.now() + ms;
  while (Date.now() < eind) { if (f()) return; await wacht(5); }
  throw new Error('niet op tijd');
}

type Sync = ReturnType<typeof maakSync>;
/** Een toestel met de sync-module en het verloop: per stand die de app kreeg, of elke boodschap afgevinkt was. */
async function toestel(server: ReturnType<typeof nepServer>) {
  const { supabase, net } = server.client();
  const verloop: Record<string, boolean>[] = [];
  const s: Sync = maakSync({ supabase: supabase as never, huishoudenId: H, vangnetMs: 600_000, debounceMs: 5, geheugen: new Map(),
    opWijziging: t => { if (t.boodschappen.length) verloop.push(Object.fromEntries(t.boodschappen.map(b => [b.name ?? '', !!b.checked_at]))); } });
  gestart.push(s);
  await s.start();
  await totdat(() => s.toestand.status === STATUS.VERBONDEN && s.toestand.boodschappen.length > 0);
  const rij = (naam: string) => s.toestand.boodschappen.find(b => b.name === naam)!;
  return { s, net, verloop, rij, af: (naam: string) => !!rij(naam).checked_at };
}

/** Het acceptatiecriterium: vanaf de eerste stand waarin de boodschap afgevinkt is, staat hij nooit meer open op de lijst. */
function verschijntNietOpnieuw(verloop: Record<string, boolean>[], naam: string) {
  const eerste = verloop.findIndex(v => v[naam]);
  expect(eerste, `${naam} is nooit afgevinkt getoond`).toBeGreaterThanOrEqual(0);
  const terug = verloop.slice(eerste).findIndex(v => v[naam] === false);
  expect(terug, `${naam} verscheen opnieuw op de lijst (stand ${eerste + terug} van ${verloop.length})`).toBe(-1);
}

/** Wacht tot het toestel de serverstand toont en er niets meer onderweg is. */
async function bijgewerkt(t: Awaited<ReturnType<typeof toestel>>, server: ReturnType<typeof nepServer>) {
  await totdat(() => t.s.toestand.boodschappen.every(b => {
    const r = server.rijen.get(b.id)!;
    return !b.wachtend && b.version === r.version && !!b.checked_at === !!r.checked_at;
  }));
  await wacht(30);
}

const gestart: Sync[] = [];
afterEach(async () => {
  for (const s of gestart.splice(0)) await s.stop();
  Reflect.deleteProperty(navigator, 'onLine');
});

describe('boodschap afvinken: verschijnt niet opnieuw', () => {
  describe('normaal gebruik', () => {
    it('één boodschap afvinken: direct weg van de lijst en daarna niet meer terug', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server);
      const r = await bas.s.acties.boodschapAfvinken(bas.rij('Melk'));
      expect(r.ok).toBe(true);
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
      expect(bas.af('Brood')).toBe(false);
    });

    it('snel achter elkaar afvinken in de winkel: elk product blijft weg', async () => {
      const server = nepServer(['Melk', 'Brood', 'Kaas', 'Appels']);
      const bas = await toestel(server);
      for (const naam of ['Melk', 'Brood', 'Kaas', 'Appels']) void bas.s.acties.boodschapAfvinken(bas.rij(naam));
      await bijgewerkt(bas, server);
      for (const naam of ['Melk', 'Brood', 'Kaas', 'Appels']) { verschijntNietOpnieuw(bas.verloop, naam); expect(bas.af(naam)).toBe(true); }
    });

    it('weer openzetten blijft gewoon werken (bewust terugzetten is geen flikkering)', async () => {
      const server = nepServer(['Melk']);
      const bas = await toestel(server);
      await bas.s.acties.boodschapAfvinken(bas.rij('Melk'));
      await bijgewerkt(bas, server);
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      await bijgewerkt(bas, server);
      expect(bas.af('Melk')).toBe(false);
    });
  });

  describe('vertraagde verbinding', () => {
    it('een ophaalronde die vóór het afvinken begon en daarna binnenkomt, zet het product niet terug', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server);
      const p = poort();
      bas.net.leesPoort = p.p;
      const voor = bas.net.gelezen;
      const ronde = bas.s.vernieuw();                 // bijvoorbeeld het vangnet of een seintje van een eerdere wijziging
      await totdat(() => bas.net.gelezen > voor);     // de server las de lijst nog zonder vinkje
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      bas.net.leesPoort = null;
      p.open();                                       // het oude antwoord komt nu pas binnen
      await ronde;
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
      expect(bas.af('Melk')).toBe(true);
    });

    it('de wijziging is nog onderweg terwijl een ophaalronde binnenkomt: het product blijft weg', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server);
      const p = poort();
      bas.net.schrijfPoort = p.p;
      const actie = bas.s.acties.boodschapAfvinken(bas.rij('Melk'));
      await bas.s.vernieuw();                         // de server heeft het vinkje nog niet
      expect(bas.af('Melk')).toBe(true);
      bas.net.schrijfPoort = null;
      p.open();
      expect((await actie).ok).toBe(true);
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
    });

    it('trage antwoorden en meerdere producten achter elkaar: geen enkel product komt terug', async () => {
      const server = nepServer(['Melk', 'Brood', 'Kaas']);
      const bas = await toestel(server);
      const p = poort();
      bas.net.leesPoort = p.p;
      const voor = bas.net.gelezen;
      void bas.s.vernieuw();
      await totdat(() => bas.net.gelezen > voor);
      for (const naam of ['Melk', 'Brood', 'Kaas']) expect((await bas.s.acties.boodschapAfvinken(bas.rij(naam))).ok).toBe(true);
      bas.net.leesPoort = null;
      p.open();
      await bijgewerkt(bas, server);
      for (const naam of ['Melk', 'Brood', 'Kaas']) { verschijntNietOpnieuw(bas.verloop, naam); expect(bas.af(naam)).toBe(true); }
    });
  });

  describe('offline', () => {
    it('zonder verbinding afvinken: melding, niets verandert, en na herstel gaat afvinken gewoon', async () => {
      const server = nepServer(['Melk']);
      const bas = await toestel(server);
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      const r = await bas.s.acties.boodschapAfvinken(bas.rij('Melk'));
      expect(r.ok).toBe(false);
      expect(r.melding?.soort).toBe('offline');
      expect(bas.af('Melk')).toBe(false);
      expect(bas.verloop.some(v => v.Melk)).toBe(false);   // nooit afgevinkt getoond, dus ook niet "terug"
      expect(server.rijen.get(server.id('Melk'))!.checked_at).toBeNull();
      Reflect.deleteProperty(navigator, 'onLine');
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
    });

    it('afgevinkt en daarna de verbinding kwijt en terug: het product blijft weg', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server);
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      bas.net.uit = true;
      await bas.s.vernieuw();                         // mislukt: offline, de lijst blijft staan
      expect(bas.s.toestand.status).toBe(STATUS.OFFLINE);
      bas.net.uit = false;
      await bas.s.vernieuw();
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
    });

    it('de verbinding valt weg terwijl een oude ophaalronde onderweg is: na herstel komt het product niet terug', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server);
      const p = poort();
      bas.net.leesPoort = p.p;
      const voor = bas.net.gelezen;
      const ronde = bas.s.vernieuw();
      await totdat(() => bas.net.gelezen > voor);
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      bas.net.uit = true;
      bas.net.leesPoort = null;
      p.open();
      await ronde;
      bas.net.uit = false;
      await bas.s.vernieuw();
      await bijgewerkt(bas, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
    });
  });

  describe('beide partners tegelijk', () => {
    it('Bas vinkt Melk af terwijl Sanne Brood afvinkt, met trage seintjes: bij beiden blijft alles weg', async () => {
      const server = nepServer(['Melk', 'Brood', 'Kaas']);
      const bas = await toestel(server), sanne = await toestel(server);
      const p = poort();
      bas.net.seintjePoort = p.p; sanne.net.seintjePoort = p.p;
      bas.net.leesPoort = p.p; sanne.net.leesPoort = p.p;
      const vb = bas.net.gelezen, vs = sanne.net.gelezen;
      void bas.s.vernieuw(); void sanne.s.vernieuw();
      await totdat(() => bas.net.gelezen > vb && sanne.net.gelezen > vs);
      const [rb, rs] = await Promise.all([bas.s.acties.boodschapAfvinken(bas.rij('Melk')), sanne.s.acties.boodschapAfvinken(sanne.rij('Brood'))]);
      expect([rb.ok, rs.ok]).toEqual([true, true]);
      for (const t of [bas, sanne]) { t.net.seintjePoort = null; t.net.leesPoort = null; }
      p.open();
      await bijgewerkt(bas, server); await bijgewerkt(sanne, server);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
      verschijntNietOpnieuw(sanne.verloop, 'Brood');
      for (const t of [bas, sanne]) { expect(t.af('Melk')).toBe(true); expect(t.af('Brood')).toBe(true); expect(t.af('Kaas')).toBe(false); }
      // Wat de ander afvinkte, komt bij de één ook niet terug zodra het er staat.
      verschijntNietOpnieuw(bas.verloop, 'Brood');
      verschijntNietOpnieuw(sanne.verloop, 'Melk');
    });

    it('beiden vinken op hetzelfde moment hetzelfde product af: één wint, bij geen van beiden komt het terug', async () => {
      const server = nepServer(['Melk']);
      const bas = await toestel(server), sanne = await toestel(server);
      const [rb, rs] = await Promise.all([bas.s.acties.boodschapAfvinken(bas.rij('Melk')), sanne.s.acties.boodschapAfvinken(sanne.rij('Melk'))]);
      expect([rb.ok, rs.ok].filter(Boolean)).toHaveLength(1);
      expect([rb, rs].find(r => !r.ok)?.melding?.soort).toBe('conflict');
      await bijgewerkt(bas, server); await bijgewerkt(sanne, server);
      expect(server.rijen.get(server.id('Melk'))!.version).toBe(2);
      verschijntNietOpnieuw(bas.verloop, 'Melk');
      verschijntNietOpnieuw(sanne.verloop, 'Melk');
    });

    it('Sanne tikt een product aan dat Bas net afvinkte (zijn seintje is nog onderweg): het komt bij Sanne niet terug', async () => {
      const server = nepServer(['Melk', 'Brood']);
      const bas = await toestel(server), sanne = await toestel(server);
      const p = poort();
      sanne.net.seintjePoort = p.p;
      expect((await bas.s.acties.boodschapAfvinken(bas.rij('Melk'))).ok).toBe(true);
      const r = await sanne.s.acties.boodschapAfvinken(sanne.rij('Melk'));   // Sanne heeft nog de oude versie
      expect(r.melding?.soort).toBe('conflict');
      sanne.net.seintjePoort = null;
      p.open();
      await bijgewerkt(bas, server); await bijgewerkt(sanne, server);
      verschijntNietOpnieuw(sanne.verloop, 'Melk');
      verschijntNietOpnieuw(bas.verloop, 'Melk');
      expect(sanne.af('Melk')).toBe(true);
    });

    it('zet de partner het product later bewust terug, dan verschijnt het wel weer (niets wordt verborgen)', async () => {
      const server = nepServer(['Melk']);
      const bas = await toestel(server), sanne = await toestel(server);
      await bas.s.acties.boodschapAfvinken(bas.rij('Melk'));
      await bijgewerkt(bas, server); await bijgewerkt(sanne, server);
      expect(sanne.af('Melk')).toBe(true);
      expect((await sanne.s.acties.boodschapAfvinken(sanne.rij('Melk'))).ok).toBe(true);
      await bijgewerkt(bas, server);
      expect(bas.af('Melk')).toBe(false);
    });
  });
});
