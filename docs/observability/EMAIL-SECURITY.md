# Email routing and logging acceptance addendum

20 December 2026. Isolated `feat/observability-analytics` source only. No real
messages, credentials, shared TEST configuration or production services accessed.
Activation is replaced in this candidate under the subsequent explicit authorization. Delivery grants, signing keys and payment settlement are unchanged.
The frozen release and its five images are unchanged.

## Implemented routing contract

`apps/api/src/mail/resend-mail.service.ts`, `getAdminRecipients()`:

- Removed the unconditional personal Gmail fallback. Administrative submission,
  opportunity and deletion notifications use only `ADMIN_NOTIFICATION_EMAIL`.
  Contact-form team notifications also use this configuration, replacing their
  previous fixed support inbox. Support addresses in message copy are unchanged.
- Configuration is a comma-separated list of plain email addresses, trimmed per
  member, validated using the existing class-validator dependency, and deduplicated
  case-insensitively while preserving the first spelling. Display names, empty
  comma members and malformed addresses fail. Bound: 50 configured members and
  16,384 configuration characters. No new fallback or startup recipient default.
- Missing/invalid administrative configuration fails the attempted notification
  before invoking the SDK, with a fixed configuration exception and safe event.
  Existing service-level catch/retry/accepted-response behavior remains in place:
  a public submission may still succeed while its admin notification fails.
- Customer account setup, password reset, revision, purchase/renewal confirmations,
  acknowledgements and opportunity publisher messages keep their original
  destinations. Configured sender-group precedence and provider idempotency keys
  remain unchanged. Contact `replyTo` remains the sender's email.
- VPS still rejects both TEST-routing variables at startup. The send boundary also
  rejects either variable when `APP_ENV=production` (including non-VPS production).
  Unset profile / TEST and staging retain explicit TEST redirection and sandbox
  payment-copy behavior. `NODE_ENV=production` alone does not turn staging into
  business production. No deployed TEST variables were edited.

**Compatibility action before a future rollout:** configure the complete intended
admin list explicitly, including any previously implicit personal/support mailbox
if the operator still wants it. Do not rely on the removed Gmail or fixed contact
destination. Existing TEST deployments with no/invalid admin list will report a
notification failure; customer mail does not require that list. Explicit
`APP_ENV=production` with TEST routing now fails mail delivery instead of silently
ignoring a copy. Remove those TEST variables before a production rollout.

## Logging and exception boundary

`ResendMailService.sendWithLogging()`, `ownData()`, `safeMailFailure()` and
`safeMailOperation()` form the common SDK boundary. No raw provider error reaches
the caller, an HTTP exception, legacy logger or observability event. Configuration
checks run at that common boundary as well. Both returned SDK errors and thrown
errors become fixed exceptions with no attached raw cause. Descriptor-only access
does not execute provider getters, proxy serialization, `message`, `stack`,
`cause`, body, header or `toJSON` hooks.

Diagnostics contain only a catalog event (`email.started`, `email.accepted`,
`email.failed`), fixed operation enum, bounded duration, existing safe UUID context
and allowlisted categories (configuration, auth, validation, rate limit,
unavailable, unknown, existing transport codes). Provider acceptance is not inbox
delivery. No new delivery/bounce webhook is claimed. Successful callers receive
only the bounded acceptance ID and null error; arbitrary SDK response fields are
discarded. Templates, actual provider payloads and idempotency options are not
logged or rewritten by this change.

Legacy stdout/stderr stays redacted with observability OFF. With capture ON, the
same safe event feeds the bounded error queue; no secondary raw-error path exists.
No addresses, recipient lists/CC/BCC/original TEST recipients, subjects, bodies,
passwords, links, provider IDs, tokens, credentials or provider request/response
objects are recorded. Original-recipient annotations remain inside intentionally
redirected TEST email content only, never telemetry. Existing audit summaries
accept only fixed status/range data, not mail payloads or exception text.

The additive migration
`20261220210000_email_diagnostics_allowlist/migration.sql` adds only the fixed
`mailOperation` enum to the bounded ApplicationError JSON constraint. It does not
add mail-content storage. Apply it with the other new migrations before enabling
DB capture on this candidate; old rows remain valid. Frozen source does not emit
the new metadata key and remains compatible with the additive constraint.

## Secure activation implemented in this candidate

Historical frozen source emailed a password with 32 random bits, no expiry and
only a UI reminder. That finding is resolved in candidate source, not retroactively
in the frozen release. Approval now creates a passwordHash=null account and issues
a crypto.randomBytes(32) token. Only SHA256 tokenHash, expiresAt and usedAt live in
ArtistAccountSetupToken; no plaintext password is generated, emailed or persisted.
The recipient selects an 8-128 character password (letter + number) on activation.

New URL: `/artist/activate#token=<64 lowercase hex characters>`. The client clears
the fragment immediately using replaceState, including React StrictMode handling;
the token remains in browser component/form state until POST, not in a server URL. No activation request runs
on page load. Merely opening/scanning GET or inspecting token validity is read-only.
Legacy setup URLs still work for uninitialized accounts within their stored expiry;
they cannot overwrite an established password. The global error filter returns
route templates, never raw query/path tokens. Infrastructure access logs still
need a separate sensitive-URL review for historical setup/reset/revision links.

Expiry: 24 hours, checked again inside the transaction. Resend under an account-row
lock invalidates every prior unused setup token, then creates a new one. Explicit
admin revoke also locks the account and invalidates all unused tokens. Resend is
generic for unknown/inactive/already-activated email; missing/provider failure is
sanitized and does not reveal mailbox state. A failed send can leave a valid
undelivered token; the operator/recipient can request a new link. There is no durable
invitation outbox or automatic retry claim. Approval stays committed if email fails,
as before. Concurrent resends can deliver an older now-revoked message; only the
latest committed token works. Never retry with an invented temporary password.

Consumption locks the account and atomically claims usedAt=null/unexpired token
with a compare-and-set. Concurrent completion produces one success; replay,
expired/revoked/inactive/established-account requests fail. All other activation and
reset tokens are invalidated on activation/password change/reset. Token/hash and
provider content never enter safe telemetry. Existing provider idempotency keys
for payment and notification flows are unchanged.

Rate limiter: bounded per-process map of at most1000 hashed keys, global600/min;
inspection/completion20/min per token hash, resend3/15min per normalized email hash.
Password changes share the bounded completion limiter keyed by account UUID;
password resets share credential-operation limits. No raw email/token/IP retained
in limiter keys. This is not a distributed throttle; multi-replica/edge abuse
budgets remain an operator acceptance gate. BFF resend caps stream1024 bytes and
1.5s body deadline, requires same-origin, and uses a 6s API timeout.

Legacy mustChangePassword accounts can authenticate, but ArtistAuthGuard permits
only their own session inspection and valid password change. Other guarded artist
operations return403. SSR redirects them to a dedicated change-password screen;
BFF stores the replacement token only in the existing HTTP-only cookie. Existing
admin authentication is unchanged. Normal established artist accounts retain login.

The additive sessionVersion column defaults0. Old signed artist sessions without
that claim are treated as0; successful activation/password change/reset increments
it and invalidates earlier sessions. Login rechecks the locked account/hash after
password verification to prevent a concurrent password change from minting a fresh
session using stale credentials. Existing password reset retains its one-hour TTL,
now consumes atomically under the same account lock; no auth secret was rotated.
DB grants for normal business tables already cover this field/token infrastructure.

Real-Prisma and mocked-provider results/limitations are recorded in
[SECURITY-ACCEPTANCE.md](SECURITY-ACCEPTANCE.md). Actual Resend/mailbox delivery,
link-rewriting and accessibility acceptance remain separate gates. Do not deploy
or claim those provider results from offline tests.

## Remaining signing-secret consideration: rotation is not isolated to auth

`AuthService.signAdminToken()/signArtistToken()/verifyToken()` and `auth-crypto.ts`
use `ADMIN_AUTH_SECRET` for signed sessions. Changing it invalidates old admin and
artist sessions; there is no multi-key grace implementation. Password hashes and
the independent random setup/reset token hashes do not derive from that secret.

`PortfolioPurchaseMailService.sendConfirmation()` also derives its deterministic
email delivery token from that secret and the purchase ID, paidAt and provider
reference. It upserts a grant by tokenHash, inheriting an existing active grant's
expiry and assigning maximumDownloads=5. `PortfolioCommerceService.grant()` checks
the stored hash, expiry, revocation and purchase state, rather than rederiving a
token using the current auth key. Therefore **already-issued links are not
automatically invalidated by auth-key rotation**; their existing grant rules
continue to apply.

A confirmation retry after rotation derives a different token/hash. While an
active grant still exists, this can create another grant with a fresh five-download
allowance; it does not change the old grant. The active-grant selection checks
expiry/revocation, not remaining downloads, so an exhausted but unexpired grant
can also qualify. Expired/revoked-all-grants purchases
are still refused. The email idempotency key remains purchase-based, while its
payload/link can differ. Resend documents a 24-hour deduplication window and a
409 conflict for the same key with a changed payload: review that interaction
before retrying confirmations during rotation. Do not bypass the provider key or
silently issue additional grants to resolve it. See
[Resend idempotency contract](https://resend.com/docs/dashboard/emails/idempotency-keys).

Before a real rotation, inventory outstanding grants, pause/review confirmation
retries, plan session reauthentication, expiry/revocation/quota behavior, and test
old links and retries in an approved disposable environment. A future distinct,
versioned delivery-signing key with explicit compatibility policy is recommended;
no such key, rotation or grant redesign is implemented or authorized here. Existing
settlement and notification retry behavior was deliberately left unchanged.

Source: `apps/api/src/modules/portfolio-projects/portfolio-purchase-mail.service.ts`
(`sendConfirmation`, HMAC/upsert); `portfolio-commerce.service.ts` (`grant`, download
accounting); `apps/api/src/modules/auth/{auth.service,auth-crypto}.ts`.

## Resend tracking review and operator gate

Resend click tracking replaces message links with redirects; open tracking adds a
message-specific tracking image. A redirect can reveal destination information
to tracking infrastructure and adds a dependency for sensitive-link navigation.
The email provider already receives the message contents; a URL fragment avoids
ordinary HTTP URL/referrer transmission but does not hide a link from that
provider, mailbox readers or link-rewriting/security infrastructure. Whether a
particular rewrite preserves fragments/encoding must be tested, not assumed.
Sources: [tracking behavior](https://resend.com/blog/open-and-click-tracking),
[domain settings](https://resend.com/docs/dashboard/domains/introduction).

Operator recommendation: disable open and click tracking for the domain used by
account/password/revision/delivery/payment mail. Different local parts on one
domain are not separate domain settings; a future marketing subdomain can use its
own reviewed policy. Confirm settings for every actual fallback/override sender
domain. No dashboard settings were read/changed, and no unsupported per-message
SDK option was introduced. A custom tracking domain still performs tracking.

Before release, authorized synthetic delivery must verify original destination,
URL encoding and fragment preservation in received HTML/plaintext, no unwanted
tracking redirects, expired/used/revoked denial and no state consumption on
security-scanner GET requests. Current offline tests do not certify provider or
mailbox behavior. Keep activation, legacy-session, secret-rotation and tracking decisions
explicit in the acceptance record; do not describe this as production approval.

## Verification and scope of evidence

- `node apps/api/test/mail-privacy.test.cjs`: 9 PASS, capture ON.
- `node apps/api/test/mail-privacy.test.cjs --capture-off`: 9 PASS, capture OFF.
- Existing routing 14 PASS; mail frame 5 PASS; receipt/template 12 PASS; logs
  privacy/queue/HTTP suite 21 PASS. No real provider requests.
- Mocked SDK attacks include personal data, passwords/tokens/URLs, raw returned
  errors, thrown transport/HTTP errors, response headers, accessor traps, proxies,
  missing provider configuration and arbitrary fields. Assertions inspect complete
  stdout/stderr, propagated exception/actual Nest HTTP response, actual safe
  ApplicationError writer serialization and audit SQL parameters with a fake DB.
- Real disposable PG18 runs the entire historical/additive migration chain,
  preserves legacy data, rejects arbitrary/null mail operation metadata and accepts
  the fixed enum. No application/provider/production database was contacted.
- Initial PG fixture run exposed a temporary-init-server readiness race; test
  now waits for completed initialization and final readiness. Successful rerun
  removed only its exact owned network-none container; no images were deleted.

Mock persistence is not a full live-app Prisma outage or inbox-delivery test.
No new CVE scan, native VPS acceptance or frozen-image acceptance is implied.
