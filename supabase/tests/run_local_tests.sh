#!/usr/bin/env bash
# Lokalni test baze na privremenom Postgresu (Linux, macOS ili Windows preko WSL).
# Pokreće migracije 001 do 007 i testove baze (phase1, 3, 5, 6 i 10). Ništa ne dira u tvoj Supabase. Ništa ne dira u tvoj Supabase.
# Potrebno: instaliran PostgreSQL 15+ (server i contrib). Ako initdb nije na PATH-u: PGBIN=/putanja/do/bin
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); SUP=$HERE/..
PGBIN=${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | sort -V | tail -1)")}
PORT=${PGPORT:-54399}
WORK=$(mktemp -d /var/tmp/parking-pgtest.XXXXXX); chmod 777 "$WORK"
if [ "$(id -u)" = 0 ]; then as() { su postgres -c "$*"; }; else as() { bash -c "$*"; }; fi
cleanup() { as "$PGBIN/pg_ctl -D $WORK/data -m fast stop >/dev/null 2>&1" || true; rm -rf "$WORK"; }
trap cleanup EXIT
as "$PGBIN/initdb -D $WORK/data -U postgres -A trust >/dev/null"
as "$PGBIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK -c listen_addresses=' -l $WORK/log -w start >/dev/null"
PSQL="psql -h $WORK -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f "$HERE/stubs.sql"
# Ako je PostGIS instaliran, testiramo pravi (zone na karti rade); ako nije, koristimo zamjene i taj dio preskačemo.
GIS=$(psql -h "$WORK" -p $PORT -U postgres -Atc "select count(*) from pg_available_extensions where name = 'postgis'")
if [ -n "${NO_POSTGIS:-}" ]; then GIS=0; fi   # NO_POSTGIS=1 bash ... prisiljava varijantu sa zamjenama
if [ "$GIS" = "1" ]; then
  echo "PostGIS: DA (pravi PostGIS, testiraju se i zone na karti)"
  $PSQL -c "create schema extensions; create extension postgis schema extensions; grant usage on schema extensions to anon, authenticated; alter database postgres set search_path = \"\$user\", public, extensions;"
  cp "$SUP/migrations/001_init.sql" "$WORK/001_local.sql"
else
  echo "PostGIS: NE (zamjene; migracija 008 i phase9 testovi se PRESKACU. Instaliraj postgresql-NN-postgis-3 za potpunu provjeru)"
  $PSQL -f "$HERE/stubs_postgis.sql"
  sed -e '/create extension if not exists postgis/d' -e 's/geography(MultiPolygon, 4326)/geography/' \
      "$SUP/migrations/001_init.sql" > "$WORK/001_local.sql"
fi
$PSQL -f "$WORK/001_local.sql"
$PSQL -f "$SUP/seed.sql"
$PSQL -f "$SUP/migrations/002_staff_permits.sql"
$PSQL -f "$SUP/seed_permits.sql"
$PSQL -f "$SUP/migrations/003_phase3_screens.sql"
$PSQL -f "$SUP/migrations/004_violations.sql"
$PSQL -f "$SUP/migrations/005_zone_edit.sql"
$PSQL -f "$SUP/migrations/006_security_lockdown.sql"
$PSQL -f "$SUP/migrations/007_sync_live_state.sql"
TESTS="phase1 phase3 phase5 phase6"
TESTS="$TESTS phase10"
(for T in $TESTS; do psql -h "$WORK" -p $PORT -U postgres -f "$HERE/${T}_test.sql" 2>&1; done) \
  | grep -E "PASS|FAIL|ERROR|^===" | sed -E 's/^psql:[^ ]+ //; s/^NOTICE:  //' | tee "$WORK/result.txt"
if [ -n "${EXTRA_SQL:-}" ]; then echo "== EXTRA_SQL"; psql -h "$WORK" -p $PORT -U postgres -At -f "$EXTRA_SQL" | head -c 4000; echo; fi
echo "----"; echo "PASS: $(grep -c '^PASS' "$WORK/result.txt")   FAIL: $(grep -c '^FAIL' "$WORK/result.txt")"
! grep -qE '^(FAIL|ERROR)' "$WORK/result.txt"
