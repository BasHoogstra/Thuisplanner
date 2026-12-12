// Pushmeldingen fase 1, spoor 1c: Persoonlijke instellingen → Meldingen (docs/thuisplanner-pushmeldingen-ontwerp.md
// §5.1–§5.5). Eén onderwerp per scherm, in de opmaak van Instellingen.tsx. Elke wijziging slaat direct op en zegt
// "Opgeslagen"; lukt het niet, dan zegt de opslag dat (nooit stil falen, besluit 20). Toestemming wordt alleen hier
// gevraagd, binnen de tik op "Doorgaan" (besluit 16). Afwijken per afspraak of taak (§5.6) is fase 4.
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../lib/context';
import { IcPijl } from '../components/Iconen';
import { Venster } from '../components/Venster';
import {
  HELEDAG_TIJDEN, heledagTijd, kwartieren, meldingenStandaard, type MeldingSleutel, type Meldingvoorkeuren, type WaardeVan,
} from '../lib/voorkeuren';
import type { Label, Toestel } from '../lib/meldingen/api';
import type { Inhoud, MeldingenToegang } from '../lib/meldingen/opslag';
import { verschilInDagen } from '../lib/datum';

export const MELDINGEN_DELEN = ['afspraken', 'taken', 'jaarlijks', 'vakantie', 'rust', 'toestellen'] as const;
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

export function afsprakenTekst(m: Meldingvoorkeuren): string {
  if (!m['meldingen.afspraken']) return 'Uit';
  return VOORAF.find(v => v.id === m['meldingen.afspraken.vooraf'])?.kort ?? '';
}
export function takenTekst(m: Meldingvoorkeuren): string {
  return m['meldingen.taken'] ? `Om ${tijdKort(m['meldingen.taken.tijd'])}, als er iets openstaat` : 'Uit';
}
export function jaarlijksTekst(m: Meldingvoorkeuren): string {
  if (!m['meldingen.jaarlijks']) return 'Uit';
  const naam = JAARLIJKS.find(j => j.id === m['meldingen.jaarlijks.vooraf'])?.naam ?? 'Op de dag';
  return `${naam} om ${tijdKort(m['meldingen.jaarlijks.tijd'])}`;
}
export function vakantieTekst(m: Meldingvoorkeuren): string {
  if (!m['meldingen.vakantie']) return 'Uit';
  const tijd = m['meldingen.vakantie.tijd'];
  if (m['meldingen.vakantie.vooraf'] === 1 && tijd >= '18:00') return 'De avond voor vertrek';
  const naam = VAKANTIE.find(v => v.id === m['meldingen.vakantie.vooraf'])?.naam ?? '';
  return `${naam} om ${tijdKort(tijd)}`;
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
    { id: 'details', naam: 'Ook titel en naam', voorbeeld: '"15:30 · Zwemles · Loïs"' },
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
  const bewaar = useBewaar();
  const aan = md.stand === 'aan';
  const [herstel, zetHerstel] = useState(false);
  const regels: { deel: MeldingenDeel; naam: string; sub: string; soort: 's1' | 's2' | 's4' | 's5' }[] = [
    { deel: 'afspraken', naam: 'Afspraken', sub: afsprakenTekst(m), soort: 's1' },
    { deel: 'taken', naam: 'Taken voor vandaag', sub: takenTekst(m), soort: 's2' },
    { deel: 'jaarlijks', naam: 'Verjaardagen en bijzondere dagen', sub: jaarlijksTekst(m), soort: 's4' },
    { deel: 'vakantie', naam: 'Vakanties', sub: vakantieTekst(m), soort: 's5' },
  ];
  const zichtbaar = regels.filter(r => md.heeft(r.soort));
  const rij = (r: typeof regels[number]) => (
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
          {zichtbaar.slice(0, 2).map(rij)}
          {md.heeft('s3') && (
            <li className="rij">
              <Schakelaar naam="Een taak voor jou" aan={m['meldingen.toegewezen']} kies={w => { void bewaar(['meldingen.toegewezen', w]); }} />
            </li>
          )}
          {zichtbaar.slice(2).map(rij)}
        </ul>
      </fieldset>

      <fieldset className="instelling-groep blok" disabled={!aan || !voorkeuren!.kanWijzigen}>
        <legend className="sectie-kop">Rust</legend>
        <ul className="lijst">
          <li className="rij">
            <button type="button" className="rij-knop" onClick={() => openInstellingen('meldingen/rust')} aria-label={`Stille uren en vergrendelscherm: ${rustTekst(m)}`}>
              <span className="rij-inhoud">
                <span className="rij-titel">Stille uren en vergrendelscherm</span>
                <span className="rij-sub"><span className="plek">{rustTekst(m)}</span></span>
              </span>
              <IcPijl className="rij-pijl" />
            </button>
          </li>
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
      <p>Je keuzes voor meldingen gaan terug naar de standaard. Afwijkingen bij een afspraak of taak blijven bewaard.</p>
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
  const soorten = [
    md.heeft('s1') && 'afspraken', md.heeft('s2') && 'taken die vandaag openstaan', md.heeft('s3') && 'taken die iemand aan jou geeft',
    md.heeft('s4') && 'verjaardagen', md.heeft('s5') && 'vakanties',
  ].filter(Boolean) as string[];
  const opsomming = soorten.length > 1 ? `${soorten.slice(0, -1).join(', ')} en ${soorten[soorten.length - 1]}` : soorten[0] ?? '';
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
          <button type="button" className="knop stil" onClick={async () => zetProef(await md.proefmelding())}>Stuur een proefmelding</button>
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

function SoortKop({ titel, sleutel }: { titel: string; sleutel: 'meldingen.afspraken' | 'meldingen.taken' | 'meldingen.jaarlijks' | 'meldingen.vakantie' }) {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const aan = voorkeuren!.voorkeuren.meldingen[sleutel];
  return (
    <>
      <h1>{titel}</h1>
      <ul className="lijst blok">
        <li className="rij">
          <Schakelaar naam="Herinneringen" aan={aan} uitgeschakeld={!voorkeuren!.kanWijzigen} kies={w => { void bewaar([sleutel, w]); }} />
        </li>
      </ul>
    </>
  );
}

function AfsprakenKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !m['meldingen.afspraken'];
  const vooraf = m['meldingen.afspraken.vooraf'];
  // Zeven keuzes; 10 minuten blijft geldig en staat er alleen bij als die al gekozen was (ontwerp §5.4).
  const opties = VOORAF.filter(v => v.id !== 10 || vooraf === 10).map(v => ({ id: v.id, naam: v.naam }));
  const heledag = m['meldingen.afspraken.heledag'];
  const tijd = heledagTijd(m);
  const kiesHeledag = (k: 'uit' | 'dag' | 'avond') => {
    const lijst: readonly string[] | null = k === 'uit' ? null : HELEDAG_TIJDEN[k];
    const paren: [MeldingSleutel, WaardeVan][] = [['meldingen.afspraken.heledag', k]];
    if (lijst && !lijst.includes(m['meldingen.afspraken.heledag.tijd'])) paren.push(['meldingen.afspraken.heledag.tijd', k === 'dag' ? '08:00' : '19:00']);
    void bewaar(...paren);
  };
  return (
    <>
      <SoortKop titel="Afspraken" sleutel="meldingen.afspraken" />
      <Keuzelijst<number> naam="afspraken-vooraf" label="Afspraken met een tijd" opties={opties} waarde={vooraf} uit={uit}
        kies={w => { void bewaar(['meldingen.afspraken.vooraf', w]); }} />
      <Keuzelijst<'uit' | 'dag' | 'avond'> naam="afspraken-heledag" label="Afspraken voor de hele dag" waarde={heledag} uit={uit}
        kies={kiesHeledag}
        opties={[
          { id: 'dag', naam: 'Op de dag', extra: heledag === 'dag' && (
            <TijdKeuze label="Tijd op de dag" tijden={HELEDAG_TIJDEN.dag} waarde={tijd} uit={uit || !voorkeuren!.kanWijzigen}
              kies={t => { void bewaar(['meldingen.afspraken.heledag.tijd', t]); }} />) },
          { id: 'avond', naam: 'De avond ervoor', extra: heledag === 'avond' && (
            <TijdKeuze label="Tijd de avond ervoor" tijden={HELEDAG_TIJDEN.avond} waarde={tijd} uit={uit || !voorkeuren!.kanWijzigen}
              kies={t => { void bewaar(['meldingen.afspraken.heledag.tijd', t]); }} />) },
          { id: 'uit', naam: 'Geen herinnering' },
        ]} />
      <Reden />
      <p className="stil-tekst instellingen-voet">Voor afspraken waar jij bij bent, of die voor het hele gezin zijn.</p>
    </>
  );
}

function TakenKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !m['meldingen.taken'] || !voorkeuren!.kanWijzigen;
  return (
    <>
      <SoortKop titel="Taken voor vandaag" sleutel="meldingen.taken" />
      <ul className="lijst blok">
        <li className="rij">
          <TijdKeuze label="Om" tijden={DAGTIJDEN} waarde={m['meldingen.taken.tijd']} uit={uit} kies={t => { void bewaar(['meldingen.taken.tijd', t]); }} />
        </li>
      </ul>
      <Reden />
      <p className="stil-tekst instellingen-voet">
        Eén melding met je taken van vandaag en die te laat zijn, alleen als er iets openstaat. Een rustige dag geeft geen melding.
      </p>
    </>
  );
}

function JaarlijksKeuze() {
  const { voorkeuren } = useApp();
  const bewaar = useBewaar();
  const m = voorkeuren!.voorkeuren.meldingen;
  const uit = !m['meldingen.jaarlijks'];
  return (
    <>
      <SoortKop titel="Verjaardagen en bijzondere dagen" sleutel="meldingen.jaarlijks" />
      <Keuzelijst<number> naam="jaarlijks-vooraf" label="Wanneer" opties={JAARLIJKS} waarde={m['meldingen.jaarlijks.vooraf']} uit={uit}
        kies={w => { void bewaar(['meldingen.jaarlijks.vooraf', w]); }} />
      <ul className="lijst blok">
        <li className="rij">
          <TijdKeuze label="Om" tijden={DAGTIJDEN} waarde={m['meldingen.jaarlijks.tijd']} uit={uit || !voorkeuren!.kanWijzigen}
            kies={t => { void bewaar(['meldingen.jaarlijks.tijd', t]); }} />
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
  const uit = !m['meldingen.vakantie'];
  return (
    <>
      <SoortKop titel="Vakanties" sleutel="meldingen.vakantie" />
      <Keuzelijst<number> naam="vakantie-vooraf" label="Wanneer" opties={VAKANTIE} waarde={m['meldingen.vakantie.vooraf']} uit={uit}
        kies={w => { void bewaar(['meldingen.vakantie.vooraf', w]); }} />
      <ul className="lijst blok">
        <li className="rij">
          <TijdKeuze label="Om" tijden={DAGTIJDEN} waarde={m['meldingen.vakantie.tijd']} uit={uit || !voorkeuren!.kanWijzigen}
            kies={t => { void bewaar(['meldingen.vakantie.tijd', t]); }} />
        </li>
      </ul>
      <Reden />
      <p className="stil-tekst instellingen-voet">Eén melding per vakantie met een vertrekdatum.</p>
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
