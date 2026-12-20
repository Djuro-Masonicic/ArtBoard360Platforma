# N3.7.R1 targeted correction contract

This local correction does not approve deployment or replace any frozen image.

- API build context admits only the reviewed deployment grants.sql and roles.sql.
  Actual migrator, bootstrap and smoke images must match both source SHA256 values.
- Migrator derives from the nonroot API runtime and adds a resolved Prisma CLI
  dependency closure. Bootstrap derives from API without CLI/build/browser tools.
  Both retain default seccomp, capability drop, NNP and the original UID/GID.
- Full development tooling is confined to the separately tagged source-tests
  fixture. It is neither a final production image nor a transfer-bundle member.
- Database acceptance registers every long-lived PG and Prisma connection as soon
  as it is created. The outer finally closes all registered connections with a
  deadline on success and failure. Owned subprocess groups have output/time limits
  and are killed on failure/signals. A deliberate failure probe checks bounded
  exit and absence of a leaked child. Timeout cannot count as an expected refusal.
- Security acceptance supports an identity-bound actual-image mode. This uses
  compiled API layers in the smoke image with no application/source/schema mounts.
  Separate actual migrator/bootstrap tests preserve CLI negative coverage. Legacy
  source-mounted evidence remains clearly distinguished and is not image proof.
- The actual-image mixed workload samples each telemetry setting for 60 seconds;
  the draft writer stays below the existing per-minute application limit. This
  is a bounded diagnostic, not a sustained production capacity guarantee.

No application feature, dependency manifest, migration, provider, shared TEST
configuration, production role policy or output quality change is included.
Acceptance results and candidate identities belong in the new immutable receipt
and ignored release evidence. A failed candidate must never be retagged as fixed.
