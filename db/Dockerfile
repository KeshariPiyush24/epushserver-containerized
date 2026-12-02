FROM postgres:16-alpine
# Official postgres image runs everything in this folder on first start (empty data dir only).
COPY schema.sql /docker-entrypoint-initdb.d/01-schema.sql
