FROM postgres:16-alpine
# openssl: the entrypoint generates a self-signed TLS cert for external clients.
RUN apk add --no-cache openssl
# Defaults so platforms without a .env (e.g. a Railway template) need no variables; Compose overrides them.
ENV POSTGRES_DB=epushserver POSTGRES_USER=postgres
# Official postgres image runs init scripts from this folder on first start (empty data dir only).
COPY schema.sql /opt/epush/schema.sql
COPY init-app.sh /docker-entrypoint-initdb.d/01-init-app.sh
COPY pg_hba.conf /opt/epush/pg_hba.conf
COPY railway-entrypoint.sh /usr/local/bin/railway-entrypoint.sh
RUN chmod +x /usr/local/bin/railway-entrypoint.sh /docker-entrypoint-initdb.d/01-init-app.sh
ENTRYPOINT ["railway-entrypoint.sh"]
CMD ["postgres"]
