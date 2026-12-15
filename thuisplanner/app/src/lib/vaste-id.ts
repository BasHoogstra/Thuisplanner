// Toevoegen zonder dubbel: valt het antwoord weg nadat de server al opsloeg, dan is de uitkomst onzeker en probeert de
// gebruiker het opnieuw. Dezelfde invoer houdt daarom dezelfde UUID tot de opslag bevestigd is; de server kent die dan al.
import { uuidV4 } from '../../../sync/thuisplanner-sync.js';

export interface VasteIds {
  /** Voert `doe` uit met de UUID van deze invoer. Tijdens de poging staat die niet klaar: tweemaal snel hetzelfde blijft twee. */
  met: <R extends { ok: boolean }>(poging: unknown[], doe: (id: string) => Promise<R> | undefined) => Promise<{ id: string; r: R | undefined }>;
  /** Verwijderd: was de toevoeging nog onzeker, dan is dezelfde invoer daarna echt nieuw. */
  vergeet: (id: string) => void;
}

export function maakVasteIds(): VasteIds {
  const onaf = new Map<string, string>();
  return {
    met: async (poging, doe) => {
      const sleutel = JSON.stringify(poging);
      const id = onaf.get(sleutel) ?? uuidV4();
      onaf.delete(sleutel);
      const r = await doe(id);
      if (!r?.ok) onaf.set(sleutel, id);
      return { id, r };
    },
    vergeet: id => { for (const [k, v] of onaf) if (v === id) onaf.delete(k); },
  };
}
