# PostgreSQL TLS — administrator handoff

19.12.2026. Plan for a later approved VPS change; no real keys, server access or
configuration changes were made. Application baseline e678160, Phase 1 worktree.

## Certificate contract

- Client trust: PEM X.509 CA certificates (`BEGIN CERTIFICATE`), root and, if
  needed, intermediate certificates. Never a private key or a leaf pinned as CA.
- Server certificate: PEM, leaf first, followed by intermediates. The private key
  must match the leaf. Keep root/intermediate signing keys offline, outside VPS
  application containers and source checkout.
- Required identity for the current raw URL: **IP SAN 172.29.10.1**. CN alone or
  `DNS:172.29.10.1` is insufficient for an IP connection. A DNS SAN is required
  only if the approved URL actually uses that DNS name. Do not replace the URL
  host merely to bypass an identity mismatch. Confirm the real bridge gateway.
- CA extensions: critical `basicConstraints=CA:TRUE`, critical
  `keyUsage=keyCertSign,cRLSign`; suitable path length for the CA hierarchy.
  Leaf: `CA:FALSE`, `extendedKeyUsage=serverAuth`, `digitalSignature`; RSA TLS
  certificates may also include `keyEncipherment`. Include SAN, SKI/AKI and a
  current validity interval. Use the administrator's approved key algorithms.
- Suggested operational policy, not a built-in application rule: CA 3–5 years,
  server leaf 90–365 days, renewal alert at 30 days. Plan emergency revocation
  and CA rotation separately; this code does not implement CRL fetching.

## Ownership, paths and ENV

Server key: postgres-owned 0600 in a protected server-only directory; alternatively
root-owned 0640 with only the PostgreSQL service group allowed to read it.
Server certificate/chain may be 0644 in that protected directory. CA signing keys
never belong there. No broad chmod/chown or Docker group membership is needed.

Host application configuration is root:root 0700 at `/etc/artboard/application`;
ENV files 0600. Compose runs in the approved privileged deployment context that
can read these files. Application users do not read host ENV files directly.

Only public trust material is mounted, identically for API, migrator and bootstrap:

```text
host:      /etc/artboard/application/tls/postgresql-ca.crt
container: /run/artboard-certs/postgresql-ca.crt (read-only)
```

The file may be root:root 0644 inside the protected host parent. The single-file
bind mount must be readable by container UID:GID 999:987. Do not mount the parent
secret directory, server key, CA signing key, or writable CA file.

Dummy values only; percent-encode a real password before storing it securely:

```dotenv
NODE_ENV=production
APP_ENV=production
ARTBOARD_DEPLOYMENT_PROFILE=vps
VPS_RESOURCE_ACKNOWLEDGEMENT=dedicated-production-resources
VPS_DATABASE_HOST=172.29.10.1
PG_TLS_CA_FILE=/run/artboard-certs/postgresql-ca.crt
DATABASE_URL=postgresql://artboard_app:DummyPasswordOnly123%21@172.29.10.1:5432/artboard
DIRECT_URL=postgresql://artboard_app:DummyPasswordOnly123%21@172.29.10.1:5432/artboard
```

API/bootstrap use DATABASE_URL; migrator explicitly requires DIRECT_URL. No URL
query or fragment is accepted in VPS raw configuration, including user/password,
port, host, options or SSL overrides. Do not add `sslmode` to these input URLs.
Web receives neither URL. Current target policy requires artboard_app/artboard/5432;
any future distinct migrator role needs an explicit reviewed policy change.

## Two client mechanisms

`apps/api/src/config/database-connection.ts` validates the raw target, reads CA,
sets node-postgres `rejectUnauthorized:true` and checks certificate identity against
the original URL hostname/IP using Node TLS. Both Prisma application clients use
this pg adapter configuration. Legacy TEST connections retain their previous path.

`deployment/vps/migration-url.cjs` independently invokes the same raw validation,
then constructs native Prisma engine parameters `sslmode=require`,
`sslaccept=strict`, `sslcert=<CA mount>` and `connect_timeout=5`. Native engine TLS
is not configured by a Node `ssl` object. Never change either path to accept
invalid certificates. A successful pg test does not prove native Prisma TLS.

## PostgreSQL server prerequisites — proposed, not applied

Confirm `ssl=on`, correct `ssl_cert_file` and `ssl_key_file`, and approved TLS
minimum (at least TLS 1.2; disposable test currently uses TLS 1.3). Restrict
`listen_addresses`, host firewall and pg_hba to the approved application network.
Use a narrow `hostssl artboard artboard_app <approved-CIDR> scram-sha-256` rule and
explicitly reject non-TLS access; rule order must not permit a broader earlier
`host` rule. Do not expose port 5432 publicly. Review grants, schema ownership,
extensions/pgcrypto migration requirements and restore before M9.

Server `ssl_ca_file` concerns **client certificates**, and is not a substitute for
the application's server trust CA. This implementation uses password authentication
with server certificate verification, not mutual TLS.

## Verification and rotation

Before M9, inspect public certificate SAN, issuer, expiry and chain with OpenSSL;
verify leaf/key correspondence locally on the server without printing the key.
From an isolated container on the approved network, test BOTH pg and native Prisma
with correct CA/identity, wrong CA and wrong identity. A libpq test alone is not
enough. Confirm negotiated TLS from pg_stat_ssl, not just a successful query.
Real VPS tests are pending and require authorization.

Disposable tests use synthetic host `postgres`, wrong alias `wrong-postgres`, and
runtime-generated one-day keys in task volumes. They cover both clients' positive,
wrong-CA and wrong-host rejection, pg plaintext rejection, missing/unreadable CA
configuration rejection and raw URL override rejection. They prove these contracts
on the fixture, not expiry/algorithm negotiation or IP SAN of a real VPS certificate.

For rotation: distribute an old+new CA trust bundle first; recreate clients to
load it; issue and deploy the matching server leaf/chain/key; reload PostgreSQL in
a controlled window; inspect server logs and establish fresh connections through
both clients. Existing pooled connections do not demonstrate new trust. Verify
before retiring old CA. If a CA file is atomically replaced on the host, recreate
single-file-bind containers so they mount the new inode. Roll back the matching
certificate/key pair or trust bundle if validation fails; never disable TLS checks.

PostgreSQL supports certificate reload and protected key permissions; node-postgres
warns that URL SSL parameters can replace the explicit SSL object. Sources:
[PostgreSQL TLS](https://www.postgresql.org/docs/18/ssl-tcp.html),
[node-postgres SSL](https://node-postgres.com/features/ssl).
