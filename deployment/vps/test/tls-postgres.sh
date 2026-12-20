#!/bin/sh
set -eu
# TEST keys only, created at runtime in task-owned disposable volumes.
mkdir -p /server-certs /fixture-ca
if [ ! -f /server-certs/server.key ]; then
  umask 077
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=ArtBoard Disposable CA" -keyout /server-certs/ca.key -out /fixture-ca/postgresql-ca.crt 2>/dev/null
  openssl req -newkey rsa:2048 -nodes -subj "/CN=postgres" -keyout /server-certs/server.key -out /server-certs/server.csr 2>/dev/null
  printf '%s\n' 'subjectAltName=DNS:postgres,DNS:localhost,IP:127.0.0.1' > /server-certs/san.ext
  openssl x509 -req -in /server-certs/server.csr -CA /fixture-ca/postgresql-ca.crt -CAkey /server-certs/ca.key -CAcreateserial -days 1 -extfile /server-certs/san.ext -out /server-certs/server.crt 2>/dev/null
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj "/CN=Wrong Disposable CA" -keyout /server-certs/wrong-ca.key -out /fixture-ca/wrong-ca.crt 2>/dev/null
fi
chmod 0644 /fixture-ca/*.crt /server-certs/server.crt
chown postgres:postgres /server-certs/server.key
chmod 0600 /server-certs/server.key
printf '%s\n' 'local all all trust' 'hostnossl all all all reject' 'hostssl artboard artboard_app all scram-sha-256' 'hostssl artboard artboard_migrator all scram-sha-256' 'hostssl artboard artboard_bootstrap all scram-sha-256' > /server-certs/pg_hba.conf
chmod 0644 /server-certs/pg_hba.conf
# Do not leak the key-creation umask into PostgreSQL 18's parent PGDATA mkdir.
umask 022
exec /usr/local/bin/docker-entrypoint.sh postgres -c ssl=on -c ssl_min_protocol_version=TLSv1.3 -c ssl_cert_file=/server-certs/server.crt -c ssl_key_file=/server-certs/server.key -c hba_file=/server-certs/pg_hba.conf -c password_encryption=scram-sha-256
