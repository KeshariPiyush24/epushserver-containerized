# ePush Server (eSSL) — Docker

The official eSSL ePush Server (Java/Tomcat web app) + PostgreSQL, packaged so it starts with one command on any host that runs Docker: Linux, macOS or Windows, on x86-64 or ARM. Biometric devices push attendance logs to it; you view them in the web UI or read them from PostgreSQL.

## Quick start

```bash
git clone <this-repo> && cd epushserver-containerized
docker compose up -d --build
```

First start takes about a minute (PostgreSQL imports the schema, then the app boots). Then open:

| What | URL |
|---|---|
| Web UI | `http://<server-ip>:8080/iclock/` |
| Default login | `root` / `root` — **change it** (Admin → User Info) |

It works with no configuration. To change anything, copy `.env.example` to `.env` and edit it.

**Requirements:** Docker with Compose v2 (`docker compose`), about 2 GB free RAM. On Windows use Docker Desktop in Linux-containers mode (WSL2).

## Configuration (all via `.env`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_PORT` | `8080` | Host port for the web UI **and** devices |
| `TZ` | `Asia/Kolkata` | Timezone of the app and DB containers |
| `DB_NAME` | `epushserver` | PostgreSQL database name |
| `DB_USER` | `epush` | PostgreSQL user (also its superuser) |
| `DB_PASSWORD` | `epush` | PostgreSQL password — **change before exposing the server** |
| `JAVA_OPTS` | `-Xms256m -Xmx1g -XX:+ExitOnOutOfMemoryError` | Tomcat JVM options (heap) |
| `DB_UI_PORT` | `8081` | Adminer (DB web UI) host port, optional tool |

On start, `docker/entrypoint.sh` writes the app's `databaseconfig.properties` from these values and waits for PostgreSQL, so no file editing is needed.

> `DB_NAME`, `DB_USER` and `DB_PASSWORD` are applied to PostgreSQL **only on first start** (empty volume). To change them later, change them inside PostgreSQL too, or wipe the volume (see below).

## Connect a device

On the device (Comm / Cloud Server / ADMS menu — wording varies):

- Server address: IP or hostname of this server
- Server port: `APP_PORT` (default `8080`)
- Enable the server push / ePush option

Then in the web UI add the device under **Device Management → Device Info**. The **Serial Number is mandatory** and must match the device. For India use time zone `330` (minutes). Devices talk to `/iclock/*.aspx`. The full vendor manual is in [`docs/ePushServer-manual.pdf`](docs/ePushServer-manual.pdf).

Open `APP_PORT` in your firewall / security group for the device network. PostgreSQL is not published to the host by default.

Punches land in monthly tables named `devicelogs_<month>_<year>` (e.g. `devicelogs_12_2026`).

## Everyday commands

```bash
docker compose logs -f web                 # app logs
docker compose ps                          # status (both services have healthchecks)
docker compose --profile tools up -d       # also start Adminer on DB_UI_PORT
docker compose up -d --build               # apply .env / code changes
docker compose down                        # stop, keep data
docker compose down -v                     # stop and DELETE all data (fresh DB on next start)
```

Backup / restore the database:

```bash
docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup.sql
docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" "$POSTGRES_DB"' < backup.sql
```

Restore into a fresh database (`down -v` first); restoring over existing tables will error.

Persisted in named volumes: PostgreSQL data, device working files, attendance photos.

## Layout

```
Dockerfile, docker-compose.yml, .env.example
docker/entrypoint.sh   renders DB config from env, waits for PostgreSQL, starts Tomcat
app/iclock/            the eSSL web app (from eSSL's ePushserver download)
db/                    PostgreSQL image: eSSL's schema, auto-imported on first start
docs/                  eSSL user manual
```

## Notes and limits

- PostgreSQL only. The app also supports MySQL, SQL Server and Oracle; those are not wired up here and their JDBC drivers were removed from the app.
- The bundled PostgreSQL JDBC driver was upgraded (42.1.4 → 42.7.4). The original cannot talk to PostgreSQL 14+ (SCRAM auth).
- `app/iclock/WEB-INF/web.xml` holds extra vendor tuning (thread pools, log batch sizes). Not exposed as env vars; edit and rebuild if you need it.
- The app is eSSL's proprietary software. Keep this repo private unless eSSL's terms allow redistribution.
- Default passwords (`root`/`root` for the app, `epush` for the DB) are for first boot only. Change them before exposing the server to the internet. Put a TLS reverse proxy in front for HTTPS; devices on old firmware usually need plain HTTP.
