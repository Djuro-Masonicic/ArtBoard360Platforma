# AllSecure LIVE order-message hotfix — 2026-12-22

Branch/worktree: `release/vps`, `.data/vps-release`.
Parent: `24d3e3b373539d8939d4508091fc9253f7570cc5`.
Superseded image package for this defect: `artboard-phase1-803048fb86`, transfer
manifest SHA256 `df19ef7b6df9803b0d8008b08b9d09379f6e9006f67b0b4bcae65b4cf82cab06`.
Preserve it for evidence/rollback; do not relabel it as containing this hotfix.

## Exact correction

`PortfolioCommerceService.purchaseStatus` previously treated every available
one-time checkout as sandbox, including LIVE. It now evaluates availability once
and selects the sandbox statement only when sandbox payments are effectively
available. After the unchanged order-saved prefix, responses contain:

- LIVE: `Plaćanje karticom je dostupno.`
- Sandbox: `Dostupno je testno plaćanje; stvarni novac se ne naplaćuje.`
- Paused/unconfigured: `Nova plaćanja trenutno nijesu dostupna.`

The pause message deliberately does not claim that nothing has been charged:
this helper also serves status reads for previously paid purchases. Prices,
quotas, registration, signing, settlement and payment gates are unchanged.
A paused deployment can still prepare an immutable order as before; creation
never submits a debit. `checkoutAvailable` stays false while paused.

## Browser tracing and checks

Successful guest/owner creation responses are forwarded by the BFF. The current
Guest/owner preparation components use the ID to navigate, and PaymentWorkspace
copies order/status/amount fields without displaying the successful `message`.
The standalone PortfolioPurchaseStatus component would display that field on a
pending order, but no current TSX route imports that component. No production
browser session was opened. The local LIVE checkout/BFF harness was rerun with
an explicit creation message and an assertion against the sandbox disclaimer.

Local verification uses synthetic data and provider stubs only:

- API TypeScript build: PASS.
- New HTTP response regression: five modes, guest and authenticated owner,
  creation/replay/status, frozen 490-cent price, no debit and idempotent row count.
  Real PDF preflight; in-memory persistence, allowance/auth fixtures; no DB or R2.
- Same five tests on compiled API JavaScript in a disposable Linux container:
  PASS, network none, UID 999:987, cap-drop ALL, no-new-privileges, read-only root,
  1 CPU, 1 GiB RAM, 96 PIDs, 64 MiB tmpfs. This is not a final-image/native VPS test.
- Existing LIVE policy suite: 7/7 PASS; sandbox policy suite: 6/6 PASS.
- LIVE mocked browser/BFF regression: 51/51 PASS, no browser runtime errors;
  result in the ignored local evidence log
  `.tmp/live-order-copy-browser.log` and `.tmp/allsecure-live-browser/results.json`.

## Delivery boundary

The local delivery artifact is a **source hotfix bundle**, not a Docker image
archive or permission to enable charging. Its generated manifest identifies the
new commit, parent, exact source fingerprint and bundle SHA256. Import requires
the parent commit. DevOps can build directly from the clean release worktree.
No old image ID, build receipt, image scan or archive hash identifies the changed
source. Build a new uniquely identified five-image release through the existing
LIVE builder, verify the source fingerprint, rerun affected compiled-image HTTP
checks and scan the final image identities. Preserve the approved build/transfer
and native-acceptance checks; do not bypass them for this text change.

No ENV, dependency, schema or migration changes. No automatic renewals enabled.
The operator's supplied nine-CVE acceptance applies to the identified prior
package and stated purchase scope; this handoff does not widen it or claim new
scans. Automatic renewals remain outside that approval. The prior CV page-count
regression is unchanged and remains separately recorded in ALLSECURE-LIVE-REVIEW.

No VPS access, deployment, provider requests, email, real database changes, R2
operations or push. Main and its uncommitted mobile hero change are untouched;
tutorials and today's frontend presentation changes remain excluded.
