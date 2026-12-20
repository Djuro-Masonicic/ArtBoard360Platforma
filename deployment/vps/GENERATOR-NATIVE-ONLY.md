# Generator native-only transition

The native-only implementation supersedes the historical Chromium fallback requirement
in the Phase 1/integration reports. It is not deployment or worker activation
approval. Original commits and previously transferred images are unchanged.

## Rendering and text

All newly generated jobs use renderer revision 14. Template selection never
chooses an older HTML revision based on the contents of a text field. Production
Generator rendering uses SVG, fontkit and Sharp only; it imports no Playwright.

Alcyone remains the primary font for its existing glyphs. Latin extensions and
Cyrillic missing from Alcyone use the pinned, already installed DejaVu Sans
Regular/Bold faces. The same font files and metrics serve browser SVG previews
and exported outlines. Their license accompanies the public files. New text is
normalized to NFC; input is not silently truncated, transliterated or stripped.
Montenegrin Cyrillic С́/З́ (both cases) use U+0301 with the bundled DejaVu mark
anchors. Standalone acute marks and unsupported combining sequences are rejected;
common decomposed Latin accents compose through NFC. Invisible format controls,
including soft hyphen, are rejected even if a font contains a glyph for them.
Emoji, unsupported scripts and format characters produce a field-specific 400
before a generation transaction, quota reservation, image read or upload.
Drafts remain editable so users can correct unsupported text.

The shared text predicate also checks upper/lowercase expansions because stages
can apply text-transform. Replaced source titles/descriptions do not block a job.
The SVG layout, dimensions, crop controls, palettes and artwork limits remain.

## Existing data

READY PNG/ZIP downloads are unchanged and never render the document again.
Native revisions 10–13 retain their rendering paths. Historical HTML revisions
1–9 and unknown revisions cannot be regenerated without a browser. A queued or
expired historical HTML job is explicitly marked FAILED with
UNSUPPORTED_NATIVE_SNAPSHOT under its row lock; its reservation is released by
the existing quota query. Its snapshot is never upgraded or rewritten. Retrying
from an editable configuration creates a new revision-14 generation.

This behavior is intentional for the approved fresh production launch. Do not
import pending HTML jobs assuming that they will still be rendered. TEST runtime
and defaults require no new service or environment variables, but the Generator
code itself is deliberately native-only in every environment after deployment.

## Images and configuration

The VPS API no longer installs Chromium or its browser OS dependencies. Runtime
pruning removes Playwright packages retained as optional dependencies. Playwright
remains a development dependency for testing the user-facing browser UI; this
does not introduce a production renderer/browser process.

CHROMIUM_SANDBOX_ENABLED, PLAYWRIGHT_BROWSERS_PATH and
PROMOTION_CHROME_EXECUTABLE are no longer required by application runtime.
Existing unused values do not activate a browser. The original sandbox-smoke.cjs
is historical diagnostic material, not a native-only release gate or a command
to run against the new browser-free API image.

Keep PROMOTION_WORKER_ENABLED=false and all other production workers disabled
through initial maintenance deployment. Worker activation remains an operator
decision after acceptance, private storage checks and current image CVE scans.

## Validation and image identity

The Linux pipeline tests the new native text contract with synthetic assets,
PostgreSQL fixtures, lifecycle/TLS tests, PNG rendering and Portfolio/QR smoke.
Runtime rendering tests assert that Playwright cannot be resolved and that the
old managed browser directory does not exist. No sandbox/security exemption is
needed or introduced.

Source and Docker context changes invalidate old build receipts. Rebuild all
affected images and generate a new source fingerprint/receipt. Never reuse the
previous image IDs or edit a receipt to make an identity mismatch pass.

Local Docker Desktop acceptance is not native Netcup acceptance. Repeat the
bounded offline native acceptance against the actual rebuilt image before
cutover. The original 409-slide VPS evidence applies to the older image only.

## Completed local verification (20 December 2026)

The following is **checkpoint evidence**, not acceptance of the later dependency
and runtime-hardening image. Use the final release report and its new receipt for
transfer; these earlier fingerprints must never be substituted for a new build.

- Full isolated Linux pipeline: `artboard-phase1-0397432106`, every command
  exited zero, including API/Web builds, both Prisma clients, positive/negative
  TLS/profile/bootstrap cases, health/outage/restart and task-owned cleanup.
- Source fingerprint:
  `7bfb7a3820a9091e0c22fbd4edacf6a7e0ba676696eb4600c682d66c8ebdd73d`.
  Receipt: `results/build-receipts/artboard-phase1-0397432106.json`.
  The receipt was generated by the unchanged identity checks, not edited.
- New native-only suite: 8/8; existing lifecycle suite: 22/22. Every accepted
  primary/fallback glyph and case expansion was outlined at all six weights;
  Unicode noncharacters, emoji, unsupported scripts and format characters reject.
- Real React editor fixture: Cyrillic preview and native download, invalid input
  rejected without POST, shared preview/export geometry, repeat download and
  desktop/mobile checks passed. The browser here is a development test driver.
- Crop/layout/order/slide-strip tests: 30/30; quota presentation: 6/6; isolated
  PostgreSQL queue order, SKIP LOCKED and expired-lease checks passed. Existing
  native layout/palette/QR decode regression suites also passed.
- Final image offline network-none suites:
  `results/native-d63b7f57-5e0a-41f1-b549-9a1847998da0/receipt.json`;
  31 variants / 51 palettes / 409 PNG slides, cancellation, lifecycle,
  Portfolio PDF/preview, 12 QR combinations and 1,396 legacy aliases passed.
  Non-root 999:987, no capabilities, NNP, default seccomp, read-only root,
  2 CPU / 1536 MiB / 128 PID / 256 MiB tmpfs / 128 MiB SHM limits; no OOM
  or timeout and no leftover containers. No providers or application database
  were reachable. The separate TLS pipeline used only disposable fixtures.
- Final API/Web/migrator/bootstrap image history/config/filesystem inspections
  passed. API image is 391,737,801 bytes; browser package/executable runtime is
  absent. This is packaging review, not a current CVE scan.

The first final-image trial exposed outdated lifecycle fixtures that supplied an
HTML revision and no claim snapshot. The native worker correctly refused them;
that fixture was stopped after ownership validation, corrected to native data,
and given bounded waits. The complete pipeline was rebuilt and rerun above.
Earlier exploratory failures and receipts remain available and are not relabelled
as successful final evidence.

These are local Docker Desktop/WSL2 results. The observed LSM value `kernel` is
not evidence of native Debian AppArmor enforcement. Actual Netcup acceptance
and current image CVE scans remain required; Chromium compatibility is retired
by the explicitly approved native-only scope, not reported as a passed test.
All production workers stay disabled. No commit, push, deployment, provider
operation or modification of the original main/Phase 1 worktrees was performed.
