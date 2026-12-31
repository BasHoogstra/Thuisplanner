-- Thuisplanner · beveiligingsreview van 31 december 2026: een daggrens voor de uitlegmail ("besloten test").
--
-- Wie niet op de testerslijst staat en geen uitnodiging heeft, krijgt hoogstens één uitlegmail per adres per dag. Een grens
-- over alle adressen samen ontbrak: met een paar honderd verzonnen adressen was het maandtegoed van de mailaanbieder op,
-- en kreeg niemand nog een inlogcode of uitnodiging. Nu gaan er hoogstens uitleg_per_dag (10) per 24 uur uit. Daarboven
-- blijft het stil, met precies hetzelfde antwoord ('registratie-stil', bestaand gedrag).
--
-- Eén kolom erbij en één functie vervangen (zelfde aanroep, zelfde uitkomsten). Er verdwijnen geen gegevens; inloggen van
-- bestaande accounts en registratie van genodigden veranderen niet. Rechten blijven gelijk (create or replace).

alter table private.k1_grenzen add column uitleg_per_dag integer not null default 10
  constraint k1_grenzen_uitleg check (uitleg_per_dag between 0 and 100000);

create or replace function private.k1_nieuwe_code(p_adres_hmac text, p_email text, p_user_id uuid, p_soort text, p_code_hmac text, p_token_hash_enc text)
returns table (uitkomst text, code_id uuid) language plpgsql security definer set search_path = '' as $$
declare
  g private.k1_grenzen%rowtype;
  inst private.instellingen%rowtype;
  a private.k1_accounts%rowtype;
  nieuw uuid;
begin
  select * into g from private.k1_grenzen where id = 1;
  -- Zonder grenzenrij geen codes (fail-closed; anders zijn de grenzen NULL en telt niets mee).
  if not found then return query select 'codes-uit'::text, null::uuid; return; end if;
  select * into inst from private.instellingen where id = 1;
  -- Zonder instellingenrij geen codes (fail-closed; anders zijn codes_aan en registratie_open NULL en slaan ze over).
  if not found then return query select 'codes-uit'::text, null::uuid; return; end if;
  if not inst.codes_aan then return query select 'codes-uit'::text, null::uuid; return; end if;
  insert into private.k1_accounts (adres_hmac) values (p_adres_hmac) on conflict do nothing;
  select * into a from private.k1_accounts where adres_hmac = p_adres_hmac for update;
  if a.kwartier_start < now() - interval '15 minutes' then
    update private.k1_accounts set aanvragen_kwartier = 0, kwartier_start = now() where adres_hmac = p_adres_hmac returning * into a;
  end if;
  if a.dag_start < now() - interval '24 hours' then
    update private.k1_accounts set aanvragen_dag = 0, dag_start = now() where adres_hmac = p_adres_hmac returning * into a;
  end if;
  if a.aanvragen_kwartier >= g.aanvragen_kwartier or a.aanvragen_dag >= g.aanvragen_dag then
    return query select 'te-vaak'::text, null::uuid; return;
  end if;
  update private.k1_accounts set aanvragen_kwartier = aanvragen_kwartier + 1, aanvragen_dag = aanvragen_dag + 1 where adres_hmac = p_adres_hmac;
  -- L1: pas ná de grenzen (een onbekend adres loopt op dezelfde aanvraag vast als een bestaand account).
  if p_soort = 'signup' and not private.k1_registratie_toegestaan(p_email) then
    if a.uitleg_op is not null and a.uitleg_op > now() - interval '24 hours' then
      return query select 'registratie-stil'::text, null::uuid; return;
    end if;
    -- Alle adressen samen: anders maakt een vreemde met verzonnen adressen het mailtegoed op, en krijgt niemand nog een
    -- inlogcode. Na elkaar tellen (slot op één sleutel, altijd ná de rij van het adres). Naar buiten geen verschil.
    perform pg_advisory_xact_lock(hashtextextended('thuisplanner:k1:uitlegmail', 0));
    if (select count(*) from private.k1_accounts t where t.uitleg_op > now() - interval '24 hours') >= g.uitleg_per_dag then
      return query select 'registratie-stil'::text, null::uuid; return;
    end if;
    update private.k1_accounts set uitleg_op = now() where adres_hmac = p_adres_hmac;
    return query select 'registratie-dicht'::text, null::uuid; return;
  end if;
  update private.k1_codes set status = 'vervangen' where adres_hmac = p_adres_hmac and status = 'actief';
  insert into private.k1_codes (adres_hmac, user_id, soort, code_hmac, token_hash_enc, verloopt)
    values (p_adres_hmac, p_user_id, p_soort, p_code_hmac, p_token_hash_enc, now() + g.code_geldig) returning id into nieuw;
  return query select 'ok'::text, nieuw;
end $$;
