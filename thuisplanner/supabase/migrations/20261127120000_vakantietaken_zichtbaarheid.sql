-- Thuisplanner · Wanneer vakantietaken zichtbaar worden (P7c; docs/thuisplanner-vakantietaken-zichtbaarheid.md §4.1–§4.2,
-- besluiten B1–B9 van Bas, 25 november 2026).
-- ALLEEN LOKAAL, op een eigen stack. Niet naar staging of de bèta zonder een afzonderlijk akkoord. Het versienummer is
-- tijdelijk: het definitieve nummer valt pas bij de merge (na de laatste migratie die dan in de repository staat).
--
-- Productregels:
--  1. Een voorbereiding zonder eigen datum staat altijd bij de vakantie. In de Agenda (Zonder datum) en op het Overzicht
--     verschijnt ze vanaf een moment dat per vakantie wordt gekozen (trips.task_visibility), met een afwijking per taak
--     (tasks.trip_visibility; null = volg de vakantie). Dat moment rekent de app uit; hier wordt niets berekend of
--     gekopieerd, zodat een verschoven vertrek alles meeschuift zonder dat er een taakrij wordt geschreven.
--  2. Bestaande vakanties krijgen 'immediately' (precies het gedrag van vóór deze migratie: niemand ziet iets veranderen);
--     nieuwe vakanties 'two_weeks' (B2/B3). Bestaande taken blijven null: ze volgen hun vakantie. Geen datamigratie.
--  3. Verbergen is weergave, geen afscherming: RLS en de policies blijven gelijk; elk actief lid blijft elke taak lezen.
--  4. Alleen iets toevoegen: twee kolommen, twee checks en de kolomrechten. Een oude app (die de kolommen niet kent) blijft
--     werken: zijn inserts krijgen de standaard en zijn updates raken de nieuwe kolommen niet. guard_content verhoogt de
--     versie bij elke wijziging, dus ook bij deze kolommen; de seintjes ({t, id, v, op}) veranderen niet.
--  5. Bewust geen check "trip_visibility is null or trip_id is not null": bij het hard verwijderen van een huishouden zet
--     on delete set null (trip_id) de vakantie leeg, en zo'n check zou dat breken. De app maakt de afwijking leeg bij het
--     loskoppelen en negeert haar zonder vakantie.

-- Bestaande vakanties: 'immediately'. add column met een constante vult de bestaande rijen zonder de tabel te herschrijven;
-- daarna geldt de tweede standaard ('two_weeks') alleen voor nieuwe rijen.
alter table public.trips add column task_visibility text not null default 'immediately';
alter table public.trips add constraint trips_task_visibility_check
  check (task_visibility in ('immediately', 'month', 'two_weeks', 'week', 'day', 'departure', 'trip_only'));
alter table public.trips alter column task_visibility set default 'two_weeks';

alter table public.tasks add column trip_visibility text;
alter table public.tasks add constraint tasks_trip_visibility_check
  check (trip_visibility is null or trip_visibility in ('immediately', 'month', 'two_weeks', 'week', 'day', 'departure', 'trip_only'));

-- Kolomrechten, op dezelfde manier als trip_id, possession_id en plan_id. Lezen valt al onder grant select.
grant insert (task_visibility), update (task_visibility) on public.trips to authenticated;
grant insert (trip_visibility), update (trip_visibility) on public.tasks to authenticated;
