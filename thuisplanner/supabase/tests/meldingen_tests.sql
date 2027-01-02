-- Thuisplanner · pushmeldingen fase 1 (spoor 1a): gate 9 "meldingen" en de plannertests met een vaste klok.
-- Ontwerp docs/thuisplanner-pushmeldingen-ontwerp.md §6 en §7.2; contract docs/thuisplanner-pushmeldingen-contract.md.
-- Draait na de migraties (run.sh), alles in één transactie die wordt teruggedraaid: er blijft niets achter. Alleen
-- lokaal; nooit op een gedeelde database. Synthetische accounts op @test.invalid.
--
-- KG-M01 … KG-M15: de tegenproeven 1–15 van ontwerp §7.2 (elk met een sabotage in tegenproeven_meldingen.txt).
-- KG-M20 … : planner (elke rij van §6.4, zomer- en wintertijd, stille uren, andere zone, vensters, A7), idempotentie,
--            pakken/klaar/los, een oude app, de RPC's en het opruimen.
-- Elk scenario draait binnen een savepoint en wordt daarna teruggezet: de scenario's hangen niet van elkaar af.
-- Een scenario dat faalt, stopt het script met een melding die begint met het nummer (KG-Mxx).
--
-- Personen (huishouden H "De Wit", tijdzone Europe/Amsterdam):
--   Anna  eigenaar, account, toestel in Amsterdam        Bert  lid, account, toestel in Amsterdam
--   Cas   lid, account, toestel in Amsterdam             Eva   lid, account, toestel in New York (andere zone)
--   Fien  lid, account, géén toestel                     Kind  kind zonder account; Opa volwassene zonder account
-- Huishouden Y "Bakker": Dirk, eigenaar met account en toestel.
-- De vaste dag is woensdag 10 maart 2027 (wintertijd, UTC+1; New York UTC−5).

begin;

-- ---------------------------------------------------------------------------------------------
-- Hulpmiddelen (verdwijnen met de rollback)
-- ---------------------------------------------------------------------------------------------
create temp sequence geslaagd;
create function pg_temp.ok(p_naam text) returns void language sql as $$ select null::void from (select nextval('pg_temp.geslaagd')) x $$;
create function pg_temp.moet(p_ok boolean, p_wat text) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception '%', p_wat; end if; end $$;
-- Vaste id's: u('a001') = 00000000-0000-0000-0000-00000000a001.
create function pg_temp.u(p text) returns uuid language sql immutable as $$ select ('00000000-0000-0000-0000-' || lpad(p, 12, '0'))::uuid $$;
-- Een lokale tijd in Amsterdam als moment.
create function pg_temp.t(p text) returns timestamptz language sql stable as $$ select p::timestamp at time zone 'Europe/Amsterdam' $$;
create function pg_temp.sessie(p_id uuid, p_user uuid) returns void language plpgsql security definer as $$
begin insert into auth.sessions (id, user_id) values (p_id, p_user) on conflict (id) do nothing; end $$;
-- Inloggen zoals na een code (zie rls_tests.sql).
create function pg_temp.als(p_user uuid) returns void language plpgsql as $$
begin
  perform pg_temp.sessie(p_user, p_user);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', 1)), 'session_id', p_user)::text, true);
end $$;
create function pg_temp.faalt(p_sql text) returns boolean language plpgsql as $$
begin execute p_sql; return false; exception when others then return true; end $$;
-- De foutcode en -tekst van een opdracht (of 'geen fout').
create function pg_temp.fout(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'geen fout';
exception when others then return sqlstate || ' ' || sqlerrm; end $$;
create function pg_temp.aantal(p_sql text) returns bigint language plpgsql as $$
declare n bigint; begin execute 'select count(*) from (' || p_sql || ') q' into n; return n; end $$;
-- Planner: kandidaten van een account voor een item (null = bundels) op een vaste klok, met fire_at in het laatste uur
-- (de planner zelf kijkt 26 uur terug, voor de stille uren).
create function pg_temp.n(p_nu timestamptz, p_user uuid, p_item uuid, p_soort text default null) returns bigint language sql as $$
  select count(*) from private.meldingen_te_versturen(p_nu, p_user) k
  where k.item_id is not distinct from p_item and (p_soort is null or k.soort = p_soort)
    and k.fire_at > p_nu - interval '61 minutes' and k.fire_at <= p_nu + interval '1 minute' $$;
create function pg_temp.vuur(p_nu timestamptz, p_user uuid, p_item uuid, p_soort text default null) returns timestamptz language sql as $$
  select max(k.fire_at) from private.meldingen_te_versturen(p_nu, p_user) k
  where k.item_id is not distinct from p_item and (p_soort is null or k.soort = p_soort)
    and k.fire_at > p_nu - interval '61 minutes' and k.fire_at <= p_nu + interval '1 minute' $$;
-- Verzendlog: de status (null = geen rij) en het aantal rijen van een account voor een item.
create function pg_temp.st(p_user uuid, p_item uuid, p_soort text default null) returns text language sql as $$
  select string_agg(l.status, ',' order by l.created_at, l.variant) from private.notification_log l
  where l.user_id = p_user and l.item_id is not distinct from p_item and (p_soort is null or l.soort = p_soort) $$;
create function pg_temp.rijen(p_user uuid, p_item uuid, p_soort text default null) returns bigint language sql as $$
  select count(*) from private.notification_log l
  where l.user_id = p_user and l.item_id is not distinct from p_item and (p_soort is null or l.soort = p_soort) $$;
-- Plannen, claimen en uitgeven op een vaste klok; geeft de payloads van dit account.
create function pg_temp.ronde(p_nu timestamptz, p_user uuid) returns setof jsonb language plpgsql as $$
begin
  perform private.meldingen_claimen(p_nu);
  return query select x.payload from private.meldingen_pak_op(gen_random_uuid(), 200, p_nu) x
    join private.notification_log l on l.id = x.id where l.user_id = p_user;
end $$;
-- Alle soorten voor één account op 10 (en 12) maart: elke payload als tekst.
create function pg_temp.alle_payloads(p_user uuid) returns setof text language plpgsql as $$
declare tijd timestamptz;
begin
  -- "Aan jou gegeven" om 10:00 door Anna (een outboxrij zoals de trigger die schrijft).
  insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
    select pg_temp.u('b001'), pg_temp.u('f001'), m.id, pg_temp.u('a001'), pg_temp.t('2027-03-10 10:00')
    from public.household_members m where m.user_id = p_user and m.household_id = pg_temp.u('b001');
  foreach tijd in array array[pg_temp.t('2027-03-09 20:00'), pg_temp.t('2027-03-10 08:00'), pg_temp.t('2027-03-10 10:02'),
                              pg_temp.t('2027-03-10 12:30'), pg_temp.t('2027-03-10 14:00'), pg_temp.t('2027-03-10 15:00'),
                              pg_temp.t('2027-03-10 19:00'), pg_temp.t('2027-03-12 08:00')] loop
    return query select r::text from pg_temp.ronde(tijd, p_user) r;
  end loop;
end $$;
grant usage on sequence pg_temp.geslaagd to authenticated;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Testgegevens (als postgres)
-- ---------------------------------------------------------------------------------------------
update private.instellingen set wachtwoordsessies_toegestaan = false, sessiecontrole = true, onderhoud = null;
update private.meldingen_config set actief = true, soorten_aan = array['s1', 's2', 's3', 's4', 's5'], alleen_accounts = '{}', iedereen = true;
insert into auth.users (id, email) values
  (pg_temp.u('a001'), 'anna@test.invalid'), (pg_temp.u('a002'), 'bert@test.invalid'), (pg_temp.u('a003'), 'cas@test.invalid'),
  (pg_temp.u('a004'), 'dirk@test.invalid'), (pg_temp.u('a005'), 'eva@test.invalid'), (pg_temp.u('a006'), 'fien@test.invalid');
insert into public.households (id, name, timezone) values (pg_temp.u('b001'), 'De Wit', 'Europe/Amsterdam'), (pg_temp.u('b002'), 'Bakker', 'Europe/Amsterdam');
insert into public.household_members (id, household_id, user_id, display_name, kind, role, linked_at, sort) values
  (pg_temp.u('c001'), pg_temp.u('b001'), pg_temp.u('a001'), 'Anna', 'adult', 'owner', now(), 1),
  (pg_temp.u('c002'), pg_temp.u('b001'), pg_temp.u('a002'), 'Bert', 'adult', 'member', now(), 2),
  (pg_temp.u('c003'), pg_temp.u('b001'), pg_temp.u('a003'), 'Cas', 'adult', 'member', now(), 3),
  (pg_temp.u('c004'), pg_temp.u('b001'), null, 'Kind', 'child', 'member', null, 4),
  (pg_temp.u('c006'), pg_temp.u('b001'), pg_temp.u('a005'), 'Eva', 'adult', 'member', now(), 5),
  (pg_temp.u('c007'), pg_temp.u('b001'), null, 'Opa', 'adult', 'member', null, 6),
  (pg_temp.u('c008'), pg_temp.u('b001'), pg_temp.u('a006'), 'Fien', 'adult', 'member', now(), 7),
  (pg_temp.u('c005'), pg_temp.u('b002'), pg_temp.u('a004'), 'Dirk', 'adult', 'owner', now(), 1);
insert into private.push_devices (id, user_id, endpoint, endpoint_hash, p256dh, auth, label, timezone)
  select pg_temp.u(d), pg_temp.u(a), 'https://fcm.googleapis.com/fcm/send/toestel-' || d,
    encode(sha256(convert_to('https://fcm.googleapis.com/fcm/send/toestel-' || d, 'UTF8')), 'hex'),
    repeat('B', 87), repeat('A', 22), 'Android', tz
  from (values ('d001', 'a001', 'Europe/Amsterdam'), ('d002', 'a002', 'Europe/Amsterdam'), ('d003', 'a003', 'Europe/Amsterdam'),
               ('d004', 'a004', 'Europe/Amsterdam'), ('d005', 'a005', 'America/New_York')) v(d, a, tz);
insert into public.account_preferences (user_id, prefs) values
  (pg_temp.u('a003'), '{"meldingen.agenda.heledag": "avond", "meldingen.agenda.heledag.tijd": "20:00", "meldingen.verjaardagen.vooraf": [7]}'),
  (pg_temp.u('a005'), '{"meldingen.agenda.vooraf": [120]}');

-- Afspraken in H (eigenaar Anna). Unieke merkteksten: TITEL-, PLEK-, NOTITIE-, VOORB-.
insert into public.events (id, household_id, owner_member_id, owner_user_id, visibility, start_date, start_time, end_time,
                           recurrence_freq, recurrence_until, series_id, original_date) values
  (pg_temp.u('e001'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '15:30', '16:30', null, null, null, null),
  (pg_temp.u('e002'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '11:00', null, null, null, null, null),
  (pg_temp.u('e003'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '12:00', null, null, null, null, null),
  (pg_temp.u('e004'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'private',   '2027-03-10', '13:00', null, null, null, null, null),
  (pg_temp.u('e005'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'private',   '2027-03-10', null,    null, null, null, null, null),
  (pg_temp.u('e006'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', null,    null, null, null, null, null),
  (pg_temp.u('e007'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2020-03-12', null,    null, 'yearly', null, null, null),
  (pg_temp.u('e008'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-01', '09:00', null, 'daily', '2027-03-20', null, null),
  (pg_temp.u('e010'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-03', '18:00', null, 'weekly', null, null, null),
  (pg_temp.u('e011'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-01-10', '07:30', null, 'monthly', null, null, null),
  (pg_temp.u('e012'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '17:00', null, null, null, null, null),
  (pg_temp.u('e013'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-26', '02:30', null, 'daily', '2027-11-02', null, null),
  (pg_temp.u('e016'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '13:30', null, null, null, null, null),
  (pg_temp.u('e017'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '23:30', null, null, null, null, null),
  (pg_temp.u('e018'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-11', '07:15', null, null, null, null, null),
  (pg_temp.u('e020'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '16:00', null, null, null, null, null),
  (pg_temp.u('e021'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '16:00', null, null, null, null, null),
  (pg_temp.u('e022'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-10', '16:00', null, null, null, null, null);
-- e009: de keer van 12 maart van reeks e008, losgemaakt en verplaatst naar 10:00. 11 maart is overgeslagen.
insert into public.events (id, household_id, owner_member_id, owner_user_id, visibility, start_date, start_time, series_id, original_date)
  values (pg_temp.u('e009'), pg_temp.u('b001'), pg_temp.u('c001'), pg_temp.u('a001'), 'household', '2027-03-12', '10:00', pg_temp.u('e008'), '2027-03-12');
insert into public.event_exceptions (series_id, occurrence_date, household_id) values
  (pg_temp.u('e008'), '2027-03-11', pg_temp.u('b001')), (pg_temp.u('e008'), '2027-03-12', pg_temp.u('b001'));
-- Huishouden Y: een afspraak van Dirk.
insert into public.events (id, household_id, owner_member_id, owner_user_id, visibility, start_date, start_time)
  values (pg_temp.u('e030'), pg_temp.u('b002'), pg_temp.u('c005'), pg_temp.u('a004'), 'household', '2027-03-10', '15:30');
insert into public.event_details (event_id, household_id, title, location, notes, preparation)
  select e.id, e.household_id, 'TITEL-' || right(e.id::text, 4), 'PLEK-' || right(e.id::text, 4), 'NOTITIE-' || right(e.id::text, 4),
         'VOORB-' || right(e.id::text, 4)
  from public.events e where e.household_id in (pg_temp.u('b001'), pg_temp.u('b002'));
-- Deelnemers: e002 alleen het kind; e003 kind + Bert; e004/e005 (privé van Anna) met Bert erbij gezet; reeksen voor Bert;
-- e012 Anna + Bert; e013/e017/e018 Anna; e016 Anna + Eva; e020–e022 Bert.
insert into public.event_participants (event_id, member_id, household_id)
  select pg_temp.u(e), pg_temp.u(m), pg_temp.u('b001') from (values
    ('e002', 'c004'), ('e003', 'c004'), ('e003', 'c002'), ('e004', 'c002'), ('e005', 'c002'), ('e008', 'c002'), ('e009', 'c002'),
    ('e010', 'c002'), ('e011', 'c002'), ('e012', 'c001'), ('e012', 'c002'), ('e013', 'c001'), ('e016', 'c001'), ('e016', 'c006'),
    ('e017', 'c001'), ('e018', 'c001'), ('e020', 'c002'), ('e021', 'c002'), ('e022', 'c002')) v(e, m);

-- Taken (voor Bert) en een vakantie.
insert into public.trips (id, household_id, name, start_date, destination, notes)
  values (pg_temp.u('7001'), pg_temp.u('b001'), 'TITEL-R1', '2027-03-11', 'BESTEMMING-R1', 'NOTITIE-R1');
insert into public.tasks (id, household_id, title, due_date, assignee_member_id, trip_id, created_at) values
  (pg_temp.u('f001'), pg_temp.u('b001'), 'TITEL-F1', '2027-03-10', pg_temp.u('c002'), null, '2027-03-01'),
  (pg_temp.u('f002'), pg_temp.u('b001'), 'TITEL-F2', '2027-03-08', pg_temp.u('c002'), null, '2027-03-02'),
  (pg_temp.u('f003'), pg_temp.u('b001'), 'TITEL-F3', null,         pg_temp.u('c002'), null, '2027-03-03'),
  (pg_temp.u('f004'), pg_temp.u('b001'), 'TITEL-F4', '2027-03-10', pg_temp.u('c002'), null, '2027-03-04'),
  (pg_temp.u('f005'), pg_temp.u('b001'), 'TITEL-F5', '2027-03-10', pg_temp.u('c002'), null, '2027-03-05'),
  (pg_temp.u('f006'), pg_temp.u('b001'), 'TITEL-F6', null,         null,              pg_temp.u('7001'), '2027-03-06');
-- Eigen afwijkingen van Bert: f004 uit, f005 om 14:00, e020/e021/e022 0/5/10 minuten vooraf.
insert into public.item_reminders (user_id, household_id, item_soort, event_id, task_id, voorkomen, stand, minuten, dag_offset, tijd) values
  (pg_temp.u('a002'), pg_temp.u('b001'), 'task', null, pg_temp.u('f004'), null, 'uit', null, null, null),
  (pg_temp.u('a002'), pg_temp.u('b001'), 'task', null, pg_temp.u('f005'), null, 'moment', null, 0, '14:00'),
  (pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e020'), null, null, 'vooraf', 0, null, null),
  (pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e021'), null, null, 'vooraf', 5, null, null),
  (pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e022'), null, null, 'vooraf', 10, null, null),
  (pg_temp.u('a001'), pg_temp.u('b001'), 'event', pg_temp.u('e018'), null, null, 'vooraf', 60, null, null);
-- De testgegevens zelf (als postgres, zonder actor) geven geen "aan jou gegeven".
delete from private.notification_outbox;

-- =============================================================================================
-- Gate 9 "meldingen" (ontwerp §7.2)
-- =============================================================================================

-- KG-M01 Account A leest of wijzigt de toestellen, voorkeuren, afwijkingen en het log van B niet, ook niet als eigenaar.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a001'));   -- Anna is eigenaar van H
do $$ begin
  perform pg_temp.moet(pg_temp.faalt('select 1 from private.push_devices'), 'KG-M01: toestellen direct leesbaar');
  perform pg_temp.moet(pg_temp.faalt('select 1 from private.notification_log'), 'KG-M01: verzendlog leesbaar');
  perform pg_temp.moet((select count(*) from public.my_push_devices(null)) = 1, 'KG-M01: my_push_devices geeft niet precies het eigen toestel');
  perform pg_temp.moet(not exists (select 1 from public.my_push_devices(null) d where d.id = pg_temp.u('d002')), 'KG-M01: Anna ziet het toestel van Bert');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_push_device_enabled(%L, false)', pg_temp.u('d002'))) like '42501 %',
    'KG-M01: Anna zet het toestel van Bert uit');
  perform public.unregister_push_device(pg_temp.u('d002'));
  perform pg_temp.moet((select count(*) from public.item_reminders) = 1, 'KG-M01: Anna ziet afwijkingen van een ander');
  perform pg_temp.moet((select count(*) from public.account_preferences) = 0, 'KG-M01: Anna ziet voorkeuren van een ander');
  perform pg_temp.moet(pg_temp.faalt(format('update public.item_reminders set stand = ''uit'' where item_id = %L', pg_temp.u('f005'))),
    'KG-M01: afwijkingen direct te wijzigen');
  perform pg_temp.moet((select count(*) from public.my_item_reminders('task', pg_temp.u('f005'))) = 0, 'KG-M01: my_item_reminders geeft die van Bert');
  perform public.clear_item_reminder('task', pg_temp.u('f005'), null);
end $$;
reset role;
do $$ begin
  perform pg_temp.moet(exists (select 1 from private.push_devices where id = pg_temp.u('d002') and enabled), 'KG-M01: toestel van Bert gewijzigd of weg');
  perform pg_temp.moet(exists (select 1 from public.item_reminders where user_id = pg_temp.u('a002') and task_id = pg_temp.u('f005')),
    'KG-M01: afwijking van Bert gewist door Anna');
  perform pg_temp.ok('KG-M01');
end $$;
rollback to savepoint sc;

-- KG-M02 Geen RPC of view geeft een endpoint, p256dh of auth terug, ook niet het eigen endpoint.
savepoint sc;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_'
             and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
             and (p.prorettype = 'private.push_devices'::regtype
                  or exists (select 1 from unnest(coalesce(p.proargnames, '{}'), coalesce(p.proargmodes, '{}')) a(naam, modus)
                             where a.modus in ('o', 't', 'b') and a.naam in ('endpoint', 'p256dh', 'auth', 'endpoint_url'))) loop
    raise exception 'KG-M02: % geeft een abonnement terug aan de app', r.f;
  end loop;
  for r in select distinct v.oid::regclass as v from pg_rewrite w join pg_class v on v.oid = w.ev_class
           join pg_depend d on d.objid = w.oid where d.refobjid = 'private.push_devices'::regclass and v.relkind in ('v', 'm') loop
    raise exception 'KG-M02: view % leest de toestellen', r.v;
  end loop;
  perform pg_temp.moet(not has_table_privilege('authenticated', 'private.push_devices', 'select')
    and not has_column_privilege('authenticated', 'private.push_devices', 'endpoint', 'select')
    and not has_table_privilege('anon', 'private.push_devices', 'select'), 'KG-M02: toestellen leesbaar voor de app');
end $$;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare uit text; begin
  select string_agg(row_to_json(x)::text, '') into uit from public.my_push_devices(
    encode(sha256(convert_to('https://fcm.googleapis.com/fcm/send/toestel-d002', 'UTF8')), 'hex')) x;
  select uit || string_agg(row_to_json(x)::text, '') into uit from public.register_push_device(
    'https://fcm.googleapis.com/fcm/send/nieuw-bert', repeat('C', 87), repeat('D', 22), 'iPhone', 'Europe/Amsterdam') x;
  perform pg_temp.moet(uit !~ 'fcm\.googleapis|BBBBBBBB|CCCCCCCC|AAAAAAAA|DDDDDDDD', 'KG-M02: endpoint of sleutel in de uitvoer van een RPC');
  perform pg_temp.moet(uit ~ '"is_dit_toestel":true', 'KG-M02: eigen toestel niet herkend via endpoint_hash');
  perform pg_temp.ok('KG-M02');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M03 Een privé-afspraak van Anna geeft Bert geen melding, geen aantal, geen "Bezet" en geen verschil in een bundel,
-- ook niet als Bert deelnemer is gemaakt (e004 met tijd, e005 hele dag; Bert staat bij beide als deelnemer).
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.inhoud": "details"}');
do $$ declare b text; begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 12:30'), pg_temp.u('a002'), pg_temp.u('e004')) = 0, 'KG-M03: Bert krijgt de privé-afspraak van Anna');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 12:30'), pg_temp.u('a001'), pg_temp.u('e004')) = 1, 'KG-M03: Anna krijgt haar eigen privé-afspraak niet');
  perform pg_temp.moet((select k.items from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002')) k
                        where k.soort = 's1' and k.variant = 'heledag' and k.voorkomen = '2027-03-10') = array[pg_temp.u('e006')],
    'KG-M03: de bundel hele dag van Bert bevat (of telt) de privé-afspraak');
  -- Ook niet via een eigen afwijking van Bert op die privé-afspraak (rechtstreeks ingevoegd).
  insert into public.item_reminders (user_id, household_id, item_soort, event_id, stand, minuten)
    values (pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e004'), 'vooraf', 5);
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 12:55'), pg_temp.u('a002'), pg_temp.u('e004')) = 0, 'KG-M03: afwijking op een privé-afspraak van een ander gaat af');
  -- En de tekst van de bundel van Bert noemt alleen de gedeelde afspraak.
  select string_agg(p::text, ' ') into b from pg_temp.ronde(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002')) p;
  perform pg_temp.moet(b like '%Vandaag: TITEL-e006"%' and b not like '%Privé%' and b not like '%andere afspraak%' and b not like '%TITEL-e004%' and b not like '%TITEL-e005%',
    'KG-M03: bundel van Bert verraadt de privé-afspraak: ' || coalesce(b, '(leeg)'));
  perform pg_temp.ok('KG-M03');
end $$;
rollback to savepoint sc;

-- KG-M04 Een eigen privé-afspraak geeft bij 'details' nooit de titel (ook niet in de bundel hele dag).
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a001'), '{"meldingen.inhoud": "details"}');
do $$ declare b text; h text; begin
  select string_agg(p::text, ' ') into b from pg_temp.ronde(pg_temp.t('2027-03-10 12:30'), pg_temp.u('a001')) p where p->>'url' like '%' || pg_temp.u('e004')::text || '%';
  perform pg_temp.moet(b like '%13:00 · Privé-afspraak%' and b not like '%TITEL-e004%', 'KG-M04: eigen privé-afspraak toont de titel: ' || coalesce(b, '(leeg)'));
  select string_agg(p::text, ' ') into h from pg_temp.ronde(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a001')) p where p->>'tag' like 's1:bundel-%';
  perform pg_temp.moet(h like '%Vandaag: Privé-afspraak en 1 andere afspraak%' and h not like '%TITEL-e005%',
    'KG-M04: bundel hele dag toont de titel van de eigen privé-afspraak: ' || coalesce(h, '(leeg)'));
  perform pg_temp.ok('KG-M04');
end $$;
rollback to savepoint sc;

-- KG-M05 Notities, plek en voorbereiding (en bestemming en notities van een vakantie) komen in geen enkele payload voor,
-- over alle soorten, met 'details'.
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.inhoud": "details", "meldingen.kanaal.vakanties": "push"}');
update public.account_preferences set prefs = prefs || '{"meldingen.inhoud": "details", "meldingen.kanaal.vakanties": "push"}' where user_id = pg_temp.u('a003');
do $$ declare p text; soorten text[] := '{}'; begin
  for p in select x from pg_temp.alle_payloads(pg_temp.u('a002')) x
           union all select x from pg_temp.alle_payloads(pg_temp.u('a003')) x loop
    perform pg_temp.moet(p !~ '(PLEK|NOTITIE|VOORB|BESTEMMING)-', 'KG-M05: notitie, plek, voorbereiding of bestemming in een payload: ' || p);
    soorten := soorten || split_part(p::jsonb->>'tag', ':', 1);
  end loop;
  perform pg_temp.moet(soorten @> array['s1', 's2', 's3', 's4', 's5'], 'KG-M05: niet alle soorten getoetst: ' || array_to_string(soorten, ','));
  perform pg_temp.ok('KG-M05');
end $$;
rollback to savepoint sc;

-- KG-M06 Een gearchiveerd lid, een lid dat het huishouden verliet en een verwijderd account krijgen niets meer, ook als de
-- melding al gepland (geclaimd) was. Eva (120 min vooraf) om 13:30; Cas en Bert (30 min vooraf) om 15:00.
savepoint sc;
create function pg_temp.m06(p_nu text) returns bigint language sql as $$
  select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t(p_nu)) x
  join private.notification_log l on l.id = x.id where l.user_id in (pg_temp.u('a002'), pg_temp.u('a003'), pg_temp.u('a005')) $$;
select private.meldingen_claimen(pg_temp.t('2027-03-10 13:30'));
select pg_temp.moet(pg_temp.st(pg_temp.u('a005'), pg_temp.u('e001')) = 'geclaimd', 'KG-M06: voorbereiding: Eva heeft geen claim');
delete from public.household_members where id = pg_temp.u('c006');                                         -- Eva weg
select pg_temp.moet(pg_temp.m06('2027-03-10 13:30') = 0 and pg_temp.st(pg_temp.u('a005'), pg_temp.u('e001')) = 'overgeslagen',
  'KG-M06: melding van een lid dat vertrok gaat toch weg');
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
select pg_temp.moet(pg_temp.st(pg_temp.u('a003'), pg_temp.u('e001')) = 'geclaimd' and pg_temp.st(pg_temp.u('a002'), pg_temp.u('e001')) = 'geclaimd',
  'KG-M06: voorbereiding: Cas en Bert hebben geen claim');
update public.household_members set status = 'archived', archived_at = now() where id = pg_temp.u('c003');   -- Cas gearchiveerd
delete from auth.users where id = pg_temp.u('a002');                                                       -- Bert verwijderd
do $$ begin
  perform pg_temp.moet(pg_temp.m06('2027-03-10 15:00') = 0, 'KG-M06: een geplande melding gaat toch weg na archiveren of verwijderen');
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a003'), pg_temp.u('e001')) = 'overgeslagen', 'KG-M06: rij van een gearchiveerd lid niet overgeslagen');
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), null) + pg_temp.rijen(pg_temp.u('a002'), pg_temp.u('e001')) = 0, 'KG-M06: log van een verwijderd account blijft staan');
  perform pg_temp.moet(not exists (select 1 from private.push_devices where user_id = pg_temp.u('a002')), 'KG-M06: toestel van een verwijderd account blijft');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a003'), pg_temp.u('e001')) = 0
    and pg_temp.n(pg_temp.t('2027-03-10 13:30'), pg_temp.u('a005'), pg_temp.u('e001')) = 0, 'KG-M06: planner plant nog voor een oud lid');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a003'), null) = 0, 'KG-M06: bundel voor een gearchiveerd lid');
  perform pg_temp.ok('KG-M06');
end $$;
rollback to savepoint sc;

-- KG-M07 Een account in Y krijgt nooit iets over H, ook niet met een bekend item-id in item_reminders.
savepoint sc;
insert into public.item_reminders (user_id, household_id, item_soort, event_id, stand, minuten)
  values (pg_temp.u('a004'), pg_temp.u('b001'), 'event', pg_temp.u('e001'), 'vooraf', 5);
insert into public.item_reminders (user_id, household_id, item_soort, task_id, stand, dag_offset, tijd)
  values (pg_temp.u('a004'), pg_temp.u('b001'), 'task', pg_temp.u('f001'), 'moment', 0, '11:00');
select private.meldingen_claimen(pg_temp.t('2027-03-10 11:00'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:25'));
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-10 15:25'), pg_temp.u('a004')) k where k.household_id = pg_temp.u('b001'))
    and not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-10 11:00'), pg_temp.u('a004')) k where k.household_id = pg_temp.u('b001')),
    'KG-M07: Dirk krijgt een kandidaat uit H');
  perform pg_temp.moet(not exists (select 1 from private.notification_log where user_id = pg_temp.u('a004') and household_id = pg_temp.u('b001')),
    'KG-M07: Dirk heeft een melding uit H');
end $$;
set local role authenticated;
select pg_temp.als(pg_temp.u('a004'));
do $$ begin
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 5, null, null)', pg_temp.u('e001'))) like '42501 %',
    'KG-M07: Dirk zet een afwijking op een afspraak van H');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''task'', %L, null, ''moment'', null, 0::smallint, ''09:00'')', pg_temp.u('f001'))) like '42501 %',
    'KG-M07: Dirk zet een afwijking op een taak van H');
  perform pg_temp.ok('KG-M07');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M08 set_item_reminder op een item dat je niet mag zien geeft dezelfde fout als een onbekend id.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare a text; b text; c text; d text; begin
  a := pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 5, null, null)', pg_temp.u('e004')));  -- privé van Anna
  b := pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 5, null, null)', gen_random_uuid()));
  c := pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 5, null, null)', pg_temp.u('e030')));  -- in Y
  d := pg_temp.fout(format('select public.set_item_reminder(''task'', %L, null, ''uit'', null, null, null)', gen_random_uuid()));
  perform pg_temp.moet(a = b and b = c and c = d and a like '42501 %', format('KG-M08: verschillende fouten: %s / %s / %s / %s', a, b, c, d));
  perform pg_temp.moet(pg_temp.fout(format('select * from public.my_item_reminders(''event'', %L)', pg_temp.u('e004'))) = 'geen fout'
    and pg_temp.aantal(format('select * from public.my_item_reminders(''event'', %L)', pg_temp.u('e004'))) = 0, 'KG-M08: my_item_reminders verraadt iets');
  perform pg_temp.ok('KG-M08');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M09 Een eigen actie geeft nooit een melding: wie zichzelf een taak geeft, krijgt geen "aan jou gegeven".
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
insert into public.tasks (household_id, title, assignee_member_id) values (pg_temp.u('b001'), 'Zelf', pg_temp.u('c002'));
update public.tasks set assignee_member_id = pg_temp.u('c002') where id = pg_temp.u('f006');
select pg_temp.als(pg_temp.u('a001'));
insert into public.tasks (household_id, title, assignee_member_id) values (pg_temp.u('b001'), 'Voor het kind', pg_temp.u('c004'));
insert into public.tasks (household_id, title, assignee_member_id, done_on) values (pg_temp.u('b001'), 'Al af', pg_temp.u('c002'), '2027-03-10');
insert into public.tasks (household_id, title, assignee_member_id) values (pg_temp.u('b001'), 'Voor Bert', pg_temp.u('c002'));
reset role;
do $$ begin
  perform pg_temp.moet((select count(*) from private.notification_outbox) = 1, 'KG-M09: verwacht precies één outboxrij (Anna → Bert), kreeg '
    || (select count(*) from private.notification_outbox));
  perform pg_temp.moet(exists (select 1 from private.notification_outbox where actor_user_id = pg_temp.u('a001') and assignee_member_id = pg_temp.u('c002')),
    'KG-M09: de toewijzing van Anna aan Bert ontbreekt');
  perform pg_temp.ok('KG-M09');
end $$;
rollback to savepoint sc;

-- KG-M10 De outbox bevat geen titel of inhoud: alleen id's en tijden.
savepoint sc;
do $$ begin
  perform pg_temp.moet((select array_agg(column_name::text order by column_name) from information_schema.columns
                        where table_schema = 'private' and table_name = 'notification_outbox')
    = array['aangemaakt', 'actor_user_id', 'assignee_member_id', 'bundel', 'household_id', 'id', 'soort', 'task_id', 'verwerkt_op'],
    'KG-M10: de outbox heeft andere kolommen dan alleen id''s en tijden');
  perform pg_temp.moet(not exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'notification_outbox'
                                     and data_type in ('text', 'jsonb', 'json', 'character varying') and column_name <> 'soort'),
    'KG-M10: tekstkolom in de outbox');
  perform pg_temp.ok('KG-M10');
end $$;
rollback to savepoint sc;

-- KG-M11 'kort' bevat geen titel en geen naam, over alle soorten.
savepoint sc;
insert into public.account_preferences (user_id, prefs) select u.id, '{"meldingen.kanaal.vakanties": "push"}' from auth.users u
  on conflict (user_id) do update set prefs = public.account_preferences.prefs || excluded.prefs;
do $$ declare p text; soorten text[] := '{}'; begin
  for p in select x from pg_temp.alle_payloads(pg_temp.u('a002')) x
           union all select x from pg_temp.alle_payloads(pg_temp.u('a003')) x
           union all select x from pg_temp.alle_payloads(pg_temp.u('a001')) x loop
    perform pg_temp.moet((p::jsonb->>'body') !~* '(TITEL|Anna|Bert|Cas|Eva|Fien|Kind|Opa|Privé)', 'KG-M11: titel of naam in kort: ' || p);
    perform pg_temp.moet(char_length(p::jsonb->>'body') <= 200 and p::jsonb->>'title' = 'Thuisplanner', 'KG-M11: titel of lengte klopt niet: ' || p);
    soorten := soorten || split_part(p::jsonb->>'tag', ':', 1);
  end loop;
  perform pg_temp.moet(soorten @> array['s1', 's2', 's3', 's4', 's5'], 'KG-M11: niet alle soorten getoetst: ' || array_to_string(soorten, ','));
  perform pg_temp.ok('KG-M11');
end $$;
rollback to savepoint sc;

-- KG-M12 Een kind zonder account krijgt nooit een toestel, voorkeur of melding.
savepoint sc;
do $$ begin
  -- Dirk (a004) is nog geen lid van b001 en linked_at klopt: alleen de regel voor kinderen kan dit weigeren (check_violation).
  perform pg_temp.moet(pg_temp.fout(format('update public.household_members set user_id = %L, linked_at = now() where id = %L', pg_temp.u('a004'), pg_temp.u('c004'))) like '23514 %',
    'KG-M12: een kind kan een account krijgen');
  perform pg_temp.moet(not exists (select 1 from private.meldingen_kring(pg_temp.u('b001')) k
                                   join public.household_members m on m.user_id = k.user_id and m.household_id = pg_temp.u('b001') where m.kind = 'child'),
    'KG-M12: een kind staat in de kring van een afspraak');
  perform pg_temp.moet(not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00')) k
                                   join public.household_members m on m.user_id = k.user_id where m.kind = 'child'),
    'KG-M12: een kind krijgt een kandidaat');
  perform pg_temp.ok('KG-M12');
end $$;
rollback to savepoint sc;

-- KG-M13 Intrekken tussen claim en verzenden: geclaimd met 'details' voor een gedeelde afspraak; daarna privé gemaakt, het
-- lid gearchiveerd of het account uit het huishouden: meldingen_pak geeft niets, de rij is overgeslagen en de tekst leeg.
-- Ook bij een herhaling van een oude claim (de tekst was al opgebouwd).
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.inhoud": "details"}');
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
create function pg_temp.m13(p_geval text) returns text language plpgsql as $$
declare tok uuid := gen_random_uuid(); n int; s text; leeg boolean;
begin
  if p_geval = 'herhaling' then
    perform pg_temp.moet((select count(*) from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:00')) x
                          where x.payload->>'body' like '%TITEL-e001%') >= 1, 'KG-M13: voorbereiding: geen tekst met de titel');
  end if;
  if p_geval in ('privé', 'herhaling') then update public.events set visibility = 'private' where id = pg_temp.u('e001'); end if;
  if p_geval = 'gearchiveerd' then update public.household_members set status = 'archived', archived_at = now() where id = pg_temp.u('c002'); end if;
  if p_geval = 'account weg' then update public.household_members set user_id = null, linked_at = null where id = pg_temp.u('c002'); end if;
  select count(*) into n from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u('e001');
  select l.status, to_jsonb(l)::text !~ 'TITEL' into s, leeg from private.notification_log l where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u('e001');
  return n || ' ' || s || ' ' || leeg;
end $$;
savepoint g; select pg_temp.moet(pg_temp.m13('privé') = '0 overgeslagen true', 'KG-M13: privé gemaakt na de claim gaat toch weg'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m13('gearchiveerd') = '0 overgeslagen true', 'KG-M13: gearchiveerd na de claim gaat toch weg'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m13('account weg') = '0 overgeslagen true', 'KG-M13: account weg na de claim gaat toch weg'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m13('herhaling') = '0 overgeslagen true', 'KG-M13: herhaling van een oude claim gaat toch weg'); rollback to savepoint g;
select pg_temp.ok('KG-M13');
rollback to savepoint sc;

-- KG-M14 Ontvangers: een gedeelde afspraak met alleen een kind als deelnemer gaat naar alle volwassen accounts; een afspraak
-- met een kind en één ouder alleen naar die ouder.
savepoint sc;
do $$ begin
  perform pg_temp.moet((select array_agg(k.user_id order by k.user_id) from private.meldingen_kring(pg_temp.u('b001')) k where k.event_id = pg_temp.u('e002'))
    = array[pg_temp.u('a001'), pg_temp.u('a002'), pg_temp.u('a003'), pg_temp.u('a005'), pg_temp.u('a006')], 'KG-M14: alleen een kind: niet alle volwassenen');
  perform pg_temp.moet((select array_agg(k.user_id) from private.meldingen_kring(pg_temp.u('b001')) k where k.event_id = pg_temp.u('e003'))
    = array[pg_temp.u('a002')], 'KG-M14: kind + Bert: niet alleen Bert');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 10:30'), pg_temp.u('a001'), pg_temp.u('e002')) = 1
    and pg_temp.n(pg_temp.t('2027-03-10 11:30'), pg_temp.u('a001'), pg_temp.u('e003')) = 0
    and pg_temp.n(pg_temp.t('2027-03-10 11:30'), pg_temp.u('a002'), pg_temp.u('e003')) = 1, 'KG-M14: planner volgt de kring niet');
  perform pg_temp.ok('KG-M14');
end $$;
rollback to savepoint sc;

-- KG-M15 Een titel- of datumwijziging door een ander aan een taak van jou (met dezelfde verantwoordelijke meegestuurd)
-- geeft geen outboxrij; een echte wissel wel.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a001'));
update public.tasks set title = 'Nieuwe titel', due_date = '2027-03-11', assignee_member_id = pg_temp.u('c002') where id = pg_temp.u('f001');
update public.tasks set assignee_member_id = assignee_member_id where id = pg_temp.u('f002');
reset role;
do $$ begin
  perform pg_temp.moet((select count(*) from private.notification_outbox) = 0, 'KG-M15: wijziging zonder wissel geeft een outboxrij');
end $$;
set local role authenticated;
update public.tasks set assignee_member_id = pg_temp.u('c003') where id = pg_temp.u('f001');
reset role;
do $$ begin
  perform pg_temp.moet((select count(*) from private.notification_outbox where assignee_member_id = pg_temp.u('c003')) = 1, 'KG-M15: echte wissel geeft geen outboxrij');
  perform pg_temp.ok('KG-M15');
end $$;
rollback to savepoint sc;

-- =============================================================================================
-- Planner met een vaste klok (ontwerp §6.2–§6.4)
-- =============================================================================================

-- KG-M20 Reeksen: elke keer apart (dagelijks, wekelijks, maandelijks, jaarlijks), op het juiste moment.
savepoint sc;
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-10 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = pg_temp.t('2027-03-10 08:30'), 'KG-M20: dagelijks 10 maart');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-13 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = pg_temp.t('2027-03-13 08:30'), 'KG-M20: dagelijks 13 maart');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-17 17:30'), pg_temp.u('a002'), pg_temp.u('e010')) = pg_temp.t('2027-03-17 17:30'), 'KG-M20: wekelijks');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-16 17:30'), pg_temp.u('a002'), pg_temp.u('e010')) = 0, 'KG-M20: wekelijks op een andere dag');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-04-10 07:00'), pg_temp.u('a002'), pg_temp.u('e011')) = pg_temp.t('2027-04-10 07:00'), 'KG-M20: maandelijks');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-12 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = pg_temp.t('2027-03-12 08:00'), 'KG-M20: jaarlijks');
  perform pg_temp.moet((select variant from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:30'), pg_temp.u('a002')) where item_id = pg_temp.u('e008') and voorkomen = '2027-03-10')
    = '2027-03-10T09:00#30', 'KG-M20: variant is niet het moment van de keer');
  perform pg_temp.ok('KG-M20');
end $$;
rollback to savepoint sc;

-- KG-M21 Eén keer overgeslagen (event_exceptions): geen herinnering. Reeks met einddatum: niets daarna.
savepoint sc;
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-11 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = 0, 'KG-M21: overgeslagen keer gaat af');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-20 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = 1, 'KG-M21: laatste keer ontbreekt');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-21 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = 0, 'KG-M21: na recurrence_until');
  perform pg_temp.ok('KG-M21');
end $$;
rollback to savepoint sc;

-- KG-M22 Losgemaakt en verplaatst: herinnering op het nieuwe moment, niet op het oude. Een afwijking "alleen deze keer" op
-- de oorspronkelijke datum van de reeks gaat mee naar de losgemaakte keer.
savepoint sc;
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-12 08:30'), pg_temp.u('a002'), pg_temp.u('e008')) = 0, 'KG-M22: oude moment van een losgemaakte keer');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-12 09:30'), pg_temp.u('a002'), pg_temp.u('e009')) = pg_temp.t('2027-03-12 09:30'), 'KG-M22: nieuw moment ontbreekt');
end $$;
insert into public.item_reminders (user_id, household_id, item_soort, event_id, voorkomen, stand, minuten)
  values (pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e008'), '2027-03-12', 'vooraf', 5);
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-12 09:55'), pg_temp.u('a002'), pg_temp.u('e009')) = pg_temp.t('2027-03-12 09:55'),
    'KG-M22: afwijking op de oorspronkelijke datum gaat niet mee');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-12 09:30'), pg_temp.u('a002'), pg_temp.u('e009')) = 0, 'KG-M22: standaard én afwijking');
  perform pg_temp.ok('KG-M22');
end $$;
rollback to savepoint sc;

-- KG-M23 Afspraak verplaatst: nieuwe variant, het oude moment vervalt vanzelf. Verwijderd: niets meer.
savepoint sc;
update public.events set start_time = '16:30', end_time = '17:00' where id = pg_temp.u('e001');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 0, 'KG-M23: oud moment na verplaatsen');
  perform pg_temp.moet((select variant from private.meldingen_te_versturen(pg_temp.t('2027-03-10 16:00'), pg_temp.u('a002')) where item_id = pg_temp.u('e001'))
    = '2027-03-10T16:30#30', 'KG-M23: nieuwe variant');
end $$;
update public.events set deleted_at = now() where id in (pg_temp.u('e001'), pg_temp.u('e010'));
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 16:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 0
    and pg_temp.n(pg_temp.t('2027-03-17 17:30'), pg_temp.u('a002'), pg_temp.u('e010')) = 0, 'KG-M23: verwijderde afspraak of reeks gaat af');
  perform pg_temp.ok('KG-M23');
end $$;
rollback to savepoint sc;

-- KG-M24 Gedeeld → privé: vanaf de volgende ronde alleen voor de eigenaar. Deelnemer weggehaald: die krijgt niets meer.
savepoint sc;
update public.events set visibility = 'private' where id = pg_temp.u('e003');
delete from public.event_participants where event_id = pg_temp.u('e012') and member_id = pg_temp.u('c002');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 11:30'), pg_temp.u('a002'), pg_temp.u('e003')) = 0, 'KG-M24: privé gemaakt, deelnemer krijgt nog');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 11:30'), pg_temp.u('a001'), pg_temp.u('e003')) = 1, 'KG-M24: eigenaar krijgt de privé-afspraak niet');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 16:30'), pg_temp.u('a002'), pg_temp.u('e012')) = 0, 'KG-M24: weggehaalde deelnemer krijgt nog');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 16:30'), pg_temp.u('a001'), pg_temp.u('e012')) = 1, 'KG-M24: overgebleven deelnemer krijgt niets');
  perform pg_temp.ok('KG-M24');
end $$;
rollback to savepoint sc;

-- KG-M25 Openstaande taken: alleen aan jou, met datum vandaag of eerder, niet af. 'uit' en een eigen moment vallen uit de
-- bundel; afgevinkt, verwijderd of aan een ander gegeven ook.
savepoint sc;
do $$ declare it uuid[]; begin
  select items into it from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002')) where soort = 's2' and variant = 'bundel' and voorkomen = '2027-03-10';
  perform pg_temp.moet(it = array[pg_temp.u('f002'), pg_temp.u('f001')], 'KG-M25: bundel verwacht {f002, f001}, kreeg ' || coalesce(it::text, 'niets'));
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-10 14:00'), pg_temp.u('a002'), pg_temp.u('f005'), 's2') = pg_temp.t('2027-03-10 14:00'), 'KG-M25: eigen moment ontbreekt');
end $$;
update public.tasks set done_on = '2027-03-09' where id = pg_temp.u('f002');
update public.tasks set deleted_at = now() where id = pg_temp.u('f001');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002'), null, 's2') = 0, 'KG-M25: lege bundel gaat af');
end $$;
update public.tasks set deleted_at = null where id = pg_temp.u('f001');
update public.tasks set assignee_member_id = pg_temp.u('c001') where id = pg_temp.u('f001');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002'), null, 's2') = 0, 'KG-M25: taak van een ander in de bundel');
  perform pg_temp.moet((select items from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a001')) where soort = 's2' and voorkomen = '2027-03-10')
    = array[pg_temp.u('f001')], 'KG-M25: nieuwe verantwoordelijke krijgt de taak niet');
  perform pg_temp.ok('KG-M25');
end $$;
rollback to savepoint sc;

-- KG-M26 Vakantie: op het gekozen aantal dagen vooraf; verschoven: het nieuwe moment; zonder datum of verwijderd: niets.
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.kanaal.vakanties": "push"}');
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-10 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = pg_temp.t('2027-03-10 19:00'), 'KG-M26: vakantie 1 dag vooraf 19:00');
end $$;
update public.trips set start_date = '2027-03-14' where id = pg_temp.u('7001');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = 0, 'KG-M26: oud moment na verschuiven');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-13 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = pg_temp.t('2027-03-13 19:00'), 'KG-M26: nieuw moment ontbreekt');
end $$;
update public.trips set start_date = null where id = pg_temp.u('7001');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-13 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = 0, 'KG-M26: vakantie zonder datum gaat af');
  perform pg_temp.ok('KG-M26');
end $$;
rollback to savepoint sc;

-- KG-M27 Huishouden van tijdzone gewisseld: alles rekent vanaf de volgende ronde in de nieuwe zone.
savepoint sc;
update public.households set timezone = 'Europe/London' where id = pg_temp.u('b001');
update private.push_devices set timezone = 'Europe/London' where id = pg_temp.u('d002');
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(timestamptz '2027-03-10 15:00+00', pg_temp.u('a002'), pg_temp.u('e001')) = timestamptz '2027-03-10 15:00+00',
    'KG-M27: afspraak niet in de nieuwe zone');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 0, 'KG-M27: oude zone geldt nog');
  perform pg_temp.ok('KG-M27');
end $$;
rollback to savepoint sc;

-- KG-M28 Zomer- en wintertijd (nachten van 28 maart en 31 oktober 2027). Anna, reeks e013 dagelijks 02:30, 30 min vooraf.
-- 28 maart: 02:30 bestaat niet en schuift naar 03:00 zomertijd (01:00 UTC). 31 oktober: 02:30 bestaat twee keer en gaat
-- precies één keer af. Anna heeft hier geen stille uren, zodat deze toets alleen de klok meet (A7 staat in KG-M31).
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a001'), '{"meldingen.stil": false}')
  on conflict (user_id) do update set prefs = public.account_preferences.prefs || '{"meldingen.stil": false}';
do $$ declare nu timestamptz; begin
  perform pg_temp.moet((select start_at from private.meldingen_te_versturen(timestamptz '2027-03-28 00:30+00', pg_temp.u('a001'))
                        where item_id = pg_temp.u('e013') and voorkomen = '2027-03-28') = timestamptz '2027-03-28 01:00+00',
    'KG-M28: 02:30 op 28 maart niet naar 03:00 zomertijd');
  perform pg_temp.moet(pg_temp.vuur(timestamptz '2027-03-27 01:00+00', pg_temp.u('a001'), pg_temp.u('e013')) = timestamptz '2027-03-27 01:00+00',
    'KG-M28: wintertijd vóór de wissel (02:00 lokaal = 01:00 UTC)');
  perform pg_temp.moet(pg_temp.vuur(timestamptz '2027-03-29 00:00+00', pg_temp.u('a001'), pg_temp.u('e013')) = timestamptz '2027-03-29 00:00+00',
    'KG-M28: zomertijd na de wissel (02:00 lokaal = 00:00 UTC)');
  -- Elke minuut een ronde, van 30 oktober 22:00 tot 31 oktober 03:00 UTC: één herinnering voor de keer van 31 oktober.
  nu := timestamptz '2027-10-30 22:00+00';
  while nu <= timestamptz '2027-10-31 03:00+00' loop
    perform private.meldingen_claimen(nu);
    nu := nu + interval '1 minute';
  end loop;
  -- Eén vast moment: 02:30 wintertijd (01:30 UTC), dus de herinnering om 01:00 UTC; geclaimd en daarna (niemand pakte hem)
  -- gemist, maar nooit twee keer.
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e013')
                        and voorkomen = '2027-10-31') = timestamptz '2027-10-31 01:00+00', 'KG-M28: 31 oktober niet op één vast moment');
  perform pg_temp.moet((select count(*) from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e013')
                        and voorkomen = '2027-10-31') = 1, 'KG-M28: 31 oktober meer dan één rij');
  perform pg_temp.ok('KG-M28');
end $$;
rollback to savepoint sc;

-- KG-M29 Stille uren over middernacht (standaard 21:30–07:00, in de zone van het toestel). "Aan jou gegeven" om 23:00
-- schuift naar 07:00 de volgende ochtend; een herinnering om 06:15 voor een afspraak van 07:15 schuift naar 07:00.
savepoint sc;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 23:00'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 23:02'));
select private.meldingen_claimen(pg_temp.t('2027-03-11 06:15'));
select private.meldingen_claimen(pg_temp.t('2027-03-11 07:00'));
do $$ begin
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3') = pg_temp.t('2027-03-11 07:00'),
    'KG-M29: aan jou gegeven om 23:00 niet naar 07:00 geschoven');
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e018'))
    = pg_temp.t('2027-03-11 07:00'), 'KG-M29: herinnering 06:15 niet naar 07:00 geschoven');
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 23:30')) x
                        join private.notification_log l on l.id = x.id where l.soort = 's3') = 0, 'KG-M29: aan jou gegeven gaat in de stille uren weg');
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-11 07:00')) x
                        join private.notification_log l on l.id = x.id where l.soort = 's3') = 1, 'KG-M29: aan jou gegeven gaat om 07:00 niet weg');
  perform pg_temp.ok('KG-M29');
end $$;
rollback to savepoint sc;

-- KG-M30 Een toestel in een andere zone (Eva, New York, UTC−5): de afspraak rekent in de zone van het huishouden, de stille
-- uren in die van het toestel. e016 om 13:30 Amsterdam (07:30 in New York), 120 min vooraf = 11:30 Amsterdam = 05:30 in
-- New York (stil) → 07:00 New York = 13:00 Amsterdam. Anna (Amsterdam) krijgt dezelfde afspraak gewoon om 13:00 (30 min).
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 11:30'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 13:00'));
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-10 11:30'), pg_temp.u('a005'), pg_temp.u('e016')) = pg_temp.t('2027-03-10 11:30'),
    'KG-M30: planner rekent niet in de zone van het huishouden');
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a005') and item_id = pg_temp.u('e016'))
    = pg_temp.t('2027-03-10 13:00'), 'KG-M30: stille uren niet in de zone van het toestel');
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e016'))
    = pg_temp.t('2027-03-10 13:00'), 'KG-M30: Anna niet om 13:00');
  perform pg_temp.ok('KG-M30');
end $$;
rollback to savepoint sc;

-- KG-M31 A7: een herinnering voor een afspraak die zelf in de stille uren begint, gaat op haar eigen moment (e017 om 23:30,
-- Anna, 30 min vooraf: om 23:00). Ook in de zone van het toestel: e002 om 11:00 Amsterdam is 05:00 in New York (Eva, 120 min
-- vooraf: 09:00 Amsterdam = 03:00 in New York) en gaat om 09:00.
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 23:00'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 09:00'));
do $$ begin
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a001'), pg_temp.u('e017')) = 'geclaimd'
    and (select fire_at from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e017')) = pg_temp.t('2027-03-10 23:00'),
    'KG-M31: A7: herinnering niet op haar eigen moment');
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a005') and item_id = pg_temp.u('e002'))
    = pg_temp.t('2027-03-10 09:00'), 'KG-M31: A7 in de zone van het toestel');
  perform pg_temp.ok('KG-M31');
end $$;
rollback to savepoint sc;

-- KG-M32 Vensters en geldig_tot voor een afspraak met tijd (§6.2): 0, 5 en 10 minuten vooraf (e020/e021/e022 om 16:00,
-- Bert), met de ronde precies op, 1 minuut na en 3 minuten na de start. geldig_tot = het vroegste van fire_at + 10 min en
-- de start + 2 min. Verwacht (status, geldig_tot):
--    0 min: op de start geclaimd 16:02; +1 geclaimd 16:02; +3 gemist
--    5 min: op de start geclaimd 16:02; +1 geclaimd 16:02; +3 gemist
--   10 min: op de start niets (venster 15:50–16:00 voorbij); +1 en +3 niets. Wel geclaimd om 15:50 en 15:59, geldig 16:00.
create function pg_temp.m32(p_item text, p_nu text) returns text language plpgsql as $$
declare s text; g timestamptz;
begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 ' || p_nu));
  select l.status, l.geldig_tot into s, g from private.notification_log l where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u(p_item);
  return coalesce(s, 'niets') || coalesce(' ' || to_char(g at time zone 'Europe/Amsterdam', 'HH24:MI'), '');
end $$;
savepoint sc;
create temp table m32 (item text, nu text, verwacht text);
insert into m32 values
  ('e020', '16:00', 'geclaimd 16:02'), ('e020', '16:01', 'geclaimd 16:02'), ('e020', '16:03', 'gemist 16:02'),
  ('e021', '16:00', 'geclaimd 16:02'), ('e021', '16:01', 'geclaimd 16:02'), ('e021', '16:03', 'gemist 16:02'),
  ('e022', '16:00', 'niets'), ('e022', '16:01', 'niets'), ('e022', '16:03', 'niets'),
  ('e022', '15:50', 'geclaimd 16:00'), ('e022', '15:59', 'geclaimd 16:00'), ('e022', '15:49', 'geclaimd 16:00'),
  ('e021', '15:55', 'geclaimd 16:02'), ('e020', '15:59', 'geclaimd 16:02'), ('e020', '15:58', 'niets'), ('e021', '15:44', 'niets');
do $$ declare r record; uit text; begin
  for r in select * from m32 loop
    begin
      uit := pg_temp.m32(r.item, r.nu);
      if uit is distinct from r.verwacht then
        raise exception 'KG-M32: % vooraf, ronde om %: verwacht "%", kreeg "%"', r.item, r.nu, r.verwacht, uit;
      end if;
      raise exception 'terugzetten';
    exception when raise_exception then
      if sqlerrm <> 'terugzetten' then raise; end if;
    end;
  end loop;
  -- Een ronde om 16:01 nadat 15:55 al claimde: niets dubbel, en de pak geeft TTL = de resterende geldigheid (60 s).
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:55'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:01'));
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), pg_temp.u('e021')) = 1, 'KG-M32: dubbele rij na een tweede ronde');
  perform pg_temp.moet((select x.ttl_s from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 16:01')) x
                        join private.notification_log l on l.id = x.id where l.item_id = pg_temp.u('e021')) = 60, 'KG-M32: TTL is niet geldig_tot − nu');
  perform pg_temp.ok('KG-M32');
end $$;
rollback to savepoint sc;

-- KG-M33 Het venster van 60 minuten (dagmomenten en bundels): de bundel van 08:00 gaat tot 08:59 nog, om 09:00 niet meer.
-- Gemist is gemist: wat niet is uitgegeven vóór geldig_tot, wordt 'gemist' en gaat nooit meer weg.
savepoint sc;
do $$ begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 08:40'));
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), null, 's2') = 'geclaimd', 'KG-M33: bundel om 08:40 niet geclaimd');
end $$;
rollback to savepoint sc;
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 08:59'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 09:00'));
do $$ begin
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), null, 's2') = 'gemist', 'KG-M33: geclaimd om 08:59 en niet uitgegeven is om 09:00 niet gemist');
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 09:00')) x
                        join private.notification_log l on l.id = x.id where l.soort = 's2') = 0, 'KG-M33: gemist gaat alsnog weg');
end $$;
rollback to savepoint sc;
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 09:00'));
do $$ begin
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), null, 's2') is null, 'KG-M33: eerste ronde om 09:00 claimt de bundel van 08:00 nog');
  perform pg_temp.ok('KG-M33');
end $$;
rollback to savepoint sc;

-- KG-M34 Geen overlap tussen soorten: een jaarlijkse dag alleen als S4, nooit in de bundel hele dag (S1); hele dag "avond"
-- (Cas, 20:00 de avond ervoor); S4 een week vooraf (Cas).
savepoint sc;
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-12 08:00'), pg_temp.u('a002')) k
                                   where k.soort = 's1' and pg_temp.u('e007') = any (coalesce(k.items, '{}') || k.item_id)), 'KG-M34: jaarlijkse dag ook als S1');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-12 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = 1, 'KG-M34: jaarlijkse dag niet als S4');
  perform pg_temp.moet((select fire_at from private.meldingen_te_versturen(pg_temp.t('2027-03-09 20:00'), pg_temp.u('a003')) where soort = 's1' and variant = 'heledag' and voorkomen = '2027-03-10')
    = pg_temp.t('2027-03-09 20:00'), 'KG-M34: hele dag "avond" niet om 20:00 de avond ervoor');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-05 08:00'), pg_temp.u('a003'), pg_temp.u('e007'), 's4') = pg_temp.t('2027-03-05 08:00'), 'KG-M34: S4 een week vooraf');
  perform pg_temp.ok('KG-M34');
end $$;
rollback to savepoint sc;

-- KG-M35 Voorkeuren: een soort uit = geen kandidaat (behalve een eigen afwijking); meldingen.aan = false = niets; zonder
-- toestel niets; de noodschakelaar, soorten_aan en alleen_accounts in meldingen_config.
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.kanaal.agenda": "uit", "meldingen.kanaal.taken": "uit"}');
do $$ begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 0, 'KG-M35: afspraken uit, toch een kandidaat');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002'), null, 's2') = 0, 'KG-M35: taken uit, toch een bundel');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:55'), pg_temp.u('a002'), pg_temp.u('e021')) = 1, 'KG-M35: eigen afwijking geldt niet als de soort uit staat');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 14:00'), pg_temp.u('a002'), pg_temp.u('f005')) = 1, 'KG-M35: eigen moment geldt niet als taken uit staan');
end $$;
update public.account_preferences set prefs = '{"meldingen.aan": false}' where user_id = pg_temp.u('a002');
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-10 15:55'), pg_temp.u('a002'))), 'KG-M35: meldingen.aan = false');
  perform pg_temp.moet(not exists (select 1 from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a006'))), 'KG-M35: zonder toestel een kandidaat');
end $$;
update private.meldingen_config set actief = false;
do $$ begin
  perform pg_temp.moet(private.meldingen_claimen(pg_temp.t('2027-03-10 08:00')) = 0 and not exists (select 1 from private.notification_log), 'KG-M35: noodschakelaar');
end $$;
update private.meldingen_config set actief = true, soorten_aan = array['s1'], alleen_accounts = array[pg_temp.u('a001')], iedereen = false;
select private.meldingen_claimen(pg_temp.t('2027-03-10 08:00'));
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.notification_log where soort <> 's1' or user_id <> pg_temp.u('a001')), 'KG-M35: soorten_aan of alleen_accounts genegeerd');
  perform pg_temp.moet(exists (select 1 from private.notification_log where user_id = pg_temp.u('a001') and item_id = pg_temp.u('e001')), 'KG-M35: Anna krijgt niets');
  -- Na de claim een soort uit: meldingen_pak geeft niets meer.
  update private.meldingen_config set soorten_aan = array['s2'];
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 15:00'))) = 0, 'KG-M35: soort uit na de claim gaat toch weg');
  perform pg_temp.ok('KG-M35');
end $$;
rollback to savepoint sc;

-- =============================================================================================
-- Idempotentie, pakken, uitkomsten (ontwerp §6.1, contract §4)
-- =============================================================================================

-- KG-M40 Rondes op hetzelfde moment (en kort na elkaar) claimen nooit dubbel. De echte race met twee verbindingen en 1000
-- herhalingen staat in integratie/meldingen.test.mjs.
savepoint sc;
do $$ declare eerste int; n int; i int; begin
  eerste := private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.moet(eerste > 0, 'KG-M40: eerste ronde claimt niets');
  for i in 1..20 loop
    n := private.meldingen_claimen(pg_temp.t('2027-03-10 15:00') + make_interval(secs => i * 3));
    perform pg_temp.moet(n = 0, 'KG-M40: herhaalde ronde ' || i || ' claimt opnieuw (' || n || ')');
  end loop;
  perform pg_temp.moet(not exists (select 1 from private.notification_log group by device_id, soort, item_id, voorkomen, variant having count(*) > 1),
    'KG-M40: dubbele sleutel');
  perform pg_temp.ok('KG-M40');
end $$;
rollback to savepoint sc;

-- KG-M41 Crash na de claim: wat is uitgegeven maar zonder uitkomst bleef, gaat na de claimtermijn hoogstens één keer
-- opnieuw weg; daarna is het 'onzeker' en gaat het niet meer weg.
savepoint sc;
do $$ declare id1 uuid; n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 08:00'));
  select x.id into id1 from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's2' and l.item_id is null;
  perform pg_temp.moet(id1 is not null, 'KG-M41: eerste uitgifte ontbreekt');
  -- crash; na de claimtermijn (2 min) een nieuwe ronde: één keer opnieuw.
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:03')) x where x.id = id1;
  perform pg_temp.moet(n = 1, 'KG-M41: geen herhaling na een crash');
  -- weer een crash: daarna niet meer.
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:06')) x where x.id = id1;
  perform pg_temp.moet(n = 0, 'KG-M41: meer dan één herhaling');
  perform pg_temp.moet((select status || pogingen from private.notification_log where id = id1) = 'onzeker2', 'KG-M41: niet onzeker na twee uitgiftes');
  perform pg_temp.ok('KG-M41');
end $$;
rollback to savepoint sc;

-- KG-M42 Een gewijzigde afspraak na verzending: precies één nieuwe melding, met dezelfde tag.
savepoint sc;
do $$ declare tok uuid := gen_random_uuid(); r record; tag1 text; tag2 text; nu timestamptz; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  for r in select x.* from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:00')) x loop
    perform private.meldingen_klaar(r.id, tok, 'verzonden', '201');
    if (select item_id = pg_temp.u('e001') and user_id = pg_temp.u('a002') from private.notification_log where id = r.id) then tag1 := r.payload->>'tag'; end if;
  end loop;
  update public.events set start_time = '16:00', end_time = '17:00' where id = pg_temp.u('e001');
  nu := pg_temp.t('2027-03-10 15:01');
  while nu <= pg_temp.t('2027-03-10 16:10') loop
    perform private.meldingen_claimen(nu);
    for r in select x.* from private.meldingen_pak_op(gen_random_uuid(), 200, nu) x loop
      if (select item_id = pg_temp.u('e001') and user_id = pg_temp.u('a002') from private.notification_log where id = r.id) then tag2 := r.payload->>'tag'; end if;
    end loop;
    nu := nu + interval '1 minute';
  end loop;
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), pg_temp.u('e001')) = 2, 'KG-M42: niet precies één nieuwe melding');
  perform pg_temp.moet(tag1 is not null and tag1 = tag2 and tag1 = 's1:' || pg_temp.u('e001') || ':2027-03-10:30', 'KG-M42: tag verschilt: ' || coalesce(tag1, '-') || ' / ' || coalesce(tag2, '-'));
  perform pg_temp.ok('KG-M42');
end $$;
rollback to savepoint sc;

-- KG-M43 Pakken, uitkomst en teruggeven (contract §4).
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
do $$ declare t1 uuid := gen_random_uuid(); t2 uuid := gen_random_uuid(); a uuid[]; b uuid[]; r record; id1 uuid; n int; begin
  -- Alleen de service-rol.
  perform pg_temp.moet(has_function_privilege('service_role', 'public.meldingen_pak(uuid, integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.meldingen_pak(uuid, integer)', 'execute')
    and not has_function_privilege('anon', 'public.meldingen_klaar(uuid, uuid, text, text)', 'execute')
    and not has_function_privilege('authenticated', 'private.meldingen_pak_op(uuid, integer, timestamptz)', 'execute')
    and not has_function_privilege('service_role', 'private.meldingen_pak_op(uuid, integer, timestamptz)', 'execute'), 'KG-M43: rechten op pak/klaar');
  -- Een portie van 2; dezelfde token opnieuw = dezelfde rijen (herhaling); een andere token pakt andere rijen.
  select array_agg(x.id order by x.id) into a from private.meldingen_pak_op(t1, 2, pg_temp.t('2027-03-10 15:00')) x;
  select array_agg(x.id order by x.id) into b from private.meldingen_pak_op(t1, 2, pg_temp.t('2027-03-10 15:00')) x;
  perform pg_temp.moet(cardinality(a) = 2 and a = b, 'KG-M43: herhaling met dezelfde token geeft andere rijen');
  perform pg_temp.moet((select max(pogingen) from private.notification_log where id = any (a)) = 1, 'KG-M43: herhaling telt als poging');
  select array_agg(x.id) into b from private.meldingen_pak_op(t2, 200, pg_temp.t('2027-03-10 15:00')) x;
  perform pg_temp.moet(not (a && b), 'KG-M43: twee tokens pakken dezelfde rij');
  -- Uitvoer: TTL ≤ 900, urgentie high voor een afspraak met tijd, payload < 1 kB.
  for r in select x.*, l.soort from private.meldingen_pak_op(t2, 200, pg_temp.t('2027-03-10 15:00')) x join private.notification_log l on l.id = x.id loop
    perform pg_temp.moet(r.ttl_s between 1 and 900 and r.urgentie = 'high' and octet_length(r.payload::text) < 1024
      and r.endpoint like 'https://fcm.googleapis.com/%' and r.p256dh is not null and r.auth is not null, 'KG-M43: uitvoer van pak klopt niet');
  end loop;
  -- klaar: verzonden; dezelfde uitkomst nog eens = true; een andere token = false.
  id1 := a[1];
  perform pg_temp.moet(private.meldingen_klaar(id1, t1, 'verzonden', '201'), 'KG-M43: klaar verzonden');
  perform pg_temp.moet(private.meldingen_klaar(id1, t1, 'verzonden', '201'), 'KG-M43: klaar niet idempotent');
  perform pg_temp.moet(not private.meldingen_klaar(id1, t2, 'verzonden', '201'), 'KG-M43: klaar met een vreemde token');
  perform pg_temp.moet((select status = 'verzonden' and afgerond_op is not null from private.notification_log where id = id1), 'KG-M43: verzonden niet vastgelegd');
  perform pg_temp.moet(pg_temp.faalt(format('select private.meldingen_klaar(%L, %L, ''raar'', null)', id1, t1)), 'KG-M43: onbekende uitkomst');
  -- los: geeft de rest terug, telt niet als poging.
  n := private.meldingen_los(t1, null);
  perform pg_temp.moet(n = 1 and (select claim_token is null and pogingen = 0 from private.notification_log where id = a[2]), 'KG-M43: los');
  -- opnieuw: terug in de rij; na 3 pogingen mislukt; voorbij geldig_tot gemist.
  select x.id into id1 from private.meldingen_pak_op(t1, 1, pg_temp.t('2027-03-10 15:00')) x;
  perform private.meldingen_klaar(id1, t1, 'opnieuw', '503');
  perform pg_temp.moet((select status = 'geclaimd' and claim_token is null and fout = '503' from private.notification_log where id = id1), 'KG-M43: opnieuw niet terug');
  update private.notification_log set pogingen = 3, claim_token = t1, claim_tot = now() + interval '1 minute' where id = id1;
  perform private.meldingen_klaar(id1, t1, 'opnieuw', '429');
  perform pg_temp.moet((select status from private.notification_log where id = id1) = 'mislukt', 'KG-M43: na 3 pogingen niet mislukt');
  -- verlopen: het toestel is weg; geweigerd: failures + 1, na 5 keer uit.
  insert into private.notification_log (user_id, device_id, household_id, soort, voorkomen, variant, fire_at, geldig_tot, claim_token, claim_tot, pogingen)
    values (pg_temp.u('a003'), pg_temp.u('d003'), pg_temp.u('b001'), 's2', '2027-03-10', 'bundel', now(), now() + interval '1 hour', t1,
            now() + interval '1 minute', 1)
    returning id into id1;
  perform private.meldingen_klaar(id1, t1, 'verlopen', '410');
  perform pg_temp.moet(not exists (select 1 from private.push_devices where id = pg_temp.u('d003')), 'KG-M43: 410 verwijdert het toestel niet');
  update private.push_devices set failures = 4 where id = pg_temp.u('d005');
  insert into private.notification_log (user_id, device_id, household_id, soort, voorkomen, variant, fire_at, geldig_tot, claim_token, claim_tot, pogingen)
    values (pg_temp.u('a005'), pg_temp.u('d005'), pg_temp.u('b001'), 's2', '2027-03-10', 'bundel', now(), now() + interval '1 hour', t1,
            now() + interval '1 minute', 1)
    returning id into id1;
  perform private.meldingen_klaar(id1, t1, 'geweigerd', '403');
  perform pg_temp.moet((select not enabled and failures = 5 from private.push_devices where id = pg_temp.u('d005')), 'KG-M43: 5 keer geweigerd zet het toestel niet uit');
  -- Een code is nooit tekst van de dienst.
  perform pg_temp.moet(pg_temp.faalt(format('update private.notification_log set fout = ''Not found: endpoint gone'' where id = %L', id1)), 'KG-M43: vrije tekst als fout');
  perform pg_temp.ok('KG-M43');
end $$;
rollback to savepoint sc;

-- =============================================================================================
-- Een oude app, de RPC's en het opruimen
-- =============================================================================================

-- KG-M44 Een oude app blijft werken: taken schrijven zoals altijd (ook met het veld assignee_member_id bij elke
-- bewerking), afspraken via save_event, voorkeuren via set_preference/reset_preferences('weergave'); niets daarvan faalt en
-- een oude reset laat de meldingensleutels staan.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare v int; begin
  perform pg_temp.moet(pg_temp.fout(format($q$ insert into public.tasks (household_id, title, due_date, assignee_member_id) values (%L, 'Oude app', '2027-03-12', %L) $q$,
    pg_temp.u('b001'), pg_temp.u('c001'))) = 'geen fout', 'KG-M44: taak schrijven faalt');
  -- Zoals naarTaakVelden: titel, datum en verantwoordelijke bij elke bewerking (ongewijzigd meegestuurd).
  perform pg_temp.moet(pg_temp.fout(format($q$ update public.tasks set title = 'Oud', due_date = '2027-03-10', assignee_member_id = %L, trip_id = null where id = %L $q$,
    pg_temp.u('c002'), pg_temp.u('f001'))) = 'geen fout', 'KG-M44: taak bewerken faalt');
  perform pg_temp.moet(pg_temp.fout(format($q$ update public.tasks set done_on = '2027-03-10', done_by_member_id = %L where id = %L $q$,
    pg_temp.u('c002'), pg_temp.u('f002'))) = 'geen fout', 'KG-M44: taak afvinken faalt');
  v := public.save_event(pg_temp.u('b001'), gen_random_uuid(), null, '2027-03-12', '10:00', null, null, 'household', 'Oude afspraak', null, null, null,
    array[pg_temp.u('c002')], null, null);
  perform pg_temp.moet(v = 1, 'KG-M44: save_event faalt');
  perform public.set_preference('meldingen.inhoud', '"details"');
  perform pg_temp.moet(pg_temp.fout('select public.set_preference(''startscherm'', ''"agenda"'')') = 'geen fout', 'KG-M44: oude voorkeur geweigerd');
  perform public.reset_preferences('weergave');
  perform pg_temp.moet((select prefs from public.account_preferences) = '{"meldingen.inhoud": "details"}', 'KG-M44: weergave-reset raakt de meldingen');
  perform public.reset_preferences('meldingen');
  perform pg_temp.moet((select prefs from public.account_preferences) = '{}', 'KG-M44: reset meldingen laat sleutels staan');
  perform pg_temp.moet(pg_temp.fout('select public.reset_preferences(''alles'')') like '22023 %', 'KG-M44: onbekende scope');
  perform pg_temp.ok('KG-M44');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M45 Voorkeurssleutels (contract §2): geldige waarden ja, alles daarbuiten 22023.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare r record; begin
  for r in select * from (values
    ('meldingen.aan', 'true', true), ('meldingen.aan', '"ja"', false),
    ('meldingen.kanaal.agenda', '"push"', true), ('meldingen.kanaal.taken', '"app"', true), ('meldingen.kanaal.boodschappen', '"overzicht"', true),
    ('meldingen.kanaal.verjaardagen', '"uit"', true), ('meldingen.kanaal.vakanties', '"push"', true), ('meldingen.kanaal.spullen', '"app"', true),
    ('meldingen.kanaal.gezin', '"push"', true), ('meldingen.kanaal.agenda', '"volg"', false), ('meldingen.kanaal.agenda', 'true', false),
    ('meldingen.kanaal.agenda', '"mail"', false), ('meldingen.kanaal.onbekend', '"push"', false),
    ('meldingen.gebeurtenis.agenda.herinnering', '"volg"', true), ('meldingen.gebeurtenis.agenda.nieuw', '"push"', true),
    ('meldingen.gebeurtenis.agenda.gewijzigd', '"app"', true), ('meldingen.gebeurtenis.agenda.geannuleerd', '"uit"', true),
    ('meldingen.gebeurtenis.taken.toegewezen', '"push"', true), ('meldingen.gebeurtenis.taken.deadline', '"overzicht"', true),
    ('meldingen.gebeurtenis.taken.verlopen', '"uit"', true), ('meldingen.gebeurtenis.taken.afgerond', '"volg"', true),
    ('meldingen.gebeurtenis.taken.afgerond', 'null', false), ('meldingen.gebeurtenis.taken.onbekend', '"push"', false),
    ('meldingen.agenda.vooraf', '[0]', true), ('meldingen.agenda.vooraf', '[1440, 60, 30, 10, 5]', true),
    ('meldingen.agenda.vooraf', '[0, 5, 10, 15, 30, 60]', false), ('meldingen.agenda.vooraf', '[]', false), ('meldingen.agenda.vooraf', '[30, 30]', false),
    ('meldingen.agenda.vooraf', '[20]', false), ('meldingen.agenda.vooraf', '30', false), ('meldingen.agenda.vooraf', '["30"]', false),
    ('meldingen.agenda.vooraf', '[[30]]', false), ('meldingen.agenda.vooraf', '[null]', false), ('meldingen.agenda.vooraf', '{"0": 30}', false),
    ('meldingen.agenda.heledag', '"avond"', true), ('meldingen.agenda.heledag', '"nacht"', false),
    ('meldingen.agenda.heledag.tijd', '"06:00"', true), ('meldingen.agenda.heledag.tijd', '"22:00"', true),
    ('meldingen.agenda.heledag.tijd', '"12:00"', false), ('meldingen.agenda.heledag.tijd', '"08:10"', false),
    ('meldingen.taken.tijd', '"21:00"', true), ('meldingen.taken.tijd', '"21:15"', false), ('meldingen.taken.tijd', '"05:45"', false),
    ('meldingen.verjaardagen.vooraf', '[7, 1, 0]', true), ('meldingen.verjaardagen.vooraf', '[3]', false), ('meldingen.verjaardagen.tijd', '"08:00"', true),
    ('meldingen.vakanties.vooraf', '[3]', true), ('meldingen.vakanties.vooraf', '[0]', false), ('meldingen.vakanties.tijd', '"19:00"', true),
    ('meldingen.stil', 'false', true), ('meldingen.stil.van', '"23:45"', true),
    ('meldingen.stil.van', '"24:00"', false), ('meldingen.stil.tot', '"00:00"', true), ('meldingen.stil.tot', '"7:00"', false),
    ('meldingen.pauze.van', '0', true), ('meldingen.pauze.tot', '1804665600', true), ('meldingen.pauze.tot', '1.5', false),
    ('meldingen.pauze.tot', '-1', false), ('meldingen.pauze.tot', '"morgen"', false), ('meldingen.pauze.tot', '99999999999', false),
    ('meldingen.inhoud', '"kort"', true), ('meldingen.inhoud', '"alles"', false), ('meldingen.onbekend', 'true', false),
    -- De sleutels van het eerdere, nooit online gezette model bestaan niet meer.
    ('meldingen.afspraken', 'true', false), ('meldingen.jaarlijks', 'true', false)) v(k, w, goed) loop
    if r.goed then
      perform pg_temp.moet(pg_temp.fout(format('select public.set_preference(%L, %L::jsonb)', r.k, r.w)) = 'geen fout', 'KG-M45: geweigerd: ' || r.k || ' = ' || r.w);
    else
      perform pg_temp.moet(pg_temp.fout(format('select public.set_preference(%L, %L::jsonb)', r.k, r.w)) like '22023 %', 'KG-M45: geaccepteerd: ' || r.k || ' = ' || r.w);
    end if;
  end loop;
  perform pg_temp.ok('KG-M45');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M46 Toestellen (contract §3): alleen toegelaten endpoints, labels en tijdzones; de hash zoals de app hem rekent;
-- overzetten naar een ander account; hoogstens 10 per account; touch; uitzetten; afmelden; proefmelding 1 per minuut.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a006'));   -- Fien, nog zonder toestel
do $$ declare r record; ep text; h text; i int; begin
  foreach ep in array array['http://fcm.googleapis.com/fcm/send/x', 'https://evil.example.com/push', 'https://fcm.googleapis.com.evil.com/x',
                            'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://' || repeat('a', 990) || '.push.apple.com/x',
                            'https://web.push.apple.com/x y'] loop
    perform pg_temp.moet(pg_temp.fout(format('select public.register_push_device(%L, %L, %L, ''iPhone'', ''Europe/Amsterdam'')', ep, repeat('C', 87), repeat('D', 22)))
      like '22023 %', 'KG-M46: endpoint geaccepteerd: ' || left(ep, 60));
  end loop;
  perform pg_temp.moet(pg_temp.fout(format('select public.register_push_device(%L, %L, %L, ''Nokia'', ''Europe/Amsterdam'')', 'https://web.push.apple.com/abc', repeat('C', 87), repeat('D', 22)))
    like '22023 %', 'KG-M46: onbekend label');
  perform pg_temp.moet(pg_temp.fout(format('select public.register_push_device(%L, %L, %L, ''iPhone'', ''Mars/Olympus'')', 'https://web.push.apple.com/abc', repeat('C', 87), repeat('D', 22)))
    like '22023 %', 'KG-M46: onbekende tijdzone');
  foreach ep in array array['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc',
                            'https://wns2-db5p.notify.windows.com/w/?token=abc'] loop
    select * into r from public.register_push_device(ep, repeat('C', 87), repeat('D', 22), 'Computer', 'Europe/Amsterdam');
    perform pg_temp.moet(r.endpoint_hash = encode(sha256(convert_to(ep, 'UTF8')), 'hex'), 'KG-M46: hash wijkt af voor ' || ep);
  end loop;
  h := encode(sha256(convert_to('https://web.push.apple.com/abc', 'UTF8')), 'hex');
  perform pg_temp.moet(public.touch_push_device(h, 'Europe/Lisbon') and not public.touch_push_device(repeat('0', 64), 'Europe/Lisbon'), 'KG-M46: touch');
  perform pg_temp.moet((select count(*) from public.my_push_devices(h) where is_dit_toestel) = 1, 'KG-M46: is_dit_toestel');
  -- Proefmelding: één per minuut.
  perform public.stuur_proefmelding(h);
  perform pg_temp.moet(pg_temp.fout(format('select public.stuur_proefmelding(%L)', h)) like 'TPM01 %', 'KG-M46: tweede proefmelding binnen een minuut');
  perform pg_temp.moet(pg_temp.fout(format('select public.stuur_proefmelding(%L)', repeat('0', 64))) like '22023 %', 'KG-M46: proef op een onbekend toestel');
end $$;
-- De proefmelding wordt uitgegeven (vóór de lus hieronder: in één transactie hebben alle toestellen dezelfde tijd, en dan
-- is niet vast welk toestel als oudste wegvalt).
reset role;
do $$ begin
  perform pg_temp.moet((select count(*) from private.notification_log where soort = 'proef' and user_id = pg_temp.u('a006') and status = 'geclaimd') = 1,
    'KG-M46: proefmelding niet in de rij');
  perform pg_temp.moet((select x.payload->>'url' from private.meldingen_pak_op(gen_random_uuid(), 200, now()) x join private.notification_log l on l.id = x.id
                        where l.soort = 'proef') = '#/instellingen/meldingen', 'KG-M46: proefmelding wordt niet uitgegeven');
end $$;
set local role authenticated;
select pg_temp.als(pg_temp.u('a006'));
do $$ declare i int; begin
  -- Hoogstens 10: het oudste valt weg.
  for i in 1..10 loop
    perform public.register_push_device('https://fcm.googleapis.com/fcm/send/veel-' || i, repeat('C', 87), repeat('D', 22), 'Android', 'Europe/Amsterdam');
  end loop;
  perform pg_temp.moet((select count(*) from public.my_push_devices(null)) = 10, 'KG-M46: meer dan 10 toestellen');
end $$;
-- Overzetten: Bert registreert het endpoint van het toestel van Anna (zelfde browser, ander account).
select pg_temp.als(pg_temp.u('a002'));
select public.register_push_device('https://fcm.googleapis.com/fcm/send/toestel-d001', repeat('E', 87), repeat('F', 22), 'Android', 'Europe/Amsterdam');
reset role;
do $$ begin
  perform pg_temp.moet((select user_id from private.push_devices where endpoint = 'https://fcm.googleapis.com/fcm/send/toestel-d001') = pg_temp.u('a002'),
    'KG-M46: endpoint niet overgezet');
end $$;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare d uuid; begin
  select id into d from public.my_push_devices(null) order by id limit 1;
  perform public.set_push_device_enabled(d, false);
  perform pg_temp.moet((select not enabled from public.my_push_devices(null) where id = d), 'KG-M46: uitzetten');
  perform public.unregister_push_device(d);
  perform public.unregister_push_device(gen_random_uuid());   -- onbekend: geen fout
  perform pg_temp.moet(not exists (select 1 from public.my_push_devices(null) where id = d), 'KG-M46: afmelden');
  perform pg_temp.moet((select actief and soorten = array['s1', 's2', 's3', 's4', 's5'] from public.meldingen_beschikbaar()), 'KG-M46: beschikbaar');
  perform pg_temp.ok('KG-M46');
end $$;
reset role;
update private.meldingen_config set alleen_accounts = array[pg_temp.u('a001')], iedereen = false;
set local role authenticated;
do $$ begin
  perform pg_temp.moet((select not actief and soorten = '{}' from public.meldingen_beschikbaar()), 'KG-M46: beschikbaar buiten alleen_accounts');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M47 Afwijken per item (contract §3): vooraf alleen bij een afspraak met tijd; een taak zonder datum alleen met een
-- datum; een onbekende keer van een reeks; waarden buiten de lijst; hoogstens 200 (TPM03); wissen; lezen.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare i int; begin
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 30, null, null)', pg_temp.u('e006'))) like '22023 %', 'KG-M47: vooraf bij hele dag');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''vooraf'', 20, null, null)', pg_temp.u('e001'))) like '22023 %', 'KG-M47: 20 minuten');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''task'', %L, null, ''moment'', null, 0::smallint, ''09:00'')', pg_temp.u('f003'))) like '22023 %', 'KG-M47: taak zonder datum zonder datum');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''task'', %L, ''2027-03-12'', ''moment'', null, 0::smallint, ''09:10'')', pg_temp.u('f003'))) like '22023 %', 'KG-M47: geen kwartier');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, ''2027-03-11'', ''uit'', null, null, null)', pg_temp.u('e008'))) like '22023 %', 'KG-M47: overgeslagen keer');
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''moment'', null, (-8)::smallint, ''19:00'')', pg_temp.u('e006'))) like '22023 %', 'KG-M47: 8 dagen eerder');
  perform public.set_item_reminder('task', pg_temp.u('f003'), '2027-03-12', 'moment', null, 0::smallint, '09:00');
  perform public.set_item_reminder('event', pg_temp.u('e008'), '2027-03-13', 'moment', null, (-1)::smallint, '19:00');
  perform public.set_item_reminder('event', pg_temp.u('e008'), null, 'uit', null, null, null);
  perform pg_temp.moet((select count(*) from public.my_item_reminders('event', pg_temp.u('e008'))) = 2, 'KG-M47: my_item_reminders');
  perform public.set_item_reminder('event', pg_temp.u('e008'), null, 'vooraf', 15, null, null);   -- bijwerken, geen tweede rij
  perform pg_temp.moet((select count(*) from public.my_item_reminders('event', pg_temp.u('e008'))) = 2, 'KG-M47: bijwerken maakt een tweede rij');
  perform public.set_item_reminder('event', pg_temp.u('e008'), '2027-03-15', 'uit', null, null, null);
  perform pg_temp.moet((select count(*) from public.my_item_reminders('event', pg_temp.u('e008'))) = 3, 'KG-M47: alleen deze keer');
  perform public.clear_item_reminder('event', pg_temp.u('e008'), '2027-03-15');
  perform pg_temp.moet((select count(*) from public.my_item_reminders('event', pg_temp.u('e008'))) = 2, 'KG-M47: wissen');
  perform pg_temp.moet(pg_temp.faalt(format('insert into public.item_reminders (user_id, household_id, item_soort, task_id, stand) values (%L, %L, ''task'', %L, ''uit'')',
    pg_temp.u('a002'), pg_temp.u('b001'), pg_temp.u('f001'))), 'KG-M47: direct schrijven');
  perform pg_temp.moet(pg_temp.faalt('select user_id from public.item_reminders'), 'KG-M47: user_id leesbaar');
end $$;
-- De planner gebruikt de taak zonder datum op de gekozen datum en het eigen moment de dag ervoor.
reset role;
do $$ begin
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-12 09:00'), pg_temp.u('a002'), pg_temp.u('f003'), 's2') = pg_temp.t('2027-03-12 09:00'), 'KG-M47: taak zonder datum op de gekozen datum');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-12 19:00'), pg_temp.u('a002'), pg_temp.u('e008')) = pg_temp.t('2027-03-12 19:00'), 'KG-M47: moment de dag ervoor');
  perform pg_temp.moet(pg_temp.vuur(pg_temp.t('2027-03-14 08:45'), pg_temp.u('a002'), pg_temp.u('e008')) = pg_temp.t('2027-03-14 08:45'), 'KG-M47: vooraf 15 voor elke keer');
end $$;
-- Hoogstens 200: aanvullen tot precies 200; een nieuwe faalt, een bestaande bijwerken mag.
insert into public.item_reminders (user_id, household_id, item_soort, event_id, voorkomen, stand)
  select pg_temp.u('a002'), pg_temp.u('b001'), 'event', pg_temp.u('e013'), date '2027-04-01' + i, 'uit'
  from generate_series(0, 199 - (select count(*)::int from public.item_reminders where user_id = pg_temp.u('a002'))) i;
select pg_temp.moet((select count(*) from public.item_reminders where user_id = pg_temp.u('a002')) = 200, 'KG-M47: voorbereiding: niet 200');
set local role authenticated;
do $$ begin
  perform pg_temp.moet(pg_temp.fout(format('select public.set_item_reminder(''event'', %L, null, ''uit'', null, null, null)', pg_temp.u('e001'))) like 'TPM03 %', 'KG-M47: meer dan 200');
  perform public.set_item_reminder('event', pg_temp.u('e013'), '2027-04-01', 'vooraf', 5, null, null);   -- bestaande bijwerken mag
  perform pg_temp.ok('KG-M47');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M48 Opruimen (ontwerp §6.6, §7.1): het log na 14 dagen (eerst geteld), de outbox na 2 dagen, toestellen 60 dagen niet
-- geopend; een definitieve status heeft nooit een tekst.
savepoint sc;
insert into private.notification_log (user_id, device_id, household_id, soort, voorkomen, variant, fire_at, geldig_tot, status, created_at)
  values (pg_temp.u('a002'), pg_temp.u('d002'), pg_temp.u('b001'), 's2', '2027-01-01', 'bundel', now() - interval '20 days', now() - interval '20 days', 'verzonden', now() - interval '15 days'),
         (pg_temp.u('a002'), pg_temp.u('d002'), pg_temp.u('b001'), 's2', '2027-01-02', 'bundel', now() - interval '2 days', now() - interval '2 days', 'gemist', now() - interval '2 days');
insert into private.notification_outbox (household_id, task_id, assignee_member_id, aangemaakt, verwerkt_op)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), now() - interval '3 days', now() - interval '3 days'),
         (pg_temp.u('b001'), pg_temp.u('f002'), pg_temp.u('c002'), now() - interval '1 day', now() - interval '1 day');
update private.push_devices set last_seen_at = now() - interval '61 days' where id = pg_temp.u('d003');
select private.meldingen_opruimen();
do $$ begin
  perform pg_temp.moet((select count(*) from private.notification_log) = 1, 'KG-M48: log na 14 dagen niet weg (of te veel weg)');
  perform pg_temp.moet((select aantal from private.meldingen_tellingen where soort = 's2' and status = 'verzonden') = 1, 'KG-M48: niet geteld');
  perform pg_temp.moet((select count(*) from private.notification_outbox) = 1, 'KG-M48: outbox na 2 dagen');
  perform pg_temp.moet(not exists (select 1 from private.push_devices where id = pg_temp.u('d003')) and exists (select 1 from private.push_devices where id = pg_temp.u('d002')),
    'KG-M48: toestellen na 60 dagen');
  perform pg_temp.moet((select count(*) from private.meldingen_stand()) = 6, 'KG-M48: meldingen_stand');
  perform pg_temp.ok('KG-M48');
end $$;
rollback to savepoint sc;

-- KG-M49 Het verwijderen van een account (cascade) en van een huishouden laat niets achter in de nieuwe tabellen.
savepoint sc;
select private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id) values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'));
delete from auth.users where id = pg_temp.u('a002');
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.push_devices where user_id = pg_temp.u('a002'))
    and not exists (select 1 from public.item_reminders where user_id = pg_temp.u('a002'))
    and not exists (select 1 from private.notification_log where user_id = pg_temp.u('a002'))
    and not exists (select 1 from public.account_preferences where user_id = pg_temp.u('a002')), 'KG-M49: resten van een verwijderd account');
end $$;
delete from public.households where id = pg_temp.u('b001');
do $$ begin
  perform pg_temp.moet(not exists (select 1 from private.notification_outbox) and not exists (select 1 from public.item_reminders)
    and not exists (select 1 from private.notification_log where household_id = pg_temp.u('b001')), 'KG-M49: resten van een verwijderd huishouden');
  perform pg_temp.ok('KG-M49');
end $$;
rollback to savepoint sc;

-- =============================================================================================
-- Codex-review van PR #99
-- =============================================================================================

-- KG-M50 Wie geen actief lid meer is (gearchiveerd), leest zijn eigen herinneringen van dat huishouden niet meer (tabel en
-- my_item_reminders), en het opruimen haalt ze weg.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
select pg_temp.moet((select count(*) from public.item_reminders) = 5
  and (select count(*) from public.my_item_reminders('task', pg_temp.u('f005'))) = 1, 'KG-M50: voorbereiding: Bert ziet zijn herinneringen niet');
reset role;
update public.household_members set status = 'archived', archived_at = now() where id = pg_temp.u('c002');
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ begin
  perform pg_temp.moet((select count(*) from public.item_reminders) = 0, 'KG-M50: gearchiveerd lid leest zijn herinneringen in de tabel');
  perform pg_temp.moet((select count(*) from public.my_item_reminders('task', pg_temp.u('f005'))) = 0,
    'KG-M50: gearchiveerd lid leest zijn herinneringen via my_item_reminders');
end $$;
reset role;
select private.meldingen_opruimen();
do $$ begin
  perform pg_temp.moet(not exists (select 1 from public.item_reminders where user_id = pg_temp.u('a002')),
    'KG-M50: opruimen laat de herinneringen van een gearchiveerd lid staan');
  perform pg_temp.moet(exists (select 1 from public.item_reminders where user_id = pg_temp.u('a001')),
    'KG-M50: opruimen haalt de herinneringen van een actief lid weg');
  perform pg_temp.ok('KG-M50');
end $$;
rollback to savepoint sc;

-- KG-M51 Lid van twee huishoudens: per huishouden een eigen takenbundel (de sleutel bevat het huishouden).
savepoint sc;
insert into public.household_members (id, household_id, user_id, display_name, kind, role, linked_at, sort)
  values (pg_temp.u('c009'), pg_temp.u('b002'), pg_temp.u('a002'), 'Bert', 'adult', 'member', now(), 2);
insert into public.tasks (id, household_id, title, due_date, assignee_member_id, created_at)
  values (pg_temp.u('f010'), pg_temp.u('b002'), 'TITEL-F10', '2027-03-10', pg_temp.u('c009'), '2027-03-01');
delete from private.notification_outbox;
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 08:00'));
  select count(distinct household_id) into n from private.notification_log
    where user_id = pg_temp.u('a002') and soort = 's2' and item_id is null and voorkomen = '2027-03-10' and status = 'geclaimd';
  perform pg_temp.moet(n = 2, 'KG-M51: niet per huishouden een takenbundel (' || n || ')');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's2' and l.item_id is null;
  perform pg_temp.moet(n = 2, 'KG-M51: niet beide bundels uitgegeven (' || n || ')');
  perform pg_temp.moet(private.meldingen_claimen(pg_temp.t('2027-03-10 08:01')) = 0, 'KG-M51: een tweede ronde claimt opnieuw');
  perform pg_temp.ok('KG-M51');
end $$;
rollback to savepoint sc;

-- KG-M52 "Aan jou gegeven" uitgezet nadat de melding al geclaimd is: bij het uitgeven opnieuw getoetst, dus niet weg.
savepoint sc;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 10:00'));
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 10:02'));
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('f001'), 's3') = 'geclaimd', 'KG-M52: voorbereiding: geen S3-claim voor Bert');
  insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.gebeurtenis.taken.toegewezen": "uit"}')
    on conflict (user_id) do update set prefs = public.account_preferences.prefs || excluded.prefs;
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 10:02')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's3';
  perform pg_temp.moet(n = 0, 'KG-M52: S3 gaat weg terwijl "aan jou gegeven" uit staat');
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('f001'), 's3') = 'overgeslagen', 'KG-M52: S3 niet overgeslagen');
  perform pg_temp.ok('KG-M52');
end $$;
rollback to savepoint sc;

-- KG-M53 Herplannen (ontwerp §6.4): e012 om 17:00, Bert 30 minuten vooraf. Om 16:29:30 vooruit geclaimd voor 16:30
-- (Amsterdam). Daarna gaat het huishouden naar UTC: de afspraak is nu om 18:00 Amsterdamse tijd, de herinnering om 17:30.
-- Om 16:30 vervalt de oude claim (overgeslagen); om 17:30 wordt dezelfde rij herpland en gaat ze precies één keer weg.
savepoint sc;
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:29:30'));
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('e012'), 's1') = 'geclaimd', 'KG-M53: voorbereiding: geen claim voor 16:30');
  update public.households set timezone = 'UTC' where id = pg_temp.u('b001');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 16:30')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u('e012');
  perform pg_temp.moet(n = 0, 'KG-M53: de oude herinnering gaat toch om 16:30');
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('e012'), 's1') = 'overgeslagen', 'KG-M53: oude claim niet overgeslagen');
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 17:30'));
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and item_id = pg_temp.u('e012'))
    = pg_temp.t('2027-03-10 17:30'), 'KG-M53: niet herpland naar 17:30');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 17:30')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u('e012');
  perform pg_temp.moet(n = 1, 'KG-M53: de herplande herinnering gaat niet om 17:30 (' || n || ')');
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), pg_temp.u('e012'), 's1') = 1, 'KG-M53: meer dan één rij');
  -- Uitgegeven: een ronde waarin het moment weer anders is (terug naar Amsterdam, dus 16:30), verandert de rij niet meer.
  update public.households set timezone = 'Europe/Amsterdam' where id = pg_temp.u('b001');
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:30'));
  perform pg_temp.moet((select fire_at = pg_temp.t('2027-03-10 17:30') and pogingen = 1 from private.notification_log
    where user_id = pg_temp.u('a002') and item_id = pg_temp.u('e012')), 'KG-M53: een uitgegeven rij is herpland');
  perform pg_temp.ok('KG-M53');
end $$;
rollback to savepoint sc;

-- KG-M54 Aan jou gegeven om 23:00, geclaimd voor 07:00 (stille uren tot 07:00). Daarna zet Bert het einde van de stille
-- uren op 08:00: om 07:00 gaat de melding niet weg maar wacht ze tot 08:00, en dan precies één keer.
savepoint sc;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 23:00'));
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 23:02'));
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3') = pg_temp.t('2027-03-11 07:00'),
    'KG-M54: voorbereiding: niet geclaimd voor 07:00');
  insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.stil.tot": "08:00"}')
    on conflict (user_id) do update set prefs = public.account_preferences.prefs || excluded.prefs;
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-11 07:00')) x
    join private.notification_log l on l.id = x.id where l.soort = 's3';
  perform pg_temp.moet(n = 0, 'KG-M54: aan jou gegeven gaat om 07:00 weg terwijl de stille uren tot 08:00 duren');
  perform pg_temp.moet((select fire_at = pg_temp.t('2027-03-11 08:00') and status = 'geclaimd' from private.notification_log
    where user_id = pg_temp.u('a002') and soort = 's3'), 'KG-M54: niet uitgesteld naar 08:00');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-11 08:00')) x
    join private.notification_log l on l.id = x.id where l.soort = 's3';
  perform pg_temp.moet(n = 1, 'KG-M54: aan jou gegeven gaat om 08:00 niet weg (' || n || ')');
  perform pg_temp.ok('KG-M54');
end $$;
rollback to savepoint sc;

-- KG-M55 Een toestel overgezet naar een ander account (zelfde browser): de claim van de vorige eigenaar blokkeert de
-- nieuwe eigenaar niet. e012 om 17:00 (Anna en Bert), 30 minuten vooraf; Anna's claim op d001 staat al.
savepoint sc;
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:30'));
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a001'), pg_temp.u('e012'), 's1') = 'geclaimd', 'KG-M55: voorbereiding: geen claim voor Anna');
  update private.push_devices set user_id = pg_temp.u('a002') where id = pg_temp.u('d001');
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:31'));
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 16:31')) x
    join private.notification_log l on l.id = x.id
    where l.item_id = pg_temp.u('e012') and l.device_id = pg_temp.u('d001') and l.user_id = pg_temp.u('a002');
  perform pg_temp.moet(n = 1, 'KG-M55: Bert krijgt zijn herinnering niet op het overgezette toestel (' || n || ')');
  perform pg_temp.moet(not exists (select 1 from private.notification_log where user_id = pg_temp.u('a001') and status = 'verzonden'),
    'KG-M55: Anna krijgt iets op het toestel dat nu van Bert is');
  perform pg_temp.ok('KG-M55');
end $$;
rollback to savepoint sc;

-- KG-M56 De stille uren opnieuw bij het uitgeven, ook voor andere soorten dan S3: Berts takenbundel om 06:00 schuift door
-- de stille uren (tot 07:00) naar 07:00 en is om 06:59:30 geclaimd. Daarna zet hij het einde op 08:00: om 07:00 gaat de
-- bundel niet weg, om 08:00 precies één keer.
savepoint sc;
insert into public.account_preferences (user_id, prefs) values (pg_temp.u('a002'), '{"meldingen.taken.tijd": "06:00"}')
  on conflict (user_id) do update set prefs = public.account_preferences.prefs || excluded.prefs;
do $$ declare n int; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 06:59:30'));
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's2' and item_id is null)
    = pg_temp.t('2027-03-10 07:00'), 'KG-M56: voorbereiding: de bundel is niet geclaimd voor 07:00');
  update public.account_preferences set prefs = prefs || '{"meldingen.stil.tot": "08:00"}' where user_id = pg_temp.u('a002');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 07:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's2' and l.item_id is null;
  perform pg_temp.moet(n = 0, 'KG-M56: de takenbundel gaat om 07:00 weg terwijl de stille uren tot 08:00 duren');
  perform pg_temp.moet((select fire_at = pg_temp.t('2027-03-10 08:00') and status = 'geclaimd' from private.notification_log
    where user_id = pg_temp.u('a002') and soort = 's2' and item_id is null), 'KG-M56: de bundel is niet uitgesteld naar 08:00');
  select count(*) into n from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's2' and l.item_id is null;
  perform pg_temp.moet(n = 1, 'KG-M56: de takenbundel gaat om 08:00 niet weg (' || n || ')');
  perform pg_temp.ok('KG-M56');
end $$;
rollback to savepoint sc;

-- KG-M57 Na een storing nemen verlopen toewijzingen de verse niet mee: Bert krijgt f001 om 10:00 en f002 om 10:58, en de
-- ronde draait pas weer om 11:00. f001 is verlopen en gaat niet meer weg; f002 gaat precies één keer weg.
savepoint sc;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt) values
  (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 10:00')),
  (pg_temp.u('b001'), pg_temp.u('f002'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 10:58'));
do $$ declare n int; u text; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 11:00'));
  select count(*), min(x.payload->>'url') into n, u from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 11:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's3';
  perform pg_temp.moet(n = 1 and u = '#/taak/' || pg_temp.u('f002'), 'KG-M57: de verse toewijzing gaat niet weg (' || n || ', ' || coalesce(u, '-') || ')');
  -- De verlopen toewijzing valt buiten het venster: geen melding en geen logregel (zoals elke kandidaat buiten het venster).
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('f001'), 's3') is null, 'KG-M57: de verlopen toewijzing gaat alsnog weg');
  perform pg_temp.moet(not exists (select 1 from private.notification_outbox where verwerkt_op is null), 'KG-M57: outbox niet verwerkt');
  perform pg_temp.moet(private.meldingen_claimen(pg_temp.t('2027-03-10 11:01')) = 0, 'KG-M57: een tweede ronde claimt opnieuw');
  perform pg_temp.ok('KG-M57');
end $$;
rollback to savepoint sc;

-- KG-M58 Bundeltags per huishouden (contract §5): Bert in twee huishoudens krijgt twee takenbundels met elk een eigen tag
-- `s2:bundel-<huishouden>:<datum>`, zodat de tweede de eerste op het toestel niet vervangt.
savepoint sc;
insert into public.household_members (id, household_id, user_id, display_name, kind, role, linked_at, sort)
  values (pg_temp.u('c009'), pg_temp.u('b002'), pg_temp.u('a002'), 'Bert', 'adult', 'member', now(), 2);
insert into public.tasks (id, household_id, title, due_date, assignee_member_id, created_at)
  values (pg_temp.u('f010'), pg_temp.u('b002'), 'TITEL-F10', '2027-03-10', pg_temp.u('c009'), '2027-03-01');
delete from private.notification_outbox;
do $$ declare tags text[]; begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 08:00'));
  select array_agg(x.payload->>'tag' order by x.payload->>'tag') into tags
    from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 08:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.soort = 's2' and l.item_id is null;
  perform pg_temp.moet(tags = (select array_agg(t order by t) from unnest(array[
      's2:bundel-' || pg_temp.u('b001') || ':2027-03-10', 's2:bundel-' || pg_temp.u('b002') || ':2027-03-10']) t),
    'KG-M58: bundeltags niet per huishouden: ' || coalesce(array_to_string(tags, ' / '), '-'));
  perform pg_temp.ok('KG-M58');
end $$;
rollback to savepoint sc;

-- =============================================================================================
-- Release M1: kanalen, profielen, meer momenten, pauze en toelating
-- =============================================================================================
create function pg_temp.zet(p_user uuid, p jsonb) returns void language sql as $$
  insert into public.account_preferences (user_id, prefs) values (p_user, p)
  on conflict (user_id) do update set prefs = public.account_preferences.prefs || excluded.prefs $$;
-- Een pauze op de vaste klok (de RPC zelf gebruikt de echte klok: KG-M63).
create function pg_temp.pauze(p_user uuid, p_van timestamptz, p_tot timestamptz) returns void language sql as $$
  select pg_temp.zet(p_user, jsonb_build_object('meldingen.pauze.van', extract(epoch from p_van)::bigint,
                                                'meldingen.pauze.tot', extract(epoch from p_tot)::bigint)) $$;
-- Hoeveel meldingen van dit account worden op dit moment uitgegeven (zonder eerst te plannen)?
create function pg_temp.pak(p_nu timestamptz, p_user uuid, p_soort text) returns bigint language sql as $$
  select count(*) from private.meldingen_pak_op(gen_random_uuid(), 200, p_nu) x
  join private.notification_log l on l.id = x.id where l.user_id = p_user and l.soort = p_soort $$;

-- KG-M59 Kanaal per onderdeel en afwijking per gebeurtenis: alleen push geeft een push; "volg" volgt het onderdeel; taken
-- van vandaag (deadline) en van eerder (verlopen) zijn apart. Standaard geven vakanties geen push.
savepoint sc;
create function pg_temp.bundel() returns uuid[] language sql as $$
  select k.items from private.meldingen_te_versturen(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002')) k
  where k.soort = 's2' and k.variant = 'bundel' and k.voorkomen = '2027-03-10' $$;
do $$ declare w text; begin
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = 0, 'KG-M59: vakantie geeft standaard een push');
  foreach w in array array['app', 'overzicht', 'uit'] loop
    perform pg_temp.zet(pg_temp.u('a002'), jsonb_build_object('meldingen.kanaal.agenda', w, 'meldingen.kanaal.taken', w, 'meldingen.kanaal.verjaardagen', w));
    perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 0
      and pg_temp.bundel() is null and pg_temp.n(pg_temp.t('2027-03-12 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = 0,
      'KG-M59: kanaal ' || w || ' geeft toch een push');
  end loop;
  -- Het onderdeel staat op "app", maar de herinnering en de deadline zijn een afwijking (zoals in Rustig).
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.kanaal.agenda": "app", "meldingen.gebeurtenis.agenda.herinnering": "push",
    "meldingen.kanaal.taken": "app", "meldingen.gebeurtenis.taken.deadline": "push"}');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), pg_temp.u('e001')) = 1, 'KG-M59: afwijking push geldt niet');
  perform pg_temp.moet(pg_temp.bundel() = array[pg_temp.u('f001')], 'KG-M59: alleen deadline: ' || coalesce(pg_temp.bundel()::text, 'niets'));
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.gebeurtenis.taken.deadline": "volg", "meldingen.gebeurtenis.taken.verlopen": "push"}');
  perform pg_temp.moet(pg_temp.bundel() = array[pg_temp.u('f002')], 'KG-M59: alleen verlopen: ' || coalesce(pg_temp.bundel()::text, 'niets'));
  perform pg_temp.moet((select p->>'body' from pg_temp.ronde(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002')) p where p->>'tag' like 's2:bundel%') = 'Te laat: 1 taak',
    'KG-M59: tekst van alleen verlopen taken');
  -- Een expliciete "volg" is geen push als het onderdeel dat niet is, en wel als het onderdeel het is.
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.kanaal.taken": "push", "meldingen.gebeurtenis.taken.verlopen": "volg"}');
  perform pg_temp.moet(pg_temp.bundel() = array[pg_temp.u('f002'), pg_temp.u('f001')], 'KG-M59: volg volgt het onderdeel niet');
  perform pg_temp.ok('KG-M59');
end $$;
rollback to savepoint sc;

-- KG-M60 Een profiel in één keer (set_preferences): alles of niets, één versie, alleen meldingensleutels en alleen het eigen
-- account; Bert en Cas kunnen verschillen.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare r record; v integer; begin
  select * into r from public.set_preferences('{"meldingen.kanaal.agenda": "app", "meldingen.gebeurtenis.agenda.herinnering": "push", "meldingen.kanaal.taken": "uit"}');
  v := r.version;
  perform pg_temp.moet(r.prefs->>'meldingen.kanaal.taken' = 'uit' and r.prefs->>'meldingen.gebeurtenis.agenda.herinnering' = 'push', 'KG-M60: profiel niet bewaard');
  perform pg_temp.moet(pg_temp.fout('select public.set_preferences(''{"meldingen.kanaal.taken": "push", "meldingen.kanaal.agenda": "raar"}'')') like '22023 %', 'KG-M60: foute waarde');
  perform pg_temp.moet(pg_temp.fout('select public.set_preferences(''{"meldingen.kanaal.taken": "push", "startscherm": "agenda"}'')') like '22023 %', 'KG-M60: weergavesleutel via set_preferences');
  perform pg_temp.moet(pg_temp.fout('select public.set_preferences(''{}'')') like '22023 %' and pg_temp.fout('select public.set_preferences(''[1]'')') like '22023 %'
    and pg_temp.fout('select public.set_preferences(null)') like '22023 %', 'KG-M60: leeg of geen object');
  perform pg_temp.moet((select prefs->>'meldingen.kanaal.taken' = 'uit' and version = v from public.account_preferences), 'KG-M60: een geweigerd profiel veranderde toch iets');
  select * into r from public.set_preferences('{"meldingen.kanaal.taken": "push"}');
  perform pg_temp.moet(r.version = v + 1 and r.prefs->>'meldingen.kanaal.agenda' = 'app', 'KG-M60: versie of andere sleutels');
end $$;
reset role;
do $$ begin
  perform pg_temp.moet(not has_function_privilege('anon', 'public.set_preferences(jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.set_meldingen_pauze(integer)', 'execute'), 'KG-M60: zonder inloggen');
  perform pg_temp.moet((select prefs from public.account_preferences where user_id = pg_temp.u('a003')) =
    '{"meldingen.agenda.heledag": "avond", "meldingen.agenda.heledag.tijd": "20:00", "meldingen.verjaardagen.vooraf": [7]}', 'KG-M60: voorkeuren van Cas geraakt');
  perform pg_temp.ok('KG-M60');
end $$;
rollback to savepoint sc;

-- KG-M61 Meer momenten: elk precies één keer, met een eigen variant en een eigen tag (de tweede vervangt de eerste niet stil).
-- Een moment dat na de claim wordt weggehaald, gaat niet meer weg. Ook bij verjaardagen en vakanties.
savepoint sc;
do $$ declare tags text[] := '{}'; x jsonb; m text; begin
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.agenda.vooraf": [60, 30, 0], "meldingen.verjaardagen.vooraf": [0, 1, 7],
    "meldingen.kanaal.vakanties": "push", "meldingen.vakanties.vooraf": [1, 3]}');
  foreach m in array array['14:30', '14:31', '15:00', '15:01', '15:30'] loop
    for x in select p from pg_temp.ronde(pg_temp.t('2027-03-10 ' || m), pg_temp.u('a002')) p where p->>'url' like '%' || pg_temp.u('e001') || '%' loop
      tags := tags || (x->>'tag');
    end loop;
  end loop;
  perform pg_temp.moet(tags = array['s1:' || pg_temp.u('e001') || ':2027-03-10:60', 's1:' || pg_temp.u('e001') || ':2027-03-10:30',
    's1:' || pg_temp.u('e001') || ':2027-03-10:0'], 'KG-M61: niet elk moment precies één keer: ' || array_to_string(tags, ' '));
  perform pg_temp.moet((select max(char_length(t)) from unnest(tags) t) <= 64, 'KG-M61: tag langer dan de service worker bewaart');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-05 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = 1
    and pg_temp.n(pg_temp.t('2027-03-11 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = 1
    and pg_temp.n(pg_temp.t('2027-03-12 08:00'), pg_temp.u('a002'), pg_temp.u('e007'), 's4') = 1, 'KG-M61: verjaardag niet op elk moment');
  perform pg_temp.moet(pg_temp.n(pg_temp.t('2027-03-08 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = 1
    and pg_temp.n(pg_temp.t('2027-03-10 19:00'), pg_temp.u('a002'), pg_temp.u('7001')) = 1, 'KG-M61: vakantie niet op elk moment');
  -- e012 om 17:00: het moment van 30 minuten is geclaimd en wordt daarna weggehaald.
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 16:30'));
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.agenda.vooraf": [60]}');
  perform pg_temp.pak(pg_temp.t('2027-03-10 16:30'), pg_temp.u('a002'), 's1');
  perform pg_temp.moet((select status from private.notification_log where user_id = pg_temp.u('a002') and item_id = pg_temp.u('e012') and variant like '%#30') = 'overgeslagen',
    'KG-M61: weggehaald moment gaat toch weg');
  perform pg_temp.ok('KG-M61');
end $$;
rollback to savepoint sc;

-- KG-M62 Pauze: niets tijdens de pauze, ook niet wat al geclaimd was, en ook geen herhaling; daarna alsnog wat nog klopt.
savepoint sc;
do $$ begin   -- e001 om 15:30, 30 minuten vooraf; pauze 14:55–15:15: om 15:15 alsnog (vóór de start), precies één keer.
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 14:55'), pg_temp.t('2027-03-10 15:15'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), 's1') = 0, 'KG-M62: herinnering tijdens de pauze');
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:15'));
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:15'), pg_temp.u('a002'), 's1') = 1, 'KG-M62: na de pauze niet alsnog');
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:16'));
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:16'), pg_temp.u('a002'), 's1') = 0, 'KG-M62: na de pauze dubbel');
end $$;
rollback to savepoint sc;
savepoint sc;
do $$ begin   -- Een pauze voorbij de start: niets meer.
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 14:55'), pg_temp.t('2027-03-10 15:55'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:55'));
  perform pg_temp.moet(not exists (select 1 from private.meldingen_pak_op(gen_random_uuid(), 200, pg_temp.t('2027-03-10 15:55')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002') and l.item_id = pg_temp.u('e001')), 'KG-M62: herinnering na de start');
end $$;
rollback to savepoint sc;
savepoint sc;
do $$ begin   -- Pauze gestart nadat er al geclaimd was, en ná het geplande moment: wacht tot het einde.
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 15:01'), pg_temp.t('2027-03-10 15:20'));
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:02'), pg_temp.u('a002'), 's1') = 0, 'KG-M62: geclaimd en toch weg tijdens de pauze');
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:20'), pg_temp.u('a002'), 's1') = 1, 'KG-M62: geclaimde melding na de pauze kwijt');
end $$;
rollback to savepoint sc;
savepoint sc;
do $$ declare tok uuid := gen_random_uuid(); begin   -- Een herhaling (zelfde token) tijdens de pauze: niets.
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002')) = 1, 'KG-M62: voorbereiding herhaling');
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 15:01'), pg_temp.t('2027-03-10 15:20'));
  perform pg_temp.moet((select count(*) from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:01')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002')) = 0, 'KG-M62: herhaling tijdens de pauze');
end $$;
rollback to savepoint sc;
savepoint sc;
do $$ begin   -- Over middernacht: aan jou gegeven om 20:00, pauze 19:00–03:00, dan nog stille uren: 07:00.
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 19:00'), pg_temp.t('2027-03-11 03:00'));
  insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
    values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 20:00'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 20:02'));
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3') = pg_temp.t('2027-03-11 07:00'),
    'KG-M62: pauze die in de stille uren afloopt');
  -- De nacht van de zomertijd: 28 maart 01:30 + pauze tot 03:30 zomertijd (één uur later), daarna tot 07:00 zomertijd.
  perform pg_temp.moet(private.meldingen_moment(timestamptz '2027-03-28 00:30+00', null, 'Europe/Amsterdam', private.meldingen_standaard()
    || jsonb_build_object('meldingen.pauze.van', extract(epoch from timestamptz '2027-03-28 00:00+00')::bigint,
                          'meldingen.pauze.tot', extract(epoch from timestamptz '2027-03-28 01:30+00')::bigint)) = timestamptz '2027-03-28 05:00+00',
    'KG-M62: pauze in de nacht van de zomertijd');
end $$;
rollback to savepoint sc;
savepoint sc;
do $$ begin   -- Een dagbundel die door de pauze pas de volgende dag aan de beurt komt, vervalt ("vandaag" klopt dan niet).
  perform pg_temp.pauze(pg_temp.u('a002'), pg_temp.t('2027-03-10 07:50'), pg_temp.t('2027-03-11 07:50'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-11 07:50'));
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), null, 's2') = 1, 'KG-M62: voorbereiding: geen bundel van gisteren');
  -- Het eigen moment van f005 (gisteren 14:00) komt nog wel; de bundel niet.
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-11 07:50'), pg_temp.u('a002'), 's2') = 1
    and pg_temp.st(pg_temp.u('a002'), null, 's2') = 'overgeslagen', 'KG-M62: bundel van gisteren gaat vandaag weg');
  perform private.meldingen_claimen(pg_temp.t('2027-03-11 08:00'));
  perform pg_temp.pak(pg_temp.t('2027-03-11 08:00'), pg_temp.u('a002'), 's2');
  perform pg_temp.moet((select pogingen from private.notification_log where user_id = pg_temp.u('a002') and soort = 's2' and variant = 'bundel'
    and voorkomen = '2027-03-11') = 1, 'KG-M62: bundel van vandaag ontbreekt');
  perform pg_temp.ok('KG-M62');
end $$;
rollback to savepoint sc;

-- KG-M63 Een wachtende toewijzing volgt ook andere stille uren en een andere tijdzone van het toestel (vaste klok).
savepoint sc;
do $$ declare
  fa timestamptz;
begin
  insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
    values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 23:00'));
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 23:02'));
  select fire_at into fa from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3';
  perform pg_temp.moet(fa = pg_temp.t('2027-03-11 07:00'), 'KG-M63: toewijzing wacht niet op de stille uren');
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.stil.tot": "06:00"}');
  select fire_at into fa from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3';
  perform pg_temp.moet(fa = pg_temp.t('2027-03-11 06:00'), 'KG-M63: toewijzing volgt de kortere stille uren niet');
  update private.push_devices set timezone = 'Europe/Helsinki' where user_id = pg_temp.u('a002');
  select fire_at into fa from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3';
  perform pg_temp.moet(fa = pg_temp.t('2027-03-11 05:00'), 'KG-M63: toewijzing volgt de tijdzone van het toestel niet');
  perform pg_temp.zet(pg_temp.u('a002'), '{"meldingen.stil": false}');
  perform pg_temp.moet((select fire_at = pg_temp.t('2027-03-10 23:02') and geldig_tot = fire_at + interval '28 minutes'
    from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3'), 'KG-M63: toewijzing blijft wachten zonder stille uren');
end $$;
rollback to savepoint sc;

-- KG-M63 set_meldingen_pauze: alleen 0, 1, 4, 8 of 24 uur, met de klok van de server en alleen voor jezelf; tijdens de pauze
-- wel een proefmelding; verkorten zet een wachtende toewijzing op het nieuwe einde, stoppen zet haar meteen aan de beurt.
savepoint sc;
select pg_temp.zet(pg_temp.u('a002'), '{"meldingen.stil": false}');
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ declare r record; u integer; begin
  foreach u in array array[-1, 2, 25, 100000] loop
    perform pg_temp.moet(pg_temp.fout(format('select public.set_meldingen_pauze(%s)', u)) like '22023 %', 'KG-M63: ' || u || ' uur geaccepteerd');
  end loop;
  perform pg_temp.moet(pg_temp.fout('select public.set_meldingen_pauze(null)') like '22023 %', 'KG-M63: leeg geaccepteerd');
  select * into r from public.set_meldingen_pauze(4);
  perform pg_temp.moet((r.prefs->>'meldingen.pauze.tot')::bigint - floor(extract(epoch from now()))::bigint = 14400
    and (r.prefs->>'meldingen.pauze.van')::bigint = floor(extract(epoch from now()))::bigint, 'KG-M63: 4 uur vanaf nu');
  perform public.stuur_proefmelding(encode(sha256(convert_to('https://fcm.googleapis.com/fcm/send/toestel-d002', 'UTF8')), 'hex'));
end $$;
reset role;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), now() - interval '2 minutes');
do $$ begin
  perform private.meldingen_claimen(now() + interval '3 minutes');
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3') > now() + interval '3 hours',
    'KG-M63: toewijzing wacht niet op het einde van de pauze');
  perform pg_temp.moet(pg_temp.pak(now() + interval '3 minutes', pg_temp.u('a002'), 'proef') = 1, 'KG-M63: geen proefmelding tijdens de pauze');
end $$;
set local role authenticated;
do $$ begin perform public.set_meldingen_pauze(1); end $$;
reset role;
do $$ begin
  perform pg_temp.moet((select fire_at = to_timestamp(floor(extract(epoch from now())) + 3600) and geldig_tot = fire_at + interval '28 minutes'
    from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3'), 'KG-M63: toewijzing wacht na verkorten nog op het oude einde');
  perform pg_temp.moet(pg_temp.pak(now() + interval '30 minutes', pg_temp.u('a002'), 's3') = 0, 'KG-M63: toewijzing tijdens de verkorte pauze');
end $$;
set local role authenticated;
do $$ declare r record; begin
  select * into r from public.set_meldingen_pauze(0);
  perform pg_temp.moet((r.prefs->>'meldingen.pauze.tot')::bigint <= floor(extract(epoch from now()))::bigint, 'KG-M63: pauze niet gestopt');
end $$;
reset role;
do $$ begin
  perform pg_temp.moet((select fire_at from private.notification_log where user_id = pg_temp.u('a002') and soort = 's3') = now(), 'KG-M63: toewijzing na stoppen niet aan de beurt');
  perform pg_temp.moet(pg_temp.pak(now() + interval '4 minutes', pg_temp.u('a002'), 's3') = 1, 'KG-M63: toewijzing na stoppen niet uitgegeven');
  perform pg_temp.moet(not exists (select 1 from public.account_preferences where user_id <> pg_temp.u('a002') and prefs ? 'meldingen.pauze.tot'), 'KG-M63: pauze bij een ander');
  perform pg_temp.ok('KG-M63');
end $$;
rollback to savepoint sc;

-- KG-M64 Wie meedoet: een lege lijst is niemand (nooit vanzelf iedereen); een account dat na de claim van de lijst gaat,
-- krijgt niets meer; en zonder ingrijpen staat alles uit.
savepoint sc;
do $$ begin
  update private.meldingen_config set alleen_accounts = array[pg_temp.u('a002')], iedereen = false;
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.moet(pg_temp.st(pg_temp.u('a002'), pg_temp.u('e001')) = 'geclaimd' and pg_temp.rijen(pg_temp.u('a001'), pg_temp.u('e001')) = 0, 'KG-M64: niet alleen Bert');
  update private.meldingen_config set alleen_accounts = '{}';
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 15:00'), pg_temp.u('a002'), 's1') = 0, 'KG-M64: van de lijst en toch een melding');
  perform pg_temp.moet(private.meldingen_claimen(pg_temp.t('2027-03-10 16:30')) = 0, 'KG-M64: een lege lijst betekent iedereen');
  perform pg_temp.moet((select count(*) = 3 from information_schema.columns where table_schema = 'private' and table_name = 'meldingen_config'
    and ((column_name = 'actief' and column_default = 'false') or (column_name = 'iedereen' and column_default = 'false')
      or (column_name = 'alleen_accounts' and column_default like '''{}''%'))), 'KG-M64: de standaard is niet uit');
  perform pg_temp.ok('KG-M64');
end $$;
rollback to savepoint sc;

-- KG-M65 De sleutel agenda.stijl (migratie 20261219120000) overleeft deze migratie: geldig, en terug naar de standaard met
-- 'weergave', niet met 'meldingen'.
savepoint sc;
set local role authenticated;
select pg_temp.als(pg_temp.u('a002'));
do $$ begin
  perform pg_temp.moet(pg_temp.fout('select public.set_preference(''agenda.stijl'', ''"b"'')') = 'geen fout'
    and pg_temp.fout('select public.set_preference(''agenda.stijl'', ''"a"'')') = 'geen fout', 'KG-M65: agenda.stijl geweigerd');
  perform pg_temp.moet(pg_temp.fout('select public.set_preference(''agenda.stijl'', ''"c"'')') like '22023 %', 'KG-M65: agenda.stijl met een onbekende waarde');
  perform public.reset_preferences('meldingen');
  perform pg_temp.moet((select prefs->>'agenda.stijl' from public.account_preferences) = 'a', 'KG-M65: reset meldingen raakt agenda.stijl');
  perform public.reset_preferences('weergave');
  perform pg_temp.moet((select prefs from public.account_preferences) = '{}', 'KG-M65: reset weergave laat agenda.stijl staan');
  perform pg_temp.ok('KG-M65');
end $$;
reset role;
rollback to savepoint sc;

-- KG-M66 Twee toestellen: elk precies één melding. Een toestel dat tussen plannen en verzenden wordt afgemeld (uitloggen) of
-- uitgezet, krijgt niets; het andere wel. Ingetrokken toestemming (de pushdienst zegt 410): het toestel verdwijnt.
savepoint sc;
insert into private.push_devices (id, user_id, endpoint, endpoint_hash, p256dh, auth, label, timezone)
  select pg_temp.u('d012'), pg_temp.u('a002'), e, encode(sha256(convert_to(e, 'UTF8')), 'hex'), repeat('B', 87), repeat('A', 22), 'iPhone', 'Europe/Amsterdam'
  from (values ('https://web.push.apple.com/toestel-d012')) v(e);
create function pg_temp.m66(p_geval text) returns text language plpgsql as $$
declare tok uuid := gen_random_uuid(); uit text; i uuid;
begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 15:00'));
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), pg_temp.u('e001')) = 2, 'KG-M66: niet per toestel één rij');
  if p_geval = 'uitgelogd' then
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('a002'), 'role', 'authenticated')::text, true);
    delete from private.push_devices where id = pg_temp.u('d012');
  elsif p_geval = 'uitgezet' then update private.push_devices set enabled = false where id = pg_temp.u('d012');
  end if;
  select string_agg(right(l.device_id::text, 4), ' ' order by l.device_id) into uit from private.meldingen_pak_op(tok, 200, pg_temp.t('2027-03-10 15:00')) x
    join private.notification_log l on l.id = x.id where l.user_id = pg_temp.u('a002');
  if p_geval = 'ingetrokken' then
    select id into i from private.notification_log where device_id = pg_temp.u('d012') and claim_token = tok;
    perform private.meldingen_klaar(i, tok, 'verlopen', '410');
    perform pg_temp.moet((select status from private.notification_log where id = i) = 'verlopen', 'KG-M66: 410 niet vastgelegd');
    select string_agg(right(d.id::text, 4), ' ') into uit from private.push_devices d where d.user_id = pg_temp.u('a002');
  end if;
  return uit;
end $$;
savepoint g; select pg_temp.moet(pg_temp.m66('beide') = 'd002 d012', 'KG-M66: niet beide toestellen'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m66('uitgelogd') = 'd002', 'KG-M66: uitgelogd toestel'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m66('uitgezet') = 'd002', 'KG-M66: uitgezet toestel krijgt een melding'); rollback to savepoint g;
savepoint g; select pg_temp.moet(pg_temp.m66('ingetrokken') = 'd002', 'KG-M66: toestel met ingetrokken toestemming blijft'); rollback to savepoint g;
select pg_temp.ok('KG-M66');
rollback to savepoint sc;

-- KG-M67 Open taken komen overal uit één functie (20261224120000 vervangt alleen die): geeft zij niets, dan is er geen bundel
-- en geen toewijzing. En het verzendlog heeft geen enkele kolom voor een tekst van een melding.
savepoint sc;
insert into private.notification_outbox (household_id, task_id, assignee_member_id, actor_user_id, aangemaakt)
  values (pg_temp.u('b001'), pg_temp.u('f001'), pg_temp.u('c002'), pg_temp.u('a001'), pg_temp.t('2027-03-10 07:58'));
create or replace function private.meldingen_open_taken(p_household uuid, p_tot date default null)
returns table (task_id uuid, lid uuid, datum date, created_at timestamptz)
language sql stable security definer set search_path = '' as $$ select null::uuid, null::uuid, null::date, null::timestamptz where false $$;
do $$ begin
  perform private.meldingen_claimen(pg_temp.t('2027-03-10 08:00'));
  perform pg_temp.moet(pg_temp.rijen(pg_temp.u('a002'), null, 's2') = 0, 'KG-M67: de bundel leest de taken buiten meldingen_open_taken om');
  perform pg_temp.moet(pg_temp.pak(pg_temp.t('2027-03-10 08:00'), pg_temp.u('a002'), 's3') = 0, 'KG-M67: de toewijzing leest de taken buiten meldingen_open_taken om');
  perform pg_temp.moet(not exists (select 1 from information_schema.columns where table_schema = 'private' and table_name = 'notification_log'
    and (data_type in ('json', 'jsonb') or column_name in ('payload', 'titel', 'title', 'body', 'tekst'))), 'KG-M67: het verzendlog kan een tekst bewaren');
  perform pg_temp.ok('KG-M67');
end $$;
rollback to savepoint sc;

select 'KG-meldingen geslaagd: ' || (select last_value from pg_temp.geslaagd) || ' van 59' as uitslag;
rollback;
