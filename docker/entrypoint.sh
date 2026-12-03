#!/usr/bin/env bash
# Renders the eSSL app's DB config from env vars, waits for PostgreSQL, then starts Tomcat.
set -euo pipefail

CONF=/usr/local/tomcat/webapps/iclock/WEB-INF/databaseconfig.properties

# DB_CONNECT=5 selects PostgreSQL. The other engines' lines are required by the app but unused.
cat > "$CONF" <<EOF
DB_CONNECT=5

DB_DRIVER_MSSQL=com.microsoft.sqlserver.jdbc.SQLServerDriver
DB_URL_MSSQL=jdbc:sqlserver://localhost:1433;database=unused
DB_USERNAME_MSSQL=unused
DB_PASSWORD_MSSQL=unused

DB_DRIVER_MYSQL=com.mysql.jdbc.Driver
DB_URL_MYSQL=jdbc:mysql://localhost:3306/unused
DB_USERNAME_MYSQL=unused
DB_PASSWORD_MYSQL=unused

DB_DRIVER_ORASQL=oracle.jdbc.driver.OracleDriver
DB_URL_ORASQL=jdbc:oracle:thin:@localhost:1521/XE
DB_USERNAME_ORASQL=unused
DB_PASSWORD_ORASQL=unused

DB_DRIVER_POSTGRESQL=org.postgresql.Driver
DB_URL_POSTGRESQL=jdbc:postgresql://${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=require
DB_USERNAME_POSTGRESQL=${DB_USER}
DB_PASSWORD_POSTGRESQL=${DB_PASSWORD}
EOF

APP=/usr/local/tomcat/webapps/iclock

# Optional single-volume mode for platforms that allow one volume per service (e.g. Railway):
# mount one volume and set DATA_DIR (Railway's RAILWAY_VOLUME_MOUNT_PATH is used automatically).
# Neither is set under Compose = nothing happens.
DATA_DIR="${DATA_DIR:-${RAILWAY_VOLUME_MOUNT_PATH:-}}"
if [ -n "${DATA_DIR:-}" ]; then
  for d in WEB-INF/DeviceInfo img/LogImage img/LogImageBL; do
    t="$DATA_DIR/${d//\//_}"
    if [ ! -L "$APP/$d" ]; then
      mkdir -p "$t"
      cp -a "$APP/$d/." "$t/"       # keep the subfolders the app expects
      rm -rf "${APP:?}/$d"
      ln -s "$t" "$APP/$d"
    fi
  done
  # Tomcat only serves files behind symlinks (attendance photos) when linking is allowed.
  mkdir -p "$APP/META-INF"
  echo '<Context><Resources allowLinking="true"/></Context>' > "$APP/META-INF/context.xml"
fi

touch "$APP/WEB-INF/logfile.txt"

echo "Waiting for PostgreSQL at ${DB_HOST}:${DB_PORT} ..."
for i in $(seq 1 60); do
  if (exec 3<>"/dev/tcp/${DB_HOST}/${DB_PORT}") 2>/dev/null; then echo "PostgreSQL reachable."; break; fi
  [ "$i" = 60 ] && { echo "PostgreSQL not reachable after 120s, starting anyway." >&2; break; }
  sleep 2
done

# First start: replace the vendor's default root/root web login with ADMIN_USERNAME / ADMIN_PASSWORD (password random if unset,
# printed below). Only runs while the vendor's default hash is still in place, so a password changed in the UI is never overwritten.
# shortcut: changing ADMIN_* later has no effect; change the login in the web UI (Admin -> User Info).
DEFAULT_HASH=63A9F0EA7BB98050796B649E85481845
dbsql() { PGHOST="$DB_HOST" PGPORT="$DB_PORT" PGDATABASE="$DB_NAME" PGUSER="$DB_USER" PGPASSWORD="$DB_PASSWORD" PGSSLMODE=require \
  psql -v ON_ERROR_STOP=1 --no-psqlrc -tA "$@"; }
if [ "$(dbsql -c "SELECT count(*) FROM users WHERE loginpassword='$DEFAULT_HASH'" 2>/dev/null || true)" = 1 ]; then
  ADMIN_USERNAME="${ADMIN_USERNAME:-root}"
  if [ -z "${ADMIN_PASSWORD:-}" ]; then
    ADMIN_PASSWORD=$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 16 || true)
    echo "=== ePush web UI login: $ADMIN_USERNAME / $ADMIN_PASSWORD  (set ADMIN_PASSWORD to choose your own) ==="
  fi
  if dbsql -v u="$ADMIN_USERNAME" -v pw="$ADMIN_PASSWORD" >/dev/null <<'SQL'
UPDATE users SET loginname = :'u', loginpassword = upper(md5(:'pw')) WHERE loginpassword = '63A9F0EA7BB98050796B649E85481845';
SQL
  then echo "Web UI admin login set for user $ADMIN_USERNAME."
  else echo "WARNING: could not set the web UI admin login; the default root/root login is still active." >&2
  fi
fi

# JAVA_OPTS (heap) and TZ come from the environment; Tomcat's catalina.sh reads JAVA_OPTS itself.
export JAVA_OPTS="${JAVA_OPTS} -Duser.timezone=${TZ}"
# Run Tomcat unprivileged. Volumes (Railway's are root-owned) are fixed up here while still root.
chown -R tomcat:tomcat "$APP" /usr/local/tomcat/logs /usr/local/tomcat/temp /usr/local/tomcat/work ${DATA_DIR:+"$DATA_DIR"}
exec setpriv --reuid=tomcat --regid=tomcat --init-groups "$@"
