#!/bin/sh
# Railway volumes contain lost+found at their root, which initdb rejects: keep data in a subfolder.
# RAILWAY_VOLUME_MOUNT_PATH is only set on Railway, so this is a no-op under Docker Compose.
[ -n "${RAILWAY_VOLUME_MOUNT_PATH:-}" ] && export PGDATA="$RAILWAY_VOLUME_MOUNT_PATH/pgdata"
# TLS for external clients (DataGrip, DBeaver, psql...): self-signed cert regenerated each start, so clients
# connect with sslmode=require. shortcut: no CA-signed cert, mount your own and pass ssl_cert_file for verify-full.
mkdir -p /tmp/ssl && openssl req -x509 -nodes -newkey rsa:2048 -days 3650 -subj "/CN=epush-db" \
  -keyout /tmp/ssl/server.key -out /tmp/ssl/server.crt 2>/dev/null &&
  chown postgres /tmp/ssl/server.key && chmod 600 /tmp/ssl/server.key &&
  set -- "$@" -c ssl=on -c ssl_cert_file=/tmp/ssl/server.crt -c ssl_key_file=/tmp/ssl/server.key
exec docker-entrypoint.sh "$@"
