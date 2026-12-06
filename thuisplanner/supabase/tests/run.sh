#!/usr/bin/env bash
# Thuisplanner KG-1/KG-5B: draait de RLS-testmatrix (rls_tests.sql) en de tegenproeven.
#
# Standaard: bouwt een lege, tijdelijke PostgreSQL op, voert de Supabase-nabootsing en
# thuisplanner/supabase/migrations/*.sql uit. Raakt geen enkel Supabase-project en maakt geen netwerkverbinding.
# Met --db: gebruikt een al draaiende LOKALE Supabase-stack (supabase start), waarop de migraties al staan.
#
#   thuisplanner/supabase/tests/run.sh                          # matrix op de nabootsing (verwacht: 101 van 101)
#   thuisplanner/supabase/tests/run.sh --tegenproef             # daarna: elke sabotage moet het juiste scenario laten falen
#   thuisplanner/supabase/tests/run.sh --db postgresql://postgres:postgres@127.0.0.1:55322/postgres [--tegenproef]
#   ... --gelijktijdig   daarna ook de gelijktijdigheidstests (tests/integratie/gelijktijdig.test.mjs en
#                        meldingen.test.mjs, met aparte verbindingen) en hun tegenproef; vraagt node en npm ci in
#                        tests/integratie.
#
# Matrix en tegenproeven lopen elk in één transactie die wordt teruggedraaid: er blijft niets achter.
# Omgeving: PGBIN (map met initdb/pg_ctl/psql), standaard /usr/lib/postgresql/16/bin.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
KG="$(cd "$HERE/.." && pwd)"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"
VERWACHT="KG-RLS-tests geslaagd: 101 van 101"

DB_URL=""; TEGENPROEF=0; GELIJKTIJDIG=0
while [ $# -gt 0 ]; do
  case "$1" in
    --db) DB_URL="$2"; shift 2 ;;
    --tegenproef) TEGENPROEF=1; shift ;;
    --gelijktijdig) GELIJKTIJDIG=1; shift ;;
    *) echo "onbekende optie: $1"; exit 2 ;;
  esac
done

if [ -n "$DB_URL" ]; then
  # Alleen een lokale stack: deze tests maken accounts aan en mogen nooit op een gedeelde database draaien.
  case "$DB_URL" in
    *@127.0.0.1:*|*@localhost:*) ;;
    *) echo "Weigering: --db moet naar 127.0.0.1 of localhost wijzen (lokale Supabase)"; exit 2 ;;
  esac
  PSQL="${PSQL:-psql}"
  psqlq() { "$PSQL" -X -q -v ON_ERROR_STOP=1 -d "$DB_URL" "$@"; }
  echo "doel: lokale Supabase ($("$PSQL" -X -t -A -d "$DB_URL" -c 'show server_version'))"
else
  PORT="${PGPORT_TEST:-54340}"
  WORK="$(mktemp -d)"
  RUN_AS=()
  if [ "$(id -u)" = "0" ]; then chown postgres "$WORK"; RUN_AS=(su postgres -c); fi
  run() { if [ ${#RUN_AS[@]} -gt 0 ]; then "${RUN_AS[@]}" "$*"; else bash -c "$*"; fi; }
  cleanup() { run "$PGBIN/pg_ctl -D $WORK/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
  trap cleanup EXIT
  run "$PGBIN/initdb -D $WORK/data -U postgres -A trust" >/dev/null
  run "$PGBIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK' -l $WORK/log -w start" >/dev/null
  psqlq() { "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -h "$WORK" -p "$PORT" -U postgres -d kg_basis "$@"; }
  "$PGBIN/psql" -X -q -h "$WORK" -p "$PORT" -U postgres -d postgres -c "create database kg_basis"
  echo "doel: nabootsing ($("$PGBIN/postgres" --version))"
  # Nabootsing + migraties (elke migratie in één transactie, zoals de CLI).
  psqlq -f "$HERE/supabase_stub.sql"
  for f in "$KG"/migrations/*.sql; do
    echo "migratie: $(basename "$f")"
    psqlq -1 -f "$f"
  done
fi

# Matrix, optioneel na een sabotage in dezelfde transactie (de rollback aan het eind wist beide).
# De waarschuwing "there is already a transaction in progress" van de tweede begin is verwacht.
matrix() {
  if [ -n "${1:-}" ]; then
    psqlq -t -A -c "begin" -c "$1" -f "$HERE/rls_tests.sql" 2>&1
  else
    psqlq -t -A -f "$HERE/rls_tests.sql" 2>&1
  fi | grep -E "KG-RLS-tests|ERROR|KG-T[0-9]{2}" || true
}

uit="$(matrix)"
echo "$uit"
echo "$uit" | grep -q "$VERWACHT" || { echo "MATRIX MISLUKT"; exit 1; }

if [ "$TEGENPROEF" = "1" ]; then
  # Elke regel: verwacht falend scenario | sabotage (SQL, als postgres, binnen de testtransactie).
  fouten=0; n=0
  while IFS='|' read -r verwacht sabotage; do
    [ -z "$verwacht" ] && continue
    n=$((n+1))
    res="$(matrix "$sabotage")"
    if echo "$res" | grep -q "KG-RLS-tests geslaagd"; then
      echo "TEGENPROEF $n NIET GEVANGEN ($verwacht): $sabotage"; fouten=$((fouten+1))
    # Met een woordgrens: KG-T10 mag niet gevangen lijken door een melding van KG-T100.
    elif echo "$res" | grep -qE "${verwacht}([^0-9]|$)"; then
      echo "tegenproef $n gevangen door $verwacht"
    else
      echo "TEGENPROEF $n gevangen door een ander scenario dan $verwacht: $(echo "$res" | grep -m1 -o 'KG-T[0-9][0-9][0-9]*[^"]*' || echo "$res" | head -1)"; fouten=$((fouten+1))
    fi
  done < "$HERE/tegenproeven.txt"
  # Controle dat de sabotages echt zijn teruggedraaid.
  uit="$(matrix)"; echo "$uit" | grep -q "$VERWACHT" || { echo "MATRIX NA TEGENPROEVEN MISLUKT"; exit 1; }
  echo "Tegenproeven gevangen: $((n-fouten)) van $n"
  [ "$fouten" -eq 0 ] || exit 1
fi

# Herstelronde (review): bezorgmeldingen vóór het verzendantwoord, dubbele meldingen en het opruimen (één transactie die
# wordt teruggedraaid; er blijft niets achter). De races met aparte verbindingen staan in gelijktijdig.test.mjs.
BEZORG_VERWACHT="herstel_bezorgmeldingen: 7 van 7 scenario's geslaagd"
uit="$(psqlq -t -A -f "$HERE/herstel_bezorgmeldingen.sql" 2>&1 | grep -E "herstel_bezorgmeldingen|MISLUKT|ERROR" || true)"
echo "$uit"
echo "$uit" | grep -qF "$BEZORG_VERWACHT" || { echo "BEZORGMELDINGEN MISLUKT"; exit 1; }

# Pushmeldingen (gate 9 "meldingen" en de plannertests met een vaste klok): meldingen_tests.sql, één transactie die wordt
# teruggedraaid. Met --tegenproef ook tegenproeven_meldingen.txt: elke sabotage moet het juiste KG-M-scenario laten falen.
# pg_temp.vervang(functie, oud, nieuw) maakt een sabotage in de tekst van een functie; staat de oude tekst er niet in, dan
# faalt de tegenproef (een sabotage die niets doet, telt nooit als gevangen).
MELDINGEN_VERWACHT="KG-meldingen geslaagd: 47 van 47"
VERVANG="create function pg_temp.vervang(f regprocedure, oud text, nieuw text) returns void language plpgsql as \$v\$
declare d text := pg_get_functiondef(f);
begin
  if strpos(d, oud) = 0 then raise exception 'sabotage: tekst niet gevonden in %', f; end if;
  execute replace(d, oud, nieuw);
end \$v\$;"
meldingen() {
  if [ -n "${1:-}" ]; then
    psqlq -t -A -c "begin" -c "$VERVANG" -c "$1" -f "$HERE/meldingen_tests.sql" 2>&1
  else
    psqlq -t -A -f "$HERE/meldingen_tests.sql" 2>&1
  fi | grep -E "KG-meldingen|ERROR|KG-M[0-9]{2}" || true
}
uit="$(meldingen)"
echo "$uit"
echo "$uit" | grep -qF "$MELDINGEN_VERWACHT" || { echo "MELDINGEN MISLUKT"; exit 1; }
if [ "$TEGENPROEF" = "1" ]; then
  fouten=0; n=0
  while IFS='|' read -r verwacht sabotage; do
    [ -z "$verwacht" ] && continue
    n=$((n+1))
    res="$(meldingen "$sabotage")"
    if echo "$res" | grep -q "KG-meldingen geslaagd"; then
      echo "TEGENPROEF MELDINGEN $n NIET GEVANGEN ($verwacht): $sabotage"; fouten=$((fouten+1))
    elif echo "$res" | grep -qE "${verwacht}([^0-9]|$)"; then
      echo "tegenproef meldingen $n gevangen door $verwacht"
    else
      echo "TEGENPROEF MELDINGEN $n gevangen door een ander scenario dan $verwacht: $(echo "$res" | grep -m1 -oE 'KG-M[0-9]{2}[^"]*|sabotage:[^"]*' || echo "$res" | head -1)"; fouten=$((fouten+1))
    fi
  done < "$HERE/tegenproeven_meldingen.txt"
  uit="$(meldingen)"; echo "$uit" | grep -qF "$MELDINGEN_VERWACHT" || { echo "MELDINGEN NA TEGENPROEVEN MISLUKT"; exit 1; }
  echo "Tegenproeven meldingen gevangen: $((n-fouten)) van $n"
  [ "$fouten" -eq 0 ] || exit 1
fi

if [ "$GELIJKTIJDIG" = "1" ]; then
  INT="$HERE/integratie"
  [ -d "$INT/node_modules" ] || (cd "$INT" && npm ci --no-audit --no-fund)
  if [ -n "$DB_URL" ]; then doel=(env DB_URL="$DB_URL"); else doel=(env -u DB_URL PGHOST="$WORK" PGPORT="$PORT" PGUSER=postgres PGDATABASE=kg_basis); fi
  (cd "$INT" && "${doel[@]}" node --test --test-concurrency=1 --test-force-exit gelijktijdig.test.mjs meldingen.test.mjs)
  (cd "$INT" && "${doel[@]}" KG_TEGENPROEF=1 node --test --test-concurrency=1 --test-force-exit gelijktijdig.test.mjs meldingen.test.mjs)
fi
