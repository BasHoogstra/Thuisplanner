import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { lidKleur } from '../../components/Rijen';
import { beschrijfBeeld, dagBeeld, MAANDEN } from '../../lib/agenda';
import { useApp, type MaandModus } from '../../lib/context';
import { langeDatum, vanDatum } from '../../lib/datum';
import { maandBegin, maandRaster, plusMaanden } from '../../lib/kalender';
import { titelVoor } from '../../lib/rechten';
import type { Datum } from '../../lib/types';

/** Waar de maand heen moet; een nieuw object scrolt opnieuw, ook naar dezelfde maand ("Naar vandaag"). */
export interface MaandDoel { maand: Datum }
export type Dichtheid = Exclude<MaandModus, 'dag'>;

const EERDER = 3, LATER = 6;
const rond = (m: Datum) => ({ van: plusMaanden(m, -EERDER), tot: plusMaanden(m, LATER) });
const vasteKop = () => document.querySelector<HTMLElement>('.agenda-kop')?.offsetHeight ?? 0;
const paginaBreedte = () => document.documentElement.clientWidth;
function toonMaand(maand: Datum) {
  const el = document.getElementById(`maand-${maand}`);
  if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - vasteKop() });
}

/**
 * De doorlopende maand (Agenda 2.0, variant A): de maanden onder elkaar. Onderaan komen er vanzelf maanden bij; eerdere
 * maanden met de knop bovenaan. Een tik op een dag opent die dag. `zicht` meldt welke maand bovenin staat.
 */
export const MaandDoorlopend = memo(function MaandDoorlopend({ doel, modus, zicht }: { doel: MaandDoel; modus: Dichtheid; zicht: (maand: Datum) => void }) {
  const [bereik, zetBereik] = useState(() => rond(doel.maand));
  const binnen = doel.maand >= bereik.van && doel.maand <= bereik.tot;
  if (!binnen && doel.maand !== plusMaanden(bereik.van, EERDER)) zetBereik(rond(doel.maand));
  const maanden: Datum[] = [];
  for (let m = bereik.van; m <= bereik.tot; m = plusMaanden(m, 1)) maanden.push(m);
  const lijst = useRef<HTMLDivElement>(null);
  const eind = useRef<HTMLDivElement>(null);
  const hoogte = useRef<number | null>(null);

  // De maand die nu bovenin staat. Anders dan doel volgt die ook het scrollen.
  const bekeken = useRef(doel.maand);
  const breedte = useRef(paginaBreedte());
  useLayoutEffect(() => { bekeken.current = doel.maand; toonMaand(doel.maand); }, [doel]);
  // Een andere dichtheid maakt de maanden hoger of lager; dat gebeurt ook vanzelf als je een tablet draait.
  useLayoutEffect(() => { toonMaand(bekeken.current); }, [modus]);

  // Eerdere maanden komen erboven: wat je zag, blijft op zijn plek.
  useLayoutEffect(() => {
    if (hoogte.current !== null && lijst.current) window.scrollBy({ top: lijst.current.offsetHeight - hoogte.current });
    hoogte.current = null;
  }, [bereik.van]);

  useEffect(() => {
    let wacht = 0;
    const kijk = () => {
      wacht = 0;
      // Een andere breedte verschuift alles: eerst de bekeken maand terugzetten, niet de maand lezen die er toevallig staat.
      if (breedte.current !== paginaBreedte()) { breedte.current = paginaBreedte(); toonMaand(bekeken.current); }
      const rand = vasteKop() + 60;
      let nu: Element | undefined;
      for (const s of lijst.current?.querySelectorAll('.maand-blok') ?? []) if (!nu || s.getBoundingClientRect().top <= rand) nu = s;
      if (nu) zicht(bekeken.current = nu.id.slice('maand-'.length));
      if (eind.current && eind.current.getBoundingClientRect().top < window.innerHeight * 2) zetBereik(b => ({ ...b, tot: plusMaanden(b.tot, LATER) }));
    };
    const opScroll = () => { wacht ||= requestAnimationFrame(kijk); };
    kijk();
    window.addEventListener('scroll', opScroll, { passive: true });
    window.addEventListener('resize', opScroll);
    return () => { window.removeEventListener('scroll', opScroll); window.removeEventListener('resize', opScroll); cancelAnimationFrame(wacht); };
  }, [zicht, doel]);

  return (
    <div className={`maand-doorlopend ${modus}`} ref={lijst}>
      <button type="button" className="knop stil maand-eerder" onClick={() => {
        hoogte.current = lijst.current?.offsetHeight ?? null;
        zetBereik(b => ({ ...b, van: plusMaanden(b.van, -LATER) }));
      }}>Eerdere maanden</button>
      {maanden.map(m => <MaandBlok key={m} maand={m} modus={modus} />)}
      <div ref={eind} />
    </div>
  );
});

const MaandBlok = memo(function MaandBlok({ maand, modus }: { maand: Datum; modus: Dichtheid }) {
  const { vandaag } = useApp();
  const dagen = maandRaster(maand), d = vanDatum(maand);
  const naam = MAANDEN[d.getMonth()] + (d.getFullYear() === vanDatum(vandaag).getFullYear() ? '' : ` ${d.getFullYear()}`);
  return (
    <section id={`maand-${maand}`} className="maand-blok" aria-label={`${MAANDEN[d.getMonth()]} ${d.getFullYear()}`}>
      <h2 className={maand === maandBegin(vandaag) ? 'nu' : undefined}>{naam}</h2>
      <div role="table" aria-label={`Maandkalender ${naam}`}>
        {Array.from({ length: dagen.length / 7 }, (_, w) => (
          <div key={w} role="row" className="maand-rij">
            {dagen.slice(w * 7, w * 7 + 7).map(dag => (
              <div key={dag} role="cell">{maandBegin(dag) === maand && <MaandDag datum={dag} modus={modus} />}</div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
});

function MaandDag({ datum, modus }: { datum: Datum; modus: Dichtheid }) {
  const { agenda, zetAgenda, staat, vandaag, nu, lid, huishouden } = useApp();
  const beeld = dagBeeld(staat, datum, agenda.filter, { vandaag, nu });
  const { afspraken, open, vakanties, isVandaag, verleden } = beeld;
  const openDag = () => zetAgenda({ weergave: 'dag', datum });
  const kleur = (wie: string[]) => lidKleur(wie, lid) ?? 'var(--inkt-2)';
  return (
    <button type="button" className={'maand-vak' + (isVandaag ? ' vandaag' : '') + (verleden ? ' verleden' : '')} onClick={openDag}
      aria-label={`${langeDatum(datum)}${isVandaag ? ' (vandaag)' : ''}: ${beschrijfBeeld(beeld)}`}>
      <span className="vak-nr">{vanDatum(datum).getDate()}</span>
      <span className="vak-inhoud" aria-hidden="true">
        {modus === 'compact' && afspraken.length + open.length > 0 && <i className="vak-stip" />}
        {modus === 'gestapeld' && afspraken.slice(0, 4).map(a => <i key={a.id} className="vak-balk" style={{ background: kleur(a.wie) }} />)}
        {modus === 'gestapeld' && open.length > 0 && <i className="vak-balk" style={{ background: 'var(--lijn-sterk)' }} />}
        {modus === 'details' && afspraken.slice(0, 3).map(a => (
          <span key={a.id} className="vak-titel" style={{ '--kleur': kleur(a.wie) } as CSSProperties}>{titelVoor(a, huishouden.ik)}</span>
        ))}
        {modus === 'details' && afspraken.length > 3 && <span className="vak-nog">+{afspraken.length - 3}</span>}
        {modus === 'details' && open.length > 0 && <span className="vak-nog">○ {open.length}</span>}
      </span>
      {vakanties.length > 0 && <span className="vak-vakantie" aria-hidden="true" />}
    </button>
  );
}
