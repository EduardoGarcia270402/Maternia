#!/bin/sh
# Una base y un usuario por microservicio: cada servicio solo ve sus propias tablas.
set -e
for svc in identidad clinico comunicaciones; do
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres <<SQL
CREATE ROLE $svc LOGIN PASSWORD 'local_${svc}_dev';
CREATE DATABASE maternia_$svc OWNER $svc;
SQL
done
