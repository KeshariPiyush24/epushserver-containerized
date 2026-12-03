#!/bin/sh
# First start only (empty data dir). Loads the schema as a normal, non-superuser role so the app and
# external tools (DataGrip...) never hold superuser rights.
# Without PGUSER (or PGUSER == POSTGRES_USER) it falls back to the old single-superuser setup.
set -e
unset PGHOST PGHOSTADDR   # Railway sets PGHOST to the private domain; init must use the unix socket
sql() { psql -v ON_ERROR_STOP=1 --no-psqlrc -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"; }

if [ -n "${PGUSER:-}" ] && [ "$PGUSER" != "$POSTGRES_USER" ]; then
  : "${PGPASSWORD:?PGPASSWORD is required when PGUSER is set}"
  sql -v app="$PGUSER" -v pw="$PGPASSWORD" -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE :"app" LOGIN PASSWORD :'pw';
ALTER DATABASE :"db" OWNER TO :"app";
ALTER SCHEMA public OWNER TO :"app";
SQL
  export PGOPTIONS="-c role=$PGUSER"   # everything below creates objects owned by the app role
  touch "$PGDATA/.epush-hardened"      # tells railway-entrypoint.sh to use db/pg_hba.conf
fi

sql -f /opt/epush/schema.sql
