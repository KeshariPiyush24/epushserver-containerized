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

# ── CoreOne sync role ──────────────────────────────────────────────────────
# Password from COREONE_SYNC_PASSWORD env var (random default for local dev).
COREONE_SYNC_PW="${COREONE_SYNC_PASSWORD:-coreone_sync_change_me}"
sql -v csync_password="$COREONE_SYNC_PW" <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'coreone_sync') THEN
    EXECUTE format('CREATE ROLE coreone_sync LOGIN PASSWORD %L', :'csync_password');
  END IF;
END $$;
GRANT USAGE ON SCHEMA public TO coreone_sync;
GRANT SELECT (deviceid, serialnumber, lastping) ON devices TO coreone_sync;
GRANT SELECT (employeecodeindevice, employeename, employeerfidnumber, employeedevicepassword,
              employeedevicegroup) ON employees TO coreone_sync;
GRANT INSERT (employeename, employeecode, stringcode, numericcode, gender, companyid, departmentid,
              categoryid, employeecodeindevice, employementtype, status, recordstatus)
  ON employees TO coreone_sync;
GRANT UPDATE (employeename) ON employees TO coreone_sync;
GRANT USAGE ON SEQUENCE employees_employeeid_seq TO coreone_sync;
GRANT SELECT (devicecommandid, status) ON devicecommands TO coreone_sync;
GRANT INSERT (title, devicecommand, serialnumber, status, type, creationdate)
  ON devicecommands TO coreone_sync;
GRANT USAGE ON SEQUENCE devicecommands_devicecommandid_seq TO coreone_sync;
GRANT SELECT ON devicelogs TO coreone_sync;
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename ~ '^devicelogs_[0-9]{2}_[0-9]{4}$' LOOP
    EXECUTE format('GRANT SELECT ON %I TO coreone_sync', t);
  END LOOP;
END $$;
ALTER DEFAULT PRIVILEGES FOR ROLE epush IN SCHEMA public GRANT SELECT ON TABLES TO coreone_sync;
SQL
