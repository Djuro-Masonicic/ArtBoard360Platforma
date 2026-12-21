# Restricted AllSecure LIVE verification on Railway / Vercel

This is an opt-in, real-money verification mode, not public payment activation.
Only configured, active artist accounts can prepare and submit the server-fixed
2.00 EUR transactions. Public catalogue prices remain unchanged. Normal checkout
is deliberately blocked while this mode is active on the selected API service.
The VPS release and its configuration are not changed by this work.

## Apply source before changing credentials

Deploy the reviewed source to the chosen Railway API and Vercel Web. This change
includes **one additive migration**:
`20261221160000_allsecure_live_verification`. It adds `liveVerification=false`
to subscriptions and invoices and allows 200 cents only on marked records.
Existing rows, regular price constraints and purchased entitlements remain intact.
Generate both Prisma clients during build and apply migrations before starting the
new API. Do not point an older application build at LIVE credentials.

Existing migration command (Railway, chosen service only):

```sh
npm run prisma:deploy:railway --workspace @artboard/api
```

Do not run this against another database or the VPS. Existing builds are readable
against the additive schema, but rollback must first disable charging and drain
unresolved LIVE operations. Leave verification rows and their markers intact.

## Railway runtime variables

Enter real values only in Railway Variables. Never paste private credentials into
chat, source, screenshots, build arguments or logs. Preserve other application,
database, R2 and authentication variables. Existing APP_ENV may stay `staging`;
this explicit payment mode is independent from the application environment.

```dotenv
ALLSECURE_LIVE_VERIFICATION_ENABLED=true
ALLSECURE_LIVE_VERIFICATION_EMAILS=VISA_REVIEWER_EMAIL,MASTERCARD_REVIEWER_EMAIL
ALLSECURE_API_ORIGIN=https://asxgw.com
ALLSECURE_SANDBOX_ENABLED=false
PREMIUM_RECURRING_ENABLED=true
BILLING_WORKER_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=false
PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=false
ALLSECURE_API_USERNAME=LIVE_USERNAME
ALLSECURE_API_PASSWORD=LIVE_PASSWORD
ALLSECURE_API_KEY=LIVE_API_KEY
ALLSECURE_SHARED_SECRET=LIVE_SHARED_SECRET
ALLSECURE_CALLBACK_URL=https://YOUR_RAILWAY_API_HOST/payments/allsecure/webhook
SITE_BASE_URL=https://YOUR_VERCEL_WEB_HOST
WEB_ORIGIN=https://YOUR_VERCEL_WEB_HOST
```

Use two real reviewer email addresses belonging to existing empty accounts, not
the placeholder strings above. At most ten addresses are accepted, normalized
and deduplicated. Remove `EMAIL_TEST_RECIPIENT` and `PAYMENT_TEST_COPY_EMAIL`
entirely. Startup refuses mixed sandbox/LIVE settings, enabled billing workers,
accelerated sandbox renewals, missing credentials and malformed allowlists.

Disable the GitHub sandbox billing workflow (`PREMIUM_BILLING_TEST_ENABLED=false`)
and any external scheduled billing process against this database before changing
the payment environment. Do not put LIVE credentials in that sandbox workflow.

Keep production sender configuration pointing to the verified domain, e.g.
`RESEND_PAYMENTS_FROM_EMAIL=ArtBoard <payments@artstudio360.me>`. Confirmation
emails remain customer-facing and are sent for verified real outcomes. No TEST
recipient rerouting or payment copies are permitted in this mode.

## Vercel build and runtime variables

```dotenv
NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=LIVE_PUBLIC_PAYMENT_JS_INTEGRATION_KEY
INTERNAL_API_BASE_URL=https://YOUR_RAILWAY_API_HOST
SITE_BASE_URL=https://YOUR_VERCEL_WEB_HOST
```

The public integration key is **not** API_KEY, username, password or shared secret.
Use the LIVE Payment.js public key provided/confirmed by AllSecure. Rebuild and
redeploy Web after setting it; restarting an old build cannot update the embedded
key. The dedicated page uses `https://asxgw.com/js/integrated/payment.1.3.min.js`;
ordinary sandbox card fields keep their original sandbox script.

AllSecure must permit the actual Vercel origin for the LIVE integration key and
merchant. If the key is approved only for `https://artstudio360.me`, credentials
alone will not make a different Vercel domain eligible; obtain provider approval
for that origin or perform the controlled verification on the approved domain.

The BFF accepts writes only with the configured public origin and an artist
session cookie. Ensure any CSP allows the LIVE hosted fields/script and that the
Railway webhook is reachable without login. Preserve the raw signed body and
signature headers. Do not disable CSRF protection to fix configuration errors.

## Controlled real-card sequence

Open `https://YOUR_VERCEL_WEB_HOST/placanje/provjera` while signed into the first
allowlisted empty artist account. There is no public navigation link and the page
is noindex, but the actual protection is API authorization and price validation.

1. Accept payment terms and separate saved-card consent. Choose Premium 2.00 EUR,
   fill the real buyer/address and hosted card fields, pay with VISA and complete
   any bank challenge. This first action really charges 2.00 EUR.
2. Wait for PAID and the receipt. Choose renewal, then explicitly confirm another
   real 2.00 EUR charge. It uses the newly registered LIVE card and the normal
   recurring settlement path. Only one verification renewal per registration is
   allowed, including across tabs, repeated requests, failures and restarts.
3. Wait for the verified outcome, then choose Deregister and confirm. Verify
   `SUCCEEDED`; a click alone is not proof of deletion. Deletion is not a refund.
4. If needed, buy the separate 10-post Generator pack for 2.00 EUR. Exactly ten
   credits are granted only by a verified payment event, once. It does not save
   a card or recur.
5. Sign out; use the second empty allowlisted account and Mastercard for steps
   1–3. A previous sandbox card or active Premium account cannot be silently reused.

Keep the operation IDs and verified receipts for AllSecure's final review.
No charge is sent on page load, reload, polling or preparation alone. Requests
that lose their response must be reconciled by status before another payment;
POST debits are never automatically retried. The page polls at most six minutes,
then offers a manual status refresh.

## Continue a pending LIVE renewal

An AllSecure `REDIRECT` response is not a completed payment. The browser must
open the gateway-provided URL. New verification renewals now return that URL to
the browser instead of silently remaining on the verification screen.

For a renewal already pending before this correction, deploy the corrected API
and Web, reopen `/placanje/provjera` using the same artist account, accept the
payment terms and choose **Nastavi potvrdu postojeće obnove**. This authenticated,
CSRF-protected action sends **STATUS only**, using the existing merchant attempt
ID. It checks the owner, LIVE marker, transaction UUID, DEBIT type, 2.00 EUR amount
and currency before accepting `redirectUrl` or `extraData.redirectUrl` from the
authenticated provider response. It never submits another DEBIT or resets the
invoice. A final status uses the existing settlement path; an uncertain response
keeps the attempt pending. Deregister remains blocked while payment is unresolved.

The redirect must use HTTPS without embedded credentials. The URL is returned
only in the owner's private, no-store response; it is not persisted as a reusable
capability or included in application/audit logs. Polling and reload never navigate
or charge automatically. Unknown, invalid or expired redirects must be resolved
with AllSecure rather than opening a second payment attempt.

This correction introduces no migration or environment variable. Both API and Web
must be updated. Existing successful payments and pending attempt IDs are kept.
An interactive bank confirmation does not by itself establish that unattended
merchant-initiated recurring payments are fully configured: AllSecure must confirm
the expected LIVE behavior if a RECURRING request requires a customer redirect.

## Operator-prepared repeat verification

After every submitted payment has a final outcome and the current registration
has a confirmed `SUCCEEDED` Deregister, the operator may prepare the same
allowlisted TEST account for another complete round. Preserve every attempt,
paid invoice, receipt, credit and provider audit record. Cancel only the explicitly
reviewed unpaid verification invoice and clear the already deregistered current
subscription reference; never mark an unconfirmed deregistration as successful.
Passwords and artist content stay unchanged. This is not a refund.

The operator records an internal `LIVE_VERIFICATION_RECOVERY` / `ROUND_RESET`
audit entry. The verification screen lists operations from the latest prepared
round, so historical successful payments do not disable the new initial or pack
buttons. Old transaction records remain accessible through their ordinary
history/status routes and retain all LIVE authorization markers. There is no
public reset endpoint. Preparation sends no provider request or email; a new
2.00 EUR charge still requires the account owner's explicit action and consent.

## Safety and rollback

Existing sandbox orders, references and delivery capabilities are rejected at the
outbound LIVE gateway boundary and by the signed LIVE callback boundary. Every
eligible transaction has a server-owned durable LIVE marker and owner check.
Prepared amount and currency are frozen at 200 cents / EUR; client pricing is
rejected. Automatic workers remain off; marked verification subscriptions are
excluded from ordinary renewal selection even if that worker is later enabled.

Do not remove allowlisted accounts/credentials or disable callbacks while LIVE
operations are unresolved. First verify all pending outcomes and confirm both
Deregister operations; cancel the two verification subscriptions. Preserve their
transaction history. Keep billing off. Only then disable this mode and restore
the saved sandbox variables and Web public key/script selection, rebuilding Web.
The existing sandbox remains the default when the new flag is absent. Public
LIVE payment activation requires a separate approved rollout.

Local tests use only disposable PostgreSQL, synthetic data, intercepted gateway
requests and mocked email. They cannot establish that the actual LIVE credentials,
merchant registration, 3DS, webhook reachability or delivery configuration work.

## Local verification evidence

- New LIVE API suite: 8/8 passed, including database constraints, unauthorized
  accounts, amount/currency manipulation, old sandbox references, signed callback
  mismatch, concurrent renewal/deregistration and exactly ten Generator credits.
  Redirect regression covers resuming an existing renewal with STATUS only,
  ownership/consent/identity checks, invalid URLs, concurrent continuation,
  URL privacy and terminal settlement without a second debit.
- Existing Premium/sandbox API suite: 89/89 passed.
- Actual Next.js BFF/browser checks: 7 passed, covering access, CSRF, hosted-fields
  handoff, explicit confirmations, reload reconciliation, new/pending renewal
  redirects without a duplicate debit and responsive layouts.
- Existing one-time checkout suite: 64/65. The only failure is the existing Guest
  CV assertion that assumes exactly two PDF pages. The unchanged main baseline
  independently produces the same 64/65 result and same assertion failure.
- API and Web TypeScript checks and `git diff --check` passed.

No real provider operation was performed. This evidence is not confirmation of
LIVE merchant/domain eligibility or approval to deploy or charge a real card.
