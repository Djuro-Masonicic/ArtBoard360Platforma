# SUPER_ADMIN — read-only artist inspection

Status: locally implemented and qualified; local source commit authorized on
2026-12-22. **Build and rollout remain subject to review.** No push, image build,
production access, role assignment or deployment was performed.

Source worktree: `.data/vps-release`, branch `release/vps`.
Parent source: `fda4db1792e81809b031bcf4163fd9c8ba659f06`.
The changes described here are relative to that parent. Identify the reviewed
source commit with `git log -1 --format=%H` in this worktree after committing;
neither the parent SHA nor this source handoff identifies a new built image.

## Behavior and authorization

- Existing and newly created administrators default to `ADMIN`. Their existing
  administrative permissions are unchanged. No email or owner ID is hardcoded.
- Only `SUPER_ADMIN` sees **Pregledaj profil** and **Pogledaj kao umjetnik** in
  `/admin/artists`. Both links open a new tab, with `noopener noreferrer`.
- `/admin/artists/<artist UUID>/profile` reuses `ArtistProfileContent`, also used
  by the normal public artist route. It includes all works and collection views
  even for draft, archived, NSFW, inactive-account and no-account profiles.
  Public visibility predicates are unchanged.
- `/admin/artists/<artist UUID>/view` is a separate read-only composition. It
  reuses the Dashboard overview, completeness calculation, artwork gallery,
  quota readers, money/date helpers and design foundation. It deliberately does
  **not** mount editable Dashboard/editor components or their autosave effects.
- A persistent banner identifies the administrator view and artist, says
  **Samo čitanje**, and links back to administration. The gallery stays below the
  banner; closing controls remain accessible on mobile.
- Profile/media/works/collections/links, safe portfolio draft content and CV,
  Generator and QR saved configuration/history, subscription status, monthly and
  purchased credit usage, purchases and invoice attempt statuses are readable.
  Project/history lists are paginated at 24 rows. No private PDF download or
  new delivery grant is added by this feature.

API GET contracts (separate from artist authentication):

```
/admin/artists/:id/inspection/profile
/admin/artists/:id/inspection/dashboard?page=1
/admin/artists/:id/inspection/portfolio/:projectId
```

The Web BFF uses `/api/admin/artists/:id/inspection/...` and forwards only the
administrator session. API authorization re-reads the administrator role from
the database for every request; demotion takes effect on the next request.
Portfolio lookup is scoped to the selected artist's account relationship.
There are no POST, PUT, PATCH or DELETE inspection handlers.

API and BFF responses are `private, no-store` and `noindex`; SSR pages are dynamic
and excluded from indexing. Invalid sessions and ordinary ADMINs cannot inspect
these records. Missing audit availability denies inspection with HTTP 503.

Mandatory audit actions are `support.profile`, `support.dashboard` and
`support.project`. Rows contain a verified administrator UUID (or NULL for
anonymous/invalid/artist-session denials), selected artist UUID, action,
database timestamp, request UUID, release and ALLOWED/DENIED status. No tokens,
passwords, names, emails, card details, provider payloads or storage keys enter
these audit summaries. Support auditing runs even when optional telemetry flags
are disabled. Existing audit append-only and summary constraints remain active.

No artist token is created, no session is replaced and no artist last-login,
session version, credentials, public status, drafts, subscriptions or credits
are changed. No renderer, quota reservation, provider, mail or payment operation
is invoked. Gallery artist-view analytics are disabled in inspection mode.
Responses use explicit allowlists for work/project/configuration and billing
data; share/delivery tokens, private storage paths, raw snapshots, registered
card references and payment-method/removal data are excluded.

## Additive migration and existing data

Migration: `apps/api/prisma/migrations/20261223100000_admin_support_roles/migration.sql`.

1. Creates enum `AdminRole` (`ADMIN`, `SUPER_ADMIN`).
2. Adds `AdminUser.role NOT NULL DEFAULT 'ADMIN'`; all existing accounts retain
   ADMIN privileges and all existing credentials/rows remain unchanged.
3. Allows NULL `AuditLog.actorId` only for denied support-access events, while
   retaining the verified actor requirement for every pre-existing audit action.
4. Extends the audit action constraint with the three support actions and
   `admin.role`. No audit rows are deleted or rewritten.

`deployment/vps/roles.sql` adds `AdminRole` to the existing strict enum inventory.
The runtime/bootstrap database grants, CA validation and target restrictions are
not broadened. There are no billing, payment, provider, upload, worker or business
table migrations in this change.

Apply the additive migration using the existing approved migrator process before
starting the new API. Old binaries do not select the additional role column;
retaining the new additive schema permits application rollback. Verify this
ordering with the final images on the isolated native acceptance environment.
Retain the existing post-migration `grants.sql` verification. `roles.sql` is a
first-provisioning proposal and intentionally rejects existing tool roles;
do not rerun it against an already provisioned production database.

## Controlled owner role assignment — operator only

The application never promotes an account automatically. Identify the owner's
existing AdminUser UUID using an authorized operator procedure; verify the person
and current role separately. Do not send database URLs or secrets in chat.

New compiled one-shot tool: `apps/api/dist/scripts/assign-admin-role.js`.
It runs in the **migrator image**, uses existing `DIRECT_URL`, requires the exact
`vps` profile, production APP/NODE environments and resource acknowledgment, and
enforces the existing migrator role, PostgreSQL host/database/port, CA and TLS
server identity contract. It does not load application ENV defaults or AppModule.
It locks the selected administrator row, compares the expected role, updates
only that role and inserts the mandatory role audit within the same transaction.
Prisma also maintains the administrator's normal `updatedAt` timestamp.
Missing users, malformed roles/UUIDs, no-op changes and stale expected roles fail.
Output is generic and does not print connection strings or identities.

The following is a **future operator example**, not an action performed during
development. Run from the verified source release directory, using its exact
verified `ARTBOARD_RELEASE` image tag and already configured `migrator.env` and
mounted CA. Replace placeholders through the approved operator process:

```bash
set -Eeuo pipefail
export ARTBOARD_RELEASE='<VERIFIED_NEW_RELEASE>'
export ARTBOARD_CONFIG_DIR='/etc/artboard/application'
docker compose -p artboard \
  -f deployment/vps/compose.production.yml --profile migration \
  run --rm --no-deps migrator \
  node apps/api/dist/scripts/assign-admin-role.js \
  --id '<VERIFIED_EXISTING_ADMIN_UUID>' --expect ADMIN --role SUPER_ADMIN --confirm
```

The compose security/CA/network/resource settings remain in effect. Do not run
the command inside the API, bootstrap or database containers. No additional ENV
variables or grants are required. The existing bootstrap still creates ADMINs.

To revoke the extra inspection privilege, use the same verified operator path
with `--expect SUPER_ADMIN --role ADMIN --confirm`. No JWT secret rotation or
artist logout is needed. The account retains ordinary administrative access.

## Build/release compatibility and rollback

- `Build-ArtBoardRelease.ps1` and `Release-ArtBoard.ps1` contracts are unchanged.
  API builds compile the new script and module; the migrator inherits compiled
  scripts and includes the migration. Web builds include the new routes.
- No dependency/lockfile, Dockerfile, compose, origin, payment key, LIVE AllSecure,
  billing or TEST environment configuration changes are included.
- No new ENV variable is required. Existing migrator `DIRECT_URL`, production
  profile and CA configuration are reused, never copied into source.
- After source review and an authorized commit, produce a **new fingerprint,
  release identity, all five image identities, scans, receipt and transfer
  archive** through the normal process. `roles.sql` bytes changed; old receipts
  or image identities must never be reused for this diff.
- Before rollout: isolated native migration + ADMIN default + role grant/revoke
  + API/BFF/browser acceptance with the exact new images. This local test report
  is not native VPS acceptance or deployment approval.
- Rollback: revoke the additional role first where practical, restore the
  previous verified API/Web release, retain the additive schema and audit rows.
  Old code has no inspection routes, so the new read privilege is unavailable.
  Do not drop the role column/type or restore an old database backup merely to
  roll back application binaries. Any later schema removal needs separate review.

## Local qualification (2026-12-22)

Only disposable PostgreSQL 18.7, synthetic accounts/media and mocked providers
were used. The production case UUID was not queried. The disposable fixture and
its databases are removed after qualification; local logs/screenshots remain in
ignored `.tmp/` and are not release artifacts.

| Check | Result |
| --- | --- |
| API build / API and Web TypeScript | PASS |
| `artist-inspection.api.test.cjs` | 20/20 PASS |
| Actual Next.js + BFF + Nest/Prisma browser test | 5 grouped scenarios PASS |
| Desktop/mobile | 1440, 390 and 320 px; no horizontal overflow; gallery close accessible |
| Role/access matrix | Published, draft, archived, no account, inactive account; ADMIN/artist/anonymous denied |
| Integrity/privacy | All non-audit table rows byte-identical around inspection; no storage/mail/credit/session/analytics mutations |
| Subscription data | Premium and expired states, purchased credits/usage and failed invoice history; private provider/card fields absent |
| Audit | Mandatory allow/deny, unavailable sink fails closed; real additive SQL preserves old rows and append-only constraints |
| Compiled role tool | Four invalid-context / missing-DIRECT_URL cases reject before database access |
| Pagination / concurrency | 26 projects across two pages; eight concurrent reads; no business-row mutation |
| Observability/API and Web regression, analytics API | 32 passing existing tests in the broader run |

Commands used for feature qualification, with the local synthetic fixture running:

```powershell
node --test apps/api/test/artist-inspection.api.test.cjs
node apps/web/test/artist-inspection.browser.cjs
npm run build --workspace @artboard/api
node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/web/tsconfig.json
```

The broader pre-existing suites are **not all green**: the combined run returned
37/59 passed and 22 failed. The legacy Portfolio authorization mock omits
`passwordHash`, so the existing artist guard rejects its supposedly active
accounts (21 failures). `analytics.web.test.cjs` has an unresolved TS dependency
in its isolated loader (one module failure). Repeating those two suites while
loading the exact parent AuthService source in memory reproduced the same
22 failures (5/27 passed). The artist authentication logic itself is unchanged
by this feature. These legacy harness failures are disclosed, not waived as a
successful full regression run; repair/requalification is a separate release
gate if that suite is required by the final image pipeline.

## Seven-work draft diagnosis

The existing owner Dashboard uses `ArtistsService.getOwnedArtist(artistId)`, a
lookup by ID without the public draft/archive filter. A synthetic active account,
draft artist, seven URL-backed works and matching PENDING seven-work submission
returns seven works through the **existing owner Dashboard** and displays seven
works in the new inspection browser test. This did not reproduce a draft-only
visibility bug and does not establish the production root cause. No production
record was read or changed. Support can inspect the actual account after the
separately authorized migration and owner role assignment; verify account/artist
association, which tab was opened and media response failures before changing
data or public visibility.

## Review boundary

No production role was granted. No production migration, VPS connection, provider
request, real email/charge, push, deployment or change to main was performed.
The user authorized the local release/vps source commit separately. Review this
handoff and the committed source before authorizing build and rollout.
