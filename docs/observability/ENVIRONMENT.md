# Observability / analytics environment contract

Observability/analytics additions are optional **runtime** inputs. The separate
VPS role transition below changes tool connection contracts. Nothing is NEXT_PUBLIC, none is a
required build argument, no existing TEST defaults or ENV files were changed.
Existing database/TLS, R2, Resend, workers and application origins keep their
frozen contract except the explicitly reviewed administrative recipient validation
below; do not duplicate provider credentials for analytics.

| Variable | Default | Consumer | Secret / requirement |
|---|---|---|---|
| OBSERVABILITY_ENABLED | false | API, Web/BFF | no; enables operational capture/diagnostics |
| OBSERVABILITY_DB_ENABLED | false | API | no; requires ENABLED; new ApplicationError table |
| OBSERVABILITY_AUDIT_ENABLED | false | API | no; independent transactional audit, restricted-role startup gate |
| OBSERVABILITY_ADMIN_ENABLED | false | API | no; requires ENABLED + DB + AUDIT |
| OBSERVABILITY_READER_ADMIN_IDS | empty/deny | API | access configuration; exact comma-separated admin UUIDs |
| OBSERVABILITY_RETENTION_ENABLED | false | API | no; requires DB; bounded error purge |
| APP_RELEASE_SHA | unknown | API | no; if supplied, full lowercase 40-character source commit SHA |
| ANALYTICS_USERS_ENABLED | false | API | no; meaningful authenticated write capture |
| ANALYTICS_FEATURES_ENABLED | false | API | no; business-cohort reads + best-effort Guest delivery capture |
| ANALYTICS_VISITORS_ENABLED | false | API **and Web** | no; both sides must agree; API requires ingest secret |
| ANALYTICS_ADMIN_ENABLED | false | API | no; requires OBSERVABILITY_AUDIT_ENABLED; each requested capture type must also be ON |
| ANALYTICS_READER_ADMIN_IDS | empty/deny | API | independent access configuration; exact comma-separated existing admin UUIDs |
| ANALYTICS_INGEST_SECRET | empty | API **and Web** | **secret**; same dedicated random 32–256 non-whitespace characters, not an auth/provider secret |
| ANALYTICS_RETENTION_ENABLED | false | API | no; requires at least one analytics capture flag |

Flags accept exactly `true` or `false`, no padded/unknown values. IDs reject empty
members/whitespace/email addresses; canonicalized to lowercase. Reader IDs are
not credentials, but restrict configuration visibility. Ingest secret is never
serialized to HTML, logs, ApplicationError or AnalyticsEvent. Web secret absence
disables forwarding; API visitors ON without a valid secret fails startup.

Changing flags needs an authorized restart of the affected isolated processes.
Web runtime evaluates visitor enablement in the dynamic root layout and BFF.
No automatic rollout into the main/integration application. All flags OFF works
without the new tables; modified legacy logging sites still emit safe fixed
messages instead of raw exceptions.

## Proposed activation order — no shared or production activation performed

1. Review code and metrics/consent semantics; prepare an approved disposable
   application TEST clone, synthetic admins and a new isolated configuration.
   Do not load the current shared TEST ENV or production secrets.
2. Rehearse all additive migrations and indexes there. Establish the restricted
   non-owner runtime role and migrator/bootstrap separation from
   ROLE-SEPARATION.md. Inventory all object owners/memberships first.
3. Start with all new flags OFF. Verify old application queries and unchanged
   native exports, no new telemetry table dependency, strict TLS and shutdown.
4. Set ENABLED only for redacted stdout. Then DB with error table access. Verify
   controlled failure/drop/recovery. Enable bounded retention after permission
   checks and backup policy review.
5. Enable independent AUDIT only after immutable-role checks pass. It can run
   without operational capture. Selected audited admin mutations now fail closed
   on audit failure. Rehearse that changed behavior explicitly.
6. Enable the desired analytics types independently; visitors requires the
   reviewed current-version consent and matching secret in API/Web. No need to
   turn visitors ON merely to obtain user or feature metrics.
7. Add approved reader UUIDs and enable private admin endpoints last. Exercise
   anonymous, artist, unlisted admin, listed admin, revoked admin, 429 and 503.
8. Benchmark full-app load/outage/restore and perform native image acceptance
   before separately requesting production authorization.

Rollback flags: ADMINs OFF, RETENTIONs OFF, capture DB/users/features/visitors OFF,
AUDIT OFF, then ENABLED OFF; restart authorized affected services. Audit OFF means
selected mutations resume original non-audited behavior: record that explicitly.
Do not drop evidence tables, delete audit, restore runtime ownership or reuse an
old build receipt. Tables can remain for frozen API rollback after grants review.

## Email runtime contract for this candidate

No email input is a build variable, NEXT_PUBLIC value or new secret. Existing
variable names remain; configure them only in an authorized environment.

| Variable | Requirement / default | Secret / consumer |
|---|---|---|
| RESEND_API_KEY | Required when sending; no default | secret; API and any separately configured mail-sending job |
| RESEND_FROM_EMAIL | Required base verified sender when sending | sender configuration; API/jobs |
| RESEND_NOTIFICATIONS_FROM_EMAIL | Optional; falls back to base sender | general notification sender |
| RESEND_ACCOUNTS_FROM_EMAIL | Optional; falls back to base sender | account/setup/reset/revision/admin account notifications |
| RESEND_PAYMENTS_FROM_EMAIL | Optional; falls back to base sender | existing purchase/failure/Premium renewal mail |
| ADMIN_NOTIFICATION_EMAIL | Required only when admin/contact notification attempted; no fallback | private configuration; CSV plain addresses, trimmed/validated/case-insensitive dedup; max 50 members /16,384 chars |
| EMAIL_TEST_RECIPIENT | Unset in production/VPS; optional only TEST/staging | private TEST destination; existing redirect behavior |
| PAYMENT_TEST_COPY_EMAIL | Unset in production/VPS; optional only nonproduction approved sandbox | private TEST payment BCC; no account/password copies |
| ADMIN_AUTH_SECRET | Existing runtime authentication secret; also used by PDF confirmation HMAC | secret; do not rotate without session/grant/retry plan |

Use operator-approved placeholders, for example
`ADMIN_NOTIFICATION_EMAIL=<ADMIN_ONE_ADDRESS>,<ADMIN_TWO_ADDRESS>`; do not put
these values in logs. There is no implicit personal Gmail or fixed contact inbox.
To retain a former destination, the operator must deliberately include it in the
configured list. Missing, padded-empty-member or malformed config fails the
notification attempt without a provider call. It does not block unrelated
customer mail or require an admin recipient at startup. Existing enclosing
submission services can still accept a submission and report notification failure.

**TEST compatibility:** the prior fallback recipient and fixed contact destination
are removed intentionally. Deployments must explicitly configure all intended
admin/contact destinations before adopting this source. No deployed TEST ENV was
changed. Customer destinations, TEST/staging redirection, sandbox payment copies,
sender precedence and provider idempotency keys are preserved. Both TEST variables
remain forbidden by VPS startup policy; attempts with `APP_ENV=production` are
also rejected at the SDK boundary on other deployment profiles.

Apply `20261220210000_email_diagnostics_allowlist` with the additive migrations
before enabling DB logging: it permits only fixed mail operation labels, never
mail content. With capture OFF, legacy diagnostics remain sanitized. No sender,
recipient, subject, body, password, link or raw provider error is logged.

**Operator acceptance gates:** verify the sender domains with Resend and disable
open/click tracking for sensitive transactional mail; three addresses on the same
domain share its tracking policy. Review fallback sender settings too. No provider
settings were inspected/changed. This candidate replaces emailed temporary passwords with 24h single-use activation
and enforces legacy mustChangePassword restrictions server-side. Read
[EMAIL-SECURITY.md](EMAIL-SECURITY.md) for the implemented expiry/setup and single-use activation flow, auth-secret rotation effects on old grants/new retries,
and the isolated/provider acceptance evidence still required. Activation/session invalidation is implemented here; auth-secret/PDF-grant rotation
and provider tracking changes are only documented, not executed.

## Candidate role and activation deployment impact

- API DATABASE_URL remains fixed artboard_app. Both Prisma clients require a
  restricted nonowner runtime role on VPS even when every telemetry flag is OFF.
- Migrator DIRECT_URL now requires artboard_migrator; no application-role fallback.
- Bootstrap requires its own BOOTSTRAP_DATABASE_URL with artboard_bootstrap, plus
  production/profile/resource acknowledgement/host/CA/admin confirmation inputs.
  compose bootstrap uses bootstrap.env only, never migrator.env. Password is
  protected stdin/file, not an ENV variable.
- All three secrets stay at runtime, separate files/mount scopes. CA remains the
  same readonly /run/artboard-certs/postgresql-ca.crt; strict TLS/identity unchanged.
- New additive migration 20261220220000_artist_session_version is mandatory before
  running this candidate, regardless of optional telemetry flags. Do not run the
  candidate against frozen schema with this column absent.
- Activation TTL/rate limits are fixed reviewed code values, no bypass ENV.
  SITE_BASE_URL must match the publicly reachable Web origin; account sender must
  preserve #token fragments. Do not put an activation token in NEXT_PUBLIC/ENV.
- New accounts have no password until recipient activation. Existing legacy
  mustChangePassword accounts must change it before using artist tools. Old
  sessions survive as version0 until a password operation increments the version.
- Proposed SQL/HBA and DBA NOLOGIN instructions: ROLE-SEPARATION.md. No production
  roles, HBA, secrets, sender or TEST deployment was modified by local tests.
