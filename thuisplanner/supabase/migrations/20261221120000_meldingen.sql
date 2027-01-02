-- Thuisplanner · Pushmeldingen, release M1: de database (docs/thuisplanner-pushmeldingen-ontwerp.md §3, §4, §6, §7 en §8
-- fase 1; contract docs/thuisplanner-pushmeldingen-contract.md §2–§5 en §8). Bouwt voort op spoor 1a (PR 99) en vervangt
-- dat nummer: 20261203120000 heeft nooit online gestaan en vervalt.
-- ALLEEN LOKAAL. Nummer 20261221120000 gereserveerd door de regie. Niet naar staging of de bèta zonder een afzonderlijk
-- akkoord en een verse back-up (ontwerp §9). Hoort ná 20261219120000 (agenda-indeling, sleutel agenda.stijl), maar werkt
-- ook als die er nog niet staat: voorkeur_geldig en reset_preferences noemen die sleutel hieronder zelf.
--
-- Wat erbij komt:
--  1. Voorkeuren: de sleutels meldingen.* in private.voorkeur_geldig (per onderdeel een kanaal, per gebeurtenis
--     eventueel een afwijking, momenten, stille uren, pauze), de keuze 'meldingen' in reset_preferences,
--     set_preferences (een profiel in één keer) en set_meldingen_pauze (met de klok van de server).
--  2. private.push_devices: de toestellen (het abonnement). Nooit leesbaar voor de app: alleen de functie
--     stuur-meldingen leest endpoint en sleutels, via meldingen_pak met de service-rol.
--  3. public.item_reminders: afwijken per afspraak of taak, alleen voor jezelf (RLS: alleen de eigen rij).
--  4. private.notification_outbox: "aan jou gegeven" (een trigger op tasks, alleen id's, alleen bij een echte wissel van
--     de verantwoordelijke).
--  5. private.notification_log: één rij per melding per toestel; de unieke sleutel maakt dubbel versturen onmogelijk.
--     private.meldingen_tellingen: na 14 dagen blijven alleen tellingen over.
--  6. private.meldingen_config: de noodschakelaar, de soorten en wie meedoet (alleen_accounts, of iedereen). Standaard
--     UIT en voor niemand: een lege lijst betekent niemand, niet iedereen.
--  7. De planner: private.voorkomens_in_venster (de enige aansluiting op herhalende afspraken),
--     private.meldingen_open_taken (de enige aansluiting op open taken; 20261224120000 vervangt haar voor herhalende
--     taken, en tot die online staat mogen meldingen en VITE_HERHAALTAKEN niet samen aan) en
--     private.meldingen_te_versturen(p_nu): wat er uit de ACTUELE gegevens af moet. Niets wordt vooruit ingepland.
--  8. De ronde (pg_cron, elke minuut): plannen en claimen; alleen bij werk roept ze via pg_net stuur-meldingen aan.
--  9. meldingen_pak / meldingen_klaar / meldingen_los met een claimtoken (zoals uitnodigingsmail_pak_ronde en
--     _gedeeld/verzendronde.ts). De rechtencontrole en de tekst komen pas in pak, opnieuw bij elke uitgifte.
-- 10. De RPC's van het contract (§3 en §4) en het opruimen (log 14 dagen, outbox 2 dagen, toestellen 60 dagen).
--
-- pg_cron, pg_net en Vault zijn op Supabase beschikbaar; in de nabootsing van de RLS-tests (gewone PostgreSQL) niet. Dan
-- worden het inplannen en de aanroep overgeslagen (dynamische SQL), zoals bij de bestaande rondes.
--
-- Een oude app merkt hier niets van: bestaande tabellen krijgen geen kolom, bestaande functies houden hun handtekening, en
-- de trigger op tasks laat een taakwijziging nooit mislukken.

-- =============================================================================================
-- 1. Voorkeuren (ontwerp §3.3, contract §2)
-- =============================================================================================
-- "HH:MM" per kwartier, binnen [p_van, p_tot] (als tekst te vergelijken: altijd twee cijfers).
create function private.meldingen_tijd_geldig(p_value jsonb, p_van text, p_tot text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_value) = 'string'
    and (p_value #>> '{}') ~ '^([01][0-9]|2[0-3]):(00|15|30|45)$'
    and (p_value #>> '{}') between p_van and p_tot, false)
$$;

-- Een lijst van 1 tot en met p_max verschillende waarden uit p_keuzes (momenten: hoogstens vijf, zoals het ontwerp zegt).
create function private.meldingen_lijst_geldig(p_value jsonb, p_keuzes jsonb, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(p_value) = 'array' then
    jsonb_array_length(p_value) between 1 and p_max
    and not exists (select 1 from jsonb_array_elements(p_value) x where jsonb_typeof(x) <> 'number' or not p_keuzes @> x)
    and (select count(distinct x) = count(*) from jsonb_array_elements(p_value) x) end, false)
$$;
-- Een moment als hele seconden sinds 1970 (0 = geen). Geen tekst: een waarde die hier doorheen komt, kan de planner nooit
-- laten struikelen.
create function private.meldingen_seconden_geldig(p_value jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(p_value) = 'number'
    then (p_value #>> '{}')::numeric between 0 and 4102444800 and (p_value #>> '{}')::numeric = trunc((p_value #>> '{}')::numeric) end, false)
$$;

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
    -- Agenda-indeling (20261219120000). Deze functie wordt in haar geheel vervangen: elke sleutel hoort hier te staan.
    when 'agenda.stijl' then p_value in ('"a"', '"b"')
    -- Meldingen. Ontbreekt een sleutel, dan geldt de standaard (private.meldingen_standaard).
    when 'meldingen.aan' then jsonb_typeof(p_value) = 'boolean'
    -- Het kanaal per onderdeel.
    when 'meldingen.kanaal.agenda' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.taken' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.boodschappen' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.verjaardagen' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.vakanties' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.spullen' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.kanaal.gezin' then p_value in ('"push"', '"app"', '"overzicht"', '"uit"')
    -- De afwijking per gebeurtenis; "volg" = het kanaal van het onderdeel.
    when 'meldingen.gebeurtenis.agenda.herinnering' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.agenda.nieuw' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.agenda.gewijzigd' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.agenda.geannuleerd' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.taken.toegewezen' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.taken.deadline' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.taken.verlopen' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    when 'meldingen.gebeurtenis.taken.afgerond' then p_value in ('"volg"', '"push"', '"app"', '"overzicht"', '"uit"')
    -- Momenten.
    when 'meldingen.agenda.vooraf' then private.meldingen_lijst_geldig(p_value, '[0, 5, 10, 15, 30, 60, 120, 1440]', 5)
    when 'meldingen.agenda.heledag' then p_value in ('"uit"', '"dag"', '"avond"')
    when 'meldingen.agenda.heledag.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '11:00')
                                           or private.meldingen_tijd_geldig(p_value, '18:00', '22:00')
    when 'meldingen.taken.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    when 'meldingen.verjaardagen.vooraf' then private.meldingen_lijst_geldig(p_value, '[0, 1, 7]', 5)
    when 'meldingen.verjaardagen.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    when 'meldingen.vakanties.vooraf' then private.meldingen_lijst_geldig(p_value, '[1, 3, 7]', 5)
    when 'meldingen.vakanties.tijd' then private.meldingen_tijd_geldig(p_value, '06:00', '21:00')
    -- Rust.
    when 'meldingen.stil' then jsonb_typeof(p_value) = 'boolean'
    when 'meldingen.stil.van' then private.meldingen_tijd_geldig(p_value, '00:00', '23:45')
    when 'meldingen.stil.tot' then private.meldingen_tijd_geldig(p_value, '00:00', '23:45')
    when 'meldingen.pauze.van' then private.meldingen_seconden_geldig(p_value)
    when 'meldingen.pauze.tot' then private.meldingen_seconden_geldig(p_value)
    when 'meldingen.inhoud' then p_value in ('"kort"', '"details"')
    else false
  end, false)
$$;

-- De standaard van elke meldingensleutel: het profiel Gebalanceerd. meldingen.agenda.heledag.tijd hangt af van de keuze
-- (dag 08:00, avond 19:00) en staat daarom niet in deze lijst (zie private.meldingen_heledag_tijd). Aan is hier geen
-- melding: er gaat pas iets weg als het account een toestel heeft aangemeld en in private.meldingen_config meedoet.
create function private.meldingen_standaard()
returns jsonb language sql immutable set search_path = '' as $$
  select '{"meldingen.aan": true,
           "meldingen.kanaal.agenda": "push", "meldingen.kanaal.taken": "push", "meldingen.kanaal.boodschappen": "app",
           "meldingen.kanaal.verjaardagen": "push", "meldingen.kanaal.vakanties": "app", "meldingen.kanaal.spullen": "app",
           "meldingen.kanaal.gezin": "push",
           "meldingen.gebeurtenis.agenda.herinnering": "volg", "meldingen.gebeurtenis.agenda.nieuw": "volg",
           "meldingen.gebeurtenis.agenda.gewijzigd": "app", "meldingen.gebeurtenis.agenda.geannuleerd": "volg",
           "meldingen.gebeurtenis.taken.toegewezen": "volg", "meldingen.gebeurtenis.taken.deadline": "volg",
           "meldingen.gebeurtenis.taken.verlopen": "volg", "meldingen.gebeurtenis.taken.afgerond": "app",
           "meldingen.agenda.vooraf": [30], "meldingen.agenda.heledag": "dag", "meldingen.taken.tijd": "08:00",
           "meldingen.verjaardagen.vooraf": [0], "meldingen.verjaardagen.tijd": "08:00",
           "meldingen.vakanties.vooraf": [1], "meldingen.vakanties.tijd": "19:00",
           "meldingen.stil": true, "meldingen.stil.van": "21:30", "meldingen.stil.tot": "07:00",
           "meldingen.pauze.van": 0, "meldingen.pauze.tot": 0, "meldingen.inhoud": "kort"}'::jsonb
$$;

-- Gaat een gebeurtenis als push? De eigen afwijking, en anders ("volg") het kanaal van het onderdeel. De kanalen app en
-- overzicht zijn bewaard voor de meldingenlijst en het dagoverzicht: ze geven geen push.
create function private.meldingen_push(p jsonb, p_onderdeel text, p_gebeurtenis text default null)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(coalesce(nullif(p->>('meldingen.gebeurtenis.' || p_onderdeel || '.' || p_gebeurtenis), 'volg'),
                           p->>('meldingen.kanaal.' || p_onderdeel)) = 'push', false)
$$;

-- Herstellen: 'weergave' zoals voorheen; 'meldingen' haalt alle sleutels met meldingen. weg (afwijkingen per item blijven).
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

-- Meerdere meldingensleutels in één keer (een profiel, of een onderdeel aan of uit): alles of niets, één nieuwe versie.
create function private.set_preferences(p_waarden jsonb)
returns table (prefs jsonb, version integer) language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_waarden is null or jsonb_typeof(p_waarden) <> 'object' or p_waarden = '{}'::jsonb
     or exists (select 1 from jsonb_each(p_waarden) e where e.key not like 'meldingen.%' or not private.voorkeur_geldig(e.key, e.value)) then
    raise exception 'Onbekende instelling' using errcode = '22023';
  end if;
  return query
  insert into public.account_preferences as a (user_id, prefs) values (uid, p_waarden)
  on conflict (user_id) do update set prefs = a.prefs || p_waarden, version = a.version + 1
  returning a.prefs, a.version;
end $$;

revoke all on function private.meldingen_tijd_geldig(jsonb, text, text), private.meldingen_lijst_geldig(jsonb, jsonb, integer),
  private.meldingen_seconden_geldig(jsonb), private.meldingen_standaard(), private.meldingen_push(jsonb, text, text)
  from public, anon, authenticated;

-- De geldende meldingenvoorkeuren van een account: de standaard, met de eigen meldingen.*-sleutels eroverheen.
create function private.meldingen_prefs(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.meldingen_standaard() || coalesce((
    select jsonb_object_agg(e.key, e.value) from public.account_preferences a, jsonb_each(a.prefs) e
    where a.user_id = p_user and e.key like 'meldingen.%'), '{}'::jsonb)
$$;
-- De tijd voor een afspraak van de hele dag: de eigen tijd als die bij de keuze past, anders de standaard van de keuze.
create function private.meldingen_heledag_tijd(p jsonb)
returns time language sql immutable set search_path = '' as $$
  select case
    when p->>'meldingen.agenda.heledag' = 'avond'
      then case when private.meldingen_tijd_geldig(p->'meldingen.agenda.heledag.tijd', '18:00', '22:00')
                then (p->>'meldingen.agenda.heledag.tijd')::time else '19:00'::time end
    else case when private.meldingen_tijd_geldig(p->'meldingen.agenda.heledag.tijd', '06:00', '11:00')
              then (p->>'meldingen.agenda.heledag.tijd')::time else '08:00'::time end
  end
$$;
revoke all on function private.meldingen_prefs(uuid), private.meldingen_heledag_tijd(jsonb) from public, anon, authenticated;

-- =============================================================================================
-- 2. Tabellen
-- =============================================================================================
-- De toestellen. Het abonnement (endpoint, p256dh, auth) is nooit leesbaar voor de app (ontwerp §3.2, §7.1).
create table private.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kanaal text not null default 'webpush' check (kanaal in ('webpush', 'apns', 'fcm')),
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  endpoint_hash text not null unique check (endpoint_hash ~ '^[0-9a-f]{64}$'),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  label text not null check (label in ('iPhone', 'iPad', 'Android', 'Computer')),
  timezone text not null check (char_length(timezone) <= 64),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failures smallint not null default 0 check (failures >= 0),
  proef_op timestamptz
);
create index push_devices_user_idx on private.push_devices (user_id);

-- Afwijken per item (ontwerp §3.4). item_id = de afspraak of de taak; de foreign key met cascade loopt per soort.
create table public.item_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  item_soort text not null check (item_soort in ('event', 'task')),
  event_id uuid,
  task_id uuid,
  item_id uuid generated always as (coalesce(event_id, task_id)) stored,
  voorkomen date,
  stand text not null check (stand in ('uit', 'vooraf', 'moment')),
  minuten integer,
  dag_offset smallint,
  tijd time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint item_reminders_event_fkey foreign key (household_id, event_id) references public.events (household_id, id) on delete cascade,
  constraint item_reminders_task_fkey foreign key (household_id, task_id) references public.tasks (household_id, id) on delete cascade,
  constraint item_reminders_item_check check (
    (item_soort = 'event' and event_id is not null and task_id is null) or (item_soort = 'task' and task_id is not null and event_id is null)),
  constraint item_reminders_stand_waarden check (
    (stand = 'uit' and minuten is null and dag_offset is null and tijd is null)
    or (stand = 'vooraf' and item_soort = 'event' and minuten in (0, 5, 10, 15, 30, 60, 120, 1440) and dag_offset is null and tijd is null)
    or (stand = 'moment' and minuten is null and dag_offset between -7 and 0 and tijd is not null
        and extract(minute from tijd)::int in (0, 15, 30, 45) and extract(second from tijd) = 0))
);
create unique index item_reminders_uniek on public.item_reminders (user_id, item_soort, item_id, (coalesce(voorkomen, '-infinity'::date)));
create index item_reminders_household_idx on public.item_reminders (household_id, item_id);
create index item_reminders_event_idx on public.item_reminders (household_id, event_id) where event_id is not null;
create index item_reminders_task_idx on public.item_reminders (household_id, task_id) where task_id is not null;
create trigger item_reminders_touch before update on public.item_reminders for each row execute function private.touch_updated_at();

-- "Aan jou gegeven" (ontwerp §3.6): alleen id's, nooit een titel of inhoud. Uitbreidbaar met andere soorten (B2).
create table private.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  soort text not null default 'toegewezen' check (soort in ('toegewezen')),
  task_id uuid not null,
  assignee_member_id uuid not null,
  actor_user_id uuid references auth.users (id) on delete set null,
  aangemaakt timestamptz not null default now(),
  verwerkt_op timestamptz,
  bundel uuid,
  constraint notification_outbox_task_fkey foreign key (household_id, task_id) references public.tasks (household_id, id) on delete cascade,
  constraint notification_outbox_member_fkey foreign key (household_id, assignee_member_id)
    references public.household_members (household_id, id) on delete cascade
);
create index notification_outbox_open_idx on private.notification_outbox (household_id, assignee_member_id) where verwerkt_op is null;

-- Het verzendlog (ontwerp §3.7): één rij per melding per toestel, met alleen id's, tijden en codes. De tekst van een melding
-- komt er nooit in: die wordt bij elke uitgifte opnieuw gemaakt en alleen teruggegeven (meldingen_pak_op).
create table private.notification_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid references private.push_devices (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  soort text not null check (soort in ('s1', 's2', 's3', 's4', 's5', 'proef')),
  item_id uuid,
  voorkomen date not null,
  variant text not null check (char_length(variant) <= 80),
  items uuid[],
  eigen boolean not null default false,
  fire_at timestamptz not null,
  geldig_tot timestamptz not null,
  status text not null default 'geclaimd'
    check (status in ('geclaimd', 'verzonden', 'onzeker', 'verlopen', 'mislukt', 'gemist', 'overgeslagen')),
  pogingen smallint not null default 0 check (pogingen between 0 and 3),
  claim_token uuid,
  claim_tot timestamptz,
  vorige_token uuid,
  fout text check (fout is null or fout ~ '^[A-Za-z0-9_.:-]{1,20}$'),
  created_at timestamptz not null default now(),
  afgerond_op timestamptz
);
-- De idempotentiesleutel (ontwerp §6.1): per toestel, account, huishouden, soort, item, keer en variant hoogstens één
-- melding. Het huishouden hoort erbij: een bundel (S2, de hele dag) heeft geen item, en wie lid is van twee huishoudens
-- krijgt er per huishouden een. Het account ook: een toestel dat naar een ander account is overgezet, houdt zijn id, en de
-- rijen van de vorige eigenaar mogen de nieuwe eigenaar niet blokkeren.
create unique index notification_log_sleutel on private.notification_log
  (device_id, user_id, coalesce(household_id, '00000000-0000-0000-0000-000000000000'::uuid), soort,
   coalesce(item_id, '00000000-0000-0000-0000-000000000000'::uuid), voorkomen, variant);
create index notification_log_open_idx on private.notification_log (fire_at) where status = 'geclaimd';
create index notification_log_token_idx on private.notification_log (claim_token) where claim_token is not null;
create index notification_log_user_idx on private.notification_log (user_id);
create index notification_log_created_idx on private.notification_log (created_at);

-- Na 14 dagen blijven alleen tellingen (per dag, soort en status), zonder account, item of toestel.
create table private.meldingen_tellingen (
  dag date not null,
  soort text not null,
  status text not null,
  aantal integer not null check (aantal >= 0),
  primary key (dag, soort, status)
);

-- De configuratie: één rij. Standaard UIT; aanzetten is een eigen akkoord per omgeving (ontwerp §9, akkoord 7). Wie
-- meedoet: de accounts in alleen_accounts, of iedereen als dat uitdrukkelijk aan staat. Een lege lijst is niemand.
create table private.meldingen_config (
  id smallint primary key default 1 check (id = 1),
  actief boolean not null default false,
  soorten_aan text[] not null default array['s1', 's2', 's3', 's4', 's5']
    check (soorten_aan <@ array['s1', 's2', 's3', 's4', 's5']),
  alleen_accounts uuid[] not null default '{}',
  iedereen boolean not null default false
);
insert into private.meldingen_config (id) values (1);

-- Doet dit account mee? De enige toets, voor het claimen, het uitgeven en de app.
create function private.meldingen_toegelaten(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.meldingen_config c where c.id = 1 and c.actief and (c.iedereen or p_user = any (c.alleen_accounts)))
$$;
revoke all on function private.meldingen_toegelaten(uuid) from public, anon, authenticated;

-- Rechten: niets via de API. De private tabellen zijn alleen bereikbaar via de functies hieronder.
alter table private.push_devices enable row level security;
alter table private.notification_outbox enable row level security;
alter table private.notification_log enable row level security;
alter table private.meldingen_tellingen enable row level security;
alter table private.meldingen_config enable row level security;
revoke all on table private.push_devices, private.notification_outbox, private.notification_log, private.meldingen_tellingen,
  private.meldingen_config from public, anon, authenticated;

-- item_reminders: alleen de eigen rij lezen (ook niet voor de eigenaar van het huishouden), en alleen zolang je actief lid
-- bent van dat huishouden; schrijven via de functies. Geen user_id leesbaar (P4, KG-T29).
alter table public.item_reminders enable row level security;
revoke all on table public.item_reminders from public, anon, authenticated;
grant select (id, item_soort, item_id, voorkomen, stand, minuten, dag_offset, tijd, updated_at) on public.item_reminders to authenticated;
create policy item_reminders_select on public.item_reminders for select to authenticated
  using (user_id = (select private.uid()) and private.is_active_member(household_id));

-- =============================================================================================
-- 3. Tijd: lokale momenten, stille uren
-- =============================================================================================
-- Een lokale datum en tijd in een tijdzone als moment. Een tijd die niet bestaat (de nacht van de zomertijd) schuift naar
-- de eerstvolgende minuut die wel bestaat; een tijd die twee keer bestaat (de nacht van de wintertijd) krijgt één vast
-- moment (PostgreSQL kiest de tweede keer), dus gaat één keer af.
create function private.meldingen_lokaal(p_dag date, p_tijd time, p_tz text)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare
  l timestamp := p_dag + p_tijd;
  t timestamptz := (p_dag + p_tijd) at time zone p_tz;
begin
  if (t at time zone p_tz) = l then return t; end if;
  for i in 1..240 loop
    t := (date_trunc('minute', l) + make_interval(mins => i)) at time zone p_tz;
    if (t at time zone p_tz) = date_trunc('minute', l) + make_interval(mins => i) then return t; end if;
  end loop;
  return (p_dag + p_tijd) at time zone p_tz;
end $$;

-- Valt een moment in de stille uren [van, tot) van een tijdzone? Over middernacht als van > tot; van = tot: nooit.
create function private.meldingen_in_stil(p_moment timestamptz, p_tz text, p_van time, p_tot time)
returns boolean language sql stable set search_path = '' as $$
  select case
    when p_van = p_tot then false
    when p_van < p_tot then (p_moment at time zone p_tz)::time >= p_van and (p_moment at time zone p_tz)::time < p_tot
    else (p_moment at time zone p_tz)::time >= p_van or (p_moment at time zone p_tz)::time < p_tot
  end
$$;

-- Het moment na de stille uren (ontwerp §6.3): in de stille uren schuift een melding naar het einde ervan (in de
-- tijdzone van het toestel). Uitzondering A7: een herinnering voor een afspraak die zelf in de stille uren begint, gaat op
-- haar eigen moment.
create function private.meldingen_na_stil(p_fire timestamptz, p_start timestamptz, p_tz text, p jsonb)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare
  van time := (p->>'meldingen.stil.van')::time;
  tot time := (p->>'meldingen.stil.tot')::time;
  lokaal timestamp;
begin
  if not coalesce((p->>'meldingen.stil')::boolean, true) or van = tot then return p_fire; end if;
  if p_start is not null and private.meldingen_in_stil(p_start, p_tz, van, tot) then return p_fire; end if;
  if not private.meldingen_in_stil(p_fire, p_tz, van, tot) then return p_fire; end if;
  lokaal := p_fire at time zone p_tz;
  if van > tot and lokaal::time >= van then
    return private.meldingen_lokaal(lokaal::date + 1, tot, p_tz);
  end if;
  return private.meldingen_lokaal(lokaal::date, tot, p_tz);
end $$;

-- De pauze van een account: [van, tot), in seconden. Alleen meldingen die daarin vallen, wachten.
create function private.meldingen_gepauzeerd(p jsonb, p_moment timestamptz)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_moment >= to_timestamp((p->>'meldingen.pauze.van')::numeric::double precision)
              and p_moment < to_timestamp((p->>'meldingen.pauze.tot')::numeric::double precision), false)
$$;

-- Het werkelijke moment op een toestel: na de stille uren, na de pauze, en daarna zo nodig weer na de stille uren (een pauze
-- die 's nachts afloopt). Voor een pauze geldt A7 niet: wie pauzeert, wil ook die herinnering niet.
create function private.meldingen_moment(p_fire timestamptz, p_start timestamptz, p_tz text, p jsonb)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare m timestamptz := private.meldingen_na_stil(p_fire, p_start, p_tz, p);
begin
  if not private.meldingen_gepauzeerd(p, m) then return m; end if;
  return private.meldingen_na_stil(to_timestamp((p->>'meldingen.pauze.tot')::numeric::double precision), p_start, p_tz, p);
end $$;

revoke all on function private.meldingen_lokaal(date, time, text), private.meldingen_in_stil(timestamptz, text, time, time),
  private.meldingen_na_stil(timestamptz, timestamptz, text, jsonb), private.meldingen_gepauzeerd(jsonb, timestamptz),
  private.meldingen_moment(timestamptz, timestamptz, text, jsonb) from public, anon, authenticated;

-- =============================================================================================
-- 4. Afspraken: voorkomens en ontvangers
-- =============================================================================================
-- De enige aansluiting op de herhaling (ontwerp §3.5). Agenda fase A vervangt alleen deze functie.
--   event_id: de afspraak van dit voorkomen (bij een gewone reeks de reeks zelf, bij een losgemaakte keer die keer);
--   reeks_id / oorspronkelijk: de reeks en de oorspronkelijke datum (gewone reeks: de reeks en de datum zelf; losgemaakt:
--   series_id en original_date; geen reeks: null);
--   jaarlijks: een jaarlijks terugkerende afspraak voor de hele dag (ook een losgemaakte keer daarvan): een "jaarlijkse dag".
-- Verwijderd (deleted_at) telt niet; een overgeslagen of losgemaakte keer (event_exceptions) van een reeks ook niet.
-- Een meerdaagse afspraak telt alleen op haar startdatum.
create function private.voorkomens_in_venster(p_household uuid, p_van date, p_tot date)
returns table (event_id uuid, datum date, reeks_id uuid, oorspronkelijk date, start_time time, jaarlijks boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.start_date, null::uuid, null::date, e.start_time, false
  from public.events e
  where e.household_id = p_household and e.deleted_at is null and e.series_id is null and e.recurrence_freq is null
    and e.start_date between p_van and p_tot
  union all
  select e.id, d::date, e.id, d::date, e.start_time, e.recurrence_freq = 'yearly' and e.start_time is null
  from public.events e
  cross join lateral generate_series(greatest(p_van, e.start_date)::timestamp,
                                     least(p_tot, coalesce(e.recurrence_until, p_tot))::timestamp, interval '1 day') d
  where e.household_id = p_household and e.deleted_at is null and e.series_id is null and e.recurrence_freq is not null
    and private.occurs_on(e.start_date, e.recurrence_freq, e.recurrence_until, d::date)
    and not exists (select 1 from public.event_exceptions x where x.series_id = e.id and x.occurrence_date = d::date)
  union all
  select o.id, o.start_date, o.series_id, o.original_date, o.start_time, s.recurrence_freq = 'yearly' and o.start_time is null
  from public.events o join public.events s on s.id = o.series_id
  where o.household_id = p_household and o.deleted_at is null and o.series_id is not null
    and o.start_date between p_van and p_tot
$$;

-- De ontvangers van een afspraak (ontwerp §3.5), per account:
--  - privé: alleen de eigenaar (een actief, volwassen lid met dat account), nooit een ander, ook geen deelnemer;
--  - gedeeld met minstens één deelnemer met een account: alleen die deelnemers;
--  - gedeeld zonder deelnemers, of alleen deelnemers zonder account (een kind): alle actieve volwassen accounts.
create function private.meldingen_kring(p_household uuid)
returns table (event_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  with volw as (
    select m.id, m.user_id from public.household_members m
    where m.household_id = p_household and m.status = 'active' and m.kind = 'adult' and m.user_id is not null),
  deeln as (
    select p.event_id, v.user_id from public.event_participants p join volw v on v.id = p.member_id
    where p.household_id = p_household)
  select e.id, v.user_id from public.events e join volw v on v.user_id = e.owner_user_id and v.id = e.owner_member_id
  where e.household_id = p_household and e.visibility = 'private' and e.deleted_at is null
  union
  select d.event_id, d.user_id from deeln d join public.events e on e.id = d.event_id
  where e.visibility = 'household' and e.deleted_at is null
  union
  select e.id, v.user_id from public.events e cross join volw v
  where e.household_id = p_household and e.visibility = 'household' and e.deleted_at is null
    and not exists (select 1 from deeln d where d.event_id = e.id)
$$;

-- Wie een afspraak mag zien (zoals event_details_visible, maar voor een gegeven account): gedeeld voor elk actief volwassen
-- lid met een account; privé alleen voor de eigenaar. Voor eigen herinneringen (item_reminders).
create function private.meldingen_zicht(p_household uuid)
returns table (event_id uuid, user_id uuid)
language sql stable security definer set search_path = '' as $$
  with volw as (
    select m.id, m.user_id from public.household_members m
    where m.household_id = p_household and m.status = 'active' and m.kind = 'adult' and m.user_id is not null)
  select e.id, v.user_id from public.events e cross join volw v
  where e.household_id = p_household and e.deleted_at is null
    and (e.visibility = 'household' or (e.owner_user_id = v.user_id and e.owner_member_id = v.id))
$$;

-- De open taken van een huishouden: de enige aansluiting van de meldingen op taken. Met p_tot alleen taken met een datum tot
-- en met die dag, zonder p_tot alle open taken (ook zonder datum). Migratie 20261224120000 (herhalende taken) vervangt
-- alleen deze functie, met dezelfde kolommen. Tot die online staat, telt een herhalende taak hier niet per keer, en
-- mogen meldingen en VITE_HERHAALTAKEN niet samen aan (de online build weigert dat: scripts/staging-build.ts).
create function private.meldingen_open_taken(p_household uuid, p_tot date default null)
returns table (task_id uuid, lid uuid, datum date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, t.assignee_member_id, t.due_date, t.created_at from public.tasks t
  where t.household_id = p_household and t.done_on is null and t.deleted_at is null
    and (p_tot is null or t.due_date <= p_tot)
$$;

revoke all on function private.meldingen_open_taken(uuid, date),
  private.voorkomens_in_venster(uuid, date, date), private.meldingen_kring(uuid),
  private.meldingen_zicht(uuid) from public, anon, authenticated;

-- =============================================================================================
-- 5. De planner (ontwerp §3.5, §4, §6.2–§6.4)
-- =============================================================================================
-- Geeft de kandidaten met fire_at in (p_nu − 26 uur, p_nu + 1 min], uit de actuele gegevens. Het ruime terugkijken is
-- nodig voor de stille uren (een melding kan tot een etmaal opschuiven); het zoekvenster per soort (10, 28 of 60 min)
-- past meldingen_claimen toe op het werkelijke moment per toestel.
--   soort: s1 afspraak (met tijd, hele dag als bundel, eigen moment), s2 taken (bundel, eigen moment), s3 aan jou gegeven,
--          s4 jaarlijkse dag, s5 vakantie;
--   variant: het moment van het item bij het plannen (een nieuwe tijd geeft een nieuwe variant), met bij S1, S4 en S5
--            '#' en het gekozen moment vooraf erachter: wie er meer kiest, krijgt ze allemaal, elk één keer;
--   venster: terugkijken = vervalvenster (§6.2); start_at: de start van een afspraak met tijd (A7 en geldig_tot);
--   eigen: een eigen herinnering (item_reminders), die geldt ook als de soort in de voorkeuren uit staat;
--   items: bij bundels de id's (op volgorde), voor de tekst.
-- Alleen accounts met een ingeschakeld toestel en meldingen.aan = true; alleen actieve volwassen leden.
create function private.meldingen_te_versturen(p_nu timestamptz, p_user uuid default null)
returns table (user_id uuid, household_id uuid, soort text, item_id uuid, voorkomen date, variant text, fire_at timestamptz,
               venster interval, start_at timestamptz, eigen boolean, items uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  h record;
  van date;
  tot date;
  dvan date;
  dtot date;
begin
  for h in
    select distinct hh.id, hh.timezone as tz from public.households hh
    join public.household_members m on m.household_id = hh.id
    where m.status = 'active' and m.kind = 'adult' and m.user_id is not null and (p_user is null or m.user_id = p_user)
      and exists (select 1 from private.push_devices d where d.user_id = m.user_id and d.enabled)
  loop
    dvan := ((p_nu - interval '26 hours') at time zone h.tz)::date;
    dtot := ((p_nu + interval '1 minute') at time zone h.tz)::date;
    van := dvan - 1;
    tot := dtot + 8;   -- vooraf hoogstens 7 dagen (of 1440 minuten), een eigen moment hoogstens 7 dagen eerder
    return query
    with ontv as (
      select m.id as lid, m.user_id as uid, private.meldingen_prefs(m.user_id) as p
      from public.household_members m
      where m.household_id = h.id and m.status = 'active' and m.kind = 'adult' and m.user_id is not null
        and (p_user is null or m.user_id = p_user)
        and exists (select 1 from private.push_devices d where d.user_id = m.user_id and d.enabled)),
    ontv2 as (select * from ontv where (ontv.p->>'meldingen.aan')::boolean),
    vk as (select * from private.voorkomens_in_venster(h.id, van, tot)),
    kring as (select * from private.meldingen_kring(h.id)),
    zicht as (select * from private.meldingen_zicht(h.id)),
    paar as (
      select v.event_id, v.datum, v.reeks_id, v.start_time, v.jaarlijks, o.uid, o.p,
        exists (select 1 from kring k where k.event_id = v.event_id and k.user_id = o.uid) as in_kring,
        (select r from public.item_reminders r
         where r.household_id = h.id and r.user_id = o.uid and r.item_soort = 'event'
           and ((r.item_id = v.event_id and (r.voorkomen is null or r.voorkomen = v.datum))
             or (v.reeks_id is not null and v.reeks_id <> v.event_id and r.item_id = v.reeks_id
                 and (r.voorkomen is null or r.voorkomen = v.oorspronkelijk)))
         order by case
           when r.item_id = v.event_id and r.voorkomen is not null then 1
           when r.item_id = v.event_id and v.reeks_id is not null and v.reeks_id <> v.event_id then 1
           when r.item_id = v.event_id then 2
           when r.voorkomen is not null then 2
           else 3 end
         limit 1) as r,
        case when v.start_time is not null then private.meldingen_lokaal(v.datum, v.start_time, h.tz) end as start_at
      from vk v cross join ontv2 o
      where exists (select 1 from zicht z where z.event_id = v.event_id and z.user_id = o.uid)),
    -- Afspraken met tijd, eigen momenten en jaarlijkse dagen: één melding per keer.
    los as (
      select pr.uid, case when pr.jaarlijks then 's4' else 's1' end as soort, pr.event_id, pr.datum,
        case when pr.start_time is not null then to_char(pr.datum, 'YYYY-MM-DD') || 'T' || to_char(pr.start_time, 'HH24:MI')
             else to_char(pr.datum, 'YYYY-MM-DD') end || coalesce('#' || mo.vooraf, '') as variant,
        case
          when (pr.r).stand = 'uit' then null
          when (pr.r).stand = 'vooraf' and pr.start_time is not null then pr.start_at - make_interval(mins => (pr.r).minuten)
          when (pr.r).stand = 'moment' then private.meldingen_lokaal(pr.datum + (pr.r).dag_offset, (pr.r).tijd, h.tz)
          when (pr.r).id is not null then null
          when not pr.in_kring then null
          when pr.jaarlijks and private.meldingen_push(pr.p, 'verjaardagen')
            then private.meldingen_lokaal(pr.datum - mo.vooraf, (pr.p->>'meldingen.verjaardagen.tijd')::time, h.tz)
          when not pr.jaarlijks and pr.start_time is not null and private.meldingen_push(pr.p, 'agenda', 'herinnering')
            then pr.start_at - make_interval(mins => mo.vooraf)
          else null
        end as fire_at,
        case when pr.start_time is not null then interval '10 minutes' else interval '60 minutes' end as venster,
        pr.start_at, (pr.r).id is not null as eigen
      from paar pr
      -- De gekozen momenten; een eigen herinnering heeft er zelf een (geen moment: één rij met null).
      left join lateral (
        select x::numeric::int as vooraf from jsonb_array_elements_text(
          case when pr.jaarlijks then pr.p->'meldingen.verjaardagen.vooraf' else pr.p->'meldingen.agenda.vooraf' end) x
        where (pr.r).id is null and (pr.jaarlijks or pr.start_time is not null)) mo on true),
    -- Afspraken voor de hele dag (geen jaarlijkse dag): één bundel per dag.
    heledag as (
      select pr.uid, pr.datum,
        private.meldingen_lokaal(pr.datum - case when pr.p->>'meldingen.agenda.heledag' = 'avond' then 1 else 0 end,
                                 private.meldingen_heledag_tijd(pr.p), h.tz) as fire_at,
        array_agg(pr.event_id order by pr.event_id) as items
      from paar pr
      where not pr.jaarlijks and pr.start_time is null and (pr.r).id is null and pr.in_kring
        and private.meldingen_push(pr.p, 'agenda', 'herinnering') and pr.p->>'meldingen.agenda.heledag' in ('dag', 'avond')
      group by pr.uid, pr.p, pr.datum),
    dagen as (select d::date as dag from generate_series(dvan::timestamp, dtot::timestamp, interval '1 day') d),
    -- De eigen momenten van taken (een taak zonder datum: op de gekozen datum).
    taakmoment as (
      select r.user_id as uid, t.task_id, coalesce(r.voorkomen, t.datum) as dag,
        private.meldingen_lokaal(coalesce(r.voorkomen, t.datum) + r.dag_offset, r.tijd, h.tz) as fire_at
      from public.item_reminders r
      join private.meldingen_open_taken(h.id) t on t.task_id = r.task_id
      join ontv2 o on o.uid = r.user_id
      where r.household_id = h.id and r.item_soort = 'task' and r.stand = 'moment'
        and coalesce(r.voorkomen, t.datum) is not null),
    -- Openstaande taken aan jou, met een datum van die dag of eerder: één bundel per dag. Een taak met de afwijking 'uit',
    -- of met een eigen moment op die dag, telt niet mee. Van die dag (deadline) en van eerder (verlopen) zijn apart te kiezen.
    bundel as (
      select o.uid, dg.dag, private.meldingen_lokaal(dg.dag, (o.p->>'meldingen.taken.tijd')::time, h.tz) as fire_at,
        array_agg(t.task_id order by t.datum, t.created_at, t.task_id) as items
      from ontv2 o cross join dagen dg
      join private.meldingen_open_taken(h.id, dtot) t on t.lid = o.lid and t.datum <= dg.dag
      where private.meldingen_push(o.p, 'taken', case when t.datum = dg.dag then 'deadline' else 'verlopen' end)
        and not exists (select 1 from public.item_reminders r where r.user_id = o.uid and r.task_id = t.task_id and r.stand = 'uit')
        and not exists (select 1 from taakmoment tm where tm.uid = o.uid and tm.task_id = t.task_id
                          and (tm.fire_at at time zone h.tz)::date = dg.dag)
      group by o.uid, o.p, dg.dag),
    -- Aan jou gegeven: alle open outboxrijen per persoon worden één melding, 2 minuten na de oudste.
    -- Rijen van 30 minuten of ouder (bundeltijd + venster: zonder stille uren verlopen) vormen een eigen groep, zodat
    -- ze na een storing de verse toewijzingen niet meenemen. Het uitstel door de stille uren rekent de claim per groep.
    toegewezen as (
      select o.uid, min(x.aangemaakt) + interval '2 minutes' as fire_at,
        (array_agg(x.id order by x.aangemaakt, x.id))[1] as oudste,
        array_agg(distinct x.task_id) as items
      from private.notification_outbox x join ontv2 o on o.lid = x.assignee_member_id
      where x.household_id = h.id and x.verwerkt_op is null and x.aangemaakt <= p_nu
        and private.meldingen_push(o.p, 'taken', 'toegewezen')
      group by o.uid, (x.aangemaakt + interval '30 minutes' <= p_nu)
      having min(x.aangemaakt) + interval '2 minutes' <= p_nu),
    -- Vakanties: per gekozen aantal dagen vóór vertrek één melding.
    vakantie as (
      select o.uid, t.id as trip_id, t.start_date, x::numeric::int as vooraf,
        private.meldingen_lokaal(t.start_date - x::numeric::int, (o.p->>'meldingen.vakanties.tijd')::time, h.tz) as fire_at
      from public.trips t cross join ontv2 o
      cross join lateral jsonb_array_elements_text(o.p->'meldingen.vakanties.vooraf') x
      where t.household_id = h.id and t.deleted_at is null and t.start_date between van and tot
        and private.meldingen_push(o.p, 'vakanties')),
    alles as (
      select l.uid, l.soort, l.event_id as item_id, l.datum as voorkomen, l.variant, l.fire_at, l.venster, l.start_at, l.eigen,
        null::uuid[] as items
      from los l where l.fire_at is not null
      union all
      select hd.uid, 's1', null, hd.datum, 'heledag', hd.fire_at, interval '60 minutes', null, false, hd.items from heledag hd
      union all
      select tm.uid, 's2', tm.task_id, tm.dag, 'm' || to_char(tm.fire_at at time zone h.tz, 'YYYY-MM-DD"T"HH24:MI'), tm.fire_at,
        interval '60 minutes', null, true, null from taakmoment tm
      union all
      select b.uid, 's2', null, b.dag, 'bundel', b.fire_at, interval '60 minutes', null, false, b.items from bundel b
      union all
      select tw.uid, 's3', case when cardinality(tw.items) = 1 then tw.items[1] end, (tw.fire_at at time zone h.tz)::date,
        'b:' || tw.oudste::text, tw.fire_at, interval '28 minutes', null, false, tw.items from toegewezen tw
      union all
      select vk2.uid, 's5', vk2.trip_id, vk2.start_date, to_char(vk2.start_date, 'YYYY-MM-DD') || '#' || vk2.vooraf, vk2.fire_at, interval '60 minutes',
        null, false, null from vakantie vk2)
    select a.uid, h.id, a.soort, a.item_id, a.voorkomen, a.variant, a.fire_at, a.venster, a.start_at, a.eigen, a.items
    from alles a
    where a.soort = 's3' or (a.fire_at > p_nu - interval '26 hours' and a.fire_at <= p_nu + interval '1 minute');
  end loop;
end $$;
revoke all on function private.meldingen_te_versturen(timestamptz, uuid) from public, anon, authenticated;

-- =============================================================================================
-- 6. Claimen (ontwerp §6.1–§6.3)
-- =============================================================================================
-- Afhandelen wat over zijn tijd is: niet uitgegeven en voorbij geldig_tot → gemist; een claim die verliep zonder uitkomst
-- (de functie stopte halverwege) gaat terug, maar hoogstens één keer: na twee uitgiftes is hij onzeker (§6.1).
create function private.meldingen_bijwerken(p_nu timestamptz)
returns void language sql security definer set search_path = '' as $$
  update private.notification_log l
    set status = case when l.pogingen >= 2 then 'onzeker' else l.status end,
        afgerond_op = case when l.pogingen >= 2 then p_nu end,
        vorige_token = l.claim_token, claim_token = null, claim_tot = null
    where l.status = 'geclaimd' and l.claim_tot < p_nu;
  update private.notification_log l set status = 'gemist', afgerond_op = p_nu
    where l.status = 'geclaimd' and l.claim_token is null and l.geldig_tot <= p_nu;
$$;

-- Plannen en claimen voor het moment p_nu (de ronde geeft now(); de tests een vaste klok). Per toestel:
--   werkelijk moment = na de stille uren van het toestel (A7: een afspraak die zelf in de stille uren begint, niet);
--   alleen als dat moment in (p_nu − venster, p_nu + 1 min] valt (een aan jou gegeven taak die door de stille uren
--   later komt, wordt nu al vastgelegd voor dat latere moment);
--   geldig_tot = moment + venster; bij een afspraak met tijd hoogstens de start + 2 minuten (§6.2);
--   insert … on conflict do nothing op de idempotentiesleutel: twee rondes tegelijk claimen nooit dubbel;
--   een rij die nog nooit is uitgegeven en waarvan het moment is veranderd, wordt herpland.
-- Geeft het aantal nieuw geclaimde meldingen.
create function private.meldingen_claimen(p_nu timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  cfg private.meldingen_config%rowtype;
  n integer;
begin
  -- Rondes na elkaar: een trage pg_cron-run en een handmatige ronde wachten op elkaar (de unieke sleutel blijft het
  -- vangnet).
  perform pg_advisory_xact_lock(hashtextextended('thuisplanner:meldingen_claimen', 0));
  perform private.meldingen_bijwerken(p_nu);
  select * into cfg from private.meldingen_config where id = 1;
  if not found or not cfg.actief then return 0; end if;
  with k as (
    select c.* from private.meldingen_te_versturen(p_nu) c
    where c.soort = any (cfg.soorten_aan)
      and private.meldingen_toegelaten(c.user_id)),
  d as (
    select k.*, dv.id as device_id,
      private.meldingen_moment(k.fire_at, k.start_at, dv.timezone, private.meldingen_prefs(k.user_id)) as eff
    from k join private.push_devices dv on dv.user_id = k.user_id and dv.enabled),
  e as (
    select d.*, case when d.start_at is not null then least(d.eff + d.venster, d.start_at + interval '2 minutes')
                     else d.eff + d.venster end as geldig_tot
    from d
    where (d.eff > p_nu - d.venster and d.eff <= p_nu + interval '1 minute') or (d.soort = 's3' and d.eff > p_nu)),
  f as (
    select e.*,
      case when e.start_at is not null and e.eff > e.start_at and e.eff <> e.fire_at then 'overgeslagen'
           when e.geldig_tot <= p_nu then 'gemist'
           else 'geclaimd' end as st
    from e),
  -- Herplannen (ontwerp §6.4): verandert het berekende moment (een andere tijdzone van het huishouden of het toestel,
  -- andere stille uren), dan krijgt een rij die nog nooit is uitgegeven (pogingen = 0) het nieuwe moment, ook als ze bij
  -- het oude moment al als overgeslagen of gemist was afgehandeld. Een rij die is uitgegeven, blijft zoals ze is: die kan
  -- al bezorgd zijn. Hetzelfde moment verandert niets, dus een ronde herhaalt zich niet.
  upd as (
    update private.notification_log l
      set fire_at = f.eff, geldig_tot = f.geldig_tot, items = f.items, status = f.st,
          afgerond_op = case when f.st = 'geclaimd' then null else p_nu end,
          claim_token = null, claim_tot = null, vorige_token = null
      from f
      where l.device_id = f.device_id and l.user_id = f.user_id and l.household_id is not distinct from f.household_id
        and l.soort = f.soort
        and l.item_id is not distinct from f.item_id and l.voorkomen = f.voorkomen and l.variant = f.variant
        and l.pogingen = 0 and l.status in ('geclaimd', 'overgeslagen', 'gemist') and l.fire_at <> f.eff
    returning l.status),
  ins as (
    insert into private.notification_log as l (user_id, device_id, household_id, soort, item_id, voorkomen, variant, items, eigen,
      fire_at, geldig_tot, status, afgerond_op)
    select f.user_id, f.device_id, f.household_id, f.soort, f.item_id, f.voorkomen, f.variant, f.items, f.eigen, f.eff, f.geldig_tot,
      f.st, case when f.st = 'geclaimd' then null else p_nu end
    from f
    on conflict do nothing
    returning l.status)
  select (select count(*) filter (where status = 'geclaimd') from ins) + (select count(*) filter (where status = 'geclaimd') from upd)
    into n;
  -- Aan jou gegeven: elke groep waarvan de bundeltijd voorbij is, is verwerkt (ook zonder toestel of met de soort uit).
  -- Dezelfde groepen als de planner: verlopen (30 minuten of ouder) en vers, elk met een eigen bundel.
  update private.notification_outbox x
    set verwerkt_op = p_nu,
        bundel = (select y.id from private.notification_outbox y
                  where y.household_id = x.household_id and y.assignee_member_id = x.assignee_member_id
                    and y.verwerkt_op is null and y.aangemaakt <= p_nu
                    and (y.aangemaakt + interval '30 minutes' <= p_nu) = (x.aangemaakt + interval '30 minutes' <= p_nu)
                  order by y.aangemaakt, y.id limit 1)
    where x.verwerkt_op is null and x.aangemaakt <= p_nu
      and exists (select 1 from private.notification_outbox z
                  where z.household_id = x.household_id and z.assignee_member_id = x.assignee_member_id
                    and z.verwerkt_op is null and z.aangemaakt + interval '2 minutes' <= p_nu
                    and (z.aangemaakt + interval '30 minutes' <= p_nu) = (x.aangemaakt + interval '30 minutes' <= p_nu));
  return n;
end $$;
revoke all on function private.meldingen_bijwerken(timestamptz), private.meldingen_claimen(timestamptz) from public, anon, authenticated;

-- =============================================================================================
-- 7. De inhoud: rechten opnieuw, en de tekst (ontwerp §4.2, §4.7, §6.5; contract §5)
-- =============================================================================================
create function private.meldingen_dagwoord(p_dagen integer, p_hoofdletter boolean)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_dagen <= 0 then case when p_hoofdletter then 'Vandaag' else 'vandaag' end
    when p_dagen = 1 then case when p_hoofdletter then 'Morgen' else 'morgen' end
    when p_dagen = 7 then case when p_hoofdletter then 'Over een week' else 'over een week' end
    else case when p_hoofdletter then 'Over ' else 'over ' end || p_dagen || ' dagen'
  end
$$;
create function private.meldingen_meervoud(p_n integer, p_een text, p_meer text)
returns text language sql immutable set search_path = '' as $$
  select p_n || ' ' || case when p_n = 1 then p_een else p_meer end
$$;
revoke all on function private.meldingen_dagwoord(integer, boolean), private.meldingen_meervoud(integer, text, text)
  from public, anon, authenticated;

-- De payload voor één logrij, of null als de melding niet (meer) mag. De vier controles van §6.5 op het moment van
-- uitgeven: het account is nu actief, volwassen lid; het mag het item nu zien (dezelfde regels als de planner, die de
-- actuele gegevens leest); de soort staat aan; en het toestel en de voorkeuren staan aan. Nooit notities, plek,
-- voorbereiding of iets van een privé-afspraak van een ander; bij 'kort' nooit een titel of naam.
create function private.meldingen_inhoud(p_id uuid, p_nu timestamptz)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  r private.notification_log%rowtype;
  cfg private.meldingen_config%rowtype;
  c record;
  p jsonb;
  tz text;
  details boolean;
  vandaag date;
  dagen integer;
  body text;
  url text;
  tag text;
  ts timestamptz;
  n integer;
  laat integer;
  titel text;
  namen text;
  lid_nu uuid;
  taak uuid;
  vooraf text;
  e record;
begin
  select * into r from private.notification_log where id = p_id;
  if not found or r.status <> 'geclaimd' then return null; end if;
  if not exists (select 1 from private.push_devices d where d.id = r.device_id and d.user_id = r.user_id and d.enabled) then return null; end if;
  select * into cfg from private.meldingen_config where id = 1;
  if not found or not cfg.actief then return null; end if;
  if not private.meldingen_toegelaten(r.user_id) then return null; end if;
  if r.soort <> 'proef' and not r.soort = any (cfg.soorten_aan) then return null; end if;
  p := private.meldingen_prefs(r.user_id);
  details := p->>'meldingen.inhoud' = 'details';

  if r.soort = 'proef' then
    return jsonb_build_object('title', 'Thuisplanner', 'body', 'Proefmelding: meldingen werken op dit toestel.',
      'url', '#/instellingen/meldingen', 'tag', 'proef:' || r.device_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD'),
      'ts', (extract(epoch from r.fire_at) * 1000)::bigint);
  end if;

  if not (p->>'meldingen.aan')::boolean then return null; end if;
  -- Tijdens een pauze gaat er niets weg, ook geen herhaling van een eerdere poging (een proefmelding wel: die vraag je zelf).
  if private.meldingen_gepauzeerd(p, p_nu) then return null; end if;
  select hh.timezone into tz from public.households hh where hh.id = r.household_id;
  if tz is null then return null; end if;
  select m.id into lid_nu from public.household_members m
    where m.household_id = r.household_id and m.user_id = r.user_id and m.status = 'active' and m.kind = 'adult';
  if lid_nu is null then return null; end if;
  vandaag := (p_nu at time zone tz)::date;
  dagen := r.voorkomen - vandaag;

  if r.soort = 's3' then
    -- S3 loopt niet opnieuw door de planner: de persoonlijke voorkeur hier dus zelf opnieuw toetsen.
    if not private.meldingen_push(p, 'taken', 'toegewezen') then return null; end if;
    -- Opnieuw gecontroleerd: staan de taken nog op jouw naam, open en niet verwijderd?
    select count(*)::int, (array_agg(o.task_id order by o.created_at, o.task_id))[1] into n, taak
      from private.meldingen_open_taken(r.household_id) o where o.task_id = any (coalesce(r.items, '{}')) and o.lid = lid_nu;
    if n = 0 then return null; end if;
    select t.title into titel from public.tasks t where t.id = taak;
    select string_agg(distinct m.display_name, ', ') into namen
      from private.notification_outbox x
      join public.household_members m on m.household_id = x.household_id and m.user_id = x.actor_user_id and m.status = 'active'
      where x.bundel::text = substr(r.variant, 3) and x.household_id = r.household_id;
    if (select count(distinct x.actor_user_id) from private.notification_outbox x
        where x.bundel::text = substr(r.variant, 3) and x.household_id = r.household_id) <> 1 then namen := null; end if;
    body := case
      when not details then case when n = 1 then 'Er is een taak voor je' else 'Er zijn ' || n || ' taken voor je' end
      when namen is not null and n = 1 then namen || ' gaf je een taak: ' || titel
      when namen is not null then namen || ' gaf je ' || n || ' taken'
      when n = 1 then 'Een taak voor je: ' || titel
      else 'Er zijn ' || n || ' taken voor je' end;
    url := case when n = 1 then '#/taak/' || taak::text else '#/vandaag' end;
    -- Een bundel krijgt het huishouden in de tag (contract §5): wie in twee huishoudens zit, houdt beide meldingen.
    tag := 's3:' || case when n = 1 then substr(url, 8) else 'bundel-' || r.household_id::text end || ':' || to_char(r.voorkomen, 'YYYY-MM-DD');
    ts := r.fire_at;
  else
    -- De planner beslist met de actuele gegevens: bestaat deze melding (zelfde soort, item, keer en variant) nog?
    select * into c from private.meldingen_te_versturen(p_nu, r.user_id) k
      where k.household_id = r.household_id and k.soort = r.soort and k.item_id is not distinct from r.item_id
        and k.voorkomen = r.voorkomen and k.variant = r.variant
      limit 1;
    if not found then return null; end if;
    -- Een dagmelding die pas op een latere dag aan de beurt komt (na een pauze), klopt niet meer: "vandaag" is dan gisteren.
    if dagen < 0 and c.start_at is null and not c.eigen then return null; end if;
    ts := coalesce(c.start_at, r.fire_at);
    -- Het moment vooraf hoort in de tag: een tweede herinnering vervangt de eerste niet stil, een verplaatste afspraak wel.
    vooraf := coalesce(':' || substring(r.variant from '#([0-9]+)$'), '');

    if r.soort in ('s1', 's4') and r.item_id is not null then
      select ev.id, ev.visibility, ev.start_time, d.title into e
        from public.events ev left join public.event_details d on d.event_id = ev.id where ev.id = r.item_id;
      titel := case when e.visibility = 'private' then 'Privé-afspraak' else e.title end;
      if r.soort = 's4' then
        body := case when details then private.meldingen_dagwoord(dagen, true) || ': ' || titel
                     when dagen <= 0 then 'Vandaag is er een bijzondere dag'
                     when dagen = 1 then 'Morgen is er een bijzondere dag'
                     else private.meldingen_dagwoord(dagen, true) || ': een bijzondere dag' end;
      elsif e.start_time is not null then
        select string_agg(m.display_name, ', ' order by m.sort, m.display_name) into namen
          from public.event_participants ep join public.household_members m on m.id = ep.member_id
          where ep.event_id = r.item_id and m.status = 'active';
        body := case when details
          then case when dagen <= 0 then '' else private.meldingen_dagwoord(dagen, true) || ' ' end
               || to_char(e.start_time, 'FMHH24:MI') || ' · ' || titel
               || case when e.visibility = 'private' or namen is null then '' else ' · ' || namen end
          else 'Afspraak ' || case when dagen <= 0 then '' else private.meldingen_dagwoord(dagen, false) || ' ' end
               || 'om ' || to_char(e.start_time, 'FMHH24:MI') end;
      else
        body := case when details then private.meldingen_dagwoord(dagen, true) || ': ' || titel
                     else private.meldingen_dagwoord(dagen, true) || ': een afspraak voor de hele dag' end;
      end if;
      url := '#/agenda/' || r.item_id::text || '/' || to_char(r.voorkomen, 'YYYY-MM-DD');
      tag := r.soort || ':' || r.item_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD') || vooraf;
    elsif r.soort = 's1' then
      -- De bundel van de afspraken voor de hele dag (de actuele lijst van de planner).
      n := cardinality(c.items);
      select case when ev.visibility = 'private' then 'Privé-afspraak' else d.title end into titel
        from public.events ev left join public.event_details d on d.event_id = ev.id where ev.id = c.items[1];
      body := private.meldingen_dagwoord(dagen, true) || ': ' || case
        when not details then private.meldingen_meervoud(n, 'afspraak', 'afspraken') || ' voor de hele dag'
        when n = 1 then titel
        else titel || ' en ' || private.meldingen_meervoud(n - 1, 'andere afspraak', 'andere afspraken') end;
      url := '#/agenda/' || c.items[1]::text || '/' || to_char(r.voorkomen, 'YYYY-MM-DD');
      tag := 's1:bundel-' || r.household_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD');
    elsif r.soort = 's2' and r.item_id is not null then
      select t.title into titel from public.tasks t where t.id = r.item_id;
      body := case when details then 'Herinnering: ' || titel else 'Herinnering aan een taak' end;
      url := '#/taak/' || r.item_id::text;
      tag := 's2:' || r.item_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD');
    elsif r.soort = 's2' then
      n := cardinality(c.items);
      select count(*)::int into laat from private.meldingen_open_taken(r.household_id, r.voorkomen) o
        where o.task_id = any (c.items) and o.datum < r.voorkomen;
      select t.title into titel from public.tasks t where t.id = c.items[1];
      body := case
        when laat = n then 'Te laat: ' || case when details then titel
          || case when n > 1 then ' en ' || private.meldingen_meervoud(n - 1, 'andere taak', 'andere taken') else '' end
          else private.meldingen_meervoud(n, 'taak', 'taken') end
        when details then 'Vandaag: ' || titel || case when n > 1 then ' en ' || private.meldingen_meervoud(n - 1, 'andere taak', 'andere taken') else '' end
        else private.meldingen_meervoud(n, 'taak', 'taken') || ' voor vandaag' end
        || case when laat > 0 and laat < n then ', ' || laat || ' te laat' else '' end;
      url := '#/vandaag';
      tag := 's2:bundel-' || r.household_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD');
    elsif r.soort = 's5' then
      select t.name into titel from public.trips t where t.id = r.item_id;
      select count(*)::int into n from public.tasks t where t.trip_id = r.item_id and t.household_id = r.household_id
        and t.done_on is null and t.deleted_at is null;
      body := case
        when details then private.meldingen_dagwoord(dagen, true) || ': ' || titel
          || case when n > 0 then ' · nog ' || private.meldingen_meervoud(n, 'voorbereiding', 'voorbereidingen') || ' open' else '' end
        when dagen <= 0 then 'Vandaag begint de vakantie'
        else private.meldingen_dagwoord(dagen, true) || ' begint de vakantie' end;
      url := '#/vakanties/' || r.item_id::text;
      tag := 's5:' || r.item_id::text || ':' || to_char(r.voorkomen, 'YYYY-MM-DD') || vooraf;
    else
      return null;
    end if;
  end if;
  if body is null or url is null then return null; end if;
  return jsonb_build_object('title', 'Thuisplanner', 'body', left(body, 200), 'url', url, 'tag', tag,
    'ts', (extract(epoch from ts) * 1000)::bigint);
end $$;
revoke all on function private.meldingen_inhoud(uuid, timestamptz) from public, anon, authenticated;

-- =============================================================================================
-- 8. Pakken, uitkomst en teruggeven (voor stuur-meldingen, alleen de service-rol; contract §4)
-- =============================================================================================
-- Pakt een portie met een claimtoken. Houdt dit token nog een geldige claim, dan precies die rijen (een herhaling na een
-- onbekende uitkomst), anders nieuwe rijen (FOR UPDATE SKIP LOCKED: twee aanroepen pakken nooit dezelfde rij). Bij elke
-- uitgifte, ook bij een herhaling, worden de rechten opnieuw getoetst en wordt de tekst opnieuw opgebouwd (§6.5); faalt
-- dat, dan is de rij 'overgeslagen' en de tekst leeg. TTL = de resterende geldigheid, hoogstens 15 minuten.
-- Alleen wat aan de beurt is (fire_at <= nu): vooruit geclaimd mag (de ronde kijkt 1 minuut vooruit), te vroeg versturen niet.
create function private.meldingen_pak_op(p_token uuid, p_max integer, p_nu timestamptz)
returns table (id uuid, endpoint text, p256dh text, auth text, payload jsonb, ttl_s integer, urgentie text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  inhoud jsonb;
  ttl integer;
  herhaling boolean;
  dv private.push_devices%rowtype;
  later timestamptz;
  p jsonb;
  basis timestamptz;
  start_at timestamptz;
  venster interval;
begin
  if p_token is null then raise exception 'Een token is verplicht' using errcode = '22023'; end if;
  -- Aanroepen met hetzelfde token na elkaar (zoals uitnodigingsmail_pak_ronde).
  perform pg_advisory_xact_lock(hashtextextended('thuisplanner:meldingen_pak:' || p_token::text, 0));
  perform private.meldingen_bijwerken(p_nu);
  herhaling := exists (select 1 from private.notification_log l
                       where l.claim_token = p_token and l.status = 'geclaimd' and l.claim_tot > p_nu);
  for r in
    select l.* from private.notification_log l
    where (herhaling and l.claim_token = p_token and l.status = 'geclaimd' and l.claim_tot > p_nu)
       or (not herhaling and l.status = 'geclaimd' and l.claim_token is null and l.pogingen < 3
           and l.fire_at <= p_nu and l.geldig_tot > p_nu)
    order by l.fire_at, l.id
    limit least(greatest(coalesce(p_max, 25), 1), 200)
    for update of l skip locked
  loop
    -- Het werkelijke moment opnieuw, met de actuele stille uren (ontwerp §6.3), voor een rij die nog nooit is uitgegeven:
    -- het basismoment komt van de planner (S1, S2, S4, S5) of, voor aan jou gegeven (de outbox is bij het claimen al
    -- verwerkt), van de oudste outboxrij van de bundel. Valt het werkelijke moment nu later, dan wacht de rij tot dan; komt
    -- het daardoor na de start van de afspraak (A7 geldt dan niet), dan is ze overgeslagen, zoals bij het claimen.
    later := null; basis := null; start_at := null; venster := null;
    if not herhaling and r.pogingen = 0 and r.soort <> 'proef' then
      if r.soort = 's3' then
        select x.aangemaakt + interval '2 minutes', interval '28 minutes' into basis, venster
          from private.notification_outbox x where x.id::text = substr(r.variant, 3) and x.household_id = r.household_id;
      else
        select k.fire_at, k.start_at, k.venster into basis, start_at, venster
          from private.meldingen_te_versturen(p_nu, r.user_id) k
          where k.household_id = r.household_id and k.soort = r.soort and k.item_id is not distinct from r.item_id
            and k.voorkomen = r.voorkomen and k.variant = r.variant
          limit 1;
      end if;
      if basis is not null then
        -- Een pauze die pas na het geplande moment begon, telt ook: dan rekent het moment van nu.
        p := private.meldingen_prefs(r.user_id);
        select private.meldingen_moment(case when private.meldingen_gepauzeerd(p, p_nu) then greatest(basis, p_nu) else basis end,
            start_at, d.timezone, p) into later
          from private.push_devices d where d.id = r.device_id;
      end if;
      if later > p_nu then
        if start_at is not null and later > start_at and later <> basis then
          update private.notification_log l set status = 'overgeslagen', afgerond_op = p_nu,
              claim_token = coalesce(l.claim_token, p_token), claim_tot = null
            where l.id = r.id;
        else
          update private.notification_log l
            set fire_at = later,
                geldig_tot = case when start_at is not null then least(later + venster, start_at + interval '2 minutes')
                                  else later + venster end
            where l.id = r.id;
        end if;
        continue;
      end if;
    end if;
    inhoud := private.meldingen_inhoud(r.id, p_nu);
    ttl := least(900, floor(extract(epoch from r.geldig_tot - p_nu)))::int;
    if inhoud is null then
      update private.notification_log l set status = 'overgeslagen', afgerond_op = p_nu,
          claim_token = coalesce(l.claim_token, p_token), claim_tot = null
        where l.id = r.id;
      continue;
    end if;
    if ttl <= 0 then
      update private.notification_log l set status = 'gemist', afgerond_op = p_nu,
          claim_token = coalesce(l.claim_token, p_token), claim_tot = null
        where l.id = r.id;
      continue;
    end if;
    select * into dv from private.push_devices d where d.id = r.device_id;
    update private.notification_log l
      set claim_token = p_token,
          claim_tot = case when herhaling then l.claim_tot else p_nu + interval '2 minutes' end,
          pogingen = l.pogingen + case when herhaling then 0 else 1 end
      where l.id = r.id;
    id := r.id; endpoint := dv.endpoint; p256dh := dv.p256dh; auth := dv.auth; payload := inhoud; ttl_s := ttl;
    urgentie := case when r.soort = 's1' and r.variant ~ 'T' then 'high' else 'normal' end;
    return next;
  end loop;
end $$;

-- De werk-RPC zelf: altijd met de klok van de database (de tests roepen meldingen_pak_op met een vaste klok aan).
create function private.meldingen_pak(p_token uuid, p_max integer)
returns table (id uuid, endpoint text, p256dh text, auth text, payload jsonb, ttl_s integer, urgentie text)
language sql security definer set search_path = '' as $$
  select * from private.meldingen_pak_op(p_token, p_max, now())
$$;
revoke all on function private.meldingen_pak_op(uuid, integer, timestamptz) from public, anon, authenticated;

-- De uitkomst van één verzending (contract §4), alleen als dit token de rij heeft (of had: een herhaalde vastlegging
-- met hetzelfde token geeft true en verandert niets). p_code: alleen een HTTP-status of een korte code.
--   verzonden: toestel bereikt; verlopen (404/410): toestel weg; geweigerd (400/403/413): mislukt, toestel failures + 1
--   (na 5 keer op rij uit); opnieuw (429/5xx/netwerk): terug, tenzij geldig_tot voorbij (gemist) of 3 pogingen (mislukt);
--   onzeker: definitief onzeker.
create function private.meldingen_klaar(p_id uuid, p_token uuid, p_uitkomst text, p_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  r private.notification_log%rowtype;
  code text := case when p_code ~ '^[A-Za-z0-9_.:-]{1,20}$' then p_code end;
begin
  if p_uitkomst is null or p_uitkomst not in ('verzonden', 'verlopen', 'geweigerd', 'opnieuw', 'onzeker') then
    raise exception 'Onbekende uitkomst' using errcode = '22023';
  end if;
  if p_token is null then return false; end if;
  select * into r from private.notification_log l where l.id = p_id for update;
  if not found then return false; end if;
  if r.claim_token is distinct from p_token or r.status <> 'geclaimd' then
    -- Idempotent per token: dezelfde ronde legde deze rij al vast.
    return coalesce((r.claim_token = p_token or r.vorige_token = p_token) and (r.status <> 'geclaimd' or r.claim_token is null), false);
  end if;
  if p_uitkomst = 'verzonden' then
    update private.notification_log l set status = 'verzonden', claim_tot = null, afgerond_op = now(), fout = null
      where l.id = p_id;
    update private.push_devices d set last_ok_at = now(), failures = 0 where d.id = r.device_id;
  elsif p_uitkomst = 'verlopen' then
    update private.notification_log l set status = 'verlopen', claim_tot = null, afgerond_op = now(), fout = code
      where l.id = p_id;
    delete from private.push_devices d where d.id = r.device_id;
  elsif p_uitkomst = 'geweigerd' then
    update private.notification_log l set status = 'mislukt', claim_tot = null, afgerond_op = now(), fout = code
      where l.id = p_id;
    update private.push_devices d set failures = least(d.failures + 1, 1000), enabled = d.enabled and d.failures + 1 < 5
      where d.id = r.device_id;
  elsif p_uitkomst = 'onzeker' then
    update private.notification_log l set status = 'onzeker', claim_tot = null, afgerond_op = now(), fout = code
      where l.id = p_id;
  else
    update private.notification_log l
      set status = case when l.geldig_tot <= now() then 'gemist' when l.pogingen >= 3 then 'mislukt' else 'geclaimd' end,
          afgerond_op = case when l.geldig_tot <= now() or l.pogingen >= 3 then now() end,
          fout = code, vorige_token = p_token,
          claim_token = case when l.geldig_tot <= now() or l.pogingen >= 3 then p_token end,
          claim_tot = null
      where l.id = p_id;
  end if;
  return true;
end $$;

-- Geeft geclaimde, nog niet verstuurde rijen van dit token terug (alle als p_ids null is), zolang de claim geldt. Telt
-- niet als poging.
create function private.meldingen_los(p_token uuid, p_ids uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update private.notification_log l
    set claim_token = null, claim_tot = null, pogingen = greatest(l.pogingen - 1, 0)
    where l.claim_token = p_token and l.status = 'geclaimd' and l.claim_tot > now() and (p_ids is null or l.id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function private.meldingen_pak(uuid, integer), private.meldingen_klaar(uuid, uuid, text, text),
  private.meldingen_los(uuid, uuid[]) from public, anon, authenticated;
grant execute on function private.meldingen_pak(uuid, integer), private.meldingen_klaar(uuid, uuid, text, text),
  private.meldingen_los(uuid, uuid[]) to service_role;

create function public.meldingen_pak(p_token uuid, p_max integer default 25)
returns table (id uuid, endpoint text, p256dh text, auth text, payload jsonb, ttl_s integer, urgentie text)
language plpgsql security invoker set search_path = '' as $$
begin
  return query select * from private.meldingen_pak(p_token, p_max);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;   -- zonder DETAIL/HINT
end $$;
create function public.meldingen_klaar(p_id uuid, p_token uuid, p_uitkomst text, p_code text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  return private.meldingen_klaar(p_id, p_token, p_uitkomst, p_code);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.meldingen_los(p_token uuid, p_ids uuid[] default null)
returns integer language plpgsql security invoker set search_path = '' as $$
begin
  return private.meldingen_los(p_token, p_ids);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
revoke all on function public.meldingen_pak(uuid, integer), public.meldingen_klaar(uuid, uuid, text, text),
  public.meldingen_los(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.meldingen_pak(uuid, integer), public.meldingen_klaar(uuid, uuid, text, text),
  public.meldingen_los(uuid, uuid[]) to service_role;

-- =============================================================================================
-- 9. De ronde en de aanroep (ontwerp §3.8)
-- =============================================================================================
-- Roept stuur-meldingen aan via pg_net. Het adres volgt uit thuisplanner_wachtrij_url (zelfde controle als de
-- uitnodigingsmail), met de functienaam vervangen; het geheim uit Vault. Ontbreekt iets: niets, en false.
create function private.meldingen_aanroepen()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  url text;
  geheim text;
begin
  if to_regnamespace('net') is null or to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into url using 'thuisplanner_wachtrij_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into geheim using 'thuisplanner_wachtrij_geheim';
  if url is null or geheim is null or not private.wachtrij_url_toegestaan(url) then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 60000)'
    using regexp_replace(url, '/stuur-uitnodiging$', '/stuur-meldingen'), '{}'::jsonb,
          jsonb_build_object('Content-Type', 'application/json', 'X-Thuisplanner-Wachtrij', geheim);
  return true;
exception when others then
  raise warning 'Thuisplanner meldingen: functie niet aangeroepen (%)', sqlstate;
  return false;
end $$;

-- Is er werk voor de functie? Een geclaimde melding die aan de beurt is en nog geldt.
create function private.meldingen_werk()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.notification_log l
                 where l.status = 'geclaimd' and (l.claim_token is null or l.claim_tot < now()) and l.pogingen < 3
                   and l.fire_at <= now() and l.geldig_tot > now())
$$;

-- Elke minuut (pg_cron): plannen en claimen; alleen bij werk de functie aanroepen. Een fout in de planner mag de ronde van
-- de volgende minuut niet blokkeren.
create function private.meldingen_ronde()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform private.meldingen_claimen(now());
  if not private.meldingen_werk() then return false; end if;
  return private.meldingen_aanroepen();
end $$;

revoke all on function private.meldingen_aanroepen(), private.meldingen_werk(), private.meldingen_ronde() from public, anon, authenticated;

-- =============================================================================================
-- 10. Aan jou gegeven: de trigger op tasks (ontwerp §3.6)
-- =============================================================================================
-- Alleen bij een nieuwe taak met een verantwoordelijke, of een echte wissel (OLD IS DISTINCT FROM NEW: de app stuurt het
-- veld bij elke bewerking mee). Geen rij als de nieuwe verantwoordelijke geen account heeft (een kind), als het je eigen
-- actie is, of als de taak al af of verwijderd is. Alleen id's. Een fout hier laat een taakwijziging nooit mislukken.
create function private.meldingen_toewijzing()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.uid();
  ontvanger uuid;
begin
  if new.assignee_member_id is null or new.done_on is not null or new.deleted_at is not null then return null; end if;
  if tg_op = 'UPDATE' and old.assignee_member_id is not distinct from new.assignee_member_id then return null; end if;
  select m.user_id into ontvanger from public.household_members m
    where m.household_id = new.household_id and m.id = new.assignee_member_id and m.status = 'active' and m.kind = 'adult';
  if ontvanger is null or ontvanger = actor then return null; end if;
  insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id)
    values (new.household_id, new.id, new.assignee_member_id, actor);
  return null;
exception when others then
  raise warning 'Thuisplanner meldingen: toewijzing niet vastgelegd (%)', sqlstate;
  return null;
end $$;
revoke all on function private.meldingen_toewijzing() from public, anon, authenticated;
create trigger tasks_meldingen_toewijzing after insert or update of assignee_member_id on public.tasks
  for each row execute function private.meldingen_toewijzing();

-- Een wachtende toewijzing (S3) volgt de instellingen (Codex-review #181). Haar outboxrij is bij het claimen al verwerkt, dus
-- de planner herplant haar niet, en pak kijkt pas op het oude moment. Verandert iemand de pauze, de stille uren of de
-- tijdzone van het toestel, dan krijgt een rij die nog nooit is uitgegeven daarom hier meteen haar nieuwe moment.
create function private.meldingen_s3_herplannen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update private.notification_log l
    set fire_at = n.moment, geldig_tot = n.moment + interval '28 minutes'
    from (select w.id, private.meldingen_moment(greatest(x.aangemaakt + interval '2 minutes', now()), null, d.timezone,
                                                private.meldingen_prefs(w.user_id)) as moment
          from private.notification_log w
          join private.push_devices d on d.id = w.device_id
          join private.notification_outbox x on x.id::text = substr(w.variant, 3) and x.household_id = w.household_id
          where w.user_id = new.user_id and w.soort = 's3') n
    where l.id = n.id and l.status = 'geclaimd' and l.claim_token is null and l.pogingen = 0
      and l.fire_at > now() and l.fire_at <> n.moment;
  return null;
end $$;
revoke all on function private.meldingen_s3_herplannen() from public, anon, authenticated;
create trigger account_preferences_meldingen after insert or update of prefs on public.account_preferences
  for each row execute function private.meldingen_s3_herplannen();
create trigger push_devices_meldingen after update of timezone on private.push_devices
  for each row when (old.timezone is distinct from new.timezone) execute function private.meldingen_s3_herplannen();

-- =============================================================================================
-- 11. RPC's voor de app (contract §3; via de poort private.require_uid)
-- =============================================================================================
-- Toegelaten endpoints (ontwerp §7.3): https, een bekende pushdienst, geen poort of gebruikersnaam, ≤ 1000 tekens.
create function private.meldingen_endpoint_geldig(p_endpoint text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(char_length(p_endpoint) <= 1000 and p_endpoint ~
    '^https://(([a-z0-9-]+\.)+push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)(/[!-~]*)?$'
    and p_endpoint !~ '[@\\]', false)
$$;
create function private.meldingen_tijdzone_geldig(p_tz text)
returns boolean language sql stable set search_path = '' as $$
  select p_tz is not null and char_length(p_tz) <= 64 and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz)
$$;
revoke all on function private.meldingen_endpoint_geldig(text), private.meldingen_tijdzone_geldig(text) from public, anon, authenticated;

create function private.register_push_device(p_endpoint text, p_p256dh text, p_auth text, p_label text, p_timezone text)
returns table (id uuid, endpoint_hash text) language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  hash text;
  nieuw uuid;
begin
  if not private.meldingen_endpoint_geldig(p_endpoint)
     or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}={0,2}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{16,40}={0,2}$'
     or p_label is null or p_label not in ('iPhone', 'iPad', 'Android', 'Computer')
     or not private.meldingen_tijdzone_geldig(p_timezone) then
    raise exception 'Onbekend toestel' using errcode = '22023';
  end if;
  hash := encode(sha256(convert_to(p_endpoint, 'UTF8')), 'hex');
  -- Hing het endpoint aan een ander account, dan wordt het overgezet: dat account krijgt er niets meer op.
  insert into private.push_devices as d (user_id, endpoint, endpoint_hash, p256dh, auth, label, timezone)
    values (uid, p_endpoint, hash, p_p256dh, p_auth, p_label, p_timezone)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label,
        timezone = excluded.timezone, enabled = true, failures = 0, last_seen_at = now(),
        created_at = case when d.user_id = excluded.user_id then d.created_at else now() end,
        last_ok_at = case when d.user_id = excluded.user_id then d.last_ok_at end,
        proef_op = case when d.user_id = excluded.user_id then d.proef_op end
  returning d.id into nieuw;
  -- Hoogstens 10 toestellen per account: daarboven valt het oudste weg.
  delete from private.push_devices d where d.id in (
    select x.id from private.push_devices x where x.user_id = uid and x.id <> nieuw
    order by x.last_seen_at desc, x.created_at desc offset 9);
  id := nieuw; endpoint_hash := hash;
  return next;
end $$;

create function private.touch_push_device(p_endpoint_hash text, p_timezone text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if not private.meldingen_tijdzone_geldig(p_timezone) then raise exception 'Onbekende tijdzone' using errcode = '22023'; end if;
  update private.push_devices d set last_seen_at = now(), timezone = p_timezone
    where d.endpoint_hash = p_endpoint_hash and d.user_id = uid;
  return found;
end $$;

create function private.set_push_device_enabled(p_id uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  if p_enabled is null then raise exception 'Onbekende keuze' using errcode = '22023'; end if;
  update private.push_devices d set enabled = p_enabled, failures = case when p_enabled then 0 else d.failures end
    where d.id = p_id and d.user_id = uid;
  if not found then raise exception 'Geen toegang' using errcode = '42501'; end if;
end $$;

create function private.unregister_push_device(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  delete from private.push_devices d where d.id = p_id and d.user_id = uid;
end $$;

create function private.my_push_devices(p_endpoint_hash text)
returns table (id uuid, label text, enabled boolean, last_ok_at timestamptz, is_dit_toestel boolean)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  return query select d.id, d.label, d.enabled, d.last_ok_at, coalesce(d.endpoint_hash = p_endpoint_hash, false)
    from private.push_devices d where d.user_id = uid order by d.created_at, d.id;
end $$;

-- Is er voor dit account iets beschikbaar, en welke soorten? Leeg als het uit staat of het account niet op de lijst staat.
create function private.meldingen_beschikbaar()
returns table (actief boolean, soorten text[]) language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  cfg private.meldingen_config%rowtype;
begin
  select * into cfg from private.meldingen_config where meldingen_config.id = 1;
  if not private.meldingen_toegelaten(uid) then
    actief := false; soorten := '{}'::text[];
  else
    actief := true; soorten := cfg.soorten_aan;
  end if;
  return next;
end $$;

-- Een proefmelding via de server (het hele pad wordt getoetst). Hoogstens één per minuut per toestel (TPM01).
create function private.stuur_proefmelding(p_endpoint_hash text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  d private.push_devices%rowtype;
begin
  select * into d from private.push_devices x where x.endpoint_hash = p_endpoint_hash and x.user_id = uid for update;
  if not found then raise exception 'Onbekend toestel' using errcode = '22023'; end if;
  if d.proef_op > now() - interval '1 minute' then
    raise exception 'Even wachten: hoogstens één proefmelding per minuut' using errcode = 'TPM01';
  end if;
  update private.push_devices x set proef_op = now() where x.id = d.id;
  insert into private.notification_log (user_id, device_id, household_id, soort, item_id, voorkomen, variant, fire_at, geldig_tot)
    values (uid, d.id, null, 'proef', null, (now() at time zone d.timezone)::date, 'p:' || to_char(now(), 'YYYYMMDDHH24MISSUS'),
            now(), now() + interval '5 minutes');
  perform private.meldingen_aanroepen();
end $$;

-- Pauze voor dit account, met de klok van de server: 1, 4, 8 of 24 uur vanaf nu, of 0 om te stoppen. Nog eens kiezen tijdens
-- een pauze verlengt of verkort haar. Wat al klaarstond (aan jou gegeven) krijgt via meldingen_s3_herplannen
-- meteen het nieuwe moment: bij stoppen nu, bij verkorten het nieuwe einde; de rest vindt de planner zelf terug. Geeft de nieuwe voorkeuren, zoals set_preference.
create function private.set_meldingen_pauze(p_uren integer)
returns table (prefs jsonb, version integer) language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  nu bigint := floor(extract(epoch from now()))::bigint;
  oud jsonb := private.meldingen_prefs(uid);
  van bigint;
begin
  if p_uren is null or p_uren not in (0, 1, 4, 8, 24) then raise exception 'Onbekende keuze' using errcode = '22023'; end if;
  van := case when private.meldingen_gepauzeerd(oud, now()) or p_uren = 0 then (oud->>'meldingen.pauze.van')::numeric::bigint else nu end;
  return query select * from private.set_preferences(jsonb_build_object('meldingen.pauze.van', van,
    'meldingen.pauze.tot', case when p_uren = 0 then least(nu, (oud->>'meldingen.pauze.tot')::numeric::bigint) else nu + p_uren * 3600 end));
end $$;

-- Afwijken per item: alleen voor jezelf, alleen een item dat je nu mag zien. Een item dat je niet mag zien, geeft
-- dezelfde fout als een onbekend id (42501).
create function private.set_item_reminder(p_item_soort text, p_item_id uuid, p_voorkomen date, p_stand text, p_minuten integer,
  p_dag_offset smallint, p_tijd time)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_uid();
  hh uuid;
  ev public.events%rowtype;
  tk public.tasks%rowtype;
  vk date := p_voorkomen;
begin
  if p_item_soort is null or p_item_soort not in ('event', 'task') or p_stand is null or p_stand not in ('uit', 'vooraf', 'moment') then
    raise exception 'Onbekende keuze' using errcode = '22023';
  end if;
  if p_item_soort = 'event' then
    select * into ev from public.events e where e.id = p_item_id and e.deleted_at is null;
    if not found or not private.event_details_visible(p_item_id) then raise exception 'Geen toegang' using errcode = '42501'; end if;
    hh := ev.household_id;
    if ev.recurrence_freq is null then
      -- Een losse afspraak of een losgemaakte keer: geen aparte keer.
      if vk is not null and vk <> ev.start_date then raise exception 'Onbekende keer' using errcode = '22023'; end if;
      vk := null;
    elsif vk is not null and (not private.occurs_on(ev.start_date, ev.recurrence_freq, ev.recurrence_until, vk)
          or exists (select 1 from public.event_exceptions x where x.series_id = ev.id and x.occurrence_date = vk)) then
      raise exception 'Onbekende keer' using errcode = '22023';
    end if;
    if p_stand = 'vooraf' and ev.start_time is null then raise exception 'Alleen bij een afspraak met een tijd' using errcode = '22023'; end if;
  else
    select * into tk from public.tasks t where t.id = p_item_id and t.deleted_at is null;
    if not found or not private.is_active_member(tk.household_id) then raise exception 'Geen toegang' using errcode = '42501'; end if;
    hh := tk.household_id;
    if p_stand = 'vooraf' then raise exception 'Alleen bij een afspraak met een tijd' using errcode = '22023'; end if;
    if p_stand = 'moment' and vk is null and tk.due_date is null then
      raise exception 'Kies een datum' using errcode = '22023';
    end if;
    if vk is not null and coalesce(p_dag_offset, 0) <> 0 then raise exception 'Onbekende keuze' using errcode = '22023'; end if;
  end if;
  if (select count(*) from public.item_reminders r where r.user_id = uid
        and not (r.item_soort = p_item_soort and r.item_id = p_item_id and r.voorkomen is not distinct from vk)) >= 200 then
    raise exception 'Te veel afwijkingen' using errcode = 'TPM03';
  end if;
  insert into public.item_reminders as r (user_id, household_id, item_soort, event_id, task_id, voorkomen, stand, minuten, dag_offset, tijd)
    values (uid, hh, p_item_soort, case when p_item_soort = 'event' then p_item_id end, case when p_item_soort = 'task' then p_item_id end,
            vk, p_stand, case when p_stand = 'vooraf' then p_minuten end, case when p_stand = 'moment' then coalesce(p_dag_offset, 0) end,
            case when p_stand = 'moment' then p_tijd end)
  on conflict (user_id, item_soort, item_id, (coalesce(voorkomen, '-infinity'::date))) do update
    set stand = excluded.stand, minuten = excluded.minuten, dag_offset = excluded.dag_offset, tijd = excluded.tijd;
exception
  when check_violation then raise exception 'Onbekende keuze' using errcode = '22023';
end $$;

create function private.clear_item_reminder(p_item_soort text, p_item_id uuid, p_voorkomen date)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  delete from public.item_reminders r
    where r.user_id = uid and r.item_soort = p_item_soort and r.item_id = p_item_id
      and (r.voorkomen is not distinct from p_voorkomen
           or (p_voorkomen is not null and r.voorkomen is null and r.item_soort = 'event'
               and exists (select 1 from public.events e where e.id = p_item_id and e.recurrence_freq is null)));
end $$;

create function private.my_item_reminders(p_item_soort text, p_item_id uuid)
returns table (voorkomen date, stand text, minuten integer, dag_offset smallint, tijd time)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := private.require_uid();
begin
  return query select r.voorkomen, r.stand, r.minuten, r.dag_offset, r.tijd from public.item_reminders r
    where r.user_id = uid and r.item_soort = p_item_soort and r.item_id = p_item_id
      and private.is_active_member(r.household_id)
    order by r.voorkomen nulls first;
end $$;

revoke all on function private.set_preferences(jsonb), private.set_meldingen_pauze(integer),
  private.register_push_device(text, text, text, text, text), private.touch_push_device(text, text),
  private.set_push_device_enabled(uuid, boolean), private.unregister_push_device(uuid), private.my_push_devices(text),
  private.meldingen_beschikbaar(), private.stuur_proefmelding(text),
  private.set_item_reminder(text, uuid, date, text, integer, smallint, time), private.clear_item_reminder(text, uuid, date),
  private.my_item_reminders(text, uuid) from public, anon;
grant execute on function private.set_preferences(jsonb), private.set_meldingen_pauze(integer),
  private.register_push_device(text, text, text, text, text), private.touch_push_device(text, text),
  private.set_push_device_enabled(uuid, boolean), private.unregister_push_device(uuid), private.my_push_devices(text),
  private.meldingen_beschikbaar(), private.stuur_proefmelding(text),
  private.set_item_reminder(text, uuid, date, text, integer, smallint, time), private.clear_item_reminder(text, uuid, date),
  private.my_item_reminders(text, uuid) to authenticated;

-- De publieke wrappers (security invoker; fouten zonder DETAIL of HINT).
create function public.set_preferences(p_waarden jsonb)
returns table (prefs jsonb, version integer) language plpgsql security invoker set search_path = '' as $$
begin
  return query select * from private.set_preferences(p_waarden);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.set_meldingen_pauze(p_uren integer)
returns table (prefs jsonb, version integer) language plpgsql security invoker set search_path = '' as $$
begin
  return query select * from private.set_meldingen_pauze(p_uren);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.register_push_device(p_endpoint text, p_p256dh text, p_auth text, p_label text, p_timezone text)
returns table (id uuid, endpoint_hash text) language plpgsql security invoker set search_path = '' as $$
begin
  return query select * from private.register_push_device(p_endpoint, p_p256dh, p_auth, p_label, p_timezone);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.touch_push_device(p_endpoint_hash text, p_timezone text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  return private.touch_push_device(p_endpoint_hash, p_timezone);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.set_push_device_enabled(p_id uuid, p_enabled boolean)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.set_push_device_enabled(p_id, p_enabled);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.unregister_push_device(p_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.unregister_push_device(p_id);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.my_push_devices(p_endpoint_hash text default null)
returns table (id uuid, label text, enabled boolean, last_ok_at timestamptz, is_dit_toestel boolean)
language plpgsql stable security invoker set search_path = '' as $$
begin
  return query select * from private.my_push_devices(p_endpoint_hash);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.meldingen_beschikbaar()
returns table (actief boolean, soorten text[]) language plpgsql stable security invoker set search_path = '' as $$
begin
  return query select * from private.meldingen_beschikbaar();
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.stuur_proefmelding(p_endpoint_hash text)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.stuur_proefmelding(p_endpoint_hash);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.set_item_reminder(p_item_soort text, p_item_id uuid, p_voorkomen date, p_stand text, p_minuten integer,
  p_dag_offset smallint, p_tijd time)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.set_item_reminder(p_item_soort, p_item_id, p_voorkomen, p_stand, p_minuten, p_dag_offset, p_tijd);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.clear_item_reminder(p_item_soort text, p_item_id uuid, p_voorkomen date)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform private.clear_item_reminder(p_item_soort, p_item_id, p_voorkomen);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;
create function public.my_item_reminders(p_item_soort text, p_item_id uuid)
returns table (voorkomen date, stand text, minuten integer, dag_offset smallint, tijd time)
language plpgsql stable security invoker set search_path = '' as $$
begin
  return query select * from private.my_item_reminders(p_item_soort, p_item_id);
exception when others then
  raise exception using errcode = sqlstate, message = sqlerrm;
end $$;

revoke all on function public.set_preferences(jsonb), public.set_meldingen_pauze(integer),
  public.register_push_device(text, text, text, text, text), public.touch_push_device(text, text),
  public.set_push_device_enabled(uuid, boolean), public.unregister_push_device(uuid), public.my_push_devices(text),
  public.meldingen_beschikbaar(), public.stuur_proefmelding(text),
  public.set_item_reminder(text, uuid, date, text, integer, smallint, time), public.clear_item_reminder(text, uuid, date),
  public.my_item_reminders(text, uuid) from public, anon;
grant execute on function public.set_preferences(jsonb), public.set_meldingen_pauze(integer),
  public.register_push_device(text, text, text, text, text), public.touch_push_device(text, text),
  public.set_push_device_enabled(uuid, boolean), public.unregister_push_device(uuid), public.my_push_devices(text),
  public.meldingen_beschikbaar(), public.stuur_proefmelding(text),
  public.set_item_reminder(text, uuid, date, text, integer, smallint, time), public.clear_item_reminder(text, uuid, date),
  public.my_item_reminders(text, uuid) to authenticated;

-- =============================================================================================
-- 12. Opruimen (ontwerp §6.6, §7.1) en inplannen
-- =============================================================================================
-- Dagelijks: het log na 14 dagen (eerst geteld per dag, soort en status), de outbox na 2 dagen, toestellen die 60 dagen
-- niet geopend zijn, en eigen afwijkingen van wie geen lid meer is van dat huishouden. Geeft het aantal verwijderde rijen.
create function private.meldingen_opruimen()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; m integer;
begin
  insert into private.meldingen_tellingen as t (dag, soort, status, aantal)
    select l.created_at::date, l.soort, l.status, count(*) from private.notification_log l
    where l.created_at < now() - interval '14 days' and l.status <> 'geclaimd'
    group by 1, 2, 3
  on conflict (dag, soort, status) do update set aantal = t.aantal + excluded.aantal;
  delete from private.notification_log l
    where l.created_at < now() - interval '14 days' and (l.status <> 'geclaimd' or l.geldig_tot < now() - interval '1 day');
  get diagnostics m = row_count; n := n + m;
  delete from private.notification_outbox x where x.aangemaakt < now() - interval '2 days';
  get diagnostics m = row_count; n := n + m;
  delete from private.push_devices d where d.last_seen_at < now() - interval '60 days';
  get diagnostics m = row_count; n := n + m;
  -- Eigen herinneringen van wie geen actief lid meer is (gearchiveerd, vertrokken of losgekoppeld).
  delete from public.item_reminders r where not exists (
    select 1 from public.household_members hm
    where hm.household_id = r.household_id and hm.user_id = r.user_id and hm.status = 'active');
  get diagnostics m = row_count; n := n + m;
  return n;
end $$;

-- Bewaking (nacontrole en dagoverzicht): alleen aantallen, nooit een account, item, titel of endpoint.
create function private.meldingen_stand()
returns table (soort text, verzonden integer, gemist integer, mislukt integer, overgeslagen integer, onzeker integer, verlopen integer)
language sql stable security definer set search_path = '' as $$
  select s.soort,
    count(l.id) filter (where l.status = 'verzonden')::int, count(l.id) filter (where l.status = 'gemist')::int,
    count(l.id) filter (where l.status = 'mislukt')::int, count(l.id) filter (where l.status = 'overgeslagen')::int,
    count(l.id) filter (where l.status = 'onzeker')::int, count(l.id) filter (where l.status = 'verlopen')::int
  from unnest(array['s1', 's2', 's3', 's4', 's5', 'proef']) s(soort)
  left join private.notification_log l on l.soort = s.soort and l.created_at > now() - interval '24 hours'
  group by s.soort order by s.soort
$$;

revoke all on function private.meldingen_opruimen(), private.meldingen_stand() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $s$ select cron.schedule('thuisplanner-meldingen-versturen', '* * * * *', 'select private.meldingen_ronde()') $s$;
    execute $s$ select cron.schedule('thuisplanner-meldingen-opruimen', '37 4 * * *', 'select private.meldingen_opruimen()') $s$;
  end if;
end $$;
