// Kleine, eigen lijniconen (geen externe iconenset nodig).
import type { SVGProps } from 'react';

const basis = (p: SVGProps<SVGSVGElement>) => ({
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
});

export const IcVandaag = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></svg>
);
export const IcAgenda = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IcBoodschappen = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M5 8h14l-1.2 10.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8L5 8Z" /><path d="M9 8V7a3 3 0 0 1 6 0v1" /></svg>
);
export const IcMeer = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="6" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18" cy="12" r="1.3" /></svg>
);
export const IcPlus = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ strokeWidth: 2.2, ...p })}><path d="M12 5v14M5 12h14" /></svg>
);
export const IcVink = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ strokeWidth: 2.4, width: 14, height: 14, ...p })}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IcSluit = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IcSlot = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 14, height: 14, ...p })}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
);
/** Versturen (de invoerbalk van de +): een pijl omhoog. */
export const IcVerstuur = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 22, height: 22, ...p })}><path d="M12 19V5" /><path d="M6 11l6-6 6 6" /></svg>
);
/** Het formulier (de invoerbalk van de +): drie regels met een vakje. */
export const IcFormulier = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 22, height: 22, ...p })}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 9h8M8 13h8M8 17h5" /></svg>
);
export const IcPijl = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 16, height: 16, ...p })}><path d="M9 6l6 6-6 6" /></svg>
);
export const IcHerhaal = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 14, height: 14, ...p })}><path d="M4 11a8 8 0 0 1 13.7-5.6L20 7.7" /><path d="M20 3.5v4.2h-4.2" /><path d="M20 13a8 8 0 0 1-13.7 5.6L4 16.3" /><path d="M4 20.5v-4.2h4.2" /></svg>
);
export const IcLinks = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 16, height: 16, ...p })}><path d="M15 6l-6 6 6 6" /></svg>
);
// F8 Vakanties: een koffer (vakantie) en drie puntjes (aanpassen).
/** Een plan (besluit 18): een lijstje met vinkjes. */
export const IcPlan = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M10.5 6.5H20M10.5 12H20M10.5 17.5H20" /><path d="m4 6.5 1.3 1.3L7.6 5.2M4 12l1.3 1.3 2.3-2.6M4 17.5l1.3 1.3 2.3-2.6" /></svg>
);
export const IcKoffer = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><rect x="4" y="7" width="16" height="13" rx="2.5" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M9 11v5M15 11v5" /></svg>
);
// Extra inpaklijst (§20): een label.
export const IcLabel = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M4 12.6V5.5A1.5 1.5 0 0 1 5.5 4h7.1a1.5 1.5 0 0 1 1.06.44l6.4 6.4a1.5 1.5 0 0 1 0 2.12l-7.1 7.1a1.5 1.5 0 0 1-2.12 0l-6.4-6.4A1.5 1.5 0 0 1 4 12.6Z" /><circle cx="8.5" cy="8.5" r="1.3" /></svg>
);
export const IcPunten = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="6" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18" cy="12" r="1.2" /></svg>
);
// Mijn spullen & Documenten: een map (de rij in Meer), een document en een paperclip (de bijlageknop in de +).
export const IcMap = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h3.6l2 2.2h7.4a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2Z" /></svg>
);
export const IcZoek = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="11" cy="11" r="6.2" /><path d="m15.8 15.8 4.2 4.2" /></svg>
);
export const IcDoos = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M4 8.2 12 4l8 4.2v7.6L12 20l-8-4.2Z" /><path d="M4 8.2l8 4.1 8-4.1M12 12.3V20" /></svg>
);
export const IcDocument = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" /><path d="M13.5 3.5V8H18M9 12.5h6M9 16h6" /></svg>
);
export const IcBijlage = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis({ width: 22, height: 22, ...p })}><path d="M20 11.5 12.4 19a4.6 4.6 0 0 1-6.5-6.5l7.8-7.8a3.1 3.1 0 0 1 4.4 4.4l-7.8 7.7a1.5 1.5 0 0 1-2.2-2.1l7.2-7.2" /></svg>
);

// Notities (besluit 22).
export const IcNotitie = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M6 3.5h9l4 4V20a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" /><path d="M14.5 3.5V8H19M8.5 12h7M8.5 16h5" /></svg>
);
export const IcPin = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M9 4h6l-.8 6 3.3 3.5H6.5L9.8 10 9 4ZM12 13.5V20" /></svg>
);
/** Het gezin (het filter van de Agenda): twee mensen. */
export const IcMensen = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19a6 6 0 0 1 12 0M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.2A6 6 0 0 1 21 19" /></svg>
);
export const IcHuis = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V18a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V9.5" /><path d="M10 20v-5h4v5" /></svg>
);
export const IcAccount = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="12" cy="8.5" r="3.7" /><path d="M4.8 20c.8-3.6 3.6-5.4 7.2-5.4s6.4 1.8 7.2 5.4" /></svg>
);
export const IcPalet = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-.9 2-1.8 0-1.3-1-1.5-1-2.6 0-.9.7-1.6 1.7-1.600h2.300a3.5 3.5 0 0 0 3.5-3.600C20.5 6.7 16.7 3.5 12 3.500Z" /><path d="M7.7 12.500h.01M9 8.300h.01M13.5 7.300h.01" strokeWidth={2.6} /></svg>
);
export const IcTandwiel = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2.1" /><circle cx="9" cy="17" r="2.1" /></svg>
);
/** Later nodig. */
export const IcKlok = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></svg>
);
export const IcPotlood = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="m5 19 .8-3.600L15.5 5.700a1.8 1.8 0 0 1 2.6 0l.2.2a1.8 1.8 0 0 1 0 2.600L8.6 18.2 5 19Z" /></svg>
);
export const IcPrullenbak = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M5 7.500h14M9.5 7.500V5.500h5v2M7 7.500l.8 11a1.5 1.5 0 0 0 1.5 1.500h5.400a1.5 1.5 0 0 0 1.5-1.500l.8-11" /></svg>
);
/** Een bijzondere dag (verjaardag, trouwdag, feestdag). */
export const IcSter = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} fill="currentColor"><path d="m12 3.8 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8Z" /></svg>
);
/** Het logo (ontwerp/logo.svg), in de kleur van de gekozen stijl. */
export const Logo = () => (
  <svg className="logo" width="30" height="30" viewBox="0 0 64 64" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect width="64" height="64" rx="18" fill="var(--merk-vlak)" />
    <g stroke="var(--merk-inkt)">
      <path d="M16.5 31.5 32 19l15.5 12.5" strokeWidth="4.5" />
      <path d="M21 29.500V43a3.5 3.5 0 0 0 3.5 3.500h15A3.5 3.5 0 0 0 43 43V29.5" strokeWidth="4.5" />
      <path d="m26.5 37.5 4 4 7.5-8.5" strokeWidth="4" />
    </g>
  </svg>
);

// De vier iconen van de navigatiebalk, nagetekend uit het goedgekeurde ontwerp (29 december 2026).
export const IcNavOverzicht = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.5}><path d="m2.4 12 9.6-8.8 9.6 8.8M4.8 10v10.4h14.4V10M9.8 20.4v-5.6h4.4v5.6" /></svg>
);
export const IcNavAgenda = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.5}><rect x="3" y="4.6" width="18" height="16" rx="1.8" /><path d="M3 9.4h18M7.4 2.8v3.4M16.6 2.8v3.4" /><path d="M9.4 12.4h.01M12.4 12.4h.01M15.4 12.4h.01M18 12.4h.01M6.4 15.2h.01M9.4 15.2h.01M12.4 15.2h.01M15.4 15.2h.01M18 15.2h.01M6.4 18h.01M9.4 18h.01M12.4 18h.01M15.4 18h.01" /></svg>
);
export const IcNavBoodschappen = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.5}><path d="M8.8 6.2V4.4a1.2 1.2 0 0 1 1.2-1.2h4a1.2 1.2 0 0 1 1.2 1.2v1.8M3.4 6.2h17.2a1.6 1.6 0 0 1 1.6 1.6v3.4a3 3 0 0 1-3 3H4.800a3 3 0 0 1-3-3V7.800a1.6 1.6 0 0 1 1.6-1.600ZM3.4 14v4.800A1.8 1.8 0 0 0 5.2 20.600h13.600a1.8 1.8 0 0 0 1.8-1.800V14M12 12.600v3.2" /></svg>
);
export const IcNavMeer = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><g fill="currentColor" stroke="none"><circle cx="4.6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19.4" cy="12" r="1.6" /></g></svg>
);

// Iconen uit het goedgekeurde ontwerp van Spullen & documenten.
export const IcBel = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.6}><path d="M12 2.6v2M3.8 18.6h16.4M5.8 18.6c.9-1.4 1.2-3 1.2-6.4 0-4.4 1.8-7.2 5-7.200s5 2.8 5 7.200c0 3.4.3 5 1.2 6.400M12 18.600v2.8" /></svg>
);
export const IcTerug = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.7}><path d="M20.5 12h-17M9.5 5.5 3.5 12l6 6.5" /></svg>
);
export const IcSpullen = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.6}><path d="M5.6 3.400h12.800L21 8v11.200a1.4 1.4 0 0 1-1.4 1.400H4.400A1.4 1.4 0 0 1 3 19.200V8ZM3 8h18M12 3.400V8M9.6 12.200h4.8" /></svg>
);
export const IcSchuiven = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)} strokeWidth={1.7}><path d="M3 8h3.600M11.8 8H21M3 16.400h10.200M18.4 16.400H21" /><circle cx="9.2" cy="8" r="2.6" /><circle cx="15.8" cy="16.4" r="2.6" /></svg>
);
export const IcOmlaag = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="m6 9.5 6 6 6-6" /></svg>
);
/** Een sterretje: vertel het in je eigen woorden (de +). */
export const IcVonk = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M11 4.500c.7 4 2.500 5.800 6.500 6.500-4 .7-5.800 2.500-6.500 6.500-.7-4-2.500-5.800-6.500-6.500 4-.7 5.800-2.500 6.500-6.500Z" /><path d="M18.500 15.500v4M16.500 17.500h4" /></svg>
);
export const IcTaart = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><path d="M4 20h16M5.500 20v-7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v7" /><path d="M5.500 15.500c1.100 0 1.100 1 2.200 1s1.100-1 2.150-1 1.100 1 2.150 1 1.100-1 2.150-1 1.100 1 2.150 1 1.100-1 2.200-1M12 11V8M12 5.200v.1" /></svg>
);
/** Een taak: een vakje met een vinkje (het zoekvenster). */
export const IcTaak = (p: SVGProps<SVGSVGElement>) => (
  <svg {...basis(p)}><rect x="4" y="4" width="16" height="16" rx="4" /><path d="m8.3 12.300 2.500 2.500 5-5.200" /></svg>
);
