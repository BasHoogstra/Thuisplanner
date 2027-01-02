import type { ComponentType } from 'react';
import { WeergaveKnop } from '../components/Weergave';
import { langeDatum } from '../lib/datum';
import { geldendeIndeling, type IndelingSoort } from '../lib/uiterlijk';
import { Compact } from './overzicht/Compact';
import { Dagritme } from './overzicht/Dagritme';
import { Begin, type IndelingProps } from './overzicht/delen';
import { useOverzicht } from './overzicht/gegevens';
import { Gezinsfocus } from './overzicht/Gezinsfocus';
import { Gezinshub } from './overzicht/Gezinshub';
import { Lijst } from './overzicht/Lijst';
import { MijnVandaag } from './overzicht/MijnVandaag';
import { Tegels } from './overzicht/Tegels';
import { Tijdlijn } from './overzicht/Tijdlijn';
import { Volgende } from './overzicht/Volgende';
import { Weekplanner } from './overzicht/Weekplanner';

const INDELING: Record<IndelingSoort, ComponentType<IndelingProps>> = {
  tijdlijn: Tijdlijn, gezinsfocus: Gezinsfocus, compact: Compact, mijn: MijnVandaag,
  lijst: Lijst, gezinshub: Gezinshub, dagritme: Dagritme, weekplanner: Weekplanner, volgende: Volgende, tegels: Tegels,
};

/**
 * Overzicht (besluit 19), het startscherm. Intern heet het scherm nog "vandaag" (ook het adres), zodat bestaande links
 * blijven werken. De gegevens zijn voor elke indeling dezelfde (overzicht/gegevens.ts); zonder keuze geldt de Lijst.
 * De balk met de knop Weergave staat buiten de indeling: bij wisselen blijft de knop bestaan, zodat de focus er terugkomt.
 */
export function Vandaag() {
  const o = useOverzicht();
  const { uiterlijk } = o.app;
  const indeling = uiterlijk ? geldendeIndeling(uiterlijk.uiterlijk) : 'lijst';
  const Indeling = INDELING[indeling];
  return (
    <div className={`vandaag overzicht ind-${indeling}`}>
      <div className="overzicht-balk">
        <p className="kop-datum">{langeDatum(o.vandaag)}</p>
        {uiterlijk && <WeergaveKnop />}
      </div>
      <Indeling o={o} />
      <Begin o={o} />
    </div>
  );
}
