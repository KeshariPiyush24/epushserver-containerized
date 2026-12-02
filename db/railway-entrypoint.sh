#!/bin/sh
# Railway volumes contain lost+found at their root, which initdb rejects: keep data in a subfolder.
# RAILWAY_VOLUME_MOUNT_PATH is only set on Railway, so this is a no-op under Docker Compose.
[ -n "${RAILWAY_VOLUME_MOUNT_PATH:-}" ] && export PGDATA="$RAILWAY_VOLUME_MOUNT_PATH/pgdata"
exec docker-entrypoint.sh "$@"
