# AllSecure sandbox on production infrastructure

Local preparation only. No deployment, real provider requests, email, payment,
worker activation or production configuration changes are authorized by this file.
The qualified R4 images and transfer package remain unchanged.

## Deliberate exception, safe defaults

Application/database/authentication environment remains `APP_ENV=production`,
`NODE_ENV=production`, `ARTBOARD_DEPLOYMENT_PROFILE=vps`. Database TLS, target
restrictions, private upload storage, CSRF, authentication and email privacy stay
under the VPS production contract. Do not set APP_ENV=staging to enable payments.

Only an exact explicit configuration enables the pinned sandbox. Existing TEST
deployments need no new setting; their behavior is preserved. Unset acknowledgement
keeps VPS payments disabled. Unknown/padded acknowledgements and any other gateway
origin fail startup. Existing sandbox response signatures and settlement checks,
consent, transaction idempotency, amounts, monthly periods and quotas are unchanged.

The sandbox is the real AllSecure test gateway, not a simulated successful payment.
It can send customer-facing test confirmations if real Resend is separately enabled.
Receipts/catalogs remain marked sandbox, including on production infrastructure.

## Operator runtime configuration (placeholders, do not copy secrets into Git)

In the API environment, only after separate operational approval:

```dotenv
ALLSECURE_SANDBOX_ENABLED=true
ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT=sandbox-only-no-real-charges
ALLSECURE_API_ORIGIN=https://asxgw.paymentsandbox.cloud
ALLSECURE_API_USERNAME=REPLACE_WITH_EXISTING_SANDBOX_USERNAME
ALLSECURE_API_PASSWORD=REPLACE_WITH_EXISTING_SANDBOX_PASSWORD
ALLSECURE_API_KEY=REPLACE_WITH_EXISTING_SANDBOX_API_KEY
ALLSECURE_SHARED_SECRET=REPLACE_WITH_EXISTING_SANDBOX_SHARED_SECRET
ALLSECURE_CALLBACK_URL=https://artstudio360.me/payments/allsecure/webhook
PREMIUM_RECURRING_ENABLED=true
BILLING_WORKER_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=false
```

`EMAIL_TEST_RECIPIENT` and `PAYMENT_TEST_COPY_EMAIL` remain forbidden on VPS,
including this sandbox exception. Keep existing production R2/database settings.
Do not copy TEST database or bucket values. Existing Resend sender/recipient
configuration remains unchanged; actual email use requires separate approval.

This enables checkout for guest Portfolio/CV, authenticated extra Portfolio exports,
Generator packs and Premium INITIAL, plus signed webhook/status reconciliation and
explicit saved-card removal. Existing recurring renewal logic is available to the
one-shot CLI only when BILLING_WORKER_ENABLED is deliberately supplied as true.
The API module does not schedule a billing loop. Do not activate that CLI or any
scheduler without separate approval. It processes due subscriptions, not every new
INITIAL automatically. Calendar monthly renewal remains unchanged. The old rapid
first-renewal flags are still forbidden on VPS; reviewer-only manual sandbox renewal
retains the existing account allowlist. No newly provisioned reviewer is implied.

Ingress must forward POST `/payments/allsecure/webhook` to API port 4000 without
rewriting the path/body used by signature verification. This external signed
webhook cannot depend on an operator's maintenance-bypass cookie. The user-facing
checkout/return remains `/pretplata/placanje` on the approved HTTPS site origin.
Keep the R4 BFF/Origin routing contract. DevOps must explicitly check webhook
reachability behind maintenance; this package does not alter Nginx or maintenance.

## Build-time public key

`NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY` is browser-public, distinct from the
private ALLSECURE_API_KEY/password/shared secret. Compose receives it through
`PUBLIC_ALLSECURE_INTEGRATION_KEY` while building Web. Runtime web.env/restart cannot
change an already compiled value. The previously used key is reused locally, never
substituted with a new invented key or a server credential. It is not committed.

The isolated build/acceptance runner supports:

```powershell
# PUBLIC_ALLSECURE_INTEGRATION_KEY must already contain the existing public key.
# This runner builds unique local tags; it never changes production containers.
node deployment/vps/test/run-linux.cjs --native-only --production-origins --allsecure-sandbox
```

Without `--allsecure-sandbox`, the original empty-key acceptance behavior remains.
The receipt binds the actual public key, source fingerprint and every image ID;
reuse with a different key or source is rejected. No production credentials or
ENV files are passed into the synthetic acceptance containers.

## Live activation is a separate gate

This change deliberately cannot send real charges. A live endpoint is rejected.
Live credentials must not be placed against the sandbox endpoint. When AllSecure
provides them, confirm their live gateway, Payment.js URL, public key and callback
contract, then approve live activation. The current Payment.js script and customer
labels are sandbox-specific, so claiming a credentials-only live switch today
would be incorrect. Rotating the frontend public key requires a new Web build.

Sandbox success still grants application entitlements and saves sandbox transaction
references in the configured database. Before live activation, explicitly inventory
and reconcile test orders, invoices, card registrations and entitlements. A sandbox
registeredTransactionId must never be reused for a live recurring debit; switching
credentials alone does not convert it into a live registration. Do not delete or
rewrite existing records as an implicit part of credential rotation. Any targeted
test-account reset or removal requires its own reviewed, auditable operator action.

## Acceptance and rollback

Use synthetic provider transport only for local tests. Exercise successful and
declined one-time/Premium INITIAL/RECURRING payments, signed/invalid webhook,
status recovery, consent, saved-card DEREGISTER, receipts and recipient privacy.
Confirm default VPS disabled, explicit VPS sandbox enabled, incorrect configuration
blocked and legacy TEST compatibility. No real provider requests in this suite.

For an operationally approved rollback: stop new checkouts, resolve in-flight
transactions before disabling callback/status reconciliation, and restore reviewed
R4 image IDs/configuration without changing schema. Simply disabling an active
gateway while transactions are in flight can prevent their reconciliation.
No schema changes/migrations, dependency changes or existing data transformations.
After in-flight transactions are resolved, disabling this exception requires
`ALLSECURE_SANDBOX_ENABLED=false`, `PREMIUM_RECURRING_ENABLED=false`,
`BILLING_WORKER_ENABLED=false` and removal of
`ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT` from the environment entirely. An empty
or contradictory acknowledgement deliberately fails startup.
# LIVE migration note

For the general LIVE release contract see [ALLSECURE-VPS-LIVE.md](./ALLSECURE-VPS-LIVE.md).
This document describes the separate sandbox setup. The current VPS example has
`ALLSECURE_PAYMENTS_ENABLED=false`; explicit sandbox testing must set it to true.
