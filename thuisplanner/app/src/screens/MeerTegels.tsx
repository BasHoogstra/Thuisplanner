import { IcPijl, IcTandwiel, IcVink } from '../components/Iconen';
import { MeerTegel } from '../components/MeerTegel';
import { Venster } from '../components/Venster';
import { takenBeeld } from '../lib/agenda';
import { useApp } from '../lib/context';
import { evenementenAan } from '../lib/evenement';
import { EvenementenTegel } from './Evenementen';
import { PlannenTegel } from './Plannen';
import { SpullenTegel } from './Spullen';
import { VakantiesTegel } from './Vakanties';

function TakenTegel() {
  const { staat, vandaag, zetAgenda, gaNaar, lokaal } = useApp();
  const b = takenBeeld(staat, null, vandaag);
  const sub = [b.teLaat.length && `${b.teLaat.length} te laat`, b.vandaag.length && `${b.vandaag.length} vandaag`].filter(Boolean).join(' · ')
    // Nog nooit iets opgehaald (Meer zit niet achter de laadpoort): dan zegt een lege lijst niets.
    || (lokaal && !lokaal.opgehaald ? 'Wat er te doen is' : b.leeg ? 'Alles gedaan' : 'Vandaag niets');
  return <MeerTegel icoon={<IcVink />} vlak="a" titel="Taken" sub={sub} doe={() => { zetAgenda({ weergave: 'taken', filter: null }); gaNaar('agenda'); }} />;
}

/** De onderdelen achter Meer als tegels; dezelfde op het scherm Meer en in het snelmenu. */
export function MeerTegels() {
  const { lokaal } = useApp();
  return (
    <ul className="meer-tegels" aria-label="Onderdelen">
      <TakenTegel />
      <VakantiesTegel />
      {/* Plannen (besluit 18) online alleen met VITE_PLANNEN=aan. */}
      {(!lokaal || lokaal.plannen) && <PlannenTegel />}
      {/* Evenementen online alleen met VITE_EVENEMENTEN=aan. */}
      {evenementenAan({ lokaal }) && <EvenementenTegel />}
      <SpullenTegel />
    </ul>
  );
}

/** Op de telefoon opent Meer eerst dit menu, zodat je vanaf elk scherm in twee tikken bij een onderdeel bent. */
export function SnelMenu({ bij, sluit }: { bij: HTMLElement | null; sluit: () => void }) {
  const { gaNaar, voorkeuren, openInstellingen } = useApp();
  return (
    <Venster titel="Snel naar" sluit={sluit} bij={bij}>
      {/* Een tik op een tegel opent haar scherm; het menu gaat dan dicht. */}
      <div onClick={e => { if ((e.target as HTMLElement).closest('.meer-tegel')) sluit(); }}><MeerTegels /></div>
      <div className="snelmenu-verder">
        {voorkeuren && <button type="button" className="link blok-link" onClick={() => { sluit(); openInstellingen(''); }}><IcTandwiel width={18} height={18} /> Instellingen</button>}
        <button type="button" className="link blok-link" onClick={() => { sluit(); gaNaar('meer'); }}>Alles in Meer <IcPijl /></button>
      </div>
    </Venster>
  );
}
