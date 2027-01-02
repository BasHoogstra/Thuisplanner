-- Thuisplanner · Agenda 2.0: de indeling van de agenda als persoonlijke voorkeur (besluit van 15 december 2026).
-- ALLEEN LOKAAL. Niet naar staging of de bèta zonder een afzonderlijk akkoord van Bas.
--
-- Eén nieuwe sleutel in account_preferences: agenda.stijl, met "b" (weeklijst, de standaard) of "a" (doorlopende maand en
-- een dag met uren). Beide functies hieronder zijn die uit 20261124120000_account_preferences.sql, met alleen deze sleutel
-- erbij. Los van de pushmeldingen: er staat geen enkele sleutel `meldingen.*` in. Een latere migratie die deze functies
-- vervangt, moet deze sleutel meenemen.
-- Geen nieuwe tabel, kolom, recht of policy; bestaande rijen blijven geldig, en zonder de sleutel geldt B. Oude clients
-- kennen de sleutel niet en negeren hem.
--
-- Terugdraaien: eerst de sleutel weghalen (update public.account_preferences set prefs = prefs - 'agenda.stijl'), dan beide
-- functies uit 20261124120000 terugzetten. Andersom zou de controle op de tabel bestaande rijen met de sleutel weigeren.

create or replace function private.voorkeur_geldig(p_key text, p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case p_key
    when 'startscherm' then p_value in ('"vandaag"', '"agenda"', '"taken"', '"boodschappen"')
    when 'overzicht.afspraken' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.taken' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.boodschappen' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.verder' then jsonb_typeof(p_value) = 'boolean'
    when 'agenda.weergave' then p_value in ('"dag"', '"week"', '"maand"', '"taken"')
    when 'agenda.wie' then p_value in ('"iedereen"', '"ik"')
    when 'agenda.stijl' then p_value in ('"a"', '"b"')
    else false
  end
$$;

-- Herstellen: 'weergave' zet ook de indeling van de agenda terug.
create or replace function private.reset_preferences(p_scope text)
returns table (prefs jsonb, version integer) language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_scope is distinct from 'weergave' then
    raise exception 'Onbekende keuze' using errcode = '22023';
  end if;
  return query
  insert into public.account_preferences as a (user_id) values (uid)
  on conflict (user_id) do update
    set prefs = a.prefs - array['startscherm', 'overzicht.afspraken', 'overzicht.taken', 'overzicht.boodschappen',
                                'overzicht.verder', 'agenda.weergave', 'agenda.wie', 'agenda.stijl'],
        version = a.version + 1
  returning a.prefs, a.version;
end $$;
