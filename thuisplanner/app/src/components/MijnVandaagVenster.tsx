// Mijn Vandaag aanpassen (Vandaag Designlab, D).
import { isMijnStandaard, kaartNaam, metKaart, MIJN_STANDAARD, type MijnKaart } from '../lib/mijn-vandaag';
import { KaartenVenster } from './KaartenVenster';

export function MijnVandaagVenster({ naam, kaarten, zet, sluit }: {
  naam: string; kaarten: readonly MijnKaart[]; zet: (l: readonly MijnKaart[]) => void; sluit: () => void;
}) {
  return (
    <KaartenVenster titel="Mijn Vandaag" uitleg={`Persoonlijke indeling voor ${naam}. Sleep, kies een formaat of gebruik de pijltjes.`}
      kaartNaam={kaartNaam} kaarten={kaarten} zet={zet} isStandaard={isMijnStandaard(kaarten)} herstel={() => zet(MIJN_STANDAARD)} sluit={sluit}
      opties={(k, n) => (
        <select aria-label={`Formaat ${n}`} value={k.half ? 'half' : 'vol'} onChange={e => zet(metKaart(kaarten, k.id, { half: e.target.value === 'half' }))}>
          <option value="vol">Volledige kaart</option><option value="half">Compacte halve kaart</option>
        </select>
      )} />
  );
}
