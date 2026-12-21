# AllSecure VPS sandbox - initial local preparation and results

This records the initial, then-uncommitted candidate on `hotfix/vps-allsecure-sandbox`, isolated
in `.data/vps-allsecure-sandbox`. Base commit: `172873bf1cc59ad1b1a23b3a8524856abf5bdf54`.
At that checkpoint no new source commit, push, merge, VPS access, deployment, real payment, email,
production database/R2 operation or deployed TEST configuration change occurred.
The original R4 worktree, images, transfer archive and protected branches remain.

## Exact local candidate identities

Candidate label: `artboard-phase1-d9d6409ba9`.
Source fingerprint: `310750840b45fb6b5cabc410896ca720cb19c740554ca86f9f11d89b4df05a07`.
The initial receipt records the complete working source fingerprint and actual public
build input; do not describe the unchanged base SHA as a commit of these changes.

| Target | Local tag | Immutable image identity |
| --- | --- | --- |
| api | `artboard-api:artboard-phase1-d9d6409ba9` | `sha256:eca2a67dea9ee2b3d43a4a4c10ca0e469b2defd5e935c6d08f41decc13c378d4` |
| web | `artboard-web:artboard-phase1-d9d6409ba9` | `sha256:e1cc94012688c2ad740600acd70290e139287f142000e7584aaf65ab45786a1e` |
| migrator | `artboard-migrator:artboard-phase1-d9d6409ba9` | `sha256:6cc9deaa6c8d0d60b7600d96793ec5c7d820867e218b9efb8b0c8524f472c658` |
| bootstrap | `artboard-bootstrap:artboard-phase1-d9d6409ba9` | `sha256:8f05a2296e0720e46cc10bf0230b713407b0153c2be0deb2c8e62dd42ded721c` |
| render-smoke | `artboard-render-smoke:artboard-phase1-d9d6409ba9` | `sha256:1f43580520d01771c45648aa0158df65203029f8d2fe91df29790da0bbe06765` |

These were build/functional-test artifacts, not an approved production release.
No transfer archive had been exported at this checkpoint. Do not substitute these IDs
into the old R4 acceptance script: its pinned hashes intentionally differ. A
reviewed source commit, exact-image scans, identity-bound transfer/native acceptance
and separate operational approval remain necessary before rollout.

The subsequently authorized final package is documented in
[ALLSECURE-SANDBOX-FINAL-HANDOFF.md](ALLSECURE-SANDBOX-FINAL-HANDOFF.md).
That final handoff records the reviewed source commit, exact-image scans, archive
identity and new native acceptance procedure; it supersedes this initial status.

## What changed

An explicit VPS sandbox acknowledgement enables only the pinned AllSecure sandbox
while APP_ENV/NODE_ENV remain production and deployment profile remains canonical
vps. Shared availability covers one-time checkout, Premium, signed webhook,
status/reconciliation and card removal. The one-shot billing command can use that
same gate; it is not run or scheduled by this work. Initial workers remain off.
Rapid first-renewal TEST flags and TEST mail redirect/copy recipients remain banned
on VPS. Ordinary TEST behavior is unchanged. No schema/migration/dependency change.

Web was rebuilt with the previously-used public key (not a private API key).
Exact-image inspection found it in the browser bundle. Key SHA256:
`25809965722489f689c6253dbf647922c3559f57668670edf5e22645b72977e7`. The raw value was not committed or printed in the handoff.

## Local evidence

- API TypeScript check: PASS.
- New configuration/gateway/webhook tests: 6/6 source and 6/6 actual compiled API.
- Audit, receipts, mail routing/privacy: 45/45 mocked-provider source regressions.
- Optimized checkout browser harness: 51/51, no runtime errors; synthetic Payment.js,
  API, sessions and mail only. Includes guest/Generator/Premium, declines, consent,
  recovery, retries and saved-card deletion. The initial dev-harness run hit its
  5-second retry-navigation deadline during compilation; optimized rerun passed.
- One-time payment PostgreSQL suite: 64/65. The remaining fixed two-page CV assertion
  also fails on the preserved R4 source-test image
  `sha256:8020b2dc7506705b3ec280c02e0a7cc4846aec05f36c5b16c473977d56f3abb7`.
  No PDF code, pagination or test assertion was changed to force a pass. Keep this
  inherited test discrepancy explicit; do not claim 65/65 or universal acceptance.
- Premium PostgreSQL suite: 86/89 initially; the three SQL-reset cases lacked their
  deliberately excluded SQL fixture. After read-only mounting that exact fixture,
  all three affected cases passed (3/3); the other 86 were not repeated.
- Payment regression reuse between preliminary/final candidate is supported by
  exact equality of 48 relevant compiled API JS files (payments/config/CLI).
  Full final-image Linux pipeline was rerun and passed all 46 commands, including
  database TLS/identity/role/bootstrap checks, default worker behavior, native
  Generator/Portfolio/QR rendering, health/BFF and stop/restart/outage recovery.
  The old anonymous mutation smoke expected 401 without Origin; corrected to the
  existing R4 CSRF rejection 403. No application guard was weakened.
- This is local Docker Desktop Linux evidence, **not native VPS acceptance**.
- No real bank/provider acceptance or new final-image CVE scan is claimed. Existing
  unresolved CVE/native/provider/ingress gates remain open.

Detailed ignored evidence is under `deployment/vps/results/allsecure-sandbox/`
(source logs, browser logs, baseline comparison, DB reports, image-proof.json) and
`deployment/vps/results/artboard-phase1-d9d6409ba9/commands.json`.

## Operator contract and next steps

Read [ALLSECURE-VPS-SANDBOX.md](ALLSECURE-VPS-SANDBOX.md) for exact API variables,
placeholder-only credentials, build-key contract, safe disable/rollback procedure
and billing restrictions. API **and** Web need the new reviewed build, since the
old API deliberately refuses VPS sandbox and the old Web has an empty build key.
Changing runtime web.env alone cannot correct an already built bundle.

Before real sandbox testing, DevOps must separately approve/apply sandbox settings,
verify the existing public key is authorized for artstudio360.me with AllSecure,
allow Payment.js/its frames in any enforced CSP, and verify the signed callback
route is reachable independently of maintenance-bypass cookies. This work changes
neither Nginx nor public maintenance mode.

Live activation remains separate: confirm live gateway/Payment.js/public key,
rebuild Web if its public key changes, and inventory/reconcile sandbox card
registrations, transactions and entitlements. Sandbox registration IDs cannot be
used for live recurring charges. A credentials-only switch is not currently safe
or supported; no live mode was introduced by this task.
