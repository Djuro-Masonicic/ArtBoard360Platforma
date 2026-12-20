# Phase A hardening checkpoint

Scope: isolated feat/observability-analytics on e37fa9c. No deployment/provider
operation, real ENV read or application image build. Frozen images untouched.

- Audit is independently controlled by OBSERVABILITY_AUDIT_ENABLED (false).
  Error DB capture does not silently enable transactional business auditing.
  Admin log reads require audit plus DB/capture. UUID allowlist is case-normalized.
- Enabling audit requires a restricted non-owner DB role at startup. The existing
  production owner setup is intentionally rejected; see ROLE-SEPARATION.md.
- Retention uses a fixed, schema-qualified, no-argument SECURITY DEFINER function
  deleting at most 1,000 ApplicationError rows older than 30 days. No generic
  runtime DELETE permission required. Function execution is revoked from PUBLIC.
- Timer skips while a previous flush is unresolved. It no longer adds a new
  Promise continuation every second during an indefinitely stalled writer.
- Shutdown still drains business workers before telemetry and Prisma disconnect.
  There is no detached/raced writer. Statement/acquisition/transaction timeouts
  limit normal failures; pathological network/driver stalls require native tests.
- Operational logs are best effort; audit is transactional and fail-closed when
  enabled. Failure aborts reviewed mutations/read; with flags OFF no new table
  read/write or changed business decision is required.
- No raw third-party error/body/header/URL/SQL text in the new event schema.
  Existing payment-specific auditing is outside scope, not claimed covered.
- Final HTTP finish/close recorded once; API-generated request IDs cannot be
  spoofed. BFF forwards validated upstream IDs; job IDs are durable correlations.
  Full Nginx/BFF/request-to-enqueued-job tracing remains incomplete.

Verification: 21 API/HTTP/privacy/queue tests and real disposable PG18 permission
regression passed. PG tests now prove DROP/ALTER/trigger disable/TRUNCATE/owner-role
grant denial, owner/member startup rejection and bounded purge permission. API
build passes. Further Web/rendering/performance/native checks recorded in the
final release report. Desktop/mobile interactive visual acceptance is not yet
claimed. No audit deletion/remote ingestion/export/admin mutation coverage beyond
the explicit list is implied.
