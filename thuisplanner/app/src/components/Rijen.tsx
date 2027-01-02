import { taakMensen } from '../lib/mensen';
import type { CSSProperties } from 'react';
import { useApp } from '../lib/context';
import { isBezetVanAnder } from '../lib/rechten';
import type { Afspraak, Boodschap, LidId, Plan, Taak, Vakantie } from '../lib/types';
import { IcHerhaal, IcKoffer, IcMeer, IcPijl, IcPlan, IcSlot, IcVink } from './Iconen';
import { SyncLabel } from './Lokaal';

export function Wie({ ids, klein }: { ids: LidId[]; klein?: boolean }) {
  const { lid } = useApp();
  if (!ids.length) return <span className={'wie' + (klein ? ' klein' : '')}>Iedereen</span>;
  return (
    <span className={'wie' + (klein ? ' klein' : '')}>
      {ids.map(id => {
        const l = lid(id);
        return l ? (
          <span key={id} className="wie-lid">
            <span className="stip" style={{ background: l.kleur }} aria-hidden="true" />{l.naam}
          </span>
        ) : null;
      })}
    </span>
  );
}

/** De naam van een afspraak voor schermlezers, overal gelijk: "Zwemles, 09:15 – 10:00, herhaalt" of "Bezet, 15:00 – 16:00". */
export function afspraakNaam(a: Afspraak, ik: LidId): string {
  const bezet = isBezetVanAnder(a, ik);
  return (bezet ? `Bezet, ${tijdTekst(a)}` : `${a.titel ?? 'Afspraak'}, ${tijdTekst(a)}`) + (a.herhaling ? ', herhaalt' : '');
}

export function tijdTekst(a: Afspraak): string {
  if (!a.start) return 'Hele dag';
  return a.eind ? `${a.start} – ${a.eind}` : a.start;
}

/**
 * Een afspraak als rij. De hele rij opent de afspraak; een privé-afspraak van een ander toont alleen "Bezet".
 * compact (rust vóór informatiedichtheid, voorstel van 23 november): één regel met begintijd, lidkleur, titel, herhaling
 * of privé, en één persoonsmarkering. Eindtijd en plek staan in het detail; metPlek toont de plek klein achter de titel.
 * De naam voor schermlezers blijft gelijk.
 */
export function AfspraakRij({ a, voorbij, compact, metPlek, dag }: { a: Afspraak; voorbij?: boolean; compact?: boolean; metPlek?: boolean;
  /** Overzicht (besluit 19): de dag boven de tijd ("Morgen", "vr 27"); voor een andere dag dan vandaag ook in de naam. */ dag?: string }) {
  const { lid, huishouden, openItem } = useApp();
  const bezet = isBezetVanAnder(a, huishouden.ik);
  const kleur = a.wie.length === 1 ? lid(a.wie[0])?.kleur : undefined;
  const naam = (bezet ? `Bezet, ${tijdTekst(a)}` : `${a.titel ?? 'Afspraak'}, ${tijdTekst(a)}`) + (a.herhaling ? ', herhaalt' : '');
  if (compact) {
    const prive = !bezet && a.zichtbaarheid === 'prive';
    return (
      <li className={'rij afspraak compact' + (voorbij ? ' voorbij' : '')}>
        <button type="button" className="rij-knop" onClick={() => openItem(a.id)} aria-label={`${naam}${dag && dag !== 'Vandaag' ? `, ${dag.toLowerCase()}` : ''}. Openen`}>
          <span className={'rij-tijd' + (dag ? ' met-dag' : '')}>{dag && <span className="rij-dag">{dag}</span>}{a.start ?? 'Hele dag'}</span>
          <span className="rij-streep" style={{ background: kleur ?? (a.wie.length ? 'var(--lijn-sterk)' : 'transparent') }} aria-hidden="true" />
          <span className="rij-titel">
            {(bezet || prive) && <IcSlot className="rij-slot" />}
            <span className="rij-titel-tekst">{bezet ? 'Bezet' : a.titel}</span>
            {a.herhaling && !bezet && <IcHerhaal className="rij-herhaal" />}
            {prive && <span className="sr-only"> alleen voor jou</span>}
            {metPlek && a.plek && !bezet && <span className="rij-plek">{a.plek}</span>}
          </span>
          <span className="rij-wie"><WeekWie ids={a.wie} /><SyncLabel sync={a.sync} /></span>
        </button>
      </li>
    );
  }
  return (
    <li className={'rij afspraak' + (voorbij ? ' voorbij' : '')}>
      <button type="button" className="rij-knop" onClick={() => openItem(a.id)} aria-label={`${naam}. Openen`}>
        <span className="rij-tijd">
          {a.start ?? 'Hele dag'}
          {a.eind && <small aria-hidden="true">{a.eind}</small>}
        </span>
        <span className="rij-streep" style={{ background: kleur ?? 'var(--lijn-sterk)' }} aria-hidden="true" />
        <span className="rij-inhoud">
          {bezet ? (
            <span className="rij-titel bezet"><IcSlot /> Bezet</span>
          ) : (
            <span className="rij-titel">{a.titel}</span>
          )}
          <span className="rij-sub">
            <Wie ids={a.wie} klein />
            {a.plek && !bezet && <span className="plek">{a.plek}</span>}
            {bezet && <span className="plek">privé-afspraak</span>}
            {!bezet && a.zichtbaarheid === 'prive' && <span className="plek prive"><IcSlot /> alleen voor jou</span>}
            {a.herhaling && <span className="plek herhaalt" title="Herhalende afspraak"><IcHerhaal /></span>}
            <SyncLabel sync={a.sync} />
          </span>
        </span>
      </button>
    </li>
  );
}

/** F8: een klein label met de vakantie waar een taak of boodschap bij hoort. */
export function VakantieLabel({ vakanties }: { vakanties: Vakantie[] }) {
  if (!vakanties.length) return null;
  return <span className="plek vakantie-label"><IcKoffer width={14} height={14} /> {vakanties.map(v => v.naam).join(' · ')}</span>;
}
/** De vakantie van een taak (als die bestaat). */
function useTaakVakantie(t: Taak): Vakantie[] {
  const { staat } = useApp();
  const v = t.vakantieId ? staat.vakanties.find(x => x.id === t.vakantieId) : undefined;
  return v ? [v] : [];
}

/** Besluit 18: "Bezig" op de rij. */
function BezigLabel({ t }: { t: Taak }) {
  return t.bezig && !t.klaar ? <span className="plek taak-bezig">Bezig</span> : null;
}

/** Besluit 18: een klein label met het plan waar een taak bij hoort (als dat bestaat). */
function PlanLabel({ t }: { t: Taak }) {
  const { staat } = useApp();
  const p: Plan | undefined = t.planId ? staat.plannen?.find(x => x.id === t.planId) : undefined;
  return p ? <span className="plek vakantie-label"><IcPlan width={14} height={14} /> {p.titel}</span> : null;
}

/** kleur: de rand van het rondje in de kleur van het lid (Agenda, A6); zonder kleur de gewone rand. */
export function Vinkje({ aan, half, kleur }: { aan: boolean; half?: boolean; kleur?: string }) {
  return (
    <span className={'vinkje' + (aan ? ' aan' : half ? ' half' : '')} style={kleur ? { '--ring': kleur } as CSSProperties : undefined} aria-hidden="true">
      {aan && <IcVink />}
    </span>
  );
}

/**
 * Eén compacte persoonsmarkering voor de week (W2): één lid met naam, of het eerste lid met "+n". Geen markering als het
 * voor het hele huishouden is; de volledige lijst staat in het detailvenster. De kleur zit in het streepje of rondje
 * van de rij (Agenda, A6), niet in een extra stip.
 */
function WeekWie({ ids }: { ids: LidId[] }) {
  const { lid } = useApp();
  const eerste = ids.length ? lid(ids[0]) : undefined;
  if (!eerste) return null;
  return <span className="week-wie"><span className="week-wie-naam">{eerste.naam}</span>{ids.length > 1 && ` +${ids.length - 1}`}</span>;
}

/** De kleur van het streepje: één lid in diens kleur, meer leden neutraal, het hele huishouden geen. */
export function lidKleur(ids: LidId[], lid: (id: LidId) => { kleur: string } | undefined): string | undefined {
  if (!ids.length) return undefined;
  return ids.length === 1 ? lid(ids[0])?.kleur : 'var(--lijn-sterk)';
}

/**
 * Een afspraak in de week (W2): alleen de begintijd, de titel (hoogstens twee regels) en één persoonsmarkering. Plek,
 * eindtijd en het herhaalschema staan in het detailvenster (een herhaalteken staat op de rij); "Bezet", privé en "niet bevestigd" blijven zichtbaar. De naam voor
 * schermlezers is dezelfde als in AfspraakRij.
 */
export function WeekAfspraakRij({ a, voorbij }: { a: Afspraak; voorbij?: boolean }) {
  const { huishouden, openItem, lid } = useApp();
  const bezet = isBezetVanAnder(a, huishouden.ik);
  const naam = (bezet ? `Bezet, ${tijdTekst(a)}` : `${a.titel ?? 'Afspraak'}, ${tijdTekst(a)}`) + (a.herhaling ? ', herhaalt' : '');
  const kleur = lidKleur(a.wie, lid);
  return (
    <li className={'week-rij afspraak' + (voorbij ? ' voorbij' : '')} style={kleur ? { '--kleur': kleur } as CSSProperties : undefined}>
      <button type="button" className="week-rij-knop" onClick={() => openItem(a.id)} aria-label={`${naam}. Openen`}>
        <span className="week-tijd">{a.start ?? 'Hele dag'}</span>
        <span className="week-inhoud">
          <span className={'week-rij-titel' + (bezet ? ' bezet' : '')}>
            {(bezet || a.zichtbaarheid === 'prive') && <IcSlot />}{bezet ? 'Bezet' : a.titel}
            {a.herhaling && !bezet && <IcHerhaal className="rij-herhaal" />}
          </span>
          {(a.wie.length > 0 || a.sync) && <span className="week-sub"><WeekWie ids={a.wie} /><SyncLabel sync={a.sync} /></span>}
        </span>
      </button>
    </li>
  );
}

/** Een taak in de week (W2): afvinken, de titel (hoogstens twee regels) en één persoonsmarkering. */
export function WeekTaakRij({ t }: { t: Taak }) {
  const { wissel, openItem, lid } = useApp();
  const vak = useTaakVakantie(t);
  const mensen = taakMensen(t);
  return (
    <li className={'week-rij taak' + (t.klaar ? ' klaar' : '')}>
      <button type="button" className="vink-knop" role="checkbox" aria-checked={t.klaar ? true : t.bezig ? 'mixed' : false} disabled={!!t.sync}
        aria-label={t.titel} onClick={() => wissel(t.id, t.klaar ? `${t.titel} weer open` : `${t.titel} afgerond`)}>
        <Vinkje aan={t.klaar} half={t.bezig} kleur={lidKleur(mensen, lid)} />
      </button>
      <button type="button" className="week-rij-knop" onClick={() => openItem(t.id)} aria-label={`${t.titel} openen`}>
        <span className="week-inhoud">
          <span className="week-rij-titel">{t.titel}{t.voorkomenVan && <IcHerhaal className="rij-herhaal" />}</span>
          {(mensen.length > 0 || t.sync || vak.length > 0 || t.planId) && <span className="week-sub">{mensen.length > 0 && <WeekWie ids={mensen} />}<BezigLabel t={t} /><VakantieLabel vakanties={vak} /><PlanLabel t={t} /><SyncLabel sync={t.sync} /></span>}
        </span>
      </button>
    </li>
  );
}

/**
 * Afvinken en openen zijn twee aparte knoppen, zodat je niet per ongeluk afvinkt als je wilt aanpassen. Het
 * rondje in de kleur van het lid (Agenda, A6); metLidKleur zet dat aan. zonderVakantie: geen vakantielabel (op de
 * vakantiepagina zelf). zonderPlan: geen planlabel (op de planpagina zelf). meer: een snelmenu op de plek van de pijl.
 */
export function TaakRij({ t, extra, teLaat, zonderVakantie, zonderPlan, metLidKleur, meer }: {
  t: Taak; extra?: string; teLaat?: boolean; zonderVakantie?: boolean; zonderPlan?: boolean; metLidKleur?: boolean; meer?: (t: Taak, bij: HTMLElement) => void;
}) {
  const { wissel, openItem, lid } = useApp();
  const taakVak = useTaakVakantie(t);
  const vak = zonderVakantie ? [] : taakVak;
  const mensen = taakMensen(t);
  return (
    <li className={'rij taak' + (t.klaar ? ' klaar' : '')}>
      {/* Afvinken kan pas als de server de taak kent (zie de sync-module); tot dan staat het vinkje stil. */}
      <button type="button" className="vink-knop" role="checkbox" aria-checked={t.klaar ? true : t.bezig ? 'mixed' : false} disabled={!!t.sync}
        aria-label={t.titel} onClick={() => wissel(t.id, t.klaar ? `${t.titel} weer open` : `${t.titel} afgerond`)}>
        <Vinkje aan={t.klaar} half={t.bezig} kleur={metLidKleur ? lidKleur(mensen, lid) : undefined} />
      </button>
      <button type="button" className="rij-open" onClick={() => openItem(t.id)} aria-label={`${t.titel} openen`}>
        <span className="rij-inhoud">
          <span className="rij-titel">{t.titel}{t.voorkomenVan && <IcHerhaal className="rij-herhaal" />}</span>
          {(mensen.length > 0 || extra || t.sync || t.bezig || vak.length > 0 || (t.planId && !zonderPlan)) && (
            <span className="rij-sub">
              {mensen.length > 0 && <Wie ids={mensen} klein />}
              <BezigLabel t={t} />
              {extra && <span className={'plek' + (teLaat ? ' te-laat' : '')}>{teLaat ? `te laat · ${extra}` : extra}</span>}
              <VakantieLabel vakanties={vak} />
              {!zonderPlan && <PlanLabel t={t} />}
              <SyncLabel sync={t.sync} />
            </span>
          )}
        </span>
        {!(meer && !t.sync) && <IcPijl className="rij-pijl" />}
      </button>
      {meer && !t.sync && (
        <button type="button" className="rij-meer" aria-haspopup="dialog" aria-label={`Meer voor ${t.titel}`} onClick={e => meer(t, e.currentTarget)}>
          <IcMeer width={20} height={20} />
        </button>
      )}
    </li>
  );
}

/** Eén tik: van "Later nodig" naar "Nu te kopen" (dezelfde boodschap). */
export function NuKopenKnop({ b }: { b: Boodschap }) {
  const { boodschapLater } = useApp();
  return (
    <button type="button" className="rij-actie" disabled={!!b.sync} onClick={() => boodschapLater(b, false)} aria-label={`${b.naam} nu kopen`}>
      Nu kopen
    </button>
  );
}

/**
 * vakanties: voor welke (niet voorbije) vakanties deze boodschap nu nodig is (F8). Bij "Later nodig": de knop Nu kopen.
 * meer: opent het snelmenu bij de knop met de drie punten; zonder is er geen knop (winkelmodus).
 */
export function BoodschapRij({ b, vakanties = [], meer }: { b: Boodschap; vakanties?: Vakantie[]; meer?: (bij: HTMLElement) => void }) {
  const { wissel, openItem } = useApp();
  const later = !!b.later && !b.afgevinkt;
  return (
    <li className={'rij boodschap' + (b.afgevinkt ? ' klaar' : '')}>
      <button type="button" className="vink-knop" role="checkbox" aria-checked={b.afgevinkt} aria-label={b.naam}
        disabled={!!b.sync} onClick={() => wissel(b.id)}>
        <Vinkje aan={b.afgevinkt} />
      </button>
      <button type="button" className="rij-open" onClick={() => openItem(b.id)} aria-label={`${b.naam} aanpassen`}>
        <span className="rij-inhoud">
          <span className="rij-titel">{b.naam}</span>
          {(b.sync || vakanties.length > 0) && <span className="rij-sub"><VakantieLabel vakanties={vakanties} /><SyncLabel sync={b.sync} /></span>}
        </span>
      </button>
      {(later || (meer && !b.sync)) && (
        <span className="rij-acties">
          {later && <NuKopenKnop b={b} />}
          {meer && !b.sync && (
            <button type="button" className="rij-meer" aria-haspopup="dialog" aria-label={`Meer voor ${b.naam}`} onClick={e => meer(e.currentTarget)}>
              <IcMeer width={20} height={20} />
            </button>
          )}
        </span>
      )}
    </li>
  );
}
