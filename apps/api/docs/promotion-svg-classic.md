# Generator: shared SVG preview and native PNG export

19 December 2026. Branch `feat/generator-svg-classic`. Classic is extended to all **10 families / 31 variants**,
including both available palettes, Gallery pagination, Slider opening/work/closing
frames, Grid frames and three connected Panorama slices.

## Rendering contract

Existing stage declarations, catalog, view models, texts, logos and font files
remain unchanged. They produce a trusted virtual graphic tree; `svg-layout.cjs`
lays out and paints that tree as SVG. This is a bounded implementation of the
repository's graphic CSS vocabulary, not an arbitrary HTML/CSS rendering API.

Main previews and design/variant thumbnails share SVG. Dimensions are decoded
locally; editing does not request a server preview. API keeps authorization,
owned-image fetching and 4500/1500 normalization. Native export accepts those
normalized PNG images, shapes glyph outlines with existing Alcyone fonts/fontkit,
and rasterizes losslessly with Sharp. It does not consult or launch Chrome.

Output remains 1080 x 1440 PNG, maximum 12 MiB per slide,
crop range 0.25–6 / -100–200%, sequential callbacks and backpressure. Panorama is
laid out in shared 3240 x 1440 coordinates and clipped at integer 1080 boundaries.
All five font metric tables are generated from bundled WOFF2 bytes; tests check
SHA256. No dependency, runtime service or required ENV was added.

## Compatibility and availability

Classic without a crop retains renderer identity 10. New Classic crop adjustments
and other supported new snapshots use 13; stored revision 10 stays unchanged.
Revision 11 remains supported with its previous Gallery grouping. Revision 12
uses `svg-current.cjs` to adapt the trusted stages: Photo Dump is one 3x3 frame
(up to nine works); Full Bleed accepts two to five works and produces one hero
frame per work with every other work in the bottom strip. Artwork defaults to
cover; explicit contain remains available.

Revision 13 corrects the crop regression in revision 12. It removes stock-image
staging boxes behind a single-artwork clip (Shop used a 1190px inner image behind
an 860px viewport), fitting directly to the visible viewport. Percent positions
again follow the established QR/Classic contract: `(frame - scaledImage) * p`.
Cover at zoom 1 and positions 0–100% never introduces gaps; contain keeps the full
image within the actual viewport. An exactly fitted axis has no pan until zoom
creates overflow. Extended positions or deliberate zoom-out can expose background.
Saved positions are not reset or reinterpreted as viewport-size translations.
The three artwork modes remain available: template layout, contain and cover.
Cover is the new default. On opening an editable legacy draft, unversioned
contain settings are upgraded in memory to cover while retaining zoom/positions.
New manual choices carry `fitVersion: 1` through save and reload, so deliberately
chosen contain/layout settings remain intact. This editor-only upgrade does not
rewrite historical generation snapshots or write the database on page opening.
Choice-version metadata is excluded from the visual content key.
Long text wraps within its allocated columns and adapts font size where needed;
display ellipses never alter the stored text. Existing 180/120 input limits remain.
SVG preserves whitespace at inline font-weight changes. The main preview and
overview share decoded image dimensions. Scene fragment IDs include geometry and
image identities, avoiding cross-SVG definition collisions. A bounded RAM cache
(64 scenes / 4 MiB, entries below 256 KiB) and deferred graphics keep input responsive.
Historical revisions 1–9 keep their HTML path; READY files are downloaded directly
without rewriting snapshots or regenerating old output. Text outside Alcyone's
character coverage retains the previous browser fallback rather than rejection,
truncation or missing-glyph boxes. Chromium dependencies are therefore retained
for historical queued jobs and fallback inputs; removing that compatibility path
requires a separate decision.

API/UI expose `renderers.svg` and preserve `svgClassic`. Browserless workers claim
revisions 11/12/13 and valid Classic revision 10 only. Other jobs wait for their renderer.
PG ownership, claims, leases, heartbeat, fencing, retries, quotas, billing, AllSecure,
R2 storage, uploads and purchase snapshots keep existing semantics. No schema,
migration, VPS Phase 1 commit, deployment or security policy was changed.

## Verification

```powershell
node --test apps/api/test/promotion-svg-all.test.cjs apps/api/test/promotion-svg.test.cjs apps/api/test/promotion-renderer.test.cjs apps/api/test/promotion-crop.test.cjs apps/api/test/promotion-slide-strip.test.cjs apps/api/test/promotion-quota-display.test.cjs
node apps/web/test/promotion-svg.browser.cjs
node apps/web/test/promotion-svg-editor.browser.cjs
node apps/api/test/promotion-svg-claims.postgres.cjs
node --test apps/api/test/promotion-svg-feedback.test.cjs
node --test apps/api/test/promotion-shop-crop.test.cjs
node apps/web/test/promotion-svg-feedback.browser.cjs
$env:SVG_ALL_COLORS='true'
$env:SVG_ALL_SLIDES='true'
node apps/web/test/promotion-svg-all.browser.cjs
$env:SVG_LONG_TEXT='true'
node apps/web/test/promotion-svg-all.browser.cjs
Remove-Item Env:SVG_ALL_COLORS, Env:SVG_ALL_SLIDES, Env:SVG_LONG_TEXT
```

Node tests cover all variants, min/max selections, palettes, dimensions/order,
source immutability, historical versions, escaping, extreme crops, empty selections,
font identity and real QR decoding. The browser fixture mounts the real React editor
with intercepted APIs and synthetic assets, including actual native PNG/ZIP download
and repeat download without another generation. No real providers/accounts are used.

The explicit SQL test uses a cached PostgreSQL 15 image in a disposable nonroot,
read-only, network-none container without ports or persistent mounts. It exercises
actual claim SQL, SKIP LOCKED and lease eligibility. Cleanup verifies exact container
ID and unique task label. It does not access TEST or production databases.

Visual evidence is ignored under `.tmp/promotion-svg-all/` and
`.tmp/promotion-svg-all-long/`: old/new PNG pairs, comparison sheets and pixel error
reports for first/middle/last slides. Chrome runs only as an offline development
reference with sandbox enabled and all network requests aborted.

**Visual fidelity is assessed, not asserted to be pixel/byte identical.** Browser
SVG and librsvg/font outlines differ in antialiasing, resampling and Gaussian blur.
Reports retain maximum error and changed pixel counts alongside means; means alone
are not acceptance proof. Future stage/style changes require layout support and
visual regression. This is not a VPS load, security or CVE acceptance result.

Feedback verification: the offline Node suites cover the original feedback and
the later Shop/default-fit regressions; 62 browser vs outlined-PNG cases passed
the existing mean-error threshold (3/255), with deliberate anti-aliasing/resampling
differences. Focused tests also compare a complete 3240px panorama against its
three exported slices. The mounted Photo Dump editor checks exact text lines and
positions against export; the Panorama editor exercises sequential typing, crop,
generation, repeat download and a 390px viewport. All assets/APIs are synthetic.

Rebuild all five font tables from local repository files:

```powershell
node apps/api/scripts/prepare-promotion-svg-metrics.cjs
```
