#!/usr/bin/env bash
# Applies supabase/migrations to a throwaway local Postgres (15+) with a stubbed auth
# schema, then runs the RLS smoke test. Usage: scripts/validate-migrations.sh
# Requires initdb/pg_ctl/psql on PATH or PG_BIN set. Run as a non-root user
# (or as root with a `postgres` system user available).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PG_BIN=${PG_BIN:-$(dirname "$(command -v pg_ctl 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/pg_ctl | tail -1)")}
WORK=$(mktemp -d /var/tmp/atlas-pg.XXXX)
PORT=${PORT:-5499}
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$WORK"
cp "$ROOT"/supabase/migrations/*.sql "$ROOT"/supabase/tests/local/*.sql "$WORK"/ && chmod -R a+r "$WORK"
trap 'run "$PG_BIN/pg_ctl -D $WORK/data stop -m fast" >/dev/null 2>&1 || true; rm -rf "$WORK"' EXIT
run "$PG_BIN/initdb -D $WORK/data -A trust" >/dev/null
run "$PG_BIN/pg_ctl -D $WORK/data -o '-p $PORT -k $WORK' -l $WORK/log start" >/dev/null
PSQL="psql -h $WORK -p $PORT -X -q -v ON_ERROR_STOP=1"
run "cd $WORK && $PSQL -f 00_supabase_stub.sql 2>/dev/null"
for f in "$WORK"/2026*.sql; do echo "apply $(basename "$f")"; run "$PSQL -f $f"; done
run "cd $WORK && psql -h $WORK -p $PORT -X -f 10_rls_smoke.sql"
