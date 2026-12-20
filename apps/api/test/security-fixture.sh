#!/bin/sh
set -eu
umask 077
export PGDATA=/var/lib/postgresql/18/fixture
mkdir -p "$PGDATA" /tmp/certs
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Disposable Security CA' -keyout /tmp/certs/ca.key -out /tmp/certs/ca.crt 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj '/CN=postgres' -keyout /tmp/certs/server.key -out /tmp/certs/server.csr 2>/dev/null
printf '%s\n' 'subjectAltName=DNS:postgres' >/tmp/certs/san
openssl x509 -req -in /tmp/certs/server.csr -CA /tmp/certs/ca.crt -CAkey /tmp/certs/ca.key -CAcreateserial -days 1 -extfile /tmp/certs/san -out /tmp/certs/server.crt 2>/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Wrong Disposable CA' -keyout /tmp/certs/wrong.key -out /tmp/certs/wrong.crt 2>/dev/null
chmod 0644 /tmp/certs/*.crt
printf '%s\n' 'SyntheticFixtureOnlyPassword' >/tmp/password
initdb --username=postgres --pwfile=/tmp/password --auth-local=trust --auth-host=scram-sha-256 --no-instructions >/tmp/init.log
rm /tmp/password
printf '%s\n' 'local all all trust' 'hostnossl all all all reject' 'hostssl artboard all all scram-sha-256' >"$PGDATA/pg_hba.conf"
exec postgres -c unix_socket_directories=/tmp -c listen_addresses='*' -c ssl=on -c ssl_min_protocol_version=TLSv1.3 -c ssl_cert_file=/tmp/certs/server.crt -c ssl_key_file=/tmp/certs/server.key -c max_connections=30 -c shared_buffers=64MB
