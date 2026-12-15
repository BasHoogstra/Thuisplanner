-- Thuisplanner · Agenda 2.0: de indeling van de agenda als persoonlijke voorkeur (besluit van 15 december 2026).
-- ALLEEN LOKAAL, op een eigen stack. Niet naar staging of de bèta zonder een afzonderlijk akkoord.
--
-- Eén nieuwe sleutel in account_preferences: agenda.stijl, met "b" (weeklijst, de standaard) of "a" (doorlopende maand en
-- een dag met uren). Bouwt voort op 20261203120000_meldingen.sql: beide functies hieronder zijn die versie, met alleen
-- deze sleutel erbij. Geen nieuwe tabel, kolom, recht of policy; bestaande rijen blijven geldig, en zonder sleutel geldt B.
--
-- Terugdraaien: eerst de sleutel weghalen (update public.account_preferences set prefs = prefs - 'agenda.stijl'), dan beide
-- functies uit 20261203120000 terugzetten. Andersom zou de controle op de tabel bestaande rijen met de sleutel weigeren.

create or replace function private.voorkeur_geldig(p_key text, p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case p_key
    when 'startscherm' then p_value in ('"vandaag"', '"agenda"', '"taken"', '"boodschappen"')
    when 'overzicht.afspraken' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.taken' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.boodschappen' then jsonb_typeof(p_value) = 'boolean'
    when 'overzicht.verder' then jsonb_typeof(p_value) = 'boolean'
    when 'agenda.weergave' then p_value in ('"dag"', '"week"', '"maand"', '"taken"')
    when 'agenda.wie' then p_value in ('"iedereen"', '"ik"')
    when 'agenda.stijl' then p_value in ('"a"', '"b"')
    -- Meldingen (pushmeldingen fase 1). Ontbreekt een sleutel, dan geldt de standaard (private.meldingen_standaard).
    when 'meldingen.aan' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.afspraken' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.afspraken.vooraf' then jsonb_typeof(p_value) = 'number' and p_value in ('0', '5', '10', '15', '30', '60', '120', '1440')
    when 'meldingen.afspraken.heledag' then p_value in ('"uit"', '"dag"', '"avond"')
    when 'meldingen.afspraken.heledag.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '11:00')
                                              or private.meldingen_tijd_geldig(p_value, '18:00', '22:00')
    when 'meldingen.taken' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.taken.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    when 'meldingen.toegewezen' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.jaarlijks' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.jaarlijks.vooraf' then jsonb_typeof(p_value) = 'number' and p_value in ('0', '1', '7')
    when 'meldingen.jaarlijks.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    when 'meldingen.vakantie' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.vakantie.vooraf' then jsonb_typeof(p_value) = 'number' and p_value in ('1', '3', '7')
    when 'meldingen.vakantie.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    when 'meldingen.stil' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.stil.van' then private.meldingen_tijd_geldig(p_value, '00:00', '23:45')
    when 'meldingen.stil.tot' then private.meldingen_tijd_geldig(p_value, '00:00', '23:45')
    when 'meldingen.inhoud' then p_value in ('"kort"', '"details"')
    else false
  end, false)
$$;

-- Herstellen: 'weergave' zet ook de indeling van de agenda terug.
create or replace function private.reset_preferences(p_scope text)
returns table (prefs jsonb, version integer) language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_scope is null or p_scope not in ('weergave', 'meldingen') then
    raise exception 'Onbekende keuze' using errcode = '22023';
  end if;
  return query
  insert into public.account_preferences as a (user_id) values (uid)
  on conflict (user_id) do update
    set prefs = case p_scope
          when 'weergave' then a.prefs - array['startscherm', 'overzicht.afspraken', 'overzicht.taken', 'overzicht.boodschappen',
                                               'overzicht.verder', 'agenda.weergave', 'agenda.wie', 'agenda.stijl']
          else a.prefs - coalesce((select array_agg(k) from jsonb_object_keys(a.prefs) k where k like 'meldingen.%'), '{}'::text[])
        end,
        version = a.version + 1
  returning a.prefs, a.version;
end $$;
