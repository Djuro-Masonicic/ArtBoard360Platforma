# PostgreSQL role separation — proposal, not an executed runbook

No production SQL was executed. Current `artboard_app` database ownership is a
release blocker for enabling audit. An owner can remove the append-only trigger;
REVOKE alone cannot solve this. Audit startup now rejects database/table owners,
owner-role members, schema creators, superusers, elevated roles and mutation grants.
The check is a startup guard, not continuous privilege monitoring.

Proposed roles (no passwords in this document):

| Role | Purpose | Ownership / membership |
|---|---|---|
| artboard_owner | NOLOGIN database/schema owner | runtime never a member |
| artboard_migrator | dedicated migration LOGIN | owns application tables, sequences, types and functions; not DB owner |
| artboard_bootstrap | temporary bootstrap LOGIN | SELECT/INSERT on AdminUser, SELECT on ArtistAccount for collision check; disabled after bootstrap |
| artboard_app | runtime LOGIN | no ownership, CREATE, role membership or DDL |

All LOGIN roles: NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS,
no role membership grants. Separate secrets and HBA entries; TLS certificate
identity/CA/target validation stays mandatory. No `trust` or sslmode downgrade.

The following is exact proposed SQL for **review**, after a maintenance window,
verified backup/restore, role inventory, dedicated tool validation and permission
rehearsal. It is deliberately not an automatically executed migration. Execute
as an authorized DBA connected to `artboard`, never as the runtime service.

```sql
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'artboard' THEN RAISE EXCEPTION 'Wrong database'; END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname IN
   ('artboard_owner','artboard_migrator','artboard_bootstrap')) THEN
   RAISE EXCEPTION 'Review existing roles before proceeding';
 END IF;
END $$;
CREATE ROLE artboard_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE artboard_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE artboard_bootstrap LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER ROLE artboard_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
ALTER DATABASE artboard OWNER TO artboard_owner;
ALTER SCHEMA public OWNER TO artboard_owner;
REVOKE CREATE,TEMPORARY ON DATABASE artboard FROM PUBLIC,artboard_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC,artboard_app;
GRANT CONNECT ON DATABASE artboard TO artboard_app,artboard_migrator,artboard_bootstrap;
GRANT USAGE ON SCHEMA public TO artboard_app,artboard_migrator,artboard_bootstrap;
GRANT CREATE ON SCHEMA public TO artboard_migrator;
-- Inventory first: transfer each application object formerly owned by app.
-- Do NOT use cluster-wide REASSIGN OWNED or touch extension-owned objects.
-- Required ownership statements for the new tables/functions:
ALTER TABLE public."ApplicationError" OWNER TO artboard_migrator;
ALTER TABLE public."AuditLog" OWNER TO artboard_migrator;
ALTER FUNCTION public.artboard_audit_append_only() OWNER TO artboard_migrator;
ALTER FUNCTION public.artboard_purge_application_errors() OWNER TO artboard_migrator;
REVOKE ALL ON public."AuditLog",public."ApplicationError" FROM PUBLIC,artboard_app;
GRANT SELECT,INSERT ON public."AuditLog",public."ApplicationError" TO artboard_app;
REVOKE ALL ON FUNCTION public.artboard_purge_application_errors() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.artboard_purge_application_errors() TO artboard_app;
GRANT SELECT,INSERT ON public."AdminUser" TO artboard_bootstrap;
GRANT SELECT ON public."ArtistAccount" TO artboard_bootstrap;
COMMIT;
```

**Additional required inventory-driven ownership transfer:** every existing
application table/view/sequence/type/function in `public` owned by artboard_app
must be explicitly transferred to artboard_migrator before this proposal is
executable. Generate/review that manifest from the actual DB catalogue in a
separately authorized step. It cannot be invented from source: extension objects,
old migrations and existing grants may differ. Abort on unexpected objects or
membership. Revoke every existing direct/indirect owner membership from runtime.

Existing business tables retain their previously required CRUD (never TRUNCATE,
TRIGGER, REFERENCES or grant option); existing sequences need USAGE/SELECT only.
`_prisma_migrations` is migrator-only. Explicitly grant new business tables in
each future migration; do not grant ALL TABLES/default broad CRUD across audit.
Reset any existing broad migrator default privileges before new migrations.
Do not give bootstrap access to submissions, payments, audit, error or analytics
tables. If AdminUser requires a sequence, grant USAGE on that exact sequence.

Compatibility gate: the frozen `deployment/vps/migration-url.cjs` and
`apps/api/scripts/bootstrap-admin.ts` reuse databasePoolConfig, which pins username
to `artboard_app`. They cannot currently run with these dedicated roles. Before
production adoption, implement fixed per-tool role contracts (migrator accepts
only artboard_migrator, bootstrap only artboard_bootstrap), preserving exact
database/host/port/CA/server identity validation; test real TLS positives and
negatives again. No user-controlled expected-role override. This task proposes
that follow-up rather than changing the frozen deployment security contract.

Runtime rollback: disable new flags first; frozen API can use non-owner app with
business CRUD grants and additive tables left present. Do not run the frozen
migrator/bootstrap after role separation; do not restore runtime ownership as
a convenience. Migration rollback is a separately reviewed forward migration.

Backups must include role definitions separately, schema ownership/grants,
append-only triggers, purge function, audit data and analytics data. Restore to
an isolated DB with owners recreated, rehearse immutable audit permissions and
the old API's business queries. DBA/superuser/owner can still alter evidence:
independent restricted offsite backups remain necessary. Native restore and
HBA/TLS rehearsal remain release gates.
