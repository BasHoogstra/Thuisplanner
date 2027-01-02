-- Thuisplanner · Evenementen V1 (bouwopdracht van Bas, 11 december 2026; docs/thuisplanner-evenementen.md).
-- ALLEEN LOKAAL, op een eigen stack. Niet naar staging of de bèta zonder een afzonderlijk akkoord. Nummer van de
-- regie; hernummerd op 2 januari 2027 (was 20261211120000), want het moet na de hoogste online migratie komen.
--
-- Een evenement (verjaardag, Sinterklaas, verhuizing) is een tijdelijke, gedeelde omgeving binnen het huishouden, met
-- eigen afvinklijsten. Uitbreidend: drie nieuwe tabellen; geen bestaande tabel, kolom of functie verandert.
--
-- Productbeslissingen (bouwopdracht, §2–§7):
--  1. Gedeeld binnen het huishouden: ieder actief lid leest en wijzigt (zoals Vakanties en Plannen). Geen persoonlijke
--     evenementen en geen koppeling tussen huishoudens.
--  2. Een evenement heeft een naam, een datum (verplicht: het staat in de agenda) en een optionele omschrijving.
--     Archiveren is archived_on (de dag waarop); terugzetten maakt het leeg.
--  3. Meerdere afvinklijsten per evenement, elk met een naam, een optionele deadline en een volgorde.
--  4. De items van een lijst zijn bewust GEEN taken: ze staan niet in het Overzicht of de Agenda (§3 van de opdracht).
--     Wie een item afvinkt en wanneer, legt de server vast (niet de app): done_by_member_id en done_at.
--  5. Gelijktijdig werken: elk item is een eigen rij, dus twee mensen die verschillende items afvinken, raken elkaar niet.
--     Wijzigen van namen en datums gaat met versiecontrole (zoals overal). Afvinken zet een gewenste stand (aan of uit);
--     de server houdt het eerste afvinkmoment vast, zodat twee keer afvinken niets overschrijft.
--  6. Verwijderen = markeren (deleted_at); er is geen delete-recht. Een verwijderde lijst of een verwijderd evenement
--     neemt geen nieuwe items of lijsten meer aan.
--
-- Schrijven via de API (kolomrechten + RLS + guard_content), zoals Plannen. Seintjes via ping_content: alleen {t, id, v, op}.
-- Voorbereid op later (buiten V1): toewijzen aan leden, koppeling met Boodschappen, herinneringen, dupliceren en sjablonen
-- kunnen als kolommen of koppeltabellen bij deze tabellen komen, zonder deze te wijzigen.

-- ---------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------
create table public.occasions (
  id uuid primary key default gen_random_uuid(),     -- de app maakt de UUID
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  occasion_date date not null,
  description text check (description is null or char_length(description) <= 4000),
  archived_on date,                                   -- leeg = actief
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint occasions_household_id_key unique (household_id, id)
);
create index occasions_household_idx on public.occasions (household_id, occasion_date);

create table public.occasion_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  occasion_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  due_date date,                                      -- de deadline van deze lijst; leeg = geen
  position integer not null default 0,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint occasion_lists_household_id_key unique (household_id, id),
  constraint occasion_lists_occasion_key unique (household_id, occasion_id, id),
  constraint occasion_lists_occasion_fkey foreign key (household_id, occasion_id)
    references public.occasions (household_id, id) on delete cascade
);
create index occasion_lists_occasion_idx on public.occasion_lists (household_id, occasion_id, position);

create table public.occasion_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  occasion_id uuid not null,
  list_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  done_at timestamptz,                                -- afgevinkt: het moment (de server zet het)
  done_by_member_id uuid,                             -- wie afvinkte (de server zet het)
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint occasion_items_household_id_key unique (household_id, id),
  -- Een item hoort bij een lijst van hetzelfde evenement en hetzelfde huishouden (samengestelde verwijzing).
  constraint occasion_items_list_fkey foreign key (household_id, occasion_id, list_id)
    references public.occasion_lists (household_id, occasion_id, id) on delete cascade,
  -- Leden worden niet hard verwijderd (alleen gearchiveerd); hard alleen met het hele huishouden.
  constraint occasion_items_done_by_fkey foreign key (household_id, done_by_member_id)
    references public.household_members (household_id, id) on delete set null (done_by_member_id),
  constraint occasion_items_done_check check (done_by_member_id is null or done_at is not null)
);
create index occasion_items_list_idx on public.occasion_items (household_id, list_id);
create index occasion_items_occasion_idx on public.occasion_items (household_id, occasion_id);

-- ---------------------------------------------------------------------------------------------
-- Bewaking
-- ---------------------------------------------------------------------------------------------
-- Lijsten: het evenement ligt vast; een nieuwe lijst alleen in een bestaand, niet verwijderd evenement. Vergrendeld
-- (for share), zodat toevoegen en tegelijk verwijderen niet kunnen kruisen. Security invoker (review PR #103): het
-- evenement wordt met de RLS van de aanroeper gelezen, dus alleen een evenement van een eigen huishouden; for share mag,
-- want authenticated heeft updaterecht op occasions. Het lidmaatschap zelf controleert ook guard_content.
create function private.guard_occasion_list()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.occasion_id <> old.occasion_id then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    perform 1 from public.occasions o
      where o.household_id = new.household_id and o.id = new.occasion_id and o.deleted_at is null for share;
    if not found then
      raise exception 'Evenement niet gevonden' using errcode = 'P0002';
    end if;
  end if;
  return new;
end $$;

-- Items: evenement en lijst liggen vast; een nieuw item alleen in een bestaande, niet verwijderde lijst van een niet
-- verwijderd evenement (review PR #103: verwijderen van een evenement laat zijn lijsten staan). Afvinken: via de
-- API bepaalt de server het moment en wie het deed (de eigen ledenrij van de aanroeper); de app kan alleen aan of uit
-- vragen. Al afgevinkt en nog eens afgevinkt: het eerste moment en de eerste persoon blijven staan.
-- Invoker (zoals guard_task_plan): current_user moet de echte rol zijn. De lijst wordt dan met RLS gelezen, dus alleen
-- een lijst van een eigen huishouden; for share mag, want authenticated heeft updaterecht op occasion_lists.
create function private.guard_occasion_item()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.occasion_id <> old.occasion_id or new.list_id <> old.list_id) then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    perform 1 from public.occasions o
      where o.household_id = new.household_id and o.id = new.occasion_id and o.deleted_at is null for share;
    if not found then
      raise exception 'Evenement niet gevonden' using errcode = 'P0002';
    end if;
    perform 1 from public.occasion_lists l
      where l.household_id = new.household_id and l.occasion_id = new.occasion_id and l.id = new.list_id
        and l.deleted_at is null for share;
    if not found then
      raise exception 'Lijst niet gevonden' using errcode = 'P0002';
    end if;
  end if;
  if current_user in ('anon', 'authenticated') then
    if new.done_at is null then
      new.done_by_member_id := null;
    elsif tg_op = 'UPDATE' and old.done_at is not null then
      new.done_at := old.done_at;
      new.done_by_member_id := old.done_by_member_id;
    else
      new.done_at := now();
      new.done_by_member_id := private.my_member_id(new.household_id);
    end if;
  end if;
  return new;
end $$;

revoke all on function private.guard_occasion_list(), private.guard_occasion_item() from public, anon, authenticated;

-- guard_content: vaste kolommen, versie, tijden en (via de API) vergrendelen + lidmaatschap opnieuw controleren.
create trigger occasions_guard before insert or update on public.occasions
  for each row execute function private.guard_content();
create trigger occasion_lists_guard before insert or update on public.occasion_lists
  for each row execute function private.guard_content();
create trigger occasion_lists_refs before insert or update on public.occasion_lists
  for each row execute function private.guard_occasion_list();
create trigger occasion_items_guard before insert or update on public.occasion_items
  for each row execute function private.guard_content();
create trigger occasion_items_refs before insert or update on public.occasion_items
  for each row execute function private.guard_occasion_item();

-- Seintjes zonder inhoud: {t, id, v, op}.
create trigger occasions_ping after insert or update or delete on public.occasions
  for each row execute function private.ping_content();
create trigger occasion_lists_ping after insert or update or delete on public.occasion_lists
  for each row execute function private.ping_content();
create trigger occasion_items_ping after insert or update or delete on public.occasion_items
  for each row execute function private.ping_content();

-- ---------------------------------------------------------------------------------------------
-- Row Level Security en rechten (zoals Plannen)
-- ---------------------------------------------------------------------------------------------
alter table public.occasions enable row level security;
alter table public.occasion_lists enable row level security;
alter table public.occasion_items enable row level security;

revoke all on table public.occasions, public.occasion_lists, public.occasion_items from public, anon, authenticated;

grant select, insert (id, household_id, name, occasion_date, description),
  update (name, occasion_date, description, archived_on, deleted_at)
  on public.occasions to authenticated;
grant select, insert (id, household_id, occasion_id, name, due_date, position),
  update (name, due_date, position, deleted_at)
  on public.occasion_lists to authenticated;
-- done_by_member_id is niet schrijfbaar: de server vult het in (guard_occasion_item).
grant select, insert (id, household_id, occasion_id, list_id, name),
  update (name, done_at, deleted_at)
  on public.occasion_items to authenticated;

create policy occasions_select on public.occasions for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy occasions_insert on public.occasions for insert to authenticated
  with check (household_id in (select private.my_household_ids()));
create policy occasions_update on public.occasions for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy occasion_lists_select on public.occasion_lists for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy occasion_lists_insert on public.occasion_lists for insert to authenticated
  with check (household_id in (select private.my_household_ids()));
create policy occasion_lists_update on public.occasion_lists for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy occasion_items_select on public.occasion_items for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy occasion_items_insert on public.occasion_items for insert to authenticated
  with check (household_id in (select private.my_household_ids()));
create policy occasion_items_update on public.occasion_items for update to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
