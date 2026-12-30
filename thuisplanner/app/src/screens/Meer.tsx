import { useApp } from '../lib/context';
import { HuishoudenBeheer } from '../components/HuishoudenBeheer';
import type { Scenario } from '../data/demo';
import { BetaMarkering, HerstelKnoppen } from '../components/Lokaal';
import { Account } from '../components/Account';
import { VakantiesRij } from './Vakanties';
import { SpullenRij } from './Spullen';
import { PlannenRij } from './Plannen';
import { EvenementenRij } from './Evenementen';
import { NotitiesRij } from './Notities';
import { notitiesAan } from '../lib/notitie';
import { InstellingenRij } from './Instellingen';
import type { Item, SyncVelden } from '../lib/types';
import { feedbackAdres, feedbackLink } from '../lib/feedback';
import { IcPijl, IcVerstuur } from '../components/Iconen';
import { OverDezeApp } from '../components/Diagnose';
import { VERSIE } from '../lib/sessielogboek';

const ZONDER_INHOUD_NAAM = { afspraak: 'Afspraak', taak: 'Taak', boodschap: 'Boodschap' } as const;
const naamVan = (i: Item) => (i.sync === 'zonder-inhoud'
  ? `${i.soort === 'afspraak' && i.zichtbaarheid === 'prive' ? 'Privé-afspraak' : ZONDER_INHOUD_NAAM[i.soort]} (inhoud niet op dit toestel)`
  : i.soort === 'boodschap' ? i.naam : i.titel ?? 'Afspraak (privé)');

export function Meer() {
  const { huishouden, demo, gaNaar, lokaal } = useApp();
  if (lokaal || !demo) return <MeerLokaal />;

  const kies = (s: Scenario) => {
    demo.kiesScenario(s, s === 'rustig' ? 'Demo: rustige dag' : 'Demo: gewone dag');
    gaNaar('vandaag');
  };

  return (
    <div className="scherm">
      <header className="kop">
        <h1>Meer</h1>
        <p className="kop-samenvatting">{huishouden.naam}</p>
      </header>

      <VakantiesRij />
      <PlannenRij />
      <EvenementenRij />
      <NotitiesRij />
      <SpullenRij />
      <FeedbackRij />

      <InstellingenRij />

      <section aria-labelledby="h-leden" className="blok">
        <h2 id="h-leden" className="sectie-kop">Huishouden</h2>
        <ul className="lijst">
          {huishouden.leden.map(l => (
            <li key={l.id} className="rij lid">
              <span className="lid-avatar" style={{ background: l.kleur }} aria-hidden="true">{l.naam[0]}</span>
              <span className="rij-inhoud">
                <span className="rij-titel">{l.naam}{l.id === huishouden.ik && <span className="kop-sub"> (jij)</span>}</span>
                <span className="rij-sub">
                  <span className="plek">{l.soort === 'kind' ? 'Kind' : 'Volwassene'} · {l.heeftAccount ? 'met account' : 'zonder account'}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="h-demo" className="blok demo-blok">
        <h2 id="h-demo" className="sectie-kop"><span className="demo-label">Demo</span> Probeer een andere dag</h2>
        <div className="keuzes">
          <button className={'keuze' + (demo.scenario === 'gewoon' ? ' aan' : '')} aria-pressed={demo.scenario === 'gewoon'}
            onClick={() => kies('gewoon')}>Gewone dag</button>
          <button className={'keuze' + (demo.scenario === 'rustig' ? ' aan' : '')} aria-pressed={demo.scenario === 'rustig'}
            onClick={() => kies('rustig')}>Rustige dag</button>
        </div>
        <p className="stil-tekst">Kiezen zet de demo terug naar het begin. Herladen doet dat ook.</p>
      </section>

      <section aria-labelledby="h-wat" className="blok">
        <h2 id="h-wat" className="sectie-kop">Wat werkt er in deze demo?</h2>
        <ul className="uitleg">
          <li><strong>Werkt:</strong> afspraken, taken en boodschappen toevoegen, openen, aanpassen en verwijderen; taken en boodschappen afvinken en weer openzetten; een agenda met dag-, week- en maandweergave en een filter per gezinslid; herhalende afspraken (dagelijks, wekelijks, maandelijks, jaarlijks) waarvan je één keer of de hele reeks wijzigt of verwijdert; ongedaan maken van de laatste wijziging; het meedenk-signaal accepteren of wegklikken; vakanties met voorbereidingen, boodschappen voor de vakantie, notities en een paklijst per gezinslid en Gezamenlijk (ook overnemen van een eerdere vakantie); plannen met taken, onderdelen, voortgang en meer verantwoordelijken per taak, waarbij een taak dezelfde taak is als op het Overzicht en in de Agenda; spullen en documenten (aankopen, bonnen en garanties) bewaren, koppelen en terugvinden, ook met een vraag in de + ("Welk modelnummer heeft onze vaatwasser?").</li>
          <li><strong>Alleen in deze demo:</strong> alles staat in het geheugen van dit tabblad. Er is geen account, geen server en niets wordt opgeslagen of gedeeld.</li>
          <li><strong>Privé:</strong> een privé-afspraak van een ander zie je alleen als "bezet", zonder details, en je kunt hem niet wijzigen. In de echte app regelt de server dat, niet het scherm.</li>
          <li><strong>Nog niet:</strong> inloggen, uitnodigen, synchroniseren, meldingen, herhalende taken.</li>
        </ul>
        <p className="stil-tekst">Het gezin De Boer is verzonnen.</p>
      </section>
    </div>
  );
}

/**
 * "Feedback of hulp" (docs/thuisplanner-beta-voorbereiding.md §6): een gewone mailto-link naar het adres uit de build,
 * geen formulier en geen derde partij. Zonder ingesteld adres verschijnt er niets (lib/feedback.ts).
 */
export function FeedbackRij({ env }: { env?: Record<string, string | undefined> }) {
  const adres = feedbackAdres(env);
  if (!adres) return null;
  return (
    <section aria-label="Feedback of hulp" className="blok meer-vakanties">
      <ul className="lijst">
        <li className="rij">
          <a className="rij-knop" href={feedbackLink(adres)} aria-label={`Feedback of hulp: mail ${adres}`}>
            <span className="lid-avatar vak-icoon" aria-hidden="true"><IcVerstuur width={20} height={20} /></span>
            <span className="rij-inhoud">
              <span className="rij-titel">Feedback of hulp</span>
              <span className="rij-sub"><span className="plek">Mail ons: {adres}</span></span>
            </span>
            <IcPijl className="rij-pijl" />
          </a>
        </li>
      </ul>
    </section>
  );
}

/** Meer in de lokale modus: account, onbevestigde opdrachten op dit toestel, en wat er al echt werkt. */
function MeerLokaal() {
  const { huishouden, staat, lokaal } = useApp();
  if (!lokaal) return null;
  const onbevestigd = staat.items.filter(i => i.sync && i.sync !== 'wachtend');
  // F8: onbevestigde vakanties en pakitems (met inhoud in het geheugen van deze pagina).
  const vakOnbevestigd = [
    ...staat.vakanties.filter(v => v.sync && v.sync !== 'wachtend').map(v => ({ id: v.id, naam: v.naam, sync: v.sync })),
    ...staat.pakitems.filter(p => p.sync && p.sync !== 'wachtend').map(p => ({ id: p.id, naam: `${p.naam} (paklijst)`, sync: p.sync })),
  ];
  // Bewaard op dit toestel, maar niet (meer) zichtbaar in de lijst (bijvoorbeeld na uitloggen en weer inloggen).
  const zichtbaar = new Set([...onbevestigd.map(i => i.id), ...vakOnbevestigd.map(i => i.id)]);
  const los = lokaal.openstaand.filter(o => o.staat !== 'verzenden' && !zichtbaar.has(o.id));
  return (
    <div className="scherm">
      <header className="kop">
        <h1>Meer</h1>
        <p className="kop-samenvatting">{huishouden.naam}</p>
      </header>

      <VakantiesRij />
      {/* Plannen (besluit 18) alleen met VITE_PLANNEN=aan; anders precies de Meer van daarvoor. */}
      {lokaal.plannen && <PlannenRij />}
      {/* Evenementen alleen met VITE_EVENEMENTEN=aan; anders precies de Meer van daarvoor. */}
      {lokaal.evenementen && <EvenementenRij />}
      {/* Notities (besluit 22) alleen met VITE_NOTITIES=aan. */}
      {notitiesAan({ lokaal }) && <NotitiesRij />}
      <SpullenRij />

      {/* Besluit 20: alleen met VITE_VOORKEUREN=aan; anders precies de Meer van daarvoor. */}
      <InstellingenRij />

      <HuishoudenBeheer />

      <Account />

      <FeedbackRij />

      {/* Alleen als er iets openstaat (U1): "alles is goed" hoeft niemand te lezen. */}
      {(onbevestigd.length > 0 || los.length > 0 || vakOnbevestigd.length > 0) && (
        <section aria-labelledby="h-onbevestigd" className="blok">
          <h2 id="h-onbevestigd" className="sectie-kop">Niet bevestigd</h2>
          <ul className="lijst">
            {onbevestigd.map(i => (
              <li key={i.id} className="rij herstel-rij">
                <span className="rij-inhoud">
                  <span className="rij-titel">{naamVan(i)}</span>
                  <HerstelKnoppen id={i.id} sync={i.sync as SyncVelden['sync']} />
                </span>
              </li>
            ))}
            {vakOnbevestigd.map(i => (
              <li key={i.id} className="rij herstel-rij">
                <span className="rij-inhoud">
                  <span className="rij-titel">{i.naam}</span>
                  <HerstelKnoppen id={i.id} sync={i.sync as SyncVelden['sync']} />
                </span>
              </li>
            ))}
            {los.map(o => (
              <li key={o.id} className="rij herstel-rij">
                <span className="rij-inhoud">
                  <span className="rij-titel">Een {o.soort} van eerder op dit toestel{o.zonderInhoud && ' (inhoud niet op dit toestel)'}</span>
                  <HerstelKnoppen id={o.id} sync={o.zonderInhoud ? 'zonder-inhoud' : 'onzeker'}
                    alleenVergeten={o.zonderInhoud && (o.soort === 'vakantie' || o.soort === 'pakitem')} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="h-leden" className="blok">
        <h2 id="h-leden" className="sectie-kop">Huishouden</h2>
        <ul className="lijst">
          {huishouden.leden.map(l => (
            <li key={l.id} className="rij lid">
              <span className="lid-avatar" style={{ background: l.kleur }} aria-hidden="true">{l.naam[0]}</span>
              <span className="rij-inhoud">
                <span className="rij-titel">{l.naam}{l.id === huishouden.ik && <span className="kop-sub"> (jij)</span>}</span>
                <span className="rij-sub">
                  <span className="plek">{l.soort === 'kind' ? 'Kind' : 'Volwassene'} · {l.heeftAccount ? 'met account' : 'zonder account'}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Bèta: alleen de rustige markering (besluit O7). Productie: niets. De uitleg hieronder is alleen voor lokaal: staging toont wat gezinnen zien (U1). */}
      {lokaal.omgeving === 'beta' && <section className="blok" aria-label="Bèta"><BetaMarkering /></section>}

      {lokaal.omgeving === 'lokaal' && <section aria-labelledby="h-wat" className="blok">
        <h2 id="h-wat" className="sectie-kop">Wat werkt er in deze lokale versie?</h2>
        <ul className="uitleg">
          <li><strong>Echt (lokale database):</strong> inloggen met een code uit je mail (of met een fictief account); een huishouden aanmaken; uitnodigen, ook per mail; afspraken, taken en boodschappen toevoegen, aanpassen, afvinken en verwijderen; herhalende afspraken (één keer of de hele reeks); wijzigingen verschijnen op het andere toestel; privé-afspraken van een ander zie je als "bezet" (de server stuurt de details niet mee); een gelijktijdige wijziging wordt geweigerd in plaats van overschreven; vakanties met voorbereidingen, boodschappen en een paklijst per gezinslid (verwijderen, overnemen en vinkjes opnieuw zijn daar ongedaan te maken).</li>
          <li><strong>Nog niet:</strong> ongedaan maken (buiten vakanties), meldingen, herhalende taken, het meedenk-signaal onthouden (wegklikken geldt alleen voor dit tabblad).</li>
          <li><strong>Alleen lokaal:</strong> een testdatabase op dit netwerk met een verzonnen gezin. Dit is geen productieversie.</li>
        </ul>
      </section>}

      {/* P1 sessiebehoud iPhone: alleen met VITE_SESSIEDIAGNOSE=aan; anders alleen de versie (bijwerken, lib/versie.ts). */}
      {lokaal.sessiediagnose ? <OverDezeApp /> : <p className="stil-tekst blok">Versie {VERSIE}</p>}
    </div>
  );
}
