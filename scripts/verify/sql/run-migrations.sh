#!/usr/bin/env bash
# Applies every migration, in order, onto a scratch PostgreSQL database that has
# minimal Supabase stubs (auth.users, auth.uid(), storage.*, net.*, cron.*, roles),
# then runs the *.test.sql files next to this script. Each test file asserts and
# RAISES on failure, so a non-zero exit means a real problem.
#
# Needs a PostgreSQL server you can create databases on. Use the standard PG*
# environment variables (PGHOST, PGUSER, PGPASSWORD…) or set PSQL to a custom
# command, e.g.  PSQL="sudo -u postgres psql"  ./run-migrations.sh
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRATIONS="$(cd "$HERE/../../../supabase/migrations" && pwd)"
PSQL="${PSQL:-psql}"
DB="${VERIFY_DB:-cr_royal_verify}"

$PSQL -q -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
run_file() { $PSQL -q -d "$DB" -v ON_ERROR_STOP=1 -f "$1"; }

run_file "$HERE/stubs.sql" 2>&1 | grep -v "wal_level\|HINT" || true
for f in "$MIGRATIONS"/*.sql; do
  # pg_net / pg_cron do not exist on vanilla PostgreSQL; their functions are stubbed instead.
  sed -E '/create extension if not exists (pg_net|pg_cron)/Id' "$f" > "$HERE/.current.sql"
  if run_file "$HERE/.current.sql" >/dev/null; then
    echo "ok    $(basename "$f")"
  else
    echo "FAIL  $(basename "$f")" >&2
    rm -f "$HERE/.current.sql"
    exit 1
  fi
done
rm -f "$HERE/.current.sql"

# Every test file gets its own copy of the freshly migrated database, so tests
# can seed whatever they like without colliding with each other. A failing test
# must make the whole script fail — never swallow it.
failed=0
for t in "$HERE"/*.test.sql; do
  TEST_DB="${DB}_test"
  $PSQL -q -d postgres -c "drop database if exists $TEST_DB" -c "create database $TEST_DB template $DB" >/dev/null 2>&1
  if $PSQL -q -d "$TEST_DB" -v ON_ERROR_STOP=1 -f "$t" >/dev/null; then
    echo "pass  $(basename "$t")"
  else
    echo "FAIL  $(basename "$t")" >&2
    failed=1
  fi
  $PSQL -q -d postgres -c "drop database if exists $TEST_DB" >/dev/null 2>&1
done
exit "$failed"
