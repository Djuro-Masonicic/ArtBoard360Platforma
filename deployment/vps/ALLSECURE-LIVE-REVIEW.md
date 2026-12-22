# Local release/vps LIVE source review — 2026-12-22

Baseline: `cac31271378d5a768efd15b9993e474114b6d1e2` on `release/vps`.
Scope: general LIVE gateway enablement, an independent payment pause, environment
binding of attempts/registrations, payment-specific frontend labels and build mode.
No tutorials or today's Studio mobile hero/galaxy changes are included. Main was
left at `2ef1ec563a9cbe3785e6039b6e8d12939aeff7ae`.

## Preserved behavior

- Normal prices, quotas, calendar renewal, explicit recurring/card-storage consent,
  provider request signing, settlement/idempotency and owner/capability checks.
- Initial Premium registers the card; recurring and Deregister retain its original
  provider reference UUID. SINGLE purchases never register or renew a card.
- With new charges paused, existing signed callbacks and authenticated status,
  receipts, delivery and manual Deregister remain available.
- Sandbox references cannot be charged or removed in LIVE. Unmarked historic
  attempts are not assumed to be LIVE. Legacy sandbox fixtures remain compatible.
- No schema, migration, lockfile, dependency, Dockerfile, Railway/Vercel deployment
  configuration, general frontend styling or tutorial asset changes.
- No temporary 2 EUR verification page is added to the VPS release.

## Local checks

No real credentials or provider services were used. Provider responses, email and
object storage were mocked. PostgreSQL was disposable synthetic local data. The
Linux tests used an existing unchanged test image, private network namespace,
nonroot UID 999:987, cap-drop ALL, no-new-privileges, read-only root and bounded
memory, CPU, PID and tmpfs. This is local Docker Desktop evidence, not native VPS
acceptance and not acceptance of newly built final images.

- API TypeScript build: PASS.
- Web TypeScript no-emit check: PASS.
- LIVE policy/gateway/signature checks: 7/7 PASS.
- Existing VPS sandbox policy checks: 6/6 PASS.
- Initial focused Linux LIVE API/database checks: 4/4 PASS.
- Final focused Linux API/database regression: 8/8 PASS (selected LIVE flows,
  parallel debit locking, three SQL reset cases and expiry cleanup).
- LIVE mocked browser/BFF harness: 51 checks, no browser errors.
- Sandbox mocked browser/BFF harness: 50 checks, no browser errors.
- Build runner/browser/API test syntax and Git whitespace checks: PASS.

The broader two-suite API/database run recorded 154/158 PASS. Three SQL reset
failures were caused by a missing read-only fixture SQL mount and passed after
adding that fixture mount. The final focused run includes these corrected cases
and the newly added LIVE Generator case. The remaining failure is the existing
Guest CV PDF assertion expecting exactly two pages. It also fails on untouched
baseline cac3127 in the same isolated fixture. It was not suppressed or modified.
The full regression suite must therefore not be reported as entirely green.

## Operator handoff and remaining gates

See `deployment/vps/ALLSECURE-VPS-LIVE.md` for the exact runtime/build contract.
Start with `ALLSECURE_PAYMENTS_ENABLED=false`, `BILLING_WORKER_ENABLED=false`.
The LIVE public Payment.js integration key must be compiled into a new Web image;
server credentials stay in API runtime configuration only. The external DevOps
PowerShell builder must select the explicit LIVE mode rather than its old SANDBOX
prompt/receipt. No external DevOps script was changed here.

No images were rebuilt, no archive/receipt was issued, no native VPS commands were
executed, and no payment, email, R2 or production database operation was performed.
New identity-bound builds, image/security qualification, native acceptance and
controlled bank verification remain separate steps before opening real charging.
The baseline CV page-count regression remains explicitly open.

This local source commit is not a production deployment or charging approval.
