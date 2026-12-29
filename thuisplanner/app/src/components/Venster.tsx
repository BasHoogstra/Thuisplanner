import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { IcSluit } from './Iconen';

/**
 * Wat in het venster met Tab bereikbaar is. Niet: wat uit staat (ook via een uitgeschakeld fieldset, zoals tijdens het
 * opslaan, zie Venster `vast`), wat inert is, en wat niet zichtbaar is.
 */
export function focusbaar(binnen: HTMLElement): HTMLElement[] {
  return [...binnen.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]')]
    .filter(el => !el.matches(':disabled') && !el.closest('[inert], fieldset:disabled') && el.offsetParent !== null);
}

/**
 * Het gedrag van elk venster: Escape sluit, Tab blijft binnen het venster, de pagina scrolt niet mee, en bij sluiten
 * gaat de focus terug naar wat het opende. Gedeeld door het gewone venster en de invoerbalk van de + (SnelInvoer).
 */
export function useVensterGedrag(venster: RefObject<HTMLElement | null>, sluit: () => void, terugNaar?: HTMLElement | null) {
  const terug = useRef(terugNaar ?? (document.activeElement as HTMLElement | null));
  const sluitRef = useRef(sluit);
  sluitRef.current = sluit;

  useEffect(() => {
    const vorige = terug.current;
    const opToets = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); sluitRef.current(); }
      if (e.key === 'Tab' && venster.current) {
        const f = focusbaar(venster.current);
        if (!f.length) return;
        const eerste = f[0], laatste = f[f.length - 1];
        // Staat de focus op niets in de lus (het venster zelf, of een veld dat net is vastgezet), dan blijft Tab erbinnen.
        if (!f.includes(document.activeElement as HTMLElement)) { e.preventDefault(); (e.shiftKey ? laatste : eerste).focus(); }
        else if (e.shiftKey && document.activeElement === eerste) { e.preventDefault(); laatste.focus(); }
        else if (!e.shiftKey && document.activeElement === laatste) { e.preventDefault(); eerste.focus(); }
      }
    };
    document.addEventListener('keydown', opToets);
    document.body.classList.add('geen-scroll');
    if (!venster.current?.contains(document.activeElement)) venster.current?.focus();
    return () => {
      document.removeEventListener('keydown', opToets);
      document.body.classList.remove('geen-scroll');
      // Zonder scrollen: de pagina stond stil achter het venster, of de keuze heeft haar net bovenaan gezet.
      if (vorige?.isConnected) vorige.focus({ preventScroll: true });
    };
  }, [venster]);
}

/**
 * De plek van een uitklapmenu: onder de knop, of erboven als daar meer ruimte is, en nooit buiten beeld. De pagina
 * staat stil zolang het open is; alleen als het scherm van maat verandert (draaien) wordt de plek opnieuw bepaald.
 */
function plekBij(knop: HTMLElement): CSSProperties {
  const r = knop.getBoundingClientRect(), b = document.documentElement.clientWidth, h = window.innerHeight;
  const breed = Math.min(360, b - 24);
  const left = Math.max(12, Math.min(r.left + r.width / 2 < b / 2 ? r.left : r.right - breed, b - 12 - breed));
  const onder = h - r.bottom - 8, boven = r.top - 8;
  return onder >= 320 || onder >= boven
    ? { position: 'absolute', width: breed, left, top: r.bottom + 8, maxHeight: Math.max(200, onder - 12) }
    : { position: 'absolute', width: breed, left, bottom: h - r.top + 8, maxHeight: boven - 12 };
}

/**
 * Een rustig venster: onderaan op mobiel, in het midden op desktop. Escape en de sluitknop sluiten;
 * de focus blijft binnen het venster en gaat bij sluiten terug naar wat het opende.
 */
export function Venster({ titel, sluit, children, terugNaar, vast = false, bij }: {
  titel: string; sluit: () => void; children: ReactNode;
  /**
   * Opslaan loopt (vervolg op #140): de invoer ligt vast tot het antwoord er is. Anders bewaart de lopende poging de oude
   * waarden, sluit het venster, en is een correctie die je intussen maakte ongemerkt weg. Sluiten kan wel.
   */
  vast?: boolean;
  /** Waar de focus na het sluiten heen gaat, als dat niet het element is dat nu de focus heeft (bijv. na een wissel van venster). */
  terugNaar?: HTMLElement | null;
  /** Een compact uitklapmenu bij deze knop, in plaats van een venster onderaan. Verder precies hetzelfde gedrag. */
  bij?: HTMLElement | null;
}) {
  const kopId = useId();
  const venster = useRef<HTMLDivElement>(null);
  useVensterGedrag(venster, sluit, terugNaar);
  const [plek, zetPlek] = useState(() => (bij ? plekBij(bij) : undefined));
  useEffect(() => {
    if (!bij) return;
    const opnieuw = () => zetPlek(plekBij(bij));
    window.addEventListener('resize', opnieuw);
    return () => window.removeEventListener('resize', opnieuw);
  }, [bij]);
  // Zet het opslaan het veld met de focus vast, dan valt de focus weg: zet hem op het venster, zodat Tab erbinnen blijft.
  useEffect(() => {
    if (vast && !venster.current?.contains(document.activeElement)) venster.current?.focus();
  }, [vast]);

  return (
    <div className={'laag' + (bij ? ' uitklap' : '')} onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className={'venster' + (bij ? ' uitklapmenu' : '')} style={plek} role="dialog" aria-modal="true" aria-labelledby={kopId} ref={venster} tabIndex={-1}>
        <div className="venster-kop">
          <h2 id={kopId}>{titel}</h2>
          <button type="button" className="icoonknop" onClick={sluit} aria-label="Sluiten"><IcSluit /></button>
        </div>
        <fieldset className="invoer-vast" disabled={vast} inert={vast} aria-busy={vast || undefined}>{children}</fieldset>
      </div>
    </div>
  );
}

/** Omlaag vegen aan de bovenkant sluit het venster. Een tik op een knop daar blijft een tik. */
export function useVeegWeg(vel: RefObject<HTMLDivElement | null>, sluit: () => void) {
  const begin = useRef<{ y: number; t: number } | null>(null);
  const zet = (dy: number | null) => { if (vel.current) vel.current.style.transform = dy ? `translateY(${dy}px)` : ''; };
  const klaar = (e: PointerEvent<HTMLElement>) => {
    const b = begin.current;
    begin.current = null;
    zet(null);
    const dy = b ? e.clientY - b.y : 0;
    if (b && e.type === 'pointerup' && (dy > 90 || (dy > 40 && dy / Math.max(1, e.timeStamp - b.t) > .6))) sluit();
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      begin.current = { y: e.clientY, t: e.timeStamp };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (begin.current) zet(Math.max(0, e.clientY - begin.current.y)); },
    onPointerUp: klaar, onPointerCancel: klaar,
  };
}
