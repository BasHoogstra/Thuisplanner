// Thuisplanner-website: het journaal van de lanceringsmail, buiten de database. Alleen voor de beheerscripts op de eigen
// computer (lanceringsmail-versturen.mjs, lanceringsmelding-beheer.mjs); komt nooit in een upload.
//
// Waarom: een herstel van de database (D1 Time Travel) zet álles terug, ook de verzendstatus, het volgnummer
// (tabel lanceringslog) en het herstelpunt (tabel herstel). Wat de database daarna zegt, kan dus niet bewijzen dat er
// niets is teruggezet. Het journaal staat erbuiten: vóór elk verzoek aan Lettermint schrijft het versturen hier het
// volgnummer van die poging (en wacht tot het op schijf staat); het vastleggen van een herstelpunt schrijft hier het
// punt. Staat de database later op een lager volgnummer of een eerder herstelpunt dan het journaal, dan is zij
// teruggezet, en weigert het versturen tot het herstelpunt opnieuw is vastgelegd.
//
// Inhoud: alleen soort, volgnummer, herstelpunt en tijdstip. Geen adressen, geen aanmeldingen.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { herstelpunt } from './lanceringsmelding.mjs';

/** Een journaal als bestand (JSON per regel). Elke regel staat op schijf (fsync) voordat schrijf() terugkeert. Een
 *  onvolledige laatste regel (uitval tijdens het schrijven) telt niet: dan is het verzoek erna ook niet verstuurd. */
export function bestandsJournaal(pad) {
  return {
    pad,
    async lees() {
      if (!existsSync(pad)) return [];
      const regels = readFileSync(pad, 'utf8').split('\n');
      const laatste = regels.pop();
      const uit = regels.filter(Boolean).map((r, i) => {
        try { return JSON.parse(r); } catch { throw new Error(`Het journaal is beschadigd (regel ${i + 1}): ${pad}`); }
      });
      if (laatste) { try { uit.push(JSON.parse(laatste)); } catch { /* onvolledig geschreven: nooit gebruikt */ } }
      return uit;
    },
    async schrijf(regel) {
      mkdirSync(path.dirname(pad), { recursive: true });
      const fd = openSync(pad, 'a', 0o600);
      try { writeSync(fd, JSON.stringify(regel) + '\n'); fsyncSync(fd); } finally { closeSync(fd); }
    },
  };
}

/** Het standaardpad: in de thuismap, buiten de repository, één journaal per database. */
export const standaardJournaalPad = databaseId => path.join(os.homedir(), '.thuisplanner', `lanceringsmelding-${databaseId}.jsonl`);

/** Een journaal in het geheugen (tests). */
export function geheugenJournaal(regels = []) {
  return { regels, async lees() { return [...regels]; }, async schrijf(r) { regels.push(structuredClone(r)); } };
}

/** De stand van het journaal: hoogste volgnummer, laatste herstelpunt en het laatste tijdstip dat erin staat. */
export function journaalStand(regels) {
  let log = 0, punt = '', laatsteOp = '';
  for (const r of regels) {
    if (Number.isInteger(r.log) && r.log > log) log = r.log;
    if (typeof r.herstelpunt === 'string' && r.herstelpunt > punt) punt = r.herstelpunt;
    if (typeof r.op === 'string' && r.op > laatsteOp) laatsteOp = r.op;
  }
  return { aanwezig: regels.length > 0, log, herstelpunt: punt, laatsteOp };
}

export const hoogsteVolgnummer = async db => (await db.prepare('SELECT coalesce(max(id), 0) AS n FROM lanceringslog').first())?.n ?? 0;

/**
 * Vergelijkt de database met het journaal, vóór er iets wordt verstuurd. Database en journaal moeten precies dezelfde
 * stand hebben; elk verschil blokkeert:
 *   - de database staat lager (volgnummer of herstelpunt): zij is teruggezet;
 *   - de database staat hoger: het journaal is verouderd (een oude kopie), van een andere computer, of het proces viel uit
 *     tussen het vastleggen in de database en in het journaal (dan is er niets verstuurd: het verzoek komt pas daarna);
 *   - het journaal ontbreekt terwijl de database al pogingen of een herstelpunt heeft.
 * Een beschadigd journaal (een onleesbare regel) gooit al bij het lezen een fout.
 */
export async function controleerJournaal(db, journaal) {
  if (!journaal) throw new Error('Geen journaal opgegeven: zonder journaal is een teruggezette database niet te herkennen');
  const j = journaalStand(await journaal.lees());
  const log = await hoogsteVolgnummer(db);
  const punt = await herstelpunt(db);
  if (!j.aanwezig && (log > 0 || punt)) {
    throw new Error('Het journaal ontbreekt of is leeg, maar de database heeft al verzendpogingen of een herstelpunt. Gebruik het juiste journaal (--journaal), of neem de stand over met "lanceringsmelding-beheer.mjs journaal-overnemen --ja" als zeker is dat de database niet is teruggezet.');
  }
  if (log < j.log) {
    throw new Error(`De database is teruggezet: volgnummer ${log}, het journaal kent ${j.log}. Leg eerst het herstelpunt opnieuw vast (lanceringsmelding-beheer.mjs herstel-vastleggen nu --ja); daarna is alles wat vóór dat punt bevestigd was geblokkeerd.`);
  }
  if (punt < j.herstelpunt) {
    throw new Error(`Het herstelpunt in de database (${punt || 'geen'}) is ouder dan in het journaal (${j.herstelpunt}): de tabel herstel is teruggezet. Leg het herstelpunt opnieuw vast (herstel-vastleggen nu --ja).`);
  }
  if (log > j.log || punt > j.herstelpunt) {
    throw new Error(`Het journaal loopt achter op de database (volgnummer ${j.log} tegen ${log}, herstelpunt ${j.herstelpunt || 'geen'} tegen ${punt || 'geen'}): het is verouderd, van een andere computer, of het proces viel uit tussen database en journaal. Er wordt niets verstuurd. Gebruik het juiste journaal, of neem de stand over met "journaal-overnemen --ja" als zeker is dat niemand anders heeft verstuurd en de database niet is teruggezet.`);
  }
  return { journaal: j, log, herstelpunt: punt };
}

/** Neemt de huidige stand van de database over in het journaal: in een leeg journaal (eerste gebruik op een andere
 *  computer, of na verlies), of in een journaal dat achterloopt. Nooit als de database lager staat dan het journaal: dan
 *  is zij teruggezet, en hoort daar herstel-vastleggen bij. Alleen als zeker is dat niemand anders heeft verstuurd en de
 *  database sinds de laatste ronde niet is teruggezet. */
export async function neemJournaalOver(db, journaal, nu = new Date()) {
  const j = journaalStand(await journaal.lees());
  const log = await hoogsteVolgnummer(db);
  const punt = await herstelpunt(db);
  if (log < j.log || punt < j.herstelpunt) throw new Error('De database staat lager dan het journaal (teruggezet): leg het herstelpunt opnieuw vast in plaats van over te nemen');
  if (j.aanwezig && log === j.log && punt === j.herstelpunt) throw new Error('Het journaal is al bij; er wordt niets overgenomen');
  const regel = { soort: 'overgenomen', log: await hoogsteVolgnummer(db), herstelpunt: (await herstelpunt(db)) || null, op: nu.toISOString() };
  await journaal.schrijf(regel);
  return regel;
}
