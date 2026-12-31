// Pushmeldingen (release M1): Persoonlijke instellingen → Meldingen (docs/thuisplanner-pushmeldingen-ontwerp.md §5.1–§5.5).
// Alleen keuzes die nu echt iets doen: push aan of uit. De kanalen "in de app" en "dagoverzicht" bestaan al in de opslag
// (lib/meldingen/profielen.ts), maar komen pas in beeld als er een lijst en een overzicht zijn. Eén onderwerp per scherm, in de opmaak van Instellingen.tsx. Elke wijziging slaat direct op en zegt
// "Opgeslagen"; lukt het niet, dan zegt de opslag dat (nooit stil falen, besluit 20). Toestemming wordt alleen hier
// gevraagd, binnen de tik op "Doorgaan" (besluit 16). Afwijken per afspraak of taak (§5.6) is fase 4.
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { IcPijl } from '../components/Iconen';
import { Venster } from '../components/Venster';
import {
  HELEDAG_TIJDEN, heledagTijd, kwartieren, LIJST_MAX, meldingenStandaard, PAUZE_UREN, pauzeTot,
  type LijstSleutel, type MeldingSleutel, type Meldingvoorkeuren, type PauzeUren, type WaardeVan,
} from '../lib/voorkeuren';
import { gaatAlsPush, PROFIELEN, profielVan, zetPush, type Profiel, type Pushkeuze } from '../lib/meldingen/profielen';
import type { Label, Toestel } from '../lib/meldingen/api';
import type { Inhoud, MeldingenToegang } from '../lib/meldingen/opslag';
import { verschilInDagen } from '../lib/datum';

export const MELDINGEN_DELEN = ['profiel', 'afspraken', 'taken', 'jaarlijks', 'vakantie', 'rust', 'pauze', 'toestellen'] as const;
export type MeldingenDeel = typeof MELDINGEN_DELEN[number];

const DAGTIJDEN = kwartieren('06:00', '21:00');
const HELE_DAG_RONDOM = kwartieren('00:00', '23:45');

/** "08:00" → "8:00", zoals in de rest van de app. */
export const tijdKort = (t: string) => t.replace(/^0(\d)/, '$1');

/** "Op deze iPhone", "Op deze computer". */
const WOORD: Record<Label, string> = { iPhone: 'iPhone', iPad: 'iPad', Android: 'telefoon', Computer: 'computer' };
export const opDeze = (l: Label) => `op deze ${WOORD[l]}`;

const VOORAF: { id: number; naam: string; kort: string }[] = [
  { id: 0, naam: 'Op het moment zelf', kort: 'Op het moment zelf' },
  { id: 5, naam: '5 minuten van tevoren', kort: '5 min van tevoren' },
  { id: 10, naam: '10 minuten van tevoren', kort: '10 min van tevoren' },
  { id: 15, naam: '15 minuten van tevoren', kort: '15 min van tevoren' },
  { id: 30, naam: '30 minuten van tevoren', kort: '30 min van tevoren' },
  { id: 60, naam: '1 uur van tevoren', kort: '1 uur van tevoren' },
  { id: 120, naam: '2 uur van tevoren', kort: '2 uur van tevoren' },
  { id: 1440, naam: '1 dag van tevoren', kort: '1 dag van tevoren' },
];
const JAARLIJKS: { id: number; naam: string }[] = [
  { id: 0, naam: 'Op de dag' }, { id: 1, naam: 'De dag ervoor' }, { id: 7, naam: 'Een week ervoor' },
];
const VAKANTIE: { id: number; naam: string }[] = [
  { id: 1, naam: 'De dag voor vertrek' }, { id: 3, naam: '3 dagen ervoor' }, { id: 7, naam: 'Een week ervoor' },
];

// ---------------------------------------------------------------------------------------------
// Samenvattingen in één regel (hoofdscherm)
// ---------------------------------------------------------------------------------------------

/** Meer momenten in één regel: "30 min, 1 uur en 1 dag van tevoren". */
const metEn = (delen: string[]) => (delen.length > 1 ? `${delen.slice(0, -1).join(', ')} en ${delen[delen.length - 1]}` : delen[0] ?? '');
const gekozen = (m: Meldingvoorkeuren, s: LijstSleutel) => [...m[s]].sort((a, b) => a - b);

export function afsprakenTekst(m: Meldingvoorkeuren): string {
  if (!gaatAlsPush(m, 'agenda.herinnering')) return 'Uit';
  const ids = gekozen(m, 'meldingen.agenda.vooraf');
  const kort = (id: number) => VOORAF.find(v => v.id === id)?.kort ?? '';
  if (ids.length === 1) return kort(ids[0]);
  const eerder = metEn(ids.filter(id => id > 0).map(id => kort(id).replace(' van tevoren', '')));
  return `${eerder} van tevoren${ids[0] === 0 ? ', en op het moment zelf' : ''}`;
}
export function takenTekst(m: Meldingvoorkeuren): string {
  const open = gaatAlsPush(m, 'taken.deadline') || gaatAlsPush(m, 'taken.verlopen');
  const delen = [open && `om ${tijdKort(m['meldingen.taken.tijd'])}, als er iets openstaat`, gaatAlsPush(m, 'taken.toegewezen') && 'als je er een krijgt'].filter(Boolean) as string[];
  if (!delen.length) return 'Uit';
  const t = delen.join(', en ');
  return t[0].toUpperCase() + t.slice(1);
}
const dagen = (m: Meldingvoorkeuren, s: LijstSleutel, namen: { id: number; naam: string }[]) => {
  const t = metEn(gekozen(m, s).map(id => namen.find(n => n.id === id)?.naam ?? '').map((n, i) => (i ? n[0].toLowerCase() + n.slice(1) : n)));
  return t;
};
export function jaarlijksTekst(m: Meldingvoorkeuren): string {
  if (!gaatAlsPush(m, 'verjaardagen')) return 'Uit';
  return `${dagen(m, 'meldingen.verjaardagen.vooraf', JAARLIJKS)} om ${tijdKort(m['meldingen.verjaardagen.tijd'])}`;
}
export function vakantieTekst(m: Meldingvoorkeuren): string {
  if (!gaatAlsPush(m, 'vakanties')) return 'Uit';
  const tijd = m['meldingen.vakanties.tijd'];
  if (String(m['meldingen.vakanties.vooraf']) === '1' && tijd >= '18:00') return 'De avond voor vertrek';
  return `${dagen(m, 'meldingen.vakanties.vooraf', VAKANTIE)} om ${tijdKort(tijd)}`;
}

export const PROFIEL_TEKST: Record<Profiel, { naam: string; sub: string }> = {
  rustig: { naam: 'Rustig', sub: 'Alleen je afspraken en je eigen taken van vandaag of te laat' },
  gebalanceerd: { naam: 'Gebalanceerd', sub: 'Ook verjaardagen, en als iemand jou een taak geeft' },
  alles: { naam: 'Alles volgen', sub: 'Ook vakanties. Nooit over wat je zelf wijzigt' },
};
export const profielNaam = (m: Meldingvoorkeuren): string => { const p = profielVan(m); return p ? PROFIEL_TEKST[p].naam : 'Mijn voorkeuren'; };

/** "Tot 18:30", of met de dag erbij als het einde niet vandaag is. */
export function pauzeTekst(m: Meldingvoorkeuren, nuMs: number): string {
  const tot = pauzeTot(m, nuMs);
  if (tot === null) return 'Niet gepauzeerd';
  const d = new Date(tot);
  const tijd = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return new Date(nuMs).toDateString() === d.toDateString() ? `Tot ${tijd}` : `Tot morgen ${tijd}`;
}
/** De echte klok (ook in de demo: een pauze duurt echte uren), en precies bij het einde van de pauze opnieuw. */
function useKlok(m: Meldingvoorkeuren): number {
  const [nu, zetNu] = useState(() => Date.now());
  const tot = pauzeTot(m, Date.now());
  useEffect(() => {
    zetNu(Date.now());
    if (tot === null) return;
    const t = window.setTimeout(() => zetNu(Date.now()), tot - Date.now() + 50);
    return () => window.clearTimeout(t);
  }, [tot]);
  return Math.max(nu, m['meldingen.pauze.van'] * 1000);
}
export function rustTekst(m: Meldingvoorkeuren): string {
  const stil = m['meldingen.stil'] ? `${m['meldingen.stil.van']}–${tijdKort(m['meldingen.stil.tot'])}` : 'Geen stille uren';
  return `${stil} · ${m['meldingen.inhoud'] === 'details' ? 'met details' : 'zonder details'}`;
}

/** De korte stand onder "Meldingen" in Persoonlijke instellingen (ontwerp §5.1). */
export function standTekst(md: MeldingenToegang): string {
  if (md.stand === 'aan') return `Aan ${opDeze(md.label)}`;
  return md.eerderAan ? 'Uit' : 'Nog niet aangezet';
}

/** "laatst bereikt": vandaag, gisteren, 3 dagen geleden; nog niet bereikt. */
export function bereiktTekst(lastOkAt: string | null, vandaag: string): string {
  if (!lastOkAt) return 'nog niet bereikt';
  const d = new Date(lastOkAt);
  if (Number.isNaN(d.getTime())) return 'nog niet bereikt';
  const dag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const n = verschilInDagen(dag, vandaag);
  return n <= 0 ? 'vandaag' : n === 1 ? 'gisteren' : `${n} dagen geleden`;
}

// ---------------------------------------------------------------------------------------------
// Bouwstenen
// ---------------------------------------------------------------------------------------------

/** Opslaan met de korte melding "Opgeslagen". Een fout meldt de opslag zelf (en zet de oude stand terug). */
function useBewaar() {
  const { voorkeuren, meld } = useApp();
  return async (...paren: [MeldingSleutel, WaardeVan][]) => {
    for (const [s, w] of paren) if (!(await voorkeuren!.zet(s, w))) return false;
    meld('Opgeslagen');
    return true;
  };
}

/** Meer momenten kiezen: minstens één, hoogstens vijf. */
function MomentKeuze({ label, sleutel, opties, uit }: { label: string; sleutel: LijstSleutel; opties: { id: number; naam: string }[]; uit?: boolean }) {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const nu = voorkeuren!.voorkeuren.meldingen[sleutel];
  const vol = nu.length >= LIJST_MAX;
  return (
    <fieldset className="instelling-groep" disabled={!voorkeuren!.kanWijzigen || uit}>
      <legend className="sectie-kop">{label}</legend>
      <ul className="lijst">
        {opties.map(o => {
          const aan = nu.includes(o.id);
          return (
            <li key={o.id} className="rij">
              <label className="instelling-regel">
                <span className="rij-inhoud"><span className="rij-titel">{o.naam}</span></span>
                <input type="checkbox" checked={aan} disabled={aan ? nu.length === 1 : vol}
                  onChange={() => { void bewaar([sleutel, aan ? nu.filter(x => x !== o.id) : [...nu, o.id].sort((a, b) => a - b)]); }} />
              </label>
            </li>
          );
        })}
      </ul>
      <p className="stil-tekst instellingen-voet">
        {vol ? `Je hebt er ${LIJST_MAX} gekozen, meer kan niet.` : `Je kunt er meer kiezen. Minstens één blijft aan.`}
      </p>
    </fieldset>
  );
}

/** Eén soort push aan of uit. */
function PushSchakelaar({ naam, sub, keuze }: { naam: string; sub?: string; keuze: Pushkeuze }) {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  return (
    <Schakelaar naam={naam} sub={sub} aan={gaatAlsPush(m, keuze)} uitgeschakeld={!voorkeuren!.kanWijzigen}
      kies={w => { void bewaar(zetPush(m, keuze, w)); }} />
  );
}

function Reden() {
  const { voorkeuren } = useApp();
  if (!voorkeuren?.reden) return null;
  return <p className="stil-tekst instellingen-reden" role="status">{voorkeuren.reden}</p>;
}

function Schakelaar({ naam, sub, aan, kies, uitgeschakeld }: {
  naam: string; sub?: string; aan: boolean; kies: (aan: boolean) => void; uitgeschakeld?: boolean;
}) {
  return (
    <label className="instelling-regel">
      <span className="rij-inhoud">
        <span className="rij-titel">{naam}</span>
        {sub && <span className="rij-sub"><span className="plek">{sub}</span></span>}
      </span>
      <input type="checkbox" role="switch" aria-label={naam} checked={aan} disabled={uitgeschakeld} onChange={e => kies(e.target.checked)} />
    </label>
  );
}

/** Eén keuze uit een lijst (radio's), eventueel met een tijd ernaast. */
function Keuzelijst<T extends string | number>({ naam, label, opties, waarde, kies, uit }: {
  naam: string; label: string; opties: { id: T; naam: string; sub?: string; extra?: ReactNode }[]; waarde: T; kies: (w: T) => void; uit?: boolean;
}) {
  const { voorkeuren } = useApp();
  return (
    <fieldset className="instelling-groep" disabled={!voorkeuren!.kanWijzigen || uit}>
      <legend className="sectie-kop">{label}</legend>
      <ul className="lijst">
        {opties.map(o => (
          <li key={String(o.id)} className="rij">
            <label className="instelling-regel">
              <span className="rij-inhoud">
                <span className="rij-titel">{o.naam}</span>
                {o.sub && <span className="rij-sub"><span className="plek">{o.sub}</span></span>}
              </span>
              <input type="radio" name={naam} value={String(o.id)} checked={waarde === o.id} onChange={() => kies(o.id)} />
            </label>
            {o.extra}
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function TijdKeuze({ label, tijden, waarde, kies, uit }: { label: string; tijden: readonly string[]; waarde: string; kies: (t: string) => void; uit?: boolean }) {
  return (
    <label className="instelling-regel melding-tijd">
      <span className="rij-inhoud"><span className="rij-titel">{label}</span></span>
      <select aria-label={label} value={waarde} disabled={uit} onChange={e => kies(e.target.value)}>
        {tijden.map(t => <option key={t} value={t}>{tijdKort(t)}</option>)}
      </select>
    </label>
  );
}

/** Wat er in een melding staat (ontwerp §4.7): `kort` (standaard) of `details`. */
function InhoudKeuze({ waarde, kies, uit }: { waarde: Inhoud; kies: (w: Inhoud) => void; uit?: boolean }) {
  const opties: { id: Inhoud; naam: string; voorbeeld: string }[] = [
    { id: 'kort', naam: 'Alleen de soort en tijd', voorbeeld: '"Afspraak om 15:30"' },
    { id: 'details', naam: 'Ook titel en naam', voorbeeld: '"15:30 · Zwemles · Lotte"' },
  ];
  return (
    <fieldset className="instelling-groep" disabled={uit}>
      <legend className="sectie-kop">Wat mag er in een melding staan?</legend>
      <ul className="lijst">
        {opties.map(o => (
          <li key={o.id} className="rij">
            <label className="instelling-regel">
              <span className="rij-inhoud">
                <span className="rij-titel">{o.naam}</span>
                <span className="rij-sub"><span className="plek">{o.voorbeeld}</span></span>
              </span>
              <input type="radio" name="melding-inhoud" value={o.id} checked={waarde === o.id} onChange={() => kies(o.id)} />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------------------------
// Het hoofdscherm (§5.2)
// ---------------------------------------------------------------------------------------------

export function Meldingen({ deel }: { deel: MeldingenDeel | '' }) {
  const { meldingen } = useApp();
  if (!meldingen) return null;
  if (!meldingen.geladen) return <><h1>Meldingen</h1><p className="stil-tekst" role="status">Even ophalen…</p></>;
  if (!meldingen.zichtbaar) {
    return (
      <>
        <h1>Meldingen</h1>
        <p className="stil-tekst" role="status">Meldingen zijn er voor jou nog niet.</p>
      </>
    );
  }
  switch (deel) {
    case 'profiel': return <ProfielKeuze />;
    case 'pauze': return <PauzeKeuze />;
    case 'afspraken': return <AfsprakenKeuze />;
    case 'taken': return <TakenKeuze />;
    case 'jaarlijks': return <JaarlijksKeuze />;
    case 'vakantie': return <VakantieKeuze />;
    case 'rust': return <RustKeuze />;
    case 'toestellen': return <Toestellen />;
    default: return <Hoofdscherm />;
  }
}

function Hoofdscherm() {
  const { meldingen, voorkeuren, openInstellingen } = useApp();
  const md = meldingen!;
  const m = voorkeuren!.voorkeuren.meldingen;
  const nuMs = useKlok(m);
  const aan = md.stand === 'aan';
  const pauze = pauzeTekst(m, nuMs);
  const [herstel, zetHerstel] = useState(false);
  type Regel = { deel: MeldingenDeel; naam: string; sub: string };
  const zichtbaar: Regel[] = [
    md.heeft('s1') && { deel: 'afspraken', naam: 'Afspraken', sub: afsprakenTekst(m) } as const,
    (md.heeft('s2') || md.heeft('s3')) && { deel: 'taken', naam: 'Taken', sub: takenTekst(m) } as const,
    md.heeft('s4') && { deel: 'jaarlijks', naam: 'Verjaardagen en bijzondere dagen', sub: jaarlijksTekst(m) } as const,
    md.heeft('s5') && { deel: 'vakantie', naam: 'Vakanties', sub: vakantieTekst(m) } as const,
  ].filter(r => !!r);
  const rij = (r: Regel) => (
    <li key={r.deel} className="rij">
      <button type="button" className="rij-knop" onClick={() => openInstellingen(`meldingen/${r.deel}`)} aria-label={`${r.naam}: ${r.sub}`}>
        <span className="rij-inhoud">
          <span className="rij-titel">{r.naam}</span>
          <span className="rij-sub"><span className="plek">{r.sub}</span></span>
        </span>
        <IcPijl className="rij-pijl" />
      </button>
    </li>
  );
  return (
    <>
      <h1>Meldingen</h1>
      <p className="kop-samenvatting">Herinneringen op je telefoon, zodat je minder hoeft te onthouden.</p>
      {md.beschikbaar && !md.beschikbaar.actief && (
        <p className="stil-tekst instellingen-reden" role="status">Meldingen staan even uit voor iedereen. Je keuzes blijven bewaard.</p>
      )}
      <DitToestel />

      <fieldset className="instelling-groep blok" disabled={!aan || !voorkeuren!.kanWijzigen}>
        <legend className="sectie-kop">Waarover</legend>
        <ul className="lijst">
          {rij({ deel: 'profiel', naam: 'Hoeveel meldingen', sub: profielNaam(m) })}
          {zichtbaar.map(rij)}
        </ul>
      </fieldset>

      <fieldset className="instelling-groep blok" disabled={!aan || !voorkeuren!.kanWijzigen}>
        <legend className="sectie-kop">Rust</legend>
        <ul className="lijst">
          {rij({ deel: 'pauze', naam: 'Pauze', sub: pauze })}
          {rij({ deel: 'rust', naam: 'Stille uren en vergrendelscherm', sub: rustTekst(m) })}
        </ul>
      </fieldset>
      {!aan && <p className="stil-tekst instellingen-voet">Zet meldingen aan om te kiezen waarover.</p>}

      <div className="melding-links">
        {md.aantalToestellen > 1 && (
          <button type="button" className="link" onClick={() => openInstellingen('meldingen/toestellen')}>Je toestellen ({md.aantalToestellen})</button>
        )}
        <button type="button" className="link" disabled={meldingenStandaard(voorkeuren!.voorkeuren) || !voorkeuren!.kanWijzigen}
          onClick={() => zetHerstel(true)}>Standaard meldingen herstellen</button>
      </div>
      <Reden />
      <p className="stil-tekst instellingen-voet">Geldt alleen voor jou. De rest van het gezin merkt er niets van.</p>
      {herstel && <HerstelVraag sluit={() => zetHerstel(false)} />}
    </>
  );
}

function HerstelVraag({ sluit }: { sluit: () => void }) {
  const { voorkeuren, meld } = useApp();
  return (
    <Venster titel="Standaard meldingen herstellen?" sluit={sluit}>
      <p>Je keuzes voor meldingen gaan terug naar de standaard.</p>
      <div className="keuzes melding-keuzes">
        <button type="button" className="knop" onClick={async () => {
          if (await voorkeuren!.herstel('meldingen')) meld('Standaard meldingen hersteld');
          sluit();
        }}>Herstellen</button>
        <button type="button" className="knop stil" onClick={sluit}>Annuleren</button>
      </div>
    </Venster>
  );
}

/** De iPhone-tekst bij een weigering, of die van een computer (ontwerp §5.2). */
function weigeringTekst(label: Label): string {
  if (label === 'iPhone' || label === 'iPad') {
    return `Je hebt meldingen geweigerd. Thuisplanner vraagt het niet opnieuw. Zet ze aan in Instellingen → Meldingen → Thuisplanner op je ${WOORD[label]}, en kom dan hier terug.`;
  }
  return 'Je hebt meldingen geweigerd. Thuisplanner vraagt het niet opnieuw. Zet meldingen voor Thuisplanner aan in de instellingen van je browser of telefoon, en kom dan hier terug.';
}

function DitToestel() {
  const { meldingen, voorkeuren, meld } = useApp();
  const md = meldingen!;
  const [vel, zetVel] = useState(false);
  const kop = <h2 id="h-dit-toestel" className="sectie-kop">{opDeze(md.label).replace(/^o/, 'O')}</h2>;
  if (md.stand === 'beginscherm') {
    return (
      <section className="blok" aria-labelledby="h-dit-toestel">
        {kop}
        <p className="melding-blok">Op de iPhone werken meldingen als je Thuisplanner op je beginscherm zet. Tik op Deel en kies 'Zet op beginscherm'.</p>
      </section>
    );
  }
  if (md.stand === 'niet-ondersteund') {
    return (
      <section className="blok" aria-labelledby="h-dit-toestel">
        {kop}
        <p className="melding-blok">Deze browser kan geen meldingen tonen. Zet ze aan op je telefoon, in Thuisplanner op je beginscherm.</p>
      </section>
    );
  }
  const kies = async (aanZetten: boolean) => {
    if (!aanZetten) {
      meld(await md.uitzetten() ? 'Opgeslagen' : 'Niet opgeslagen: geen verbinding');
      return;
    }
    // Al bekend en toegestaan: alleen weer aan. Anders eerst onze uitleg (§5.3).
    if (md.ditToestel && md.stand === 'uit') {
      meld(await md.weerAan() ? 'Opgeslagen' : 'Niet opgeslagen: geen verbinding');
      return;
    }
    zetVel(true);
  };
  return (
    <section className="blok" aria-labelledby="h-dit-toestel">
      {kop}
      <ul className="lijst">
        <li className="rij">
          <Schakelaar naam="Meldingen" aan={md.stand === 'aan'} kies={w => { void kies(w); }}
            uitgeschakeld={md.bezig || md.stand === 'laden' || md.stand === 'geweigerd' || !voorkeuren!.kanWijzigen} />
        </li>
      </ul>
      {md.stand === 'aan' && (
        <div className="melding-links">
          <button type="button" className="link" disabled={md.bezig} onClick={async () => meld(await md.proefmelding())}>Stuur een testmelding</button>
        </div>
      )}
      {md.stand === 'geweigerd' && <p className="stil-tekst instellingen-voet" role="status">{weigeringTekst(md.label)}</p>}
      {md.stand === 'opnieuw' && (
        <p className="stil-tekst instellingen-voet" role="status">
          Meldingen staan op dit toestel niet meer aan. <button type="button" className="link" onClick={() => zetVel(true)}>Meldingen opnieuw aanzetten</button>
        </p>
      )}
      {vel && <AanzetVel sluit={() => zetVel(false)} />}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Meldingen aanzetten (§5.3): onze uitleg, dan de systeemvraag binnen de tik, dan de bevestiging en de proefmelding
// ---------------------------------------------------------------------------------------------

function AanzetVel({ sluit }: { sluit: () => void }) {
  const { meldingen, voorkeuren } = useApp();
  const md = meldingen!;
  const m = voorkeuren!.voorkeuren.meldingen;
  // `kort` voorgeselecteerd (ontwerp §4.7); wie al eerder `details` koos, ziet die keuze terug.
  const [inhoud, zetInhoud] = useState<Inhoud>(m['meldingen.inhoud']);
  const [fase, zetFase] = useState<'uitleg' | 'klaar'>('uitleg');
  const [fout, zetFout] = useState<string | null>(null);
  const [proef, zetProef] = useState<string | null>(null);
  // Alleen wat volgens de eigen keuzes ook echt een melding geeft.
  const opsomming = metEn([
    md.heeft('s1') && gaatAlsPush(m, 'agenda.herinnering') && 'afspraken',
    md.heeft('s2') && (gaatAlsPush(m, 'taken.deadline') || gaatAlsPush(m, 'taken.verlopen')) && 'taken die openstaan',
    md.heeft('s3') && gaatAlsPush(m, 'taken.toegewezen') && 'taken die iemand aan jou geeft',
    md.heeft('s4') && gaatAlsPush(m, 'verjaardagen') && 'verjaardagen', md.heeft('s5') && gaatAlsPush(m, 'vakanties') && 'vakanties',
  ].filter(Boolean) as string[]) || 'wat je zelf kiest';
  const stil = m['meldingen.stil'] ? ` Niet 's nachts (${m['meldingen.stil.van']}–${tijdKort(m['meldingen.stil.tot'])}).` : '';

  const doorgaan = async () => {
    zetFout(null);
    // Direct binnen de tik: aanzetten() vraagt als eerste stap de toestemming van de telefoon.
    const uitkomst = await md.aanzetten(inhoud);
    if (uitkomst === 'aan') zetFase('klaar');
    else if (uitkomst === 'geweigerd') sluit();
    else zetFout('Het aanzetten lukte nu niet. Controleer de verbinding en probeer het opnieuw.');
  };

  if (fase === 'klaar') {
    return (
      <Venster titel="Meldingen staan aan" sluit={sluit}>
        <p role="status">Meldingen staan aan {opDeze(md.label)}.</p>
        <div className="keuzes melding-keuzes">
          <button type="button" className="knop stil" onClick={async () => zetProef(await md.proefmelding())}>Stuur een testmelding</button>
          <button type="button" className="knop" onClick={sluit}>Klaar</button>
        </div>
        {proef && <p className="stil-tekst" role="status">{proef}</p>}
      </Venster>
    );
  }
  return (
    <Venster titel="Meldingen aanzetten" sluit={sluit}>
      <p>Thuisplanner herinnert je aan {opsomming}.{stil}</p>
      <InhoudKeuze waarde={inhoud} kies={zetInhoud} uit={md.bezig} />
      <p className="stil-tekst">Je telefoon toont meldingen soms ook als hij vergrendeld is.</p>
      {fout && <p className="stil-tekst instellingen-reden" role="alert">{fout}</p>}
      <div className="keuzes melding-keuzes">
        <button type="button" className="knop" disabled={md.bezig} onClick={() => { void doorgaan(); }}>Doorgaan</button>
        <button type="button" className="knop stil" onClick={sluit}>Niet nu</button>
      </div>
    </Venster>
  );
}

// ---------------------------------------------------------------------------------------------
// Een soort instellen (§5.4)
// ---------------------------------------------------------------------------------------------

function SoortKop({ titel, keuze }: { titel: string; keuze: Pushkeuze }) {
  return (
    <>
      <h1>{titel}</h1>
      <ul className="lijst blok">
        <li className="rij"><PushSchakelaar naam="Herinneringen" keuze={keuze} /></li>
      </ul>
    </>
  );
}

function ProfielKeuze() {
  const { voorkeuren, meld } = useApp();
  const vk = voorkeuren!;
  const huidig = profielVan(vk.voorkeuren.meldingen);
  const opties: { id: Profiel | 'eigen'; naam: string; sub?: string }[] = (Object.keys(PROFIEL_TEKST) as Profiel[]).map(id => ({ id, ...PROFIEL_TEKST[id] }));
  // "Mijn voorkeuren" is geen knop om te kiezen: het staat er zodra je zelf iets aanpaste.
  if (!huidig) opties.push({ id: 'eigen', naam: 'Mijn voorkeuren', sub: 'Je hebt zelf iets aangepast' });
  return (
    <>
      <h1>Hoeveel meldingen</h1>
      <p className="kop-samenvatting">Kies een begin. Daarna kun je per onderwerp iets anders kiezen.</p>
      <Keuzelijst<Profiel | 'eigen'> naam="melding-profiel" label="Kies wat bij je past" opties={opties} waarde={huidig ?? 'eigen'}
        kies={async p => { if (p !== 'eigen' && await vk.zetMeldingen(PROFIELEN[p])) meld('Opgeslagen'); }} />
      <Reden />
      <p className="stil-tekst instellingen-voet">
        {huidig ? '' : 'Een andere keuze vervangt wat je zelf per onderwerp aan of uit zette. '}Tijden, stille uren en je pauze blijven zoals ze zijn.
      </p>
    </>
  );
}

function PauzeKeuze() {
  const { voorkeuren, meld } = useApp();
  const vk = voorkeuren!;
  const m = vk.voorkeuren.meldingen;
  const nuMs = useKlok(m);
  const loopt = pauzeTot(m, nuMs) !== null;
  const kies = async (uren: PauzeUren) => { if (await vk.pauzeer(uren)) meld(uren ? 'Meldingen gepauzeerd' : 'Pauze gestopt'); };
  return (
    <>
      <h1>Pauze</h1>
      <p className="kop-samenvatting" role="status">{loopt ? `Gepauzeerd. ${pauzeTekst(m, nuMs)} krijg je geen meldingen.` : 'Even geen meldingen, op al je toestellen.'}</p>
      <fieldset className="instelling-groep" disabled={!vk.kanWijzigen}>
        <legend className="sectie-kop">{loopt ? 'Opnieuw vanaf nu' : 'Hoe lang'}</legend>
        <ul className="lijst">
          {PAUZE_UREN.map(u => (
            <li key={u} className="rij">
              <button type="button" className="rij-knop" onClick={() => { void kies(u); }}>
                <span className="rij-inhoud"><span className="rij-titel">{u} uur</span></span>
              </button>
            </li>
          ))}
        </ul>
        {loopt && <button type="button" className="knop stil melding-keuzes" onClick={() => { void kies(0); }}>Pauze stoppen</button>}
      </fieldset>
      <Reden />
      <p className="stil-tekst instellingen-voet">
        Wat na de pauze nog klopt, komt dan alsnog. Een herinnering voor een afspraak die al begonnen is, komt niet meer.
      </p>
    </>
  );
}

function AfsprakenKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !gaatAlsPush(m, 'agenda.herinnering');
  // Zeven keuzes; 10 minuten blijft geldig en staat er alleen bij als die al gekozen was (ontwerp §5.4).
  const opties = VOORAF.filter(v => v.id !== 10 || m['meldingen.agenda.vooraf'].includes(10)).map(v => ({ id: v.id, naam: v.naam }));
  const heledag = m['meldingen.agenda.heledag'];
  const tijd = heledagTijd(m);
  const kiesHeledag = (k: 'uit' | 'dag' | 'avond') => {
    const lijst: readonly string[] | null = k === 'uit' ? null : HELEDAG_TIJDEN[k];
    const paren: [MeldingSleutel, WaardeVan][] = [['meldingen.agenda.heledag', k]];
    if (lijst && !lijst.includes(m['meldingen.agenda.heledag.tijd'])) paren.push(['meldingen.agenda.heledag.tijd', k === 'dag' ? '08:00' : '19:00']);
    void bewaar(...paren);
  };
  return (
    <>
      <SoortKop titel="Afspraken" keuze="agenda.herinnering" />
      <MomentKeuze label="Afspraken met een tijd" sleutel="meldingen.agenda.vooraf" opties={opties} uit={uit} />
      <Keuzelijst<'uit' | 'dag' | 'avond'> naam="afspraken-heledag" label="Afspraken voor de hele dag" waarde={heledag} uit={uit}
        kies={kiesHeledag}
        opties={[
          { id: 'dag', naam: 'Op de dag', extra: heledag === 'dag' && (
            <TijdKeuze label="Tijd op de dag" tijden={HELEDAG_TIJDEN.dag} waarde={tijd} uit={uit || !voorkeuren!.kanWijzigen}
              kies={t => { void bewaar(['meldingen.agenda.heledag.tijd', t]); }} />) },
          { id: 'avond', naam: 'De avond ervoor', extra: heledag === 'avond' && (
            <TijdKeuze label="Tijd de avond ervoor" tijden={HELEDAG_TIJDEN.avond} waarde={tijd} uit={uit || !voorkeuren!.kanWijzigen}
              kies={t => { void bewaar(['meldingen.agenda.heledag.tijd', t]); }} />) },
          { id: 'uit', naam: 'Geen herinnering' },
        ]} />
      <Reden />
      <p className="stil-tekst instellingen-voet">Voor afspraken waar jij bij bent, of die voor het hele gezin zijn.</p>
    </>
  );
}

function TakenKeuze() {
  const { voorkeuren, meldingen } = useApp();
  const bewaar = useBewaar();
  const md = meldingen!;
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !voorkeuren!.kanWijzigen || !(gaatAlsPush(m, 'taken.deadline') || gaatAlsPush(m, 'taken.verlopen'));
  return (
    <>
      <h1>Taken</h1>
      {md.heeft('s2') && (
        <>
          <ul className="lijst blok">
            <li className="rij"><PushSchakelaar naam="Taken voor vandaag" keuze="taken.deadline" /></li>
            <li className="rij"><PushSchakelaar naam="Taken die te laat zijn" keuze="taken.verlopen" /></li>
            <li className="rij">
              <TijdKeuze label="Hoe laat" tijden={DAGTIJDEN} waarde={m['meldingen.taken.tijd']} uit={uit} kies={t => { void bewaar(['meldingen.taken.tijd', t]); }} />
            </li>
          </ul>
          <p className="stil-tekst instellingen-voet">Samen één melding, alleen als er voor jou iets openstaat. Een rustige dag geeft geen melding.</p>
        </>
      )}
      {md.heeft('s3') && (
        <ul className="lijst blok">
          <li className="rij"><PushSchakelaar naam="Een taak voor jou" sub="Als iemand anders jou een taak geeft" keuze="taken.toegewezen" /></li>
        </ul>
      )}
      <Reden />
    </>
  );
}

function JaarlijksKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !gaatAlsPush(m, 'verjaardagen');
  return (
    <>
      <SoortKop titel="Verjaardagen en bijzondere dagen" keuze="verjaardagen" />
      <MomentKeuze label="Wanneer" sleutel="meldingen.verjaardagen.vooraf" opties={JAARLIJKS} uit={uit} />
      <ul className="lijst blok">
        <li className="rij">
          <TijdKeuze label="Hoe laat" tijden={DAGTIJDEN} waarde={m['meldingen.verjaardagen.tijd']} uit={uit || !voorkeuren!.kanWijzigen}
            kies={t => { void bewaar(['meldingen.verjaardagen.tijd', t]); }} />
        </li>
      </ul>
      <Reden />
      <p className="stil-tekst instellingen-voet">Voor afspraken die elk jaar terugkomen en de hele dag duren, zoals "Oma jarig".</p>
    </>
  );
}

function VakantieKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !gaatAlsPush(m, 'vakanties');
  return (
    <>
      <SoortKop titel="Vakanties" keuze="vakanties" />
      <MomentKeuze label="Wanneer" sleutel="meldingen.vakanties.vooraf" opties={VAKANTIE} uit={uit} />
      <ul className="lijst blok">
        <li className="rij">
          <TijdKeuze label="Hoe laat" tijden={DAGTIJDEN} waarde={m['meldingen.vakanties.tijd']} uit={uit || !voorkeuren!.kanWijzigen}
            kies={t => { void bewaar(['meldingen.vakanties.tijd', t]); }} />
        </li>
      </ul>
      <Reden />
      <p className="stil-tekst instellingen-voet">Voor vakanties met een vertrekdatum.</p>
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Rust, en je toestellen (§5.5)
// ---------------------------------------------------------------------------------------------

function RustKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const kan = voorkeuren!.kanWijzigen;
  const stilUit = !m['meldingen.stil'] || !kan;
  return (
    <>
      <h1>Stille uren en vergrendelscherm</h1>
      <ul className="lijst blok">
        <li className="rij">
          <Schakelaar naam="Stille uren" aan={m['meldingen.stil']} uitgeschakeld={!kan} kies={w => { void bewaar(['meldingen.stil', w]); }} />
        </li>
        <li className="rij">
          <TijdKeuze label="Van" tijden={HELE_DAG_RONDOM} waarde={m['meldingen.stil.van']} uit={stilUit} kies={t => { void bewaar(['meldingen.stil.van', t]); }} />
        </li>
        <li className="rij">
          <TijdKeuze label="Tot" tijden={HELE_DAG_RONDOM} waarde={m['meldingen.stil.tot']} uit={stilUit} kies={t => { void bewaar(['meldingen.stil.tot', t]); }} />
        </li>
      </ul>
      <p className="stil-tekst instellingen-voet">Herinneringen voor afspraken die zelf in je stille uren vallen, komen wel.</p>
      <div className="blok">
        <InhoudKeuze waarde={m['meldingen.inhoud']} uit={!kan} kies={w => { void bewaar(['meldingen.inhoud', w]); }} />
      </div>
      <Reden />
      <p className="stil-tekst instellingen-voet">
        Op je iPhone kun je ook kiezen dat voorbeelden alleen zichtbaar zijn als je telefoon ontgrendeld is (Instellingen →
        Meldingen → Toon voorvertoning).
      </p>
    </>
  );
}

function Toestellen() {
  const { meldingen, voorkeuren, meld, vandaag } = useApp();
  const md = meldingen!;
  const bewaar = useBewaar();
  const [lijst, zetLijst] = useState<Toestel[] | null>(null);
  const [fout, zetFout] = useState(false);
  const { toestellen } = md;
  useEffect(() => {
    let weg = false;
    void toestellen().then(l => { if (weg) return; zetLijst(l); zetFout(l === null); });
    return () => { weg = true; };
  }, [toestellen]);
  const ververs = async () => { const l = await toestellen(); zetLijst(l); zetFout(l === null); };
  const accountAan = voorkeuren!.voorkeuren.meldingen['meldingen.aan'];
  return (
    <>
      <h1>Je toestellen</h1>
      <p className="kop-samenvatting">Elk toestel waarop je meldingen aanzette.</p>
      {fout && <p className="stil-tekst instellingen-reden" role="status">Je toestellen zijn nu niet op te halen. Probeer het later nog eens.</p>}
      {lijst && lijst.length === 0 && <p className="stil-tekst">Nog geen toestellen.</p>}
      {lijst && lijst.length > 0 && (
        <ul className="lijst blok">
          {lijst.map(t => (
            <li key={t.id} className="rij melding-toestel">
              <Schakelaar naam={t.label} sub={`${t.isDitToestel ? 'Dit toestel · ' : ''}${bereiktTekst(t.lastOkAt, vandaag)}`} aan={t.enabled}
                kies={async w => { meld(await md.zetToestel(t.id, w) ? 'Opgeslagen' : 'Niet opgeslagen: geen verbinding'); await ververs(); }} />
              <button type="button" className="knop stil-gevaar klein" aria-label={`${t.label}${t.isDitToestel ? ' (dit toestel)' : ''} verwijderen`}
                onClick={async () => { meld(await md.verwijderToestel(t.id) ? 'Toestel verwijderd' : 'Niet verwijderd: geen verbinding'); await ververs(); }}>
                Verwijderen
              </button>
            </li>
          ))}
        </ul>
      )}
      <section className="blok" aria-labelledby="h-alles-uit">
        <h2 id="h-alles-uit" className="sectie-kop">Al je toestellen</h2>
        {accountAan ? (
          <button type="button" className="knop stil" disabled={!voorkeuren!.kanWijzigen}
            onClick={() => { void bewaar(['meldingen.aan', false]); }}>Alle meldingen uit</button>
        ) : (
          <button type="button" className="knop stil" disabled={!voorkeuren!.kanWijzigen}
            onClick={() => { void bewaar(['meldingen.aan', true]); }}>Meldingen weer aan</button>
        )}
        <p className="stil-tekst instellingen-voet">{accountAan ? 'Je keuzes blijven bewaard.' : 'Meldingen staan uit op al je toestellen. Je keuzes zijn bewaard.'}</p>
        <Reden />
      </section>
    </>
  );
}
