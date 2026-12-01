// Typen voor migraties-online.mjs (de uitrolblokkade; docs/thuisplanner-uitrolblokkade.md), voor de tests en de build.
export declare const MIGRATIES: string;
/** De versies van de migratiebestanden in een map, oplopend. */
export declare function migratieVersies(map?: string): string[];
/** De online stand: een versie, of de functie public.schema_versie() ontbreekt. */
export type OnlineStand = { versie: string; ontbreekt?: undefined } | { ontbreekt: true; versie?: undefined };
/** Het oordeel zonder netwerk; geen fouten = in orde. */
export declare function migratieOordeel(invoer: { repo: string[]; online: OnlineStand; nieuwInPr?: string[] }): { fouten: string[]; waarschuwingen: string[] };
/** Leest de hoogste online versie via PostgREST; gooit bij elke andere fout dan een ontbrekende functie. */
export declare function leesOnlineVersie(invoer: { url: string; sleutel: string; fetchImpl?: typeof fetch }): Promise<OnlineStand>;
/** De versies die HEAD toevoegt ten opzichte van de basis (git). */
export declare function nieuweVersies(basis: string, cwd?: string): string[];
