// Evenementen V1: de vensters om een evenement, een lijst of een item te maken, aan te passen, te archiveren of te
// verwijderen. Afvinken gebeurt nooit hier: dat is één tik op het rondje in de lijst.
import { useState } from 'react';
import { useApp } from '../lib/context';
import { CONFLICT_IN_VENSTER } from '../lib/acties';
import { isGeldigeDatum } from '../lib/datum';
import { OPSLAAN_MISLUKT, useEenKeer, useNogOpen } from '../lib/een-keer';
import { itemsVan, lijstenVan } from '../lib/evenement';
import type { Evenement, EvenementItem, EvenementLijst } from '../lib/types';
import { useMeldingWegBijOpenen } from './VakantieVensters';
import { Venster } from './Venster';

const schoon = (s: string) => s.trim().replace(/\s+/g, ' ');

export function EvenementVenster({ bestaand, sluit }: { bestaand?: Evenement; sluit: () => void }) {
  const app = useApp();
  useMeldingWegBijOpenen();
  const [naam, zetNaam] = useState(bestaand?.naam ?? '');
  const [datum, zetDatum] = useState(bestaand?.datum ?? '');
  const [omschrijving, zetOmschrijving] = useState(bestaand?.omschrijving ?? '');
  const [fout, zetFout] = useState<string | null>(null);
  const [verwijderen, zetVerwijderen] = useState(false);
  // De versie bij het openen: wijzigde iemand anders het evenement intussen, dan een conflict in plaats van een stille
  // overschrijving; opnieuw opslaan zet dan bewust jouw waarden door (zoals bij Plannen).
  const [beginVersie] = useState(() => bestaand?.versie);
  const [conflict, zetConflict] = useState(false);
  const aantalLijsten = bestaand ? lijstenVan(app.staat.evenementLijsten, bestaand.id).length : 0;

  // Opslaan loopt één keer tegelijk; een antwoord na het sluiten van het venster sluit of opent niets meer (zoals Plannen).
  const nogOpen = useNogOpen();
  const { bezig, bewaar } = useEenKeer(async () => {
    const n = schoon(naam);
    if (!n) { zetFout('Geef het evenement een naam.'); return; }
    if (!datum || !isGeldigeDatum(datum)) { zetFout('Kies de datum van het evenement.'); return; }
    const velden = { naam: n, datum, omschrijving: omschrijving.trim() || undefined };
    if (bestaand) {
      const u = await app.evenementBijwerken({ ...bestaand, ...velden, versie: conflict ? bestaand.versie : beginVersie }, `${n} aangepast`);
      if (u === 'conflict') { zetConflict(true); return; }
      if (u !== 'ok') { zetFout(OPSLAAN_MISLUKT); return; }
      if (nogOpen()) sluit();
      return;
    }
    const id = await app.evenementToevoegen({ ...velden, gearchiveerdOp: null });
    if (!id) { zetFout(OPSLAAN_MISLUKT); return; }
    if (!nogOpen()) return;
    sluit();
    app.openEvenement(id);
  });

  return (
    <Venster titel={bestaand ? 'Evenement aanpassen' : 'Nieuw evenement'} sluit={sluit} vast={bezig}>
      <form onSubmit={bewaar} noValidate>
        <label className="veld"><span className="veld-label">Naam</span>
          <input value={naam} maxLength={100} autoComplete="off" placeholder="Bijv. Verjaardag" autoFocus={!bestaand}
            onChange={e => { zetNaam(e.target.value); zetFout(null); }} />
        </label>
        <label className="veld"><span className="veld-label">Datum</span>
          <input type="date" value={datum} onChange={e => { zetDatum(e.target.value); zetFout(null); }} />
        </label>
        <label className="veld"><span className="veld-label">Omschrijving <span className="optioneel">(optioneel)</span></span>
          <textarea value={omschrijving} maxLength={4000} rows={2} onChange={e => zetOmschrijving(e.target.value)} />
        </label>
        <p className="stil-tekst plan-gedeeld">Iedereen in het huishouden ziet dit evenement en kan meehelpen.</p>
        {fout && <p className="veld-fout" role="alert">{fout}</p>}
        {conflict && <p className="veld-fout" role="alert">{CONFLICT_IN_VENSTER}</p>}
        <button type="submit" className="knop breed" onClick={bewaar} disabled={bezig}>{bestaand ? 'Opslaan' : 'Evenement maken'}</button>
      </form>
      {bestaand && !verwijderen && (
        <>
          <button type="button" className="tekstknop" onClick={() => { app.evenementArchiveren(bestaand, !bestaand.gearchiveerdOp); sluit(); }}>
            {bestaand.gearchiveerdOp ? 'Weer actief maken' : 'Archiveren'}
          </button>
          <button type="button" className="tekstknop vak-verwijder" onClick={() => zetVerwijderen(true)}>Evenement verwijderen</button>
        </>
      )}
      {bestaand && verwijderen && (
        <div className="detail-bevestig" role="group" aria-label="Verwijderen bevestigen">
          <p>{bestaand.naam} verwijderen?</p>
          {aantalLijsten > 0 && <p className="stil-tekst">{aantalLijsten === 1 ? 'De lijst gaat' : `De ${aantalLijsten} lijsten gaan`} mee. Je kunt het direct ongedaan maken.</p>}
          <button type="button" className="knop breed gevaar" onClick={() => { app.evenementVerwijderen(bestaand); sluit(); app.openEvenement(null); }}>Ja, verwijderen</button>
          <button type="button" className="knop breed stil" onClick={() => zetVerwijderen(false)}>Nee, terug</button>
        </div>
      )}
    </Venster>
  );
}

/** Een afvinklijst maken, of hernoemen, de deadline wijzigen en verwijderen. */
export function LijstVenster({ evenementId, bestaand, sluit }: { evenementId: string; bestaand?: EvenementLijst; sluit: () => void }) {
  const app = useApp();
  useMeldingWegBijOpenen();
  const [naam, zetNaam] = useState(bestaand?.naam ?? '');
  const [deadline, zetDeadline] = useState(bestaand?.deadline ?? '');
  const [fout, zetFout] = useState<string | null>(null);
  const [verwijderen, zetVerwijderen] = useState(false);
  const [beginVersie] = useState(() => bestaand?.versie);
  const [conflict, zetConflict] = useState(false);
  const aantal = bestaand ? itemsVan(app.staat.evenementItems, bestaand.id).length : 0;

  // Opslaan loopt één keer tegelijk; een antwoord na het sluiten van het venster sluit of opent niets meer (zoals Plannen).
  const nogOpen = useNogOpen();
  const { bezig, bewaar } = useEenKeer(async () => {
    const n = schoon(naam);
    if (!n) { zetFout('Geef de lijst een naam.'); return; }
    if (deadline && !isGeldigeDatum(deadline)) { zetFout('Kies een geldige deadline.'); return; }
    if (bestaand) {
      const u = await app.evenementLijstBijwerken({ ...bestaand, naam: n, deadline: deadline || null, versie: conflict ? bestaand.versie : beginVersie }, `${n} aangepast`);
      if (u === 'conflict') { zetConflict(true); return; }
      if (u !== 'ok') { zetFout(OPSLAAN_MISLUKT); return; }
    } else if (!(await app.evenementLijstToevoegen(evenementId, n, deadline || null))) { zetFout(OPSLAAN_MISLUKT); return; }
    if (nogOpen()) sluit();
  });

  return (
    <Venster titel={bestaand ? 'Lijst aanpassen' : 'Nieuwe lijst'} sluit={sluit} vast={bezig}>
      <form onSubmit={bewaar} noValidate>
        <label className="veld"><span className="veld-label">Naam</span>
          <input value={naam} maxLength={60} autoComplete="off" placeholder="Bijv. Boodschappen" autoFocus={!bestaand}
            onChange={e => { zetNaam(e.target.value); zetFout(null); }} />
        </label>
        <label className="veld"><span className="veld-label">Deadline <span className="optioneel">(optioneel)</span></span>
          <input type="date" value={deadline} onChange={e => { zetDeadline(e.target.value); zetFout(null); }} />
        </label>
        {fout && <p className="veld-fout" role="alert">{fout}</p>}
        {conflict && <p className="veld-fout" role="alert">{CONFLICT_IN_VENSTER}</p>}
        <button type="submit" className="knop breed" onClick={bewaar} disabled={bezig}>{bestaand ? 'Opslaan' : 'Lijst toevoegen'}</button>
      </form>
      {bestaand && !verwijderen && (
        <button type="button" className="tekstknop vak-verwijder" onClick={() => zetVerwijderen(true)}>Lijst verwijderen</button>
      )}
      {bestaand && verwijderen && (
        <div className="detail-bevestig" role="group" aria-label="Verwijderen bevestigen">
          <p>{bestaand.naam} verwijderen?</p>
          {aantal > 0 && <p className="stil-tekst">{aantal === 1 ? 'Het item gaat' : `De ${aantal} items gaan`} mee. Je kunt het direct ongedaan maken.</p>}
          <button type="button" className="knop breed gevaar" onClick={() => { app.evenementLijstVerwijderen(bestaand); sluit(); }}>Ja, verwijderen</button>
          <button type="button" className="knop breed stil" onClick={() => zetVerwijderen(false)}>Nee, terug</button>
        </div>
      )}
    </Venster>
  );
}

/** Een item hernoemen of verwijderen. */
export function EvenementItemVenster({ item, sluit }: { item: EvenementItem; sluit: () => void }) {
  const app = useApp();
  useMeldingWegBijOpenen();
  const [naam, zetNaam] = useState(item.naam);
  const [fout, zetFout] = useState<string | null>(null);
  const [beginVersie] = useState(() => item.versie);
  const [conflict, zetConflict] = useState(false);

  // Opslaan loopt één keer tegelijk; een antwoord na het sluiten van het venster sluit of opent niets meer (zoals Plannen).
  const nogOpen = useNogOpen();
  const { bezig, bewaar } = useEenKeer(async () => {
    const n = schoon(naam);
    if (!n) { zetFout('Geef het item een naam.'); return; }
    if (n !== item.naam) {
      const u = await app.evenementItemHernoemen({ ...item, versie: conflict ? item.versie : beginVersie }, n);
      if (u === 'conflict') { zetConflict(true); return; }
      if (u !== 'ok') { zetFout(OPSLAAN_MISLUKT); return; }
    }
    if (nogOpen()) sluit();
  });

  return (
    <Venster titel="Item aanpassen" sluit={sluit} vast={bezig}>
      <form onSubmit={bewaar} noValidate>
        <label className="veld"><span className="veld-label">Naam</span>
          <input value={naam} maxLength={200} autoComplete="off" onChange={e => { zetNaam(e.target.value); zetFout(null); }} />
        </label>
        {fout && <p className="veld-fout" role="alert">{fout}</p>}
        {conflict && <p className="veld-fout" role="alert">{CONFLICT_IN_VENSTER}</p>}
        <button type="submit" className="knop breed" onClick={bewaar} disabled={bezig}>Opslaan</button>
      </form>
      <button type="button" className="tekstknop vak-verwijder" onClick={() => { app.evenementItemVerwijderen(item); sluit(); }}>Item verwijderen</button>
    </Venster>
  );
}
