-- Thuisplanner · besloten bèta (pakket P2): de bevindingen van de Codex-review van PR #64 (2 december 2026) op migratie
-- 20261125120000 (die staat al op staging en blijft ongewijzigd). Zie docs/thuisplanner-registratie-inloggen.md §29.
--
-- Deze migratie voegt alleen toe: twee tabellen en functies. Er verdwijnen geen gegevens. Twee bestaande functies krijgen
-- een strengere regel (create or replace); hun aanroep blijft hetzelfde.
--
-- 1. R4 zonder omweg: de grenzen per uitnodiger en per ontvanger telden de wachtrij (private.uitnodigingsmails). Die
--    verdwijnt met het huishouden (on delete cascade): wie zijn huishouden verwijderde en een nieuw maakte, begon weer
--    bij nul. Nu telt een eigen register zonder koppeling aan het huishouden, 24 uur lang.
-- 2. De uitlegmail ("besloten test"): mislukt het versturen, dan wordt uitleg_op teruggezet. De volgende aanvraag krijgt
--    dan weer de uitlegmail (of dezelfde 503), en niet stil "gelukt" terwijl er nooit een uitleg ging.
-- 3. Een storing bij de mailaanbieder: de Edge Function meldt het resultaat van elke verzending. Na een verzendfout
--    (elke fout, ook een 401/403 na een ingetrokken sleutel) geeft ook de stille route ('registratie-stil') 10 minuten lang dezelfde 503 als een inlogcode die niet
--    verstuurd kan worden. Anders verraadt een storing welk adres wel en welk adres geen code zou krijgen.
-- Stabiele codes: ongewijzigd.

-- ---------------------------------------------------------------------------------------------
-- 1. R4: een telregister dat niet met het huishouden verdwijnt
-- ---------------------------------------------------------------------------------------------
-- Eén rij per uitnodigingsmail die meetelt (niet 'vervallen' of 'daglimiet'): wie hem liet versturen en een HMAC van de
-- ontvanger (dezelfde als in de wachtrij; het adres zelf staat er niet in). Geen verwijzing naar het huishouden of de
-- uitnodiging: een huishouden verwijderen raakt het register niet. Wel naar het account, zoals in de wachtrij: wordt het
-- account verwijderd (AVG), dan verdwijnt zijn id (set null) en telt de rij alleen nog voor de ontvanger (Codex-review
-- PR #97). Na 24 uur ruimt k1_opruimen de rijen op.
create table private.uitnodigingsmail_tellingen (
  mail_id uuid primary key,
  aanvrager uuid references auth.users (id) on delete set null,
  ontvanger_hmac text check (ontvanger_hmac is null or ontvanger_hmac ~ '^[0-9a-f]{64}$'),
  gevraagd timestamptz not null default now()
);
create index uitnodigingsmail_tellingen_aanvrager_idx on private.uitnodigingsmail_tellingen (aanvrager, gevraagd) where aanvrager is not null;
create index uitnodigingsmail_tellingen_ontvanger_idx on private.uitnodigingsmail_tellingen (ontvanger_hmac, gevraagd) where ontvanger_hmac is not null;
create index uitnodigingsmail_tellingen_gevraagd_idx on private.uitnodigingsmail_tellingen (gevraagd);
-- RLS aan zonder policies (AGENTS.md: elke nieuwe tabel met huishoudgegevens): alleen de interne functies (security
-- definer, eigenaar van de tabel) komen erbij; geen leesregel voor huishoudleden, want de tellingen lopen bewust over
-- huishoudens heen.
alter table private.uitnodigingsmail_tellingen enable row level security;
revoke all on table private.uitnodigingsmail_tellingen from public, anon, authenticated;

-- Bijhouden bij elke nieuwe mail in de wachtrij, en weghalen als hij alsnog niet meetelt ('vervallen').
create function private.uitnodigingsmail_tellen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status not in ('vervallen', 'daglimiet') and (new.aanvrager is not null or new.ontvanger_hmac is not null) then
      insert into private.uitnodigingsmail_tellingen (mail_id, aanvrager, ontvanger_hmac, gevraagd)
        values (new.id, new.aanvrager, new.ontvanger_hmac, new.gevraagd) on conflict (mail_id) do nothing;
    end if;
  elsif new.status in ('vervallen', 'daglimiet') and old.status not in ('vervallen', 'daglimiet') then
    delete from private.uitnodigingsmail_tellingen where mail_id = new.id;
  end if;
  return null;
end $$;

-- Vullen met wat er de afgelopen 24 uur al in de wachtrij stond, en dan de trigger. Samen in één do-blok (één
-- transactie, ook als de migratie zelf niet in een transactie draait), met eerst een slot op de wachtrij tegen schrijven
-- (lezen kan nog) tot de trigger staat: anders kan er tussen het vullen en de trigger een mail bijkomen die nergens
-- wordt geteld (Codex-review PR #97).
do $$
begin
  lock table private.uitnodigingsmails in share row exclusive mode;
  insert into private.uitnodigingsmail_tellingen (mail_id, aanvrager, ontvanger_hmac, gevraagd)
    select m.id, m.aanvrager, m.ontvanger_hmac, m.gevraagd from private.uitnodigingsmails m
    where m.gevraagd > now() - interval '24 hours' and m.status not in ('vervallen', 'daglimiet')
      and (m.aanvrager is not null or m.ontvanger_hmac is not null);
  create trigger uitnodigingsmail_tellen after insert or update of status on private.uitnodigingsmails
    for each row execute function private.uitnodigingsmail_tellen();
end $$;

-- Ongewijzigd (dezelfde vergrendelingen in dezelfde volgorde), behalve waar geteld wordt: het register.
create or replace function private.uitnodigingsmail_plek(p_aanvrager uuid, p_ontvanger text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  g private.uitnodigingsmail_grenzen%rowtype;
begin
  select * into g from private.uitnodigingsmail_grenzen where id = 1;
  if not found or p_aanvrager is null or p_ontvanger is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('thuisplanner:uitnodigingsmail:account:' || p_aanvrager::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('thuisplanner:uitnodigingsmail:adres:' || p_ontvanger, 0));
  return (select count(*) from private.uitnodigingsmail_tellingen t
          where t.aanvrager = p_aanvrager and t.gevraagd > now() - interval '24 hours') < g.per_account
     and (select count(*) from private.uitnodigingsmail_tellingen t
          where t.ontvanger_hmac = p_ontvanger and t.gevraagd > now() - interval '24 hours') < g.per_adres;
end $$;

revoke all on function private.uitnodigingsmail_tellen() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. De uitlegmail mislukt: uitleg_op terug
-- ---------------------------------------------------------------------------------------------
create function private.k1_uitleg_mislukt(p_adres_hmac text)
returns void language sql security definer set search_path = '' as $$
  update private.k1_accounts set uitleg_op = null where adres_hmac = p_adres_hmac;
$$;

create function public.k1_uitleg_mislukt(p_adres_hmac text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.k1_uitleg_mislukt(p_adres_hmac);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;

-- ---------------------------------------------------------------------------------------------
-- 3. Een storing bij de mailaanbieder
-- ---------------------------------------------------------------------------------------------
-- Eén rij: wanneer ging het versturen het laatst mis (geen 4xx). Leeg: geen storing bekend.
create table private.k1_verzending (
  id integer primary key default 1 check (id = 1),
  laatste_fout timestamptz
);
insert into private.k1_verzending (id) values (1);
alter table private.k1_verzending enable row level security;
revoke all on table private.k1_verzending from public, anon, authenticated;

-- Het resultaat van een verzending: mislukt zet de storing, gelukt heft hem op (alleen een schrijfactie als er een
-- storing stond).
create function private.k1_verzending_melden(p_gelukt boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_gelukt then
    update private.k1_verzending set laatste_fout = null where id = 1 and laatste_fout is not null;
  else
    update private.k1_verzending set laatste_fout = now() where id = 1;
  end if;
end $$;

-- Is er een storing (een verzendfout in de afgelopen 10 minuten, niet opgeheven)? Zonder rij: ja (fail-closed).
create function private.k1_storing()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select v.laatste_fout is not null and v.laatste_fout > now() - interval '10 minutes'
                   from private.k1_verzending v where v.id = 1), true)
$$;

create function public.k1_verzending_melden(p_gelukt boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.k1_verzending_melden(p_gelukt);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;

create function public.k1_storing()
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  return private.k1_storing();
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;

revoke all on function private.k1_uitleg_mislukt(text), public.k1_uitleg_mislukt(text),
  private.k1_verzending_melden(boolean), public.k1_verzending_melden(boolean),
  private.k1_storing(), public.k1_storing() from public, anon, authenticated;
grant execute on function private.k1_uitleg_mislukt(text), public.k1_uitleg_mislukt(text),
  private.k1_verzending_melden(boolean), public.k1_verzending_melden(boolean),
  private.k1_storing(), public.k1_storing() to service_role;

-- ---------------------------------------------------------------------------------------------
-- Het dagelijkse opruimen (pg_cron, ongewijzigde taak): ook het telregister na 24 uur.
-- ---------------------------------------------------------------------------------------------
create or replace function private.k1_opruimen()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; m integer;
begin
  delete from private.k1_codes where gemaakt < now() - interval '24 hours';
  get diagnostics m = row_count; n := n + m;
  delete from private.k1_toestellen where ingetrokken or laatst_gebruikt < now() - (select toestel_geldig from private.k1_grenzen);
  get diagnostics m = row_count; n := n + m;
  delete from private.k1_accounts where venster_start < now() - interval '30 days' and dag_start < now() - interval '30 days';
  get diagnostics m = row_count; n := n + m;
  delete from private.k1_webhooks where gezien < now() - interval '24 hours';
  get diagnostics m = row_count; n := n + m;
  delete from private.uitnodigingsmail_tellingen where gevraagd < now() - interval '24 hours';
  get diagnostics m = row_count; n := n + m;
  delete from auth.users u where u.email_confirmed_at is null and u.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.household_members m2 where m2.user_id = u.id);
  get diagnostics m = row_count; n := n + m;
  return n;
end $$;
