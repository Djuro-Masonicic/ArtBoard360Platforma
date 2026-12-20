# PostgreSQL role separation - candidate implementation and proposed DBA runbook

No production SQL/HBA/role was inspected or changed. Maintenance must remain active.
The production database ownership reported by the operator is `artboard_app`.
That is incompatible with audit and the candidate VPS runtime startup guard.

## Fixed connection contracts

| Consumer | Secret input | Required LOGIN | Privileges |
|---|---|---|---|
| Both API Prisma clients | DATABASE_URL | artboard_app | Business CRUD, no ownership/DDL; telemetry SELECT/INSERT only |
| migrate.cjs / native Prisma CLI | DIRECT_URL | artboard_migrator | Owns reviewed tables/types/functions, public schema CREATE; not DB owner |
| bootstrap-admin CLI | BOOTSTRAP_DATABASE_URL | artboard_bootstrap | SELECT/INSERT AdminUser, SELECT(id,email) ArtistAccount |
| Database/schema owner | no application secret | artboard_owner NOLOGIN | No runtime/tool membership |

All three validate canonical `vps`, exact approved host, port5432, database
artboard, fixed role and raw URL without parameters/fragments; PEM CA, trust and
server identity remain enforced. Runtime cannot select an expected-role override.
Unset TEST profile preserves its existing adapter behavior. Tool entrypoints
require explicit VPS authorization. Bootstrap no longer reads DATABASE_URL or
migrator.env. No shared TEST configuration changed.

Both runtime adapters call verifyRuntimeDatabaseRole at VPS startup, independently
of telemetry flags. It rejects DB/public schema/table/sequence/view/function/
enum/domain owner membership, elevated roles, schema CREATE, DB CREATE/TEMP and
membership in tool/owner roles. Existing verifyAuditRole is retained and tightened
to reject column-level UPDATE as well as table-level mutation grants. These are
startup checks; they cannot protect against a later DBA privilege change.

## Exact proposed SQL, drift handling and HBA

Executable proposals: [roles.sql](../../deployment/vps/roles.sql) (DBA only, one
initial ownership transition) and [grants.sql](../../deployment/vps/grants.sql)
(DBA or migrator after EVERY migration, before API start). They contain no passwords.
Review the complete files, not an abbreviated ownership snippet.

The allowlist covers every current Prisma table, enum and non-extension function,
including the migration ledger. Unexpected schemas, tables, sequences, views,
functions, domains, role memberships or pre-existing tool roles abort roles.sql.
There are no serial/identity sequences in this source schema. Do not grant ALL
SEQUENCES as a workaround if actual catalogue inventory differs. New sequences
need an explicitly reviewed manifest/USAGE grant. Table and column ACLs are both
cleared before narrow grants: table REVOKE alone does not clear old column ACLs.
Defaults deny new table/sequence privileges to runtime; function PUBLIC EXECUTE is
removed for migrator-created functions. Public-schema usage is explicit.

Only pgcrypto/plpgsql extensions are expected. Extension-owned functions are not
reassigned. If artboard_app owns an extension, the proposal deliberately ABORTS:
PostgreSQL has no general ALTER EXTENSION OWNER operation. A DBA must separately
review extension remediation and dependent objects; do not DROP CASCADE, edit
catalogues, run cluster-wide REASSIGN OWNED, or pretend this case is resolved.

Business CRUD excludes TRUNCATE/TRIGGER/REFERENCES/grant option. AuditLog,
ApplicationError, AnalyticsEvent allow SELECT/INSERT; AnalyticsDaily SELECT only.
Runtime executes only the two zero-argument, bounded retention functions,
artboard_purge_application_errors and artboard_retain_analytics; their fixed SQL
uses controlled search_path and the migrator owner. Runtime cannot mutate audit
or retention definitions. Bootstrap has no audit, payment or submission access.

Proposed HBA block (place BEFORE broader rules; replace the single CIDR placeholder
with the independently verified Docker network subnet, never guess it):

```text
hostnossl artboard all                       <APP_DOCKER_CIDR> reject
hostssl   artboard artboard_app              <APP_DOCKER_CIDR> scram-sha-256
hostssl   artboard artboard_migrator         <APP_DOCKER_CIDR> scram-sha-256
hostssl   artboard artboard_bootstrap        <APP_DOCKER_CIDR> scram-sha-256
host      artboard all                       <APP_DOCKER_CIDR> reject
```

Retain the separately authorized host DBA/backup access rules. Check the entire
ordered HBA file, including IPv6/other subnets, and pg_hba_file_rules before a
separately approved reload. TLS >=1.2 (fixture uses1.3); server SAN must match
IP:172.29.10.1. CA mount remains /run/artboard-certs/postgresql-ca.crt, readonly.
No trust, sslmode downgrade, host sysctl or firewall change is proposed.

## Operator sequence - proposal, not deployment authorization

1. Verify maintenance, source/image receipt and database identity; independent
   encrypted backup + isolated restore including roles/owners/grants/audit.
2. Inventory pg_roles, pg_auth_members, DB/schema/object/extension owners, all ACLs,
   defaults, sequences, SECURITY DEFINER functions and effective HBA. Compare with
   the checked-in allowlist. Resolve drift by reviewed SQL; never bypass aborts.
3. As authorized DBA on database artboard: `psql -X -v ON_ERROR_STOP=1 -d artboard
   -f deployment/vps/roles.sql`. Use protected connection settings, not a password
   in command history/logs. This is a proposed command only.
4. Set each separate SCRAM password via interactive DBA `\password artboard_app`,
   `\password artboard_migrator`, `\password artboard_bootstrap`; deploy secrets
   separately in api.env, migrator.env, bootstrap.env. Set LOGIN only for the
   approved migration/bootstrap window; neither tool gets a membership in owner.
5. Candidate migrator applies additive migrations with dedicated DIRECT_URL;
   execute grants.sql as migrator/DBA. Verify exact post-migration ownership and
   grants, statement/lock limits and both startup gates before API start.
6. Run narrowly privileged bootstrap once with protected stdin; repeat is
   idempotent. Authorized DBA then `ALTER ROLE artboard_bootstrap NOLOGIN;` and
   terminate only inventoried bootstrap sessions if any. Remove tool secrets from
   runtime mounts; NOLOGIN does not terminate an already established connection.
   Disable migrator LOGIN outside approved migrations as operator policy.
7. Initially all workers, telemetry/admin/analytics flags OFF. Rehearse denied
   DDL, owner SET ROLE, audit DELETE/UPDATE/TRUNCATE/TRIGGER, migration-ledger reads,
   wrong CA/identity/target/plaintext. Keep maintenance until separate acceptance.

## Rollback and evidence

Additive tables/indexes and ArtistAccount.sessionVersion default0 do not remove
frozen business columns. Frozen API can use artboard_app with business CRUD, with
all telemetry flags absent. Frozen migrator/bootstrap CANNOT use dedicated tool
roles; do not restore runtime ownership to make them work. Candidate tools must be
used for future migrations/bootstrap even if the API is rolled back.

Auth rollback is a SECURITY downgrade: frozen code ignores sessionVersion and the
new mandatory-change gate, and emails temporary passwords for newly approved
accounts. Stop new approvals/invites and invalidate sessions by a separately
reviewed strategy before such rollback. Do not rotate ADMIN_AUTH_SECRET casually:
PDF grant/idempotency implications remain in EMAIL-SECURITY.md.

Local security-acceptance.cjs uses actual PG18 TLS, both Prisma clients, actual
migrator/bootstrap CLI, full AppModule and backup/restore; results/limitations are
in SECURITY-ACCEPTANCE.md. It is not production catalogue/HBA or native VPS proof.
Superusers/object owners can still alter evidence; independent offsite backups
and restricted administrative procedures remain required.
