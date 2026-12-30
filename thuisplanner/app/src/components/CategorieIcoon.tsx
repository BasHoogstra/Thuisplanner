// De lijniconen van de boodschappencategorieën (Boodschappen Designlab), in de tekenstijl van Iconen.tsx.
import type { CategorieSleutel } from '../lib/categorie';

const TEKENING: Record<CategorieSleutel, string> = {
  'groente-fruit': 'M12 8c-2-1.700-7-1.200-7 4.200C5 16.500 7.700 20.500 10 20.500c.9 0 1.200-.5 2-.5s1.100.5 2 .5c2.300 0 5-4 5-8.300C19 6.800 14 6.300 12 8ZM12 8c0-2.300 1.200-4.200 3.500-4.700',
  brood: 'M7 5h10a3.500 3.500 0 0 1 1.500 6.700V18a1.500 1.500 0 0 1-1.500 1.500H7A1.500 1.500 0 0 1 5.500 18v-6.300A3.500 3.500 0 0 1 7 5ZM10 9v2.500M14 9v2.500',
  'zuivel-eieren': 'M9 3.500h6v3.200l2.200 3.600V19a1.500 1.500 0 0 1-1.500 1.500H8.300A1.500 1.500 0 0 1 6.800 19v-8.700L9 6.700ZM9 6.700h6M6.800 13h10.400',
  'kaas-vleeswaren': 'M3.500 12 15.500 5a5 5 0 0 1 5 5v2M3.500 12h17v6.500h-17ZM8 15.200v.1M13 16v.1M17 14.700v.1',
  'vlees-vis': 'M3.500 12c3-4.500 9.500-6 13-1.500l4-3v9l-4-3c-3.500 4.500-10 3-13-1.500ZM7.800 11.300v.1',
  'pasta-rijst-wereld': 'M4 11.500h16a8 8 0 0 1-5 7.400v1.100H9v-1.100a8 8 0 0 1-5-7.400ZM9 8.500c-1-1.300 1-2.200 0-3.500M13 8.500c-1-1.300 1-2.200 0-3.500',
  'ontbijt-beleg': 'M8 4h8v3H8ZM7 7h10a1.500 1.500 0 0 1 1.500 1.500V18a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V8.500A1.500 1.500 0 0 1 7 7ZM5.500 11.500h13M5.500 16h13',
  'snoep-snacks': 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9ZM15.700 9.500 20 6.500v11l-4.300-3M8.300 9.500 4 6.500v11l4.300-3',
  dranken: 'M7 8h10l-1.200 11a1.500 1.500 0 0 1-1.500 1.500H9.700A1.500 1.500 0 0 1 8.200 19ZM12 8l1.300-4.500H16M7.500 12.500h9',
  diepvries: 'M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9M9.500 4.500 12 6.500l2.500-2M9.500 19.500l2.500-2 2.500 2',
  huishouden: 'M10 9h5a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V12a3 3 0 0 1 3-3ZM10 9V5.500h4V9M10 5.500V3.500h5.500l1.500 2M10 14h4',
  verzorging: 'M12 3.500c3 3.700 5.500 6.500 5.500 10.200a5.500 5.500 0 0 1-11 0C6.500 10 9 7.200 12 3.500ZM9.500 14a2.500 2.500 0 0 0 2.500 2.500',
  'baby-kind': 'M8.500 10h7v8.500a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2ZM7.500 7.500h9V10h-9ZM10 7.500C10 5 10.700 3.500 12 3.500s2 1.500 2 4M8.500 14H11M8.500 17H11',
  huisdier: 'M12 12c-2.500 0-4.500 2.500-4.500 4.500S9 19.500 12 19.500s4.500-1 4.500-3S14.500 12 12 12ZM5.500 10.500v1M18.500 10.500v1M9.500 6v1.500M14.500 6v1.500',
  overig: 'M12 3.500 19.500 7.500v9L12 20.500l-7.500-4v-9ZM4.500 7.500 12 11.500l7.500-4M12 11.500v9',
};
/** Vier rustige tinten uit de gekozen stijl (--tegel-a tot en met -d), vast per categorie. */
const TINT = Object.fromEntries((Object.keys(TEKENING) as CategorieSleutel[]).map((s, i) => [s, 'abcd'[i % 4]])) as Record<CategorieSleutel, string>;

export function CategorieIcoon({ c }: { c: CategorieSleutel }) {
  return (
    <span className={`bv-icoon tint-${TINT[c]}`} aria-hidden="true">
      <svg width={19} height={19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><path d={TEKENING[c]} /></svg>
    </span>
  );
}
