-- Thuisplanner · De weergave van Vandaag per account (opdracht Bas, 29 december 2026; Vandaag Designlab).
-- ALLEEN LOKAAL. Niet naar staging of de bèta zonder een afzonderlijk akkoord van Bas.
--
-- Waarom: de gekozen weergave (Tijdlijn, Gezinsfocus, Compact, Mijn Vandaag of een van de bestaande) en de eigen indeling van
-- Mijn Vandaag moeten op elk toestel van dezelfde gebruiker gelden. Nu staan ze alleen op het toestel.
--
-- Productregels (zoals 20261124120000):
--  1. Per account, nooit per huishouden of lid. Alleen het eigen account leest en wijzigt de eigen rij.
--  2. Alleen bekende waarden: een vaste lijst weergaven en kaarten, en per kaart drie keer aan/uit. Geen vrije tekst.
--  3. Leeg (null) betekent: nog nooit gekozen. Bestaande accounts houden dus wat ze hebben; er is niets om te zetten.
--  4. De bestaande functies voor voorkeuren veranderen niet; oude clients merken niets.
--  5. De kolom verdwijnt met de rij, en de rij met het account.
--
-- Terugdraaien: drop function public.set_overview_layout(jsonb), private.set_overview_layout(jsonb);
--               alter table public.account_preferences drop column overzicht; drop function private.overzicht_geldig(jsonb);

create function private.overzicht_geldig(p_layout jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(p_layout) <> 'object' or jsonb_typeof(p_layout -> 'mijn') <> 'array' then false
    else (select count(*) = 2 from jsonb_object_keys(p_layout))
      -- Dezelfde lijst als INDELINGEN in app/src/lib/uiterlijk.ts, plus 'stijl' (volgt de gekozen stijl).
      and p_layout -> 'indeling' in ('"stijl"', '"tijdlijn"', '"gezinsfocus"', '"compact"', '"mijn"',
        '"lijst"', '"gezinshub"', '"dagritme"', '"weekplanner"', '"volgende"', '"tegels"')
      -- Dezelfde lijst als KAARTEN in app/src/lib/mijn-vandaag.ts; elke kaart hoogstens één keer.
      and (select count(*) between 1 and 9 and count(*) = count(distinct k -> 'id') and bool_and(
             case when jsonb_typeof(k) <> 'object' then false
             else coalesce(k -> 'id' in ('"eerst"', '"gezin"', '"boodschappen"', '"aandacht"', '"plan"', '"bijzonder"', '"later"', '"klaar"', '"verder"')
               and jsonb_typeof(k -> 'aan') = 'boolean' and jsonb_typeof(k -> 'half') = 'boolean' and jsonb_typeof(k -> 'dicht') = 'boolean'
               and k - array['id', 'aan', 'half', 'dicht'] = '{}'::jsonb, false) end)
           from jsonb_array_elements(p_layout -> 'mijn') k)
    end, false)
$$;
revoke all on function private.overzicht_geldig(jsonb) from public, anon, authenticated;

alter table public.account_preferences add column overzicht jsonb;
alter table public.account_preferences add constraint account_preferences_overzicht_check
  check (overzicht is null or private.overzicht_geldig(overzicht));
grant select (overzicht) on public.account_preferences to authenticated;

-- De hele weergave in één keer: het laatste toestel wint. Een onbekende waarde: 22023.
create function private.set_overview_layout(p_layout jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_layout is null or not private.overzicht_geldig(p_layout) then
    raise exception 'Onbekende weergave' using errcode = '22023';
  end if;
  insert into public.account_preferences as a (user_id, overzicht) values (uid, p_layout)
  on conflict (user_id) do update set overzicht = p_layout, version = a.version + 1;
end $$;
revoke all on function private.set_overview_layout(jsonb) from public, anon;
grant execute on function private.set_overview_layout(jsonb) to authenticated;

create function public.set_overview_layout(p_layout jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.set_overview_layout(p_layout);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;
revoke all on function public.set_overview_layout(jsonb) from public, anon;
grant execute on function public.set_overview_layout(jsonb) to authenticated;
