import { Afgerond } from '../../components/DagBlok';
import { TaakRij } from '../../components/Rijen';
import { ZonderDatum } from '../../components/ZonderDatum';
import { takenBeeld } from '../../lib/agenda';
import { useApp } from '../../lib/context';
import { dagLabel } from '../../lib/datum';
import type { Taak } from '../../lib/types';

/**
 * Taken als weergave binnen de Agenda (besluit Bas, 10 november 2026): dezelfde taken als op Vandaag en in plannen, met
 * dezelfde rij en hetzelfde vinkje; geen eigen lijst en geen eigen opslag. Te laat, vandaag en de komende dagen, dan
 * "Zonder datum" (met de taken uit plannen) zoals in Dag en Week. Afgerond van de afgelopen week staat ingeklapt. Het
 * gezinsfilter geldt ook hier.
 */
export function TakenWeergave() {
  const { staat, agenda, vandaag } = useApp();
  const { teLaat, vandaag: nu, later, klaar, leeg } = takenBeeld(staat, agenda.filter, vandaag);
  const groep = (id: string, kop: string, lijst: Taak[], metDag: boolean) => lijst.length > 0 && (
    <section aria-labelledby={id} className="blok taken-groep">
      <h2 id={id} className="sectie-kop">{kop}</h2>
      <ul className="lijst" aria-label={kop}>
        {lijst.map(t => <TaakRij key={t.id} t={t} metLidKleur extra={metDag ? dagLabel(t.datum!, vandaag) : undefined} />)}
      </ul>
    </section>
  );
  return (
    <div className="taken-weergave">
      {leeg && <p className="stil-tekst taken-leeg">Geen open taken.</p>}
      {groep('h-taken-te-laat', 'Te laat', teLaat, true)}
      {groep('h-taken-vandaag', 'Vandaag', nu, false)}
      {groep('h-taken-later', 'Komende dagen', later, true)}
      <Afgerond taken={klaar} naam="Afgerond, afgelopen week" />
      <ZonderDatum />
    </div>
  );
}
