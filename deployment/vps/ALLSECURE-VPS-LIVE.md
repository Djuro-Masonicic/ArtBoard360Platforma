# AllSecure LIVE on release/vps

Source preparation only. No deployment, real provider call or payment is performed
by these changes. The temporary 2 EUR verification page is intentionally absent.
Normal Premium prices, one-time prices, quotas and calendar billing remain intact.
Today's tutorials and Art Studio mobile presentation changes are excluded.

## API runtime configuration

Place values through the existing secure DevOps configuration channel in
`/etc/artboard/application/api.env`. Never commit this real file or send credentials
in chat. Preserve all existing database TLS, storage, auth, origin and mail settings.

```dotenv
NODE_ENV=production
APP_ENV=production
ARTBOARD_DEPLOYMENT_PROFILE=vps
ALLSECURE_SANDBOX_ENABLED=false
ALLSECURE_LIVE_ENABLED=true
ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT=live-real-charges
ALLSECURE_API_ORIGIN=https://asxgw.com
ALLSECURE_API_USERNAME=REPLACE_WITH_LIVE_USERNAME
ALLSECURE_API_PASSWORD=REPLACE_WITH_LIVE_PASSWORD
ALLSECURE_API_KEY=REPLACE_WITH_LIVE_API_KEY
ALLSECURE_SHARED_SECRET=REPLACE_WITH_LIVE_SHARED_SECRET
ALLSECURE_CALLBACK_URL=https://artstudio360.me/payments/allsecure/webhook
SITE_BASE_URL=https://artstudio360.me
WEB_ORIGIN=https://artstudio360.me
# Initial qualification: configured LIVE gateway, no new charges or renewals.
ALLSECURE_PAYMENTS_ENABLED=false
PREMIUM_RECURRING_ENABLED=true
BILLING_WORKER_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=false
```

Remove `ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT` entirely when selecting LIVE.
Remove `EMAIL_TEST_RECIPIENT` and `PAYMENT_TEST_COPY_EMAIL`; VPS forbids them.
Flags accept exact `true`/`false`; the LIVE origin must be exactly as above, without
a trailing slash. Wrong/mixed mode, missing credentials, unsafe callback or missing
acknowledgement fail startup. Live credentials never enable charging implicitly.

The API URL is not the Payment.js public integration key. Four API credential
values stay exclusively server-side. Normal Resend sender/recipient settings stay
unchanged; no test copies are introduced.

## Web build and receipt

Build Web with the **LIVE public Payment.js integration key** supplied by AllSecure:

```text
PUBLIC_ALLSECURE_INTEGRATION_KEY=<LIVE public integration key>
```

Compose maps this build input to
`NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY`. Changing `web.env` or restarting an
old image does not update a compiled public key. Never supply API username,
password, API key or shared secret to a Web build.

The API checkout catalog selects the pinned LIVE Payment.js URL
`https://asxgw.com/js/integrated/payment.1.3.min.js`. Sandbox stays pinned to
`https://asxgw.paymentsandbox.cloud/js/integrated/payment.1.3.min.js`.
LIVE checkout has no sandbox banner/test-card label. Stored historical receipt
labels retain the actual environment of their transaction.

For the repository's isolated build/acceptance runner, supply the public key in the
process environment through the operator's secure channel, then run:

```powershell
node deployment/vps/test/run-linux.cjs --native-only --production-origins --allsecure-live
```

Do not combine `--allsecure-live` and `--allsecure-sandbox`. The receipt records
`buildInputs.paymentEnvironment=live` and the exact public build inputs. A change
of source or public key requires new image identities and a new matching receipt;
old R4/sandbox archives and hashes do not identify this source. No new images or
transfer archive are claimed by this source-only change.

The external `Build-ArtBoardRelease.ps1` belongs to the separate DevOps workspace.
If it still prompts for a SANDBOX key or invokes `--allsecure-sandbox`, DevOps must
update that mode before building this LIVE release. Do not enter a LIVE key into
a workflow whose receipt claims SANDBOX. The repository runner above supports
the explicit LIVE build mode; this task does not modify that external script.

## Controlled opening and pause

1. Build and qualify new API/Web images from the reviewed release commit and LIVE
   public build input. Preserve rollback artifacts. Run native VPS acceptance via
   DevOps before activating payments. This document is not deployment approval.
2. With `ALLSECURE_PAYMENTS_ENABLED=false`, verify health, catalog mode, public
   callback routing and compiled public key identity. No debit should be possible.
3. After operator approval, set `ALLSECURE_PAYMENTS_ENABLED=true` and recreate the
   API with the existing reviewed deployment procedure. This enables normal
   one-time purchases and initial Premium purchases with explicit card-storage
   consent. `PREMIUM_RECURRING_ENABLED=false` can independently disable Premium
   charging while one-time charging stays enabled.
4. Keep `BILLING_WORKER_ENABLED=false` during initial checks. Enable the existing
   billing CLI only on the designated scheduler after checking due accounts,
   receipts and provider registration references. No accelerated test renewal is
   enabled on VPS. Normal renewal retains its calendar date and 18:30 Podgorica
   cutoff. Enabling a flag does not install or create a scheduler.
5. To pause charges, set `ALLSECURE_PAYMENTS_ENABLED=false` and recreate the API.
   This stops new SINGLE, INITIAL and RECURRING requests. Leave LIVE mode,
   credentials and callback active: signed callbacks, authenticated status checks,
   existing receipts/downloads, cancellation and manual Deregister still work.

A pause cannot cancel a debit already accepted/in flight; allow its verified
settlement and inspect the result. Never blindly repeat an uncertain transaction.

The existing reverse proxy must forward POST `/payments/allsecure/webhook` to API
with the original raw body/path and signature headers, without browser session or
CSRF requirements. Browser mutation routes remain protected by their existing
same-origin guard and authentication/delivery capabilities. Do not relax CSRF.
Review any host-managed CSP for the provider's approved LIVE Payment.js/iframe
origins; this task does not change host Nginx or security headers.

## Environment binding and compatibility

No schema, migration or dependency changes are introduced. Attempts reserve a
`PAYMENT_ENVIRONMENT` audit record in the same locked database transaction before
the provider call. Status/webhook handling refuses a mismatched environment.
LIVE refuses unmarked historical attempts. New LIVE saved-card renewals and
Deregister require the same owner's verified paid Premium receipt for the initial
registration UUID in LIVE. Sandbox references are never reused for LIVE.

Preserve these environment markers and initial payment receipts as financial
records; deleting them makes LIVE recovery/renewal fail closed. There is currently
no AllSecureLog retention job. Do not switch a database with unresolved LIVE
attempts back to sandbox. Finish reconciliation and card cleanup in its original
environment before a credential/mode change. Changing the merchant account while
remaining in LIVE also requires operator reconciliation of existing registrations.

Legacy TEST sandbox still works with its existing settings when new flags are
unset. The new explicit `ALLSECURE_PAYMENTS_ENABLED=false` in the VPS example also
pauses sandbox charges: sandbox operators must consciously opt in to `true`.
Main, Vercel/Railway configuration and deployed environments are untouched.
