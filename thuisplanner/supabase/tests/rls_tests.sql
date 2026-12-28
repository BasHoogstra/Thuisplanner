-- Thuisplanner KG-1 + KG-5B (+ herstelronde 1) + KG-5C: RLS- en rechtentestmatrix. Alles in één transactie die aan het eind wordt
-- teruggedraaid: er blijft niets achter. Alleen lokaal (thuisplanner/supabase/tests/run.sh); nooit op
-- een gedeelde of productiedatabase draaien. Synthetische accounts op @test.invalid.
--
-- Personen:
--   Anna    eigenaar van huishouden H1 (De Wit)
--   Lisa    volwassen lid van H1 zonder account; krijgt via een uitnodiging een account en beheer
--   Kees   account; wordt via een algemene uitnodiging nieuw lid van H1, later gearchiveerd
--   Mira   eigenaar van huishouden H2 (Bakker) én gewoon lid van H1 (één account, twee huishoudens)
--   Eve    buitenstaander met account
--   Lynn   kind zonder account (H1); Opa volwassene zonder account (H1); Noor kind zonder account (H2)
-- Elke test die faalt, stopt het script met een melding die begint met het testnummer (KG-Txx).

begin;

-- Hulpmiddelen (verdwijnen met de rollback).
-- Een actieve sessie in auth.sessions (de toegangspoort controleert die), als postgres aangemaakt.
create function pg_temp.sessie(p_id uuid, p_user uuid) returns void language plpgsql security definer as $$
begin
  insert into auth.sessions (id, user_id) values (p_id, p_user) on conflict (id) do nothing;
end $$;
-- Inloggen zoals na een code: amr 'otp' en een bestaande sessie (session_id = het account-id).
create function pg_temp.als(p_user text) returns void language plpgsql as $$
begin
  perform pg_temp.sessie(current_setting('test.' || p_user)::uuid, current_setting('test.' || p_user)::uuid);
  perform set_config('request.jwt.claims',
    json_build_object('sub', current_setting('test.' || p_user), 'role', 'authenticated',
      'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1)),
      'session_id', current_setting('test.' || p_user))::text, true);
end $$;
-- Inloggen met een andere manier (bijvoorbeeld 'password'), of een sessie die niet (meer) bestaat.
create function pg_temp.als_met(p_user text, p_amr jsonb, p_sessie text) returns void language plpgsql as $$
begin
  perform pg_temp.sessie(current_setting('test.' || p_user)::uuid, current_setting('test.' || p_user)::uuid);
  perform set_config('request.jwt.claims',
    (jsonb_build_object('sub', current_setting('test.' || p_user), 'role', 'authenticated', 'session_id', p_sessie)
     || case when p_amr is null then '{}'::jsonb else jsonb_build_object('amr', p_amr) end)::text, true);
end $$;
create function pg_temp.ok(p_naam text) returns void language plpgsql as $$
begin
  perform set_config('test.aantal', (coalesce(nullif(current_setting('test.aantal', true), ''), '0')::int + 1)::text, true);
end $$;
-- true als de opdracht een fout geeft (rechten, RLS-check, constraint of functie-uitzondering).
create function pg_temp.faalt(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return true;
end $$;
-- Aantal rijen dat een query oplevert, gezien als de huidige rol.
create function pg_temp.aantal(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') q' into n;
  return n;
end $$;
-- Aantal rijen dat een update of delete raakt, gezien als de huidige rol.
create function pg_temp.geraakt(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- De productiestand van de poort (ook als de lokale seed de ontwikkelmodus aanzette; alles wordt teruggedraaid),
-- met de testpoort G1 open voor de bestaande scenario's; KG-T65 tot en met T70 toetsen de poort zelf.
update private.instellingen set wachtwoordsessies_toegestaan = false, sessiecontrole = true, onderhoud = null,
  registratie_open = true, codes_aan = true, huishouden_open = true;
select set_config('test.anna',   gen_random_uuid()::text, true);
select set_config('test.lisa', gen_random_uuid()::text, true);
select set_config('test.kees',  gen_random_uuid()::text, true);
select set_config('test.mira',  gen_random_uuid()::text, true);
select set_config('test.eve',   gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.anna')::uuid,   'anna@test.invalid'),
  (current_setting('test.lisa')::uuid, 'lisa@test.invalid'),
  (current_setting('test.kees')::uuid,  'kees@test.invalid'),
  (current_setting('test.mira')::uuid,  'mira@test.invalid'),
  (current_setting('test.eve')::uuid,   'eve@test.invalid');

set local role authenticated;

-- KG-T01 Huishouden aanmaken: Anna wordt eigenaar met account.
select pg_temp.als('anna');
select set_config('test.h1', public.create_household('De Wit', 'Anna')::text, true);
do $$ begin
  if (select count(*) from public.households) <> 1 then raise exception 'KG-T01: Anna ziet haar huishouden niet'; end if;
  if not exists (select 1 from public.household_members m join public.my_memberships() me on me.member_id = m.id
                 where m.role = 'owner' and m.kind = 'adult' and m.status = 'active' and m.has_account and m.linked_at is not null)
    then raise exception 'KG-T01: Anna is geen actieve eigenaar met account'; end if;
  perform pg_temp.ok('KG-T01');
end $$;

-- KG-T02 Ongeldige invoer wordt geweigerd.
do $$ begin
  if not pg_temp.faalt($q$ select public.create_household('', 'Anna') $q$) then raise exception 'KG-T02: lege huishoudnaam toegestaan'; end if;
  if not pg_temp.faalt($q$ select public.create_household('X', null) $q$) then raise exception 'KG-T02: huishouden zonder eigen naam toegestaan'; end if;
  if not pg_temp.faalt($q$ select public.create_household('X', repeat('a', 81)) $q$) then raise exception 'KG-T02: naam van 81 tekens toegestaan'; end if;
  if not pg_temp.faalt(format($q$ select public.add_member(%L, 'X', 'baby') $q$, current_setting('test.h1'))) then raise exception 'KG-T02: onbekende soort lid toegestaan'; end if;
  perform pg_temp.ok('KG-T02');
end $$;

-- KG-T03 Leden zonder account: Lisa en Opa (volwassen), Lynn (kind).
select set_config('test.m_lisa', public.add_member(current_setting('test.h1')::uuid, 'Lisa', 'adult')::text, true);
select set_config('test.m_lynn',  public.add_member(current_setting('test.h1')::uuid, 'Lynn', 'child')::text, true);
select set_config('test.m_opa',   public.add_member(current_setting('test.h1')::uuid, 'Opa', 'adult')::text, true);
do $$ begin
  if (select count(*) from public.household_members) <> 4 then raise exception 'KG-T03: verwacht 4 leden'; end if;
  if (select count(*) from public.household_members where not has_account) <> 3 then raise exception 'KG-T03: verwacht 3 leden zonder account'; end if;
  if exists (select 1 from public.household_members where not has_account and role <> 'member') then raise exception 'KG-T03: lid zonder account heeft beheerrol'; end if;
  if (select kind from public.household_members where id = current_setting('test.m_lynn')::uuid) <> 'child' then raise exception 'KG-T03: Lynn is geen kind-lid'; end if;
  perform pg_temp.ok('KG-T03');
end $$;

-- KG-T04 Uitnodigingen maken. De token komt één keer terug; de hash is via de API niet leesbaar.
select set_config('test.tok_lisa', public.create_invite(current_setting('test.h1')::uuid, current_setting('test.m_lisa')::uuid, 'admin'), true);
select set_config('test.tok_kees',  public.create_invite(current_setting('test.h1')::uuid), true);
select set_config('test.tok_mira',  public.create_invite(current_setting('test.h1')::uuid), true);
do $$ begin
  if current_setting('test.tok_lisa') !~ '^[0-9a-f]{64}$' then raise exception 'KG-T04: token heeft geen 256 bit hex-vorm'; end if;
  if current_setting('test.tok_lisa') = current_setting('test.tok_kees') then raise exception 'KG-T04: tokens niet uniek'; end if;
  if (select count(*) from public.household_invites) <> 3 then raise exception 'KG-T04: eigenaar ziet zijn uitnodigingen niet'; end if;
  if not pg_temp.faalt($q$ select token_hash from public.household_invites $q$) then raise exception 'KG-T04: tokenhash leesbaar via de API'; end if;
  if not pg_temp.faalt($q$ select * from public.household_invites $q$) then raise exception 'KG-T04: select * op uitnodigingen geeft de tokenhash prijs'; end if;
  perform pg_temp.ok('KG-T04');
end $$;
-- De token staat nergens leesbaar opgeslagen (als postgres gecontroleerd).
reset role;
do $$ begin
  if exists (select 1 from public.household_invites where token_hash = current_setting('test.tok_lisa')) then
    raise exception 'KG-T04: token zelf opgeslagen in plaats van een hash'; end if;
  if not exists (select 1 from public.household_invites
                 where token_hash = encode(extensions.digest(current_setting('test.tok_lisa'), 'sha256'), 'hex')) then
    raise exception 'KG-T04: hash van de token niet gevonden'; end if;
end $$;
set local role authenticated;

-- KG-T05 Een buitenstaander (Eve) ziet en wijzigt niets van H1.
select pg_temp.als('eve');
do $$ declare h text := current_setting('test.h1'); begin
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T05: Eve ziet een huishouden'; end if;
  if pg_temp.aantal('select 1 from public.household_members') <> 0 then raise exception 'KG-T05: Eve ziet leden'; end if;
  if pg_temp.aantal('select id from public.household_invites') <> 0 then raise exception 'KG-T05: Eve ziet uitnodigingen'; end if;
  if pg_temp.geraakt(format($q$ update public.households set name = 'Gekaapt' where id = %L $q$, h)) <> 0 then raise exception 'KG-T05: Eve wijzigt de huishoudnaam'; end if;
  if pg_temp.geraakt(format($q$ update public.household_members set display_name = 'X' where household_id = %L $q$, h)) <> 0 then raise exception 'KG-T05: Eve wijzigt leden'; end if;
  if not pg_temp.faalt(format($q$ select public.add_member(%L, 'Indringer', 'adult') $q$, h)) then raise exception 'KG-T05: Eve voegt een lid toe'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L) $q$, h)) then raise exception 'KG-T05: Eve maakt een uitnodiging'; end if;
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h, current_setting('test.m_lynn'))) then raise exception 'KG-T05: Eve archiveert een lid'; end if;
  if not pg_temp.faalt(format($q$ select public.leave_household(%L) $q$, h)) then raise exception 'KG-T05: Eve verlaat een huishouden waar ze geen lid van is'; end if;
  perform pg_temp.ok('KG-T05');
end $$;

-- KG-T06 Directe schrijfacties buiten de functies om zijn onmogelijk, ook voor de eigenaar.
select pg_temp.als('anna');
do $$ declare h text := current_setting('test.h1'); u text := current_setting('test.eve'); begin
  if not pg_temp.faalt($q$ insert into public.households (name) values ('Direct') $q$) then raise exception 'KG-T06: huishouden direct aangemaakt'; end if;
  if not pg_temp.faalt(format($q$ insert into public.household_members (household_id, display_name) values (%L, 'Direct') $q$, h)) then raise exception 'KG-T06: lid direct toegevoegd'; end if;
  if not pg_temp.faalt(format($q$ insert into public.household_invites (household_id, token_hash) values (%L, repeat('a', 64)) $q$, h)) then raise exception 'KG-T06: uitnodiging direct aangemaakt'; end if;
  if not pg_temp.faalt(format($q$ update public.household_members set user_id = %L where id = %L $q$, u, current_setting('test.m_opa'))) then raise exception 'KG-T06: account direct gekoppeld'; end if;
  if not pg_temp.faalt(format($q$ update public.household_members set role = 'admin' where id = %L $q$, current_setting('test.m_opa'))) then raise exception 'KG-T06: rol direct gewijzigd'; end if;
  if not pg_temp.faalt(format($q$ update public.household_members set status = 'archived' where id = %L $q$, current_setting('test.m_opa'))) then raise exception 'KG-T06: status direct gewijzigd'; end if;
  if not pg_temp.faalt(format($q$ update public.household_members set household_id = gen_random_uuid() where id = %L $q$, current_setting('test.m_opa'))) then raise exception 'KG-T06: huishouden van een lid gewijzigd'; end if;
  if not pg_temp.faalt(format($q$ delete from public.household_members where id = %L $q$, current_setting('test.m_opa'))) then raise exception 'KG-T06: lid direct verwijderd'; end if;
  if not pg_temp.faalt(format($q$ delete from public.households where id = %L $q$, h)) then raise exception 'KG-T06: huishouden direct verwijderd'; end if;
  if not pg_temp.faalt(format($q$ update public.households set created_by = null where id = %L $q$, h)) then raise exception 'KG-T06: created_by gewijzigd'; end if;
  if not pg_temp.faalt($q$ update public.household_invites set revoked_at = now() $q$) then raise exception 'KG-T06: uitnodiging direct gewijzigd'; end if;
  if not pg_temp.faalt($q$ delete from public.household_invites $q$) then raise exception 'KG-T06: uitnodiging direct verwijderd'; end if;
  perform pg_temp.ok('KG-T06');
end $$;

-- KG-T07 Lisa accepteert de uitnodiging voor haar bestaande lid: geen tweede lid, rol beheerder.
select pg_temp.als('lisa');
do $$ begin
  if public.accept_invite(current_setting('test.tok_lisa')) <> current_setting('test.h1')::uuid then raise exception 'KG-T07: verkeerd huishouden'; end if;
  if (select count(*) from public.household_members) <> 4 then raise exception 'KG-T07: er is een extra lid ontstaan'; end if;
  if not exists (select 1 from public.household_members where id = current_setting('test.m_lisa')::uuid
                 and id in (select member_id from public.my_memberships()) and has_account and role = 'admin' and linked_at is not null)
    then raise exception 'KG-T07: account niet als beheerder aan het bestaande lid gekoppeld'; end if;
  if (select count(*) from public.households) <> 1 then raise exception 'KG-T07: Lisa ziet H1 niet'; end if;
  if (select count(*) from public.household_invites) <> 3 then raise exception 'KG-T07: beheerder ziet de uitnodigingen niet'; end if;
  perform pg_temp.ok('KG-T07');
end $$;

-- KG-T08 Een uitnodiging werkt precies één keer; een onbekende of misvormde token werkt niet.
select pg_temp.als('kees');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Kees') $q$, current_setting('test.tok_lisa'))) then raise exception 'KG-T08: gebruikte uitnodiging werkt nog'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Kees') $q$, repeat('0', 64))) then raise exception 'KG-T08: onbekende token werkt'; end if;
  if not pg_temp.faalt($q$ select public.accept_invite('niet-hex', 'Kees') $q$) then raise exception 'KG-T08: misvormde token werkt'; end if;
  if not pg_temp.faalt($q$ select public.accept_invite(null, 'Kees') $q$) then raise exception 'KG-T08: lege token werkt'; end if;
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T08: Kees kreeg toegang via een ongeldige uitnodiging'; end if;
  perform pg_temp.ok('KG-T08');
end $$;

-- KG-T09 Verlopen en ingetrokken uitnodigingen werken niet; intrekken mag alleen beheer.
select pg_temp.als('anna');
select set_config('test.tok_oud', public.create_invite(current_setting('test.h1')::uuid), true);
select set_config('test.tok_weg', public.create_invite(current_setting('test.h1')::uuid, current_setting('test.m_opa')::uuid), true);
reset role;
update public.household_invites set created_at = now() - interval '9 days', expires_at = now() - interval '2 days'
  where token_hash = encode(extensions.digest(current_setting('test.tok_oud'), 'sha256'), 'hex');
select set_config('test.inv_weg', (select id::text from public.household_invites
  where token_hash = encode(extensions.digest(current_setting('test.tok_weg'), 'sha256'), 'hex')), true);
set local role authenticated;
select pg_temp.als('kees');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.revoke_invite(%L) $q$, current_setting('test.inv_weg'))) then raise exception 'KG-T09: niet-lid trekt een uitnodiging in'; end if;
end $$;
select pg_temp.als('anna');
select public.revoke_invite(current_setting('test.inv_weg')::uuid);
select pg_temp.als('kees');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Kees') $q$, current_setting('test.tok_oud'))) then raise exception 'KG-T09: verlopen uitnodiging werkt'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Kees') $q$, current_setting('test.tok_weg'))) then raise exception 'KG-T09: ingetrokken uitnodiging werkt'; end if;
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T09: Kees kreeg toegang'; end if;
  perform pg_temp.ok('KG-T09');
end $$;

-- KG-T10 Beperkingen bij uitnodigen: geen kind, geen eigenaar, geen gekoppeld lid, geldigheid 1-30
-- dagen; alleen een eigenaar nodigt uit als beheerder.
select pg_temp.als('anna');
do $$ declare h text := current_setting('test.h1'); begin
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, %L) $q$, h, current_setting('test.m_lynn'))) then raise exception 'KG-T10: uitnodiging voor een kind'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, null, 'owner') $q$, h)) then raise exception 'KG-T10: uitnodiging als eigenaar'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, %L) $q$, h, current_setting('test.m_lisa'))) then raise exception 'KG-T10: uitnodiging voor een al gekoppeld lid'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, null, 'member', 0) $q$, h)) then raise exception 'KG-T10: geldigheid 0 dagen'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, null, 'member', 31) $q$, h)) then raise exception 'KG-T10: geldigheid 31 dagen'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, gen_random_uuid()) $q$, h)) then raise exception 'KG-T10: uitnodiging voor een onbekend lid'; end if;
end $$;
select pg_temp.als('lisa');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, null, 'admin') $q$, current_setting('test.h1'))) then raise exception 'KG-T10: beheerder nodigt uit als beheerder'; end if;
  perform pg_temp.ok('KG-T10');
end $$;

-- KG-T11 Kees wordt via de algemene uitnodiging nieuw lid, met alleen gewone rechten.
select pg_temp.als('kees');
select set_config('test.h_kees', public.accept_invite(current_setting('test.tok_kees'), 'Kees')::text, true);
select set_config('test.m_kees', (select member_id::text from public.my_memberships()
  where household_id = current_setting('test.h_kees')::uuid), true);
do $$ declare h text := current_setting('test.h1'); begin
  if current_setting('test.m_kees', true) is null or current_setting('test.m_kees') = '' then raise exception 'KG-T11: Kees is geen lid geworden'; end if;
  if (select role from public.household_members where id = current_setting('test.m_kees')::uuid) <> 'member' then raise exception 'KG-T11: Kees heeft een beheerrol'; end if;
  if pg_temp.aantal('select 1 from public.household_members') <> 5 then raise exception 'KG-T11: Kees ziet niet alle 5 leden'; end if;
  if pg_temp.aantal('select id from public.household_invites') <> 0 then raise exception 'KG-T11: gewoon lid ziet uitnodigingen'; end if;
  if not pg_temp.faalt(format($q$ select public.add_member(%L, 'X', 'adult') $q$, h)) then raise exception 'KG-T11: gewoon lid voegt een lid toe'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L) $q$, h)) then raise exception 'KG-T11: gewoon lid nodigt uit'; end if;
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'admin') $q$, h, current_setting('test.m_kees'))) then raise exception 'KG-T11: gewoon lid wijzigt een rol'; end if;
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h, current_setting('test.m_lynn'))) then raise exception 'KG-T11: gewoon lid archiveert'; end if;
  if pg_temp.geraakt(format($q$ update public.households set name = 'Kees' where id = %L $q$, h)) <> 0 then raise exception 'KG-T11: gewoon lid wijzigt de huishoudnaam'; end if;
  if pg_temp.geraakt(format($q$ update public.household_members set display_name = 'Lynnie' where id = %L $q$, current_setting('test.m_lynn'))) <> 0 then raise exception 'KG-T11: gewoon lid wijzigt een ander lid'; end if;
  if pg_temp.geraakt(format($q$ update public.household_members set display_name = 'Kees K', color = '#336699' where id = %L $q$, current_setting('test.m_kees'))) <> 1 then raise exception 'KG-T11: lid kan eigen naam niet aanpassen'; end if;
  if not pg_temp.faalt(format($q$ update public.household_members set kind = 'child' where id = %L $q$, current_setting('test.m_kees'))) then raise exception 'KG-T11: lid wijzigt eigen soort'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Kees') $q$, current_setting('test.tok_mira'))) then raise exception 'KG-T11: lid accepteert een tweede uitnodiging voor hetzelfde huishouden'; end if;
  perform pg_temp.ok('KG-T11');
end $$;

-- KG-T12 Mira: eigenaar van H2 en gewoon lid van H1. Rechten gelden per huishouden.
select pg_temp.als('mira');
select set_config('test.h2', public.create_household('Bakker', 'Mira')::text, true);
select set_config('test.m_noor', public.add_member(current_setting('test.h2')::uuid, 'Noor', 'child')::text, true);
select set_config('test.tok_h2', public.create_invite(current_setting('test.h2')::uuid), true);
select public.accept_invite(current_setting('test.tok_mira'), 'Mira');
do $$ begin
  if (select count(*) from public.households) <> 2 then raise exception 'KG-T12: Mira ziet niet beide huishoudens'; end if;
  if (select count(*) from public.household_members where household_id = current_setting('test.h1')::uuid) <> 6 then raise exception 'KG-T12: Mira ziet de leden van H1 niet'; end if;
  if (select count(*) from public.household_members where household_id = current_setting('test.h2')::uuid) <> 2 then raise exception 'KG-T12: Mira ziet de leden van H2 niet'; end if;
  if (select count(distinct household_id) from public.my_memberships()) <> 2 or (select count(*) from public.my_memberships()) <> 2 then raise exception 'KG-T12: Mira heeft niet één lid per huishouden'; end if;
  if pg_temp.aantal(format('select id from public.household_invites where household_id = %L', current_setting('test.h1'))) <> 0 then raise exception 'KG-T12: Mira (lid in H1) ziet uitnodigingen van H1'; end if;
  if pg_temp.aantal(format('select id from public.household_invites where household_id = %L', current_setting('test.h2'))) <> 1 then raise exception 'KG-T12: Mira (eigenaar H2) ziet haar uitnodiging niet'; end if;
  if not pg_temp.faalt(format($q$ select public.create_invite(%L) $q$, current_setting('test.h1'))) then raise exception 'KG-T12: eigenaarschap van H2 geeft rechten in H1'; end if;
  perform pg_temp.ok('KG-T12');
end $$;

-- KG-T13 Huishoudens zien elkaars gegevens niet, en verwijzingen over de grens zijn onmogelijk.
do $$ declare h1 text := current_setting('test.h1'); h2 text := current_setting('test.h2'); wie text; begin
  foreach wie in array array['anna', 'lisa', 'kees'] loop
    perform pg_temp.als(wie);
    if pg_temp.aantal(format('select 1 from public.households where id = %L', h2)) <> 0 then raise exception 'KG-T13: % ziet huishouden H2', wie; end if;
    if pg_temp.aantal(format('select 1 from public.household_members where household_id = %L', h2)) <> 0 then raise exception 'KG-T13: % ziet leden van H2', wie; end if;
    if pg_temp.aantal(format('select id from public.household_invites where household_id = %L', h2)) <> 0 then raise exception 'KG-T13: % ziet uitnodigingen van H2', wie; end if;
    if pg_temp.geraakt(format($q$ update public.households set name = 'Over de grens' where id = %L $q$, h2)) <> 0 then raise exception 'KG-T13: % wijzigt H2', wie; end if;
  end loop;
  perform pg_temp.als('anna');
  if not pg_temp.faalt(format($q$ select public.create_invite(%L, %L) $q$, h1, current_setting('test.m_noor'))) then raise exception 'KG-T13: uitnodiging in H1 voor een lid van H2'; end if;
  if not pg_temp.faalt(format($q$ select public.add_member(%L, 'X', 'adult') $q$, h2)) then raise exception 'KG-T13: Anna voegt een lid toe aan H2'; end if;
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h2, current_setting('test.m_noor'))) then raise exception 'KG-T13: Anna archiveert een lid van H2'; end if;
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h1, current_setting('test.m_noor'))) then raise exception 'KG-T13: lid van H2 te archiveren via H1'; end if;
  perform pg_temp.als('mira');
  if pg_temp.aantal(format('select 1 from public.household_members where household_id = %L and display_name = %L', h2, 'Noor')) <> 1 then raise exception 'KG-T13: Noor is aangetast'; end if;
end $$;
reset role;
do $$ begin
  -- Ook buiten de functies om (als postgres) weigert de database een uitnodiging die naar een lid van
  -- een ander huishouden wijst (samengestelde foreign key).
  if not pg_temp.faalt(format($q$ insert into public.household_invites (household_id, member_id, token_hash) values (%L, %L, repeat('b', 64)) $q$,
       current_setting('test.h1'), current_setting('test.m_noor'))) then raise exception 'KG-T13: database accepteert een verwijzing over de huishoudgrens'; end if;
  perform pg_temp.ok('KG-T13');
end $$;
set local role authenticated;

-- KG-T14 Rollen: alleen de eigenaar wijzigt rollen; beheer vraagt een actieve volwassene met account.
select pg_temp.als('lisa');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'admin') $q$, current_setting('test.h1'), current_setting('test.m_kees'))) then raise exception 'KG-T14: beheerder wijzigt rollen'; end if;
end $$;
select pg_temp.als('anna');
do $$ declare h text := current_setting('test.h1'); begin
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'admin') $q$, h, current_setting('test.m_lynn'))) then raise exception 'KG-T14: kind zonder account wordt beheerder'; end if;
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'admin') $q$, h, current_setting('test.m_opa'))) then raise exception 'KG-T14: lid zonder account wordt beheerder'; end if;
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'owner') $q$, h, current_setting('test.m_kees'))) then raise exception 'KG-T14: eigenaar via rolwijziging'; end if;
  if not pg_temp.faalt(format($q$ select public.set_member_role(%L, %L, 'admin') $q$, h, current_setting('test.m_noor'))) then raise exception 'KG-T14: rol van een lid van H2 via H1'; end if;
  perform public.set_member_role(h::uuid, current_setting('test.m_kees')::uuid, 'admin');
end $$;
select pg_temp.als('kees');
do $$ begin
  if pg_temp.aantal('select id from public.household_invites') = 0 then raise exception 'KG-T14: nieuwe beheerder ziet geen uitnodigingen'; end if;
end $$;
select pg_temp.als('anna');
select public.set_member_role(current_setting('test.h1')::uuid, current_setting('test.m_kees')::uuid, 'member');
select pg_temp.als('kees');
do $$ begin
  if pg_temp.aantal('select id from public.household_invites') <> 0 then raise exception 'KG-T14: teruggezette beheerder ziet nog uitnodigingen'; end if;
  perform pg_temp.ok('KG-T14');
end $$;

-- KG-T15 Archiveren trekt toegang direct in; een eigenaar, jezelf of (als beheerder) een andere
-- beheerder kun je niet archiveren.
select pg_temp.als('lisa');
do $$ declare h text := current_setting('test.h1'); begin
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h, (select id from public.household_members where household_id = h::uuid and role = 'owner'))) then raise exception 'KG-T15: eigenaar gearchiveerd'; end if;
  if not pg_temp.faalt(format($q$ select public.archive_member(%L, %L) $q$, h, current_setting('test.m_lisa'))) then raise exception 'KG-T15: jezelf archiveren'; end if;
  perform public.archive_member(h::uuid, current_setting('test.m_kees')::uuid);
end $$;
select pg_temp.als('kees');
do $$ begin
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T15: gearchiveerd lid ziet het huishouden nog'; end if;
  if pg_temp.aantal('select 1 from public.household_members') <> 0 then raise exception 'KG-T15: gearchiveerd lid ziet de leden nog'; end if;
  if pg_temp.geraakt(format($q$ update public.household_members set display_name = 'Terug' where id = %L $q$, current_setting('test.m_kees'))) <> 0 then raise exception 'KG-T15: gearchiveerd lid wijzigt zichzelf'; end if;
end $$;
reset role;
do $$ begin
  if (select status from public.household_members where id = current_setting('test.m_kees')::uuid) <> 'archived' then raise exception 'KG-T15: status niet gearchiveerd'; end if;
end $$;
set local role authenticated;
do $$ begin
  perform pg_temp.ok('KG-T15');
end $$;

-- KG-T16 Zichtbaarheid (private.can_read) op een testtabel die alleen in deze transactie bestaat.
reset role;
create table public.kg_fixture (
  household_id uuid not null, eigenaar uuid, zicht public.visibility not null, publiek uuid[], tekst text not null
);
alter table public.kg_fixture enable row level security;
grant select on public.kg_fixture to authenticated;
create policy kg_fixture_select on public.kg_fixture for select to authenticated
  using ((select private.can_read(household_id, zicht, eigenaar, publiek)));
insert into public.kg_fixture (household_id, eigenaar, zicht, publiek, tekst)
select current_setting('test.h1')::uuid, b.id, v.zicht::public.visibility, v.publiek, v.tekst
from (select id from public.household_members where household_id = current_setting('test.h1')::uuid and user_id = current_setting('test.anna')::uuid) b,
     (values ('household', null::uuid[], 'h1-iedereen'),
             ('private',   null::uuid[], 'h1-anna-prive'),
             ('members',   array[current_setting('test.m_lisa')::uuid], 'h1-anna-lisa'),
             ('members',   array[current_setting('test.m_kees')::uuid], 'h1-anna-kees')) v(zicht, publiek, tekst);
insert into public.kg_fixture (household_id, eigenaar, zicht, publiek, tekst) values
  (current_setting('test.h1')::uuid, current_setting('test.m_kees')::uuid, 'private', null, 'h1-kees-prive');
insert into public.kg_fixture (household_id, eigenaar, zicht, publiek, tekst)
select current_setting('test.h2')::uuid, m.id, v.zicht::public.visibility, null, v.tekst
from (select id from public.household_members where household_id = current_setting('test.h2')::uuid and role = 'owner') m,
     (values ('household', 'h2-iedereen'), ('private', 'h2-mira-prive')) v(zicht, tekst);
set local role authenticated;
do $$
declare
  verwacht jsonb := jsonb_build_object(
    'anna',   jsonb_build_array('h1-anna-kees', 'h1-anna-lisa', 'h1-anna-prive', 'h1-iedereen'),
    'lisa',  jsonb_build_array('h1-anna-lisa', 'h1-iedereen'),
    'kees',  jsonb_build_array(),
    'mira',  jsonb_build_array('h1-iedereen', 'h2-iedereen', 'h2-mira-prive'),
    'eve',   jsonb_build_array());
  wie text; gezien jsonb;
begin
  for wie in select jsonb_object_keys(verwacht) loop
    perform pg_temp.als(wie);
    select coalesce(jsonb_agg(tekst order by tekst collate "C"), '[]'::jsonb) into gezien from public.kg_fixture;
    if gezien <> verwacht -> wie then raise exception 'KG-T16: % ziet % in plaats van %', wie, gezien, verwacht -> wie; end if;
  end loop;
  perform pg_temp.ok('KG-T16');
end $$;

-- KG-T17 Eigendom: de laatste eigenaar kan niet weg; overdragen alleen aan een actieve volwassene met
-- account; daarna kan de oud-eigenaar vertrekken en verliest zij de toegang. Het lid blijft bestaan.
select pg_temp.als('anna');
do $$ declare h text := current_setting('test.h1'); begin
  if not pg_temp.faalt(format($q$ select public.leave_household(%L) $q$, h)) then raise exception 'KG-T17: laatste eigenaar vertrekt'; end if;
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, %L) $q$, h, current_setting('test.m_lynn'))) then raise exception 'KG-T17: eigendom naar een kind'; end if;
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, %L) $q$, h, current_setting('test.m_opa'))) then raise exception 'KG-T17: eigendom naar een lid zonder account'; end if;
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, %L) $q$, h, current_setting('test.m_kees'))) then raise exception 'KG-T17: eigendom naar een gearchiveerd lid'; end if;
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, %L) $q$, h, current_setting('test.m_noor'))) then raise exception 'KG-T17: eigendom naar een lid van H2'; end if;
end $$;
select pg_temp.als('lisa');
do $$ begin
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, %L) $q$, current_setting('test.h1'), current_setting('test.m_lisa'))) then raise exception 'KG-T17: beheerder draagt eigendom over'; end if;
end $$;
select pg_temp.als('anna');
select public.transfer_ownership(current_setting('test.h1')::uuid, current_setting('test.m_lisa')::uuid);
select public.leave_household(current_setting('test.h1')::uuid);
do $$ begin
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T17: oud-eigenaar ziet H1 na vertrek'; end if;
end $$;
select pg_temp.als('lisa');
do $$ begin
  if (select role from public.household_members where id = current_setting('test.m_lisa')::uuid) <> 'owner' then raise exception 'KG-T17: Lisa is geen eigenaar'; end if;
  if not exists (select 1 from public.household_members where household_id = current_setting('test.h1')::uuid
                 and display_name = 'Anna' and not has_account and status = 'active' and role = 'member')
    then raise exception 'KG-T17: het lid Anna bestaat niet meer zonder account'; end if;
  if not pg_temp.faalt(format($q$ select public.leave_household(%L) $q$, current_setting('test.h1'))) then raise exception 'KG-T17: nieuwe laatste eigenaar vertrekt'; end if;
end $$;
reset role;
do $$ begin
  -- Ook buiten de functies om: een account van de laatste eigenaar verwijderen of de rol direct
  -- weghalen laat het huishouden niet zonder eigenaar.
  if not pg_temp.faalt(format($q$ delete from auth.users where id = %L $q$, current_setting('test.lisa'))) then raise exception 'KG-T17: account van de laatste eigenaar verwijderd'; end if;
  if not pg_temp.faalt(format($q$ set constraints all immediate; update public.household_members set role = 'member' where id = %L $q$, current_setting('test.m_lisa'))) then raise exception 'KG-T17: huishouden zonder eigenaar'; end if;
  set constraints all deferred;
  perform pg_temp.ok('KG-T17');
end $$;
set local role authenticated;

-- KG-T18 Profielen: alleen je eigen profiel.
select pg_temp.als('anna');
insert into public.profiles (user_id, display_name) values (current_setting('test.anna')::uuid, 'Anna');
do $$ begin
  if not pg_temp.faalt(format($q$ insert into public.profiles (user_id, display_name) values (%L, 'Nep') $q$, current_setting('test.eve'))) then raise exception 'KG-T18: profiel voor een ander aangemaakt'; end if;
end $$;
select pg_temp.als('eve');
insert into public.profiles (user_id, display_name) values (current_setting('test.eve')::uuid, 'Eve');
do $$ begin
  if pg_temp.aantal('select 1 from public.profiles') <> 1 then raise exception 'KG-T18: Eve ziet andermans profiel'; end if;
  if pg_temp.geraakt(format($q$ update public.profiles set display_name = 'Gekaapt' where user_id = %L $q$, current_setting('test.anna'))) <> 0 then raise exception 'KG-T18: Eve wijzigt het profiel van Anna'; end if;
  if pg_temp.geraakt($q$ update public.profiles set display_name = 'Eva' $q$) <> 1 then raise exception 'KG-T18: Eve kan haar eigen profiel niet aanpassen'; end if;
  if not pg_temp.faalt(format($q$ update public.profiles set user_id = %L $q$, current_setting('test.anna'))) then raise exception 'KG-T18: profiel aan een ander account gehangen'; end if;
  if not pg_temp.faalt($q$ delete from public.profiles $q$) then raise exception 'KG-T18: profiel direct verwijderd'; end if;
  perform pg_temp.ok('KG-T18');
end $$;

-- KG-T19 Zonder geldige sessie (geen sub) werkt geen enkele functie.
select set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
do $$ begin
  if not pg_temp.faalt($q$ select public.create_household('Leeg', 'Niemand') $q$) then raise exception 'KG-T19: huishouden zonder ingelogde gebruiker'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Niemand') $q$, current_setting('test.tok_h2'))) then raise exception 'KG-T19: uitnodiging zonder ingelogde gebruiker'; end if;
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T19: zonder sessie zichtbaar'; end if;
  perform pg_temp.ok('KG-T19');
end $$;

-- KG-T20 anon (niet ingelogd via de API) heeft op geen tabel of functie rechten.
set local role anon;
do $$ declare t text; begin
  foreach t in array array['public.profiles', 'public.households', 'public.household_members', 'public.household_invites'] loop
    if not pg_temp.faalt('select 1 from ' || t) then raise exception 'KG-T20: anon leest %', t; end if;
  end loop;
  if not pg_temp.faalt($q$ select public.create_household('Anon', 'Anon') $q$) then raise exception 'KG-T20: anon maakt een huishouden'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Anon') $q$, current_setting('test.tok_h2'))) then raise exception 'KG-T20: anon accepteert een uitnodiging'; end if;
  if not pg_temp.faalt(format($q$ select private.is_active_member(%L) $q$, current_setting('test.h1'))) then raise exception 'KG-T20: anon roept een private functie aan'; end if;
  perform pg_temp.ok('KG-T20');
end $$;
set local role authenticated;

-- KG-T21 Catalogus: RLS op elke tabel, geen security definer in public, private-functies met vast
-- search_path, anon zonder tabelrechten, authenticated zonder insert/delete op de kerntabellen.
reset role;
do $$ declare r record; begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    raise exception 'KG-T21: tabel public.% heeft geen RLS', r.relname;
  end loop;
  -- Eén bewuste uitzondering: public.schema_versie() (de uitrolblokkade, zonder argumenten; KG-T101 bewaakt haar).
  for r in select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef
             and not (p.proname = 'schema_versie' and p.pronargs = 0) loop
    raise exception 'KG-T21: functie public.% is security definer', r.proname;
  end loop;
  for r in select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'private') and p.prokind = 'f'
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') loop
    raise exception 'KG-T21: functie % zonder vast search_path', r.proname;
  end loop;
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v')
             and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
                  or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete')) loop
    raise exception 'KG-T21: anon heeft rechten op public.%', r.relname;
  end loop;
  for r in select t from unnest(array['public.profiles', 'public.households', 'public.household_members', 'public.household_invites']) t
           where has_table_privilege('authenticated', t, 'delete') or has_table_privilege('authenticated', t, 'truncate')
              or (t <> 'public.profiles' and has_table_privilege('authenticated', t, 'insert')) loop
    raise exception 'KG-T21: authenticated mag schrijven buiten de functies om op %', r.t;
  end loop;
  if has_schema_privilege('anon', 'private', 'usage') then raise exception 'KG-T21: anon heeft toegang tot schema private'; end if;
  -- KG-5B: account-ID's en uitnodigingsgegevens zijn op kolomniveau afgeschermd.
  if has_column_privilege('authenticated', 'public.household_members', 'user_id', 'select') then raise exception 'KG-T21: user_id van leden leesbaar'; end if;
  if has_column_privilege('authenticated', 'public.household_invites', 'token_hash', 'select') then raise exception 'KG-T21: tokenhash leesbaar'; end if;
  if has_column_privilege('authenticated', 'public.household_invites', 'created_by', 'select') then raise exception 'KG-T21: created_by van uitnodigingen leesbaar'; end if;
  if has_column_privilege('authenticated', 'public.household_invites', 'accepted_by', 'select') then raise exception 'KG-T21: accepted_by van uitnodigingen leesbaar'; end if;
  perform pg_temp.ok('KG-T21');
end $$;

-- KG-T22 Een kind kan geen account krijgen (KG-1), ook niet buiten de functies om.
do $$ begin
  if not pg_temp.faalt(format($q$ update public.household_members set user_id = %L, linked_at = now() where id = %L $q$,
       current_setting('test.eve'), current_setting('test.m_lynn'))) then raise exception 'KG-T22: kind-lid aan een account gekoppeld'; end if;
  perform pg_temp.ok('KG-T22');
end $$;

-- ---------------------------------------------------------------------------------------------
-- KG-5B (bouwplan KG-5A, stap 1)
-- ---------------------------------------------------------------------------------------------

-- KG-T23 Account-ID's zijn niet leesbaar, ook niet om op te filteren; "heeft account" en de eigen
-- lidmaatschappen wel.
set local role authenticated;
select pg_temp.als('mira');
do $$ begin
  if not pg_temp.faalt('select user_id from public.household_members') then raise exception 'KG-T23: user_id leesbaar'; end if;
  if not pg_temp.faalt('select * from public.household_members') then raise exception 'KG-T23: select * geeft user_id prijs'; end if;
  if not pg_temp.faalt('select 1 from public.household_members where user_id is not null') then raise exception 'KG-T23: filteren op user_id mogelijk'; end if;
  if not pg_temp.faalt('select created_by from public.household_invites') then raise exception 'KG-T23: created_by van uitnodigingen leesbaar'; end if;
  if not pg_temp.faalt('select accepted_by from public.household_invites') then raise exception 'KG-T23: accepted_by van uitnodigingen leesbaar'; end if;
  if pg_temp.aantal('select has_account from public.household_members where has_account') = 0 then raise exception 'KG-T23: has_account niet bruikbaar'; end if;
  if (select count(*) from public.my_memberships()) <> 2 then raise exception 'KG-T23: Mira ziet niet precies haar twee lidmaatschappen'; end if;
end $$;
select pg_temp.als('kees');
do $$ begin
  if (select count(*) from public.my_memberships()) <> 0 then raise exception 'KG-T23: gearchiveerd lid heeft nog een lidmaatschap'; end if;
end $$;
select pg_temp.als('eve');
do $$ begin
  if (select count(*) from public.my_memberships()) <> 0 then raise exception 'KG-T23: buitenstaander heeft een lidmaatschap'; end if;
  perform pg_temp.ok('KG-T23');
end $$;

-- KG-T24 Hoogstens 10 huishoudens als eigenaar per account.
do $$ declare i int; begin
  for i in 1..10 loop perform public.create_household('Eve ' || i, 'Eve'); end loop;
  if not pg_temp.faalt($q$ select public.create_household('Eve 11', 'Eve') $q$) then raise exception 'KG-T24: elfde huishouden toegestaan'; end if;
  perform pg_temp.ok('KG-T24');
end $$;

-- KG-T25 Een huishouden verwijderen kan alleen een eigenaar; leden en uitnodigingen gaan mee, andere
-- huishoudens blijven onaangetast.
do $$ declare h1 text := current_setting('test.h1'); h2 text := current_setting('test.h2'); begin
  perform pg_temp.als('eve');
  if not pg_temp.faalt(format($q$ select public.delete_household(%L) $q$, h2)) then raise exception 'KG-T25: buitenstaander verwijdert H2'; end if;
  perform pg_temp.als('mira');
  if not pg_temp.faalt(format($q$ select public.delete_household(%L) $q$, h1)) then raise exception 'KG-T25: gewoon lid verwijdert H1'; end if;
  perform pg_temp.als('kees');
  if not pg_temp.faalt(format($q$ select public.delete_household(%L) $q$, h1)) then raise exception 'KG-T25: gearchiveerd lid verwijdert H1'; end if;
  perform pg_temp.als('anna');
  if not pg_temp.faalt(format($q$ select public.delete_household(%L) $q$, h1)) then raise exception 'KG-T25: oud-eigenaar verwijdert H1'; end if;
  perform pg_temp.als('mira');
  perform public.delete_household(h2::uuid);
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.households where id = current_setting('test.h2')::uuid) then raise exception 'KG-T25: H2 bestaat nog'; end if;
  if exists (select 1 from public.household_members where household_id = current_setting('test.h2')::uuid) then raise exception 'KG-T25: leden van H2 bestaan nog'; end if;
  if exists (select 1 from public.household_invites where household_id = current_setting('test.h2')::uuid) then raise exception 'KG-T25: uitnodigingen van H2 bestaan nog'; end if;
  if (select count(*) from public.household_members where household_id = current_setting('test.h1')::uuid) <> 6 then raise exception 'KG-T25: H1 is aangetast'; end if;
  perform pg_temp.ok('KG-T25');
end $$;

-- KG-T26 Account verwijderen (AVG), zoals de auth-dienst dat doet: altijd mogelijk, behalve voor de
-- enige eigenaar van een huishouden waar nog andere accounts in zitten (eerst overdragen of het
-- huishouden verwijderen). Een huishouden zonder andere accounts gaat mee; elders blijft het lid
-- zonder account bestaan.
select set_config('test.solo',   gen_random_uuid()::text, true);
select set_config('test.ouder',  gen_random_uuid()::text, true);
select set_config('test.helper', gen_random_uuid()::text, true);
select set_config('test.lid',    gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.solo')::uuid,   'solo@test.invalid'),
  (current_setting('test.ouder')::uuid,  'ouder@test.invalid'),
  (current_setting('test.helper')::uuid, 'helper@test.invalid'),
  (current_setting('test.lid')::uuid,    'lid@test.invalid');
set local role authenticated;
select pg_temp.als('solo');
select set_config('test.hs', public.create_household('Alleen', 'Solo')::text, true);
select public.add_member(current_setting('test.hs')::uuid, 'Kind van Solo', 'child');
select pg_temp.als('ouder');
select set_config('test.ho', public.create_household('Samen', 'Ouder')::text, true);
select set_config('test.tok_helper', public.create_invite(current_setting('test.ho')::uuid, null, 'admin'), true);
select set_config('test.tok_lid', public.create_invite(current_setting('test.ho')::uuid), true);
select pg_temp.als('helper');
select public.accept_invite(current_setting('test.tok_helper'), 'Helper');
select pg_temp.als('lid');
select public.accept_invite(current_setting('test.tok_lid'), 'Lid');
insert into public.profiles (user_id, display_name) values (current_setting('test.lid')::uuid, 'Lid');
reset role;
set constraints all immediate;
do $$ declare ho uuid := current_setting('test.ho')::uuid; hs uuid := current_setting('test.hs')::uuid; begin
  -- Gewoon lid: lukt. Het lid blijft zonder account; het profiel is weg.
  if pg_temp.faalt(format($q$ delete from auth.users where id = %L $q$, current_setting('test.lid'))) then raise exception 'KG-T26: account van een gewoon lid kan niet worden verwijderd'; end if;
  if exists (select 1 from public.household_members where user_id = current_setting('test.lid')::uuid) then raise exception 'KG-T26: lid nog aan verwijderd account gekoppeld'; end if;
  if not exists (select 1 from public.household_members where household_id = ho and display_name = 'Lid'
                 and not has_account and linked_at is null and role = 'member') then raise exception 'KG-T26: lid niet netjes ontkoppeld'; end if;
  if exists (select 1 from public.profiles where user_id = current_setting('test.lid')::uuid) then raise exception 'KG-T26: profiel blijft na verwijderen'; end if;
  -- Enige eigenaar met een ander account (Helper) in het huishouden: geweigerd.
  if not pg_temp.faalt(format($q$ delete from auth.users where id = %L $q$, current_setting('test.ouder'))) then raise exception 'KG-T26: enige eigenaar verwijderd terwijl er andere accounts zijn'; end if;
  if not exists (select 1 from public.households where id = ho) then raise exception 'KG-T26: huishouden verdwenen na geweigerd verwijderen'; end if;
  -- Beheerder: lukt; wordt een gewoon lid zonder account.
  delete from auth.users where id = current_setting('test.helper')::uuid;
  if not exists (select 1 from public.household_members where household_id = ho and display_name = 'Helper'
                 and not has_account and role = 'member') then raise exception 'KG-T26: beheerder niet netjes ontkoppeld'; end if;
  -- Nu heeft niemand anders een account: het huishouden gaat mee met het account van de eigenaar.
  delete from auth.users where id = current_setting('test.ouder')::uuid;
  if exists (select 1 from public.households where id = ho) then raise exception 'KG-T26: huishouden zonder andere accounts blijft bestaan'; end if;
  if exists (select 1 from public.household_members where household_id = ho) then raise exception 'KG-T26: leden blijven achter'; end if;
  if exists (select 1 from public.household_invites where household_id = ho) then raise exception 'KG-T26: uitnodigingen blijven achter'; end if;
  -- Alleen in een eigen huishouden, met een kind zonder account: alles gaat mee.
  delete from auth.users where id = current_setting('test.solo')::uuid;
  if exists (select 1 from public.households where id = hs) or exists (select 1 from public.household_members where household_id = hs) then raise exception 'KG-T26: eigen huishouden blijft na verwijderen'; end if;
  -- Eve (enige eigenaar van tien huishoudens zonder andere accounts): alles gaat mee, H1 blijft.
  delete from auth.users where id = current_setting('test.eve')::uuid;
  if exists (select 1 from public.households where name like 'Eve %') then raise exception 'KG-T26: huishoudens van Eve blijven'; end if;
  if not exists (select 1 from public.households where id = current_setting('test.h1')::uuid) then raise exception 'KG-T26: H1 aangetast'; end if;
  -- Mira: gewoon lid van H1: lukt, H1 blijft met Lisa als eigenaar.
  delete from auth.users where id = current_setting('test.mira')::uuid;
  if not exists (select 1 from public.household_members where household_id = current_setting('test.h1')::uuid and display_name = 'Mira' and not has_account) then raise exception 'KG-T26: Mira niet netjes ontkoppeld'; end if;
  perform pg_temp.ok('KG-T26');
end $$;
set constraints all deferred;

-- KG-T27 Realtime: geen enkele tabel uit public staat in een publicatie, dus postgres_changes
-- stuurt niets uit (de integratietest controleert dit ook tegen een echte Supabase).
do $$ begin
  if exists (select 1 from pg_publication_tables where schemaname = 'public') then raise exception 'KG-T27: tabel uit public staat in een publicatie'; end if;
  perform pg_temp.ok('KG-T27');
end $$;

-- ============================== KG-5B herstelronde 1 (review van 6da0f47) ==============================
-- De gelijktijdigheidsproblemen (P1, P3, P5 gelijktijdig) staan in tests/integratie/gelijktijdig.test.mjs:
-- die vragen echte, aparte databaseverbindingen.
reset role;
select set_config('test.oud',   gen_random_uuid()::text, true);
select set_config('test.nieuw', gen_random_uuid()::text, true);
select set_config('test.gast',  gen_random_uuid()::text, true);
select set_config('test.tien',  gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.oud')::uuid,   'oud@test.invalid'),
  (current_setting('test.nieuw')::uuid, 'nieuw@test.invalid'),
  (current_setting('test.gast')::uuid,  'gast@test.invalid'),
  (current_setting('test.tien')::uuid,  'tien@test.invalid');
set local role authenticated;

-- KG-T28 (P2) Een uitnodiging is alleen geldig zolang de maker haar nog mag geven. Oud maakt als
-- eigenaar een beheerdersuitnodiging en een gewone uitnodiging, draagt het eigendom over en wordt
-- daarna gearchiveerd: geen van beide oude uitnodigingen werkt nog (ook niet voor Oud zelf). Een
-- nieuwe uitnodiging van de huidige eigenaar werkt wel.
select pg_temp.als('oud');
select set_config('test.h28', public.create_household('Overdracht', 'Oud')::text, true);
select set_config('test.tok_oud_admin', public.create_invite(current_setting('test.h28')::uuid, null, 'admin'), true);
select set_config('test.tok_oud_admin2', public.create_invite(current_setting('test.h28')::uuid, null, 'admin'), true);
select set_config('test.tok_oud_lid', public.create_invite(current_setting('test.h28')::uuid, null, 'member'), true);
select set_config('test.tok_nieuw', public.create_invite(current_setting('test.h28')::uuid, null, 'admin'), true);
select pg_temp.als('nieuw');
select public.accept_invite(current_setting('test.tok_nieuw'), 'Nieuw');
select pg_temp.als('oud');
select set_config('test.m_nieuw', (select id from public.household_members where household_id = current_setting('test.h28')::uuid and display_name = 'Nieuw')::text, true);
select set_config('test.m_oud', (select member_id from public.my_memberships() where household_id = current_setting('test.h28')::uuid)::text, true);
select public.transfer_ownership(current_setting('test.h28')::uuid, current_setting('test.m_nieuw')::uuid);
do $$ declare h text := current_setting('test.h28'); begin
  -- Oud is nu beheerder: de beheerdersuitnodigingen van Oud zijn ongeldig, de gewone nog niet.
  perform pg_temp.als('gast');
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Gast') $q$, current_setting('test.tok_oud_admin'))) then raise exception 'KG-T28: beheerdersuitnodiging van een oud-eigenaar nog bruikbaar'; end if;
  perform pg_temp.als('nieuw');
  perform public.archive_member(h::uuid, current_setting('test.m_oud')::uuid);
  perform pg_temp.als('oud');
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T28: gearchiveerde oud-eigenaar ziet het huishouden nog'; end if;
  -- Oud probeert met de eigen oude tokens terug te komen.
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Oud') $q$, current_setting('test.tok_oud_admin2'))) then raise exception 'KG-T28: oud-eigenaar weer beheerder via eigen oude uitnodiging'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite(%L, 'Oud') $q$, current_setting('test.tok_oud_lid'))) then raise exception 'KG-T28: gearchiveerde maker: gewone uitnodiging nog bruikbaar'; end if;
  if pg_temp.aantal('select 1 from public.households') <> 0 then raise exception 'KG-T28: oud-eigenaar kreeg toegang'; end if;
  -- De ongeldige uitnodigingen staan ook als ingetrokken (zichtbaar voor beheer).
  perform pg_temp.als('nieuw');
  if pg_temp.aantal('select 1 from public.household_invites where accepted_at is null and revoked_at is null') <> 0 then raise exception 'KG-T28: ongeldige uitnodigingen staan nog open'; end if;
  -- Een nieuwe, geautoriseerde uitnodiging werkt wel, met alleen de rechten die erin staan.
  perform set_config('test.tok_terug', public.create_invite(h::uuid, null, 'member'), true);
  perform pg_temp.als('oud');
  perform public.accept_invite(current_setting('test.tok_terug'), 'Oud weer');
  if (select role from public.my_memberships() where household_id = h::uuid) <> 'member' then raise exception 'KG-T28: nieuwe uitnodiging gaf verkeerde rol'; end if;
  perform pg_temp.ok('KG-T28');
end $$;

-- KG-T29 (P4) Geen enkele kolom die naar een account verwijst, is via de API leesbaar (behalve je
-- eigen profiel). Ook households.created_by niet.
do $$ declare r record; begin
  perform pg_temp.als('nieuw');
  if not pg_temp.faalt('select created_by from public.households') then raise exception 'KG-T29: households.created_by leesbaar'; end if;
  if not pg_temp.faalt('select * from public.households') then raise exception 'KG-T29: select * op households lukt (met created_by)'; end if;
  if not pg_temp.faalt(format($q$ select id from public.households where created_by = %L $q$, current_setting('test.oud'))) then raise exception 'KG-T29: filteren op created_by lukt'; end if;
  if pg_temp.aantal('select id, name, created_at, updated_at from public.households') <> 1 then raise exception 'KG-T29: gewone kolommen niet leesbaar'; end if;
  for r in
    select c.conrelid::regclass::text as tabel, a.attname as kolom
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      and c.connamespace = 'public'::regnamespace and c.conrelid <> 'public.profiles'::regclass
  loop
    if has_column_privilege('authenticated', r.tabel, r.kolom, 'select') then raise exception 'KG-T29: %.% (account-ID) leesbaar', r.tabel, r.kolom; end if;
  end loop;
  perform pg_temp.ok('KG-T29');
end $$;

-- KG-T30 (P5) De limiet van 10 eigen huishoudens geldt ook bij eigendomsoverdracht.
select pg_temp.als('tien');
select public.create_household('Tien ' || g, 'Tien') from generate_series(1, 10) g;
select pg_temp.als('nieuw');
select set_config('test.tok_tien', public.create_invite(current_setting('test.h28')::uuid, null, 'admin'), true);
select pg_temp.als('tien');
select public.accept_invite(current_setting('test.tok_tien'), 'Tien');
do $$ declare h text := current_setting('test.h28'); begin
  perform pg_temp.als('nieuw');
  if not pg_temp.faalt(format($q$ select public.transfer_ownership(%L, (select id from public.household_members where household_id = %L and display_name = 'Tien')) $q$, h, h)) then raise exception 'KG-T30: elfde huishouden via overdracht'; end if;
  if (select role from public.my_memberships() where household_id = h::uuid) <> 'owner' then raise exception 'KG-T30: eigendom toch verschoven'; end if;
  perform pg_temp.als('tien');
  if (select count(*) from public.my_memberships() where role = 'owner') <> 10 then raise exception 'KG-T30: Tien heeft geen 10 eigen huishoudens meer'; end if;
  perform pg_temp.ok('KG-T30');
end $$;

-- KG-T31 Vergrendelingsprotocol: elke functie die lidmaatschap, rollen, uitnodigingen of het
-- huishouden wijzigt, vergrendelt eerst het huishouden (of het account, bij aanmaken).
reset role;
do $$ declare f text; def text; begin
  foreach f in array array['add_member', 'create_invite', 'revoke_invite', 'accept_invite', 'accept_invite_by_id', 'decline_invite', 'set_member_role',
    'archive_member', 'restore_member', 'transfer_ownership', 'leave_household', 'delete_household', 'before_account_delete',
    'ensure_owner', 'guard_member', 'guard_household'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def is null or position('private.lock_household(' in def) = 0 then raise exception 'KG-T31: private.% vergrendelt het huishouden niet', f; end if;
    -- Vergrendelen vóór de eerste autorisatiecontrole.
    if position('has_role(' in def) > 0 and position('has_role(' in def) < position('private.lock_household(' in def) then
      raise exception 'KG-T31: private.% controleert rechten vóór de vergrendeling', f;
    end if;
  end loop;
  foreach f in array array['create_household', 'transfer_ownership'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if position('private.lock_owner_count(' in def) = 0 or position('private.lock_owner_count(' in def) > position('private.owned_household_count(' in def) then
      raise exception 'KG-T31: private.% telt eigen huishoudens zonder accountvergrendeling', f;
    end if;
  end loop;
  if not exists (select 1 from pg_trigger where tgname = 'households_guard' and tgrelid = 'public.households'::regclass) then raise exception 'KG-T31: trigger households_guard ontbreekt'; end if;
  perform pg_temp.ok('KG-T31');
end $$;

-- ============================== KG-5C: inhoud (bouwplan stap 2) ==============================
-- Afspraken, taken en boodschappen. Huishouden HS (Jansen): Sam eigenaar, Noa en Jip leden met account,
-- Mees kind zonder account. Ravi: buitenstaander met een eigen huishouden HR.
-- Teksten met "-geheim" staan alleen in privé-afspraken en mogen bij niemand anders opduiken.
reset role;
-- SQLSTATE van een opdracht (null = gelukt).
create function pg_temp.fout(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlstate;
end $$;
-- Afspraak bewaren met de meest gebruikte velden.
create function pg_temp.bewaar(p_h text, p_id text, p_v integer, p_dag date, p_start time, p_eind time,
  p_zicht text, p_titel text, p_wie uuid[], p_freq text default null, p_plek text default null,
  p_notitie text default null, p_voorb text default null) returns integer language sql as $$
  select public.save_event(p_h::uuid, p_id::uuid, p_v, p_dag, p_start, null, p_eind, p_zicht, p_titel, p_plek,
    p_notitie, p_voorb, p_wie, p_freq, null)
$$;
grant execute on all functions in schema pg_temp to authenticated, anon;
select set_config('test.sam',  gen_random_uuid()::text, true);
select set_config('test.noa',  gen_random_uuid()::text, true);
select set_config('test.jip',  gen_random_uuid()::text, true);
select set_config('test.ravi', gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.sam')::uuid,  'sam@test.invalid'),
  (current_setting('test.noa')::uuid,  'noa@test.invalid'),
  (current_setting('test.jip')::uuid,  'jip@test.invalid'),
  (current_setting('test.ravi')::uuid, 'ravi@test.invalid');
select set_config('test.e1', gen_random_uuid()::text, true);   -- gedeelde afspraak van Sam
select set_config('test.e2', gen_random_uuid()::text, true);   -- privé-afspraak van Sam
select set_config('test.e3', gen_random_uuid()::text, true);   -- privé-afspraak van Noa
select set_config('test.s1', gen_random_uuid()::text, true);   -- wekelijkse reeks
select set_config('test.o1', gen_random_uuid()::text, true);
select set_config('test.o4', gen_random_uuid()::text, true);
select set_config('test.t1', gen_random_uuid()::text, true);
select set_config('test.er', gen_random_uuid()::text, true);   -- afspraak van Ravi
set local role authenticated;
select pg_temp.als('sam');
select set_config('test.hs', public.create_household('Jansen', 'Sam')::text, true);
select set_config('test.m_mees', public.add_member(current_setting('test.hs')::uuid, 'Mees', 'child')::text, true);
select set_config('test.tok_noa', public.create_invite(current_setting('test.hs')::uuid), true);
select set_config('test.tok_jip', public.create_invite(current_setting('test.hs')::uuid), true);
select set_config('test.m_sam', (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid)::text, true);
select pg_temp.als('noa');
select public.accept_invite(current_setting('test.tok_noa'), 'Noa');
select set_config('test.m_noa', (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid)::text, true);
select pg_temp.als('jip');
select public.accept_invite(current_setting('test.tok_jip'), 'Jip');
select set_config('test.m_jip', (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid)::text, true);
select pg_temp.als('ravi');
select set_config('test.hr', public.create_household('Buren', 'Ravi')::text, true);
select set_config('test.m_ravi', (select member_id from public.my_memberships() where household_id = current_setting('test.hr')::uuid)::text, true);
select pg_temp.bewaar(current_setting('test.hr'), current_setting('test.er'), null, '2026-10-12', '08:00', '09:00', 'household', 'Buren-afspraak', null);
insert into public.tasks (household_id, title) values (current_setting('test.hr')::uuid, 'Buren-taak');

-- KG-T32 Gedeelde afspraak: ieder lid ziet tijd, titel, plek en voor wie; de buitenstaander niets.
select pg_temp.als('sam');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e1'), null, '2026-10-12', '19:00', '20:30', 'household',
  'Ouderavond', array[current_setting('test.m_sam'), current_setting('test.m_mees')]::uuid[], null, 'School', 'Rapport meenemen', 'Map klaarleggen');
do $$ declare r record; begin
  perform pg_temp.als('noa');
  select * into r from public.event_overview where id = current_setting('test.e1')::uuid;
  if r.title is distinct from 'Ouderavond' or r.location is distinct from 'School' or r.is_busy then raise exception 'KG-T32: lid ziet de gedeelde afspraak niet volledig'; end if;
  if cardinality(r.participant_ids) <> 2 or r.version <> 1 or r.owner_member_id <> current_setting('test.m_sam')::uuid then raise exception 'KG-T32: deelnemers, versie of eigenaar onjuist'; end if;
  if pg_temp.aantal(format('select 1 from public.event_details where event_id = %L', current_setting('test.e1'))) <> 1 then raise exception 'KG-T32: details niet leesbaar'; end if;
  perform pg_temp.ok('KG-T32');
end $$;

-- KG-T33 Privé-afspraak van een ander = "Bezet": wanneer, van wie en voor wie wel; titel, plek,
-- notities en voorbereiding nergens (tabel, view, filter, functie). Alleen de eigenaar wijzigt hem.
select pg_temp.als('sam');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e2'), null, '2026-10-13', '10:00', '11:00', 'private',
  'Tandarts-geheim', array[current_setting('test.m_sam')]::uuid[], null, 'Kliniek-geheim', 'Notitie-geheim', 'Voorbereiding-geheim');
select pg_temp.als('noa');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e3'), null, '2026-10-14', null, null, 'private', 'Noa-geheim', null);
do $$ declare r record; rel record; kolommen text; n bigint; begin
  perform pg_temp.als('noa');
  if pg_temp.aantal(format('select 1 from public.events where id = %L and start_time = %L', current_setting('test.e2'), '10:00')) <> 1 then raise exception 'KG-T33: tijd van andermans privé-afspraak niet zichtbaar'; end if;
  if pg_temp.aantal(format('select 1 from public.event_details where event_id = %L', current_setting('test.e2'))) <> 0 then raise exception 'KG-T33: details van andermans privé-afspraak leesbaar'; end if;
  select * into r from public.event_overview where id = current_setting('test.e2')::uuid;
  if not r.is_busy or r.title is not null or r.location is not null or r.notes is not null or r.preparation is not null then raise exception 'KG-T33: view toont meer dan "Bezet"'; end if;
  if r.participant_ids <> array[current_setting('test.m_sam')::uuid] or r.start_date <> '2026-10-13' then raise exception 'KG-T33: wanneer/voor wie niet zichtbaar'; end if;
  if pg_temp.aantal($q$ select 1 from public.event_overview where title like '%geheim%' or location like '%geheim%' or notes like '%geheim%' or preparation like '%geheim%' $q$) <> 1 then raise exception 'KG-T33: filteren op andermans privé-tekst geeft iets terug'; end if;
  -- Generiek: in geen enkele tabel of view die Noa kan lezen, staat een privé-tekst van Sam.
  for rel in select c.oid::regclass::text as naam from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
             where ns.nspname = 'public' and c.relkind in ('r', 'v') loop
    select string_agg(quote_ident(a.attname), ', ') into kolommen from pg_attribute a
      where a.attrelid = rel.naam::regclass and a.attnum > 0 and not a.attisdropped
        and has_column_privilege('authenticated', rel.naam, a.attname, 'select');
    if kolommen is null then continue; end if;
    execute format('select count(*) from (select %s from %s) t where t::text like %L or t::text like %L or t::text like %L or t::text like %L',
      kolommen, rel.naam, '%Tandarts-geheim%', '%Kliniek-geheim%', '%Notitie-geheim%', '%Voorbereiding-geheim%') into n;
    if n <> 0 then raise exception 'KG-T33: privé-tekst van Sam zichtbaar via %', rel.naam; end if;
  end loop;
  -- Niet te wijzigen of te verwijderen, en de fout verraadt niets ("niet gevonden", zoals bij een onbekend id).
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-13', '10:00', '11:00', 'private', 'X', null) $q$, current_setting('test.hs'), current_setting('test.e2'))) <> 'P0002' then raise exception 'KG-T33: andermans privé-afspraak te wijzigen'; end if;
  if pg_temp.fout(format($q$ select public.delete_event(%L, 1) $q$, current_setting('test.e2'))) <> 'P0002' then raise exception 'KG-T33: andermans privé-afspraak te verwijderen'; end if;
  -- Alleen de eigenaar kiest privé of gedeeld: Noa kan Sams gedeelde afspraak niet privé maken.
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-12', '19:00', '20:30', 'private', 'Ouderavond', null) $q$, current_setting('test.hs'), current_setting('test.e1'))) then raise exception 'KG-T33: niet-eigenaar maakt een afspraak privé'; end if;
  -- Noa ziet haar eigen privé-afspraak wel volledig; Sam niet.
  if (select title from public.event_overview where id = current_setting('test.e3')::uuid) is distinct from 'Noa-geheim' then raise exception 'KG-T33: eigenaar ziet eigen privé-afspraak niet'; end if;
  perform pg_temp.als('sam');
  if (select title from public.event_overview where id = current_setting('test.e2')::uuid) is distinct from 'Tandarts-geheim' then raise exception 'KG-T33: eigenaar ziet eigen privé-afspraak niet'; end if;
  if (select is_busy from public.event_overview where id = current_setting('test.e3')::uuid) is not true then raise exception 'KG-T33: Sam ziet Noas privé-afspraak'; end if;
  perform pg_temp.ok('KG-T33');
end $$;

-- KG-T34 Gedeelde items wijzigt ieder lid; elke wijziging verhoogt de versie, een verouderde versie
-- wordt geweigerd (PT409 = HTTP 409 via de API). De eigenaar van de afspraak blijft dezelfde.
do $$ begin
  perform pg_temp.als('noa');
  if pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e1'), 1, '2026-10-12', '19:30', '21:00', 'household', 'Ouderavond (later)', null) <> 2 then raise exception 'KG-T34: lid kan gedeelde afspraak niet wijzigen'; end if;
  perform pg_temp.als('sam');
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-12', '19:00', '20:00', 'household', 'Oud', null) $q$, current_setting('test.hs'), current_setting('test.e1'))) <> 'PT409' then raise exception 'KG-T34: verouderde versie niet geweigerd'; end if;
  if pg_temp.fout(format($q$ select public.delete_event(%L, 1) $q$, current_setting('test.e1'))) <> 'PT409' then raise exception 'KG-T34: verwijderen met verouderde versie'; end if;
  if (select version from public.events where id = current_setting('test.e1')::uuid) <> 2
     or (select owner_member_id from public.events where id = current_setting('test.e1')::uuid) <> current_setting('test.m_sam')::uuid
     or (select title from public.event_details where event_id = current_setting('test.e1')::uuid) <> 'Ouderavond (later)'
     or (select count(*) from public.event_participants where event_id = current_setting('test.e1')::uuid) <> 0 then raise exception 'KG-T34: eindtoestand onjuist'; end if;
  -- Een herhaalde "maak"-opdracht met hetzelfde id slaat niets dubbel op.
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, null, '2026-10-12', '19:00', '20:00', 'household', 'Dubbel', null) $q$, current_setting('test.hs'), current_setting('test.e1'))) <> '23505' then raise exception 'KG-T34: dubbele aanmaak niet geweigerd'; end if;
  perform pg_temp.ok('KG-T34');
end $$;

-- KG-T35 Huishoudgrens: niets zien, niets schrijven en niets verwijzen over de grens, ook niet als postgres.
do $$ declare t text; begin
  perform pg_temp.als('ravi');
  foreach t in array array['events', 'event_details', 'event_participants', 'event_exceptions', 'tasks', 'shopping_items', 'event_overview'] loop
    if pg_temp.aantal(format('select 1 from public.%I where household_id = %L', t, current_setting('test.hs'))) <> 0 then raise exception 'KG-T35: Ravi ziet % van HS', t; end if;
  end loop;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, null, '2026-10-12', null, null, 'household', 'Inbraak', null) $q$, current_setting('test.hs'), gen_random_uuid())) then raise exception 'KG-T35: Ravi maakt een afspraak in HS'; end if;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, null, '2026-10-12', null, null, 'household', 'Met Mees', array[%L]::uuid[]) $q$, current_setting('test.hr'), gen_random_uuid(), current_setting('test.m_mees'))) then raise exception 'KG-T35: deelnemer uit een ander huishouden'; end if;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, null, '2026-10-12', null, null, 'household', 'Kaping', null) $q$, current_setting('test.hr'), current_setting('test.e1'))) then raise exception 'KG-T35: id van een afspraak uit HS overgenomen'; end if;
  if not pg_temp.faalt(format($q$ select public.add_shopping_items(%L, array[%L]::uuid[], array['Inbraak']) $q$, current_setting('test.hs'), gen_random_uuid())) then raise exception 'KG-T35: Ravi voegt boodschappen toe in HS'; end if;
  if not pg_temp.faalt(format($q$ select public.delete_occurrence(%L, '2026-10-12') $q$, current_setting('test.e1'))) then raise exception 'KG-T35: Ravi wijzigt een afspraak van HS'; end if;
  perform pg_temp.als('sam');
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title) values (%L, 'Inbraak') $q$, current_setting('test.hr'))) then raise exception 'KG-T35: taak in een ander huishouden'; end if;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title, assignee_member_id) values (%L, 'X', %L) $q$, current_setting('test.hs'), current_setting('test.m_ravi'))) then raise exception 'KG-T35: taak voor een lid van een ander huishouden'; end if;
  if pg_temp.geraakt(format($q$ update public.tasks set title = 'Gekaapt' where household_id = %L $q$, current_setting('test.hr'))) <> 0 then raise exception 'KG-T35: Sam wijzigt een taak van HR'; end if;
  if not pg_temp.faalt(format($q$ update public.tasks set household_id = %L $q$, current_setting('test.hr'))) then raise exception 'KG-T35: household_id van een taak te wijzigen'; end if;
  perform pg_temp.ok('KG-T35');
end $$;
reset role;
do $$ begin
  if not pg_temp.faalt(format($q$ insert into public.event_participants (event_id, member_id, household_id) values (%L, %L, %L) $q$, current_setting('test.e1'), current_setting('test.m_ravi'), current_setting('test.hs'))) then raise exception 'KG-T35: deelnemer over de grens opgeslagen (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ insert into public.event_details (event_id, household_id, title) values (%L, %L, 'X') $q$, current_setting('test.er'), current_setting('test.hs'))) then raise exception 'KG-T35: details aan afspraak van ander huishouden (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ insert into public.events (household_id, owner_member_id, start_date, series_id, original_date) values (%L, %L, '2026-10-12', %L, '2026-10-12') $q$, current_setting('test.hs'), current_setting('test.m_sam'), current_setting('test.er'))) then raise exception 'KG-T35: voorkomen van een reeks uit ander huishouden (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ insert into public.events (household_id, owner_member_id, start_date) values (%L, %L, '2026-10-12') $q$, current_setting('test.hs'), current_setting('test.m_ravi'))) then raise exception 'KG-T35: eigenaar uit ander huishouden (als postgres)'; end if;
end $$;
set local role authenticated;

-- KG-T36 Herhaling: regels gelijk aan de app; geen dubbele uitzondering of losgemaakt voorkomen;
-- niet naar een dag waarop de reeks al staat; atomair; hele reeks verwijderen neemt alles mee.
select pg_temp.als('sam');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.s1'), null, '2026-10-03', '09:00', '10:00', 'household',
  'Zwemles', array[current_setting('test.m_mees')]::uuid[], 'weekly');
reset role;
do $$ begin
  if private.occurs_on('2026-01-31', 'monthly', null, '2026-02-28') or not private.occurs_on('2026-01-31', 'monthly', null, '2026-03-31') then raise exception 'KG-T36: maandelijks op de 31e'; end if;
  if not private.occurs_on('2024-02-29', 'yearly', null, '2028-02-29') or private.occurs_on('2024-02-29', 'yearly', null, '2027-02-28') then raise exception 'KG-T36: jaarlijks op 29 februari'; end if;
  if not private.occurs_on('2026-10-03', 'weekly', null, '2026-10-10') or private.occurs_on('2026-10-03', 'weekly', null, '2026-10-11') then raise exception 'KG-T36: wekelijks'; end if;
  if private.occurs_on('2026-10-03', 'weekly', '2026-10-17', '2026-10-24') or private.occurs_on('2026-10-03', 'daily', null, '2026-10-02') then raise exception 'KG-T36: einde of begin van de reeks'; end if;
  if not private.occurs_on('2026-10-03', 'daily', null, '2026-10-04') or private.occurs_on('2026-10-03', null, null, '2026-10-03') then raise exception 'KG-T36: dagelijks of geen herhaling'; end if;
end $$;
set local role authenticated;
do $$ declare s text := current_setting('test.s1'); h text := current_setting('test.hs'); begin
  perform pg_temp.als('noa');   -- een lid past een voorkomen van een gedeelde reeks aan
  perform public.edit_occurrence(s::uuid, '2026-10-10', current_setting('test.o1')::uuid, '2026-10-11', '09:00', null, '10:00', 'Zwemles (zondag)', null, null, null, null);
  if pg_temp.aantal(format($q$ select 1 from public.event_exceptions where series_id = %L and occurrence_date = '2026-10-10' $q$, s)) <> 1 then raise exception 'KG-T36: geen uitzondering'; end if;
  if pg_temp.aantal(format($q$ select 1 from public.event_overview where id = %L and series_id = %L and original_date = '2026-10-10' and start_date = '2026-10-11' and owner_member_id = %L and visibility = 'household' $q$, current_setting('test.o1'), s, current_setting('test.m_sam'))) <> 1 then raise exception 'KG-T36: losgemaakt voorkomen onjuist'; end if;
  if not pg_temp.faalt(format($q$ select public.edit_occurrence(%L, '2026-10-10', gen_random_uuid(), '2026-10-12', null, null, null, 'Nog eens', null, null, null, null) $q$, s)) then raise exception 'KG-T36: hetzelfde voorkomen twee keer losgemaakt'; end if;
  if not pg_temp.faalt(format($q$ select public.edit_occurrence(%L, '2026-10-12', gen_random_uuid(), '2026-10-12', null, null, null, 'Geen voorkomen', null, null, null, null) $q$, s)) then raise exception 'KG-T36: datum buiten de reeks'; end if;
  if not pg_temp.faalt(format($q$ select public.edit_occurrence(%L, '2026-10-17', gen_random_uuid(), '2026-10-24', null, null, null, 'Op reeksdag', null, null, null, null) $q$, s)) then raise exception 'KG-T36: verplaatst naar een dag waarop de reeks al staat'; end if;
  if not pg_temp.faalt(format($q$ select public.edit_occurrence(%L, '2026-10-17', gen_random_uuid(), '2026-10-11', null, null, null, 'Op losgemaakte dag', null, null, null, null) $q$, s)) then raise exception 'KG-T36: verplaatst naar een dag met een ander losgemaakt voorkomen'; end if;
  perform public.delete_occurrence(s::uuid, '2026-10-17');
  if not pg_temp.faalt(format($q$ select public.delete_occurrence(%L, '2026-10-17') $q$, s)) then raise exception 'KG-T36: dubbele uitzondering'; end if;
  -- Een verwijderde reeksdag is vrij: daarheen verplaatsen mag.
  perform public.edit_occurrence(s::uuid, '2026-10-24', current_setting('test.o4')::uuid, '2026-10-17', null, null, null, 'Zwemles (ingehaald)', null, null, null, null);
  -- Een losgemaakt voorkomen herhaalt niet en gaat niet naar een reeksdag.
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-11', null, null, 'household', 'X', null, 'weekly') $q$, h, current_setting('test.o1'))) then raise exception 'KG-T36: losgemaakt voorkomen met herhaling'; end if;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-31', null, null, 'household', 'X', null) $q$, h, current_setting('test.o1'))) then raise exception 'KG-T36: losgemaakt voorkomen naar een reeksdag'; end if;
  -- Mislukte opdrachten lieten niets half achter.
  if pg_temp.aantal(format('select 1 from public.event_exceptions where series_id = %L', s)) <> 3
     or pg_temp.aantal(format('select 1 from public.events where series_id = %L', s)) <> 2 then raise exception 'KG-T36: onvolledige opdracht liet iets achter'; end if;
  if (select version from public.events where id = s::uuid) < 4 then raise exception 'KG-T36: reeksversie niet verhoogd'; end if;
  perform pg_temp.ok('KG-T36');
end $$;
reset role;
do $$ declare s text := current_setting('test.s1'); begin
  if not pg_temp.faalt(format($q$ insert into public.event_exceptions (series_id, occurrence_date, household_id) values (%L, '2026-10-17', %L) $q$, s, current_setting('test.hs'))) then raise exception 'KG-T36: dubbele uitzondering (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ insert into public.events (household_id, owner_member_id, start_date, series_id, original_date) values (%L, %L, '2026-10-30', %L, '2026-10-10') $q$, current_setting('test.hs'), current_setting('test.m_sam'), s)) then raise exception 'KG-T36: dubbel losgemaakt voorkomen (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ insert into public.events (household_id, owner_member_id, start_date, series_id, original_date, recurrence_freq) values (%L, %L, '2026-10-30', %L, '2026-10-31', 'weekly') $q$, current_setting('test.hs'), current_setting('test.m_sam'), s)) then raise exception 'KG-T36: losgemaakt voorkomen met herhaling (als postgres)'; end if;
  if not pg_temp.faalt(format($q$ update public.events set owner_member_id = %L where id = %L $q$, current_setting('test.m_noa'), s)) then raise exception 'KG-T36: eigenaar te wijzigen (als postgres)'; end if;
end $$;
set local role authenticated;
do $$ declare s text := current_setting('test.s1'); begin
  perform pg_temp.als('sam');
  perform public.delete_event(s::uuid, (select version from public.events where id = s::uuid));
  if pg_temp.aantal(format('select 1 from public.events where (id = %L or series_id = %L) and deleted_at is null', s, s)) <> 0 then raise exception 'KG-T36: reeks niet volledig verwijderd'; end if;
end $$;

-- KG-T37 Taken: ieder lid maakt, wijzigt en markeert als verwijderd; versie loopt op; echt verwijderen,
-- vaste kolommen en eigen versies zetten kan niet via de API.
do $$ declare t text := current_setting('test.t1'); h text := current_setting('test.hs'); begin
  perform pg_temp.als('noa');
  execute format($q$ insert into public.tasks (id, household_id, title, assignee_member_id, due_date) values (%L, %L, 'Gymtas pakken', %L, '2026-10-12') $q$, t, h, current_setting('test.m_mees'));
  perform pg_temp.als('sam');
  if pg_temp.geraakt(format($q$ update public.tasks set done_on = '2026-10-12', done_by_member_id = %L where id = %L and version = 1 $q$, current_setting('test.m_sam'), t)) <> 1 then raise exception 'KG-T37: lid kan taak niet afvinken'; end if;
  if pg_temp.geraakt(format($q$ update public.tasks set title = 'Oud' where id = %L and version = 1 $q$, t)) <> 0 then raise exception 'KG-T37: verouderde versie wijzigt toch'; end if;
  if (select version from public.tasks where id = t::uuid) <> 2 then raise exception 'KG-T37: versie niet verhoogd'; end if;
  if not pg_temp.faalt(format('delete from public.tasks where id = %L', t)) then raise exception 'KG-T37: echt verwijderen via de API'; end if;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title, version) values (%L, 'X', 7) $q$, h)) then raise exception 'KG-T37: eigen versie zetten'; end if;
  if not pg_temp.faalt(format($q$ update public.tasks set created_at = now() - interval '1 year' where id = %L $q$, t)) then raise exception 'KG-T37: aanmaakmoment te wijzigen'; end if;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title) values (%L, '  ') $q$, h)) then raise exception 'KG-T37: taak zonder titel'; end if;
  perform pg_temp.als('noa');
  if pg_temp.geraakt(format('update public.tasks set deleted_at = now() where id = %L', t)) <> 1 then raise exception 'KG-T37: lid kan taak niet verwijderen'; end if;
  if pg_temp.aantal(format('select 1 from public.tasks where id = %L and deleted_at is not null and version = 3', t)) <> 1 then raise exception 'KG-T37: verwijdering niet gemarkeerd'; end if;
  perform pg_temp.ok('KG-T37');
end $$;

-- KG-T38 Boodschappen: geen dubbelingen (ook niet in hoofdletters of spaties), afgevinkt komt terug,
-- een herhaalde opdracht slaat niets dubbel op, en de database weigert een directe dubbeling.
do $$ declare h text := current_setting('test.hs'); u uuid[] := array[gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()];
  v uuid[] := array[gen_random_uuid(), gen_random_uuid()]; uitkomst text; begin
  perform pg_temp.als('noa');
  select string_agg(name || ':' || outcome, ',' order by name) into uitkomst from public.add_shopping_items(h::uuid, u, array['Melk', 'melk ', ' Brood', 'Kaas  ']);
  if uitkomst <> 'Brood:nieuw,Kaas:nieuw,Melk:nieuw' then raise exception 'KG-T38: eerste toevoeging gaf %', uitkomst; end if;
  perform pg_temp.als('sam');
  if pg_temp.geraakt($q$ update public.shopping_items set checked_at = now() where name = 'Melk' $q$) <> 1 then raise exception 'KG-T38: afvinken lukt niet'; end if;
  select string_agg(name || ':' || outcome, ',' order by name) into uitkomst from public.add_shopping_items(h::uuid, v, array['MELK', 'Eieren']);
  if uitkomst <> 'Eieren:nieuw,Melk:terug' then raise exception 'KG-T38: tweede toevoeging gaf %', uitkomst; end if;
  select string_agg(name || ':' || outcome, ',' order by name) into uitkomst from public.add_shopping_items(h::uuid, v, array['MELK', 'Eieren']);
  -- Herhaalde opdracht (zelfde ID's): de oorspronkelijke uitkomst, zonder nieuwe bijwerking (herstelronde 3).
  if uitkomst <> 'Eieren:nieuw,Melk:terug' then raise exception 'KG-T38: herhaalde opdracht gaf %', uitkomst; end if;
  if not pg_temp.faalt(format($q$ insert into public.shopping_items (household_id, name) values (%L, 'brood') $q$, h)) then raise exception 'KG-T38: directe dubbeling toegestaan'; end if;
  perform pg_temp.geraakt($q$ update public.shopping_items set deleted_at = now() where name = 'Brood' $q$);
  select string_agg(name || ':' || outcome, ',') into uitkomst from public.add_shopping_items(h::uuid, array[gen_random_uuid()], array['Brood']);
  if uitkomst <> 'Brood:nieuw' then raise exception 'KG-T38: verwijderde boodschap niet opnieuw toe te voegen'; end if;
  if pg_temp.aantal(format('select 1 from public.shopping_items where household_id = %L and deleted_at is null', h)) <> 4 then raise exception 'KG-T38: verkeerd aantal op de lijst'; end if;
  if not pg_temp.faalt(format('delete from public.shopping_items where household_id = %L', h)) then raise exception 'KG-T38: echt verwijderen via de API'; end if;
  perform pg_temp.ok('KG-T38');
end $$;

-- KG-T39 Een gearchiveerd lid ziet en schrijft geen inhoud meer.
select pg_temp.als('sam');
select public.archive_member(current_setting('test.hs')::uuid, current_setting('test.m_jip')::uuid);
do $$ declare t text; h text := current_setting('test.hs'); begin
  perform pg_temp.als('jip');
  foreach t in array array['events', 'event_details', 'event_participants', 'event_exceptions', 'tasks', 'shopping_items', 'event_overview'] loop
    if pg_temp.aantal(format('select 1 from public.%I', t)) <> 0 then raise exception 'KG-T39: gearchiveerd lid ziet %', t; end if;
  end loop;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title) values (%L, 'Na archiveren') $q$, h)) then raise exception 'KG-T39: gearchiveerd lid maakt een taak'; end if;
  if not pg_temp.faalt(format($q$ select public.add_shopping_items(%L, array[gen_random_uuid()], array['Na archiveren']) $q$, h)) then raise exception 'KG-T39: gearchiveerd lid voegt boodschappen toe'; end if;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, null, '2026-10-12', null, null, 'household', 'Na archiveren', null) $q$, h, gen_random_uuid())) then raise exception 'KG-T39: gearchiveerd lid maakt een afspraak'; end if;
  if not pg_temp.faalt(format($q$ select pg_temp.bewaar(%L, %L, 2, '2026-10-12', null, null, 'household', 'Na archiveren', null) $q$, h, current_setting('test.e1'))) then raise exception 'KG-T39: gearchiveerd lid wijzigt een afspraak'; end if;
  perform pg_temp.ok('KG-T39');
end $$;

-- ============================== KG-5C herstelronde 1 (review van 700c3d9) ==============================
-- KG-T42 (bevinding 1) Privé-inhoud hoort bij het account, niet bij het lidprofiel. Pim maakt een
-- privé-afspraak en vertrekt; een ander account (Quinn) wordt aan Pims profiel gekoppeld en mag die
-- afspraak nooit lezen. Bij vertrek verdwijnt hij; en ook een privé-afspraak die nog aan het profiel
-- hangt (hier als postgres neergezet) blijft voor het nieuwe account "Bezet". Archiveren: niemand leest
-- de privé-afspraak; accountverwijdering ruimt hem op.
reset role;
select set_config('test.pim',   gen_random_uuid()::text, true);
select set_config('test.quinn', gen_random_uuid()::text, true);
select set_config('test.rik',   gen_random_uuid()::text, true);
select set_config('test.e_pim', gen_random_uuid()::text, true);
select set_config('test.e_bind', gen_random_uuid()::text, true);
select set_config('test.e_rik', gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.pim')::uuid,   'pim@test.invalid'),
  (current_setting('test.quinn')::uuid, 'quinn@test.invalid'),
  (current_setting('test.rik')::uuid,   'rik@test.invalid');
set local role authenticated;
select pg_temp.als('sam');
select set_config('test.tok_pim', public.create_invite(current_setting('test.hs')::uuid), true);
select set_config('test.tok_rik', public.create_invite(current_setting('test.hs')::uuid), true);
select pg_temp.als('pim');
select public.accept_invite(current_setting('test.tok_pim'), 'Pim');
select set_config('test.m_pim', (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid)::text, true);
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e_pim'), null, '2026-10-15', '09:00', '10:00', 'private', 'Pim-geheim', null, null, 'Pim-plek-geheim');
select public.leave_household(current_setting('test.hs')::uuid);
select pg_temp.als('sam');
select set_config('test.tok_quinn', public.create_invite(current_setting('test.hs')::uuid, current_setting('test.m_pim')::uuid), true);
select pg_temp.als('quinn');
select public.accept_invite(current_setting('test.tok_quinn'), null);
reset role;
-- Een privé-afspraak die nog aan het profiel hangt maar van het vorige account is (bijv. een
-- toekomstige route die niets opruimt): het nieuwe account mag hem niet lezen.
insert into public.events (id, household_id, owner_member_id, owner_user_id, visibility, start_date)
  values (current_setting('test.e_bind')::uuid, current_setting('test.hs')::uuid, current_setting('test.m_pim')::uuid,
          current_setting('test.pim')::uuid, 'private', '2026-10-16');
insert into public.event_details (event_id, household_id, title, notes)
  values (current_setting('test.e_bind')::uuid, current_setting('test.hs')::uuid, 'Binding-geheim', 'Binding-notitie-geheim');
set local role authenticated;
do $$ declare r record; begin
  perform pg_temp.als('quinn');
  if (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid) <> current_setting('test.m_pim')::uuid then raise exception 'KG-T42: opzet: Quinn niet aan Pims profiel gekoppeld'; end if;
  if pg_temp.aantal($q$ select 1 from public.event_details where title like '%Pim-geheim%' or location like '%geheim%' $q$) <> 0 then raise exception 'KG-T42: nieuw account leest privé-afspraak van het vorige account'; end if;
  if pg_temp.aantal(format('select 1 from public.event_overview where id = %L', current_setting('test.e_pim'))) <> 0 then raise exception 'KG-T42: privé-afspraak bleef na vertrek bestaan'; end if;
  if pg_temp.aantal(format('select 1 from public.event_details where event_id = %L', current_setting('test.e_bind'))) <> 0 then raise exception 'KG-T42: privé-inhoud volgt het profiel in plaats van het account'; end if;
  select * into r from public.event_overview where id = current_setting('test.e_bind')::uuid;
  if not r.is_busy or r.title is not null or r.notes is not null then raise exception 'KG-T42: view toont privé-inhoud van het vorige account'; end if;
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-10-16', null, null, 'household', 'Openbaar gemaakt', null) $q$, current_setting('test.hs'), current_setting('test.e_bind'))) <> 'P0002' then raise exception 'KG-T42: nieuw account kan privé-afspraak van het vorige account wijzigen of openbaar maken'; end if;
  if pg_temp.fout(format($q$ select public.delete_event(%L, 1) $q$, current_setting('test.e_bind'))) <> 'P0002' then raise exception 'KG-T42: nieuw account kan privé-afspraak van het vorige account verwijderen'; end if;
  -- Archiveren: Rik maakt een privé-afspraak en wordt gearchiveerd; niemand leest hem.
  perform pg_temp.als('rik');
  perform public.accept_invite(current_setting('test.tok_rik'), 'Rik');
  perform pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e_rik'), null, '2026-10-17', null, null, 'private', 'Rik-geheim', null);
  perform pg_temp.als('sam');
  perform public.archive_member(current_setting('test.hs')::uuid, (select id from public.household_members where household_id = current_setting('test.hs')::uuid and display_name = 'Rik'));
  if pg_temp.aantal($q$ select 1 from public.event_details where title = 'Rik-geheim' $q$) <> 0 then raise exception 'KG-T42: privé-afspraak van gearchiveerd lid leesbaar'; end if;
  perform pg_temp.als('rik');
  if pg_temp.aantal('select 1 from public.event_details') <> 0 then raise exception 'KG-T42: gearchiveerd lid leest nog details'; end if;
end $$;
reset role;
set constraints all immediate;
do $$ begin
  delete from auth.users where id = current_setting('test.rik')::uuid;
  if exists (select 1 from public.events where id = current_setting('test.e_rik')::uuid) then raise exception 'KG-T42: privé-afspraak van verwijderd (gearchiveerd) account blijft'; end if;
  -- Geen enkele kolom met een account-ID (ook owner_user_id niet) is leesbaar via de API.
  if has_column_privilege('authenticated', 'public.events', 'owner_user_id', 'select') then raise exception 'KG-T42: owner_user_id leesbaar'; end if;
  perform pg_temp.ok('KG-T42');
end $$;
set constraints all deferred;
set local role authenticated;

-- KG-T43 (bevinding 2) Een gedeelde reeks verwijderen laat andermans privé-voorkomens staan (eigen
-- zichtbaarheid) en neemt de gedeelde en eigen voorkomens wel mee.
select set_config('test.s2', gen_random_uuid()::text, true);
select set_config('test.o5', gen_random_uuid()::text, true);
select set_config('test.o6', gen_random_uuid()::text, true);
select pg_temp.als('sam');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.s2'), null, '2026-11-07', '09:00', '10:00', 'private', 'Sam-reeks-geheim', null, 'weekly');
select public.edit_occurrence(current_setting('test.s2')::uuid, '2026-11-14', current_setting('test.o5')::uuid, '2026-11-15', null, null, null, 'Sam-los-geheim', null, null, null, null);
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.s2'), (select version from public.events where id = current_setting('test.s2')::uuid), '2026-11-07', '09:00', '10:00', 'household', 'Gedeelde reeks', null, 'weekly');
select pg_temp.als('noa');
select public.edit_occurrence(current_setting('test.s2')::uuid, '2026-11-21', current_setting('test.o6')::uuid, '2026-11-22', null, null, null, 'Gedeeld los', null, null, null, null);
do $$ declare s text := current_setting('test.s2'); begin
  perform pg_temp.als('noa');
  if (select is_busy from public.event_overview where id = current_setting('test.o5')::uuid) is not true then raise exception 'KG-T43: opzet: Noa ziet Sams privé-voorkomen'; end if;
  perform public.delete_event(s::uuid, (select version from public.events where id = s::uuid));
  if pg_temp.aantal(format('select 1 from public.events where id = %L and deleted_at is null', current_setting('test.o5'))) <> 1 then raise exception 'KG-T43: privé-voorkomen van een ander verwijderd via de gedeelde reeks'; end if;
  if pg_temp.aantal(format('select 1 from public.events where id in (%L, %L) and deleted_at is null', s, current_setting('test.o6'))) <> 0 then raise exception 'KG-T43: reeks of gedeeld voorkomen niet verwijderd'; end if;
  if pg_temp.aantal(format('select 1 from public.event_details where event_id = %L', current_setting('test.o5'))) <> 0 then raise exception 'KG-T43: details van het privé-voorkomen zichtbaar'; end if;
  perform pg_temp.als('sam');
  if (select title from public.event_overview where id = current_setting('test.o5')::uuid) is distinct from 'Sam-los-geheim' then raise exception 'KG-T43: eigenaar ziet het privé-voorkomen niet meer'; end if;
  -- Herstelronde 2 (scenario uit de review): reeks vanaf 7 november, privé-voorkomen naar 15 november,
  -- gedeelde reeks verwijderd door een ander lid; daarna verplaatst de eigenaar het voorkomen naar
  -- 28 november (een dag van het oude reekspatroon). Een verwijderde reeks blokkeert geen datums.
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, 1, '2026-11-28', '09:00', '10:00', 'private', 'Sam-los-geheim (verplaatst)', null) $q$, current_setting('test.hs'), current_setting('test.o5'))) is not null then raise exception 'KG-T43: achtergebleven privé-voorkomen niet te verplaatsen na reeksverwijdering'; end if;
  if (select start_date from public.event_overview where id = current_setting('test.o5')::uuid) <> '2026-11-28'
     or (select version from public.event_overview where id = current_setting('test.o5')::uuid) <> 2 then raise exception 'KG-T43: verplaatsing niet opgeslagen'; end if;
  -- Privacy blijft: Noa ziet alleen "Bezet" en kan het voorkomen niet wijzigen of verwijderen.
  perform pg_temp.als('noa');
  if (select is_busy from public.event_overview where id = current_setting('test.o5')::uuid) is not true
     or pg_temp.aantal(format('select 1 from public.event_details where event_id = %L', current_setting('test.o5'))) <> 0 then raise exception 'KG-T43: verplaatst privé-voorkomen zichtbaar voor een ander'; end if;
  if pg_temp.fout(format($q$ select pg_temp.bewaar(%L, %L, 2, '2026-11-29', null, null, 'household', 'Gekaapt', null) $q$, current_setting('test.hs'), current_setting('test.o5'))) <> 'P0002'
     or pg_temp.fout(format($q$ select public.delete_event(%L, 2) $q$, current_setting('test.o5'))) <> 'P0002' then raise exception 'KG-T43: ander lid kan het privé-voorkomen wijzigen of verwijderen'; end if;
  -- De eigenaar kan het daarna ook verwijderen.
  perform pg_temp.als('sam');
  perform public.delete_event(current_setting('test.o5')::uuid, 2);
  if pg_temp.aantal(format('select 1 from public.events where id = %L and deleted_at is not null', current_setting('test.o5'))) <> 1 then raise exception 'KG-T43: eigenaar kan het privé-voorkomen niet verwijderen'; end if;
  perform pg_temp.ok('KG-T43');
end $$;

-- KG-T44 (bevinding 3) De database zelf weigert twee actieve voorkomens van dezelfde reeks op één dag,
-- ook als de controle in de functie zou worden omzeild (de race staat in gelijktijdig.test.mjs).
reset role;
do $$ declare s text := current_setting('test.s1'); begin
  -- Reeks s1 is verwijderd (KG-T36); gebruik een nieuwe reeks met twee losse voorkomens.
  perform set_config('test.s3', gen_random_uuid()::text, true);
  insert into public.events (id, household_id, owner_member_id, owner_user_id, start_date, recurrence_freq)
    values (current_setting('test.s3')::uuid, current_setting('test.hs')::uuid, current_setting('test.m_sam')::uuid, current_setting('test.sam')::uuid, '2026-12-05', 'weekly');
  insert into public.events (household_id, owner_member_id, start_date, series_id, original_date)
    values (current_setting('test.hs')::uuid, current_setting('test.m_sam')::uuid, '2026-12-13', current_setting('test.s3')::uuid, '2026-12-12');
  if not pg_temp.faalt(format($q$ insert into public.events (household_id, owner_member_id, start_date, series_id, original_date) values (%L, %L, '2026-12-13', %L, '2026-12-19') $q$, current_setting('test.hs'), current_setting('test.m_sam'), current_setting('test.s3'))) then raise exception 'KG-T44: twee actieve voorkomens van een reeks op één dag'; end if;
  perform pg_temp.ok('KG-T44');
end $$;
set local role authenticated;

-- ============================== KG-5C herstelronde 2 (herreview van 427542d) ==============================
-- KG-T45 Fouten van functies geven geen DETAIL of HINT terug. Binnen een functie met eigenaarsrechten zou
-- PostgreSQL bij een constraintschending de hele rij in DETAIL zetten, inclusief account-ID's
-- (events.owner_user_id). Noa wijzigt een gedeelde afspraak van Sam met een ongeldige datum.
reset role;
create function pg_temp.detail(p_sql text) returns text language plpgsql as $$
declare d text; h text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics d = pg_exception_detail, h = pg_exception_hint;
  return coalesce(nullif(d, ''), '') || coalesce(nullif(h, ''), '');
end $$;
grant execute on function pg_temp.detail(text) to authenticated;
set local role authenticated;
select set_config('test.e45', gen_random_uuid()::text, true);
select set_config('test.s45', gen_random_uuid()::text, true);
select pg_temp.als('sam');
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e45'), null, '2026-11-07', null, null, 'household', 'Gedeeld', null);
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.s45'), null, '2026-11-07', null, null, 'household', 'Reeks', null, 'weekly');
do $$ declare d text; q text; begin
  perform pg_temp.als('noa');
  foreach q in array array[
    format($q$ select public.save_event(%L, %L, 1, '2026-11-07', null, '2026-11-01', null, 'household', 'X', null, null, null, null, null, null) $q$, current_setting('test.hs'), current_setting('test.e45')),
    format($q$ select public.save_event(%L, %L, 1, '2026-11-07', null, null, null, 'household', 'X', null, null, null, null, 'weekly', '2026-10-01') $q$, current_setting('test.hs'), current_setting('test.e45')),
    format($q$ select public.edit_occurrence(%L, '2026-11-14', gen_random_uuid(), '2026-11-15', null, '2026-11-01', null, 'X', null, null, null, null) $q$, current_setting('test.s45')),
    format($q$ select public.save_event(%L, %L, 1, '2026-11-07', null, null, null, 'household', 'X', repeat('x', 300), null, null, null, null, null) $q$, current_setting('test.hs'), current_setting('test.e45'))
  ] loop
    d := pg_temp.detail(q);
    if d is null then raise exception 'KG-T45: opzet: opdracht faalde niet: %', q; end if;
    if d <> '' then raise exception 'KG-T45: fout bevat DETAIL/HINT (mogelijk account-ID''s): %', d; end if;
  end loop;
  -- De foutcode blijft bruikbaar voor de app.
  if pg_temp.fout(format($q$ select public.save_event(%L, %L, 1, '2026-11-07', null, '2026-11-01', null, 'household', 'X', null, null, null, null, null, null) $q$, current_setting('test.hs'), current_setting('test.e45'))) <> '23514' then raise exception 'KG-T45: foutcode gaat verloren'; end if;
  perform pg_temp.ok('KG-T45');
end $$;

-- KG-T46 Catalogus: elke publieke functie (de enige weg naar private) geeft fouten door zonder DETAIL en
-- HINT, en is security invoker.
reset role;
do $$ declare r record; begin
  for r in select p.proname, l.lanname, pg_get_functiondef(p.oid) as def, p.prosecdef
           from pg_proc p join pg_language l on l.oid = p.prolang where p.pronamespace = 'public'::regnamespace loop
    -- De ene bewuste uitzondering: public.schema_versie() (de uitrolblokkade; KG-T21 en KG-T101).
    if r.prosecdef and r.proname <> 'schema_versie' then raise exception 'KG-T46: public.% is security definer', r.proname; end if;
    if r.lanname <> 'plpgsql' or position('exception when others then' in r.def) = 0
       or position('raise exception using errcode = sqlstate, message = sqlerrm' in r.def) = 0 then
      raise exception 'KG-T46: public.% geeft fouten door met DETAIL/HINT', r.proname;
    end if;
  end loop;
  perform pg_temp.ok('KG-T46');
end $$;
set local role authenticated;

-- ============================== KG-5D: realtime op de server (bouwplan stap 3) ==============================
-- KG-T47 Seintjes: na een wijziging komt er een bericht op household:<id> met alleen {t, id, v, op},
-- zonder inhoud of account-ID's. Luisteren mag alleen een actief lid van dat huishouden; zenden via de
-- client mag niemand; presence niet.
reset role;
delete from realtime.messages;   -- alleen binnen deze teruggedraaide transactie
set local role authenticated;
select set_config('test.e47', gen_random_uuid()::text, true);
select set_config('test.t47', gen_random_uuid()::text, true);
select pg_temp.als('sam');
select * from public.add_shopping_items(current_setting('test.hs')::uuid, array[gen_random_uuid()], array['RT-melk']);
select pg_temp.bewaar(current_setting('test.hs'), current_setting('test.e47'), null, '2026-11-02', '10:00', '11:00', 'private', 'RT-geheim', null, null, 'RT-plek-geheim', 'RT-notitie-geheim');
insert into public.tasks (id, household_id, title) values (current_setting('test.t47')::uuid, current_setting('test.hs')::uuid, 'RT-taak');
reset role;
do $$ declare m record; u record; t text; begin
  foreach t in array array['shopping_items', 'events', 'tasks'] loop
    if not exists (select 1 from realtime.messages where topic = private.household_topic(current_setting('test.hs')::uuid) and payload->>'t' = t) then raise exception 'KG-T47: geen seintje voor %', t; end if;
  end loop;
  for m in select * from realtime.messages loop
    if m.extension <> 'broadcast' or m.event <> 'wijziging' or not m.private or m.topic !~ '^household:' then raise exception 'KG-T47: onverwacht bericht % % %', m.extension, m.event, m.topic; end if;
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T47: seintje bevat meer dan t/id/v/op: %', m.payload; end if;
    if m.payload::text ~ '(geheim|RT-melk|RT-taak)' then raise exception 'KG-T47: seintje bevat inhoud'; end if;
    for u in select id from auth.users loop
      if m.payload::text like '%' || u.id::text || '%' then raise exception 'KG-T47: seintje bevat een account-ID'; end if;
    end loop;
  end loop;
  -- Een presence-bericht op het kanaal (alleen om te testen dat het beleid presence uitsluit).
  insert into realtime.messages (topic, extension, payload, event, private) values (private.household_topic(current_setting('test.hs')::uuid), 'presence', '{}', 'x', true);
  perform set_config('test.topic47', private.household_topic(current_setting('test.hs')::uuid), true);
end $$;
set local role authenticated;
do $$ declare hs text := current_setting('test.topic47'); begin
  perform pg_temp.als('noa');
  perform set_config('realtime.topic', hs, true);
  if pg_temp.aantal($q$ select 1 from realtime.messages where extension = 'broadcast' $q$) < 3 then raise exception 'KG-T47: lid kan het kanaal van het eigen huishouden niet lezen'; end if;
  if pg_temp.aantal($q$ select 1 from realtime.messages where extension = 'presence' $q$) <> 0 then raise exception 'KG-T47: presence toegestaan'; end if;
  if not pg_temp.faalt(format($q$ insert into realtime.messages (topic, extension, payload, event, private) values (%L, 'broadcast', '{"t":"x"}', 'wijziging', true) $q$, hs)) then raise exception 'KG-T47: lid kan zelf zenden op het huishoudkanaal'; end if;
  perform set_config('realtime.topic', 'household:' || upper(current_setting('test.hs')) || substr(hs, 47), true);
  if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T47: afwijkende kanaalnaam geeft toegang'; end if;
  perform set_config('realtime.topic', 'household:', true);
  if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T47: lege kanaalnaam geeft toegang'; end if;
  perform pg_temp.als('ravi');
  perform set_config('realtime.topic', hs, true);
  if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T47: buitenstaander luistert mee'; end if;
  perform pg_temp.als('jip');   -- gearchiveerd (KG-T39)
  if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T47: gearchiveerd lid luistert mee'; end if;
  perform set_config('realtime.topic', '', true);
  perform pg_temp.ok('KG-T47');
end $$;

-- KG-T48 Catalogus realtime: elke inhouds-, leden- en huishoudtabel zendt een seintje; de
-- seintjesfuncties noemen geen inhoudskolommen; alleen een leesbeleid op realtime.messages.
reset role;
do $$ declare t text; f text; def text; begin
  foreach t in array array['events', 'tasks', 'shopping_items', 'household_members', 'households'] loop
    if not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid
                   where g.tgrelid = ('public.' || t)::regclass and p.proname like 'ping%' and not g.tgisinternal) then
      raise exception 'KG-T48: public.% zendt geen seintje', t;
    end if;
  end loop;
  foreach f in array array['ping', 'ping_content', 'ping_members', 'ping_household'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def ~* '(\m(title|name|notes|location|preparation|user_id|display_name)\M|to_jsonb\(r\)|row_to_json)' then raise exception 'KG-T48: private.% zet mogelijk inhoud in een seintje', f; end if;
  end loop;
  if exists (select 1 from pg_policy where polrelid = 'realtime.messages'::regclass and polcmd <> 'r') then raise exception 'KG-T48: schrijfbeleid op realtime.messages'; end if;
  perform pg_temp.ok('KG-T48');
end $$;
set local role authenticated;

-- ============================== KG-5D herstelronde 1 (review van 3f3b7da) ==============================
-- KG-T49 (bevinding 2) Intrekken sluit het oude kanaal aan de serverkant. Het kanaal heet
-- household:<id>:<epoch>. Verliest een account zijn actieve lidmaatschap (archiveren, vertrekken,
-- account verwijderd), dan krijgt het huishouden een nieuw volgnummer: het ledenseintje over die
-- intrekking gaat nog naar het oude kanaal, alles daarna alleen naar het nieuwe. Het beleid laat alleen
-- een actief lid toe, en alleen op het actuele volgnummer. Een kind zonder account wisselt niets.
reset role;
select set_config('test.rt1', gen_random_uuid()::text, true);
select set_config('test.rt2', gen_random_uuid()::text, true);
select set_config('test.rt3', gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.rt1')::uuid, 'rt1@test.invalid'),
  (current_setting('test.rt2')::uuid, 'rt2@test.invalid'),
  (current_setting('test.rt3')::uuid, 'rt3@test.invalid');
set local role authenticated;
select pg_temp.als('sam');
select set_config('test.tok_rt1', public.create_invite(current_setting('test.hs')::uuid), true);
select set_config('test.tok_rt2', public.create_invite(current_setting('test.hs')::uuid), true);
select set_config('test.tok_rt3', public.create_invite(current_setting('test.hs')::uuid), true);
select pg_temp.als('rt1'); select public.accept_invite(current_setting('test.tok_rt1'), 'Rt1');
select set_config('test.m_rt1', (select member_id from public.my_memberships() where household_id = current_setting('test.hs')::uuid)::text, true);
select pg_temp.als('rt2'); select public.accept_invite(current_setting('test.tok_rt2'), 'Rt2');
select pg_temp.als('rt3'); select public.accept_invite(current_setting('test.tok_rt3'), 'Rt3');
reset role;
delete from realtime.messages;   -- alleen binnen deze teruggedraaide transactie
do $$ declare h uuid := current_setting('test.hs')::uuid; t0 text := private.household_topic(h); begin
  -- Het volgnummer is al eerder gewisseld (KG-T39 Jip gearchiveerd, KG-T42 Pim vertrokken).
  if t0 !~ '^household:[0-9a-f-]{36}:[1-9][0-9]*$' then raise exception 'KG-T49: kanaalnaam % zonder gewisseld volgnummer', t0; end if;
  perform set_config('test.t49a', t0, true);
end $$;
set local role authenticated;
do $$ declare h uuid := current_setting('test.hs')::uuid; t0 text := current_setting('test.t49a'); t1 text; begin
  -- De app vraagt de kanaalnaam op; alleen een actief lid krijgt hem.
  perform pg_temp.als('rt1');
  if public.household_channel(h) <> t0 then raise exception 'KG-T49: household_channel geeft niet de actuele naam'; end if;
  foreach t1 in array array['ravi', 'jip'] loop
    perform pg_temp.als(t1);
    if not pg_temp.faalt(format('select public.household_channel(%L)', h)) then raise exception 'KG-T49: % krijgt de kanaalnaam', t1; end if;
  end loop;
  -- Archiveren van Rt1 (account): nieuw volgnummer.
  perform pg_temp.als('sam');
  perform public.archive_member(h, current_setting('test.m_rt1')::uuid);
  t1 := public.household_channel(h);
  if t1 = t0 then raise exception 'KG-T49: archiveren wisselt het kanaal niet'; end if;
  -- Daarna wijzigt Sam inhoud: dat seintje mag alleen naar het nieuwe kanaal.
  perform public.add_shopping_items(h, array[gen_random_uuid()], array['RT49-na-intrekking']);
  perform set_config('test.t49b', t1, true);
  -- Een kind zonder account archiveren wisselt niets.
  perform public.archive_member(h, current_setting('test.m_mees')::uuid);
  if public.household_channel(h) <> t1 then raise exception 'KG-T49: archiveren van een kind zonder account wisselt het kanaal'; end if;
  -- Vertrekken (Rt2) wisselt het kanaal.
  perform pg_temp.als('rt2');
  perform public.leave_household(h);
  perform pg_temp.als('sam');
  if public.household_channel(h) = t1 then raise exception 'KG-T49: vertrekken wisselt het kanaal niet'; end if;
  perform set_config('test.t49c', public.household_channel(h), true);
end $$;
reset role;
do $$ declare h uuid := current_setting('test.hs')::uuid; t0 text := current_setting('test.t49a'); t1 text := current_setting('test.t49b'); m record; begin
  -- Op het oude kanaal: alleen wat vóór de wissel in die transactie gebeurde (het ledenseintje).
  if not exists (select 1 from realtime.messages where topic = t0 and payload->>'t' = 'household_members'
                 and payload->>'id' = current_setting('test.m_rt1')) then
    raise exception 'KG-T49: ledenseintje over de intrekking niet op het oude kanaal';
  end if;
  for m in select * from realtime.messages where topic = t0 loop
    if m.payload->>'t' <> 'household_members' then raise exception 'KG-T49: na intrekking nog % op het oude kanaal', m.payload->>'t'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where topic = t1 and payload->>'t' = 'shopping_items') then
    raise exception 'KG-T49: seintje na intrekking niet op het nieuwe kanaal';
  end if;
  -- Account verwijderd (lid nog actief): het kanaal wisselt.
  set constraints all immediate;
  delete from auth.users where id = current_setting('test.rt3')::uuid;
  if private.household_topic(h) = current_setting('test.t49c') then raise exception 'KG-T49: accountverwijdering wisselt het kanaal niet'; end if;
  perform set_config('test.t49d', private.household_topic(h), true);
  insert into realtime.messages (topic, extension, payload, event, private) values (t0, 'broadcast', '{}', 'x', true), (current_setting('test.t49d'), 'broadcast', '{}', 'x', true);
end $$;
set local role authenticated;
do $$ declare h text := current_setting('test.hs'); nu text := current_setting('test.t49d'); oud text := current_setting('test.t49a'); t text; begin
  -- Beleid: het actuele kanaal wel (actief lid), het oude volgnummer, de oude vorm en varianten niet.
  perform pg_temp.als('noa');
  perform set_config('realtime.topic', nu, true);
  if pg_temp.aantal('select 1 from realtime.messages') = 0 then raise exception 'KG-T49: lid kan het actuele kanaal niet lezen'; end if;
  foreach t in array array[oud, 'household:' || h, nu || '0', nu || ' ', replace(nu, ':', '::'), 'household:' || h || ':-1', 'household:' || h || ':01'] loop
    perform set_config('realtime.topic', t, true);
    if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T49: kanaal % geeft toegang', t; end if;
  end loop;
  -- Wie toegang verloor, komt op geen enkel kanaal van dit huishouden.
  foreach t in array array['rt1', 'rt2', 'jip', 'ravi'] loop
    perform pg_temp.als(t);
    perform set_config('realtime.topic', nu, true);
    if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T49: % luistert mee op het actuele kanaal', t; end if;
    perform set_config('realtime.topic', oud, true);
    if pg_temp.aantal('select 1 from realtime.messages') <> 0 then raise exception 'KG-T49: % luistert mee op het oude kanaal', t; end if;
  end loop;
  perform set_config('realtime.topic', '', true);
  perform pg_temp.ok('KG-T49');
end $$;

-- ============================== KG-5D herstelronde 3 (review van 89e58c5) ==============================
-- KG-T50 (fout 2) Een herhaalde boodschappenopdracht (zelfde opdracht-ID) heeft nooit een tweede
-- bijwerking: ze geeft de oorspronkelijke uitkomst terug, ook als iemand de boodschap intussen afvinkte.
-- Een bewust nieuwe opdracht (nieuwe ID) volgt wel de productregels (afgevinkt komt terug). Een ID van een
-- ander huishouden geeft een fout; het register is niet leesbaar via de API.
reset role;
select set_config('test.c50a', gen_random_uuid()::text, true);
select set_config('test.c50b', gen_random_uuid()::text, true);
select set_config('test.c50c', gen_random_uuid()::text, true);
select set_config('test.c50x', gen_random_uuid()::text, true);
select set_config('test.c50d', gen_random_uuid()::text, true);
insert into private.shopping_commands (id, household_id, item_id, outcome)
  values (current_setting('test.c50x')::uuid, current_setting('test.hr')::uuid, gen_random_uuid(), 'nieuw');
insert into public.shopping_items (id, household_id, name)
  values (current_setting('test.c50d')::uuid, current_setting('test.hs')::uuid, 'T50-oud');
set local role authenticated;
do $$ declare h uuid := current_setting('test.hs')::uuid; a uuid := current_setting('test.c50a')::uuid;
  b uuid := current_setting('test.c50b')::uuid; c uuid := current_setting('test.c50c')::uuid; uitkomst text;
  afgevinkt text := $q$ select 1 from public.shopping_items where name = 'T50-melk' and deleted_at is null and checked_at is not null $q$; begin
  perform pg_temp.als('noa');
  select outcome into uitkomst from public.add_shopping_items(h, array[a], array['T50-melk']);
  if uitkomst <> 'nieuw' then raise exception 'KG-T50: eerste opdracht gaf %', uitkomst; end if;
  -- Ander gezinslid vinkt af; daarna dezelfde opdracht opnieuw (antwoord was verloren).
  perform pg_temp.als('sam');
  if pg_temp.geraakt($q$ update public.shopping_items set checked_at = now() where name = 'T50-melk' $q$) <> 1 then raise exception 'KG-T50: afvinken lukt niet'; end if;
  perform pg_temp.als('noa');
  select outcome into uitkomst from public.add_shopping_items(h, array[a], array['T50-melk']);
  if uitkomst <> 'nieuw' then raise exception 'KG-T50: herhaalde opdracht gaf % in plaats van de oorspronkelijke uitkomst', uitkomst; end if;
  if pg_temp.aantal(afgevinkt) <> 1 then raise exception 'KG-T50: herhaalde opdracht opende een afgevinkte boodschap opnieuw'; end if;
  -- Bewust nieuw (nieuwe ID): afgevinkt komt terug, en herhalen daarvan opent hem niet nóg eens.
  select outcome into uitkomst from public.add_shopping_items(h, array[b], array['t50-MELK']);
  if uitkomst <> 'terug' or pg_temp.aantal(afgevinkt) <> 0 then raise exception 'KG-T50: bewust nieuwe opdracht gaf %', uitkomst; end if;
  perform pg_temp.als('sam');
  perform pg_temp.geraakt($q$ update public.shopping_items set checked_at = now() where name = 'T50-melk' $q$);
  perform pg_temp.als('noa');
  select outcome into uitkomst from public.add_shopping_items(h, array[b], array['t50-MELK']);
  if uitkomst <> 'terug' or pg_temp.aantal(afgevinkt) <> 1 then raise exception 'KG-T50: herhaling van "terug" had een bijwerking (%)', uitkomst; end if;
  -- "Staat er al": herhalen na afvinken heeft ook geen bijwerking.
  select outcome into uitkomst from public.add_shopping_items(h, array[c], array['T50-brood']);
  select outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T50-brood']);
  if uitkomst <> 'al_op_lijst' then raise exception 'KG-T50: bestaande boodschap gaf %', uitkomst; end if;
  -- Oude boodschap met dezelfde ID (van vóór het register): al verwerkt, geen bijwerking.
  select outcome into uitkomst from public.add_shopping_items(h, array[current_setting('test.c50d')::uuid], array['T50-oud']);
  if uitkomst <> 'al_verwerkt' then raise exception 'KG-T50: bestaande ID gaf %', uitkomst; end if;
  if pg_temp.aantal($q$ select 1 from public.shopping_items where name = 'T50-melk' $q$) <> 1 then raise exception 'KG-T50: dubbele boodschap'; end if;
  -- ID van een ander huishouden: fout, niets aangemaakt.
  if not pg_temp.faalt(format('select public.add_shopping_items(%L, array[%L]::uuid[], array[%L])', h, current_setting('test.c50x'), 'T50-vreemd')) then raise exception 'KG-T50: opdracht-ID van een ander huishouden geaccepteerd'; end if;
  if pg_temp.aantal($q$ select 1 from public.shopping_items where name = 'T50-vreemd' $q$) <> 0 then raise exception 'KG-T50: boodschap aangemaakt met een vreemde opdracht-ID'; end if;
  if not pg_temp.faalt('select 1 from private.shopping_commands') then raise exception 'KG-T50: register leesbaar via de API'; end if;
  perform pg_temp.ok('KG-T50');
end $$;

-- KG-T40 Catalogus inhoud: geen delete-recht, afspraken alleen via functies, view met security_invoker,
-- en elke inhoudsfunctie vergrendelt het huishouden vóór de lidmaatschapscontrole.
reset role;
do $$ declare r record; f text; def text; begin
  for r in select c.oid::regclass::text as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v')
             and (has_table_privilege('authenticated', c.oid, 'delete') or has_table_privilege('authenticated', c.oid, 'truncate')) loop
    raise exception 'KG-T40: authenticated mag verwijderen uit %', r.t;
  end loop;
  foreach f in array array['public.events', 'public.event_details', 'public.event_participants', 'public.event_exceptions', 'public.event_overview'] loop
    if has_table_privilege('authenticated', f, 'insert') or has_table_privilege('authenticated', f, 'update') then raise exception 'KG-T40: % schrijfbaar buiten de functies om', f; end if;
    if has_any_column_privilege('authenticated', f, 'insert') or has_any_column_privilege('authenticated', f, 'update') then raise exception 'KG-T40: kolommen van % schrijfbaar', f; end if;
  end loop;
  if not exists (select 1 from pg_class where oid = 'public.event_overview'::regclass and 'security_invoker=true' = any (reloptions)) then raise exception 'KG-T40: event_overview zonder security_invoker'; end if;
  foreach f in array array['save_event', 'lock_event', 'add_shopping_items', 'guard_content'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def is null or position('private.lock_household_shared(' in def) = 0 then raise exception 'KG-T40: private.% vergrendelt het huishouden niet', f; end if;
    if position('private.my_member_id(' in def) between 1 and position('private.lock_household_shared(' in def)
       or position('private.is_active_member(' in def) between 1 and position('private.lock_household_shared(' in def) then
      raise exception 'KG-T40: private.% controleert het lidmaatschap vóór de vergrendeling', f;
    end if;
  end loop;
  foreach f in array array['edit_occurrence', 'delete_occurrence', 'delete_event'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if position('private.lock_event(' in def) = 0 then raise exception 'KG-T40: private.% gebruikt lock_event niet', f; end if;
  end loop;
  perform pg_temp.ok('KG-T40');
end $$;

-- KG-T41 Verwijderen (AVG): bij het verwijderen van een account verdwijnen diens privé-afspraken echt;
-- gedeelde inhoud blijft bij het huishouden. Een verwijderd huishouden neemt alle inhoud mee.
set constraints all immediate;
do $$ declare h text := current_setting('test.hs'); t text; begin
  delete from auth.users where id = current_setting('test.noa')::uuid;
  if exists (select 1 from public.events where id = current_setting('test.e3')::uuid) or exists (select 1 from public.event_details where event_id = current_setting('test.e3')::uuid) then raise exception 'KG-T41: privé-afspraak van verwijderd account blijft'; end if;
  if not exists (select 1 from public.events where id = current_setting('test.e1')::uuid) or not exists (select 1 from public.tasks where id = current_setting('test.t1')::uuid) then raise exception 'KG-T41: gedeelde inhoud verdwenen'; end if;
  if not exists (select 1 from public.events where id = current_setting('test.e2')::uuid) then raise exception 'KG-T41: privé-afspraak van een ander verdwenen'; end if;
  perform pg_temp.als('sam');
  set local role authenticated;
  perform public.delete_household(h::uuid);
  reset role;
  foreach t in array array['events', 'event_details', 'event_participants', 'event_exceptions', 'tasks', 'shopping_items'] loop
    if pg_temp.aantal(format('select 1 from public.%I where household_id = %L', t, h)) <> 0 then raise exception 'KG-T41: % blijft na verwijderen huishouden', t; end if;
  end loop;
  if pg_temp.aantal(format('select 1 from public.events where household_id = %L', current_setting('test.hr'))) <> 1 then raise exception 'KG-T41: ander huishouden aangetast'; end if;
  perform pg_temp.ok('KG-T41');
end $$;
set constraints all deferred;

-- KG-T51 (architectuurcontrole K2) Catalogus: elke inhoudstabel die per huishouden wordt gelezen, heeft een
-- index die met household_id begint. De sync haalt per huishouden op; zonder zo'n index wordt dat een scan
-- over alle huishoudens. (event_details niet: die wordt alleen via event_id, de primaire sleutel, bereikt.)
do $$ declare r record; begin
  for r in
    select c.relname from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'household_id' and not a.attisdropped
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and c.relname in ('events', 'event_participants', 'event_exceptions', 'tasks', 'shopping_items')
      and not exists (select 1 from pg_index i where i.indrelid = c.oid and i.indkey[0] = a.attnum)
  loop
    raise exception 'KG-T51: public.% heeft geen index die met household_id begint', r.relname;
  end loop;
  perform pg_temp.ok('KG-T51');
end $$;

-- K3 (architectuurcontrole): archiveren met een bewaartermijn van 30 dagen (docs/thuisplanner-k3-archiveren.md).
-- Huishouden HA (Archief): Arno eigenaar, Bea en Cas leden met account. Bea heeft een privé-afspraak met
-- deelnemer, een privé-reeks met een uitzondering en een gedeelde afspraak; zij wordt gearchiveerd.
reset role;
select set_config('test.arno', gen_random_uuid()::text, true);
select set_config('test.bea',  gen_random_uuid()::text, true);
select set_config('test.cas',  gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.arno')::uuid, 'arno@test.invalid'),
  (current_setting('test.bea')::uuid,  'bea@test.invalid'),
  (current_setting('test.cas')::uuid,  'cas@test.invalid');
select set_config('test.pa1', gen_random_uuid()::text, true);   -- privé-afspraak van Bea, met deelnemer
select set_config('test.pa2', gen_random_uuid()::text, true);   -- gedeelde afspraak van Bea
select set_config('test.pa3', gen_random_uuid()::text, true);   -- privé-reeks van Bea, met een uitzondering
select set_config('test.pa4', gen_random_uuid()::text, true);   -- latere privé-afspraak van Bea (KG-T56)
set local role authenticated;
select pg_temp.als('arno');
select set_config('test.ha', public.create_household('Archief', 'Arno')::text, true);
select set_config('test.tok_bea', public.create_invite(current_setting('test.ha')::uuid), true);
select set_config('test.tok_cas', public.create_invite(current_setting('test.ha')::uuid), true);
select pg_temp.als('bea');
select public.accept_invite(current_setting('test.tok_bea'), 'Bea');
select set_config('test.m_bea', (select member_id from public.my_memberships() where household_id = current_setting('test.ha')::uuid)::text, true);
select pg_temp.als('cas');
select public.accept_invite(current_setting('test.tok_cas'), 'Cas');
select set_config('test.m_cas', (select member_id from public.my_memberships() where household_id = current_setting('test.ha')::uuid)::text, true);
select pg_temp.als('bea');
select pg_temp.bewaar(current_setting('test.ha'), current_setting('test.pa1'), null, '2026-10-20', '09:00', '10:00', 'private',
  'Bea-geheim', array[current_setting('test.m_bea')]::uuid[], null, 'Bea-plek-geheim');
select pg_temp.bewaar(current_setting('test.ha'), current_setting('test.pa2'), null, '2026-10-21', '19:00', '20:00', 'household',
  'Bea-gedeeld', array[current_setting('test.m_bea'), current_setting('test.m_cas')]::uuid[]);
select pg_temp.bewaar(current_setting('test.ha'), current_setting('test.pa3'), null, '2026-10-05', '08:00', '09:00', 'private',
  'Bea-reeks-geheim', null, 'weekly');
select public.delete_occurrence(current_setting('test.pa3')::uuid, '2026-10-12');

-- KG-T52 (K3) Archiveren wist niets, maar privé-afspraken van het gearchiveerde lid ziet niemand meer, ook niet
-- als "Bezet" (afspraak, overzicht, details, deelnemers, uitzonderingen). Gedeelde afspraken blijven zichtbaar en
-- door ieder actief lid te wijzigen.
do $$ declare ha text := current_setting('test.ha'); pa1 text := current_setting('test.pa1'); pa2 text := current_setting('test.pa2');
  pa3 text := current_setting('test.pa3'); u text; begin
  perform pg_temp.als('cas');
  if pg_temp.aantal(format('select 1 from public.event_overview where id in (%L, %L) and is_busy', pa1, pa3)) <> 2 then raise exception 'KG-T52: vooraf geen "Bezet"'; end if;
  perform pg_temp.als('arno');
  perform public.archive_member(ha::uuid, current_setting('test.m_bea')::uuid);
  foreach u in array array['cas', 'arno'] loop
    perform pg_temp.als(u);
    if pg_temp.aantal(format('select 1 from public.events where id in (%L, %L)', pa1, pa3)) <> 0 then raise exception 'KG-T52: % ziet privé-afspraken van een gearchiveerd lid', u; end if;
    if pg_temp.aantal(format('select 1 from public.event_overview where id in (%L, %L)', pa1, pa3)) <> 0 then raise exception 'KG-T52: % ziet ze in het overzicht', u; end if;
    if pg_temp.aantal(format('select 1 from public.event_details where event_id in (%L, %L)', pa1, pa3)) <> 0 then raise exception 'KG-T52: % ziet details', u; end if;
    if pg_temp.aantal(format('select 1 from public.event_participants where event_id = %L', pa1)) <> 0 then raise exception 'KG-T52: % ziet deelnemers van een verborgen afspraak', u; end if;
    if pg_temp.aantal(format('select 1 from public.event_exceptions where series_id = %L', pa3)) <> 0 then raise exception 'KG-T52: % ziet uitzonderingen van een verborgen reeks', u; end if;
    if pg_temp.aantal(format($q$ select 1 from public.event_overview where id = %L and title = 'Bea-gedeeld' and cardinality(participant_ids) = 2 $q$, pa2)) <> 1 then raise exception 'KG-T52: % ziet de gedeelde afspraak van Bea niet volledig', u; end if;
  end loop;
  perform pg_temp.als('cas');
  -- Wijzigen kan; een gearchiveerd lid kan (bestaande regel) geen deelnemer meer worden, dus Cas laat Bea weg.
  if pg_temp.bewaar(ha, pa2, 1, '2026-10-21', '19:30', '20:30', 'household', 'Bea-gedeeld', array[current_setting('test.m_cas')]::uuid[]) <> 2 then raise exception 'KG-T52: gedeelde afspraak van een gearchiveerd lid niet te wijzigen'; end if;
  -- Bewaard: alles staat er nog (gezien als postgres).
  reset role;
  if (select count(*) from public.events where id in (pa1::uuid, pa3::uuid)) <> 2 or (select count(*) from public.event_details where event_id = pa1::uuid) <> 1
     or (select count(*) from public.event_participants where event_id = pa1::uuid) <> 1 or (select count(*) from public.event_exceptions where series_id = pa3::uuid) <> 1 then
    raise exception 'KG-T52: archiveren wiste privé-gegevens';
  end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T52');
end $$;

-- KG-T53 (K3) Terughalen binnen de termijn: de privé-afspraken zijn direct weer van Bea (met details en de
-- uitzondering), de anderen zien weer "Bezet"; Bea komt terug als gewoon lid.
do $$ declare ha text := current_setting('test.ha'); pa1 text := current_setting('test.pa1'); pa3 text := current_setting('test.pa3'); r record; begin
  perform pg_temp.als('arno');
  perform public.restore_member(ha::uuid, current_setting('test.m_bea')::uuid);
  if pg_temp.aantal(format($q$ select 1 from public.household_members where id = %L and status = 'active' and role = 'member' and archived_at is null $q$, current_setting('test.m_bea'))) <> 1 then raise exception 'KG-T53: Bea niet als gewoon, actief lid terug'; end if;
  perform pg_temp.als('bea');
  select * into r from public.event_overview where id = pa1::uuid;
  if not found then raise exception 'KG-T53: Bea ziet haar privé-afspraak niet terug'; end if;
  if r.title is distinct from 'Bea-geheim' or r.location is distinct from 'Bea-plek-geheim' or r.is_busy then raise exception 'KG-T53: Bea krijgt haar privé-afspraak niet volledig terug'; end if;
  if pg_temp.aantal(format('select 1 from public.event_exceptions where series_id = %L', pa3)) <> 1 then raise exception 'KG-T53: uitzondering van de privé-reeks niet terug'; end if;
  perform pg_temp.als('cas');
  select * into r from public.event_overview where id = pa1::uuid;
  if not found then raise exception 'KG-T53: Cas ziet geen "Bezet" na het terughalen'; end if;
  if not r.is_busy or r.title is not null or r.location is not null then raise exception 'KG-T53: Cas ziet meer dan "Bezet"'; end if;
  if pg_temp.aantal(format('select 1 from public.event_participants where event_id = %L', pa1)) <> 1 then raise exception 'KG-T53: deelnemer niet terug'; end if;
  perform pg_temp.ok('KG-T53');
end $$;

-- KG-T54 (K3) Terughalen mag alleen een eigenaar of beheerder van dat huishouden, alleen voor een gearchiveerd
-- lid van dat huishouden. Een geweigerd herstel verandert niets.
do $$ declare ha text := current_setting('test.ha'); mb text := current_setting('test.m_bea'); begin
  perform pg_temp.als('arno');
  perform public.archive_member(ha::uuid, mb::uuid);
  perform pg_temp.als('cas');
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, mb)) is distinct from '42501' then raise exception 'KG-T54: gewoon lid haalt een lid terug'; end if;
  perform pg_temp.als('ravi');
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, mb)) is distinct from '42501' then raise exception 'KG-T54: buitenstaander haalt een lid terug'; end if;
  perform pg_temp.als('bea');
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, mb)) is distinct from '42501' then raise exception 'KG-T54: gearchiveerd lid haalt zichzelf terug'; end if;
  perform pg_temp.als('arno');
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, current_setting('test.m_cas'))) is distinct from '22023' then raise exception 'KG-T54: actief lid "teruggehaald"'; end if;
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, current_setting('test.m_ravi'))) is distinct from 'P0002' then raise exception 'KG-T54: lid van een ander huishouden teruggehaald'; end if;
  if pg_temp.fout(format('select public.restore_member(%L, %L)', current_setting('test.hr'), mb)) is distinct from '42501' then raise exception 'KG-T54: terughalen via een ander huishouden'; end if;
  if pg_temp.aantal(format($q$ select 1 from public.household_members where id = %L and status = 'archived' $q$, mb)) <> 1 then raise exception 'KG-T54: een geweigerd herstel veranderde de status'; end if;
  perform pg_temp.ok('KG-T54');
end $$;

-- KG-T55 (K3) Na de termijn (30 dagen) verwijdert de opruimfunctie de privé-afspraken van het gearchiveerde lid
-- definitief, met details, deelnemers en uitzonderingen. Binnen de termijn blijft alles. Gedeelde inhoud, het
-- profiel en andere huishoudens blijven. Een tweede keer opruimen verandert niets.
reset role;
do $$ declare mb uuid := current_setting('test.m_bea')::uuid; ha uuid := current_setting('test.ha')::uuid;
  pa1 uuid := current_setting('test.pa1')::uuid; pa2 uuid := current_setting('test.pa2')::uuid; pa3 uuid := current_setting('test.pa3')::uuid;
  elders bigint; n integer; begin
  if private.archive_retention() <> interval '30 days' then raise exception 'KG-T55: bewaartermijn is niet 30 dagen'; end if;
  elders := (select count(*) from public.events where visibility = 'private' and household_id <> ha);
  update public.household_members set archived_at = now() - interval '29 days' where id = mb;
  perform private.purge_archived_private();
  if (select count(*) from public.events where id in (pa1, pa3)) <> 2 or (select count(*) from public.event_details where event_id = pa1) <> 1 then raise exception 'KG-T55: binnen de termijn verwijderd'; end if;
  update public.household_members set archived_at = now() - interval '31 days' where id = mb;
  n := private.purge_archived_private();
  if n <> 2 then raise exception 'KG-T55: % afspraken opgeruimd in plaats van 2', n; end if;
  if exists (select 1 from public.events where id in (pa1, pa3)) or exists (select 1 from public.event_details where event_id in (pa1, pa3))
     or exists (select 1 from public.event_participants where event_id = pa1) or exists (select 1 from public.event_exceptions where series_id = pa3) then
    raise exception 'KG-T55: privé-gegevens blijven na de termijn';
  end if;
  if not exists (select 1 from public.events e join public.event_details d on d.event_id = e.id where e.id = pa2 and d.title = 'Bea-gedeeld')
     or (select count(*) from public.event_participants where event_id = pa2) <> 1 then raise exception 'KG-T55: gedeelde afspraak verdwenen of aangetast'; end if;
  if not exists (select 1 from public.household_members where id = mb and status = 'archived' and display_name = 'Bea') then raise exception 'KG-T55: profiel verdwenen of gewijzigd'; end if;
  if (select count(*) from public.events where visibility = 'private' and household_id <> ha) <> elders then raise exception 'KG-T55: privé-afspraken van een ander huishouden geraakt'; end if;
  if private.purge_archived_private() <> 0 then raise exception 'KG-T55: tweede keer opruimen verwijdert nog iets'; end if;
  perform pg_temp.ok('KG-T55');
end $$;

-- KG-T56 (K3) Terughalen na de termijn ruimt eerst op, ook als de dagelijkse opruiming nog niet draaide; terughalen
-- terwijl hetzelfde account al onder een ander profiel actief is, wordt geweigerd. Catalogus: de opruimfuncties zijn
-- niet via de API aan te roepen en opruimen vergrendelt per huishouden; waar pg_cron bestaat, staat de taak gepland.
set local role authenticated;
do $$ declare ha text := current_setting('test.ha'); mb text := current_setting('test.m_bea'); pa4 text := current_setting('test.pa4'); tok text; n bigint; begin
  perform pg_temp.als('arno');
  perform public.restore_member(ha::uuid, mb::uuid);   -- na de termijn: het profiel komt terug, de privé-afspraken zijn al weg
  perform pg_temp.als('bea');
  perform pg_temp.bewaar(ha, pa4, null, '2026-10-22', null, null, 'private', 'Bea-later-geheim', null);
  perform pg_temp.als('arno');
  perform public.archive_member(ha::uuid, mb::uuid);
  reset role;
  update public.household_members set archived_at = now() - interval '31 days' where id = mb::uuid;   -- opruiming draaide nog niet
  set local role authenticated;
  perform pg_temp.als('arno');
  perform public.restore_member(ha::uuid, mb::uuid);
  reset role;
  if exists (select 1 from public.events where id = pa4::uuid) then raise exception 'KG-T56: herstel na de termijn bracht verlopen privé-afspraken terug'; end if;
  set local role authenticated;
  -- Hetzelfde account intussen onder een ander profiel actief: geweigerd, met een eigen foutcode.
  perform pg_temp.als('arno');
  perform public.archive_member(ha::uuid, mb::uuid);
  tok := public.create_invite(ha::uuid);
  perform pg_temp.als('bea');
  perform public.accept_invite(tok, 'Bea opnieuw');
  perform pg_temp.als('arno');
  if pg_temp.fout(format('select public.restore_member(%L, %L)', ha, mb)) is distinct from '23505' then raise exception 'KG-T56: herstel met een al actief account niet geweigerd'; end if;
  reset role;
  if has_function_privilege('authenticated', 'private.purge_archived_private()', 'execute') or has_function_privilege('anon', 'private.purge_archived_private()', 'execute')
     or has_function_privilege('authenticated', 'private.purge_member_private(uuid, uuid)', 'execute') then raise exception 'KG-T56: opruimfunctie via de API aan te roepen'; end if;
  if position('private.lock_household(' in pg_get_functiondef('private.purge_archived_private()'::regprocedure)) = 0 then raise exception 'KG-T56: opruimen vergrendelt het huishouden niet'; end if;
  if to_regnamespace('cron') is not null then
    execute $q$ select count(*) from cron.job where jobname = 'thuisplanner-archief-opruimen' and command like '%private.purge_archived_private()%' $q$ into n;
    if n <> 1 then raise exception 'KG-T56: geplande opruiming ontbreekt'; end if;
  end if;
  perform pg_temp.ok('KG-T56');
end $$;

-- =============================================================================================
-- KG-5H deel 1b: uitnodigingen op e-mailadres (docs/thuisplanner-uitnodiging-email.md).
-- Huishouden HU (Van Dijk): Ida eigenaar, Hugo beheerder, Gijs gewoon lid. Huishouden HV (Smit): Olaf eigenaar.
-- Jan: bevestigd adres, nog geen huishouden. Nina: adres nog NIET bevestigd. Zoë: bevestigd, buitenstaander; zij
-- probeert andermans uitnodiging te gebruiken (doorgestuurde link, id, een vervalst adres in het token).
-- Elke aanroep die door een fout in de migratie kan mislukken, staat in een blok met de naam van het scenario.
-- =============================================================================================
reset role;
select set_config('test.ida',  gen_random_uuid()::text, true);
select set_config('test.hugo', gen_random_uuid()::text, true);
select set_config('test.gijs', gen_random_uuid()::text, true);
select set_config('test.olaf', gen_random_uuid()::text, true);
select set_config('test.jan',  gen_random_uuid()::text, true);
select set_config('test.nina', gen_random_uuid()::text, true);
select set_config('test.zoe',  gen_random_uuid()::text, true);
insert into auth.users (id, email, email_confirmed_at) values
  (current_setting('test.ida')::uuid,  'ida@test.invalid',  now()),
  (current_setting('test.hugo')::uuid, 'hugo@test.invalid', now()),
  (current_setting('test.gijs')::uuid, 'gijs@test.invalid', now()),
  (current_setting('test.olaf')::uuid, 'olaf@test.invalid', now()),
  (current_setting('test.jan')::uuid,  'jan@test.invalid',  now()),
  (current_setting('test.nina')::uuid, 'nina@test.invalid', null),
  (current_setting('test.zoe')::uuid,  'zoe@test.invalid',  now());
set local role authenticated;
select pg_temp.als('ida');
select set_config('test.hu', public.create_household('Van Dijk', 'Ida')::text, true);
select set_config('test.tok_gijs', public.create_invite(current_setting('test.hu')::uuid), true);
select set_config('test.tok_hugo', public.create_invite(current_setting('test.hu')::uuid, null, 'admin'), true);
select pg_temp.als('gijs'); select public.accept_invite(current_setting('test.tok_gijs'), 'Gijs');
select pg_temp.als('hugo'); select public.accept_invite(current_setting('test.tok_hugo'), 'Hugo');
select pg_temp.als('olaf');
select set_config('test.hv', public.create_household('Smit', 'Olaf')::text, true);
-- Een token met een vervalst, "geverifieerd" adres: de database mag daar nooit op vertrouwen.
create function pg_temp.als_vervalst(p_user text, p_email text) returns void language plpgsql as $$
begin
  perform pg_temp.sessie(current_setting('test.' || p_user)::uuid, current_setting('test.' || p_user)::uuid);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.' || p_user), 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1)), 'session_id', current_setting('test.' || p_user),
    'email', p_email, 'email_verified', true, 'user_metadata', json_build_object('email', p_email, 'email_verified', true))::text, true);
end $$;

-- KG-T57 Uitnodigen op adres: genormaliseerd opgeslagen. Het adres zien alleen eigenaar en beheerder; een gewoon lid,
-- de genodigde, een buitenstaander en anon niet. Of een adres een account heeft, maakt voor de uitkomst niets uit.
do $$ declare hu uuid := current_setting('test.hu')::uuid; begin
  perform pg_temp.als('ida');
  begin
    perform set_config('test.tok_jan', public.create_invite(hu, null, 'member', 7, '  Jan@Test.INVALID '), true);
    perform set_config('test.tok_nina', public.create_invite(hu, null, 'member', 7, 'nina@test.invalid'), true);
    perform set_config('test.tok_niemand', public.create_invite(hu, null, 'member', 7, 'bestaat-niet@test.invalid'), true);
  exception when others then raise exception 'KG-T57: uitnodigen op adres faalt (%)', sqlerrm;
  end;
  if current_setting('test.tok_jan') !~ '^[0-9a-f]{64}$' or current_setting('test.tok_niemand') !~ '^[0-9a-f]{64}$' then
    raise exception 'KG-T57: uitkomst verschilt tussen een adres met en zonder account'; end if;
  if (select array_agg(invited_email order by invited_email) from public.household_invites where household_id = hu and invited_email is not null)
     is distinct from array['bestaat-niet@test.invalid', 'jan@test.invalid', 'nina@test.invalid'] then
    raise exception 'KG-T57: adressen niet genormaliseerd of niet zichtbaar voor de eigenaar'; end if;
  perform pg_temp.als('hugo');
  if pg_temp.aantal('select invited_email from public.household_invites where invited_email is not null') <> 3 then raise exception 'KG-T57: beheerder ziet de adressen niet'; end if;
  perform pg_temp.ok('KG-T57');
end $$;
do $$ declare w text; begin
  foreach w in array array['gijs', 'jan', 'nina', 'zoe'] loop
    perform pg_temp.als(w);
    if pg_temp.aantal('select invited_email from public.household_invites') <> 0 then raise exception 'KG-T57: % ziet adressen van uitnodigingen', w; end if;
  end loop;
  perform pg_temp.als('gijs');
  if pg_temp.fout(format($q$ select public.create_invite(%L, null, 'member', 7, 'x@test.invalid') $q$, current_setting('test.hu'))) is distinct from '42501' then
    raise exception 'KG-T57: gewoon lid nodigt uit op adres'; end if;
  perform pg_temp.als('zoe');
  if pg_temp.fout(format($q$ select public.create_invite(%L, null, 'member', 7, 'x@test.invalid') $q$, current_setting('test.hu'))) is distinct from '42501' then
    raise exception 'KG-T57: buitenstaander nodigt uit op adres'; end if;
end $$;
reset role;
select set_config('test.inv_jan',  (select id::text from public.household_invites where invited_email = 'jan@test.invalid'), true);
select set_config('test.inv_nina', (select id::text from public.household_invites where invited_email = 'nina@test.invalid'), true);
do $$ begin
  if has_column_privilege('anon', 'public.household_invites', 'invited_email', 'select') then raise exception 'KG-T57: anon kan het adres lezen'; end if;
end $$;
set local role authenticated;

-- KG-T58 "Uitnodigingen voor jou" (my_invites): alleen met een bevestigd, gelijk adres uit auth.users. Niets voor een
-- onbevestigd adres, een ander account, een vervalst adres in het token, of anon. Geen adres, token of huishoud-id in
-- de uitvoer; wel huishouden, wie uitnodigde, rol en geldig tot.
do $$ declare r jsonb; w text; begin
  perform pg_temp.als('jan');
  if pg_temp.aantal('select * from public.my_invites()') <> 1 then raise exception 'KG-T58: Jan ziet zijn uitnodiging niet'; end if;
  select to_jsonb(m) into r from public.my_invites() m;
  if r->>'household_name' is distinct from 'Van Dijk' or r->>'invited_by' is distinct from 'Ida' or r->>'role' is distinct from 'member'
     or r->>'member_name' is not null or r->>'expires_at' is null or (r->>'id')::uuid is distinct from current_setting('test.inv_jan')::uuid then
    raise exception 'KG-T58: verkeerde gegevens in de lijst: %', r; end if;
  if r::text ~* '@|household_id|token|email' then raise exception 'KG-T58: adres, token of huishoud-id in de uitvoer: %', r; end if;
  perform pg_temp.als('nina');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T58: een onbevestigd adres ziet een uitnodiging'; end if;
  foreach w in array array['zoe', 'ida', 'hugo', 'gijs', 'olaf'] loop
    perform pg_temp.als(w);
    if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T58: % ziet andermans uitnodiging', w; end if;
  end loop;
  perform pg_temp.als_vervalst('zoe', 'jan@test.invalid');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T58: een adres uit het token geeft toegang tot de lijst'; end if;
  perform pg_temp.als_vervalst('nina', 'nina@test.invalid');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T58: "email_verified" in het token vervangt de bevestiging'; end if;
  perform pg_temp.ok('KG-T58');
end $$;
set local role anon;
do $$ begin
  if not pg_temp.faalt('select * from public.my_invites()') then raise exception 'KG-T58: anon roept my_invites aan'; end if;
  if not pg_temp.faalt(format($q$ select public.accept_invite_by_id(%L, 'Anon') $q$, current_setting('test.inv_jan'))) then raise exception 'KG-T58: anon accepteert via id'; end if;
  if not pg_temp.faalt(format($q$ select public.decline_invite(%L) $q$, current_setting('test.inv_jan'))) then raise exception 'KG-T58: anon weigert'; end if;
  if not pg_temp.faalt('select private.my_email()') then raise exception 'KG-T58: anon roept private.my_email aan'; end if;
end $$;
set local role authenticated;

-- KG-T59 Voorwaarde 1: een gekoppelde uitnodiging accepteert of weigert alleen het account met dat bevestigde adres,
-- via de link én via het id. Misbruik: een doorgestuurde link, het id, een vervalst adres in het token, een
-- onbevestigd account met het juiste adres, de eigenaar of beheerder zelf. Een geweigerde poging verandert niets en
-- verraadt het adres niet. Daarna lukt het Jan, en is het adres direct weg.
do $$ declare tok text := current_setting('test.tok_jan'); iid text := current_setting('test.inv_jan');
  hu uuid := current_setting('test.hu')::uuid; m text; w text; begin
  perform pg_temp.als('zoe');
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', tok, 'Zoë')) is distinct from 'TPU06' then raise exception 'KG-T59: doorgestuurde gekoppelde link werkt voor een ander account'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', iid, 'Zoë')) is distinct from 'TPU06' then raise exception 'KG-T59: ander account accepteert via het id'; end if;
  if pg_temp.fout(format('select public.decline_invite(%L)', iid)) is distinct from 'TPU01' then raise exception 'KG-T59: ander account weigert de uitnodiging'; end if;
  perform pg_temp.als_vervalst('zoe', 'jan@test.invalid');
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', tok, 'Zoë')) is distinct from 'TPU06' then raise exception 'KG-T59: een adres uit het token geeft toegang (link)'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', iid, 'Zoë')) is distinct from 'TPU06' then raise exception 'KG-T59: een adres uit het token geeft toegang (id)'; end if;
  if pg_temp.fout(format('select public.decline_invite(%L)', iid)) is distinct from 'TPU01' then raise exception 'KG-T59: een adres uit het token mag weigeren'; end if;
  perform pg_temp.als('nina');
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', current_setting('test.tok_nina'), 'Nina')) is distinct from 'TPU06' then raise exception 'KG-T59: onbevestigd adres accepteert via de link'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', current_setting('test.inv_nina'), 'Nina')) is distinct from 'TPU06' then raise exception 'KG-T59: onbevestigd adres accepteert via het id'; end if;
  if pg_temp.fout(format('select public.decline_invite(%L)', current_setting('test.inv_nina'))) is distinct from 'TPU01' then raise exception 'KG-T59: onbevestigd adres weigert'; end if;
  foreach w in array array['ida', 'hugo', 'gijs', 'olaf'] loop
    perform pg_temp.als(w);
    if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', iid, 'X')) is distinct from 'TPU06' then raise exception 'KG-T59: % accepteert andermans gekoppelde uitnodiging', w; end if;
    if pg_temp.fout(format('select public.decline_invite(%L)', iid)) is distinct from 'TPU01' then raise exception 'KG-T59: % weigert namens de genodigde', w; end if;
  end loop;
  -- De weigering noemt het adres niet, en geeft geen DETAIL of HINT.
  perform pg_temp.als('zoe');
  begin
    perform public.accept_invite(tok, 'Zoë');
    raise exception 'KG-T59: geen weigering';
  exception when sqlstate 'TPU06' then
    get stacked diagnostics m = message_text;
    if m ~* 'jan|@' then raise exception 'KG-T59: de weigering noemt het adres: %', m; end if;
  end;
  if pg_temp.detail(format('select public.accept_invite(%L, %L)', tok, 'Zoë')) <> '' then raise exception 'KG-T59: weigering met DETAIL of HINT'; end if;
  -- Niets veranderd: de uitnodiging staat open met het adres, en niemand is erbij gekomen.
  perform pg_temp.als('ida');
  if pg_temp.aantal(format($q$ select 1 from public.household_invites where id = %L and invited_email = 'jan@test.invalid'
       and accepted_at is null and revoked_at is null and declined_at is null $q$, iid)) <> 1 then raise exception 'KG-T59: een geweigerde poging veranderde de uitnodiging'; end if;
  if pg_temp.aantal(format('select 1 from public.household_members where household_id = %L', hu)) <> 3 then raise exception 'KG-T59: een geweigerde poging voegde een lid toe'; end if;
  -- Jan zelf, met de link: lukt.
  perform pg_temp.als('jan');
  begin
    if public.accept_invite(tok, 'Jan') is distinct from hu then raise exception 'KG-T59: Jan komt in een verkeerd huishouden'; end if;
  exception when others then raise exception 'KG-T59: Jan kan zijn eigen gekoppelde uitnodiging niet accepteren (%)', sqlerrm;
  end;
  perform pg_temp.als('ida');
  if pg_temp.aantal(format('select 1 from public.household_invites where id = %L and accepted_at is not null and invited_email is null', iid)) <> 1 then
    raise exception 'KG-T59: het adres blijft na accepteren'; end if;
  perform pg_temp.ok('KG-T59');
end $$;

-- KG-T60 Voorwaarde 2: wie al lid is van een huishouden, ziet en accepteert een nieuwe uitnodiging en is daarna lid van
-- beide. Meerdere uitnodigingen staan naast elkaar. Na het bevestigen van het adres verschijnen ze. Weigeren sluit de
-- uitnodiging, wist het adres direct, en de beheerder ziet "geweigerd".
do $$ declare hv uuid := current_setting('test.hv')::uuid; id_hv uuid; begin
  perform pg_temp.als('olaf');
  begin
    perform set_config('test.tok_jan_hv', public.create_invite(hv, null, 'admin', 7, 'jan@test.invalid'), true);
    perform set_config('test.tok_nina_hv', public.create_invite(hv, null, 'member', 7, 'NINA@test.invalid'), true);
  exception when others then raise exception 'KG-T60: uitnodigen faalt (%)', sqlerrm;
  end;
  perform pg_temp.als('jan');
  if pg_temp.aantal('select * from public.my_invites()') <> 1 then raise exception 'KG-T60: lid van een ander huishouden ziet de nieuwe uitnodiging niet'; end if;
  select m.id into id_hv from public.my_invites() m where m.household_name = 'Smit' and m.role = 'admin' and m.invited_by = 'Olaf';
  begin
    if public.accept_invite_by_id(id_hv, 'Jan') is distinct from hv then raise exception 'KG-T60: verkeerd huishouden'; end if;
  exception when others then raise exception 'KG-T60: accepteren uit de lijst faalt (%)', sqlerrm;
  end;
  if (select count(*) from public.my_memberships()) <> 2 then raise exception 'KG-T60: Jan is niet lid van beide huishoudens'; end if;
  if not exists (select 1 from public.my_memberships() where household_id = hv and role = 'admin') then raise exception 'KG-T60: rol uit de uitnodiging niet overgenomen'; end if;
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T60: een geaccepteerde uitnodiging blijft in de lijst'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', id_hv, 'Jan')) is distinct from 'TPU03' then raise exception 'KG-T60: tweede keer accepteren geeft niet "al gebruikt"'; end if;
  perform pg_temp.ok('KG-T60');
end $$;
reset role;
update auth.users set email_confirmed_at = now() where id = current_setting('test.nina')::uuid;
set local role authenticated;
do $$ declare hv uuid := current_setting('test.hv')::uuid; begin
  perform pg_temp.als('nina');
  if (select array_agg(household_name order by household_name) from public.my_invites()) is distinct from array['Smit', 'Van Dijk'] then
    raise exception 'KG-T60: Nina ziet na het bevestigen niet beide uitnodigingen'; end if;
  begin
    perform public.decline_invite((select m.id from public.my_invites() m where m.household_name = 'Smit'));
  exception when others then raise exception 'KG-T60: weigeren faalt (%)', sqlerrm;
  end;
  if (select array_agg(household_name) from public.my_invites()) is distinct from array['Van Dijk'] then raise exception 'KG-T60: een geweigerde uitnodiging blijft in de lijst'; end if;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', current_setting('test.tok_nina_hv'), 'Nina')) is distinct from 'TPU10' then raise exception 'KG-T60: een geweigerde link werkt nog'; end if;
  perform pg_temp.als('olaf');
  if pg_temp.aantal(format('select 1 from public.household_invites where household_id = %L and declined_at is not null and invited_email is null', hv)) <> 1 then
    raise exception 'KG-T60: weigeren wist het adres niet of de beheerder ziet het niet'; end if;
  -- Intrekken na weigeren verandert niets (de genodigde sloot hem al).
  perform public.revoke_invite((select id from public.household_invites where household_id = hv and declined_at is not null));
  if pg_temp.aantal(format('select 1 from public.household_invites where household_id = %L and declined_at is not null and revoked_at is null', hv)) <> 1 then
    raise exception 'KG-T60: intrekken overschreef "geweigerd"'; end if;
end $$;

-- KG-T61 Alleen open uitnodigingen: verlopen, ingetrokken (ook indirect, doordat de maker zijn rol kwijtraakt) en voor
-- een huishouden waar je al lid bent, staan niet in de lijst en geven bij accepteren hun eigen code. Opnieuw
-- uitnodigen op hetzelfde adres trekt de vorige in. Bij elke sluiting is het adres weg.
do $$ declare hu uuid := current_setting('test.hu')::uuid; z1 uuid; z2 uuid; z3 uuid; t1 text; t2 text; t3 text; m_hugo uuid; begin
  perform pg_temp.als('ida');
  begin
    t1 := public.create_invite(hu, null, 'member', 7, 'zoe@test.invalid');
  exception when others then raise exception 'KG-T61: uitnodigen faalt (%)', sqlerrm;
  end;
  z1 := (select id from public.household_invites where invited_email = 'zoe@test.invalid');
  reset role;
  update public.household_invites set created_at = now() - interval '9 days', expires_at = now() - interval '2 days' where id = z1;
  set local role authenticated;
  perform pg_temp.als('zoe');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T61: verlopen uitnodiging in de lijst'; end if;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', t1, 'Zoë')) is distinct from 'TPU02' then raise exception 'KG-T61: verlopen link geeft niet TPU02'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', z1, 'Zoë')) is distinct from 'TPU02' then raise exception 'KG-T61: verlopen id geeft niet TPU02'; end if;
  -- Opnieuw uitnodigen op hetzelfde adres (andere schrijfwijze): de vorige vervalt, met adres.
  perform pg_temp.als('ida');
  begin
    t2 := public.create_invite(hu, null, 'member', 7, 'ZOE@test.invalid');
  exception when others then raise exception 'KG-T61: opnieuw uitnodigen faalt (%)', sqlerrm;
  end;
  z2 := (select id from public.household_invites where invited_email = 'zoe@test.invalid');
  if z2 is null or z2 = z1 then raise exception 'KG-T61: nieuwe uitnodiging niet gevonden'; end if;
  if pg_temp.aantal(format('select 1 from public.household_invites where id = %L and revoked_at is not null and invited_email is null', z1)) <> 1 then
    raise exception 'KG-T61: opnieuw uitnodigen trekt de vorige niet in of laat het adres staan'; end if;
  perform pg_temp.als('zoe');
  if pg_temp.aantal('select * from public.my_invites()') <> 1 then raise exception 'KG-T61: de nieuwe uitnodiging staat niet in de lijst'; end if;
  -- Ingetrokken door de eigenaar.
  perform pg_temp.als('ida');
  perform public.revoke_invite(z2);
  if pg_temp.aantal(format('select 1 from public.household_invites where id = %L and invited_email is null', z2)) <> 1 then raise exception 'KG-T61: intrekken laat het adres staan'; end if;
  perform pg_temp.als('zoe');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T61: ingetrokken uitnodiging in de lijst'; end if;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', t2, 'Zoë')) is distinct from 'TPU04' then raise exception 'KG-T61: ingetrokken link geeft niet TPU04'; end if;
  -- Indirect: Hugo (beheerder) nodigt uit en verliest zijn beheerrol. De uitnodiging vervalt, met adres.
  perform pg_temp.als('hugo');
  begin
    t3 := public.create_invite(hu, null, 'member', 7, 'zoe@test.invalid');
  exception when others then raise exception 'KG-T61: beheerder nodigt uit, faalt (%)', sqlerrm;
  end;
  perform pg_temp.als('zoe');
  if (select invited_by from public.my_invites()) is distinct from 'Hugo' then raise exception 'KG-T61: lijst noemt niet wie uitnodigde'; end if;
  perform pg_temp.als('ida');
  z3 := (select id from public.household_invites where invited_email = 'zoe@test.invalid');
  m_hugo := (select id from public.household_members where household_id = hu and display_name = 'Hugo');
  if pg_temp.fout(format($q$ select public.set_member_role(%L, %L, 'member') $q$, hu, m_hugo)) is not null then
    raise exception 'KG-T61: rol wijzigen faalt als er een uitnodiging met adres open staat'; end if;
  if pg_temp.aantal(format('select 1 from public.household_invites where id = %L and revoked_at is not null and invited_email is null', z3)) <> 1 then
    raise exception 'KG-T61: uitnodiging van een maker zonder rol vervalt niet, of het adres blijft'; end if;
  perform pg_temp.als('zoe');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T61: uitnodiging van een maker zonder rol in de lijst'; end if;
  perform pg_temp.als('ida');
  perform public.set_member_role(hu, m_hugo, 'admin');
  -- Al lid: Jan opnieuw uitgenodigd in Van Dijk.
  begin
    perform set_config('test.tok_jan_weer', public.create_invite(hu, null, 'member', 7, 'jan@test.invalid'), true);
  exception when others then raise exception 'KG-T61: uitnodigen faalt (%)', sqlerrm;
  end;
  perform pg_temp.als('jan');
  if pg_temp.aantal('select * from public.my_invites()') <> 0 then raise exception 'KG-T61: uitnodiging voor een huishouden waar je al lid bent in de lijst'; end if;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', current_setting('test.tok_jan_weer'), 'Jan')) is distinct from 'TPU07' then raise exception 'KG-T61: al lid geeft niet TPU07'; end if;
  perform pg_temp.ok('KG-T61');
end $$;

-- KG-T62 Opruiming: de controle maakt een gesloten uitnodiging met adres onmogelijk (ook als de trigger zou
-- ontbreken); de dagelijkse opruiming wist alleen de adressen van verlopen uitnodigingen, onder vergrendeling, en is
-- idempotent; de geplande taak bestaat waar pg_cron er is.
reset role;
do $$ declare hu uuid := current_setting('test.hu')::uuid; oud uuid; vers uuid; n integer; job bigint; begin
  insert into public.household_invites (household_id, role, token_hash, created_by, created_at, expires_at, invited_email)
    values (hu, 'member', encode(extensions.digest('kg-t62-oud', 'sha256'), 'hex'), current_setting('test.ida')::uuid,
            now() - interval '9 days', now() - interval '2 days', 'oud@test.invalid') returning id into oud;
  insert into public.household_invites (household_id, role, token_hash, created_by, invited_email)
    values (hu, 'member', encode(extensions.digest('kg-t62-vers', 'sha256'), 'hex'), current_setting('test.ida')::uuid, 'vers@test.invalid')
    returning id into vers;
  alter table public.household_invites disable trigger household_invites_wipe_email;
  begin
    update public.household_invites set revoked_at = now() where id = vers;
    raise exception 'KG-T62: een gesloten uitnodiging met adres is mogelijk';
  exception when check_violation then null;
  end;
  begin
    insert into public.household_invites (household_id, role, token_hash, created_by, accepted_at, invited_email)
      values (hu, 'member', encode(extensions.digest('kg-t62-dicht', 'sha256'), 'hex'), current_setting('test.ida')::uuid, now(), 'dicht@test.invalid');
    raise exception 'KG-T62: een gesloten uitnodiging met adres is in te voegen';
  exception when check_violation then null;
  end;
  alter table public.household_invites enable trigger household_invites_wipe_email;
  begin
    update public.household_invites set invited_email = 'Groot@Test.invalid' where id = vers;
    raise exception 'KG-T62: een niet-genormaliseerd adres is op te slaan';
  exception when check_violation then null;
  end;
  n := private.purge_invite_emails();
  if n < 1 then raise exception 'KG-T62: de opruiming wiste niets'; end if;
  if (select invited_email from public.household_invites where id = oud) is not null then raise exception 'KG-T62: het adres van een verlopen uitnodiging blijft'; end if;
  if (select invited_email from public.household_invites where id = vers) is distinct from 'vers@test.invalid' then raise exception 'KG-T62: de opruiming wiste een open uitnodiging'; end if;
  if (select accepted_at is null and revoked_at is null and declined_at is null from public.household_invites where id = oud) is not true then
    raise exception 'KG-T62: de opruiming veranderde meer dan het adres'; end if;
  if private.purge_invite_emails() <> 0 then raise exception 'KG-T62: een tweede opruiming wist nog iets'; end if;
  if exists (select 1 from public.household_invites where invited_email is not null and (accepted_at is not null or revoked_at is not null
             or declined_at is not null or expires_at <= now())) then raise exception 'KG-T62: er staat nog een adres bij een gesloten of verlopen uitnodiging'; end if;
  if position('private.lock_household(' in pg_get_functiondef('private.purge_invite_emails()'::regprocedure)) = 0 then raise exception 'KG-T62: opruimen vergrendelt het huishouden niet'; end if;
  if to_regnamespace('cron') is not null then
    execute $q$ select count(*) from cron.job where jobname = 'thuisplanner-uitnodigingen-opschonen' and command = 'select private.purge_invite_emails()' and active $q$ into job;
    if job <> 1 then raise exception 'KG-T62: geplande opschoning ontbreekt'; end if;
  end if;
  delete from public.household_invites where id = vers;
  perform pg_temp.ok('KG-T62');
end $$;
set local role authenticated;

-- KG-T63 Grenzen: hoogstens 10 open uitnodigingen per huishouden (TPU08); een ongeldig adres geeft TPU09, vóór de
-- limiet; een leeg adres is een gewone uitnodiging; opnieuw uitnodigen op een adres dat al open staat, past binnen de
-- limiet omdat de vorige vervalt.
do $$ declare hu uuid := current_setting('test.hu')::uuid; open_ integer; t text; a text; leeg uuid; begin
  perform pg_temp.als('ida');
  begin
    t := public.create_invite(hu, null, 'member', 7, '   ');
  exception when others then raise exception 'KG-T63: leeg adres faalt (%)', sqlerrm;
  end;
  leeg := (select id from public.household_invites where household_id = hu and accepted_at is null and revoked_at is null
           and declined_at is null and invited_email is null order by created_at desc, id limit 1);
  begin
    perform public.create_invite(hu, null, 'member', 7, 'herhaal@test.invalid');
  exception when others then raise exception 'KG-T63: uitnodigen faalt (%)', sqlerrm;
  end;
  open_ := (select count(*) from public.household_invites where household_id = hu and accepted_at is null and revoked_at is null
            and declined_at is null and expires_at > now());
  while open_ < 10 loop
    if pg_temp.fout(format('select public.create_invite(%L)', hu)) is not null then raise exception 'KG-T63: uitnodiging % van 10 faalt', open_ + 1; end if;
    open_ := open_ + 1;
  end loop;
  if pg_temp.fout(format('select public.create_invite(%L)', hu)) is distinct from 'TPU08' then raise exception 'KG-T63: elfde open uitnodiging toegestaan'; end if;
  if pg_temp.fout(format($q$ select public.create_invite(%L, null, 'member', 7, 'nog-een@test.invalid') $q$, hu)) is distinct from 'TPU08' then raise exception 'KG-T63: elfde uitnodiging op adres toegestaan'; end if;
  if pg_temp.fout(format($q$ select public.create_invite(%L, null, 'member', 7, 'herhaal@test.invalid') $q$, hu)) is not null then raise exception 'KG-T63: opnieuw uitnodigen op een open adres valt buiten de limiet'; end if;
  foreach a in array array['geen-adres', 'a@b', 'a b@c.nl', 'a@@c.nl', repeat('a', 250) || '@c.nl'] loop
    if pg_temp.fout(format($q$ select public.create_invite(%L, null, 'member', 7, %L) $q$, hu, a)) is distinct from 'TPU09' then raise exception 'KG-T63: ongeldig adres "%" geaccepteerd', left(a, 20); end if;
  end loop;
  perform public.revoke_invite(leeg);
  if pg_temp.fout(format('select public.create_invite(%L)', hu)) is not null then raise exception 'KG-T63: na intrekken kan er niet weer één bij'; end if;
  perform pg_temp.ok('KG-T63');
end $$;

-- KG-T64 Voorwaarde 3: een uitnodiging zonder adres werkt ongewijzigd met de link, maar bestaat niet voor de lijst-route
-- (id) of voor weigeren. De link geeft stabiele codes. Catalogus: de hulpfuncties zijn niet via de API aan te roepen,
-- de nieuwe functies vergrendelen het huishouden en hebben een vast search_path.
do $$ declare t text; iid uuid; begin
  perform pg_temp.als('olaf');
  t := public.create_invite(current_setting('test.hv')::uuid);
  iid := (select id from public.household_invites where household_id = current_setting('test.hv')::uuid and accepted_at is null
          and revoked_at is null and declined_at is null and invited_email is null order by created_at desc, id limit 1);
  perform pg_temp.als('zoe');
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', iid, 'Zoë')) is distinct from 'TPU01' then raise exception 'KG-T64: een uitnodiging zonder adres is via het id te accepteren'; end if;
  if pg_temp.fout(format('select public.decline_invite(%L)', iid)) is distinct from 'TPU01' then raise exception 'KG-T64: een uitnodiging zonder adres is te weigeren'; end if;
  if pg_temp.fout(format('select public.accept_invite_by_id(%L, %L)', gen_random_uuid(), 'Zoë')) is distinct from 'TPU01' then raise exception 'KG-T64: onbekend id geeft niet TPU01'; end if;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', repeat('0', 64), 'Zoë')) is distinct from 'TPU01' then raise exception 'KG-T64: onbekende link geeft niet TPU01'; end if;
  if pg_temp.fout($q$ select public.accept_invite('niet-hex', 'Zoë') $q$) is distinct from 'TPU01' then raise exception 'KG-T64: misvormde link geeft niet TPU01'; end if;
  begin
    if public.accept_invite(t, 'Zoë') is distinct from current_setting('test.hv')::uuid then raise exception 'KG-T64: verkeerd huishouden'; end if;
  exception when others then raise exception 'KG-T64: een link zonder adres werkt niet meer (%)', sqlerrm;
  end;
  if pg_temp.fout(format('select public.accept_invite(%L, %L)', t, 'Zoë')) is distinct from 'TPU03' then raise exception 'KG-T64: gebruikte link geeft niet TPU03'; end if;
  perform pg_temp.ok('KG-T64');
end $$;
reset role;
do $$ declare f text; def text; r record; begin
  foreach f in array array['private.my_email()', 'private.clean_email(text)', 'private.invite_limit()', 'private.invite_wipe_email()',
    'private.invite_check_open(public.household_invites)', 'private.accept_invite_row(uuid, text, boolean)', 'private.purge_invite_emails()'] loop
    if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then raise exception 'KG-T64: % via de API aan te roepen', f; end if;
  end loop;
  foreach f in array array['create_invite', 'accept_invite', 'accept_invite_by_id', 'decline_invite', 'revoke_invite'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def is null or position('private.lock_household(' in def) = 0 then raise exception 'KG-T64: private.% vergrendelt het huishouden niet', f; end if;
  end loop;
  for r in select p.proname, p.proconfig from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname in
      ('my_email', 'clean_email', 'invite_limit', 'invite_wipe_email', 'invite_check_open', 'accept_invite_row', 'create_invite',
       'accept_invite_by_id', 'decline_invite', 'my_invites', 'purge_invite_emails') loop
    if r.proconfig is null or not ('search_path=""' = any (r.proconfig)) then raise exception 'KG-T64: private.% zonder vast search_path', r.proname; end if;
  end loop;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'create_invite') <> 1 then raise exception 'KG-T64: meer dan één create_invite in public'; end if;
  if not exists (select 1 from pg_trigger where tgname = 'household_invites_wipe_email' and tgrelid = 'public.household_invites'::regclass and tgenabled = 'O') then
    raise exception 'KG-T64: trigger household_invites_wipe_email ontbreekt of staat uit'; end if;
end $$;
set local role authenticated;

-- =============================================================================================
-- KG-5H deel 2: de toegangspoort (migratie 20261021120000). Ida (eigenaar van Van Dijk) logt in op verschillende
-- manieren. Alleen een code-sessie (amr 'otp') die nog bestaat, heeft toegang; buiten onderhoud.
-- =============================================================================================
create function pg_temp.ziet_iets() returns bigint language plpgsql as $$
begin
  return pg_temp.aantal('select id from public.households') + pg_temp.aantal('select id from public.household_members')
    + pg_temp.aantal('select id from public.household_invites') + pg_temp.aantal('select id from public.events')
    + pg_temp.aantal('select event_id from public.event_details') + pg_temp.aantal('select id from public.event_overview')
    + pg_temp.aantal('select id from public.tasks') + pg_temp.aantal('select id from public.shopping_items')
    + pg_temp.aantal('select user_id from public.profiles') + pg_temp.aantal('select * from public.my_memberships()')
    + pg_temp.aantal('select * from public.my_invites()');
end $$;
grant execute on function pg_temp.ziet_iets() to authenticated;
reset role;
insert into public.profiles (user_id, display_name) values (current_setting('test.ida')::uuid, 'Ida') on conflict do nothing;
select set_config('test.topic_hu', private.household_topic(current_setting('test.hu')::uuid), true);
set local role authenticated;

-- KG-T65 Een wachtwoordsessie (amr 'password') ziet en wijzigt niets: geen tabel, view, RPC of Realtime-kanaal. De
-- RPC's geven de stabiele code TPA01. Dezelfde gebruiker met een code-sessie ziet alles weer.
do $$ declare hu text := current_setting('test.hu'); wachtwoord jsonb := '[{"method": "password", "timestamp": 1}]'; begin
  perform pg_temp.als('ida');
  if pg_temp.ziet_iets() = 0 then raise exception 'KG-T65: Ida ziet met een code-sessie niets (testopzet)'; end if;
  perform pg_temp.als_met('ida', wachtwoord, current_setting('test.ida'));
  if public.mijn_toegang() is distinct from 'code-nodig' then raise exception 'KG-T65: mijn_toegang geeft geen code-nodig'; end if;
  if pg_temp.ziet_iets() <> 0 then raise exception 'KG-T65: een wachtwoordsessie ziet gegevens'; end if;
  if pg_temp.fout(format('select public.create_household(%L, %L)', 'Kaap', 'Kaap')) is distinct from 'TPA01' then raise exception 'KG-T65: wachtwoordsessie maakt een huishouden'; end if;
  if pg_temp.fout(format('select public.create_invite(%L)', hu)) is distinct from 'TPA01' then raise exception 'KG-T65: wachtwoordsessie nodigt uit'; end if;
  if pg_temp.fout(format('select public.add_member(%L, %L)', hu, 'Kaap')) is distinct from 'TPA01' then raise exception 'KG-T65: wachtwoordsessie voegt een lid toe'; end if;
  if pg_temp.fout(format('select public.leave_household(%L)', hu)) is distinct from 'TPA01' then raise exception 'KG-T65: wachtwoordsessie verlaat een huishouden'; end if;
  if pg_temp.fout(format('select * from public.add_shopping_items(%L, array[gen_random_uuid()], array[%L])', hu, 'Kaap')) is distinct from 'TPA01' then raise exception 'KG-T65: wachtwoordsessie voegt een boodschap toe'; end if;
  if pg_temp.geraakt(format($q$ update public.households set name = 'Gekaapt' where id = %L $q$, hu)) <> 0 then raise exception 'KG-T65: wachtwoordsessie wijzigt de huishoudnaam'; end if;
  if pg_temp.geraakt($q$ update public.profiles set display_name = 'Gekaapt' $q$) <> 0 then raise exception 'KG-T65: wachtwoordsessie wijzigt het profiel'; end if;
  if not pg_temp.faalt(format($q$ insert into public.profiles (user_id, display_name) values (%L, 'x') $q$, current_setting('test.ida'))) then raise exception 'KG-T65: wachtwoordsessie maakt een profiel'; end if;
  if private.may_listen(current_setting('test.topic_hu')) then raise exception 'KG-T65: wachtwoordsessie mag luisteren op het Realtime-kanaal'; end if;
  if pg_temp.fout(format('select public.household_channel(%L)', hu)) is null then raise exception 'KG-T65: wachtwoordsessie krijgt de kanaalnaam'; end if;
  perform pg_temp.als('ida');
  if pg_temp.ziet_iets() = 0 or public.mijn_toegang() <> 'ok' then raise exception 'KG-T65: na een code-sessie geen toegang meer'; end if;
  perform pg_temp.ok('KG-T65');
end $$;

-- KG-T66 Een sessie die niet (meer) bestaat (ingetrokken, of "uitloggen op alle toestellen") heeft direct geen toegang,
-- ook met een nog geldig toegangstoken: TPA02. Opnieuw inloggen (een nieuwe sessie) geeft weer toegang.
do $$ declare otp jsonb := '[{"method": "otp", "timestamp": 1}]'; begin
  perform pg_temp.als_met('ida', otp, gen_random_uuid()::text);
  if public.mijn_toegang() is distinct from 'sessie-ingetrokken' then raise exception 'KG-T66: een onbekende sessie wordt niet herkend'; end if;
  if pg_temp.ziet_iets() <> 0 then raise exception 'KG-T66: een onbekende sessie ziet gegevens'; end if;
  if pg_temp.fout(format('select public.create_invite(%L)', current_setting('test.hu'))) is distinct from 'TPA02' then raise exception 'KG-T66: een onbekende sessie geeft niet TPA02'; end if;
  perform pg_temp.als_met('ida', otp, 'geen-uuid');
  if pg_temp.ziet_iets() <> 0 then raise exception 'KG-T66: een misvormde session_id geeft toegang'; end if;
  perform pg_temp.als_met('ida', otp, null);
  if pg_temp.ziet_iets() <> 0 then raise exception 'KG-T66: een token zonder session_id geeft toegang'; end if;
  -- Ingetrokken: de sessie verdwijnt uit auth.sessions (zoals bij signOut global of de noodstop), het token niet.
  perform pg_temp.als('ida');
  reset role;
  delete from auth.sessions where id = current_setting('test.ida')::uuid;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.ida'), 'role', 'authenticated',
    'amr', otp, 'session_id', current_setting('test.ida'))::text, true);
  if pg_temp.ziet_iets() <> 0 then raise exception 'KG-T66: een ingetrokken sessie ziet nog gegevens'; end if;
  perform pg_temp.als('ida');
  if pg_temp.ziet_iets() = 0 then raise exception 'KG-T66: na opnieuw inloggen geen toegang'; end if;
  perform pg_temp.ok('KG-T66');
end $$;

-- KG-T67 Alleen 'otp' (eventueel met 'totp') telt. Geen amr, een amr met daarnaast een andere methode, een andere
-- methode (magiclink, oauth, anonymous, recovery) of een amr die geen lijst is: geen toegang (fail-closed).
do $$ declare s text := current_setting('test.ida'); a jsonb; begin
  foreach a in array array[null, '[]', '{"method": "otp"}', '[{"method": "otp"}, {"method": "password"}]', '[{"method": "magiclink"}]',
                           '[{"method": "oauth"}]', '[{"method": "anonymous"}]', '[{"method": "recovery"}]', '[{"methode": "otp"}]']::jsonb[] loop
    perform pg_temp.als_met('ida', a, s);
    if pg_temp.ziet_iets() <> 0 or public.mijn_toegang() = 'ok' then raise exception 'KG-T67: amr % geeft toegang', coalesce(a::text, 'ontbreekt'); end if;
  end loop;
  perform pg_temp.als_met('ida', '[{"method": "otp"}, {"method": "totp"}]', s);
  if public.mijn_toegang() <> 'ok' then raise exception 'KG-T67: otp met totp (MFA) wordt geweigerd'; end if;
  perform pg_temp.ok('KG-T67');
end $$;

-- KG-T68 Wachtwoordsessies alleen als de instelling aan staat (lokale ontwikkeling); standaard uit.
reset role;
do $$ declare s text := current_setting('test.ida'); begin
  if (select wachtwoordsessies_toegestaan or not sessiecontrole or onderhoud is not null or not codes_aan from private.instellingen) then
    raise exception 'KG-T68: de instellingen staan niet standaard veilig'; end if;
  if (select pg_get_expr(d.adbin, d.adrelid) from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
      where d.adrelid = 'private.instellingen'::regclass and a.attname = 'wachtwoordsessies_toegestaan') <> 'false' then
    raise exception 'KG-T68: wachtwoordsessies niet standaard uit'; end if;
  update private.instellingen set wachtwoordsessies_toegestaan = true;
  set local role authenticated;
  perform pg_temp.als_met('ida', '[{"method": "password"}]', s);
  if public.mijn_toegang() <> 'ok' then raise exception 'KG-T68: lokale wachtwoordmodus werkt niet'; end if;
  perform pg_temp.als_met('ida', '[{"method": "oauth"}]', s);
  if public.mijn_toegang() = 'ok' then raise exception 'KG-T68: de lokale modus laat ook andere methoden toe'; end if;
  reset role;
  update private.instellingen set wachtwoordsessies_toegestaan = false;
  set local role authenticated;
  perform pg_temp.als_met('ida', '[{"method": "password"}]', s);
  if public.mijn_toegang() = 'ok' then raise exception 'KG-T68: na uitzetten nog toegang met een wachtwoord'; end if;
  perform pg_temp.ok('KG-T68');
end $$;

-- KG-T69 Noodstop "onderhoud: dicht": niemand heeft toegang, ook niet met een geldige code-sessie (TPA03). Daarna weer.
reset role;
update private.instellingen set onderhoud = 'dicht';
set local role authenticated;
do $$ begin
  perform pg_temp.als('ida');
  if public.mijn_toegang() is distinct from 'onderhoud' or pg_temp.ziet_iets() <> 0 then raise exception 'KG-T69: onderhoud laat toegang toe'; end if;
  if pg_temp.fout(format('select public.create_invite(%L)', current_setting('test.hu'))) is distinct from 'TPA03' then raise exception 'KG-T69: onderhoud geeft niet TPA03'; end if;
end $$;
reset role;
update private.instellingen set onderhoud = null;
set local role authenticated;
do $$ begin
  perform pg_temp.als('ida');
  if pg_temp.ziet_iets() = 0 then raise exception 'KG-T69: na onderhoud geen toegang'; end if;
  perform pg_temp.ok('KG-T69');
end $$;

-- KG-T69 (vervolg, review stap 3a R1): de instellingenrij is niet te verwijderen of leeg te maken; en ontbreekt hij toch
-- (bijvoorbeeld na een fout bij een herstel), dan is de poort dicht: ook een wachtwoordsessie krijgt niets, en niemand
-- mag een huishouden maken. Eerder werden alle schakelaars dan NULL en sloegen de controles over (fail-open).
reset role;
do $$ begin
  if not pg_temp.faalt('delete from private.instellingen') then raise exception 'KG-T69: de instellingenrij is te verwijderen'; end if;
  if not pg_temp.faalt('truncate private.instellingen') then raise exception 'KG-T69: de instellingenrij is leeg te maken'; end if;
end $$;
create temp table kg_instellingen_bewaard as select * from private.instellingen;
set local session_replication_role = replica;
delete from private.instellingen;
set local session_replication_role = origin;
set local role authenticated;
do $$ declare wachtwoord jsonb := '[{"method": "password", "timestamp": 1}]'; begin
  perform pg_temp.als('ida');
  if public.mijn_toegang() is distinct from 'onderhoud' or pg_temp.ziet_iets() <> 0 then raise exception 'KG-T69: zonder instellingenrij is de poort open'; end if;
  perform pg_temp.als_met('ida', wachtwoord, current_setting('test.ida'));
  if public.mijn_toegang() is distinct from 'onderhoud' or pg_temp.ziet_iets() <> 0 then raise exception 'KG-T69: zonder instellingenrij krijgt een wachtwoordsessie toegang'; end if;
  if public.mag_huishouden_maken() then raise exception 'KG-T69: zonder instellingenrij mag iemand een huishouden maken'; end if;
end $$;
reset role;
insert into private.instellingen select * from kg_instellingen_bewaard;
drop table kg_instellingen_bewaard;
set local role authenticated;
do $$ begin
  perform pg_temp.als('ida');
  if public.mijn_toegang() is distinct from 'ok' then raise exception 'KG-T69: na het terugzetten van de instellingenrij geen toegang'; end if;
end $$;

-- KG-T70 Testpoort G1: met de poort dicht maakt alleen een tester een eigen huishouden (TPB01 voor anderen). Een
-- uitnodiging accepteren kan iedereen. Open: iedereen.
reset role;
select set_config('test.pia', gen_random_uuid()::text, true);
insert into auth.users (id, email, email_confirmed_at) values (current_setting('test.pia')::uuid, 'pia@test.invalid', now());
update private.instellingen set huishouden_open = false;
set local role authenticated;
do $$ declare t text; begin
  perform pg_temp.als('pia');
  if public.mag_huishouden_maken() then raise exception 'KG-T70: een niet-tester mag een huishouden maken'; end if;
  if pg_temp.fout($q$ select public.create_household('Pia', 'Pia') $q$) is distinct from 'TPB01' then raise exception 'KG-T70: een niet-tester maakt een huishouden'; end if;
  perform pg_temp.als('olaf');
  t := public.create_invite(current_setting('test.hv')::uuid, null, 'member', 7, 'pia@test.invalid');
  perform pg_temp.als('pia');
  begin
    perform public.accept_invite(t, 'Pia');
  exception when others then raise exception 'KG-T70: een niet-tester kan een uitnodiging niet accepteren (%)', sqlerrm;
  end;
end $$;
reset role;
insert into private.testers (email) values ('pia@test.invalid');
set local role authenticated;
do $$ begin
  perform pg_temp.als('pia');
  if not public.mag_huishouden_maken() then raise exception 'KG-T70: een tester mag geen huishouden maken'; end if;
  if pg_temp.fout($q$ select public.create_household('Pia eigen', 'Pia') $q$) is not null then raise exception 'KG-T70: een tester kan geen huishouden maken'; end if;
end $$;
reset role;
delete from private.testers where email = 'pia@test.invalid';
update private.instellingen set huishouden_open = true;
set local role authenticated;
do $$ begin
  perform pg_temp.als('pia');
  if not public.mag_huishouden_maken() then raise exception 'KG-T70: met de poort open mag het niet'; end if;
  perform pg_temp.ok('KG-T70');
end $$;

-- KG-T71 Catalogus: alleen de poort zelf leest de identiteit uit het token; geen policy doet dat; de instellingen en de
-- testerslijst zijn niet via de API te lezen of te wijzigen; Storage geeft geen toegang.
-- "Het token lezen" is elke aanroep van auth.uid/jwt/role/email (ook met aanhalingstekens of spaties) en elk gebruik van
-- request.jwt (current_setting('request.jwt.claims') of request.jwt.claim.*). Gezocht wordt in alle eigen schema's
-- (alles behalve de systeemschema's en die van Supabase), niet alleen in public en private.
reset role;
-- Eigen schema's: wat Thuisplanner zelf maakt. Ook een nieuw schema valt er automatisch onder.
create function pg_temp.eigen_schema(s name) returns boolean language sql immutable as $$
  select s !~ '^(pg_|_)' and s not in ('information_schema', 'auth', 'storage', 'realtime', 'graphql', 'graphql_public',
    'extensions', 'supabase_functions', 'supabase_migrations', 'vault', 'net', 'cron', 'pgbouncer', 'pgsodium', 'pgsodium_masks')
$$;
-- Leest deze tekst de identiteit uit het token?
create function pg_temp.leest_token(t text) returns boolean language sql immutable as $$
  select coalesce(t, '') ~* '"?\mauth"?\s*\.\s*"?(uid|jwt|role|email)"?\s*\(' or coalesce(t, '') ~* 'request\.jwt'
$$;
do $$ declare r record; begin
  for r in select n.nspname || '.' || p.proname as naam from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where pg_temp.eigen_schema(n.nspname) and pg_temp.leest_token(p.prosrc)
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')   -- niet van een extensie
             and not (n.nspname = 'private' and p.proname in ('toegang_status', 'uid', 'require_uid')) loop
    raise exception 'KG-T71: % leest het token buiten de poort', r.naam;
  end loop;
  for r in select schemaname || '.' || tablename || ' ' || policyname as naam from pg_policies
           where pg_temp.leest_token(coalesce(qual, '') || ' ' || coalesce(with_check, '')) loop
    raise exception 'KG-T71: policy % leest het token', r.naam;
  end loop;
  if has_table_privilege('authenticated', 'private.instellingen', 'select') or has_table_privilege('authenticated', 'private.instellingen', 'update')
     or has_table_privilege('authenticated', 'private.testers', 'select') or has_table_privilege('anon', 'private.testers', 'insert') then
    raise exception 'KG-T71: instellingen of testerslijst via de API bereikbaar'; end if;
  -- Storage: een vaste lijst (besluit 17). Precies de privé-bucket "documenten" met deze limieten, en precies de
  -- policies documenten_lezen en documenten_uploaden (KG-T92 toetst hun inhoud). Elke andere bucket of policy faalt.
  if to_regclass('storage.objects') is not null then
    for r in select schemaname || '.' || tablename || ' ' || policyname || ' ' || cmd as naam from pg_policies
             where schemaname = 'storage' and (schemaname, tablename, policyname, cmd) not in
               (('storage', 'objects', 'documenten_lezen', 'SELECT'), ('storage', 'objects', 'documenten_uploaden', 'INSERT')) loop
      raise exception 'KG-T71: onverwachte storage-policy %', r.naam;
    end loop;
    for r in select id from storage.buckets where id <> 'documenten' loop raise exception 'KG-T71: onverwachte bucket %', r.id; end loop;
    if not exists (select 1 from storage.buckets where id = 'documenten' and public = false and file_size_limit = 10485760
                   and allowed_mime_types::text[] @> array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
                   and allowed_mime_types::text[] <@ array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']) then
      raise exception 'KG-T71: de bucket documenten ontbreekt, is publiek of heeft andere limieten';
    end if;
  end if;
  perform pg_temp.ok('KG-T71');
end $$;
set local role authenticated;

-- KG-T72 K1 (eigen codelaag, migratie 20261022120000): de tabellen en de serverfuncties zijn niet via de API te bereiken
-- (alleen de service-rol, voor de Edge Functions); de vaste regel H >= U + M * D wordt in de database afgedwongen; een
-- ingelogd account trekt alleen de eigen toestellen in; waar pg_cron bestaat, staat de opruiming gepland.
reset role;
do $$ declare t text; f text; n bigint; begin
  foreach t in array array['private.k1_grenzen', 'private.k1_codes', 'private.k1_accounts', 'private.k1_toestellen'] loop
    if has_table_privilege('authenticated', t, 'select') or has_table_privilege('anon', t, 'select')
       or has_table_privilege('authenticated', t, 'update') or has_table_privilege('authenticated', t, 'insert') then
      raise exception 'KG-T72: % via de API bereikbaar', t; end if;
  end loop;
  foreach f in array array['public.k1_nieuwe_code(text, uuid, text, text, text)', 'public.k1_code_vervalt(uuid)',
    'public.k1_controleer(text, text, text, text, boolean)', 'public.k1_toestellen_intrekken(uuid)',
    'private.k1_nieuwe_code(text, uuid, text, text, text)', 'private.k1_controleer(text, text, text, text, boolean)', 'private.k1_opruimen()'] loop
    if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception 'KG-T72: % via de API aan te roepen', f; end if;
  end loop;
  if not pg_temp.faalt('update private.k1_grenzen set u_onbekend = 90') then raise exception 'KG-T72: de regel H >= U + M * D wordt niet afgedwongen'; end if;
  -- Twee accounts met elk een toestel; Ida trekt de hare in, die van Hugo blijft.
  insert into private.k1_toestellen (user_id, token_hmac) values (current_setting('test.ida')::uuid, repeat('a', 64)), (current_setting('test.hugo')::uuid, repeat('b', 64));
  set local role authenticated;
  perform pg_temp.als('ida');
  if public.mijn_toestellen_intrekken() <> 1 then raise exception 'KG-T72: eigen toestel niet ingetrokken'; end if;
  perform pg_temp.als_met('ida', '[{"method": "password"}]', current_setting('test.ida'));
  if pg_temp.fout('select public.mijn_toestellen_intrekken()') is distinct from 'TPA01' then raise exception 'KG-T72: een wachtwoordsessie trekt toestellen in'; end if;
  reset role;
  if (select count(*) from private.k1_toestellen where user_id = current_setting('test.hugo')::uuid and not ingetrokken) <> 1 then
    raise exception 'KG-T72: toestel van een ander account ingetrokken'; end if;
  if to_regnamespace('cron') is not null then
    execute $q$ select count(*) from cron.job where jobname = 'thuisplanner-codes-opruimen' and command = 'select private.k1_opruimen()' and active $q$ into n;
    if n <> 1 then raise exception 'KG-T72: geplande opruiming van codes ontbreekt'; end if;
  end if;
  perform pg_temp.ok('KG-T72');
end $$;

-- ============================== F8 Vakanties, V1.1 (docs/thuisplanner-vakanties.md §12.4) ==============================
-- Huishouden HV (Vakantie): Vera eigenaar, Wout lid met account, Pien kind zonder account, Xan lid met account dat
-- wordt gearchiveerd. Otto heeft een eigen huishouden HO (Overburen) en is voor HV een buitenstaander.
-- Vakanties: V1 Frankrijk (doel), V2 Texel (bron voor overnemen), V3 (wordt verwijderd), VO van Otto.
reset role;
select set_config('test.vera', gen_random_uuid()::text, true);
select set_config('test.wout', gen_random_uuid()::text, true);
select set_config('test.xan',  gen_random_uuid()::text, true);
select set_config('test.otto', gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.vera')::uuid, 'vera@test.invalid'),
  (current_setting('test.wout')::uuid, 'wout@test.invalid'),
  (current_setting('test.xan')::uuid,  'xan@test.invalid'),
  (current_setting('test.otto')::uuid, 'otto@test.invalid');
select set_config('test.v1', gen_random_uuid()::text, true);
select set_config('test.v2', gen_random_uuid()::text, true);
select set_config('test.v3', gen_random_uuid()::text, true);
select set_config('test.vo', gen_random_uuid()::text, true);
set local role authenticated;
select pg_temp.als('vera');
select set_config('test.hv', public.create_household('Vakantie', 'Vera')::text, true);
select set_config('test.m_vera', (select member_id from public.my_memberships() where household_id = current_setting('test.hv')::uuid)::text, true);
select set_config('test.m_pien', public.add_member(current_setting('test.hv')::uuid, 'Pien', 'child')::text, true);
select set_config('test.tok_wout', public.create_invite(current_setting('test.hv')::uuid), true);
select set_config('test.tok_xan', public.create_invite(current_setting('test.hv')::uuid), true);
select pg_temp.als('wout');
select public.accept_invite(current_setting('test.tok_wout'), 'Wout');
select set_config('test.m_wout', (select member_id from public.my_memberships() where household_id = current_setting('test.hv')::uuid)::text, true);
select pg_temp.als('xan');
select public.accept_invite(current_setting('test.tok_xan'), 'Xan');
select set_config('test.m_xan', (select member_id from public.my_memberships() where household_id = current_setting('test.hv')::uuid)::text, true);
select pg_temp.als('otto');
select set_config('test.ho', public.create_household('Overburen', 'Otto')::text, true);
select set_config('test.m_otto', (select member_id from public.my_memberships() where household_id = current_setting('test.ho')::uuid)::text, true);
insert into public.trips (id, household_id, name) values (current_setting('test.vo')::uuid, current_setting('test.ho')::uuid, 'Otto-reis');
select set_config('test.s_otto', (select r.id from public.add_shopping_items(current_setting('test.ho')::uuid, array[gen_random_uuid()], array['Otto-zonnebrand']) r)::text, true);
-- Bron Texel met een paklijst: Vera, Pien, Xan (wordt gearchiveerd), Gezamenlijk, en een verwijderd item.
select pg_temp.als('vera');
insert into public.trips (id, household_id, name, start_date, end_date) values
  (current_setting('test.v2')::uuid, current_setting('test.hv')::uuid, 'Texel', '2026-07-01', '2026-07-08');
insert into public.trip_packing_items (household_id, trip_id, member_id, name)
  select current_setting('test.hv')::uuid, current_setting('test.v2')::uuid, m, n from (values
    (current_setting('test.m_vera')::uuid, 'Zwembroek'), (current_setting('test.m_vera')::uuid, 'Sokken'),
    (current_setting('test.m_pien')::uuid, 'Knuffel'), (current_setting('test.m_pien')::uuid, 'Sokken'),
    (current_setting('test.m_xan')::uuid, 'Laptop'), (null::uuid, 'Zonnebrand'), (null::uuid, 'Paspoorten'),
    (current_setting('test.m_vera')::uuid, 'Weg')) b(m, n);
update public.trip_packing_items set deleted_at = now() where name = 'Weg';
select public.archive_member(current_setting('test.hv')::uuid, current_setting('test.m_xan')::uuid);

-- KG-T76 Vakanties: ieder lid maakt en wijzigt; geen datum, alleen een vertrekdatum of beide; nooit alleen een
-- einddatum of een einde vóór het vertrek; versie loopt op; echt verwijderen, vaste kolommen en eigen versies kunnen
-- niet; buitenstaander en gearchiveerd lid zien en schrijven niets.
do $$ declare h text := current_setting('test.hv'); v text := current_setting('test.v1'); begin
  perform pg_temp.als('vera');
  execute format($q$ insert into public.trips (id, household_id, name) values (%L, %L, 'Frankrijk') $q$, v, h);
  if pg_temp.geraakt(format($q$ update public.trips set start_date = '2027-07-12' where id = %L and version = 1 $q$, v)) <> 1 then raise exception 'KG-T76: alleen een vertrekdatum kan niet'; end if;
  if pg_temp.geraakt(format($q$ update public.trips set end_date = '2027-07-26' where id = %L and version = 2 $q$, v)) <> 1 then raise exception 'KG-T76: vertrek- en einddatum samen kan niet'; end if;
  if not pg_temp.faalt(format($q$ update public.trips set end_date = '2027-07-01' where id = %L $q$, v)) then raise exception 'KG-T76: einde vóór het vertrek toegestaan'; end if;
  if not pg_temp.faalt(format($q$ update public.trips set start_date = null where id = %L $q$, v)) then raise exception 'KG-T76: vertrekdatum weg terwijl de einddatum blijft'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name, end_date) values (%L, 'Alleen einde', '2027-01-01') $q$, h)) then raise exception 'KG-T76: alleen een einddatum toegestaan'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name) values (%L, '  ') $q$, h)) then raise exception 'KG-T76: vakantie zonder naam'; end if;
  if (select version from public.trips where id = v::uuid) <> 3 then raise exception 'KG-T76: versie niet verhoogd'; end if;
  if pg_temp.geraakt(format($q$ update public.trips set name = 'Oud' where id = %L and version = 1 $q$, v)) <> 0 then raise exception 'KG-T76: verouderde versie wijzigt toch'; end if;
  perform pg_temp.als('wout');
  if pg_temp.geraakt(format($q$ update public.trips set destination = 'Ardèche', notes = 'Camping' where id = %L and version = 3 $q$, v)) <> 1 then raise exception 'KG-T76: lid kan een vakantie niet wijzigen'; end if;
  if not pg_temp.faalt(format('delete from public.trips where id = %L', v)) then raise exception 'KG-T76: echt verwijderen via de API'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name, version) values (%L, 'X', 7) $q$, h)) then raise exception 'KG-T76: eigen versie zetten'; end if;
  if not pg_temp.faalt(format($q$ update public.trips set created_at = now() - interval '1 year' where id = %L $q$, v)) then raise exception 'KG-T76: aanmaakmoment te wijzigen'; end if;
  if not pg_temp.faalt(format($q$ update public.trips set household_id = %L where id = %L $q$, current_setting('test.ho'), v)) then raise exception 'KG-T76: vakantie naar een ander huishouden te verplaatsen'; end if;
  -- Zonder datum en met alleen een vertrekdatum bestaan naast elkaar.
  execute format($q$ insert into public.trips (id, household_id, name, start_date) values (%L, %L, 'Weekendje', '2027-03-05') $q$, current_setting('test.v3'), h);
  if pg_temp.geraakt(format('update public.trips set deleted_at = now() where id = %L', current_setting('test.v3'))) <> 1 then raise exception 'KG-T76: lid kan een vakantie niet verwijderen'; end if;
  if pg_temp.geraakt(format('update public.trips set deleted_at = null where id = %L', current_setting('test.v3'))) <> 1 then raise exception 'KG-T76: verwijderen niet ongedaan te maken'; end if;
  perform pg_temp.geraakt(format('update public.trips set deleted_at = now() where id = %L', current_setting('test.v3')));
  perform pg_temp.als('otto');
  if pg_temp.aantal(format('select 1 from public.trips where household_id = %L', h)) <> 0 then raise exception 'KG-T76: buitenstaander ziet vakanties'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name) values (%L, 'Inbraak') $q$, h)) then raise exception 'KG-T76: buitenstaander maakt een vakantie'; end if;
  if pg_temp.geraakt(format($q$ update public.trips set name = 'Overgenomen' where id = %L $q$, v)) <> 0 then raise exception 'KG-T76: buitenstaander wijzigt een vakantie'; end if;
  perform pg_temp.als('xan');
  if pg_temp.aantal('select 1 from public.trips') <> 0 then raise exception 'KG-T76: gearchiveerd lid ziet vakanties'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name) values (%L, 'Na archiveren') $q$, h)) then raise exception 'KG-T76: gearchiveerd lid maakt een vakantie'; end if;
  perform pg_temp.ok('KG-T76');
end $$;

-- KG-T77 Paklijst: per persoon of Gezamenlijk; dezelfde tekst hoogstens één keer per persoon (ongeacht hoofdletters
-- en spaties), wel bij een andere persoon; geen persoon of vakantie van buiten, geen gearchiveerd lid; ingepakt-door
-- alleen met een moment; de vakantie ligt vast. Ongedaan maken (U1): herstellen, verplaatsen of hernoemen naar een
-- item dat er intussen al staat, geeft 23505 en verandert niets.
do $$ declare h text := current_setting('test.hv'); v text := current_setting('test.v1');
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); p3 uuid := gen_random_uuid(); pv uuid := gen_random_uuid(); begin
  perform pg_temp.als('vera');
  execute format($q$ insert into public.trip_packing_items (id, household_id, trip_id, member_id, name) values (%L, %L, %L, %L, 'Sokken') $q$, p1, h, v, current_setting('test.m_pien'));
  if pg_temp.fout(format($q$ insert into public.trip_packing_items (household_id, trip_id, member_id, name) values (%L, %L, %L, '  sokken ') $q$, h, v, current_setting('test.m_pien'))) is distinct from '23505' then raise exception 'KG-T77: dubbel item bij dezelfde persoon'; end if;
  execute format($q$ insert into public.trip_packing_items (id, household_id, trip_id, member_id, name) values (%L, %L, %L, %L, 'Sokken') $q$, pv, h, v, current_setting('test.m_vera'));
  execute format($q$ insert into public.trip_packing_items (household_id, trip_id, name) values (%L, %L, 'Sokken') $q$, h, v);
  if pg_temp.fout(format($q$ insert into public.trip_packing_items (household_id, trip_id, name) values (%L, %L, 'SOKKEN') $q$, h, v)) is distinct from '23505' then raise exception 'KG-T77: dubbel item bij Gezamenlijk'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, member_id, name) values (%L, %L, %L, 'X') $q$, h, v, current_setting('test.m_otto'))) then raise exception 'KG-T77: persoon van een ander huishouden'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, name) values (%L, %L, 'X') $q$, h, current_setting('test.vo'))) then raise exception 'KG-T77: vakantie van een ander huishouden'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, member_id, name) values (%L, %L, %L, 'X') $q$, h, v, current_setting('test.m_xan'))) then raise exception 'KG-T77: gearchiveerd lid als persoon'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, name) values (%L, %L, repeat('x', 101)) $q$, h, v)) then raise exception 'KG-T77: te lange tekst'; end if;
  perform pg_temp.als('wout');
  if pg_temp.geraakt(format($q$ update public.trip_packing_items set packed_at = now(), packed_by_member_id = %L where id = %L and version = 1 $q$, current_setting('test.m_wout'), p1)) <> 1 then raise exception 'KG-T77: lid kan niet afvinken'; end if;
  if not pg_temp.faalt(format('update public.trip_packing_items set packed_at = null where id = %L', p1)) then raise exception 'KG-T77: ingepakt-door zonder moment'; end if;
  if pg_temp.geraakt(format('update public.trip_packing_items set packed_at = null, packed_by_member_id = null where id = %L and version = 2', p1)) <> 1 then raise exception 'KG-T77: vinkje niet weg te halen'; end if;
  if not pg_temp.faalt(format('update public.trip_packing_items set trip_id = %L where id = %L', current_setting('test.v2'), p1)) then raise exception 'KG-T77: vakantie van een item te wijzigen'; end if;
  if not pg_temp.faalt(format('delete from public.trip_packing_items where id = %L', p1)) then raise exception 'KG-T77: echt verwijderen via de API'; end if;
  -- U1: verwijderen, opnieuw invoeren, dan de verwijdering ongedaan maken.
  if pg_temp.geraakt(format('update public.trip_packing_items set deleted_at = now() where id = %L', p1)) <> 1 then raise exception 'KG-T77: lid kan niet verwijderen'; end if;
  execute format($q$ insert into public.trip_packing_items (id, household_id, trip_id, member_id, name) values (%L, %L, %L, %L, 'Sokken') $q$, p2, h, v, current_setting('test.m_pien'));
  if pg_temp.fout(format('update public.trip_packing_items set deleted_at = null where id = %L', p1)) is distinct from '23505' then raise exception 'KG-T77: herstellen naast een nieuw gelijk item gaf geen 23505'; end if;
  if pg_temp.aantal(format($q$ select 1 from public.trip_packing_items where trip_id = %L and member_id = %L and name_key = 'sokken' and deleted_at is null $q$, v, current_setting('test.m_pien'))) <> 1 then raise exception 'KG-T77: herstellen maakte een dubbel item'; end if;
  -- U1 ook bij verplaatsen en hernoemen.
  execute format($q$ insert into public.trip_packing_items (id, household_id, trip_id, member_id, name) values (%L, %L, %L, %L, 'Shirts') $q$, p3, h, v, current_setting('test.m_pien'));
  if pg_temp.fout(format('update public.trip_packing_items set member_id = %L where id = %L', current_setting('test.m_pien'), pv)) is distinct from '23505' then raise exception 'KG-T77: verplaatsen naar een persoon met hetzelfde item gaf geen 23505'; end if;
  if pg_temp.fout(format($q$ update public.trip_packing_items set name = 'sokken' where id = %L $q$, p3)) is distinct from '23505' then raise exception 'KG-T77: hernoemen naar een bestaand item gaf geen 23505'; end if;
  if (select name from public.trip_packing_items where id = p3) <> 'Shirts' or (select member_id from public.trip_packing_items where id = pv)::text <> current_setting('test.m_vera') then raise exception 'KG-T77: geweigerde wijziging toch doorgevoerd'; end if;
  perform pg_temp.als('otto');
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where household_id = %L', h)) <> 0 then raise exception 'KG-T77: buitenstaander ziet de paklijst'; end if;
  if pg_temp.geraakt(format($q$ update public.trip_packing_items set name = 'X' where trip_id = %L $q$, v)) <> 0 then raise exception 'KG-T77: buitenstaander wijzigt de paklijst'; end if;
  perform pg_temp.als('xan');
  if pg_temp.aantal('select 1 from public.trip_packing_items') <> 0 then raise exception 'KG-T77: gearchiveerd lid ziet de paklijst'; end if;
  perform set_config('test.pk_sokken', p2::text, true);
  perform set_config('test.pk_shirts', p3::text, true);
  perform pg_temp.ok('KG-T77');
end $$;

-- KG-T78 Koppelingen vakantie–boodschap: hoogstens één actuele koppeling per vakantie en boodschap; settled_at is niet
-- door de client te schrijven; vakantie en boodschap liggen vast en komen uit hetzelfde huishouden; ontkoppelen en
-- opnieuw koppelen; een ontkoppeling herstellen naast een nieuwe koppeling geeft 23505 (U1).
do $$ declare h text := current_setting('test.hv'); v text := current_setting('test.v1'); s uuid; l uuid := gen_random_uuid(); begin
  perform pg_temp.als('vera');
  select r.id into s from public.add_shopping_items(h::uuid, array[gen_random_uuid()], array['T78-zonnebrand']) r;
  execute format('insert into public.trip_shopping_links (id, household_id, trip_id, shopping_item_id) values (%L, %L, %L, %L)', l, h, v, s);
  if pg_temp.fout(format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id) values (%L, %L, %L)', h, v, s)) is distinct from '23505' then raise exception 'KG-T78: twee actuele koppelingen'; end if;
  if not pg_temp.faalt(format('update public.trip_shopping_links set settled_at = now() where id = %L', l)) then raise exception 'KG-T78: settled_at door de client te zetten'; end if;
  if not pg_temp.faalt(format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id, settled_at) values (%L, %L, %L, now())', h, current_setting('test.v2'), s)) then raise exception 'KG-T78: settled_at bij invoegen te zetten'; end if;
  if not pg_temp.faalt(format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id) values (%L, %L, %L)', h, current_setting('test.vo'), s)) then raise exception 'KG-T78: vakantie van een ander huishouden'; end if;
  if not pg_temp.faalt(format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id) values (%L, %L, %L)', h, v, current_setting('test.s_otto'))) then raise exception 'KG-T78: boodschap van een ander huishouden'; end if;
  if not pg_temp.faalt(format('update public.trip_shopping_links set trip_id = %L where id = %L', current_setting('test.v2'), l)) then raise exception 'KG-T78: vakantie van een koppeling te wijzigen'; end if;
  if not pg_temp.faalt(format('delete from public.trip_shopping_links where id = %L', l)) then raise exception 'KG-T78: echt verwijderen via de API'; end if;
  perform pg_temp.als('wout');
  if pg_temp.geraakt(format('update public.trip_shopping_links set deleted_at = now() where id = %L and version = 1', l)) <> 1 then raise exception 'KG-T78: lid kan niet ontkoppelen'; end if;
  execute format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id) values (%L, %L, %L)', h, v, s);
  if pg_temp.fout(format('update public.trip_shopping_links set deleted_at = null where id = %L', l)) is distinct from '23505' then raise exception 'KG-T78: oude koppeling herstellen naast een nieuwe gaf geen 23505'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_shopping_links where shopping_item_id = %L and deleted_at is null', s)) <> 1 then raise exception 'KG-T78: verkeerd aantal koppelingen'; end if;
  perform pg_temp.als('otto');
  if pg_temp.aantal(format('select 1 from public.trip_shopping_links where household_id = %L', h)) <> 0 then raise exception 'KG-T78: buitenstaander ziet koppelingen'; end if;
  if not pg_temp.faalt(format('insert into public.trip_shopping_links (household_id, trip_id, shopping_item_id) values (%L, %L, %L)', h, v, s)) then raise exception 'KG-T78: buitenstaander koppelt'; end if;
  perform pg_temp.als('xan');
  if pg_temp.aantal('select 1 from public.trip_shopping_links') <> 0 then raise exception 'KG-T78: gearchiveerd lid ziet koppelingen'; end if;
  perform pg_temp.ok('KG-T78');
end $$;

-- KG-T79 Voorbereidingen: een gewone taak met trip_id; koppelen, loskoppelen (versie loopt op); geen vakantie van een
-- ander huishouden; een verwijderde vakantie laat de taak staan.
do $$ declare h text := current_setting('test.hv'); v text := current_setting('test.v1'); t uuid := gen_random_uuid(); begin
  perform pg_temp.als('wout');
  execute format($q$ insert into public.tasks (id, household_id, title, trip_id) values (%L, %L, 'Vignet regelen', %L) $q$, t, h, v);
  if pg_temp.aantal(format('select 1 from public.tasks where trip_id = %L', v)) <> 1 then raise exception 'KG-T79: taak niet aan de vakantie gekoppeld'; end if;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title, trip_id) values (%L, 'X', %L) $q$, h, current_setting('test.vo'))) then raise exception 'KG-T79: vakantie van een ander huishouden'; end if;
  if pg_temp.geraakt(format('update public.tasks set trip_id = null where id = %L and version = 1', t)) <> 1 then raise exception 'KG-T79: loskoppelen lukt niet'; end if;
  if pg_temp.geraakt(format('update public.tasks set trip_id = %L where id = %L and version = 2', v, t)) <> 1 then raise exception 'KG-T79: koppelen lukt niet'; end if;
  if (select version from public.tasks where id = t) <> 3 then raise exception 'KG-T79: versie niet verhoogd'; end if;
  perform pg_temp.als('otto');
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title, trip_id) values (%L, 'X', %L) $q$, current_setting('test.ho'), v)) then raise exception 'KG-T79: buitenstaander koppelt aan een vreemde vakantie'; end if;
  perform pg_temp.als('vera');
  execute format($q$ insert into public.tasks (household_id, title, trip_id) values (%L, 'Weekendtas', %L) $q$, h, current_setting('test.v3'));
  if pg_temp.aantal(format($q$ select 1 from public.tasks where title = 'Weekendtas' and trip_id = %L and deleted_at is null $q$, current_setting('test.v3'))) <> 1 then raise exception 'KG-T79: taak bij een verwijderde vakantie verdwenen'; end if;
  perform pg_temp.ok('KG-T79');
end $$;

-- KG-T80 Boodschappen toevoegen met een vakantie: koppeling bij nieuw, al op de lijst en terug; een herhaalde
-- opdracht heeft geen tweede bijwerking; "terug" sluit oude koppelingen af (geen oude koppeling als actueel), ook
-- zonder vakantie; een vinkje als correctie weghalen laat de koppeling actueel; een vreemde of verwijderde vakantie
-- geeft een fout zonder bijwerking.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid; v2 uuid := current_setting('test.v2')::uuid;
  c1 uuid := gen_random_uuid(); c5 uuid := gen_random_uuid(); item uuid; item2 uuid; uitkomst text;
  actueel text := 'select 1 from public.trip_shopping_links where shopping_item_id = %L and deleted_at is null and settled_at is null';
  afgehandeld text := 'select 1 from public.trip_shopping_links where shopping_item_id = %L and deleted_at is null and settled_at is not null'; begin
  perform pg_temp.als('vera');
  select r.id, r.outcome into item, uitkomst from public.add_shopping_items(h, array[c1], array['T80-reispil'], v1) r;
  if uitkomst <> 'nieuw' or pg_temp.aantal(format(actueel, item)) <> 1 then raise exception 'KG-T80: nieuwe boodschap niet gekoppeld (%)', uitkomst; end if;
  select r.outcome into uitkomst from public.add_shopping_items(h, array[c1], array['T80-reispil'], v1) r;
  if uitkomst <> 'nieuw' or pg_temp.aantal(format('select 1 from public.trip_shopping_links where shopping_item_id = %L', item)) <> 1 then raise exception 'KG-T80: herhaalde opdracht had een tweede bijwerking'; end if;
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['t80-REISPIL'], v2) r;
  if uitkomst <> 'al_op_lijst' or pg_temp.aantal(format(actueel, item)) <> 2 then raise exception 'KG-T80: bestaande boodschap niet aan de tweede vakantie gekoppeld'; end if;
  if pg_temp.aantal($q$ select 1 from public.shopping_items where name_key = 't80-reispil' and deleted_at is null $q$) <> 1 then raise exception 'KG-T80: boodschap verdubbeld'; end if;
  -- Gekocht, en later gewoon (zonder vakantie) weer op de lijst gezet: de oude koppelingen zijn afgehandeld.
  perform pg_temp.als('wout');
  perform pg_temp.geraakt(format('update public.shopping_items set checked_at = now() where id = %L', item));
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T80-reispil']) r;
  if uitkomst <> 'terug' then raise exception 'KG-T80: verwacht terug, kreeg %', uitkomst; end if;
  if pg_temp.aantal(format(actueel, item)) <> 0 or pg_temp.aantal(format(afgehandeld, item)) <> 2 then raise exception 'KG-T80: oude koppeling blijft actueel na hergebruik'; end if;
  -- Teruggezet vanuit een vakantie: alleen die vakantie krijgt een nieuwe, actuele koppeling; herhalen verandert niets.
  perform pg_temp.geraakt(format('update public.shopping_items set checked_at = now() where id = %L', item));
  select r.outcome into uitkomst from public.add_shopping_items(h, array[c5], array['T80-reispil'], v1) r;
  if uitkomst <> 'terug' or pg_temp.aantal(format(actueel || ' and trip_id = %L', item, v1)) <> 1 or pg_temp.aantal(format(actueel, item)) <> 1 then raise exception 'KG-T80: terugzetten vanuit een vakantie gaf geen nieuwe actuele koppeling'; end if;
  select r.outcome into uitkomst from public.add_shopping_items(h, array[c5], array['T80-reispil'], v1) r;
  if pg_temp.aantal(format(actueel, item)) <> 1 or pg_temp.aantal(format(afgehandeld, item)) <> 2 then raise exception 'KG-T80: herhaling van terug veranderde de koppelingen'; end if;
  -- Een vinkje per ongeluk zetten en weer weghalen is geen hergebruik.
  select r.id into item2 from public.add_shopping_items(h, array[gen_random_uuid()], array['T80-handdoek'], v1) r;
  perform pg_temp.geraakt(format('update public.shopping_items set checked_at = now() where id = %L', item2));
  perform pg_temp.geraakt(format('update public.shopping_items set checked_at = null where id = %L', item2));
  if pg_temp.aantal(format(actueel, item2)) <> 1 then raise exception 'KG-T80: correctie van een vinkje sloot de koppeling af'; end if;
  -- Zonder vakantie: geen koppeling.
  select r.id into item2 from public.add_shopping_items(h, array[gen_random_uuid()], array['T80-los']) r;
  if pg_temp.aantal(format('select 1 from public.trip_shopping_links where shopping_item_id = %L', item2)) <> 0 then raise exception 'KG-T80: koppeling zonder vakantie'; end if;
  -- Vreemde of verwijderde vakantie: fout, niets aangemaakt.
  if pg_temp.fout(format($q$ select public.add_shopping_items(%L, array[gen_random_uuid()], array['T80-vreemd'], %L) $q$, h, current_setting('test.vo'))) is distinct from 'P0002' then raise exception 'KG-T80: vakantie van een ander huishouden geaccepteerd'; end if;
  if pg_temp.fout(format($q$ select public.add_shopping_items(%L, array[gen_random_uuid()], array['T80-vreemd'], %L) $q$, h, current_setting('test.v3'))) is distinct from 'P0002' then raise exception 'KG-T80: verwijderde vakantie geaccepteerd'; end if;
  if pg_temp.aantal($q$ select 1 from public.shopping_items where name = 'T80-vreemd' $q$) <> 0 then raise exception 'KG-T80: boodschap aangemaakt bij een fout'; end if;
  perform pg_temp.ok('KG-T80');
end $$;

-- KG-T81 Overnemen: aanvullend (bestaande items blijven en worden overgeslagen), niet afgevinkt, zonder verwijderde
-- bron-items en zonder niet-actieve leden; voor iedereen, één persoon of Gezamenlijk. Herhaling met dezelfde
-- opdracht-ID geeft dezelfde items (U2); ongedaan maken laat intussen aangepaste items staan.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid; v2 uuid := current_setting('test.v2')::uuid;
  c uuid := gen_random_uuid(); ids uuid[]; ids2 uuid[]; voor bigint; zwembroek uuid; sokken_vera integer; n bigint; begin
  perform pg_temp.als('wout');
  voor := pg_temp.aantal(format('select 1 from public.trip_packing_items where trip_id = %L and deleted_at is null', v1));
  select version into sokken_vera from public.trip_packing_items where trip_id = v1 and member_id = current_setting('test.m_vera')::uuid and name_key = 'sokken' and deleted_at is null;
  select array_agg(r.id order by r.id) into ids from public.copy_packing_items(h, c, v2, v1) r;
  -- Zwembroek (Vera), Knuffel (Pien), Zonnebrand en Paspoorten (Gezamenlijk); Sokken staan er al, Laptop (Xan) en Weg niet.
  if coalesce(cardinality(ids), 0) <> 4 then raise exception 'KG-T81: verwacht 4 overgenomen items, kreeg %', coalesce(cardinality(ids), 0); end if;
  if pg_temp.aantal(format($q$ select 1 from public.trip_packing_items where trip_id = %L and deleted_at is null and name in ('Laptop', 'Weg') $q$, v1)) <> 0 then raise exception 'KG-T81: item van een gearchiveerd lid of een verwijderd item overgenomen'; end if;
  if exists (select 1 from public.trip_packing_items where id = any (ids) and (packed_at is not null or trip_id <> v1)) then raise exception 'KG-T81: overgenomen item afgevinkt of bij de verkeerde vakantie'; end if;
  if (select version from public.trip_packing_items where trip_id = v1 and member_id = current_setting('test.m_vera')::uuid and name_key = 'sokken' and deleted_at is null) <> sokken_vera then raise exception 'KG-T81: bestaand item overschreven'; end if;
  select array_agg(r.id order by r.id) into ids2 from public.copy_packing_items(h, c, v2, v1) r;
  if ids2 is distinct from ids then raise exception 'KG-T81: herhaling met dezelfde opdracht gaf andere items'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where trip_id = %L and deleted_at is null', v1)) <> voor + 4 then raise exception 'KG-T81: herhaling maakte items dubbel'; end if;
  if (select count(*) from public.copy_packing_items(h, gen_random_uuid(), v2, v1)) <> 0 then raise exception 'KG-T81: nog eens overnemen voegde iets toe'; end if;
  -- Ongedaan maken: alleen wat niemand intussen aanpaste (versie 1).
  select id into zwembroek from public.trip_packing_items where id = any (ids) and name = 'Zwembroek';
  perform pg_temp.geraakt(format('update public.trip_packing_items set packed_at = now(), packed_by_member_id = %L where id = %L', current_setting('test.m_wout'), zwembroek));
  n := pg_temp.geraakt(format('update public.trip_packing_items set deleted_at = now() where id = any (%L::uuid[]) and version = 1', ids));
  if n <> 3 or pg_temp.aantal(format('select 1 from public.trip_packing_items where id = %L and deleted_at is null', zwembroek)) <> 1 then raise exception 'KG-T81: ongedaan maken raakte een aangepast item (%)', n; end if;
  -- Eén persoon, en alleen Gezamenlijk.
  if (select string_agg(r.name, ',') from public.copy_packing_items(h, gen_random_uuid(), v2, v1, current_setting('test.m_pien')::uuid) r) is distinct from 'Knuffel' then raise exception 'KG-T81: overnemen voor één persoon'; end if;
  if (select string_agg(r.name, ',' order by r.name) from public.copy_packing_items(h, gen_random_uuid(), v2, v1, null, true) r) is distinct from 'Paspoorten,Zonnebrand' then raise exception 'KG-T81: overnemen voor Gezamenlijk'; end if;
  -- Ongeldig: bron = doel, vreemde of verwijderde vakantie, persoon én Gezamenlijk, lid van buiten.
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L)', h, v1, v1)) is distinct from '22023' then raise exception 'KG-T81: bron gelijk aan doel'; end if;
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L)', h, current_setting('test.vo'), v1)) is distinct from 'P0002' then raise exception 'KG-T81: bron uit een ander huishouden'; end if;
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L)', h, v2, current_setting('test.v3'))) is distinct from 'P0002' then raise exception 'KG-T81: verwijderde vakantie als doel'; end if;
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L, %L, true)', h, v2, v1, current_setting('test.m_pien'))) is distinct from '22023' then raise exception 'KG-T81: persoon én Gezamenlijk'; end if;
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L, %L)', h, v2, v1, current_setting('test.m_otto'))) is distinct from '22023' then raise exception 'KG-T81: persoon van een ander huishouden'; end if;
  perform pg_temp.als('otto');
  if pg_temp.fout(format('select public.copy_packing_items(%L, gen_random_uuid(), %L, %L)', h, v2, v1)) is distinct from '42501' then raise exception 'KG-T81: buitenstaander neemt over'; end if;
  perform pg_temp.ok('KG-T81');
end $$;

-- KG-T82 Vinkjes in één keer: zetten (door de aanroeper), weghalen en precies terugzetten (moment en persoon); een
-- intussen gewijzigd item wordt overgeslagen en teruggemeld; een item van een andere vakantie wordt niet geraakt;
-- ongeldige invoer, een vreemde of verwijderde vakantie en een buitenstaander geven een fout.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid;
  a uuid := current_setting('test.pk_sokken')::uuid; b uuid := current_setting('test.pk_shirts')::uuid; ander uuid;
  va integer; vb integer; uit text; moment timestamptz := now() - interval '2 days'; begin
  perform pg_temp.als('wout');
  select version into va from public.trip_packing_items where id = a;
  select version into vb from public.trip_packing_items where id = b;
  select string_agg(r.outcome, ',' order by r.outcome) into uit from public.set_packed(h, v1, jsonb_build_array(
    jsonb_build_object('id', a, 'version', va, 'packed', true), jsonb_build_object('id', b, 'version', vb, 'packed', true))) r;
  if uit <> 'gezet,gezet' then raise exception 'KG-T82: zetten gaf %', uit; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where id in (%L, %L) and packed_at is not null and packed_by_member_id = %L', a, b, current_setting('test.m_wout'))) <> 2 then raise exception 'KG-T82: vinkjes niet door de aanroeper gezet'; end if;
  -- Opnieuw beginnen, en ongedaan maken met het oorspronkelijke moment en de oorspronkelijke persoon.
  select version into va from public.trip_packing_items where id = a;
  perform 1 from public.set_packed(h, v1, jsonb_build_array(jsonb_build_object('id', a, 'version', va, 'packed', false)));
  select version into va from public.trip_packing_items where id = a;
  perform 1 from public.set_packed(h, v1, jsonb_build_array(jsonb_build_object('id', a, 'version', va, 'packed', true,
    'packed_at', moment, 'packed_by', current_setting('test.m_vera'))));
  if (select packed_at from public.trip_packing_items where id = a) <> moment or (select packed_by_member_id from public.trip_packing_items where id = a)::text <> current_setting('test.m_vera') then raise exception 'KG-T82: terugzetten niet exact'; end if;
  -- Verouderde versie: overgeslagen en teruggemeld, niets veranderd.
  select r.outcome into uit from public.set_packed(h, v1, jsonb_build_array(jsonb_build_object('id', a, 'version', va, 'packed', false))) r;
  if uit <> 'overgeslagen' or (select packed_at from public.trip_packing_items where id = a) is null then raise exception 'KG-T82: verouderde versie niet overgeslagen'; end if;
  -- Een item van een andere vakantie: overgeslagen.
  select id into ander from public.trip_packing_items where trip_id = current_setting('test.v2')::uuid and name = 'Zwembroek';
  select r.outcome into uit from public.set_packed(h, v1, jsonb_build_array(jsonb_build_object('id', ander, 'version', 1, 'packed', true))) r;
  if uit <> 'overgeslagen' or (select packed_at from public.trip_packing_items where id = ander) is not null then raise exception 'KG-T82: item van een andere vakantie geraakt'; end if;
  -- Ongeldig.
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, '[{"id": "%s", "version": 1}]') $q$, h, v1, a)) is distinct from '22023' then raise exception 'KG-T82: item zonder packed'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, '{"id": "%s"}') $q$, h, v1, a)) is distinct from '22023' then raise exception 'KG-T82: geen lijst'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 1, 'packed', true, 'packed_at', now() + interval '1 day'))) $q$, h, v1, b)) is distinct from '22023' then raise exception 'KG-T82: moment in de toekomst'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 1, 'packed', true, 'packed_by', %L))) $q$, h, v1, b, current_setting('test.m_xan'))) is distinct from '22023' then raise exception 'KG-T82: gearchiveerd lid als inpakker'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, jsonb_build_array(jsonb_build_object('id', %L, 'version', 1, 'packed', true, 'packed_by', %L))) $q$, h, v1, b, current_setting('test.m_otto'))) is distinct from '22023' then raise exception 'KG-T82: inpakker van buiten'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, '[]') $q$, h, current_setting('test.vo'))) is distinct from 'P0002' then raise exception 'KG-T82: vakantie van een ander huishouden'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, '[]') $q$, h, current_setting('test.v3'))) is distinct from 'P0002' then raise exception 'KG-T82: verwijderde vakantie'; end if;
  perform pg_temp.als('otto');
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, '[]') $q$, h, v1)) is distinct from '42501' then raise exception 'KG-T82: buitenstaander zet vinkjes'; end if;
  perform pg_temp.ok('KG-T82');
end $$;

-- KG-T83 Catalogus vakanties: elke vakantietabel zendt seintjes met alleen {t, id, v, op} (zonder inhoud) en heeft
-- een index die met household_id begint; de bulkfuncties vergrendelen het huishouden vóór de lidmaatschapscontrole;
-- settled_at is niet schrijfbaar; en, ter voorbereiding op V2 (privacy van afspraken), events en event_overview
-- hebben geen trip_id: een koppeling van een afspraak hoort uitsluitend in event_details.
reset role;
do $$ declare t text; f text; def text; m record; begin
  foreach t in array array['trips', 'trip_packing_items', 'trip_shopping_links'] loop
    if not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid
                   where g.tgrelid = ('public.' || t)::regclass and p.proname = 'ping_content' and not g.tgisinternal) then
      raise exception 'KG-T83: public.% zendt geen seintje', t;
    end if;
    if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
                   where i.indrelid = ('public.' || t)::regclass and a.attname = 'household_id') then
      raise exception 'KG-T83: public.% heeft geen index die met household_id begint', t;
    end if;
    if not exists (select 1 from realtime.messages where topic = private.household_topic(current_setting('test.hv')::uuid) and payload->>'t' = t) then
      raise exception 'KG-T83: geen seintje ontvangen voor %', t;
    end if;
  end loop;
  for m in select payload from realtime.messages where payload->>'t' in ('trips', 'trip_packing_items', 'trip_shopping_links') loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T83: seintje bevat meer dan t/id/v/op: %', m.payload; end if;
    if m.payload::text ~* '(frankrijk|texel|sokken|zwembroek|reispil|ardèche|camping)' then raise exception 'KG-T83: seintje bevat inhoud'; end if;
  end loop;
  foreach f in array array['copy_packing_items', 'set_packed', 'add_shopping_items'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def is null or position('private.lock_household_shared(' in def) = 0 then raise exception 'KG-T83: private.% vergrendelt het huishouden niet', f; end if;
    if position('private.is_active_member(' in def) between 1 and position('private.lock_household_shared(' in def) then
      raise exception 'KG-T83: private.% controleert het lidmaatschap vóór de vergrendeling', f;
    end if;
  end loop;
  if has_column_privilege('authenticated', 'public.trip_shopping_links', 'settled_at', 'update')
     or has_column_privilege('authenticated', 'public.trip_shopping_links', 'settled_at', 'insert') then
    raise exception 'KG-T83: settled_at schrijfbaar via de API';
  end if;
  foreach t in array array['public.events', 'public.event_overview'] loop
    if exists (select 1 from pg_attribute where attrelid = t::regclass and attname = 'trip_id' and not attisdropped) then
      raise exception 'KG-T83: % heeft een kolom trip_id (de koppeling van een afspraak hoort in event_details)', t;
    end if;
  end loop;
  perform pg_temp.ok('KG-T83');
end $$;
set local role authenticated;

-- KG-T84 Boodschappen "Later nodig" (deferred, §18): vanuit een vakantie (p_later) komt een nieuwe of terugkerende
-- boodschap bij Later nodig; wat al te kopen is blijft te kopen; op de gewone lijst toegevoegd gaat een latere boodschap
-- naar Nu te kopen (geen tweede rij); een oude aanroep zonder p_later geeft "nu"; ieder lid zet en herstelt het via de
-- API (met versie); een ander huishouden kan het niet; insert en update van deferred zijn de enige nieuwe rechten.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid;
  item uuid; uitkomst text; n integer; versie integer;
  later text := 'select 1 from public.shopping_items where id = %L and deferred';
begin
  perform pg_temp.als('vera');
  select r.id, r.outcome into item, uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T84-zonnebrand'], v1, true) r;
  if uitkomst <> 'nieuw' or pg_temp.aantal(format(later, item)) <> 1 then raise exception 'KG-T84: nieuw vanuit een vakantie niet bij Later nodig'; end if;
  -- Vanuit een vakantie: wat al later is, blijft later; op de gewone lijst: naar Nu te kopen, dezelfde rij.
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['t84-ZONNEBRAND'], v1, true) r;
  if uitkomst <> 'al_op_lijst' or pg_temp.aantal(format(later, item)) <> 1 then raise exception 'KG-T84: herhaald vanuit een vakantie veranderde Later nodig'; end if;
  select r.id, r.outcome into item, uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T84-zonnebrand']) r;
  if uitkomst <> 'al_op_lijst' or pg_temp.aantal(format(later, item)) <> 0 then raise exception 'KG-T84: op de gewone lijst toegevoegd bleef Later nodig'; end if;
  if pg_temp.aantal($q$ select 1 from public.shopping_items where name_key = 't84-zonnebrand' and deleted_at is null $q$) <> 1 then raise exception 'KG-T84: boodschap verdubbeld'; end if;
  -- Al te kopen en vanuit een vakantie toegevoegd: blijft te kopen (wel gekoppeld).
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T84-zonnebrand'], v1, true) r;
  if pg_temp.aantal(format(later, item)) <> 0 then raise exception 'KG-T84: te kopen boodschap ging vanuit een vakantie naar Later nodig'; end if;
  -- Afgevinkt en vanuit een vakantie terug: weer bij Later nodig. Zonder p_later terug: te kopen.
  update public.shopping_items set checked_at = now() where id = item;
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T84-zonnebrand'], v1, true) r;
  if uitkomst <> 'terug' or pg_temp.aantal(format(later, item)) <> 1 then raise exception 'KG-T84: terug vanuit een vakantie niet bij Later nodig'; end if;
  update public.shopping_items set checked_at = now() where id = item;
  select r.outcome into uitkomst from public.add_shopping_items(h, array[gen_random_uuid()], array['T84-zonnebrand'], v1) r;
  if uitkomst <> 'terug' or pg_temp.aantal(format(later, item)) <> 0 then raise exception 'KG-T84: oude aanroep (vier parameters) gaf geen Nu te kopen'; end if;
  -- Zetten en terugzetten via de API, met versie (zoals de sync-module).
  select s.version into versie from public.shopping_items s where s.id = item;
  update public.shopping_items set deferred = true where id = item and version = versie;
  get diagnostics n = row_count;
  if n <> 1 or pg_temp.aantal(format(later || ' and version = %s', item, versie + 1)) <> 1 then raise exception 'KG-T84: lid kan Later nodig niet zetten'; end if;
  update public.shopping_items set deferred = false where id = item and version = versie;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'KG-T84: verouderde versie overschreef Later nodig'; end if;
  -- Een ander huishouden ziet en wijzigt niets.
  perform pg_temp.als('sam');
  update public.shopping_items set deferred = false where id = item;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'KG-T84: ander huishouden wijzigde Later nodig'; end if;
  reset role;
  if not exists (select 1 from public.shopping_items where id = item and deferred) then raise exception 'KG-T84: Later nodig verdwenen'; end if;
  if not has_column_privilege('authenticated', 'public.shopping_items', 'deferred', 'update')
     or has_column_privilege('anon', 'public.shopping_items', 'deferred', 'update')
     or has_column_privilege('authenticated', 'public.shopping_items', 'household_id', 'update') then
    raise exception 'KG-T84: kolomrechten van shopping_items kloppen niet';
  end if;
  perform pg_temp.ok('KG-T84');
end $$;
set local role authenticated;

-- KG-T85 Extra inpaklijsten (§20): ieder lid maakt en hernoemt; dezelfde naam hoogstens één keer per vakantie (ook na
-- hernoemen); niet de naam van een actief lid of "Gezamenlijk" (een gearchiveerd lid wel); geen lijst bij een
-- verwijderde vakantie of een vakantie van een ander huishouden; vaste kolommen, deleted_at en echt verwijderen kunnen
-- niet via de API; buitenstaander en gearchiveerd lid zien en schrijven niets.
do $$ declare h text := current_setting('test.hv'); v1 text := current_setting('test.v1'); v2 text := current_setting('test.v2');
  l1 uuid := gen_random_uuid(); n bigint; begin
  perform pg_temp.als('vera');
  execute format($q$ insert into public.trip_packing_lists (id, household_id, trip_id, name) values (%L, %L, %L, 'Paard') $q$, l1, h, v1);
  if (select version from public.trip_packing_lists where id = l1) <> 1 then raise exception 'KG-T85: nieuwe lijst niet op versie 1'; end if;
  perform set_config('test.l_paard_v1', l1::text, true);
  if pg_temp.fout(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, ' paard ') $q$, h, v1)) is distinct from '23505' then raise exception 'KG-T85: dezelfde naam twee keer bij een vakantie'; end if;
  execute format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Paard') $q$, h, v2);   -- andere vakantie: mag
  if pg_temp.fout(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Gezamenlijk') $q$, h, v1)) is distinct from '23514' then raise exception 'KG-T85: lijst "Gezamenlijk" toegestaan'; end if;
  if pg_temp.fout(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'PIEN') $q$, h, v1)) is distinct from '23514' then raise exception 'KG-T85: lijst met de naam van een lid toegestaan'; end if;
  execute format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Xan') $q$, h, v1);   -- gearchiveerd lid: mag
  -- Hernoemen: versie loopt op; niet naar een lid of een bestaande naam.
  if pg_temp.geraakt(format($q$ update public.trip_packing_lists set name = 'Pony' where id = %L and version = 1 $q$, l1)) <> 1 then raise exception 'KG-T85: hernoemen kan niet'; end if;
  if (select version from public.trip_packing_lists where id = l1) <> 2 then raise exception 'KG-T85: versie niet verhoogd'; end if;
  if pg_temp.fout(format($q$ update public.trip_packing_lists set name = 'wout' where id = %L $q$, l1)) is distinct from '23514' then raise exception 'KG-T85: hernoemen naar een lid toegestaan'; end if;
  if pg_temp.fout(format($q$ update public.trip_packing_lists set name = 'xan' where id = %L $q$, l1)) is distinct from '23505' then raise exception 'KG-T85: hernoemen naar een bestaande lijst toegestaan'; end if;
  -- Vaste kolommen en rechten.
  if not pg_temp.faalt(format($q$ update public.trip_packing_lists set trip_id = %L where id = %L $q$, v2, l1)) then raise exception 'KG-T85: lijst naar een andere vakantie verplaatst'; end if;
  if not pg_temp.faalt(format($q$ update public.trip_packing_lists set deleted_at = now() where id = %L $q$, l1)) then raise exception 'KG-T85: deleted_at direct schrijfbaar'; end if;
  if not pg_temp.faalt(format($q$ update public.trip_packing_lists set version = 99 where id = %L $q$, l1)) then raise exception 'KG-T85: eigen versie gezet'; end if;
  if not pg_temp.faalt(format($q$ delete from public.trip_packing_lists where id = %L $q$, l1)) then raise exception 'KG-T85: echt verwijderen kan'; end if;
  if pg_temp.fout(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Laat') $q$, h, current_setting('test.v3'))) is distinct from 'P0002' then raise exception 'KG-T85: lijst bij een verwijderde vakantie'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Vreemd') $q$, h, current_setting('test.vo'))) then raise exception 'KG-T85: lijst bij een vakantie van een ander huishouden'; end if;
  -- Buitenstaander en gearchiveerd lid.
  perform pg_temp.als('otto');
  if pg_temp.aantal(format('select 1 from public.trip_packing_lists where household_id = %L', h)) <> 0 then raise exception 'KG-T85: buitenstaander ziet lijsten'; end if;
  if pg_temp.geraakt(format($q$ update public.trip_packing_lists set name = 'Gekaapt' where id = %L $q$, l1)) <> 0 then raise exception 'KG-T85: buitenstaander hernoemt'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_lists (household_id, trip_id, name) values (%L, %L, 'Otto') $q$, h, v1)) then raise exception 'KG-T85: buitenstaander maakt een lijst'; end if;
  perform pg_temp.als('xan');
  if pg_temp.aantal(format('select 1 from public.trip_packing_lists where household_id = %L', h)) <> 0 then raise exception 'KG-T85: gearchiveerd lid ziet lijsten'; end if;
  perform pg_temp.ok('KG-T85');
end $$;

-- KG-T86 Items in een extra lijst: alleen in een lijst van dezelfde vakantie én hetzelfde huishouden; nooit tegelijk
-- bij een lid; dezelfde tekst hoogstens één keer per lijst (wel in een andere lijst, bij een lid of Gezamenlijk);
-- verplaatsen tussen lijst, lid en Gezamenlijk binnen de vakantie; leden- en Gezamenlijk-items werken als voorheen.
do $$ declare h text := current_setting('test.hv'); v1 text := current_setting('test.v1'); v2 text := current_setting('test.v2');
  l1 text := current_setting('test.l_paard_v1'); l2 uuid; lo uuid := gen_random_uuid(); item uuid; begin
  perform pg_temp.als('otto');
  execute format($q$ insert into public.trip_packing_lists (id, household_id, trip_id, name) values (%L, %L, %L, 'Otto-lijst') $q$, lo, current_setting('test.ho'), current_setting('test.vo'));
  perform pg_temp.als('vera');
  select id into l2 from public.trip_packing_lists where household_id = h::uuid and trip_id = v2::uuid and name = 'Paard';
  execute format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'Zadel') returning id $q$, h, v1, l1) into item;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'Fout') $q$, h, v1, l2)) then raise exception 'KG-T86: item in een lijst van een andere vakantie'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'Fout') $q$, h, v1, lo)) then raise exception 'KG-T86: item in een lijst van een ander huishouden'; end if;
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, member_id, list_id, name) values (%L, %L, %L, %L, 'Fout') $q$, h, v1, current_setting('test.m_vera'), l1)) then raise exception 'KG-T86: item bij een lid én een lijst'; end if;
  if pg_temp.fout(format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'zadel ') $q$, h, v1, l1)) is distinct from '23505' then raise exception 'KG-T86: dezelfde tekst twee keer in een lijst'; end if;
  execute format($q$ insert into public.trip_packing_items (household_id, trip_id, name) values (%L, %L, 'Zadel') $q$, h, v1);   -- Gezamenlijk: mag
  execute format($q$ insert into public.trip_packing_items (household_id, trip_id, member_id, name) values (%L, %L, %L, 'Zadel') $q$, h, v1, current_setting('test.m_pien'));   -- lid: mag
  -- Verplaatsen: naar een lijst van een andere vakantie niet; naar Gezamenlijk (bezet) niet; naar een lid en terug wel.
  if not pg_temp.faalt(format($q$ update public.trip_packing_items set list_id = %L where id = %L $q$, l2, item)) then raise exception 'KG-T86: item naar een lijst van een andere vakantie verplaatst'; end if;
  if pg_temp.fout(format($q$ update public.trip_packing_items set list_id = null where id = %L $q$, item)) is distinct from '23505' then raise exception 'KG-T86: verplaatsen naar Gezamenlijk maakte een dubbel'; end if;
  if not pg_temp.faalt(format($q$ update public.trip_packing_items set member_id = %L where id = %L $q$, current_setting('test.m_wout'), item)) then raise exception 'KG-T86: item bij een lid én een lijst (via bijwerken)'; end if;
  if pg_temp.geraakt(format($q$ update public.trip_packing_items set list_id = null, member_id = %L where id = %L $q$, current_setting('test.m_wout'), item)) <> 1 then raise exception 'KG-T86: van lijst naar lid kan niet'; end if;
  if pg_temp.geraakt(format($q$ update public.trip_packing_items set member_id = null, list_id = %L where id = %L $q$, l1, item)) <> 1 then raise exception 'KG-T86: van lid naar lijst kan niet'; end if;
  -- Otto kan niets in de lijst van Vera.
  perform pg_temp.als('otto');
  if not pg_temp.faalt(format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'Otto') $q$, h, v1, l1)) then raise exception 'KG-T86: buitenstaander voegt toe aan een lijst'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L', l1)) <> 0 then raise exception 'KG-T86: buitenstaander ziet items van een lijst'; end if;
  perform pg_temp.ok('KG-T86');
end $$;

-- KG-T87 Een lijst verwijderen en herstellen: alleen via de functies, met versie (anders PT409); lijst en items samen,
-- precies die items terug (een los eerder verwijderd item blijft weg); herhalen is veilig; niets in of terug naar een
-- verwijderde lijst; een intussen gemaakte lijst met dezelfde naam blokkeert herstellen zonder bijwerking; een
-- buitenstaander kan het niet.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid;
  lk uuid := gen_random_uuid(); los uuid; r record; nieuw uuid; begin
  perform pg_temp.als('vera');
  insert into public.trip_packing_lists (id, household_id, trip_id, name) values (lk, h, v1, 'Kampeerspullen');
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, v1, lk, 'Tent'), (h, v1, lk, 'Haringen');
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, v1, lk, 'Oud') returning id into los;
  update public.trip_packing_items set deleted_at = now() - interval '1 day' where id = los;
  if pg_temp.fout(format('select public.delete_packing_list(%L, %L, 99)', h, lk)) is distinct from 'PT409' then raise exception 'KG-T87: verkeerde versie gaf geen conflict'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L and deleted_at is null', lk)) <> 2 then raise exception 'KG-T87: conflict had een bijwerking'; end if;
  select * into r from public.delete_packing_list(h, lk, 1);
  if r.outcome <> 'verwijderd' or r.items <> 2 then raise exception 'KG-T87: verwijderen (%, %)', r.outcome, r.items; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L and deleted_at is null', lk)) <> 0 then raise exception 'KG-T87: items blijven zichtbaar na verwijderen'; end if;
  select * into r from public.delete_packing_list(h, lk, 1);
  if r.outcome <> 'al_verwijderd' or r.version <> 2 then raise exception 'KG-T87: herhaald verwijderen had een bijwerking'; end if;
  if pg_temp.fout(format($q$ insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (%L, %L, %L, 'Laat') $q$, h, v1, lk)) is distinct from 'P0002' then raise exception 'KG-T87: item in een verwijderde lijst'; end if;
  if pg_temp.fout(format($q$ update public.trip_packing_items set deleted_at = null where list_id = %L and name = 'Tent' $q$, lk)) is distinct from 'P0002' then raise exception 'KG-T87: item terug in een verwijderde lijst'; end if;
  -- Een nieuwe lijst met dezelfde naam blokkeert herstellen (zonder bijwerking).
  insert into public.trip_packing_lists (household_id, trip_id, name) values (h, v1, 'kampeerspullen') returning id into nieuw;
  if pg_temp.fout(format('select public.restore_packing_list(%L, %L, 2)', h, lk)) is distinct from '23505' then raise exception 'KG-T87: herstellen naast een lijst met dezelfde naam'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L and deleted_at is null', lk)) <> 0 then raise exception 'KG-T87: mislukt herstellen had een bijwerking'; end if;
  perform public.delete_packing_list(h, nieuw, 1);
  -- Buitenstaander.
  perform pg_temp.als('otto');
  if pg_temp.fout(format('select public.restore_packing_list(%L, %L, 2)', h, lk)) is distinct from '42501' then raise exception 'KG-T87: buitenstaander herstelt'; end if;
  if pg_temp.fout(format('select public.delete_packing_list(%L, %L, 1)', h, current_setting('test.l_paard_v1'))) is distinct from '42501' then raise exception 'KG-T87: buitenstaander verwijdert'; end if;
  perform pg_temp.als('vera');
  if pg_temp.fout(format('select public.restore_packing_list(%L, %L, 1)', h, lk)) is distinct from 'PT409' then raise exception 'KG-T87: herstellen met een oude versie'; end if;
  select * into r from public.restore_packing_list(h, lk, 2);
  if r.outcome <> 'hersteld' or r.items <> 2 then raise exception 'KG-T87: herstellen (%, %)', r.outcome, r.items; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L and deleted_at is null', lk)) <> 2
     or exists (select 1 from public.trip_packing_items where id = los and deleted_at is null) then raise exception 'KG-T87: niet precies de items van de lijst teruggezet'; end if;
  select * into r from public.restore_packing_list(h, lk, 3);
  if r.outcome <> 'al_hersteld' then raise exception 'KG-T87: herhaald herstellen had een bijwerking'; end if;
  perform pg_temp.ok('KG-T87');
end $$;

-- KG-T88 Overnemen met extra lijsten en de catalogus: zonder p_lists geen items van extra lijsten (ook niet als
-- Gezamenlijk); met p_lists: een bestaande lijst met die naam aanvullen (niets overschreven), anders een nieuwe lijst;
-- herhalen maakt niets dubbel; een lijst van een andere vakantie of met de naam van een lid wordt geweigerd of
-- overgeslagen; seintjes zonder inhoud; vergrendelen vóór de lidmaatschapscontrole; deleted_at niet schrijfbaar.
do $$ declare h uuid := current_setting('test.hv')::uuid; v2 uuid := current_setting('test.v2')::uuid;
  doel uuid := gen_random_uuid(); paard uuid; oma uuid; zus uuid; bestaand uuid; c uuid := gen_random_uuid(); n bigint;
  f text; def text; m record; begin
  perform pg_temp.als('vera');
  select id into paard from public.trip_packing_lists where trip_id = v2 and name = 'Paard' and deleted_at is null;
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, v2, paard, 'Zadel'), (h, v2, paard, 'Hoefkrabber');
  insert into public.trip_packing_lists (household_id, trip_id, name) values (h, v2, 'Oma') returning id into oma;
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, v2, oma, 'Pillen');
  insert into public.trip_packing_lists (household_id, trip_id, name) values (h, v2, 'Zus') returning id into zus;
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, v2, zus, 'Pop');
  insert into public.trips (id, household_id, name) values (doel, h, 'Doelreis');
  insert into public.trip_packing_lists (household_id, trip_id, name) values (h, doel, 'paard') returning id into bestaand;
  insert into public.trip_packing_items (household_id, trip_id, list_id, name) values (h, doel, bestaand, 'Zadel');
  -- Zonder lijsten: Gezamenlijk krijgt alleen de echte Gezamenlijk-items.
  perform public.copy_packing_items(h, gen_random_uuid(), v2, doel);
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where trip_id = %L and member_id is null and list_id is null and name in (%L, %L, %L)', doel, 'Hoefkrabber', 'Pillen', 'Pop')) <> 0 then raise exception 'KG-T88: items van een extra lijst als Gezamenlijk overgenomen'; end if;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where trip_id = %L and list_id is not null', doel)) <> 1 then raise exception 'KG-T88: extra lijst zonder keuze overgenomen'; end if;
  -- Een nieuw lid "Zus": die lijst wordt overgeslagen.
  perform public.add_member(h, 'Zus', 'child');
  select count(*) into n from public.copy_packing_items(h, c, v2, doel, null, false, array[paard, oma, zus]) r where r.list_id is not null;
  if pg_temp.aantal(format('select 1 from public.trip_packing_items where list_id = %L and deleted_at is null', bestaand)) <> 2 then raise exception 'KG-T88: bestaande lijst niet aangevuld (of overschreven)'; end if;
  if pg_temp.aantal(format($q$ select 1 from public.trip_packing_lists where trip_id = %L and deleted_at is null $q$, doel)) <> 2 then raise exception 'KG-T88: verkeerd aantal lijsten na overnemen'; end if;
  if pg_temp.aantal(format($q$ select 1 from public.trip_packing_lists where trip_id = %L and name = 'Zus' $q$, doel)) <> 0 then raise exception 'KG-T88: lijst met de naam van een lid overgenomen'; end if;
  if exists (select 1 from public.trip_packing_items where trip_id = doel and packed_at is not null) then raise exception 'KG-T88: overgenomen item afgevinkt'; end if;
  -- Herhalen: dezelfde uitkomst, niets dubbel.
  perform public.copy_packing_items(h, c, v2, doel, null, false, array[paard, oma, zus]);
  if pg_temp.aantal(format($q$ select 1 from public.trip_packing_lists where trip_id = %L and deleted_at is null $q$, doel)) <> 2
     or pg_temp.aantal(format('select 1 from public.trip_packing_items where trip_id = %L and list_id is not null and deleted_at is null', doel)) <> 3 then raise exception 'KG-T88: herhaald overnemen maakte iets dubbel'; end if;
  -- Fouten zonder bijwerking.
  if pg_temp.fout(format('select public.copy_packing_items(%L, %L, %L, %L, null, false, array[%L]::uuid[])', h, gen_random_uuid(), v2, doel, current_setting('test.l_paard_v1'))) is distinct from 'P0002' then raise exception 'KG-T88: lijst van een andere vakantie overgenomen'; end if;
  if pg_temp.fout(format('select public.copy_packing_items(%L, %L, %L, %L, %L, false, array[%L]::uuid[])', h, gen_random_uuid(), v2, doel, current_setting('test.m_vera'), oma)) is distinct from '22023' then raise exception 'KG-T88: één persoon én lijsten'; end if;
  -- Catalogus.
  reset role;
  if not exists (select 1 from pg_trigger g join pg_proc p on p.oid = g.tgfoid
                 where g.tgrelid = 'public.trip_packing_lists'::regclass and p.proname = 'ping_content' and not g.tgisinternal) then raise exception 'KG-T88: lijsten zenden geen seintje'; end if;
  if not exists (select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
                 where i.indrelid = 'public.trip_packing_lists'::regclass and a.attname = 'household_id') then raise exception 'KG-T88: geen index die met household_id begint'; end if;
  for m in select payload from realtime.messages where payload->>'t' = 'trip_packing_lists' loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T88: seintje bevat meer dan t/id/v/op'; end if;
    if m.payload::text ~* '(paard|pony|oma|kampeer|zus)' then raise exception 'KG-T88: seintje bevat inhoud'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'t' = 'trip_packing_lists') then raise exception 'KG-T88: geen seintje ontvangen voor lijsten'; end if;
  foreach f in array array['delete_packing_list', 'restore_packing_list', 'copy_packing_items'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p where p.pronamespace = 'private'::regnamespace and p.proname = f;
    if def is null or position('private.lock_household_shared(' in def) = 0
       or position('private.is_active_member(' in def) between 1 and position('private.lock_household_shared(' in def) then
      raise exception 'KG-T88: private.% vergrendelt niet vóór de lidmaatschapscontrole', f;
    end if;
  end loop;
  if has_column_privilege('authenticated', 'public.trip_packing_lists', 'deleted_at', 'update')
     or has_column_privilege('authenticated', 'public.trip_packing_lists', 'trip_id', 'update')
     or has_table_privilege('authenticated', 'public.trip_packing_lists', 'delete')
     or has_table_privilege('anon', 'public.trip_packing_lists', 'select') then
    raise exception 'KG-T88: rechten op trip_packing_lists te ruim';
  end if;
  perform pg_temp.ok('KG-T88');
end $$;

-- KG-T95 (review Vakanties V-10) Een gearchiveerd lid (Xan) als AANROEPER van de pakfuncties: overnemen, vinkjes zetten,
-- een lijst verwijderen en een lijst herstellen geven 42501, en er verandert niets. (KG-T77 toetst Xan als inpakker en
-- als lezer; dit is de aanroeper, voor elke functie apart.)
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid; v2 uuid := current_setting('test.v2')::uuid;
  lijst uuid := gen_random_uuid(); weg uuid := gen_random_uuid(); item uuid; versie int; voor bigint; begin
  perform pg_temp.als('vera');
  insert into public.trip_packing_lists (id, household_id, trip_id, name) values (lijst, h, v1, 'Archieflijst'), (weg, h, v1, 'Archiefweg');
  insert into public.trip_packing_items (household_id, trip_id, name) values (h, v1, 'Archieftest') returning id, version into item, versie;
  perform public.delete_packing_list(h, weg, (select version from public.trip_packing_lists where id = weg));
  voor := (select count(*) from public.trip_packing_items where household_id = h and deleted_at is null);
  perform pg_temp.als('xan');
  if pg_temp.fout(format('select public.copy_packing_items(%L, %L, %L, %L)', h, gen_random_uuid(), v1, v2)) is distinct from '42501' then raise exception 'KG-T95: gearchiveerd lid neemt een paklijst over'; end if;
  if pg_temp.fout(format($q$ select public.set_packed(%L, %L, %L::jsonb) $q$, h, v1, jsonb_build_array(jsonb_build_object('id', item, 'version', versie, 'packed', true)))) is distinct from '42501' then raise exception 'KG-T95: gearchiveerd lid zet vinkjes'; end if;
  if pg_temp.fout(format('select public.delete_packing_list(%L, %L, 1)', h, lijst)) is distinct from '42501' then raise exception 'KG-T95: gearchiveerd lid verwijdert een lijst'; end if;
  if pg_temp.fout(format('select public.restore_packing_list(%L, %L, %s)', h, weg, (select version from public.trip_packing_lists where id = weg))) is distinct from '42501' then raise exception 'KG-T95: gearchiveerd lid herstelt een lijst'; end if;
  perform pg_temp.als('vera');
  if (select packed_at from public.trip_packing_items where id = item) is not null then raise exception 'KG-T95: vinkje toch gezet'; end if;
  if (select deleted_at from public.trip_packing_lists where id = lijst) is not null then raise exception 'KG-T95: lijst toch verwijderd'; end if;
  if (select deleted_at from public.trip_packing_lists where id = weg) is null then raise exception 'KG-T95: lijst toch hersteld'; end if;
  if (select count(*) from public.trip_packing_items where household_id = h and deleted_at is null) <> voor then raise exception 'KG-T95: toch items overgenomen'; end if;
  perform pg_temp.ok('KG-T95');
end $$;

-- KG-T96 (review Vakanties V-10) "Ingepakt door" via de API: alleen een lid van hetzelfde huishouden. Een lid van een ander
-- huishouden of een onbestaand lid wordt geweigerd (de samengestelde FK trip_packing_items_packed_by_fkey is hier de
-- enige grens: geen trigger controleert packed_by_member_id bij een directe wijziging), en er verandert niets.
do $$ declare h uuid := current_setting('test.hv')::uuid; v1 uuid := current_setting('test.v1')::uuid; item uuid; begin
  perform pg_temp.als('vera');
  insert into public.trip_packing_items (household_id, trip_id, name) values (h, v1, 'Inpakkertest') returning id into item;
  if not pg_temp.faalt(format('update public.trip_packing_items set packed_at = now(), packed_by_member_id = %L where id = %L', current_setting('test.m_otto'), item)) then raise exception 'KG-T96: ingepakt door een lid van een ander huishouden'; end if;
  if not pg_temp.faalt(format('update public.trip_packing_items set packed_at = now(), packed_by_member_id = %L where id = %L', gen_random_uuid(), item)) then raise exception 'KG-T96: ingepakt door een onbestaand lid'; end if;
  if (select packed_by_member_id from public.trip_packing_items where id = item) is not null then raise exception 'KG-T96: inpakker toch gezet'; end if;
  if pg_temp.geraakt(format('update public.trip_packing_items set packed_at = now(), packed_by_member_id = %L where id = %L', current_setting('test.m_vera'), item)) <> 1 then raise exception 'KG-T96: ingepakt door een eigen lid lukt niet'; end if;
  perform pg_temp.ok('KG-T96');
end $$;
set local role authenticated;

-- ============================== Mijn spullen & Documenten (docs/thuisplanner-spullen-documenten.md §7 en §14) ==============================
-- Huishouden HA (Spullen): Sara eigenaar, Tim lid met account. Bo heeft een eigen huishouden HB en is voor HA een
-- buitenstaander. P1/D1 gedeeld, P2/D2 persoonlijk van Sara. Gate 9: wie het item niet mag zien, krijgt geen aanwijzing.
reset role;
select set_config('test.sara', gen_random_uuid()::text, true);
select set_config('test.tim',  gen_random_uuid()::text, true);
select set_config('test.bo',   gen_random_uuid()::text, true);
insert into auth.users (id, email) values
  (current_setting('test.sara')::uuid, 'sara@test.invalid'),
  (current_setting('test.tim')::uuid,  'tim@test.invalid'),
  (current_setting('test.bo')::uuid,   'bo@test.invalid');
select set_config('test.p1', gen_random_uuid()::text, true);
select set_config('test.p2', gen_random_uuid()::text, true);
select set_config('test.d1', gen_random_uuid()::text, true);
select set_config('test.d2', gen_random_uuid()::text, true);
set local role authenticated;
select pg_temp.als('sara');
select set_config('test.ha', public.create_household('Spullen', 'Sara')::text, true);
select set_config('test.m_sara', (select member_id from public.my_memberships() where household_id = current_setting('test.ha')::uuid)::text, true);
select set_config('test.tok_tim', public.create_invite(current_setting('test.ha')::uuid), true);
select pg_temp.als('tim');
select public.accept_invite(current_setting('test.tok_tim'), 'Tim');
select set_config('test.m_tim', (select member_id from public.my_memberships() where household_id = current_setting('test.ha')::uuid)::text, true);
select pg_temp.als('bo');
select set_config('test.hb', public.create_household('Buren', 'Bo')::text, true);
select set_config('test.m_bo', (select member_id from public.my_memberships() where household_id = current_setting('test.hb')::uuid)::text, true);

-- KG-T89 Lezen per toegangsniveau: gedeeld voor ieder actief lid; persoonlijk alleen voor de eigenaar (geen rij, geen
-- telling, geen koppeling); niets voor een ander huishouden of zonder sessie; de eigenaar is altijd het eigen lid.
do $$ declare ha uuid := current_setting('test.ha')::uuid; ms uuid := current_setting('test.m_sara')::uuid; begin
  perform pg_temp.als('sara');
  insert into public.possessions (id, household_id, name, owner_member_id) values (current_setting('test.p1')::uuid, ha, 'Vaatwasser', ms);
  insert into public.possessions (id, household_id, name, owner_member_id, visibility) values (current_setting('test.p2')::uuid, ha, 'Sieraad', ms, 'private');
  insert into public.documents (id, household_id, title, kind, owner_member_id, mime, size_bytes) values (current_setting('test.d1')::uuid, ha, 'Factuur vaatwasser', 'factuur', ms, 'application/pdf', 1000);
  insert into public.documents (id, household_id, title, kind, owner_member_id, mime, size_bytes, visibility) values (current_setting('test.d2')::uuid, ha, 'Polis sieraad', 'polis', ms, 'application/pdf', 2000, 'private');
  if pg_temp.aantal('select 1 from public.possessions') <> 2 or pg_temp.aantal('select 1 from public.documents') <> 2 then raise exception 'KG-T89: Sara ziet haar eigen items niet'; end if;
  perform pg_temp.als('tim');
  if pg_temp.aantal('select 1 from public.possessions') <> 1 or pg_temp.aantal('select 1 from public.documents') <> 1 then raise exception 'KG-T89: Tim ziet een persoonlijk item van Sara (of mist het gedeelde)'; end if;
  if exists (select 1 from public.possessions where name = 'Sieraad') or exists (select 1 from public.documents where title like 'Polis%') then raise exception 'KG-T89: persoonlijk item van een ander zichtbaar'; end if;
  if pg_temp.geraakt(format('update public.possessions set name = %L where id = %L', 'Gestolen', current_setting('test.p2'))) <> 0 then raise exception 'KG-T89: Tim wijzigt een persoonlijk spul van Sara'; end if;
  if not pg_temp.faalt(format('insert into public.possessions (household_id, name, owner_member_id, visibility) values (%L, %L, %L, %L)', ha, 'Vals', ms, 'private')) then raise exception 'KG-T89: Tim maakt een persoonlijk spul op naam van Sara'; end if;
  if not pg_temp.faalt(format('insert into public.possessions (household_id, name, owner_member_id) values (%L, %L, %L)', ha, 'Vals', ms)) then raise exception 'KG-T89: Tim maakt een spul met Sara als eigenaar'; end if;
  perform pg_temp.als('bo');
  if pg_temp.aantal(format('select 1 from public.possessions where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.documents where household_id = %L', ha)) <> 0 then raise exception 'KG-T89: Bo ziet items van HA'; end if;
  if not pg_temp.faalt(format('insert into public.documents (household_id, title, kind, owner_member_id, mime, size_bytes) values (%L, %L, %L, %L, %L, 1)', ha, 'Indringer', 'bon', current_setting('test.m_bo'), 'image/png')) then raise exception 'KG-T89: Bo schrijft in HA'; end if;
  perform set_config('request.jwt.claims', '', true);
  if pg_temp.aantal('select 1 from public.possessions') <> 0 then raise exception 'KG-T89: zonder sessie zichtbaar'; end if;
  reset role;
  set local role anon;
  if not pg_temp.faalt('select 1 from public.documents') then raise exception 'KG-T89: anon leest documenten'; end if;
  reset role;
  perform pg_temp.ok('KG-T89');
end $$;
set local role authenticated;

-- KG-T90 Koppelen: veel-op-veel zonder duplicaten; nooit naar een item dat het lid niet mag zien (ook niet het
-- persoonlijke document van de partner) of naar een ander huishouden; een koppeling met een persoonlijke kant is voor
-- anderen onzichtbaar; ontkoppelen laat het document staan.
do $$ declare ha uuid := current_setting('test.ha')::uuid; hb uuid := current_setting('test.hb')::uuid;
  p1 uuid := current_setting('test.p1')::uuid; p2 uuid := current_setting('test.p2')::uuid;
  d1 uuid := current_setting('test.d1')::uuid; d2 uuid := current_setting('test.d2')::uuid; pb uuid := gen_random_uuid(); l uuid; begin
  perform pg_temp.als('sara');
  insert into public.document_links (household_id, document_id, possession_id) values (ha, d1, p1) returning id into l;
  if not pg_temp.faalt(format('insert into public.document_links (household_id, document_id, possession_id) values (%L, %L, %L)', ha, d1, p1)) then raise exception 'KG-T90: dubbele koppeling'; end if;
  insert into public.document_links (household_id, document_id, possession_id) values (ha, d2, p1);
  insert into public.document_links (household_id, document_id, possession_id) values (ha, d1, p2);
  perform pg_temp.als('tim');
  if pg_temp.aantal('select 1 from public.document_links') <> 1 then raise exception 'KG-T90: Tim ziet een koppeling met een persoonlijke kant'; end if;
  insert into public.possessions (id, household_id, name, owner_member_id) values (pb, ha, 'Fiets Tim', current_setting('test.m_tim')::uuid);
  if not pg_temp.faalt(format('insert into public.document_links (household_id, document_id, possession_id) values (%L, %L, %L)', ha, d2, pb)) then raise exception 'KG-T90: Tim koppelt het persoonlijke document van Sara'; end if;
  pb := gen_random_uuid();
  perform pg_temp.als('bo');
  insert into public.possessions (id, household_id, name, owner_member_id) values (pb, hb, 'Fiets Bo', current_setting('test.m_bo')::uuid);
  if not pg_temp.faalt(format('insert into public.document_links (household_id, document_id, possession_id) values (%L, %L, %L)', hb, d1, pb)) then raise exception 'KG-T90: Bo koppelt een document van HA'; end if;
  if not pg_temp.faalt(format('insert into public.document_links (household_id, document_id, possession_id) values (%L, %L, %L)', ha, d1, p1)) then raise exception 'KG-T90: Bo koppelt binnen HA'; end if;
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, possession_id) values (%L, %L, %L)', hb, 'Onderhoud', p1)) then raise exception 'KG-T90: taak van HB aan een spul van HA'; end if;
  perform pg_temp.als('tim');
  update public.document_links set deleted_at = now() where id = l;
  if pg_temp.aantal('select 1 from public.document_links where deleted_at is null') <> 0 or pg_temp.aantal(format('select 1 from public.documents where id = %L and deleted_at is null', d1)) <> 1 then raise exception 'KG-T90: ontkoppelen raakte het document'; end if;
  insert into public.document_links (household_id, document_id, possession_id) values (ha, d1, p1);   -- opnieuw koppelen mag
  perform pg_temp.ok('KG-T90');
end $$;

-- KG-T91 Eigenaar en vaste kolommen: alleen de eigenaar maakt persoonlijk of gedeeld; eigenaar, account, type,
-- grootte, controlesom en de uploadstatus zijn niet via de API te wijzigen; owner_user_id is niet leesbaar; geen delete.
do $$ declare p1 uuid := current_setting('test.p1')::uuid; d1 uuid := current_setting('test.d1')::uuid; begin
  perform pg_temp.als('tim');
  if not pg_temp.faalt(format('update public.possessions set visibility = %L where id = %L', 'private', p1)) then raise exception 'KG-T91: een ander maakt het spul persoonlijk'; end if;
  if pg_temp.fout(format('update public.documents set upload_status = %L where id = %L', 'klaar', d1)) is null then raise exception 'KG-T91: de client zet een upload op klaar'; end if;
  perform pg_temp.als('sara');
  if pg_temp.fout(format('update public.documents set upload_status = %L where id = %L', 'klaar', d1)) is null then raise exception 'KG-T91: de eigenaar zet een upload op klaar'; end if;
  if pg_temp.fout(format('update public.documents set size_bytes = 5 where id = %L', d1)) is null
     or pg_temp.fout(format('update public.documents set mime = %L where id = %L', 'image/png', d1)) is null
     or pg_temp.fout(format('update public.possessions set owner_member_id = %L where id = %L', current_setting('test.m_tim'), p1)) is null then raise exception 'KG-T91: vaste kolom gewijzigd'; end if;
  if pg_temp.fout(format('insert into public.documents (household_id, title, kind, owner_member_id, mime, size_bytes, upload_status) values (%L, %L, %L, %L, %L, 1, %L)', current_setting('test.ha'), 'X', 'bon', current_setting('test.m_sara'), 'image/png', 'klaar')) is null then raise exception 'KG-T91: document direct op klaar ingevoegd'; end if;
  if not pg_temp.faalt(format('insert into public.documents (household_id, title, kind, owner_member_id, mime, size_bytes) values (%L, %L, %L, %L, %L, 1)', current_setting('test.ha'), 'X', 'bon', current_setting('test.m_sara'), 'image/svg+xml')) then raise exception 'KG-T91: SVG toegestaan'; end if;
  if not pg_temp.faalt(format('insert into public.documents (household_id, title, kind, owner_member_id, mime, size_bytes) values (%L, %L, %L, %L, %L, 10485761)', current_setting('test.ha'), 'X', 'bon', current_setting('test.m_sara'), 'image/png')) then raise exception 'KG-T91: groter dan 10 MB toegestaan'; end if;
  if not pg_temp.faalt(format('update public.possessions set field_status = %L where id = %L', '{"model": "bevestigd"}', p1)) then raise exception 'KG-T91: ongeldige veldstatus'; end if;
  update public.possessions set field_status = '{"model": "voorstel"}' where id = p1;
  reset role;
  if has_column_privilege('authenticated', 'public.documents', 'owner_user_id', 'select') or has_column_privilege('authenticated', 'public.possessions', 'owner_user_id', 'select')
     or has_table_privilege('authenticated', 'public.documents', 'delete') or has_table_privilege('authenticated', 'public.possessions', 'delete')
     or has_table_privilege('authenticated', 'public.document_links', 'delete') or has_table_privilege('anon', 'public.documents', 'select')
     or has_column_privilege('authenticated', 'public.documents', 'storage_path', 'update') then raise exception 'KG-T91: rechten te ruim'; end if;
  if (select owner_user_id from public.documents where id = d1) is distinct from current_setting('test.sara')::uuid then raise exception 'KG-T91: account van de eigenaar niet vastgelegd'; end if;
  if (select storage_path from public.documents where id = d1) <> current_setting('test.ha') || '/' || d1 || '/origineel' then raise exception 'KG-T91: pad niet vast'; end if;
  perform pg_temp.ok('KG-T91');
end $$;
set local role authenticated;

-- KG-T92 Storage-policies (via de poort): uploaden alleen naar het eigen 'wacht'-document op precies het vaste pad;
-- lezen alleen bij 'klaar', niet verwijderd en zichtbaar; nooit een pad van een ander huishouden, een ander bestand
-- of een verzonnen pad.
do $$ declare ha text := current_setting('test.ha'); hb text := current_setting('test.hb'); d1 text := current_setting('test.d1');
  d2 text := current_setting('test.d2'); pad1 text; pad2 text; begin
  pad1 := ha || '/' || d1 || '/origineel'; pad2 := ha || '/' || d2 || '/origineel';
  perform pg_temp.als('sara');
  if not private.documentobject_uploaden(pad1) then raise exception 'KG-T92: Sara mag haar wachtende document niet uploaden'; end if;
  if private.documentobject_lezen(pad1) then raise exception 'KG-T92: lezen vóór de bevestiging'; end if;
  if private.documentobject_uploaden(ha || '/' || d1 || '/anders') or private.documentobject_uploaden(ha || '/' || d1 || '/origineel/x')
     or private.documentobject_uploaden(hb || '/' || d1 || '/origineel') or private.documentobject_uploaden('../' || pad1)
     or private.documentobject_uploaden(ha || '/' || gen_random_uuid() || '/origineel') or private.documentobject_uploaden('niet-een-uuid/x/origineel') then raise exception 'KG-T92: upload naar een ander pad'; end if;
  perform pg_temp.als('tim');
  if private.documentobject_uploaden(pad1) then raise exception 'KG-T92: een ander uploadt in het document van Sara'; end if;
  perform pg_temp.als('bo');
  if private.documentobject_uploaden(pad1) or private.documentobject_lezen(pad1) then raise exception 'KG-T92: Bo uploadt of leest in HA'; end if;
  -- Bevestigd (zoals bevestig-upload doet): nu lezen, maar alleen wie het document mag zien.
  reset role;
  insert into storage.objects (bucket_id, name, metadata) values ('documenten', pad1, '{"size": 1000, "mimetype": "application/pdf"}'),
    ('documenten', pad2, '{"size": 2000, "mimetype": "application/pdf"}');
  if private.documenten_klaar(d1::uuid, 'application/pdf') <> 'klaar' or private.documenten_klaar(d2::uuid, 'application/pdf') <> 'klaar' then raise exception 'KG-T92: bevestigen mislukt'; end if;
  set local role authenticated;
  perform pg_temp.als('sara');
  if not private.documentobject_lezen(pad1) or not private.documentobject_lezen(pad2) then raise exception 'KG-T92: de eigenaar kan niet lezen'; end if;
  if private.documentobject_uploaden(pad1) then raise exception 'KG-T92: overschrijven van een bevestigd document'; end if;
  perform pg_temp.als('tim');
  if not private.documentobject_lezen(pad1) then raise exception 'KG-T92: een lid leest het gedeelde document niet'; end if;
  if private.documentobject_lezen(pad2) then raise exception 'KG-T92: een lid leest het persoonlijke document van een ander'; end if;
  perform pg_temp.als('bo');
  if private.documentobject_lezen(pad1) then raise exception 'KG-T92: Bo leest een document van HA via een bekend pad'; end if;
  -- In de prullenbak: niet meer te lezen.
  perform pg_temp.als('sara');
  update public.documents set deleted_at = now() where id = d1::uuid;
  if private.documentobject_lezen(pad1) then raise exception 'KG-T92: document in de prullenbak nog te lezen'; end if;
  update public.documents set deleted_at = null where id = d1::uuid;
  -- Catalogus: precies deze twee policies op storage.objects, voor authenticated, met de bucket en de poortfunctie.
  reset role;
  if (select count(*) from pg_policies where schemaname = 'storage') <> 2
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'documenten_lezen' and cmd = 'SELECT'
                    and roles = '{authenticated}' and qual like '%bucket_id = ''documenten''%' and qual like '%private.documentobject_lezen(name)%')
     or not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'documenten_uploaden' and cmd = 'INSERT'
                    and roles = '{authenticated}' and with_check like '%bucket_id = ''documenten''%' and with_check like '%private.documentobject_uploaden(name)%') then
    raise exception 'KG-T92: storage-policies wijken af';
  end if;
  perform pg_temp.ok('KG-T92');
end $$;
set local role authenticated;

-- KG-T93 Twee fasen en opruimen: alleen de service-rol bevestigt; zonder object of met een andere grootte of een ander
-- type wordt het 'mislukt'; de opruimronde geeft wezen, verlopen prullenbak en oude wachtende uploads, en wist die rijen.
-- De geplande ronde is niet via de API aan te roepen, en staat gepland waar pg_cron bestaat.
do $$ declare ha uuid := current_setting('test.ha')::uuid; ms uuid := current_setting('test.m_sara')::uuid;
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); c uuid := gen_random_uuid(); e uuid := gen_random_uuid(); wees text; paden text[]; n integer; begin
  perform pg_temp.als('sara');
  if not pg_temp.faalt(format('select public.documenten_klaar(%L, %L)', current_setting('test.d1'), 'application/pdf')) then raise exception 'KG-T93: authenticated bevestigt een upload'; end if;
  if not pg_temp.faalt('select * from public.documenten_op_te_ruimen()') then raise exception 'KG-T93: authenticated start de opruimronde'; end if;
  insert into public.documents (id, household_id, title, kind, owner_member_id, mime, size_bytes) values
    (a, ha, 'Zonder object', 'bon', ms, 'image/jpeg', 10), (b, ha, 'Verkeerde grootte', 'bon', ms, 'image/jpeg', 10),
    (c, ha, 'Oud wachtend', 'bon', ms, 'image/jpeg', 10), (e, ha, 'Lang weg', 'bon', ms, 'image/jpeg', 10);
  reset role;
  if private.documenten_klaar(a, 'image/jpeg') <> 'mislukt' then raise exception 'KG-T93: klaar zonder object'; end if;
  insert into storage.objects (bucket_id, name, metadata) values ('documenten', ha || '/' || b || '/origineel', '{"size": 11}');
  if private.documenten_klaar(b, 'image/jpeg') <> 'mislukt' then raise exception 'KG-T93: klaar met een andere grootte'; end if;
  if private.documenten_klaar(b, 'image/jpeg') <> 'onbekend' then raise exception 'KG-T93: een mislukt document opnieuw bevestigd'; end if;
  -- created_at is een vaste kolom: de tijd verschuiven zonder triggers (alleen in deze testtransactie).
  set local session_replication_role = replica;
  update public.documents set created_at = now() - interval '25 hours' where id = c;
  set local session_replication_role = origin;
  update public.documents set upload_status = 'klaar', deleted_at = now() - interval '31 days' where id = e;
  wees := ha || '/' || gen_random_uuid() || '/origineel';
  insert into storage.objects (bucket_id, name, metadata) values ('documenten', wees, '{"size": 1}');
  select array_agg(pad) into paden from private.documenten_op_te_ruimen();
  if not (wees = any (paden)) or not ((ha || '/' || c || '/origineel') = any (paden)) or not ((ha || '/' || e || '/origineel') = any (paden)) then raise exception 'KG-T93: opruimronde mist een pad: %', paden; end if;
  if (ha || '/' || current_setting('test.d1') || '/origineel') = any (paden) then raise exception 'KG-T93: opruimronde wist een actief document'; end if;
  if exists (select 1 from public.documents where id in (c, e)) then raise exception 'KG-T93: verlopen rijen niet gewist'; end if;
  if not exists (select 1 from public.documents where id = current_setting('test.d1')::uuid) then raise exception 'KG-T93: actief document gewist'; end if;
  if has_function_privilege('authenticated', 'private.documenten_klaar(uuid, text)', 'execute') or has_function_privilege('anon', 'public.documenten_op_te_ruimen()', 'execute') then raise exception 'KG-T93: serverfuncties via de API'; end if;
  if has_function_privilege('authenticated', 'private.documenten_opruimen_ronde()', 'execute') or has_function_privilege('anon', 'private.documenten_opruimen_ronde()', 'execute') then
    raise exception 'KG-T93: de geplande opruimronde via de API'; end if;
  if to_regnamespace('cron') is not null then
    execute $q$ select count(*) from cron.job where jobname = 'thuisplanner-documenten-opruimen' and schedule = '7 4 * * *'
      and command = 'select private.documenten_opruimen_ronde()' and active $q$ into n;
    if n <> 1 then raise exception 'KG-T93: de opruimronde staat niet gepland'; end if;
  end if;
  perform pg_temp.ok('KG-T93');
end $$;
set local role authenticated;

-- KG-T97 (privacyherstel tasks.possession_id, optie A) Taken zijn voor het hele huishouden zichtbaar, dus een taak hoort
-- alleen bij een gedeeld spul: ook de eigenaar koppelt geen taak aan het eigen persoonlijke spul (P1); de partner krijgt
-- dezelfde fout als bij een onbekend id (P2); gedeeld werkt (P3); persoonlijk maken maakt de koppeling meteen leeg en laat
-- de taak en andere taken staan (P4); weer delen brengt haar niet terug (P5); niet aan een spul in de prullenbak; ook de
-- service-rol niet (de regel geldt voor elke rol); geen possession_id die het lid niet kan lezen (P7); de eenmalige
-- opschoning raakt alleen koppelingen aan niet-gedeelde spullen (P8 opschoning).
do $$ declare ha uuid := current_setting('test.ha')::uuid; ms uuid := current_setting('test.m_sara')::uuid;
  p2 uuid := current_setting('test.p2')::uuid; q uuid := gen_random_uuid(); r uuid := gen_random_uuid();
  t0 uuid := gen_random_uuid(); t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid();
  voor bigint; n integer; begin
  perform pg_temp.als('sara');
  if pg_temp.fout(format('insert into public.tasks (household_id, title, possession_id) values (%L, %L, %L)', ha, 'Sieraad laten taxeren', p2)) is distinct from '42501' then raise exception 'KG-T97: eigenaar koppelt een taak aan het eigen persoonlijke spul'; end if;
  insert into public.possessions (id, household_id, name, owner_member_id) values (q, ha, 'Wasmachine', ms);
  insert into public.tasks (id, household_id, title) values (t0, ha, 'Losse taak');
  insert into public.tasks (id, household_id, title, possession_id) values (t1, ha, 'Filter wasmachine', q);
  perform pg_temp.als('tim');
  if pg_temp.fout(format('insert into public.tasks (household_id, title, possession_id) values (%L, %L, %L)', ha, 'x', p2))
     is distinct from pg_temp.fout(format('insert into public.tasks (household_id, title, possession_id) values (%L, %L, %L)', ha, 'x', gen_random_uuid())) then raise exception 'KG-T97: andere fout bij een persoonlijk spul dan bij een onbekend id'; end if;
  if (select possession_id from public.tasks where id = t1) is distinct from q then raise exception 'KG-T97: de partner ziet de koppeling aan een gedeeld spul niet'; end if;
  perform pg_temp.als('sara');
  voor := pg_temp.aantal(format('select 1 from public.tasks where household_id = %L', ha));
  update public.possessions set visibility = 'private' where id = q;
  perform pg_temp.als('tim');
  if (select possession_id from public.tasks where id = t1) is not null then raise exception 'KG-T97: koppeling blijft na persoonlijk maken'; end if;
  if (select title from public.tasks where id = t1) is distinct from 'Filter wasmachine' or not exists (select 1 from public.tasks where id = t0)
     or pg_temp.aantal(format('select 1 from public.tasks where household_id = %L', ha)) <> voor then raise exception 'KG-T97: persoonlijk maken raakt de taken zelf'; end if;
  if exists (select 1 from public.tasks t where t.possession_id is not null and not exists (select 1 from public.possessions p where p.id = t.possession_id)) then raise exception 'KG-T97: de partner ziet een possession_id die hij niet kan lezen'; end if;
  perform pg_temp.als('sara');
  update public.possessions set visibility = 'household' where id = q;
  if (select possession_id from public.tasks where id = t1) is not null then raise exception 'KG-T97: koppeling komt terug na weer delen'; end if;
  update public.possessions set deleted_at = now() where id = q;
  if pg_temp.fout(format('update public.tasks set possession_id = %L where id = %L', q, t1)) is distinct from '42501' then raise exception 'KG-T97: taak aan een spul in de prullenbak'; end if;
  update public.possessions set deleted_at = null where id = q;
  reset role;
  if pg_temp.fout(format('insert into public.tasks (household_id, title, possession_id) values (%L, %L, %L)', ha, 'Dienst', p2)) is distinct from '42501' then raise exception 'KG-T97: een rol buiten de API koppelt aan een persoonlijk spul'; end if;
  -- De opschoning: een oude koppeling aan een persoonlijk spul verdwijnt, een gedeelde en een losse taak blijven.
  insert into public.possessions (id, household_id, name, owner_member_id) values (r, ha, 'Boor', ms);
  alter table public.tasks disable trigger tasks_possession_refs;
  insert into public.tasks (id, household_id, title, possession_id) values (t2, ha, 'Oud: sieraad', p2), (t3, ha, 'Oud: boor', r);
  alter table public.tasks enable trigger tasks_possession_refs;
  voor := (select count(*) from public.tasks where household_id = ha);
  n := private.spullen_taakkoppelingen_opschonen();
  if n <> 1 or (select possession_id from public.tasks where id = t2) is not null then raise exception 'KG-T97: de opschoning laat een koppeling aan een persoonlijk spul staan'; end if;
  if (select possession_id from public.tasks where id = t3) is distinct from r or (select title from public.tasks where id = t2) <> 'Oud: sieraad'
     or (select count(*) from public.tasks where household_id = ha) <> voor or not exists (select 1 from public.tasks where id = t0) then raise exception 'KG-T97: de opschoning raakt meer dan de koppelingen aan niet-gedeelde spullen'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T97');
end $$;
set local role authenticated;

-- KG-T98 (Plannen, besluit 18; gate 9 voor het domein plannen) Gedeeld binnen het huishouden: ieder actief lid leest en
-- wijzigt plannen en onderdelen; een ander huishouden en anon zien niets en koppelen niets. Een taak hoort bij hoogstens
-- één context (vakantie óf plan); een onderdeel hoort bij hetzelfde plan; wie een plan oppakt, is een actief lid; niet
-- koppelen aan een verwijderd plan; afvinken maakt Bezig leeg; geen delete-recht; een plan verwijderen laat de taken
-- standaard los staan, of neemt ze mee; terugzetten zet precies dat terug; een onderdeel verwijderen houdt de taken in
-- het plan; seintjes alleen {t, id, v, op}.
do $$ declare ha uuid := current_setting('test.ha')::uuid; hb uuid := current_setting('test.hb')::uuid;
  ms uuid := current_setting('test.m_sara')::uuid; mt uuid := current_setting('test.m_tim')::uuid; mb uuid := current_setting('test.m_bo')::uuid;
  pl1 uuid := gen_random_uuid(); pl2 uuid := gen_random_uuid(); s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); t3 uuid := gen_random_uuid(); trip uuid := gen_random_uuid();
  pb uuid := gen_random_uuid(); v integer; r record; m record; begin
  perform pg_temp.als('sara');
  insert into public.plans (id, household_id, title, member_ids) values (pl1, ha, 'Zolder verbouwen', array[ms, mt]);
  insert into public.plans (id, household_id, title) values (pl2, ha, 'Schuur opruimen');
  insert into public.plan_sections (id, household_id, plan_id, name, position) values (s1, ha, pl1, 'Voorbereiding', 1), (s2, ha, pl2, 'Afvoeren', 1);
  insert into public.tasks (id, household_id, title, plan_id, plan_section_id) values (t1, ha, 'Isolatie bestellen', pl1, s1);
  insert into public.tasks (id, household_id, title, plan_id) values (t2, ha, 'Vloer leggen', pl1), (t3, ha, 'Planken weg', pl2);
  insert into public.trips (id, household_id, name) values (trip, ha, 'Texel');
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, plan_id, plan_section_id) values (%L, %L, %L, %L)', ha, 'x', pl1, s2)) then raise exception 'KG-T98: een onderdeel van een ander plan'; end if;
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, plan_section_id) values (%L, %L, %L)', ha, 'x', s1)) then raise exception 'KG-T98: een onderdeel zonder plan'; end if;
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, plan_id, trip_id) values (%L, %L, %L, %L)', ha, 'x', pl1, trip)) then raise exception 'KG-T98: een taak in een vakantie en een plan tegelijk'; end if;
  if not pg_temp.faalt(format('insert into public.plans (household_id, title, member_ids) values (%L, %L, %L)', ha, 'x', array[mb])) then raise exception 'KG-T98: een lid van een ander huishouden pakt een plan op'; end if;
  if not pg_temp.faalt(format('delete from public.plans where id = %L', pl2)) then raise exception 'KG-T98: delete-recht op plannen'; end if;
  -- Bezig en afvinken: afgerond is alleen done_on.
  update public.tasks set started_on = current_date where id = t2;
  if (select started_on from public.tasks where id = t2) is null then raise exception 'KG-T98: Bezig niet bewaard'; end if;
  update public.tasks set done_on = current_date, done_by_member_id = ms where id = t2;
  if (select started_on from public.tasks where id = t2) is not null then raise exception 'KG-T98: Bezig blijft staan na afvinken'; end if;
  -- Tim (lid) leest en wijzigt.
  perform pg_temp.als('tim');
  if pg_temp.aantal(format('select 1 from public.plans where household_id = %L', ha)) <> 2 or pg_temp.aantal(format('select 1 from public.plan_sections where household_id = %L', ha)) <> 2 then raise exception 'KG-T98: Tim ziet de plannen niet'; end if;
  if (select plan_section_id from public.tasks where id = t1) is distinct from s1 then raise exception 'KG-T98: Tim ziet het onderdeel van de taak niet'; end if;
  if pg_temp.geraakt(format('update public.plans set title = %L where id = %L', 'Zolder', pl1)) <> 1 then raise exception 'KG-T98: Tim wijzigt een gedeeld plan niet'; end if;
  -- Bo (ander huishouden) en anon: niets.
  perform pg_temp.als('bo');
  if pg_temp.aantal(format('select 1 from public.plans where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.plan_sections where household_id = %L', ha)) <> 0 then raise exception 'KG-T98: Bo ziet plannen van HA'; end if;
  if pg_temp.geraakt(format('update public.plans set title = %L where id = %L', 'Gekaapt', pl1)) <> 0 then raise exception 'KG-T98: Bo wijzigt een plan van HA'; end if;
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, plan_id) values (%L, %L, %L)', hb, 'x', pl1)) then raise exception 'KG-T98: taak van HB in een plan van HA'; end if;
  if not pg_temp.faalt(format('insert into public.plan_sections (household_id, plan_id, name) values (%L, %L, %L)', hb, pl1, 'x')) then raise exception 'KG-T98: onderdeel van HB in een plan van HA'; end if;
  if not pg_temp.faalt(format('insert into public.plans (household_id, title) values (%L, %L)', ha, 'Indringer')) then raise exception 'KG-T98: Bo maakt een plan in HA'; end if;
  if pg_temp.fout(format('select public.delete_plan(%L, %L, 1)', ha, pl2)) is distinct from '42501' then raise exception 'KG-T98: Bo verwijdert een plan van HA'; end if;
  insert into public.plans (id, household_id, title) values (pb, hb, 'Buren');
  reset role;
  set local role anon;
  if not pg_temp.faalt('select 1 from public.plans') then raise exception 'KG-T98: anon leest plannen'; end if;
  reset role;
  set local role authenticated;
  -- Onderdeel verwijderen: de taak blijft in het plan.
  perform pg_temp.als('sara');
  perform public.delete_plan_section(ha, s1, (select version from public.plan_sections where id = s1));
  if (select plan_id from public.tasks where id = t1) is distinct from pl1 or (select plan_section_id from public.tasks where id = t1) is not null then raise exception 'KG-T98: onderdeel verwijderen raakt de taak verkeerd'; end if;
  -- Plan verwijderen, standaard: de taken blijven als losse taken; een verkeerde versie verandert niets.
  if pg_temp.fout(format('select public.delete_plan(%L, %L, 999)', ha, pl1)) is distinct from 'PT409' then raise exception 'KG-T98: verwijderen met een oude versie'; end if;
  perform public.delete_plan(ha, pl1, (select version from public.plans where id = pl1));
  if (select deleted_at from public.plans where id = pl1) is null or exists (select 1 from public.tasks where id in (t1, t2) and (plan_id is not null or deleted_at is not null)) then raise exception 'KG-T98: plan verwijderen laat de taken niet los staan'; end if;
  if not pg_temp.faalt(format('insert into public.tasks (household_id, title, plan_id) values (%L, %L, %L)', ha, 'x', pl1)) then raise exception 'KG-T98: een taak in een verwijderd plan'; end if;
  -- Plan en taken: samen weg, en samen terug.
  v := (select version from public.plans where id = pl2);
  select * into r from public.delete_plan(ha, pl2, v, true);
  if (select deleted_at from public.tasks where id = t3) is null or (select deleted_at from public.plan_sections where id = s2) is null then raise exception 'KG-T98: plan en taken niet samen verwijderd'; end if;
  perform public.restore_plan(ha, pl2, r.version);
  if (select deleted_at from public.plans where id = pl2) is not null or (select deleted_at from public.tasks where id = t3) is not null
     or (select deleted_at from public.plan_sections where id = s2) is not null or (select plan_id from public.tasks where id = t3) is distinct from pl2 then raise exception 'KG-T98: terugzetten zet niet alles terug'; end if;
  -- Seintjes: alleen {t, id, v, op}.
  reset role;
  for m in select payload from realtime.messages where payload->>'t' in ('plans', 'plan_sections') loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T98: seintje bevat meer dan t/id/v/op'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'t' = 'plans' and payload->>'id' = pl1::text) then raise exception 'KG-T98: geen seintje over een plan'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T98');
end $$;
set local role authenticated;

-- KG-T99 (besluit 20; gate 9 voor het domein voorkeuren) Persoonlijke voorkeuren zijn strikt per account: alleen het eigen
-- account leest de eigen rij, ook een ander lid of de eigenaar van hetzelfde huishouden niet; schrijven alleen via
-- set_preference en reset_preferences, per sleutel; alleen bekende sleutels en waarden (geen vrije tekst); het Overzicht is
-- nooit leeg; herstellen raakt alleen de eigen weergavesleutels; zonder geldige sessie of als anon niets; de rij verdwijnt
-- met het account.
do $$ declare us uuid := current_setting('test.sara')::uuid; ut uuid := current_setting('test.tim')::uuid;
  weg uuid := gen_random_uuid(); r record; begin
  perform pg_temp.als('sara');
  if pg_temp.aantal('select 1 from public.account_preferences') <> 0 then raise exception 'KG-T99: een rij zonder iets in te stellen'; end if;
  select * into r from public.set_preference('startscherm', '"agenda"');
  if r.prefs <> '{"startscherm": "agenda"}'::jsonb or r.version <> 1 then raise exception 'KG-T99: eerste voorkeur niet bewaard (%)', r.prefs; end if;
  select * into r from public.set_preference('agenda.wie', '"ik"');
  if r.prefs <> '{"startscherm": "agenda", "agenda.wie": "ik"}'::jsonb or r.version <> 2 then raise exception 'KG-T99: tweede sleutel overschrijft de eerste (%)', r.prefs; end if;
  if pg_temp.fout($q$select public.set_preference('kleur', '"rood"')$q$) is distinct from '22023' then raise exception 'KG-T99: onbekende sleutel'; end if;
  if pg_temp.fout($q$select public.set_preference('startscherm', '"spullen"')$q$) is distinct from '22023' then raise exception 'KG-T99: onbekende waarde'; end if;
  if pg_temp.fout($q$select public.set_preference('overzicht.taken', '"nee"')$q$) is distinct from '22023' then raise exception 'KG-T99: tekst in plaats van aan/uit'; end if;
  if pg_temp.fout($q$select public.set_preference('startscherm', null)$q$) is distinct from '22023' then raise exception 'KG-T99: lege waarde'; end if;
  perform public.set_preference('overzicht.afspraken', 'false');
  perform public.set_preference('overzicht.boodschappen', 'false');
  perform public.set_preference('overzicht.verder', 'false');
  if pg_temp.fout($q$select public.set_preference('overzicht.taken', 'false')$q$) is distinct from '22023' then raise exception 'KG-T99: het laatste onderdeel van het Overzicht kan uit'; end if;
  -- Alleen via de functies: geen insert, update of delete op de tabel zelf.
  if not pg_temp.faalt(format('insert into public.account_preferences (user_id, prefs) values (%L, %L)', us, '{}')) then raise exception 'KG-T99: direct invoegen'; end if;
  if not pg_temp.faalt($q$update public.account_preferences set prefs = '{}'$q$) then raise exception 'KG-T99: direct wijzigen'; end if;
  if not pg_temp.faalt('delete from public.account_preferences') then raise exception 'KG-T99: direct verwijderen'; end if;
  -- Het account-ID is niet leesbaar (P4), ook niet in een filter.
  if not pg_temp.faalt('select user_id from public.account_preferences') then raise exception 'KG-T99: user_id leesbaar'; end if;
  if not pg_temp.faalt(format('select prefs from public.account_preferences where user_id = %L', us)) then raise exception 'KG-T99: filteren op user_id'; end if;
  -- Tim (lid van hetzelfde huishouden) ziet niets van Sara en schrijft alleen zijn eigen rij.
  perform pg_temp.als('tim');
  if pg_temp.aantal('select 1 from public.account_preferences') <> 0 then raise exception 'KG-T99: een gezinslid leest andermans voorkeuren'; end if;
  perform public.set_preference('agenda.weergave', '"maand"');
  if pg_temp.aantal('select 1 from public.account_preferences') <> 1
     or (select prefs from public.account_preferences) <> '{"agenda.weergave": "maand"}'::jsonb then raise exception 'KG-T99: eigen rij niet (alleen) zichtbaar'; end if;
  -- Sara (eigenaar van het huishouden) ziet alleen haar eigen rij, en herstellen raakt alleen haar eigen weergave.
  perform pg_temp.als('sara');
  if pg_temp.aantal('select 1 from public.account_preferences') <> 1
     or (select prefs from public.account_preferences) ? 'agenda.weergave' then raise exception 'KG-T99: de eigenaar leest de voorkeuren van een lid'; end if;
  -- Agenda 2.0 (migratie 20261215120000): de indeling van de agenda is "a" of "b" en hoort bij de weergave.
  if pg_temp.fout($q$select public.set_preference('agenda.stijl', '"c"')$q$) is distinct from '22023' then raise exception 'KG-T99: onbekende indeling van de agenda'; end if;
  select * into r from public.set_preference('agenda.stijl', '"a"');
  if r.prefs ->> 'agenda.stijl' is distinct from 'a' then raise exception 'KG-T99: indeling van de agenda niet bewaard (%)', r.prefs; end if;
  select * into r from public.reset_preferences('weergave');
  if r.prefs <> '{}'::jsonb then raise exception 'KG-T99: herstellen laat weergavesleutels staan (%)', r.prefs; end if;
  if pg_temp.fout($q$select public.reset_preferences('alles')$q$) is distinct from '22023' then raise exception 'KG-T99: onbekende herstelkeuze'; end if;
  -- Zonder geldige code-sessie (de poort): niets lezen, niets schrijven.
  perform pg_temp.als_met('tim', '[{"method": "password", "timestamp": 1}]'::jsonb, current_setting('test.tim'));
  if pg_temp.aantal('select 1 from public.account_preferences') <> 0 then raise exception 'KG-T99: lezen zonder geldige sessie'; end if;
  if pg_temp.fout($q$select public.set_preference('startscherm', '"agenda"')$q$) is distinct from 'TPA01' then raise exception 'KG-T99: schrijven zonder geldige sessie'; end if;
  reset role;
  if (select prefs from public.account_preferences where user_id = ut) <> '{"agenda.weergave": "maand"}'::jsonb then raise exception 'KG-T99: herstellen of de poort raakte de rij van een ander'; end if;
  set local role anon;
  if not pg_temp.faalt('select 1 from public.account_preferences') then raise exception 'KG-T99: anon leest voorkeuren'; end if;
  if not pg_temp.faalt($q$select public.set_preference('startscherm', '"agenda"')$q$) then raise exception 'KG-T99: anon schrijft voorkeuren'; end if;
  -- De rij verdwijnt met het account.
  reset role;
  insert into auth.users (id, email) values (weg, 'weg@test.invalid');
  insert into public.account_preferences (user_id, prefs) values (weg, '{"startscherm": "taken"}');
  delete from auth.users where id = weg;
  if exists (select 1 from public.account_preferences where user_id = weg) then raise exception 'KG-T99: voorkeuren blijven na het verwijderen van het account'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T99');
end $$;
set local role authenticated;

-- KG-T100 (P7c, wanneer vakantietaken zichtbaar worden; gate 9 voor deze uitbreidingen van de domeinen Vakanties en taken)
-- trips.task_visibility en tasks.trip_visibility: een nieuwe vakantie krijgt 'two_weeks' (B2) en een nieuwe taak null (volg
-- de vakantie), ook als een oude client de kolommen niet meestuurt; de check weigert een onbekende code op beide tabellen;
-- ieder actief lid wijzigt beide velden (kolomrecht), een buitenstaander, een gearchiveerd lid en anon niet; een update van
-- alleen de titel laat de keuze staan; een wijziging verhoogt de versie; verbergen is geen afscherming: een taak met
-- 'trip_only' blijft voor elk actief lid leesbaar (ook in to_jsonb, zoals de export); seintjes alleen {t, id, v, op}.
do $$ declare h uuid := current_setting('test.hv')::uuid; vt uuid := gen_random_uuid(); tk uuid := gen_random_uuid(); v integer; m record; begin
  perform pg_temp.als('vera');
  -- Een oude client: insert zonder de nieuwe kolommen.
  insert into public.trips (id, household_id, name, start_date) values (vt, h, 'Zichtbaarheid', '2027-07-12');
  insert into public.tasks (id, household_id, title, trip_id) values (tk, h, 'Oppas regelen', vt);
  if (select task_visibility from public.trips where id = vt) is distinct from 'two_weeks' then raise exception 'KG-T100: een nieuwe vakantie krijgt niet two_weeks'; end if;
  if (select trip_visibility from public.tasks where id = tk) is not null then raise exception 'KG-T100: een nieuwe taak volgt de vakantie niet (null)'; end if;
  -- De check: alleen de zeven codes; op trips nooit null.
  if not pg_temp.faalt(format($q$ insert into public.trips (household_id, name, task_visibility) values (%L, 'X', 'morgen') $q$, h)) then raise exception 'KG-T100: onbekende code op trips toegestaan'; end if;
  if not pg_temp.faalt(format($q$ update public.trips set task_visibility = null where id = %L $q$, vt)) then raise exception 'KG-T100: task_visibility null toegestaan'; end if;
  if not pg_temp.faalt(format($q$ update public.tasks set trip_visibility = 'morgen' where id = %L $q$, tk)) then raise exception 'KG-T100: onbekende code op tasks toegestaan'; end if;
  if not pg_temp.faalt(format($q$ update public.tasks set trip_visibility = '' where id = %L $q$, tk)) then raise exception 'KG-T100: lege code op tasks toegestaan'; end if;
  -- Alle zeven codes kunnen, op beide tabellen (en null op tasks).
  for m in select unnest(array['immediately', 'month', 'two_weeks', 'week', 'day', 'departure', 'trip_only']) as c loop
    if pg_temp.faalt(format('update public.trips set task_visibility = %L where id = %L', m.c, vt)) then raise exception 'KG-T100: code % op trips geweigerd', m.c; end if;
    if pg_temp.faalt(format('update public.tasks set trip_visibility = %L where id = %L', m.c, tk)) then raise exception 'KG-T100: code % op tasks geweigerd', m.c; end if;
  end loop;
  if pg_temp.faalt(format('update public.tasks set trip_visibility = null where id = %L', tk)) then raise exception 'KG-T100: null op tasks geweigerd'; end if;
  -- Wout (gewoon lid) wijzigt beide velden; de versie loopt op.
  perform pg_temp.als('wout');
  v := (select version from public.trips where id = vt);
  if pg_temp.faalt(format($q$ update public.trips set task_visibility = 'week' where id = %L $q$, vt)) then raise exception 'KG-T100: lid kan task_visibility niet wijzigen'; end if;
  if (select version from public.trips where id = vt) <> v + 1 or (select task_visibility from public.trips where id = vt) <> 'week' then raise exception 'KG-T100: task_visibility niet bewaard of versie niet verhoogd'; end if;
  v := (select version from public.tasks where id = tk);
  if pg_temp.faalt(format($q$ update public.tasks set trip_visibility = 'trip_only' where id = %L $q$, tk)) then raise exception 'KG-T100: lid kan trip_visibility niet wijzigen'; end if;
  if (select version from public.tasks where id = tk) <> v + 1 or (select trip_visibility from public.tasks where id = tk) <> 'trip_only' then raise exception 'KG-T100: trip_visibility niet bewaard of versie niet verhoogd'; end if;
  -- Een update van alleen de titel (een oude client) laat de keuzes staan.
  update public.tasks set title = 'Oppas vragen' where id = tk;
  update public.trips set name = 'Zichtbaarheid 2' where id = vt;
  if (select trip_visibility from public.tasks where id = tk) <> 'trip_only' or (select task_visibility from public.trips where id = vt) <> 'week' then raise exception 'KG-T100: een titelwijziging raakt de keuze'; end if;
  -- Verbergen is geen afscherming: Vera en Wout lezen de taak met trip_only, ook als geheel (to_jsonb, zoals de export).
  if pg_temp.aantal(format('select 1 from public.tasks where id = %L', tk)) <> 1 then raise exception 'KG-T100: lid leest een taak met trip_only niet'; end if;
  if (select to_jsonb(t) ->> 'trip_visibility' from public.tasks t where id = tk) is distinct from 'trip_only' or (select to_jsonb(x) ->> 'task_visibility' from public.trips x where id = vt) is distinct from 'week' then raise exception 'KG-T100: de kolommen gaan niet mee in het geheel van de rij'; end if;
  perform pg_temp.als('vera');
  if pg_temp.aantal(format('select 1 from public.tasks where id = %L and trip_visibility = %L', tk, 'trip_only')) <> 1 then raise exception 'KG-T100: eigenaar leest een taak met trip_only niet'; end if;
  -- Otto (ander huishouden) en Xan (gearchiveerd): niets lezen, niets wijzigen.
  perform pg_temp.als('otto');
  if pg_temp.aantal(format('select 1 from public.tasks where id = %L', tk)) <> 0 then raise exception 'KG-T100: buitenstaander leest de taak'; end if;
  if pg_temp.geraakt(format($q$ update public.trips set task_visibility = 'immediately' where id = %L $q$, vt)) <> 0 then raise exception 'KG-T100: buitenstaander wijzigt task_visibility'; end if;
  if pg_temp.geraakt(format($q$ update public.tasks set trip_visibility = null where id = %L $q$, tk)) <> 0 then raise exception 'KG-T100: buitenstaander wijzigt trip_visibility'; end if;
  if not pg_temp.faalt(format($q$ insert into public.tasks (household_id, title, trip_visibility) values (%L, 'Inbraak', 'week') $q$, h)) then raise exception 'KG-T100: buitenstaander maakt een taak'; end if;
  perform pg_temp.als('xan');
  if pg_temp.aantal(format('select 1 from public.tasks where id = %L', tk)) <> 0 then raise exception 'KG-T100: gearchiveerd lid leest de taak'; end if;
  if pg_temp.geraakt(format($q$ update public.trips set task_visibility = 'immediately' where id = %L $q$, vt)) <> 0 then raise exception 'KG-T100: gearchiveerd lid wijzigt task_visibility'; end if;
  if pg_temp.geraakt(format($q$ update public.tasks set trip_visibility = null where id = %L $q$, tk)) <> 0 then raise exception 'KG-T100: gearchiveerd lid wijzigt trip_visibility'; end if;
  reset role;
  set local role anon;
  if not pg_temp.faalt(format($q$ update public.tasks set trip_visibility = null where id = %L $q$, tk)) then raise exception 'KG-T100: anon wijzigt trip_visibility'; end if;
  if not pg_temp.faalt('select trip_visibility from public.tasks') then raise exception 'KG-T100: anon leest trip_visibility'; end if;
  reset role;
  -- Kolomrechten: precies insert en update voor authenticated, niets voor anon.
  if not (has_column_privilege('authenticated', 'public.trips', 'task_visibility', 'INSERT') and has_column_privilege('authenticated', 'public.trips', 'task_visibility', 'UPDATE')
          and has_column_privilege('authenticated', 'public.tasks', 'trip_visibility', 'INSERT') and has_column_privilege('authenticated', 'public.tasks', 'trip_visibility', 'UPDATE')) then raise exception 'KG-T100: kolomrecht ontbreekt voor authenticated'; end if;
  if has_column_privilege('anon', 'public.trips', 'task_visibility', 'UPDATE') or has_column_privilege('anon', 'public.tasks', 'trip_visibility', 'UPDATE')
     or has_column_privilege('anon', 'public.tasks', 'trip_visibility', 'SELECT') then raise exception 'KG-T100: anon heeft een kolomrecht'; end if;
  -- Seintjes: alleen {t, id, v, op}, en er is er een over deze wijzigingen.
  for m in select payload from realtime.messages where payload->>'t' in ('trips', 'tasks') and payload->>'id' in (vt::text, tk::text) loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T100: seintje bevat meer dan t/id/v/op'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'t' = 'tasks' and payload->>'id' = tk::text)
     or not exists (select 1 from realtime.messages where payload->>'t' = 'trips' and payload->>'id' = vt::text) then raise exception 'KG-T100: geen seintje over de wijziging'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T100');
end $$;
set local role authenticated;

-- KG-T110 (Notities, besluit 22; gate 9 voor het domein notities) Gedeeld: ieder actief lid leest en wijzigt notitie,
-- regels en koppelingen. Privé: alleen de eigenaar, ook niet de eigenaar van het huishouden, langs geen enkel pad (lezen,
-- wijzigen, regel, koppeling, pin, seintje). Een ander huishouden en anon zien niets en koppelen niets. Alleen de eigenaar
-- wisselt privé/gedeeld; de server bepaalt wie en wanneer afvinkt; pins zijn persoonlijk; geen delete-recht; hoogstens 200
-- regels; verwijderen is markeren en na 30 dagen wist de ronde definitief.
do $$ declare ha uuid := current_setting('test.ha')::uuid; hb uuid := current_setting('test.hb')::uuid;
  ms uuid := current_setting('test.m_sara')::uuid; mt uuid := current_setting('test.m_tim')::uuid; mb uuid := current_setting('test.m_bo')::uuid;
  ng uuid := gen_random_uuid(); np uuid := gen_random_uuid(); nb uuid := gen_random_uuid();
  ig uuid := gen_random_uuid(); ip uuid := gen_random_uuid(); lg uuid := gen_random_uuid(); lp uuid := gen_random_uuid();
  pin uuid := gen_random_uuid(); trip uuid := gen_random_uuid(); trip2 uuid := gen_random_uuid(); pl uuid := gen_random_uuid();
  tripb uuid := gen_random_uuid(); trip3 uuid := gen_random_uuid(); n integer; m record; begin
  perform pg_temp.als('sara');
  insert into public.trips (id, household_id, name) values (trip, ha, 'Frankrijk'), (trip2, ha, 'Weg'), (trip3, ha, 'Ardennen');
  insert into public.plans (id, household_id, title) values (pl, ha, 'Kerst');
  update public.trips set deleted_at = now() where id = trip2;
  -- Gedeelde notitie van Sara, privénotitie van Tim. insert ... returning is hoe PostgREST toevoegt.
  insert into public.notes (id, household_id, title, owner_member_id) values (ng, ha, 'AH Kerstdorp', ms) returning version into n;
  if (select visibility from public.notes where id = ng) <> 'household' then raise exception 'KG-T110: een nieuwe notitie is niet standaard gedeeld'; end if;
  insert into public.note_items (id, household_id, note_id, name) values (ig, ha, ng, 'Kerk') returning version into n;
  if not pg_temp.faalt(format('insert into public.notes (household_id, title, owner_member_id) values (%L, %L, %L)', ha, 'x', mt)) then raise exception 'KG-T110: een notitie op naam van een ander'; end if;
  if not pg_temp.faalt('select owner_user_id from public.notes') then raise exception 'KG-T110: account-id leesbaar'; end if;
  perform pg_temp.als('tim');
  insert into public.notes (id, household_id, title, body, owner_member_id, visibility) values (np, ha, 'Cadeau voor Sara', 'ring', mt, 'private') returning version into n;
  insert into public.note_items (id, household_id, note_id, name) values (ip, ha, np, 'Ring') returning version into n;
  insert into public.note_links (id, household_id, note_id, target) values (lp, ha, np, 'shopping') returning version into n;
  -- Gedeeld: Tim leest en wijzigt de notitie van Sara; de server zet wie en wanneer afvinkt.
  if pg_temp.aantal(format('select 1 from public.notes where id = %L', ng)) <> 1 or pg_temp.aantal(format('select 1 from public.note_items where id = %L', ig)) <> 1 then raise exception 'KG-T110: Tim ziet de gedeelde notitie niet'; end if;
  if pg_temp.geraakt(format('update public.notes set body = %L where id = %L', 'bij de kassa', ng)) <> 1 then raise exception 'KG-T110: Tim wijzigt de gedeelde notitie niet'; end if;
  update public.note_items set checked_at = '2000-01-01' where id = ig;
  if (select checked_by_member_id from public.note_items where id = ig) is distinct from mt or (select checked_at from public.note_items where id = ig) < now() - interval '1 minute' then raise exception 'KG-T110: afvinken niet door de server gezet'; end if;
  if not pg_temp.faalt(format('update public.note_items set checked_by_member_id = %L where id = %L', ms, ig)) then raise exception 'KG-T110: afvinker te kiezen'; end if;
  if not pg_temp.faalt(format('update public.notes set visibility = %L where id = %L', 'private', ng)) then raise exception 'KG-T110: niet-eigenaar maakt een notitie privé'; end if;
  if not pg_temp.faalt(format('update public.notes set owner_member_id = %L where id = %L', mt, ng)) then raise exception 'KG-T110: eigenaar gewijzigd'; end if;
  if not pg_temp.faalt(format('update public.note_items set note_id = %L where id = %L', np, ig)) then raise exception 'KG-T110: regel verhuisd naar een andere notitie'; end if;
  -- Koppelen: bestaand doel in het eigen huishouden, hoogstens één actuele koppeling per doel.
  insert into public.note_links (id, household_id, note_id, target) values (lg, ha, ng, 'shopping') returning version into n;
  insert into public.note_links (household_id, note_id, target, trip_id) values (ha, ng, 'trip', trip);
  insert into public.note_links (household_id, note_id, target, plan_id) values (ha, ng, 'plan', pl);
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target) values (%L, %L, %L)', ha, ng, 'shopping')) then raise exception 'KG-T110: dubbele koppeling'; end if;
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target, trip_id) values (%L, %L, %L, %L)', ha, ng, 'trip', trip2)) then raise exception 'KG-T110: koppelen aan een verwijderde vakantie'; end if;
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target) values (%L, %L, %L)', ha, ng, 'trip')) then raise exception 'KG-T110: vakantiekoppeling zonder vakantie'; end if;
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target, trip_id, plan_id) values (%L, %L, %L, %L, %L)', ha, ng, 'trip', trip3, pl)) then raise exception 'KG-T110: twee doelen in één koppeling'; end if;
  update public.note_links set deleted_at = now() where id = lg;
  update public.note_links set deleted_at = null where id = lg;
  -- Vastpinnen is persoonlijk.
  insert into public.note_pins (id, household_id, note_id, member_id) values (pin, ha, ng, mt) returning version into n;
  if not pg_temp.faalt(format('insert into public.note_pins (household_id, note_id, member_id) values (%L, %L, %L)', ha, ng, ms)) then raise exception 'KG-T110: een pin op naam van een ander'; end if;
  perform pg_temp.als('sara');
  if pg_temp.aantal(format('select 1 from public.note_pins where id = %L', pin)) <> 0 then raise exception 'KG-T110: Sara ziet de pin van Tim'; end if;
  if pg_temp.geraakt(format('update public.note_pins set pinned = false where id = %L', pin)) <> 0 then raise exception 'KG-T110: Sara wijzigt de pin van Tim'; end if;
  -- Privé: Sara (eigenaar van het huishouden) ziet en raakt niets.
  if pg_temp.aantal(format('select 1 from public.notes where id = %L', np)) <> 0 or pg_temp.aantal(format('select 1 from public.note_items where note_id = %L', np)) <> 0 or pg_temp.aantal(format('select 1 from public.note_links where note_id = %L', np)) <> 0 then raise exception 'KG-T110: Sara ziet de privénotitie van Tim'; end if;
  if pg_temp.geraakt(format('update public.notes set title = %L where id = %L', 'x', np)) <> 0 or pg_temp.geraakt(format('update public.note_items set name = %L where id = %L', 'x', ip)) <> 0 or pg_temp.geraakt(format('update public.note_links set deleted_at = now() where id = %L', lp)) <> 0 then raise exception 'KG-T110: Sara wijzigt de privénotitie van Tim'; end if;
  if not pg_temp.faalt(format('insert into public.note_items (household_id, note_id, name) values (%L, %L, %L)', ha, np, 'x')) then raise exception 'KG-T110: Sara voegt een regel toe aan een privénotitie'; end if;
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target, trip_id) values (%L, %L, %L, %L)', ha, np, 'trip', trip)) then raise exception 'KG-T110: Sara koppelt een privénotitie'; end if;
  if not pg_temp.faalt(format('insert into public.note_pins (household_id, note_id, member_id) values (%L, %L, %L)', ha, np, ms)) then raise exception 'KG-T110: Sara pint een privénotitie'; end if;
  if not pg_temp.faalt(format('delete from public.notes where id = %L', ng)) or not pg_temp.faalt(format('delete from public.note_items where id = %L', ig)) then raise exception 'KG-T110: delete-recht op notities'; end if;
  -- Ander huishouden en anon.
  perform pg_temp.als('bo');
  if pg_temp.aantal(format('select 1 from public.notes where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.note_items where household_id = %L', ha)) <> 0
     or pg_temp.aantal(format('select 1 from public.note_links where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.note_pins where household_id = %L', ha)) <> 0 then raise exception 'KG-T110: Bo ziet notities van HA'; end if;
  if pg_temp.geraakt(format('update public.notes set title = %L where id = %L', 'x', ng)) <> 0 then raise exception 'KG-T110: Bo wijzigt een notitie van HA'; end if;
  if not pg_temp.faalt(format('insert into public.notes (household_id, title, owner_member_id) values (%L, %L, %L)', ha, 'x', mb)) then raise exception 'KG-T110: Bo maakt een notitie in HA'; end if;
  if not pg_temp.faalt(format('insert into public.note_items (household_id, note_id, name) values (%L, %L, %L)', hb, ng, 'x')) then raise exception 'KG-T110: regel van HB in een notitie van HA'; end if;
  insert into public.notes (id, household_id, title, owner_member_id) values (nb, hb, 'Buren', mb);
  insert into public.trips (id, household_id, name) values (tripb, hb, 'Buurreis');
  if not pg_temp.faalt(format('insert into public.note_links (household_id, note_id, target, trip_id) values (%L, %L, %L, %L)', hb, nb, 'trip', trip)) then raise exception 'KG-T110: koppeling naar een vakantie van een ander huishouden'; end if;
  reset role;
  set local role anon;
  if not pg_temp.faalt('select 1 from public.notes') or not pg_temp.faalt('select 1 from public.note_items') then raise exception 'KG-T110: anon leest notities'; end if;
  reset role;
  -- Seintjes: alleen {t, id, v, op}, nooit over een privérij, nooit over een pin.
  for m in select payload from realtime.messages where payload->>'t' in ('notes', 'note_items', 'note_links', 'note_pins') loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T110: seintje bevat meer dan t/id/v/op'; end if;
    if m.payload->>'id' in (np::text, ip::text, lp::text) then raise exception 'KG-T110: seintje over een privérij'; end if;
    if m.payload->>'t' = 'note_pins' then raise exception 'KG-T110: seintje over een pin'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'id' = ng::text) or not exists (select 1 from realtime.messages where payload->>'id' = ig::text) then raise exception 'KG-T110: geen seintje over een gedeelde notitie of regel'; end if;
  set local role authenticated;
  -- Gedeeld wordt privé: precies dan nog een seintje, en de ander ziet niets meer (ook regels en de eigen pin niet).
  perform pg_temp.als('sara');
  update public.notes set visibility = 'private' where id = ng;
  perform pg_temp.als('tim');
  if pg_temp.aantal(format('select 1 from public.notes where id = %L', ng)) <> 0 or pg_temp.aantal(format('select 1 from public.note_items where note_id = %L', ng)) <> 0
     or pg_temp.aantal(format('select 1 from public.note_pins where id = %L', pin)) <> 0 then raise exception 'KG-T110: Tim ziet de privé gemaakte notitie nog'; end if;
  perform pg_temp.als('sara');
  update public.notes set visibility = 'household' where id = ng;
  -- Hoogstens 200 regels; een herhaalde toevoeging met dezelfde id geeft de gewone dubbel-fout (23505).
  insert into public.note_items (household_id, note_id, name, position) select ha, ng, 'r' || g, g from generate_series(1, 199) g;
  if pg_temp.fout(format('insert into public.note_items (household_id, note_id, name) values (%L, %L, %L)', ha, ng, 'te veel')) is distinct from '23514' then raise exception 'KG-T110: meer dan 200 regels'; end if;
  if pg_temp.fout(format('insert into public.note_items (id, household_id, note_id, name) values (%L, %L, %L, %L)', ig, ha, ng, 'Kerk')) is distinct from '23505' then raise exception 'KG-T110: herhaalde toevoeging geeft niet de dubbel-fout'; end if;
  update public.note_items set deleted_at = now() where id = ig;
  insert into public.note_items (household_id, note_id, name) values (ha, ng, 'weer plek');
  if not pg_temp.faalt(format('update public.note_items set deleted_at = null where id = %L', ig)) then raise exception 'KG-T110: terugzetten boven de 200'; end if;
  update public.notes set deleted_at = now() where id = ng;
  if not pg_temp.faalt(format('insert into public.note_items (household_id, note_id, name) values (%L, %L, %L)', ha, ng, 'x')) then raise exception 'KG-T110: regel bij een verwijderde notitie'; end if;
  update public.notes set deleted_at = null where id = ng;
  -- Levensloop (in een deeltransactie die wordt teruggedraaid, zodat de volgende scenario's niets merken).
  reset role;
  begin
    -- 30 dagen: alleen wat langer dan 30 dagen verwijderd is verdwijnt, met regels, koppelingen en pins.
    update public.notes set deleted_at = now() - interval '29 days' where id = np;
    perform private.notities_opruimen();
    if not exists (select 1 from public.notes where id = np) then raise exception 'KG-T110: te vroeg gewist'; end if;
    update public.notes set deleted_at = now() - interval '31 days' where id = ng;
    perform private.notities_opruimen();
    if exists (select 1 from public.notes where id = ng) or exists (select 1 from public.note_items where note_id = ng)
       or exists (select 1 from public.note_links where note_id = ng) or exists (select 1 from public.note_pins where note_id = ng) then raise exception 'KG-T110: na 30 dagen niet gewist'; end if;
    raise exception 'terug' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  begin
    -- Bewaartermijn van een gearchiveerd lid zonder privé-afspraken: de dagelijkse ronde wist zijn privénotities.
    delete from public.events where owner_member_id = mt and visibility = 'private';
    update public.household_members set status = 'archived', archived_at = now() - private.archive_retention() - interval '1 day' where id = mt;
    perform private.purge_archived_private();
    if exists (select 1 from public.notes where id = np) then raise exception 'KG-T110: privénotitie blijft na de bewaartermijn'; end if;
    if exists (select 1 from public.note_pins where member_id = mt) then raise exception 'KG-T110: pin blijft na de bewaartermijn'; end if;
    if not exists (select 1 from public.notes where id = ng) then raise exception 'KG-T110: gedeelde notitie gewist'; end if;
    raise exception 'terug' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  begin
    update public.household_members set user_id = null, linked_at = null where id = mt;
    if exists (select 1 from public.notes where id = np) or exists (select 1 from public.note_pins where member_id = mt) then raise exception 'KG-T110: privénotitie blijft na losmaken van het account'; end if;
    raise exception 'terug' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  begin
    delete from auth.users where id = current_setting('test.tim')::uuid;
    if exists (select 1 from public.notes where id = np) then raise exception 'KG-T110: privénotitie blijft na een verwijderd account'; end if;
    if not exists (select 1 from public.notes where id = ng) then raise exception 'KG-T110: gedeelde notitie verdwijnt met een account'; end if;
    raise exception 'terug' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  set local role authenticated;
  perform pg_temp.ok('KG-T110');
end $$;
set local role authenticated;

-- KG-T101 (uitrolblokkade, migratie 20261201120000) public.schema_versie(): voor anon en authenticated uitvoerbaar, geeft
-- precies de hoogste migratieversie (of null zonder migratiegeschiedenis, zoals in de nabootsing), schrijft niets en geeft
-- anon geen andere toegang: geen rijen, geen andere functies, geen schema private. Security definer met een vast, leeg
-- search_path; niet uitvoerbaar voor PUBLIC.
do $$ declare verwacht text; r text; begin
  reset role;
  -- Dynamisch: in de nabootsing (zonder Supabase) bestaat de tabel niet, en PL/pgSQL plant een statische verwijzing vooraf.
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    execute 'select max(version) from supabase_migrations.schema_migrations' into verwacht;
  end if;
  set local role anon;
  r := public.schema_versie();
  if r is distinct from verwacht then raise exception 'KG-T101: anon krijgt een andere versie (% in plaats van %)', r, verwacht; end if;
  if has_schema_privilege('anon', 'private', 'usage') then raise exception 'KG-T101: anon heeft toegang tot het schema private'; end if;
  if not pg_temp.faalt('select 1 from public.households') then raise exception 'KG-T101: anon leest huishoudens'; end if;
  reset role;
  set local role authenticated;
  if public.schema_versie() is distinct from verwacht then raise exception 'KG-T101: authenticated krijgt een andere versie'; end if;
  reset role;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'schema_versie' and p.prosecdef and p.provolatile = 's'
                   and p.proconfig @> array['search_path=""']) then raise exception 'KG-T101: geen security definer, stable met een leeg search_path'; end if;
  if has_function_privilege('public', 'public.schema_versie()', 'execute') then raise exception 'KG-T101: uitvoerbaar voor PUBLIC'; end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef) <> 1 then raise exception 'KG-T101: meer security definer-functies in public dan alleen schema_versie'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T101');
end $$;
set local role authenticated;

-- KG-T102 (Evenementen V1, migratie 20261211120000; gate 9 voor het domein evenementen) Gedeeld binnen het huishouden:
-- ieder actief lid leest en wijzigt evenementen, lijsten en items; een ander huishouden, een gearchiveerd lid en anon zien
-- niets en schrijven niets. Een item hoort bij een lijst van hetzelfde evenement; geen nieuwe lijst in een verwijderd
-- evenement en geen nieuw item in een verwijderde lijst; vaste kolommen blijven vast; afvinken legt de server vast (wie en
-- wanneer; nog eens afvinken overschrijft niets; heropenen maakt beide leeg); "wie" is niet door de app te zetten; geen
-- delete-recht; versiecontrole; seintjes alleen {t, id, v, op}.
do $$ declare ha uuid := current_setting('test.ha')::uuid; hb uuid := current_setting('test.hb')::uuid; hv uuid := current_setting('test.hv')::uuid;
  ms uuid := current_setting('test.m_sara')::uuid; mt uuid := current_setting('test.m_tim')::uuid; mb uuid := current_setting('test.m_bo')::uuid;
  e1 uuid := gen_random_uuid(); e2 uuid := gen_random_uuid(); l1 uuid := gen_random_uuid(); l2 uuid := gen_random_uuid(); l3 uuid := gen_random_uuid(); l4 uuid := gen_random_uuid();
  i1 uuid := gen_random_uuid(); i2 uuid := gen_random_uuid(); i3 uuid := gen_random_uuid(); ev uuid := gen_random_uuid(); lv uuid := gen_random_uuid();
  eb uuid := gen_random_uuid(); moment timestamptz; v integer; m record; begin
  perform pg_temp.als('sara');
  insert into public.occasions (id, household_id, name, occasion_date, description) values (e1, ha, 'Feestje Mila', '2026-12-20', 'Thuis');
  insert into public.occasions (id, household_id, name, occasion_date) values (e2, ha, 'Sinterklaas', '2026-12-05');
  insert into public.occasion_lists (id, household_id, occasion_id, name, due_date, position) values
    (l1, ha, e1, 'Traktatie', '2026-12-18', 1), (l2, ha, e1, 'Boodschappen', '2026-12-20', 2), (l3, ha, e2, 'Cadeaus', null, 1);
  insert into public.occasion_items (id, household_id, occasion_id, list_id, name) values
    (i1, ha, e1, l1, 'Bekers kopen'), (i2, ha, e1, l1, 'Popcorn kopen'), (i3, ha, e1, l2, 'Taart ophalen');
  -- Een evenement zonder datum, en te lange teksten: geweigerd.
  if not pg_temp.faalt(format('insert into public.occasions (household_id, name) values (%L, %L)', ha, 'Zonder datum')) then raise exception 'KG-T102: evenement zonder datum'; end if;
  if not pg_temp.faalt(format($q$ insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, repeat('x', 201)) $q$, ha, e1, l1)) then raise exception 'KG-T102: te lange tekst'; end if;
  -- Een item in een lijst van een ander evenement: geweigerd (samengestelde verwijzing).
  if not pg_temp.faalt(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', ha, e1, l3, 'x')) then raise exception 'KG-T102: item in een lijst van een ander evenement'; end if;
  -- Vaste kolommen: een item of lijst verhuist niet.
  if not pg_temp.faalt(format('update public.occasion_items set list_id = %L where id = %L', l2, i1)) then raise exception 'KG-T102: item naar een andere lijst'; end if;
  if not pg_temp.faalt(format('update public.occasion_lists set occasion_id = %L where id = %L', e2, l1)) then raise exception 'KG-T102: lijst naar een ander evenement'; end if;
  -- Geen delete-recht; "wie" is niet door de app te zetten.
  if not pg_temp.faalt(format('delete from public.occasion_items where id = %L', i1)) then raise exception 'KG-T102: delete-recht op items'; end if;
  if not pg_temp.faalt(format('delete from public.occasions where id = %L', e2)) then raise exception 'KG-T102: delete-recht op evenementen'; end if;
  if not pg_temp.faalt(format('update public.occasion_items set done_by_member_id = %L where id = %L', mt, i1)) then raise exception 'KG-T102: wie afvinkte is door de app te zetten'; end if;
  -- Afvinken: de server legt het moment en de persoon vast, ook als de app een ander moment stuurt.
  update public.occasion_items set done_at = '2000-01-01' where id = i1;
  select done_at into moment from public.occasion_items where id = i1;
  if moment < now() - interval '1 minute' or (select done_by_member_id from public.occasion_items where id = i1) is distinct from ms then raise exception 'KG-T102: afvinken niet door de server vastgelegd'; end if;
  -- Tim (lid) leest alles en vinkt hetzelfde item nog eens af: moment en persoon blijven (niets overschreven).
  perform pg_temp.als('tim');
  if pg_temp.aantal(format('select 1 from public.occasions where household_id = %L', ha)) <> 2 or pg_temp.aantal(format('select 1 from public.occasion_lists where household_id = %L', ha)) <> 3
     or pg_temp.aantal(format('select 1 from public.occasion_items where household_id = %L', ha)) <> 3 then raise exception 'KG-T102: Tim ziet de evenementen niet'; end if;
  update public.occasion_items set done_at = now() where id = i1;
  if (select done_at from public.occasion_items where id = i1) is distinct from moment or (select done_by_member_id from public.occasion_items where id = i1) is distinct from ms then raise exception 'KG-T102: nog eens afvinken overschrijft'; end if;
  -- Tim vinkt een ander item af (gelijktijdig werken aan verschillende items raakt elkaar niet).
  update public.occasion_items set done_at = now() where id = i2;
  if (select done_by_member_id from public.occasion_items where id = i2) is distinct from mt or (select done_at from public.occasion_items where id = i1) is distinct from moment then raise exception 'KG-T102: twee vinkjes raken elkaar'; end if;
  -- Heropenen maakt beide leeg.
  update public.occasion_items set done_at = null where id = i2;
  if (select done_by_member_id from public.occasion_items where id = i2) is not null then raise exception 'KG-T102: heropenen laat de persoon staan'; end if;
  -- Versiecontrole: een update met een oude versie raakt niets.
  v := (select version from public.occasions where id = e1);
  if pg_temp.geraakt(format('update public.occasions set name = %L where id = %L and version = %s', 'Feest', e1, v)) <> 1 then raise exception 'KG-T102: Tim wijzigt een gedeeld evenement niet'; end if;
  if pg_temp.geraakt(format('update public.occasions set name = %L where id = %L and version = %s', 'Oud', e1, v)) <> 0 then raise exception 'KG-T102: versie loopt niet op'; end if;
  -- Archiveren en terugzetten.
  if pg_temp.geraakt(format('update public.occasions set archived_on = current_date where id = %L', e2)) <> 1 then raise exception 'KG-T102: archiveren lukt niet'; end if;
  if pg_temp.geraakt(format('update public.occasions set archived_on = null where id = %L', e2)) <> 1 then raise exception 'KG-T102: terugzetten lukt niet'; end if;
  -- Verwijderde lijst neemt geen items aan; verwijderd evenement geen lijsten.
  update public.occasion_lists set deleted_at = now() where id = l3;
  if not pg_temp.faalt(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', ha, e2, l3, 'x')) then raise exception 'KG-T102: item in een verwijderde lijst'; end if;
  insert into public.occasion_lists (id, household_id, occasion_id, name) values (l4, ha, e2, 'Inpakken');
  update public.occasions set deleted_at = now() where id = e2;
  if not pg_temp.faalt(format('insert into public.occasion_lists (household_id, occasion_id, name) values (%L, %L, %L)', ha, e2, 'x')) then raise exception 'KG-T102: lijst in een verwijderd evenement'; end if;
  -- Ook een item in een (niet verwijderde) lijst van een verwijderd evenement: geweigerd (review PR #103).
  if pg_temp.fout(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', ha, e2, l4, 'x')) is distinct from 'P0002' then raise exception 'KG-T102: item in een lijst van een verwijderd evenement'; end if;
  -- Bo (ander huishouden): niets lezen, niets wijzigen, niets toevoegen, ook niet met bekende ID's.
  perform pg_temp.als('bo');
  if pg_temp.aantal(format('select 1 from public.occasions where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.occasion_lists where household_id = %L', ha)) <> 0
     or pg_temp.aantal(format('select 1 from public.occasion_items where household_id = %L', ha)) <> 0 then raise exception 'KG-T102: Bo ziet evenementen van HA'; end if;
  if pg_temp.geraakt(format('update public.occasions set name = %L where id = %L', 'Gekaapt', e1)) <> 0 then raise exception 'KG-T102: Bo wijzigt een evenement van HA'; end if;
  if pg_temp.geraakt(format('update public.occasion_items set done_at = now() where id = %L', i3)) <> 0 then raise exception 'KG-T102: Bo vinkt een item van HA af'; end if;
  if not pg_temp.faalt(format('insert into public.occasions (household_id, name, occasion_date) values (%L, %L, current_date)', ha, 'Indringer')) then raise exception 'KG-T102: Bo maakt een evenement in HA'; end if;
  if not pg_temp.faalt(format('insert into public.occasion_lists (household_id, occasion_id, name) values (%L, %L, %L)', hb, e1, 'x')) then raise exception 'KG-T102: lijst van HB in een evenement van HA'; end if;
  if not pg_temp.faalt(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', ha, e1, l1, 'x')) then raise exception 'KG-T102: Bo voegt een item toe in HA'; end if;
  if not pg_temp.faalt(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', hb, e1, l1, 'x')) then raise exception 'KG-T102: item van HB in een lijst van HA'; end if;
  insert into public.occasions (id, household_id, name, occasion_date) values (eb, hb, 'Buren', current_date);
  if (select done_at from public.occasion_items where id = i3) is not null then raise exception 'KG-T102: vinkje van Bo toch gezet'; end if;
  -- Xan (gearchiveerd lid van HV): niets.
  perform pg_temp.als('vera');
  insert into public.occasions (id, household_id, name, occasion_date) values (ev, hv, 'Vakantiefeest', current_date);
  insert into public.occasion_lists (id, household_id, occasion_id, name) values (lv, hv, ev, 'Lijst');
  perform pg_temp.als('xan');
  if pg_temp.aantal(format('select 1 from public.occasions where household_id = %L', hv)) <> 0 then raise exception 'KG-T102: gearchiveerd lid leest evenementen'; end if;
  if not pg_temp.faalt(format('insert into public.occasion_items (household_id, occasion_id, list_id, name) values (%L, %L, %L, %L)', hv, ev, lv, 'x')) then raise exception 'KG-T102: gearchiveerd lid voegt een item toe'; end if;
  -- anon: niets.
  reset role;
  set local role anon;
  if not pg_temp.faalt('select 1 from public.occasions') or not pg_temp.faalt('select 1 from public.occasion_items') then raise exception 'KG-T102: anon leest evenementen'; end if;
  reset role;
  -- Catalogus: RLS aan, geen delete-recht, index met household_id voorop, seintjes alleen {t, id, v, op} en zonder inhoud.
  if exists (select 1 from pg_class where oid in ('public.occasions'::regclass, 'public.occasion_lists'::regclass, 'public.occasion_items'::regclass) and not relrowsecurity) then raise exception 'KG-T102: tabel zonder RLS'; end if;
  if has_column_privilege('authenticated', 'public.occasion_items', 'done_by_member_id', 'update') or has_column_privilege('authenticated', 'public.occasion_items', 'done_by_member_id', 'insert')
     or has_column_privilege('authenticated', 'public.occasion_items', 'done_at', 'insert') then raise exception 'KG-T102: rechten te ruim'; end if;
  for m in select payload from realtime.messages where payload->>'t' in ('occasions', 'occasion_lists', 'occasion_items') loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T102: seintje bevat meer dan t/id/v/op'; end if;
    if m.payload::text ~* '(mila|traktatie|bekers|popcorn|taart|sinterklaas|thuis)' then raise exception 'KG-T102: seintje bevat inhoud'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'t' = 'occasion_items' and payload->>'id' = i1::text) then raise exception 'KG-T102: geen seintje over een item'; end if;
  set local role authenticated;
  perform pg_temp.ok('KG-T102');
end $$;
set local role authenticated;

-- KG-T94 Persoonlijk volgt het account, en de seintjes verraden niets: geen seintje over een persoonlijke rij; gedeelde
-- seintjes alleen {t, id, v, op}; een gearchiveerd lid ziet niets; ontkoppelen, de bewaartermijn en een verwijderd
-- account wissen de persoonlijke spullen en documenten.
do $$ declare ha uuid := current_setting('test.ha')::uuid; m record; pt uuid := gen_random_uuid(); dt uuid := gen_random_uuid(); pg uuid := gen_random_uuid(); n integer; begin
  reset role;
  for m in select payload from realtime.messages where payload->>'t' in ('possessions', 'documents', 'document_links') loop
    if exists (select 1 from jsonb_object_keys(m.payload) k where k not in ('t', 'id', 'v', 'op')) then raise exception 'KG-T94: seintje bevat meer dan t/id/v/op'; end if;
    if m.payload->>'id' in (current_setting('test.p2'), current_setting('test.d2')) then raise exception 'KG-T94: seintje over een persoonlijke rij'; end if;
  end loop;
  if not exists (select 1 from realtime.messages where payload->>'t' = 'documents' and payload->>'id' = current_setting('test.d1')) then raise exception 'KG-T94: geen seintje over een gedeeld document'; end if;
  if exists (select 1 from realtime.messages m2 join public.document_links l on l.id::text = m2.payload->>'id' where l.document_id = current_setting('test.d2')::uuid) then raise exception 'KG-T94: seintje over een koppeling met een persoonlijke kant'; end if;
  -- Tim maakt een persoonlijk spul en document; Sara ziet ze niet.
  set local role authenticated;
  perform pg_temp.als('tim');
  insert into public.possessions (id, household_id, name, owner_member_id, visibility) values (pt, ha, 'Tims horloge', current_setting('test.m_tim')::uuid, 'private');
  insert into public.documents (id, household_id, title, kind, owner_member_id, mime, size_bytes, visibility) values (dt, ha, 'Tims contract', 'contract', current_setting('test.m_tim')::uuid, 'application/pdf', 5, 'private');
  insert into public.possessions (id, household_id, name, owner_member_id) values (pg, ha, 'Tims gedeelde boor', current_setting('test.m_tim')::uuid);
  perform pg_temp.als('sara');
  if pg_temp.aantal(format('select 1 from public.possessions where id = %L', pt)) <> 0 then raise exception 'KG-T94: Sara ziet het persoonlijke spul van Tim'; end if;
  -- Gearchiveerd: Tim ziet niets meer.
  perform public.archive_member(ha, current_setting('test.m_tim')::uuid);
  perform pg_temp.als('tim');
  if pg_temp.aantal(format('select 1 from public.possessions where household_id = %L', ha)) <> 0 or pg_temp.aantal(format('select 1 from public.documents where household_id = %L', ha)) <> 0 then raise exception 'KG-T94: een gearchiveerd lid ziet spullen of documenten'; end if;
  -- Een verwijderd account: de persoonlijke items van Tim gaan mee; het huishouden en de gedeelde items blijven.
  reset role;
  delete from auth.users where id = current_setting('test.tim')::uuid;
  if exists (select 1 from public.possessions where id = pt) or exists (select 1 from public.documents where id = dt) then raise exception 'KG-T94: persoonlijke items van een verwijderd account blijven'; end if;
  if not exists (select 1 from public.possessions where id = current_setting('test.p1')::uuid)
     or not exists (select 1 from public.possessions where id = pg and owner_user_id is null) then raise exception 'KG-T94: gedeeld spul verdwijnt met een account'; end if;
  -- De bewaartermijn (purge_member_private) wist ook persoonlijke spullen en documenten, en niets gedeelds.
  n := private.purge_member_private(ha, current_setting('test.m_sara')::uuid);   -- eerst uitvoeren, dan controleren
  if n < 2
     or exists (select 1 from public.possessions where id = current_setting('test.p2')::uuid) or exists (select 1 from public.documents where id = current_setting('test.d2')::uuid) then raise exception 'KG-T94: bewaartermijn wist de persoonlijke items niet'; end if;
  if not exists (select 1 from public.documents where id = current_setting('test.d1')::uuid) then raise exception 'KG-T94: bewaartermijn wist een gedeeld document'; end if;
  perform pg_temp.ok('KG-T94');
end $$;
set local role authenticated;

-- KG-T73 tot en met KG-T75: de poort als positieve eis (bouwverslag deel 2, §7.3). Niet "zoek verboden tekst", maar
-- "bewijs dat de poort gebruikt wordt". Een nieuwe functie, policy of view die dat niet aantoonbaar doet, laat de matrix
-- falen totdat iemand bewust kiest (een regel in de uitzonderingslijst, met een reden).
--
-- De poortfuncties: private.uid en private.require_uid, en (transitief) elke functie in private die er een aanroept.
reset role;
create temp table kg_poort (naam name primary key);
do $$ declare n integer; begin
  insert into kg_poort values ('uid'), ('require_uid');
  loop
    insert into kg_poort select distinct p.proname from pg_proc p
      where p.pronamespace = 'private'::regnamespace and p.proname not in (select naam from kg_poort)
        and exists (select 1 from kg_poort g where p.prosrc ~ ('private\.' || g.naam || '\('));
    get diagnostics n = row_count;
    exit when n = 0;
  end loop;
end $$;
create function pg_temp.via_poort(t text) returns boolean language sql stable as $$
  select exists (select 1 from kg_poort g where coalesce(t, '') ~ ('private\.' || g.naam || '\('))
$$;

-- KG-T73 Catalogus van policies: elke policy op een eigen tabel, op realtime.messages en op storage.objects gaat via de
-- poort. Uitgezonderd: de policies van de extensie pg_cron (schema cron, buiten de API).
do $$ declare r record; begin
  for r in select schemaname || '.' || tablename || ' ' || policyname as naam from pg_policies
           where (pg_temp.eigen_schema(schemaname) or (schemaname, tablename) in (('realtime', 'messages'), ('storage', 'objects'), ('storage', 'buckets')))
             and not pg_temp.via_poort(coalesce(qual, '') || ' ' || coalesce(with_check, '')) loop
    raise exception 'KG-T73: policy % gaat niet via de poort', r.naam;
  end loop;
  perform pg_temp.ok('KG-T73');
end $$;

-- KG-T74 Catalogus van functies: elke functie die authenticated of anon mag uitvoeren, gaat via de poort: een functie
-- in private is zelf een poortfunctie (zie kg_poort), een functie elders roept er een aan. Triggers en functies van
-- extensies tellen niet mee. Uitzonderingen, met reden:
create temp table kg_zonder_poort (naam text primary key, reden text not null);
insert into kg_zonder_poort values
  ('private.toegang_status', 'de poort zelf: leest het token en zegt of er toegang is'),
  ('public.mijn_toegang', 'zegt ook een wachtwoordsessie "code-nodig", zodat de app uitlegt wat er moet gebeuren; geeft geen gegevens'),
  ('private.clean_name', 'zuivere tekstfunctie, leest geen tabel'),
  ('private.geldige_veldstatus', 'zuivere controle op een jsonb-waarde (check op possessions.field_status), leest geen tabel'),
  ('private.lock_household', 'alleen een rijslot, geeft niets terug; private is niet via de API bereikbaar (nacontrole)'),
  ('private.lock_household_shared', 'idem'),
  ('public.schema_versie', 'de uitrolblokkade: geeft alleen de hoogste migratieversie terug (geen gegevens); de controles hebben alleen de publieke sleutel (KG-T101)');
do $$ declare r record; begin
  for r in select n.nspname || '.' || p.proname as naam from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where pg_temp.eigen_schema(n.nspname) and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
             and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
             and not (n.nspname = 'private' and p.proname in (select naam from kg_poort))
             and not (n.nspname <> 'private' and pg_temp.via_poort(p.prosrc))
             and (n.nspname || '.' || p.proname) not in (select naam from kg_zonder_poort) loop
    raise exception 'KG-T74: % is aan te roepen zonder de poort', r.naam;
  end loop;
  -- De uitzonderingslijst blijft actueel: een functie die er niet meer is, staat er ook niet meer op.
  for r in select z.naam from kg_zonder_poort z
           where not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname || '.' || p.proname = z.naam) loop
    raise exception 'KG-T74: uitzondering % bestaat niet meer', r.naam;
  end loop;
  perform pg_temp.ok('KG-T74');
end $$;

-- KG-T75 Catalogus van relaties: elke view in een eigen schema is security_invoker (anders leest hij met de rechten van
-- de eigenaar en omzeilt hij RLS); geen materialized view, en geen tabel zonder RLS, die authenticated of anon kan lezen.
do $$ declare r record; begin
  for r in select n.nspname || '.' || c.relname as naam, c.relkind from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where pg_temp.eigen_schema(n.nspname) and c.relkind in ('v', 'm', 'r', 'p')
             and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select'))
             and ((c.relkind = 'v' and not coalesce('security_invoker=true' = any (c.reloptions) or 'security_invoker=on' = any (c.reloptions), false))
               or c.relkind = 'm'
               or (c.relkind in ('r', 'p') and not c.relrowsecurity)) loop
    raise exception 'KG-T75: % (%) omzeilt RLS', r.naam, r.relkind;
  end loop;
  perform pg_temp.ok('KG-T75');
end $$;
set local role authenticated;

select 'KG-RLS-tests geslaagd: ' || current_setting('test.aantal') || ' van 103' as resultaat;

rollback;
