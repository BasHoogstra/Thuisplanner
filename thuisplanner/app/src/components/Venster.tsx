import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { IcSluit } from './Iconen';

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
        const f = [...venster.current.querySelectorAll<HTMLElement>('button, input, select, textarea, [tabindex="0"]')]
          .filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null);
        if (!f.length) return;
        const eerste = f[0], laatste = f[f.length - 1];
        if (e.shiftKey && document.activeElement === eerste) { e.preventDefault(); laatste.focus(); }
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
 * Een rustig venster: onderaan op mobiel, in het midden op desktop. Escape en de sluitknop sluiten;
 * de focus blijft binnen het venster en gaat bij sluiten terug naar wat het opende.
 */
export function Venster({ titel, sluit, children, terugNaar, vast = false }: {
  titel: string; sluit: () => void; children: ReactNode;
  /**
   * Opslaan loopt (vervolg op #140): de invoer ligt vast tot het antwoord er is. Anders bewaart de lopende poging de oude
   * waarden, sluit het venster, en is een correctie die je intussen maakte ongemerkt weg. Sluiten kan wel.
   */
  vast?: boolean;
  /** Waar de focus na het sluiten heen gaat, als dat niet het element is dat nu de focus heeft (bijv. na een wissel van venster). */
  terugNaar?: HTMLElement | null;
}) {
  const kopId = useId();
  const venster = useRef<HTMLDivElement>(null);
  useVensterGedrag(venster, sluit, terugNaar);

  return (
    <div className="laag" onMouseDown={e => { if (e.target === e.currentTarget) sluit(); }}>
      <div className="venster" role="dialog" aria-modal="true" aria-labelledby={kopId} ref={venster} tabIndex={-1}>
        <div className="venster-kop">
          <h2 id={kopId}>{titel}</h2>
          <button type="button" className="icoonknop" onClick={sluit} aria-label="Sluiten"><IcSluit /></button>
        </div>
        <fieldset className="invoer-vast" disabled={vast} inert={vast} aria-busy={vast || undefined}>{children}</fieldset>
      </div>
    </div>
  );
}
