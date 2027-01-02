-- Thuisplanner · Herhalende taken (besluit 15). ALLEEN LOKAAL: bouwen met akkoord van Bas (16 december 2026); online alleen na
-- een afzonderlijk akkoord. Nummer van de regie; hernummerd op 2 januari 2027
-- (was 20261216120000), want het moet na de hoogste online migratie komen.
--
-- AFHANKELIJK VAN PR #50: onderdeel 1 is het gedeelde herhalingscontract uit die PR (review/a1-herhaalcontract). Niet mergen
-- zonder afzonderlijk besluit van de eigenaar.
--
-- Alleen uitbreidend: zes kolommen op tasks, één tabel en functies. Bestaande taken veranderen niet.
-- - Een reeks is één gewone taak met een herhaalregel; de keren worden berekend. due_date is de eerste keer.
-- - task_occurrences heeft alleen een rij voor een keer die is afgevinkt, weer opengezet, overgeslagen of losgemaakt.
-- - "Alleen deze" wijzigen maakt van die keer een gewone taak (series_task_id, original_date).
-- - Een oudere app ziet een reeks als één taak. Afvinken weigert de database dan, zodat de reeks heel blijft.
-- Gate 9: taken zijn gedeeld; task_occurrences volgt dezelfde leesregel. Schrijven gaat alleen via de functies hieronder.

-- ---------------------------------------------------------------------------------------------
-- 1. Het gedeelde herhalingscontract (PR #50, ongewijzigd). Zelfde regels als app/src/lib/herhaalregel.ts, getoetst met
--    dezelfde vectoren (tests/herhaalregel/vectoren.json). Puur: leest geen tabel.
-- ---------------------------------------------------------------------------------------------

-- De n-de (1–4) of laatste (-1) weekdag van een maand.
create function private.rule_nth_weekday(p_year integer, p_month integer, p_code text)
returns date language sql immutable strict set search_path = '' as $$
  select case when c.n = -1
    then c.laatste - ((extract(isodow from c.laatste)::int - c.doel + 7) % 7)
    else c.eerste + ((c.doel - extract(isodow from c.eerste)::int + 7) % 7) + (c.n - 1) * 7
  end
  from (select case when left(p_code, 2) = '-1' then -1 else left(p_code, 1)::int end as n,
               array_position(array['MO','TU','WE','TH','FR','SA','SU'], right(p_code, 2)) as doel,
               make_date(p_year, p_month, 1) as eerste,
               (make_date(p_year, p_month, 1) + interval '1 month' - interval '1 day')::date as laatste) c;
$$;

-- Fouten in een regel (leeg = geldig), met dezelfde codes en volgorde als controleerRegel in herhaalregel.ts.
create function private.rule_check(
  p_anchor date, p_freq text, p_interval integer, p_byday text[], p_until date, p_count integer)
returns text[] language plpgsql immutable set search_path = '' as $$
declare
  f text[] := '{}';
  iv integer := coalesce(p_interval, 1);
  codes constant text[] := array['MO','TU','WE','TH','FR','SA','SU'];
begin
  if p_anchor is null then return array['anker']; end if;
  if p_freq is null or p_freq not in ('daily', 'weekly', 'monthly', 'yearly') then return array['freq']; end if;
  if iv < 1 or iv > 99 then f := array_append(f, 'interval'); end if;
  if p_until is not null and p_count is not null then f := array_append(f, 'until_en_count'); end if;
  if p_until is not null and p_until < p_anchor then f := array_append(f, 'until'); end if;
  if p_count is not null and (p_count < 1 or p_count > 999) then f := array_append(f, 'count'); end if;
  if p_byday is not null then
    if cardinality(p_byday) = 0 or p_freq = 'daily' then
      f := array_append(f, 'byday');
    elsif p_freq = 'weekly' then
      if not (p_byday <@ codes) or array_position(p_byday, null) is not null
         or (select count(distinct x) from unnest(p_byday) x) <> cardinality(p_byday) then
        f := array_append(f, 'byday');
      elsif not (codes[extract(isodow from p_anchor)::int] = any (p_byday)) then
        f := array_append(f, 'anker_past_niet');
      end if;
    elsif cardinality(p_byday) <> 1 or p_byday[1] is null or p_byday[1] !~ '^(-1|[1-4])(MO|TU|WE|TH|FR|SA|SU)$' then
      f := array_append(f, 'byday');
    elsif private.rule_nth_weekday(extract(year from p_anchor)::int, extract(month from p_anchor)::int, p_byday[1]) <> p_anchor then
      f := array_append(f, 'anker_past_niet');
    end if;
  end if;
  return f;
end $$;

-- Past de dag bij het patroon van de regel (zonder begin, einde of count)?
create function private.rule_matches(
  p_anchor date, p_freq text, p_interval integer, p_byday text[], p_day date)
returns boolean language sql immutable set search_path = '' as $$
  select case p_freq
    when 'daily' then (p_day - p_anchor) % p_interval = 0
    when 'weekly' then
      ((p_day - extract(isodow from p_day)::int) - (p_anchor - extract(isodow from p_anchor)::int)) / 7 % p_interval = 0
      and (array['MO','TU','WE','TH','FR','SA','SU'])[extract(isodow from p_day)::int]
          = any (coalesce(p_byday, array[(array['MO','TU','WE','TH','FR','SA','SU'])[extract(isodow from p_anchor)::int]]))
    when 'monthly' then
      ((extract(year from p_day)::int - extract(year from p_anchor)::int) * 12
        + extract(month from p_day)::int - extract(month from p_anchor)::int) % p_interval = 0
      and case when p_byday is null then extract(day from p_day) = extract(day from p_anchor)
               else private.rule_nth_weekday(extract(year from p_day)::int, extract(month from p_day)::int, p_byday[1]) = p_day end
    when 'yearly' then
      extract(month from p_day) = extract(month from p_anchor)
      and (extract(year from p_day)::int - extract(year from p_anchor)::int) % p_interval = 0
      and case when p_byday is null then extract(day from p_day) = extract(day from p_anchor)
               else private.rule_nth_weekday(extract(year from p_day)::int, extract(month from p_day)::int, p_byday[1]) = p_day end
    else false
  end;
$$;

-- Het hoeveelste voorkomen is p_day (1 = het anker)? Telt alleen de keren in [anker, p_day] en stopt zodra er
-- meer dan p_max zijn geteld. Alleen nodig bij count.
create function private.rule_index(
  p_anchor date, p_freq text, p_interval integer, p_byday text[], p_day date, p_max integer)
returns integer language plpgsql immutable set search_path = '' as $$
declare
  n integer := 0;
  k integer := 0;
  d date;
  ma date;
  pos integer;
  mi integer;
  bd text[];
  codes constant text[] := array['MO','TU','WE','TH','FR','SA','SU'];
begin
  if p_freq = 'daily' then
    return (p_day - p_anchor) / p_interval + 1;
  end if;
  if p_freq = 'weekly' then
    bd := coalesce(p_byday, array[codes[extract(isodow from p_anchor)::int]]);
    loop
      ma := p_anchor - (extract(isodow from p_anchor)::int - 1) + k * p_interval * 7;
      exit when ma > p_day;
      for pos in 1..7 loop
        if codes[pos] = any (bd) then
          d := ma + (pos - 1);
          if d >= p_anchor and d <= p_day then n := n + 1; end if;
        end if;
      end loop;
      exit when n > p_max;
      k := k + 1;
    end loop;
    return n;
  end if;
  -- monthly en yearly: per periode hoogstens één datum
  loop
    mi := extract(year from p_anchor)::int * 12 + extract(month from p_anchor)::int - 1
          + k * case when p_freq = 'monthly' then p_interval else p_interval * 12 end;
    exit when make_date(mi / 12, mi % 12 + 1, 1) > p_day;
    if p_byday is not null then
      d := private.rule_nth_weekday(mi / 12, mi % 12 + 1, p_byday[1]);
    elsif extract(day from p_anchor)::int <= extract(day from (make_date(mi / 12, mi % 12 + 1, 1) + interval '1 month' - interval '1 day'))::int then
      d := make_date(mi / 12, mi % 12 + 1, extract(day from p_anchor)::int);
    else
      d := null;
    end if;
    if d is not null and d >= p_anchor and d <= p_day then n := n + 1; end if;
    exit when n > p_max;
    k := k + 1;
  end loop;
  return n;
end $$;

-- Komt de reeks op deze dag voor? (Zonder uitzonderingen en losgemaakte voorkomens: die horen bij het domein.)
create function private.rule_occurs_on(
  p_anchor date, p_freq text, p_interval integer, p_byday text[], p_until date, p_count integer, p_day date)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if p_day is null or cardinality(private.rule_check(p_anchor, p_freq, p_interval, p_byday, p_until, p_count)) > 0 then
    return false;
  end if;
  if p_day < p_anchor or (p_until is not null and p_day > p_until) then return false; end if;
  if not private.rule_matches(p_anchor, p_freq, coalesce(p_interval, 1), p_byday, p_day) then return false; end if;
  return p_count is null
      or private.rule_index(p_anchor, p_freq, coalesce(p_interval, 1), p_byday, p_day, p_count) <= p_count;
end $$;

revoke all on function private.rule_nth_weekday(integer, integer, text),
  private.rule_check(date, text, integer, text[], date, integer),
  private.rule_matches(date, text, integer, text[], date),
  private.rule_index(date, text, integer, text[], date, integer),
  private.rule_occurs_on(date, text, integer, text[], date, integer, date) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. De reeks: kolommen op tasks
-- ---------------------------------------------------------------------------------------------
alter table public.tasks add column recurrence_freq text;
alter table public.tasks add column recurrence_interval integer;
alter table public.tasks add column recurrence_byday text[];
alter table public.tasks add column recurrence_until date;
-- Alleen bij een losgemaakte keer, gezet door edit_task_occurrence: bij welke reeks en welke dag hij hoorde.
alter table public.tasks add column series_task_id uuid;
alter table public.tasks add column original_date date;

alter table public.tasks add constraint tasks_series_fkey foreign key (household_id, series_task_id)
  references public.tasks (household_id, id) on delete cascade;
alter table public.tasks add constraint tasks_series_check check ((series_task_id is null) = (original_date is null));
-- Een reeks: een eerste keer, geen eigen vinkje (dat gaat per keer), geen losgemaakte keer, en in v1 niet bij een vakantie
-- of plan. Zonder reeks zijn de andere herhaalvelden leeg.
alter table public.tasks add constraint tasks_recurrence_check check (
  case when recurrence_freq is null
    then recurrence_interval is null and recurrence_byday is null and recurrence_until is null
    else recurrence_interval is not null and due_date is not null and done_on is null and started_on is null
         and series_task_id is null and trip_id is null and plan_id is null
  end);
create unique index tasks_series_original_key on public.tasks (household_id, series_task_id, original_date)
  where series_task_id is not null;

-- De regel zelf controleren, voor elke rol. Security definer: zo hoeft niemand de regelfuncties te mogen uitvoeren (een check
-- op de tabel zou dat vragen voor elke gewone taak).
create function private.guard_task_recurrence()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.recurrence_freq is null then return new; end if;
  new.recurrence_interval := coalesce(new.recurrence_interval, 1);
  if cardinality(private.rule_check(new.due_date, new.recurrence_freq, new.recurrence_interval, new.recurrence_byday,
                                    new.recurrence_until, null)) > 0 then
    raise exception 'Deze herhaling klopt niet' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger tasks_recurrence before insert or update on public.tasks
  for each row execute function private.guard_task_recurrence();

-- De hele reeks verwijderen neemt de losgemaakte keren mee; de reeks terugzetten zet precies die ook terug.
create function private.cascade_task_series()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update public.tasks set deleted_at = new.deleted_at
      where household_id = new.household_id and series_task_id = new.id and deleted_at is null;
  elsif new.deleted_at is null and old.deleted_at is not null then
    update public.tasks set deleted_at = null
      where household_id = new.household_id and series_task_id = new.id and deleted_at = old.deleted_at;
  end if;
  return null;
end $$;
create trigger tasks_series_cascade after update of deleted_at on public.tasks
  for each row when (new.recurrence_freq is not null and new.deleted_at is distinct from old.deleted_at)
  execute function private.cascade_task_series();

grant insert (recurrence_freq, recurrence_interval, recurrence_byday, recurrence_until),
  update (recurrence_freq, recurrence_interval, recurrence_byday, recurrence_until) on public.tasks to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Afvinken per keer
-- ---------------------------------------------------------------------------------------------
create table public.task_occurrences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  task_id uuid not null,
  occurrence_date date not null,
  state text not null check (state in ('open', 'done', 'skipped', 'detached')),
  done_on date,
  done_by_member_id uuid,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint task_occurrences_task_fkey foreign key (household_id, task_id)
    references public.tasks (household_id, id) on delete cascade,
  constraint task_occurrences_done_by_fkey foreign key (household_id, done_by_member_id)
    references public.household_members (household_id, id) on delete set null (done_by_member_id),
  constraint task_occurrences_done_check check ((state = 'done') = (done_on is not null)
    and (done_by_member_id is null or state = 'done')),
  constraint task_occurrences_day_key unique (household_id, task_id, occurrence_date)
);
create index task_occurrences_done_by_idx on public.task_occurrences (household_id, done_by_member_id)
  where done_by_member_id is not null;

create function private.guard_task_occurrence()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id or new.household_id <> old.household_id or new.task_id <> old.task_id
     or new.occurrence_date <> old.occurrence_date or new.created_at <> old.created_at then
    raise exception 'Vaste kolommen kunnen niet veranderen' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger task_occurrences_guard before update on public.task_occurrences
  for each row execute function private.guard_task_occurrence();
create trigger task_occurrences_ping after insert or update or delete on public.task_occurrences
  for each row execute function private.ping_content();

alter table public.task_occurrences enable row level security;
revoke all on table public.task_occurrences from public, anon, authenticated;
grant select on public.task_occurrences to authenticated;
create policy task_occurrences_select on public.task_occurrences for select to authenticated
  using (household_id in (select private.my_household_ids()));

-- ---------------------------------------------------------------------------------------------
-- 4. De functies
-- ---------------------------------------------------------------------------------------------
-- Vergrendelt het huishouden (gedeeld) en dan de reeks, en controleert lidmaatschap en dag. Een onbekende taak, een verwijderde
-- taak en een taak van een ander huishouden geven dezelfde fout.
create function private.lock_task_series(p_task uuid, p_date date, out t public.tasks, out me uuid)
language plpgsql security definer set search_path = '' as $$
declare
  hid uuid;
begin
  perform private.require_uid();
  select x.household_id into hid from public.tasks x where x.id = p_task;
  if not found then raise exception 'Taak niet gevonden' using errcode = 'P0002'; end if;
  perform private.lock_household_shared(hid);
  me := private.my_member_id(hid);
  select * into t from public.tasks x where x.id = p_task for update;
  if me is null or not found or t.deleted_at is not null then
    raise exception 'Taak niet gevonden' using errcode = 'P0002';
  end if;
  if t.recurrence_freq is null then raise exception 'Dit is geen herhalende taak' using errcode = '22023'; end if;
  if not private.rule_occurs_on(t.due_date, t.recurrence_freq, t.recurrence_interval, t.recurrence_byday, t.recurrence_until,
                                null, p_date) then
    raise exception 'Deze datum hoort niet bij de reeks' using errcode = '22023';
  end if;
end $$;

-- Eén keer afvinken ('done'), weer openzetten ('open') of overslaan ('skipped'). p_version: de versie van deze keer, of null
-- als er nog niets over is vastgelegd. Staat de keer al zo, dan verandert er niets: twee mensen die tegelijk afvinken, krijgen
-- allebei gelijk. p_done_on is de dag op het toestel, zoals tasks.done_on. Geeft de versie van de keer (0 = geen rij).
create function private.set_task_occurrence(p_task uuid, p_date date, p_state text, p_version integer, p_done_on date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  o public.task_occurrences%rowtype;
  uit integer;
begin
  if p_state is null or p_state not in ('open', 'done', 'skipped') then
    raise exception 'Onbekende stand' using errcode = '22023';
  end if;
  r := private.lock_task_series(p_task, p_date);
  select * into o from public.task_occurrences x
    where x.household_id = (r.t).household_id and x.task_id = p_task and x.occurrence_date = p_date for update;
  if not found then
    if p_version is not null then raise exception 'Iemand anders heeft dit net aangepast' using errcode = 'PT409'; end if;
    if p_state = 'open' then return 0; end if;
    insert into public.task_occurrences (household_id, task_id, occurrence_date, state, done_on, done_by_member_id)
      values ((r.t).household_id, p_task, p_date, p_state,
              case when p_state = 'done' then coalesce(p_done_on, current_date) end, case when p_state = 'done' then r.me end)
      returning version into uit;
    return uit;
  end if;
  if o.state = 'detached' then raise exception 'Deze keer is al los aangepast' using errcode = '23505'; end if;
  if o.state = p_state then return o.version; end if;
  if p_version is distinct from o.version then
    raise exception 'Iemand anders heeft dit net aangepast' using errcode = 'PT409';
  end if;
  update public.task_occurrences x set state = p_state,
      done_on = case when p_state = 'done' then coalesce(p_done_on, current_date) end,
      done_by_member_id = case when p_state = 'done' then r.me end
    where x.id = o.id returning x.version into uit;
  return uit;
end $$;

-- "Alleen deze" wijzigen: de keer wordt een gewone taak met id p_id. Een vinkje en de koppeling met een spul gaan mee. Dezelfde
-- opdracht nog een keer (antwoord kwijt) maakt niets dubbel. Geeft de versie van de losse taak.
create function private.edit_task_occurrence(
  p_task uuid, p_date date, p_id uuid, p_version integer, p_title text, p_due_date date, p_assignee uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  r record;
  o public.task_occurrences%rowtype;
  uit integer;
begin
  if p_id is null or private.clean_text(p_title, 200) is null then
    raise exception 'Geef de taak een id en een titel' using errcode = '22023';
  end if;
  r := private.lock_task_series(p_task, p_date);
  select * into o from public.task_occurrences x
    where x.household_id = (r.t).household_id and x.task_id = p_task and x.occurrence_date = p_date for update;
  if o.state = 'detached' then
    select x.version into uit from public.tasks x
      where x.id = p_id and x.household_id = (r.t).household_id and x.series_task_id = p_task and x.original_date = p_date;
    if found then return uit; end if;
    raise exception 'Deze keer is al los aangepast' using errcode = '23505';
  end if;
  if p_version is distinct from o.version then
    raise exception 'Iemand anders heeft dit net aangepast' using errcode = 'PT409';
  end if;
  if o.state = 'skipped' then raise exception 'Deze keer is verwijderd' using errcode = '23505'; end if;
  if p_assignee is not null then perform private.check_participants((r.t).household_id, array[p_assignee]); end if;
  insert into public.tasks (id, household_id, title, due_date, assignee_member_id, possession_id, done_on, done_by_member_id,
                            series_task_id, original_date)
    values (p_id, (r.t).household_id, private.clean_text(p_title, 200), p_due_date, p_assignee, (r.t).possession_id,
            o.done_on, o.done_by_member_id, p_task, p_date)
    returning version into uit;
  if o.id is null then
    insert into public.task_occurrences (household_id, task_id, occurrence_date, state)
      values ((r.t).household_id, p_task, p_date, 'detached');
  else
    update public.task_occurrences x set state = 'detached', done_on = null, done_by_member_id = null where x.id = o.id;
  end if;
  return uit;
end $$;

create function public.set_task_occurrence(p_task uuid, p_date date, p_state text, p_version integer default null, p_done_on date default null)
returns integer language plpgsql security invoker set search_path = '' as $$
begin
  return private.set_task_occurrence(p_task, p_date, p_state, p_version, p_done_on);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;

create function public.edit_task_occurrence(
  p_task uuid, p_date date, p_id uuid, p_version integer, p_title text, p_due_date date, p_assignee uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
begin
  return private.edit_task_occurrence(p_task, p_date, p_id, p_version, p_title, p_due_date, p_assignee);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;

revoke all on function private.guard_task_recurrence(), private.cascade_task_series(), private.guard_task_occurrence(),
  private.lock_task_series(uuid, date), private.set_task_occurrence(uuid, date, text, integer, date),
  private.edit_task_occurrence(uuid, date, uuid, integer, text, date, uuid),
  public.set_task_occurrence(uuid, date, text, integer, date),
  public.edit_task_occurrence(uuid, date, uuid, integer, text, date, uuid) from public, anon, authenticated;
grant execute on function private.set_task_occurrence(uuid, date, text, integer, date),
  private.edit_task_occurrence(uuid, date, uuid, integer, text, date, uuid),
  public.set_task_occurrence(uuid, date, text, integer, date),
  public.edit_task_occurrence(uuid, date, uuid, integer, text, date, uuid) to authenticated;
