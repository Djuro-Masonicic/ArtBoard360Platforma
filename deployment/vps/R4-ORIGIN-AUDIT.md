# R4 systemic Origin/CSRF audit supplement

Status: final compiled-image qualification PASS for the consolidated R4 release artboard-phase1-18c5c32181, built source0ddf843b915c2f2d3e3a03bde7fdd6bd275f5c32. HTTPS Nginx:78 legitimate operations,624 blocked origins,78 Fetch Metadata variations and5 authentication checks; real Chrome8 mutation flows also PASS without Referer. Full release identities and operational limits: R4-RELEASE-HANDOFF.md. Public launch is not approved. Preserve earlier R4 and R3 artifacts.

## Root cause and differences

R3 compared browser Origin with internal NextRequest.url. Self-hosted Next can construct https://0.0.0.0:3000 even when Nginx Host/X-Forwarded-Host/Proto/Port are correct. Referrer-Policy:no-referrer is not the cause: browser same-origin mutations retain Origin even without Referer. SITE_BASE_URL was not consulted in R3, so no R3 ENV-only remedy exists.

The original R4 already routes collection snapshot PUT (and create/order/membership/cover/PATCH/DELETE) through artist-collections-proxy -> canonical request-origin helper. Thus a collection403 from active R3 does not prove a separate unfixed comparison in R4. Final qualification must include it, not infer coverage from the original three tests.

Canonical VPS authority is ARTBOARD_DEPLOYMENT_PROFILE=vps plus validated HTTPS root SITE_BASE_URL=https://artstudio360.me; INTERNAL_API_BASE_URL remains http://api:4000. Never infer public authority from arbitrary Host/forwarded headers, NODE_ENV alone, or Referer. On this profile Origin is required; missing/null/foreign/internal/substring origins and cross-site Fetch Metadata are rejected. Invalid explicit profile/configuration is fail-closed. Existing unset TEST request-origin/optional-Origin defaults remain; no deployed TEST configuration changes.

All source definitions of Nedozvoljen zahtjev. / Nedozvoljen izvor zahtjeva. are in Web BFF guard responses, not Nest API. Additional variants include Nedozvoljeno porijeklo zahtjeva., Invalid request origin. and bare403. Search was expanded beyond message matching to every Origin/Referer/Fetch Metadata access and all exported POST/PUT/PATCH/DELETE handlers.

Nineteen previously unguarded handler exports in17 files now invoke the same canonical rejection helper BEFORE session-cookie access, multipart/body parsing or upstream work. Includes profile/artworks, account password, opportunities, admin review/generation and from-profile creation. Activation resend's separate equality comparison is replaced by the same required-Origin helper: this also closes null===null when configuration and Origin are absent. Existing strict payment/analytics guards retain their stricter required-Origin/Fetch Metadata constraints. The permanently retired checkout endpoint remains unconditional404, with no side effect or revived feature.

## API and Server Actions boundary

Nest main.ts installs CORS with configured env.webOrigins (WEB_ORIGIN); CORS is a response/browser policy, NOT API authorization or a CSRF rejection mechanism. The API does not consume artist/admin session cookies. ArtistAuthGuard/AdminAuthGuard explicitly require Authorization:Bearer and resolve the authorized owner/role; Web translates HTTP-only cookies to bearer server-side. X-Portfolio-Delivery and revision bearer capabilities are separate scoped credentials. Internal analytics requires its ingress credential. AllSecure callbacks/webhooks have provider signature verification and must not acquire browser-Origin requirements. Public submission/auth/contact/guest routes are deliberately public with their existing validation/admission/abuse rules. No API Origin guard uses request URL/Referer and no API emits the two reported messages. No API CORS/auth/webhook/payment implementation change is made by this supplement.

Next Server Actions (artist/admin login/logout/setup password) use Next's framework Origin versus Host/X-Forwarded-Host validation, distinct from custom BFF handlers. Existing correct proxy headers are needed there; no allowedOrigins wildcard or framework bypass is introduced. No Referer dependence is added. Forwarded-header correctness must still be independently verified on the real host after rollout approval.

## Complete exported Web mutation inventory

AST enumeration follows exported functions, const aliases, export aliases, local helper functions and imported proxy helpers, rather than relying on filename/message search. 50 mutation exports: 49 reach the canonical guard; one retired404. Dynamic catchalls expose additional concrete operations, covered by the final HTTPS matrix. Auth remains independent: valid Origin cannot manufacture a session or role. Analytics disabled/consent opt-out may return204 without doing work; its enabled ingestion still checks Origin and same-origin Fetch Metadata.

| Method | BFF route family | Policy |
|---|---|---|
| POST | /api/admin/artworks/upload | Canonical shared guard |
| POST | /api/admin/opportunities | Canonical shared guard |
| PATCH | /api/admin/opportunities/[id] | Canonical shared guard |
| DELETE | /api/admin/opportunities/[id] | Canonical shared guard |
| POST | /api/admin/portfolios/[id]/generate-pdf | Canonical shared guard |
| POST | /api/admin/submissions/[id]/request-revision | Canonical shared guard |
| PATCH | /api/admin/submissions/[id] | Canonical shared guard |
| POST | /api/analytics/page | Canonical shared guard |
| POST | /api/artist/artworks/upload | Canonical shared guard |
| POST | /api/artist/artworks/[id]/image | Canonical shared guard |
| DELETE | /api/artist/artworks/[id] | Canonical shared guard |
| PATCH | /api/artist/artworks/[id] | Canonical shared guard |
| POST | /api/artist/change-password | Canonical shared guard |
| POST | /api/artist/collections/[[...operation]] | Canonical shared guard |
| PATCH | /api/artist/collections/[[...operation]] | Canonical shared guard |
| PUT | /api/artist/collections/[[...operation]] | Canonical shared guard |
| DELETE | /api/artist/collections/[[...operation]] | Canonical shared guard |
| PATCH | /api/artist/dashboard/[...path] | Canonical shared guard |
| POST | /api/artist/dashboard/[...path] | Canonical shared guard |
| POST | /api/artist/opportunities/[id]/apply | Canonical shared guard |
| POST | /api/artist/portfolio-projects/from-profile | Canonical shared guard |
| DELETE | /api/artist/portfolio-projects/[id] | Canonical shared guard |
| PATCH | /api/artist/profile | Canonical shared guard |
| POST | /api/artist/profile-image | Canonical shared guard |
| POST | /api/artist/promotions/purchases/[id]/allsecure-payment | Canonical shared guard |
| POST | /api/artist/promotions/purchases/[id]/retry | Canonical shared guard |
| PUT | /api/artist/promotions/[[...path]] | Canonical shared guard |
| POST | /api/artist/promotions/[[...path]] | Canonical shared guard |
| PUT | /api/artist/qr-cards/[[...path]] | Canonical shared guard |
| POST | /api/artist/qr-cards/[[...path]] | Canonical shared guard |
| POST | /api/artist/subscription/billing/[...path] | Canonical shared guard |
| POST | /api/artist/subscription/checkout | Retired; always404 |
| POST | /api/artist/subscription | Canonical shared guard |
| DELETE | /api/artist/subscription | Canonical shared guard |
| POST | /api/artist/subscription/[action] | Canonical shared guard |
| POST | /api/auth/artist/forgot-password | Canonical shared guard |
| POST | /api/auth/artist/resend-activation | Canonical shared guard |
| POST | /api/auth/artist/reset-password | Canonical shared guard |
| POST | /api/contact | Canonical shared guard |
| POST | /api/opportunities/submit | Canonical shared guard |
| POST | /api/opportunities/[id]/view | Canonical shared guard |
| POST | /api/portfolio-commerce/purchases/[id]/allsecure-payment | Canonical shared guard |
| POST | /api/portfolio-commerce/purchases/[id]/email-access | Canonical shared guard |
| POST | /api/portfolio-commerce/purchases/[id]/retry | Canonical shared guard |
| POST | /api/portfolio-commerce/[...operation] | Canonical shared guard |
| POST | /api/portfolio-editor/[action] | Canonical shared guard |
| PATCH | /api/portfolio-projects/[id]/actions/[...operation] | Canonical shared guard |
| POST | /api/portfolio-projects/[id]/actions/[...operation] | Canonical shared guard |
| DELETE | /api/portfolio-projects/[id]/actions/[...operation] | Canonical shared guard |
| PATCH | /api/portfolio-projects/[id] | Canonical shared guard |

## Qualification contract

Targeted tests enumerate every export and prove new guards reject before cookie/body/upstream side effects. Final actual-image tests must traverse local Nginx TLS with Host/X-Forwarded-* production headers and Referrer-Policy:no-referrer, without Referer, using a trusted synthetic certificate. All concrete dynamic branches/methods, artist/admin/guest/capability sessions and authentication failures must be represented. Untrusted Origin must cause403 and zero upstream requests; authenticated same-origin must reach only the synthetic upstream. Email, billing and provider paths are transport mocks only; no notifications, charges, job activation or production records are permitted. Preserve private file queue/privacy/lifecycle fixes and repeat their final-image regression.

No migrations, schema/dependency changes, security-policy weakening, R2/object/infrastructure changes, push, merge or automatic deployment. Existing maintenance503 and all prior artifacts remain. A new source SHA/fingerprint/receipt is mandatory for changed Web code; old R4 hashes are not silently reused.
