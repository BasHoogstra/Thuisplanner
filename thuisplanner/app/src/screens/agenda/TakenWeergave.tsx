import { useEffect, useRef, useState } from 'react';
import { MenuRij } from '../../components/Bovenbalk';
import { Afgerond } from '../../components/DagBlok';
import { IcAgenda, IcLinks, IcPlus, IcPotlood, IcVink } from '../../components/Iconen';
import { Leeg } from '../../components/Leeg';
import { NietOpgeslagen, useInvoerRij } from '../../components/NietOpgeslagen';
import { TaakRij } from '../../components/Rijen';
import { Venster } from '../../components/Venster';
import { ZonderDatum } from '../../components/ZonderDatum';
import { takenBeeld } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { dagLabel, langeDatum, maandagVan, plusDagen } from '../../lib/datum';
import { nieuwId } from '../../lib/store';
import type { Taak } from '../../lib/types';
import { MijnTaken } from './MijnTaken';
import { TakenVorm, WieStrook } from './TakenVormen';

const taken = (n: number) => `${n} ${n === 1 ? 'taak' : 'taken'}`;

/**
 * Taken als weergave binnen de Agenda (besluit Bas, 10 november 2026): dezelfde taken als op Vandaag en in plannen, met
 * dezelfde rij en hetzelfde vinkje; geen eigen lijst en geen eigen opslag. Te laat, vandaag en de komende dagen, dan
 * "Zonder datum" (met de taken uit plannen) zoals in Dag en Week. Afgerond van de afgelopen week staat ingeklapt. Het
 * gezinsfilter geldt ook hier. Bovenaan tellers die naar hun groep springen (alleen groepen met iets erin), en per taak
 * een snelmenu om haar te verzetten.
 * Wie zelf een andere weergave koos (Taken Designlab), ziet dezelfde taken in die opbouw (TakenVormen).
 */
export function TakenWeergave() {
  const { agenda, zetAgenda, uiterlijk } = useApp();
  const [menu, zetMenu] = useState<{ t: Taak; bij: HTMLElement } | null>(null);
  const meer = (t: Taak, bij: HTMLElement) => zetMenu({ t, bij });
  const vorm = uiterlijk?.uiterlijk.taken ?? 'lijst';
  const alles = vorm === 'mijn' && !!agenda.takenAlles;
  function terug() {
    zetAgenda({ takenAlles: false });
    requestAnimationFrame(() => document.getElementById('mt-alles')?.focus());
  }
  return (
    <div className={'taken-weergave' + (vorm === 'lijst' || alles ? '' : ' taken-vorm')}>
      {vorm !== 'lijst' && <WieStrook />}
      {alles && <NaarMijnTaken terug={terug} />}
      {vorm === 'lijst' || alles ? <TakenLijst meer={meer} />
        : vorm === 'mijn' ? <MijnTaken meer={meer} snel={aan => <TaakVoorVandaag key="snel" verborgen={!aan} />} alles={() => zetAgenda({ takenAlles: true })} />
        : <><TaakVoorVandaag /><TakenVorm vorm={vorm} meer={meer} /></>}
      {menu && <TaakMenu t={menu.t} bij={menu.bij} sluit={() => zetMenu(null)} />}
    </div>
  );
}

/** Boven de hele lijst, als je daar vanuit Mijn taken naartoe ging. */
function NaarMijnTaken({ terug }: { terug: () => void }) {
  const knop = useRef<HTMLButtonElement>(null);
  useEffect(() => { window.scrollTo(0, 0); knop.current?.focus({ preventScroll: true }); }, []);
  return <button ref={knop} type="button" className="mt-terug" onClick={terug}><IcLinks width={18} height={18} />Terug naar Mijn taken</button>;
}

function TakenLijst({ meer }: { meer: (t: Taak, bij: HTMLElement) => void }) {
  const { staat, agenda, vandaag } = useApp();
  const beeld = takenBeeld(staat, agenda.filter, vandaag);
  const groepen = [
    { id: 'h-taken-te-laat', kop: 'Te laat', soort: ' laat', lijst: beeld.teLaat, metDag: true },
    { id: 'h-taken-vandaag', kop: 'Vandaag', soort: ' nu', lijst: beeld.vandaag, metDag: false },
    { id: 'h-taken-later', kop: 'Komende dagen', soort: '', lijst: beeld.later, metDag: true },
  ].filter(g => g.lijst.length > 0);
  function naar(id: string) {
    const kop = document.getElementById(id);
    const rustig = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    kop?.closest('section')?.scrollIntoView?.({ behavior: rustig ? 'auto' : 'smooth', block: 'start' });
    kop?.focus({ preventScroll: true });
  }
  return (
    <>
      {groepen.length > 1 && (
        <div className="taken-tellers" role="group" aria-label="Naar een groep taken">
          {groepen.map(g => (
            <button key={g.id} type="button" className={`taken-teller${g.soort}`} onClick={() => naar(g.id)}
              aria-label={`${g.kop}: ${taken(g.lijst.length)}. Naar de lijst`}>
              <strong>{g.lijst.length}</strong>{g.kop}
            </button>
          ))}
        </div>
      )}
      <TaakVoorVandaag />
      {beeld.leeg && <Leeg icoon={<IcVink width={26} height={26} />} titel="Geen open taken" tekst="Schiet je iets te binnen? Typ het hierboven." />}
      {groepen.map(g => (
        <section key={g.id} aria-labelledby={g.id} className={`blok taken-groep${g.soort}`}>
          <h2 id={g.id} className="sectie-kop" tabIndex={-1}>{g.kop}</h2>
          <ul className="lijst" aria-label={g.kop}>
            {g.lijst.map(t => <TaakRij key={t.id} t={t} metLidKleur meer={meer} extra={g.metDag ? dagLabel(t.datum!, vandaag) : undefined} />)}
          </ul>
        </section>
      ))}
      <Afgerond taken={beeld.klaar} naam="Afgerond, afgelopen week" />
      <ZonderDatum meer={meer} />
    </>
  );
}

/**
 * Typen en Enter: een taak voor vandaag. Voor een andere dag of persoon is er de + of het venster van de taak.
 * verborgen: zonder invoerregel; een taak die niet is opgeslagen, blijft wel in beeld.
 */
function TaakVoorVandaag({ verborgen }: { verborgen?: boolean }) {
  const app = useApp();
  const [titel, zetTitel] = useState('');
  const invoer = useInvoerRij('taken-vandaag', async ([t]) => {
    const nieuw: Taak = { id: nieuwId('t'), soort: 'taak', titel: t, datum: app.vandaag, voor: null, klaar: false, klaarOp: null };
    return !(await app.toevoegen([nieuw], `${t} staat bij vandaag`)).length;
  });
  // Zie ItemVenster: de knop handelt het af, zodat het ook werkt waar formulieren verzenden geblokkeerd is.
  function voegToe(e: { preventDefault(): void }) {
    e.preventDefault();
    const t = titel.trim().replace(/\s+/g, ' ');
    if (!t) return;
    zetTitel('');
    invoer.bewaar([t]);
  }
  return (
    <>
      {!verborgen && <form className="snel taak-snel" onSubmit={voegToe}>
        <label className="sr-only" htmlFor="snel-taak">Taak voor vandaag toevoegen</label>
        <input id="snel-taak" value={titel} onChange={e => zetTitel(e.target.value)} placeholder="Nieuwe taak voor vandaag" autoComplete="off" maxLength={200} />
        <button className="knop" type="submit" onClick={voegToe} aria-label="Taak toevoegen"><IcPlus width={20} height={20} /></button>
      </form>}
      <NietOpgeslagen invoer={invoer} />
    </>
  );
}

/** Verzetten met één tik. Lukt het niet, dan zegt de app dat zelf en blijft de taak op haar dag staan. */
function TaakMenu({ t, bij, sluit }: { t: Taak; bij: HTMLElement; sluit: () => void }) {
  const { bijwerken, openItem, vandaag } = useApp();
  const maandag = plusDagen(maandagVan(vandaag), 7), morgen = plusDagen(vandaag, 1);
  const dagen = [
    { naam: 'Vandaag', datum: vandaag }, { naam: 'Morgen', datum: morgen }, ...(maandag === morgen ? [] : [{ naam: 'Volgende week', datum: maandag }]),
  ].filter(d => d.datum !== t.datum);
  const zet = (datum: Taak['datum'], melding: string) => () => { sluit(); void bijwerken({ ...t, datum }, melding); };
  return (
    <Venster titel={t.titel} sluit={sluit} bij={bij}>
      <ul className="menu-lijst">
        {dagen.map(d => <MenuRij key={d.naam} icoon={<IcAgenda />} titel={d.naam} sub={langeDatum(d.datum)} doe={zet(d.datum, `${t.titel} staat op ${langeDatum(d.datum)}`)} />)}
        {/* Een vakantievoorbereiding zonder datum wacht op haar moment en zou hier uit beeld verdwijnen: dat kiest men in het venster. */}
        {t.datum && !t.vakantieId && <MenuRij icoon={<IcAgenda />} titel="Geen datum" sub="Naar Zonder datum, onderaan" doe={zet(null, `${t.titel} heeft geen datum meer`)} />}
        <MenuRij icoon={<IcPotlood />} titel="Aanpassen" sub="Naam, dag, wie en meer" doe={() => { sluit(); openItem(t.id); }} />
      </ul>
    </Venster>
  );
}
