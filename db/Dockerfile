FROM postgres:16-alpine
# openssl: the entrypoint generates a self-signed TLS cert for external clients.
RUN apk add --no-cache openssl
# Defaults so platforms without a .env (e.g. a Railway template) need no variables; Compose overrides them.
ENV POSTGRES_DB=epushserver POSTGRES_USER=epush
# Official postgres image runs everything in this folder on first start (empty data dir only).
COPY schema.sql /docker-entrypoint-initdb.d/01-schema.sql
COPY railway-entrypoint.sh /usr/local/bin/railway-entrypoint.sh
RUN chmod +x /usr/local/bin/railway-entrypoint.sh
ENTRYPOINT ["railway-entrypoint.sh"]
CMD ["postgres"]
