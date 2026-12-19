# Copying legacy Webflow artwork files to R2

The standalone tool `scripts/copy-legacy-webflow-artworks.cjs` copies original
artwork bytes to the configured **public media** R2 bucket. It does not import
the application or connect to a database. It does not replace image URLs, touch
purchase snapshots, send emails, remove source files, or delete R2 objects.

Inventory reads every public artist detail, because the artist list includes
only the first eight works. `--include-csv` also includes original `Art` links
from the CSV configured in `.env`; the manifest distinguishes CSV-only assets.
Archived or unpublished database records are not covered by the public API.

```powershell
node scripts/copy-legacy-webflow-artworks.cjs inventory --api-url=https://YOUR_PUBLIC_API --include-csv --dir=.data/webflow-r2-copy-YYYYMMDD
node scripts/copy-legacy-webflow-artworks.cjs copy --upload --dir=.data/webflow-r2-copy-YYYYMMDD
node scripts/copy-legacy-webflow-artworks.cjs status --dir=.data/webflow-r2-copy-YYYYMMDD
node scripts/test/copy-legacy-webflow-artworks.test.cjs
```

Copying has to be requested explicitly with `--upload`. The tool:

- Allows only HTTPS URLs on the three legacy Webflow CDN hosts, including redirects.
- Reads at most 64 MiB per file and runs four transfers concurrently.
- Checks image metadata without resizing, recompressing, flattening animation,
  converting formats, or stripping metadata.
- Retains original files locally under the ignored `.data/` manifest directory.
- Uses content-addressed keys `legacy-webflow/artworks/<sha256>.<extension>`.
- Uses conditional uploads to prevent overwriting an existing object.
- Downloads the uploaded object through both the authenticated S3 API and public
  media URL, verifying the original length and SHA-256 in each case.
- Writes resumable status, source references and an old-to-new URL mapping to
  `manifest.json`. Re-running `copy` retries pending/failed files; it skips files
  already verified in that manifest. `status` reports the saved progress and does
  not perform a fresh online verification.

`summary.bytes` counts bytes for each verified source URL, so it can exceed
physical R2 storage when distinct source URLs contain identical files.
`uniqueR2Objects` counts the deduplicated keys.

The manifest and originals are deliberately outside Git. Their presence is a
staging backup, not a complete disaster recovery solution. Protect/copy them to
the intended backup destination separately.

## Separate database cutover

Copying files alone does **not** make the site use their new URLs. A later
cutover should first back up the target database and produce a concrete update
plan from the verified manifest and fresh records. Match both the artwork ID
and previous URL to avoid replacing edits made during the copy. Update the
matching `Artwork.imageUrl` and `storagePath`, preserving all artwork IDs,
metadata, ordering and collection memberships. Keep a rollback map. Do not
rewrite immutable purchase/version manifests.

Before changing URLs, check the existing unique constraint on
`Artwork(artistId, imageUrl)`. Distinct source URLs with identical bytes can share
one copied R2 key; if two such rows belong to the same artist, preserve distinct
destination URLs/objects rather than merging or deleting the artwork rows.

Profile photographs, profile covers, collection cover URLs and hard-coded site
assets are outside this artwork-only transfer. Inventory those references
separately before declaring the whole site independent of Webflow.

The copy tool deliberately has no database-cutover mode.

## Readable paths and the shared TEST database cutover, 19 December 2026

`scripts/cutover-legacy-webflow-media.cjs` is a separate, explicit migration tool.
It uses the existing private shared TEST configuration under
`~/.artboard-secrets/allsecure.env`; credentials are not printed or passed on a
command line. It refuses another environment/database fingerprint.

The prepared backup and plan live under `.data/webflow-r2-cutover-20261219/`.
Only these media fields are updated: artwork image URLs/storage paths, artist
photograph URLs, mutable portfolio image URLs/storage paths and their matching
source baselines. Other values, timestamps, revisions, row IDs and memberships
are preserved. Immutable purchase/version/QR/promotion snapshots are excluded.

Readable keys contain the artist slug, artwork order, a usable title, stable
artwork ID suffix and a content digest suffix. The old hash-key objects remain
available; nothing is physically deleted.

The first committed transaction updated 1,087 artworks, 71 artists, eight
portfolio projects and 96 portfolio artwork/baseline rows. The dry run executed
both forward and reverse patches and then rolled back. A read-only verification
checked all 1,398 inventoried mutable records against the expected result.

The follow-up `testimonials --apply` copied 11 avatar files for 25 testimonial
records. Its own `before.json`, verified manifest and reversible URL plan are in
the `testimonials/` subdirectory.

Operational commands (do not blindly repeat a completed migration):

```powershell
node scripts/cutover-legacy-webflow-media.cjs prepare
node scripts/cutover-legacy-webflow-media.cjs copy
node scripts/cutover-legacy-webflow-media.cjs plan
node scripts/cutover-legacy-webflow-media.cjs check
node scripts/cutover-legacy-webflow-media.cjs stage-code
node scripts/cutover-legacy-webflow-media.cjs apply --apply
node scripts/cutover-legacy-webflow-media.cjs verify
```

Rollback is separately opt-in: `rollback --apply` for the main transaction and
`rollback-testimonials --apply` for testimonial avatars. Both require the current
URL values to match this migration's result, preventing overwrite of subsequent
edits. Storage objects are retained during rollback.

The staged code replaces 17 directly referenced frontend images and resolves
inventoried legacy URLs at render time for immutable exports. CSV re-imports
resolve the same aliases instead of restoring the retired URLs. These code
changes need to be published before Webflow is shut down; changing database
records does not deploy them automatically. No push or deployment is performed
by either migration tool.
