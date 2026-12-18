#!/usr/bin/env bash
# beta-afronden en beta-verhuizen van begin tot eind op een eigen, losse stack (project_id thuisplanner_vervolg, poorten 5449x),
# en daarna de herstelproef van de gemaakte back-up (hersteltoets.sh). Raakt geen andere stack en geen online project.
#   bash thuisplanner/supabase/tests/integratie/beta-vervolg.sh
set -euo pipefail
KG="$(cd "$(dirname "$0")/../../.." && pwd)"
SUPA="${SUPABASE:-npx --yes supabase@2.117.0}"
ID=thuisplanner_vervolg
if [ -n "$(docker ps -aq --filter "name=_${ID}\$")" ]; then echo "GESTOPT: er draait al een stack $ID."; exit 1; fi
WERK="$(mktemp -d)"
opruimen() { (cd "$WERK" && $SUPA stop --workdir . --no-backup >/dev/null 2>&1) || true; rm -rf "$WERK"; }
trap opruimen EXIT
(cd "$KG" && node supabase/k1-lokaal.mjs >/dev/null)
mkdir -p "$WERK/supabase" "$WERK/exports"
cp -r "$KG/supabase/migrations" "$KG/supabase/functions" "$WERK/supabase/"
for f in .env seed.sql seed-lokaal.sql; do if [ -f "$KG/supabase/$f" ]; then cp "$KG/supabase/$f" "$WERK/supabase/"; fi; done
sed -i 's/5532\([0-9]\)/5449\1/g' "$WERK/supabase/functions/.env"
sed -i "s/supabase_kong_thuisplanner:/supabase_kong_$ID:/" "$WERK/supabase/seed-lokaal.sql"   # de opruimronde loopt via de gateway van deze stack
tr -d '\r' < "$KG/supabase/config.toml" | sed -e "s/^project_id = \"thuisplanner\"/project_id = \"$ID\"/" -e 's/5532\([0-9]\)/5449\1/g' > "$WERK/supabase/config.toml"
grep -q "project_id = \"$ID\"" "$WERK/supabase/config.toml"
(cd "$WERK" && $SUPA start --workdir . -x studio,imgproxy,logflare,vector,supavisor,postgres-meta,realtime > "$WERK/start.log" 2>&1) || { tail -20 "$WERK/start.log"; exit 1; }
eval "$(cd "$WERK" && $SUPA status --workdir . -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY|DB_URL)=')"
export API_URL ANON_KEY SERVICE_ROLE_KEY DB_URL EIGEN_STACK=1 DB_CONTAINER="supabase_db_$ID"
WERKMAP="$(cd "$WERK/exports" && (pwd -W 2>/dev/null || pwd))"; export WERKMAP
# Zoals een nieuw Supabase-project: de service-rol heeft geen rechten op de tabellen in public.
docker exec "$DB_CONTAINER" psql -q -U postgres -d postgres -c 'revoke all on all tables in schema public from service_role'
cd "$KG/supabase/tests/integratie"
[ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null
node --test --test-concurrency=1 --test-force-exit beta-vervolg.mjs
echo "== De herstelproef van de back-up (aparte stack)"
{ read -r MAP; read -r SOM; } < "$WERK/exports/backup.txt"
bash "$KG/supabase/staging/hersteltoets.sh" "$MAP" "$SOM"
