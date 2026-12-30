import { IcPijl } from '../../components/Iconen';
import { Wie, tijdTekst } from '../../components/Rijen';
import { plekVoor, titelVoor } from '../../lib/rechten';
import { loopt } from '../../lib/vandaag';
import {
  Aankomend, Afgerond, Afspraken, AfsprakenKop, HeleDagRegel, Meegedacht, Taken, TakenKop, overStart, TakenRest, Uitnodigingen, VakantieKaart, type IndelingProps,
} from './delen';

/**
 * Lijst: het Overzicht van besluit 19 (23 november 2026) en de standaard. Vaste onderdelen met een maximum, elk met een
 * link naar de volledige lijst:
 * - Afspraken: de 3 eerstvolgende met een tijd (vandaag en de komende 7 dagen); de eerste van vandaag als enige nadruk;
 *   afspraken van de hele dag op één eigen regel.
 * - Te doen: 5 open taken in een vaste volgorde (te laat, vandaag, deze week, zonder datum, later); de rest per groep.
 * - Boodschappen in één regel, de vakantie en één suggestie alleen als die spelen. Een leeg onderdeel verdwijnt.
 */
export function Lijst({ o }: IndelingProps) {
  const { app, komend, nadruk, overzicht, klaar, boodschappen, toon, ik } = o;
  const dringendOpen = overzicht.zichtbaar.some(z => z.groep === 'te-laat' || z.groep === 'vandaag');
  const over = komend.eerst[0] ? overStart(o, komend.eerst[0]) : '';
  return (
    <>
      <header className="kop">
        <h1>{o.groet}, {o.naam}</h1>
        <p className="kop-samenvatting">{o.samenvatting}</p>
      </header>

      <div className="vandaag-raster">
        <div className="kolom-hoofd">
          <Uitnodigingen />

          {toon.afspraken && (komend.eerst.length > 0 || komend.heleDag.length > 0) && (
            <section aria-labelledby="h-afspraken" className="overzicht-blok">
              <AfsprakenKop o={o} titel="Afspraken" />
              {nadruk && (
                <div className="straks" role="group" aria-label="Straks">
                  <button type="button" className="straks-knop" onClick={() => app.openItem(nadruk.id)}
                    aria-label={`${titelVoor(nadruk, ik)}, ${tijdTekst(nadruk)}. Openen`}>
                    <span className="straks-rij">
                      <span className="straks-label">{loopt(nadruk, o.nu) ? 'Nu' : 'Straks'} · {tijdTekst(nadruk)}</span>
                      {over && <span className="straks-over">{over}</span>}
                    </span>
                    <span className="straks-titel">{titelVoor(nadruk, ik)}</span>
                    <span className="straks-sub">
                      <Wie ids={nadruk.wie} />
                      {plekVoor(nadruk, ik) && <span className="plek">{plekVoor(nadruk, ik)}</span>}
                    </span>
                  </button>
                </div>
              )}
              <Afspraken o={o} lijst={nadruk ? komend.eerst.slice(1) : komend.eerst} />
              <HeleDagRegel o={o} afspraken={komend.heleDag} />
              {komend.nogVandaag > 0 && (
                <button type="button" className="link uitklap-regel" onClick={() => o.naarAgenda({ weergave: 'dag', datum: o.vandaag })}>
                  <span>Nog {komend.nogVandaag} vandaag · <span className="regel-link">hele dag</span></span>
                </button>
              )}
            </section>
          )}

          {toon.taken && (overzicht.zichtbaar.length > 0 || klaar.length > 0) && (
            <section aria-labelledby="h-taken" className="overzicht-blok">
              <TakenKop o={o} titel="Te doen" />
              {!dringendOpen && klaar.length > 0 && <p className="stil-tekst klaar-alles">Alles van vandaag is gedaan.</p>}
              <Taken o={o} lijst={overzicht.zichtbaar} />
              <TakenRest o={o} rest={overzicht.rest} />
              <Afgerond o={o} />
            </section>
          )}

          {toon.verder && <Meegedacht o={o} />}
        </div>

        {/* Boodschappen en de vakantie: korte regels; een leeg onderdeel verdwijnt. */}
        <div className="kolom-zij verder">
          {toon.boodschappen && boodschappen.length > 0 && (
            <section aria-labelledby="h-boodschappen" className="blok verder-blok">
              <div className="blok-kop">
                <h2 id="h-boodschappen" className="sectie-kop">Boodschappen</h2>
                <a className="link blok-link" href="#/boodschappen" onClick={e => { e.preventDefault(); app.gaNaar('boodschappen'); }}>
                  Lijst <IcPijl />
                </a>
              </div>
              <p className="boodschappen-kort">
                {boodschappen.slice(0, 4).map(b => b.naam).join(', ')}
                {boodschappen.length > 4 && <span className="nog"> en nog {boodschappen.length - 4}</span>}
              </p>
            </section>
          )}
          <Aankomend o={o} />
          {toon.verder && o.vakantie && <VakantieKaart id={o.vakantie.id} />}
        </div>
      </div>
    </>
  );
}
