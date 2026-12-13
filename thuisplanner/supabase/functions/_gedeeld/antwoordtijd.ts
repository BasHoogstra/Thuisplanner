// De vaste antwoordtijd van stuur-code (geen adresverraad via de tijd; Codex-review PR #64). Elk antwoord dat er als
// succes uitziet, en een mislukte verzending, duurt minstens zo lang. Dat moet langer zijn dan een verzending kan duren
// (de tijdslimiet van de hook), anders duurt een inlogcode bij een trage aanbieder langer dan het stille antwoord. En
// samen met het opstarten van de functie ruim onder de 5 seconden die Supabase Auth op de hook wacht.
import { TIJDSLIMIET_CODE_MS } from './aanbieder.ts';

export const MINIMALE_DUUR_MS = TIJDSLIMIET_CODE_MS + 300;

/** Wacht tot er sinds `begin` (performance.now()) minstens MINIMALE_DUUR_MS voorbij is; zonder begin meteen. */
export async function minstens(begin: number | null): Promise<void> {
  if (begin === null) return;
  const rest = MINIMALE_DUUR_MS - (performance.now() - begin);
  if (rest > 0) await new Promise(r => setTimeout(r, rest));
}
