-- Thuisplanner · Notities (besluit 22; docs/thuisplanner-notities-voorstel.md), stap A en B samen.
-- ALLEEN LOKAAL, op een eigen stack. Niet naar staging of de bèta zonder een afzonderlijk akkoord. Het versienummer is
-- tijdelijk: het definitieve nummer valt pas bij de merge (na de laatste migratie die dan in de repository staat).
--
-- Productbeslissingen (13 december 2026):
--  1. Eén notitie = een titel, vrije tekst en een afvinklijst. Gedeeld (standaard) of privé. Privé betekent: helemaal
--     niet zichtbaar voor anderen, ook niet voor de eigenaar van het huishouden, zonder "bezet" en zonder seintje.
--  2. Een regel is geen taak en geen boodschap: geen datum, geen toegewezen persoon, nergens anders zichtbaar.
--  3. Koppelen aan Boodschappen, een vakantie of een plan is een weergave van dezelfde notitie, nooit een kopie. Er is
--     geen verwijzing van taken, vakanties of plannen naar notities.
--  4. Vastpinnen is persoonlijk: een rij per lid, alleen door dat lid te lezen en te schrijven.
--  5. Verwijderen = markeren; na 30 dagen wist de dagelijkse ronde notitie, regels en koppelingen definitief.
--  6. trips.notes, events.notes, plans.description, possessions.notes blijven gewone velden.
--
-- Schrijven via de API (kolomrechten + RLS + guard_content), zoals Spullen. Geen delete-recht. Alleen iets toevoegen: een
-- oude app merkt niets.

-- ---------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),     -- de app maakt de UUID
  household_id uuid not null references public.households(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  body text check (body is null or char_length(body) <= 4000),
  visibility public.visibility not null default 'household' check (visibility in ('household', 'private')),
  owner_member_id uuid not null,
  owner_user_id uuid references auth.users(id) on delete set null,   -- niet leesbaar via de API (KG-T29)
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint notes_household_id_key unique (household_id, id),
  constraint notes_owner_fkey foreign key (household_id, owner_member_id)
    references public.household_members (household_id, id) on delete cascade
);
create index notes_household_idx on public.notes (household_id, updated_at);

create table public.note_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  note_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  position integer not null default 0,
  checked_at timestamptz,                             -- de server zet het moment en het lid
  checked_by_member_id uuid,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint note_items_household_id_key unique (household_id, id),
  constraint note_items_note_fkey foreign key (household_id, note_id)
    references public.notes (household_id, id) on delete cascade,
  constraint note_items_checked_by_fkey foreign key (household_id, checked_by_member_id)
    references public.household_members (household_id, id) on delete set null (checked_by_member_id)
);
create index note_items_note_idx on public.note_items (household_id, note_id, position);

create table public.note_links (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  note_id uuid not null,
  target text not null check (target in ('shopping', 'trip', 'plan')),
  trip_id uuid,
  plan_id uuid,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint note_links_household_id_key unique (household_id, id),
  constraint note_links_doel_check check (
    (trip_id is not null) = (target = 'trip') and (plan_id is not null) = (target = 'plan')),
  constraint note_links_note_fkey foreign key (household_id, note_id)
    references public.notes (household_id, id) on delete cascade,
  constraint note_links_trip_fkey foreign key (household_id, trip_id)
    references public.trips (household_id, id) on delete cascade,
  constraint note_links_plan_fkey foreign key (household_id, plan_id)
    references public.plans (household_id, id) on delete cascade
);
-- Hoogstens één actuele koppeling per notitie en doel.
create unique index note_links_actueel_key on public.note_links (household_id, note_id, target, coalesce(trip_id, plan_id, household_id))
  where deleted_at is null;
create index note_links_note_idx on public.note_links (household_id, note_id);

create table public.note_pins (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  note_id uuid not null,
  member_id uuid not null,
  pinned boolean not null default true,               -- losmaken = false; er is geen delete-recht
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,                             -- ongebruikt; guard_content verwacht de kolom
  constraint note_pins_household_id_key unique (household_id, id),
  constraint note_pins_lid_key unique (household_id, note_id, member_id),
  constraint note_pins_note_fkey foreign key (household_id, note_id)
    references public.notes (household_id, id) on delete cascade,
  constraint note_pins_member_fkey foreign key (household_id, member_id)
    references public.household_members (household_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------------------------
-- Zichtbaarheid en bewaking
-- ---------------------------------------------------------------------------------------------
-- Security definer: owner_user_id is niet leesbaar voor authenticated (zoals possession_visible).
create function private.note_visible(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    where n.id = p_id and n.household_id in (select private.my_household_ids())
      and (n.visibility = 'household' or private.is_my_event(n.owner_member_id, n.owner_user_id)));
$$;

-- Plek voor een nieuwe (of teruggezette) regel: de notitie bestaat, is niet verwijderd en heeft minder dan 200 regels.
-- Vergrendelt de notitie, zodat twee telefoons de grens niet samen kunnen passeren. Een herhaalde toevoeging met dezelfde
-- id (verloren antwoord) gaat door naar de unieke sleutel.
create function private.note_item_ruimte(p_household uuid, p_note uuid, p_item uuid, p_nieuw boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_household not in (select private.my_household_ids()) then
    raise exception 'Notitie niet gevonden' using errcode = '42501';
  end if;
  perform 1 from public.notes n
    where n.household_id = p_household and n.id = p_note and n.deleted_at is null and private.note_visible(n.id)
    for no key update;
  if not found then raise exception 'Notitie niet gevonden' using errcode = '42501'; end if;
  if p_nieuw and exists (select 1 from public.note_items i where i.id = p_item) then return; end if;
  if (select count(*) from public.note_items i
        where i.household_id = p_household and i.note_id = p_note and i.deleted_at is null) >= 200 then
    raise exception 'Een notitie heeft hoogstens 200 regels' using errcode = '23514';
  end if;
end $$;

-- Een doel om aan te koppelen: bestaat in dit eigen huishouden en is niet verwijderd (vergrendeld, zoals plan_koppelbaar).
create function private.note_doel_koppelbaar(p_household uuid, p_target text, p_trip uuid, p_plan uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if p_household not in (select private.my_household_ids()) then return false; end if;
  if p_target = 'shopping' then return true; end if;
  if p_target = 'trip' then
    perform 1 from public.trips t where t.household_id = p_household and t.id = p_trip and t.deleted_at is null for share;
  else
    perform 1 from public.plans p where p.household_id = p_household and p.id = p_plan and p.deleted_at is null for share;
  end if;
  return found;
end $$;

-- Regels (security invoker, zodat current_user de echte rol is): de notitie ligt vast; wie afvinkt en wanneer bepaalt de
-- server.
create function private.guard_note_item()
returns trigger language plpgsql set search_path = '' as $$
declare
  via_api boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'UPDATE' and new.note_id <> old.note_id then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  if not via_api then return new; end if;
  if tg_op = 'INSERT' or (old.deleted_at is not null and new.deleted_at is null) then
    perform private.note_item_ruimte(new.household_id, new.note_id, new.id, tg_op = 'INSERT');
  end if;
  if new.checked_at is null then
    new.checked_by_member_id := null;
  elsif tg_op = 'INSERT' or old.checked_at is null then
    new.checked_at := now();
    new.checked_by_member_id := private.my_member_id(new.household_id);
  else
    new.checked_at := old.checked_at;   -- al afgevinkt: het eerste moment en lid blijven staan
  end if;
  return new;
end $$;

-- Koppelingen: notitie en doel liggen vast; (opnieuw) koppelen alleen aan een bestaand doel.
create function private.guard_note_link()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.note_id <> old.note_id or new.target <> old.target
       or new.trip_id is distinct from old.trip_id or new.plan_id is distinct from old.plan_id) then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  if current_user in ('anon', 'authenticated') and new.deleted_at is null
     and not (private.note_visible(new.note_id)
              and private.note_doel_koppelbaar(new.household_id, new.target, new.trip_id, new.plan_id)) then
    raise exception 'Notitie of doel niet gevonden' using errcode = '42501';
  end if;
  return new;
end $$;

create function private.guard_note_pin()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.note_id <> old.note_id or new.member_id <> old.member_id) then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  return new;
end $$;

-- Seintjes zonder inhoud, nooit over een privérij. Wordt een notitie van gedeeld privé, dan wel één seintje: de anderen
-- moeten haar laten verdwijnen. Pins zijn persoonlijk en sturen nooit een seintje.
create function private.ping_notities()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record := case when tg_op = 'DELETE' then old else new end;
  gedeeld boolean;
begin
  if tg_table_name = 'notes' then
    gedeeld := r.visibility = 'household' or (tg_op = 'UPDATE' and old.visibility = 'household');
  else
    gedeeld := exists (select 1 from public.notes n
                        where n.household_id = r.household_id and n.id = r.note_id and n.visibility = 'household');
  end if;
  if gedeeld then
    perform private.ping(r.household_id, jsonb_build_object(
      't', tg_table_name, 'id', r.id, 'v', case when tg_op = 'DELETE' then null else r.version end, 'op', left(tg_op, 1)));
  end if;
  return null;
end $$;

revoke all on function private.note_visible(uuid), private.note_item_ruimte(uuid, uuid, uuid, boolean),
  private.note_doel_koppelbaar(uuid, text, uuid, uuid) from public, anon;
grant execute on function private.note_visible(uuid), private.note_item_ruimte(uuid, uuid, uuid, boolean),
  private.note_doel_koppelbaar(uuid, text, uuid, uuid) to authenticated;
revoke all on function private.guard_note_item(), private.guard_note_link(), private.guard_note_pin(),
  private.ping_notities() from public, anon, authenticated;

create trigger notes_guard before insert or update on public.notes
  for each row execute function private.guard_content();
-- Eigenaar en zichtbaarheid: dezelfde regels als bij spullen en documenten.
create trigger notes_refs before insert or update on public.notes
  for each row execute function private.guard_spul_of_document();
create trigger note_items_guard before insert or update on public.note_items
  for each row execute function private.guard_content();
create trigger note_items_refs before insert or update on public.note_items
  for each row execute function private.guard_note_item();
create trigger note_links_guard before insert or update on public.note_links
  for each row execute function private.guard_content();
create trigger note_links_refs before insert or update on public.note_links
  for each row execute function private.guard_note_link();
create trigger note_pins_guard before insert or update on public.note_pins
  for each row execute function private.guard_content();
create trigger note_pins_refs before insert or update on public.note_pins
  for each row execute function private.guard_note_pin();

create trigger notes_ping after insert or update or delete on public.notes
  for each row execute function private.ping_notities();
create trigger note_items_ping after insert or update or delete on public.note_items
  for each row execute function private.ping_notities();
create trigger note_links_ping after insert or update or delete on public.note_links
  for each row execute function private.ping_notities();

-- ---------------------------------------------------------------------------------------------
-- Row Level Security en rechten
-- ---------------------------------------------------------------------------------------------
alter table public.notes enable row level security;
alter table public.note_items enable row level security;
alter table public.note_links enable row level security;
alter table public.note_pins enable row level security;

revoke all on table public.notes, public.note_items, public.note_links, public.note_pins from public, anon, authenticated;

-- Lezen zonder owner_user_id (account-ID's blijven buiten de API).
grant select (id, household_id, title, body, visibility, owner_member_id, version, created_at, updated_at, deleted_at),
  insert (id, household_id, title, body, visibility, owner_member_id),
  update (title, body, visibility, deleted_at) on public.notes to authenticated;
grant select, insert (id, household_id, note_id, name, position, checked_at),
  update (name, position, checked_at, deleted_at) on public.note_items to authenticated;
grant select, insert (id, household_id, note_id, target, trip_id, plan_id), update (deleted_at)
  on public.note_links to authenticated;
grant select, insert (id, household_id, note_id, member_id, pinned), update (pinned)
  on public.note_pins to authenticated;

-- Op notes rechtstreeks op de rij (insert ... returning ziet de nieuwe rij niet via een opzoekfunctie).
create policy notes_select on public.notes for select to authenticated
  using (household_id in (select private.my_household_ids())
         and (visibility = 'household' or owner_member_id = private.my_member_id(household_id)));
create policy notes_insert on public.notes for insert to authenticated
  with check (household_id in (select private.my_household_ids())
              and (visibility = 'household' or owner_member_id = private.my_member_id(household_id)));
create policy notes_update on public.notes for update to authenticated
  using (household_id in (select private.my_household_ids())
         and (visibility = 'household' or owner_member_id = private.my_member_id(household_id)))
  with check (household_id in (select private.my_household_ids())
              and (visibility = 'household' or owner_member_id = private.my_member_id(household_id)));

create policy note_items_select on public.note_items for select to authenticated
  using (household_id in (select private.my_household_ids()) and private.note_visible(note_id));
create policy note_items_insert on public.note_items for insert to authenticated
  with check (household_id in (select private.my_household_ids()) and private.note_visible(note_id));
create policy note_items_update on public.note_items for update to authenticated
  using (household_id in (select private.my_household_ids()) and private.note_visible(note_id))
  with check (household_id in (select private.my_household_ids()) and private.note_visible(note_id));

create policy note_links_select on public.note_links for select to authenticated
  using (household_id in (select private.my_household_ids()) and private.note_visible(note_id));
create policy note_links_insert on public.note_links for insert to authenticated
  with check (household_id in (select private.my_household_ids()) and private.note_visible(note_id));
create policy note_links_update on public.note_links for update to authenticated
  using (household_id in (select private.my_household_ids()) and private.note_visible(note_id))
  with check (household_id in (select private.my_household_ids()) and private.note_visible(note_id));

create policy note_pins_select on public.note_pins for select to authenticated
  using (household_id in (select private.my_household_ids()) and member_id = private.my_member_id(household_id)
         and private.note_visible(note_id));
create policy note_pins_insert on public.note_pins for insert to authenticated
  with check (household_id in (select private.my_household_ids()) and member_id = private.my_member_id(household_id)
              and private.note_visible(note_id));
create policy note_pins_update on public.note_pins for update to authenticated
  using (household_id in (select private.my_household_ids()) and member_id = private.my_member_id(household_id)
         and private.note_visible(note_id))
  with check (household_id in (select private.my_household_ids()) and member_id = private.my_member_id(household_id)
              and private.note_visible(note_id));

-- ---------------------------------------------------------------------------------------------
-- Privénotities volgen het account; pins zijn persoonlijk
-- ---------------------------------------------------------------------------------------------
create function private.notities_before_account_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notes where visibility = 'private' and owner_user_id = old.id;
  delete from public.note_pins p using public.household_members m
    where m.household_id = p.household_id and m.id = p.member_id and m.user_id = old.id;
  return old;
end $$;
revoke all on function private.notities_before_account_delete() from public, anon, authenticated;
-- De naam sorteert vóór komtgoed_before_account_delete: het lid heeft dan nog zijn account.
create trigger aa_notities_before_account_delete before delete on auth.users
  for each row execute function private.notities_before_account_delete();

create function private.notities_drop_private_on_unlink()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notes n
    where n.household_id = old.household_id and n.visibility = 'private'
      and (n.owner_member_id = old.id or n.owner_user_id = old.user_id);
  delete from public.note_pins p where p.household_id = old.household_id and p.member_id = old.id;
  return null;
end $$;
revoke all on function private.notities_drop_private_on_unlink() from public, anon, authenticated;
create trigger members_unlink_private_notities after update of user_id on public.household_members
  for each row when (old.user_id is not null and new.user_id is distinct from old.user_id)
  execute function private.notities_drop_private_on_unlink();

-- Gearchiveerd lid na de bewaartermijn: ook privénotities en de eigen pins (zelfde signatuur en rechten).
create or replace function private.purge_member_private(p_household uuid, p_member uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; m integer; k integer; q integer;
begin
  delete from public.events e
    where e.household_id = p_household and e.owner_member_id = p_member and e.visibility = 'private';
  get diagnostics n = row_count;
  delete from public.documents d
    where d.household_id = p_household and d.owner_member_id = p_member and d.visibility = 'private';
  get diagnostics m = row_count;
  delete from public.possessions p
    where p.household_id = p_household and p.owner_member_id = p_member and p.visibility = 'private';
  get diagnostics k = row_count;
  delete from public.notes x
    where x.household_id = p_household and x.owner_member_id = p_member and x.visibility = 'private';
  get diagnostics q = row_count;
  delete from public.note_pins p where p.household_id = p_household and p.member_id = p_member;
  return n + m + k + q;
end $$;
revoke all on function private.purge_member_private(uuid, uuid) from public, anon, authenticated;

-- De dagelijkse ronde kijkt ook naar privénotities (zonder dit bleef een notitie van een gearchiveerd lid zonder
-- privé-afspraken staan). Verder ongewijzigd ten opzichte van migratie 20261019120000.
create or replace function private.purge_archived_private()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  h uuid;
  m uuid;
  totaal integer := 0;
begin
  for h in
    select distinct mm.household_id from public.household_members mm
    where mm.status = 'archived' and mm.archived_at < now() - private.archive_retention()
      and (exists (select 1 from public.events e
                    where e.household_id = mm.household_id and e.owner_member_id = mm.id and e.visibility = 'private')
           or exists (select 1 from public.notes n
                    where n.household_id = mm.household_id and n.owner_member_id = mm.id and n.visibility = 'private'))
    order by 1
  loop
    begin
      perform private.lock_household(h);
      -- Opnieuw bepalen onder de vergrendeling: een herstel kan net voor zijn geweest.
      for m in
        select mm.id from public.household_members mm
        where mm.household_id = h and mm.status = 'archived' and mm.archived_at < now() - private.archive_retention()
      loop
        totaal := totaal + private.purge_member_private(h, m);
      end loop;
    exception when others then
      raise warning 'Thuisplanner archief opruimen: huishouden % overgeslagen (%)', h, sqlerrm;
    end;
  end loop;
  return totaal;
end $$;
revoke all on function private.purge_archived_private() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Definitief wissen, 30 dagen na verwijderen (NT7)
-- ---------------------------------------------------------------------------------------------
create function private.notities_opruimen()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; i integer; l integer;
begin
  delete from public.note_items x where x.deleted_at < now() - interval '30 days';
  get diagnostics i = row_count;
  delete from public.note_links x where x.deleted_at < now() - interval '30 days';
  get diagnostics l = row_count;
  -- Regels, koppelingen en pins van een gewiste notitie verdwijnen mee (on delete cascade).
  delete from public.notes x where x.deleted_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n + i + l;
end $$;
revoke all on function private.notities_opruimen() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $s$ select cron.schedule('thuisplanner-notities-opruimen', '23 4 * * *', 'select private.notities_opruimen()') $s$;
  end if;
end $$;
