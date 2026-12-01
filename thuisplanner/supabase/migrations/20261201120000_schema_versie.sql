-- Thuisplanner · De uitrolblokkade (P1-vervolg §2, akkoord Bas 30 november 2026; docs/thuisplanner-uitrolblokkade.md).
-- ALLEEN LOKAAL tot een afzonderlijk akkoord voor staging. Nummer gereserveerd door de regie (30 november 2026).
--
-- Waarom: #68 werd op 29 november gemerged en door Cloudflare Pages uitgerold terwijl zijn migratie nog niet online stond.
-- De volgorde is altijd "eerst de migratie, dan de merge". Twee controles bewaken dat: een GitHub-job vóór de merge en een
-- vangnet in de Pages-build. Beide lezen de online stand met de publieke sleutel, zonder databasewachtwoord of
-- service-rolsleutel: via deze ene functie.
--
-- Wat de functie geeft: alleen de hoogste toegepaste migratieversie (bijvoorbeeld '20261127120000'), of null als de
-- migratiegeschiedenis niet bestaat (de nabootsing van de tests). Geen gegevens van huishoudens of accounts; de versies
-- staan ook al in de openbare repository.
--
-- Bewuste, smalle uitzondering op twee huisregels (ook vastgelegd in tests/statisch.js en KG-T74 van rls_tests.sql):
--  1. security definer in public (anders kan anon de migratiegeschiedenis niet lezen; anon krijgt geen toegang tot het
--     schema private);
--  2. uitvoerbaar voor anon (de controles hebben alleen de publieke sleutel, geen sessie).
-- Alleen lezen, vast en leeg search_path, plpgsql zodat de functie ook zonder supabase_migrations aangemaakt kan worden.

create function public.schema_versie()
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is null then return null; end if;
  return (select max(version) from supabase_migrations.schema_migrations);
exception when others then
  -- Zoals elke publieke functie (KG-T46): de fout zonder DETAIL of HINT doorgeven.
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;

revoke all on function public.schema_versie() from public;
grant execute on function public.schema_versie() to anon, authenticated;
