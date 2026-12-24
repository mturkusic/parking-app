#!/usr/bin/env bash
# Lokalni test baze na privremenom Postgresu (Linux, macOS ili Windows preko WSL).
# Pokreće 001 + seed + 002 + seed_permits + 003 + 004 + 005, pa phase1, phase3, phase5 i phase6 testove. Ništa ne dira u tvoj Supabase.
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
# 001 koristi PostGIS tipove; lokalno ih zamjenjujemo običnim tekstom
sed -e '/create extension if not exists postgis/d' -e 's/geography(MultiPolygon, 4326)/geography/' \
    "$SUP/migrations/001_init.sql" > "$WORK/001_local.sql"
$PSQL -f "$WORK/001_local.sql"
$PSQL -f "$SUP/seed.sql"
$PSQL -f "$SUP/migrations/002_staff_permits.sql"
$PSQL -f "$SUP/seed_permits.sql"
$PSQL -f "$SUP/migrations/003_phase3_screens.sql"
$PSQL -f "$SUP/migrations/004_violations.sql"
$PSQL -f "$SUP/migrations/005_zone_edit.sql"
(psql -h "$WORK" -p $PORT -U postgres -f "$HERE/phase1_test.sql" 2>&1; psql -h "$WORK" -p $PORT -U postgres -f "$HERE/phase3_test.sql" 2>&1; psql -h "$WORK" -p $PORT -U postgres -f "$HERE/phase5_test.sql" 2>&1; psql -h "$WORK" -p $PORT -U postgres -f "$HERE/phase6_test.sql" 2>&1) \
  | grep -E "PASS|FAIL|ERROR|^===" | sed -E 's/^psql:[^ ]+ //; s/^NOTICE:  //' | tee "$WORK/result.txt"
echo "----"; echo "PASS: $(grep -c '^PASS' "$WORK/result.txt")   FAIL: $(grep -c '^FAIL' "$WORK/result.txt")"
! grep -qE '^(FAIL|ERROR)' "$WORK/result.txt"
