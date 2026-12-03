# ePush Server (eSSL) — Docker

[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/epushserver)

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
| Login | `ADMIN_USERNAME` (default `root`) / a random password printed once in `docker compose logs web` (or the `ADMIN_PASSWORD` you set). Change it in Admin → User Info |

It works with no configuration. To change anything, copy `.env.example` to `.env` and edit it.

**Requirements:** Docker with Compose v2 (`docker compose`), about 2 GB free RAM. On Windows use Docker Desktop in Linux-containers mode (WSL2).

## Configuration (all via `.env`)

| Variable | Default | Purpose |
|---|---|---|
| `APP_PORT` | `8080` | Host port for the web UI **and** devices |
| `TZ` | `Asia/Kolkata` | Timezone of the app and DB containers |
| `DB_NAME` | `epushserver` | PostgreSQL database name |
| `DB_USER` | `epush` | PostgreSQL role the app and DB tools use. Owns the database, is **not** a superuser |
| `ADMIN_USERNAME` | `root` | Web UI admin login name, set on first start only |
| `ADMIN_PASSWORD` | random | Web UI admin password, set on first start only. Empty = random, printed in the `web` log |
| `DB_PASSWORD` | `epush` | PostgreSQL password — **change before exposing the server** |
| `JAVA_OPTS` | `-Xms256m -Xmx1g -XX:+ExitOnOutOfMemoryError` | Tomcat JVM options (heap) |
| `DB_BIND` | `127.0.0.1` | Interface PostgreSQL is published on. `0.0.0.0` lets other machines connect |
| `DB_PUBLISH_PORT` | `5432` | Host port for PostgreSQL |
| `DB_UI_PORT` | `8081` | Adminer (DB web UI) host port, optional tool |
| `DB_UI_BIND` | `127.0.0.1` | Interface Adminer listens on. `0.0.0.0` exposes it to the network |

On start, `docker/entrypoint.sh` writes the app's `databaseconfig.properties` from these values and waits for PostgreSQL, so no file editing is needed.

> `DB_NAME`, `DB_USER` and `DB_PASSWORD` are applied to PostgreSQL **only on first start** (empty volume). To change them later, change them inside PostgreSQL too, or wipe the volume (see below).

## Connect a device

On the device (Comm / Cloud Server / ADMS menu — wording varies):

- Server address: IP or hostname of this server
- Server port: `APP_PORT` (default `8080`)
- Enable the server push / ePush option

Then in the web UI add the device under **Device Management → Device Info**. The **Serial Number is mandatory** and must match the device. For India use time zone `330` (minutes). Devices talk to `/iclock/*.aspx`. The full vendor manual is in [`docs/ePushServer-manual.pdf`](docs/ePushServer-manual.pdf).

Open `APP_PORT` in your firewall / security group for the device network. PostgreSQL is published on `127.0.0.1:5432` only; see [Connect a database tool](#connect-a-database-tool).

Punches land in monthly tables named `devicelogs_<month>_<year>` (e.g. `devicelogs_12_2026`).

## Connect a database tool

Works with any PostgreSQL client: DataGrip / IntelliJ IDEA (Database tool window), DBeaver, pgAdmin, `psql`. (The database is PostgreSQL, so MySQL-only tools such as MySQL Workbench will not connect.) Network connections must use TLS (self-signed certificate: SSL mode `require`, not `verify-full`) and the app role; plaintext connections and the internal `postgres` superuser are refused. The superuser is only reachable inside the container: `docker compose exec db psql -U postgres`.

| Setup | Host | Port | Database / User / Password |
|---|---|---|---|
| Compose, same machine | `localhost` | `DB_PUBLISH_PORT` (5432) | `DB_NAME` / `DB_USER` / `DB_PASSWORD` |
| Compose, other machine | server IP | `DB_PUBLISH_PORT` | same; first set `DB_BIND=0.0.0.0` and a strong `DB_PASSWORD`, open the port in the firewall |
| Railway | `RAILWAY_TCP_PROXY_DOMAIN` of `epush-db` | `RAILWAY_TCP_PROXY_PORT` | `POSTGRES_DB` / `PGUSER` / `PGPASSWORD` |

On Railway the `epush-db` service also exposes the usual variables: `DATABASE_URL` (private network, for other services), `DATABASE_PUBLIC_URL` (paste into DataGrip: *New → Data Source → PostgreSQL → URL*), and `PGHOST` / `PGPORT` / `PGUSER` / `PGPASSWORD` / `PGDATABASE`. Anyone with the public URL can reach the database, so do not share it, and remove the TCP proxy on `epush-db` if you do not need outside access.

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

## Crashes, restarts and reboots

- **Auto-restart:** both services use `restart: unless-stopped`. If a container crashes, or the server reboots, Docker starts them again. This needs the Docker service itself to start on boot: on Linux run `sudo systemctl enable docker` once (Docker Desktop: enable "Start Docker Desktop when you sign in"). A container you stopped yourself (`docker compose stop` / `docker stop`) stays stopped until you start it.
- **Out-of-memory:** the JVM is started with `-XX:+ExitOnOutOfMemoryError`, so a Java out-of-memory makes the container exit and restart instead of hanging half-alive.
- **Data survives:** everything that matters is in named volumes (`pg-data`, `device-files`, `log-images`, `log-images-bl`). `docker compose down`, `up --build`, image upgrades, crashes and reboots keep them. Only `docker compose down -v` (or `docker volume rm`) deletes data.
- **The schema is loaded once.** `db/schema.sql` runs only when PostgreSQL starts with an **empty** data volume (the very first start, or after `down -v`). On every later start PostgreSQL logs `Database directory appears to contain a database; Skipping initialization` and the file is ignored, so it can never overwrite or duplicate your data. Changing `db/schema.sql` later has no effect on an existing database.
- **Logs are capped** at 3 × 10 MB per container, so they cannot fill the disk.
- **Backups:** volumes protect against crashes, not against disk loss or deleting the volume. Take regular dumps and copy them off the server, e.g. a daily cron job:

  ```bash
  0 2 * * * cd /opt/epushserver && docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > /var/backups/epush-$(date +\%F).sql.gz
  ```

## Deploy on Railway (optional)

Railway ignores `docker-compose.yml`, so `.railway/railway.ts` describes the same stack as two Railway services (`epush-db` from `db/`, `epushserver` from the root Dockerfile), the same stack as the one-click template above. Docker Compose on a VPS/EC2 is unaffected: Railway-only behaviour switches on only when `DATA_DIR` or Railway's `RAILWAY_VOLUME_MOUNT_PATH` is set (Railway sets the latter; Compose never does).

What differs from Compose, and how it is handled:

| Compose | Railway |
|---|---|
| 3 volumes on `web` | Railway allows 1 volume per service. The entrypoint symlinks the three app folders into the one volume mounted at `/data` |
| Postgres data volume | Fresh Railway volumes contain `lost+found`, so `PGDATA` points at a subfolder |
| `restart:` + Docker healthcheck | Restart policy `ALWAYS` + deploy-time healthcheck on `/iclock/` (Railway does not monitor continuously) |
| Port `APP_PORT` | A TCP Proxy on port 8080 for devices; a generated domain (HTTPS) for the web UI only |

Steps (needs the [Railway CLI](https://docs.railway.com/cli) and the repo pushed to GitHub):

```bash
# 1. In .railway/railway.ts set REPO to "<your-github-user>/<this-repo>"
cd .railway && npm install && cd ..
railway login && railway init --name epushserver
railway config plan          # review
railway config apply
# 2. Public HTTPS URL for the web UI (the DB and web UI passwords are generated by the apply above; read `ADMIN_USERNAME` and `ADMIN_PASSWORD` on the `epushserver` service for the web login)
railway domain --service epushserver
```

Point devices at the **TCP Proxy** host and port shown on the `epushserver` service (Settings → Networking, also `RAILWAY_TCP_PROXY_DOMAIN` / `RAILWAY_TCP_PROXY_PORT`), not at the HTTPS domain. Railway's proxy port is random and has no fixed IP: use it only if your device accepts a hostname plus any port, otherwise use a VPS.

Limits: redeploying a service that has a volume causes a short downtime; volume size is capped by your plan (Hobby 5 GB); Railway volume backups do not replace the `pg_dump` cron above. This path was deployed to a scratch Railway project (since deleted) from the local `db/` and root Dockerfiles with the same variables as `railway.ts`: the public `DATABASE_PUBLIC_URL` connected over TLS as the non-superuser role, plaintext and the superuser were refused, and the web UI logged in with the generated admin password (the admin variables were then moved from `epush-db` to `epushserver`; the random lowercase `secret(12, alphabet)` username syntax was checked on Railway separately, and the new first-start login logic was tested locally). The IaC file itself (`config apply`) was only evaluated offline (`config plan`), not applied.

## Layout

```
Dockerfile, docker-compose.yml, .env.example
docker/entrypoint.sh   renders DB config from env, waits for PostgreSQL, starts Tomcat
.railway/railway.ts    optional Railway deployment definition (ignored by Compose)
app/iclock/            the eSSL web app (from eSSL's ePushserver download)
db/                    PostgreSQL image: eSSL's schema, auto-imported on first start
docs/                  eSSL user manual
```

## Notes and limits

- PostgreSQL only. The app also supports MySQL, SQL Server and Oracle; those are not wired up here and their JDBC drivers were removed from the app.
- The bundled PostgreSQL JDBC driver was upgraded (42.1.4 → 42.7.4). The original cannot talk to PostgreSQL 14+ (SCRAM auth).
- `app/iclock/WEB-INF/web.xml` holds extra vendor tuning (thread pools, log batch sizes). Not exposed as env vars; edit and rebuild if you need it.
- The app is eSSL's proprietary software. Keep this repo private unless eSSL's terms allow redistribution.
- The DB password defaults to `epush`: change `DB_PASSWORD` before exposing the database (`DB_BIND=0.0.0.0`). Docker publishes ports around `ufw`/`iptables` on Linux, so use a cloud security group or keep the default `127.0.0.1` and an SSH tunnel.
- **Upgrading an existing install:** databases created before role separation keep their old single-superuser setup and default `pg_hba` (the db log says `legacy`). To harden one, back it up (`pg_dump` above), `docker compose down -v`, `up -d --build`, restore. The web login is applied by the `web` container, so it works for those too: while the vendor's default `root`/`root` is still in place, the next `web` start replaces it with `ADMIN_USERNAME` and a random (or your) `ADMIN_PASSWORD`, printed in `docker compose logs web`. A login you already changed is never touched.
- Tomcat runs as an unprivileged user; the container starts as root only to fix volume ownership. Put a TLS reverse proxy in front for HTTPS; devices on old firmware usually need plain HTTP.
