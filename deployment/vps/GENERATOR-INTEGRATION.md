> Native-only update: see [GENERATOR-NATIVE-ONLY.md](GENERATOR-NATIVE-ONLY.md).
> The working tree now removes the production browser renderer. Earlier image IDs,
> fingerprints and Chromium gates below describe the previous build; rebuild and
> repeat acceptance before transfer. No worker activation or deployment is implied.

# VPS preparation after the native Generator change

19-20 December 2026. Local preparation and authorized local commit only; no push,
deployment, VPS, real database, R2, email or payment operation is part of this work.

## Earlier pre-commit blocker: P1 corrected and regression-tested

The earlier review correctly stopped before commit on a profile/TLS mismatch.
This historical finding was fixed only after separate user authorization. The
earlier passes below did not cover it; the new corrected run is recorded here.

**Historical P1:** runtime-policy trimmed `ARTBOARD_DEPLOYMENT_PROFILE`, accepting
`" vps "`, while the DB helper compared its raw value and skipped VPS TLS/target
enforcement for that input. This came from Phase 1, not SVG rendering. An offline
reproduction proved the mismatch without making any DB connection. No assertion
is made that an actual connection used plaintext.

**Correction:** `readDeploymentProfile` is the sole value parser. Only undefined
preserves the existing TEST contract; only exact `vps` selects VPS. Empty, padded,
malformed, differently cased and unknown explicit values throw. Runtime policy,
both Prisma adapters, migrator and bootstrap use it. Three CSV import adapters
now use the same strict DB helper; legacy Prisma CLI config refuses VPS in favor
of the dedicated TLS migrator, and the demo seed refuses VPS entirely. CA PEM is
parsed before connecting; trusted-CA/identity and restricted target checks remain.

**Corrected Linux result:** `artboard-phase1-14aa90b456`, all 33 Docker commands
exit zero. Twenty negative configuration cases x four actual consumers (both
Prisma services, migrator, bootstrap) reject, plus canonical positives, unset TEST
adapter construction, VPS-only CLI rejection when unset, strict Prisma native
TLS, and plaintext server rejection. All 22 policy/lifecycle tests pass. All
31 variants / 51 palettes / 409 PNGs pass with zero browser lookup; cancellation,
PDF/preview, 12 QR cards, both decoded formats and 1,396 aliases pass. Native batch
elapsed 51.136s, maximum process RSS 449,712 KiB; synthetic, not capacity evidence.

Source fingerprint:
`e5855d1bfc2fbf296c48652251e18fae053cbf767c2e81793ffa16179f9efe33`.
The runner rejected an exploratory build whose source changed during preparation;
it was rebuilt from stable source before this pass. No failed attempt counts as
acceptance. Corrected raw evidence remains ignored under `results/`.

Current review/inventory: INTEGRATION-REVIEW.md. Operator contract:
PRODUCTION-OPERATOR.md and ENVIRONMENT.md. Exact offline transfer/native host
commands: NATIVE-GENERATOR-ACCEPTANCE.md. This is local commit preparation, not
deployment approval. Chromium compatibility and current CVE scans remain open.

## Source identity and scope

- Application baseline: `9b6c2663d8f51fb49a905fa3ddedb7cdd37999be` (current main).
- Approved infrastructure source: `ad09c1caeb632b973d41246386867a32265b0f5e`.
- New worktree: `.data/vps-generator-integration`, branch
  `infra/vps-generator-integration`; only a reviewed local commit is authorized.
- The original main worktree and `.data/vps-phase1` remain unchanged.
- All 72 Phase 1 paths are inventoried against the approved source. Deliberate
  overlaps, P1 corrections, tests and updated handoff docs are listed in the
  current review; identical paths are verified by normalized content comparison.
  No dependencies, schema or migrations were changed.
- `FINAL-REVIEW.md`, `CHROMIUM-SANDBOX.md` and `NATIVE-SANDBOX-REVIEW.md` still
  describe their approved Phase 1 source and historical evidence. This addendum
  must not be read as retroactively changing their results.

## Implemented local integration

The Generator retains the current shared SVG/Sharp path and all three artwork
fit modes. Its API facade also retains Phase 1's managed-browser selection,
explicit sandbox setting and browser cancellation for the compatibility path.
The service retains the capability-aware SQL claim filter while restoring the
ManagedWorker startup/shutdown barrier, post-await claim checks, rollback after
an interrupted claim, single-flight heartbeat and heartbeat drain before fenced
READY finalization. Native rendering receives the same cancellation signal.

No dedicated renderer, custom seccomp profile, host changes, capabilities or
sandbox-disabling flags were added. Production workers remain disabled in the
example configuration. Railway/Vercel files and existing TEST defaults are not
changed by the isolated integration.

The existing production Dockerfiles still include Chromium. Removing it now
would make existing HTML generations and unsupported-font inputs unavailable.
The ordinary current Generator path no longer needs it; complete removal is a
separate compatibility decision, not a completed security result.

## Verification and evidence

The API and Web Docker builds use the pinned Phase 1 Debian/Node base and fixture
origins only. No real ENV enters their allowlisted source contexts.

The offline native fixture invokes the compiled API facade for all 31 variants,
51 supported palettes and 409 slides, using synthetic normalized PNG sources.
Every output is checked as 1080 x 1440 PNG, ordered correctly and below the
existing per-slide size limit; source immutability and cancellation after one
slide are checked. Looking up Chromium throws a canary error, so a successful
native run cannot silently use the browser fallback.

Source-to-image receipts and raw results are ignored under `results/`. The
standalone runner rejects source/image changes after the recorded build. It
uses UID/GID 999:987, network none, read-only root, cap_drop ALL, NNP, default
seccomp, 1.5 GiB memory/no extra swap, two CPUs, 128 PIDs, 128 MiB SHM and bounded
tmpfs. Resource samples and OOM/exit status accompany results; exact container
ID and task label are verified before cleanup.

The standalone run `native-74b1940e-3159-474d-996c-1e777458bed4` passed native
Generator rendering, 20/20 lifecycle/policy unit tests, Portfolio PDF/preview,
12 QR cards, both QR format decodes and 1,396 legacy aliases. Its native fixture
took 40.954 seconds for all 409 outputs, with process maximum RSS 432,148 KiB.
These small synthetic source images are not a production capacity benchmark.
The expected unit-timeout log proves rejection of an unsafe drain; that test
passed. All task containers were removed.

The first exploratory run exposed a smoke-image packaging omission:
`unit.cjs` also needs `migration-url.cjs`, normally supplied by the migrator
image. It is now copied into the **render-smoke target only**; the corrected
image was rebuilt and the full unit suite passed. That failed exploratory run
is not used as successful acceptance evidence.

The full `run-linux.cjs --native-only` pipeline was additionally checked
against a fresh disposable PostgreSQL/TLS fixture, both generated Prisma
clients, migrations, bootstrap, API/Web health, BFF, outage and restart behavior.
This mode explicitly reports Chromium as NOT RUN and does not clear that gate.
Final results are recorded below after completion.

Local Linux testing uses Docker Desktop/WSL2 Engine 29.1.3, not the native Netcup
Debian host. The local LSM status was `kernel` (NUL-terminated); it is not evidence
of native VPS AppArmor `docker-default` enforcement. Native VPS acceptance still
needs operator-run tests under the already approved host constraints.

## Remaining release gates

1. CVE scans of the actual final API, Web, migrator and bootstrap images with a
   recorded scanner version and current vulnerability database. No successful
   scan is claimed here. Official Trivy v0.77.0 was verified as published on
   1 December 2026; use local image archives if avoiding any Docker socket mount.
   References: [official release](https://github.com/aquasecurity/trivy/releases/tag/v0.77.0)
   and [image archive scanning](https://trivy.dev/docs/latest/target/container_image/).
2. Resolve the compatibility browser policy. Retaining full historical/font
   fallback support requires the separately pending native sandbox baseline;
   this work has not run Chromium on the VPS or applied any seccomp candidate.
   A native-only release that drops those inputs requires explicit approval.
3. Repeat source/image identity, lifecycle, rendering, resources and host LSM
   acceptance on native Debian. Docker default seccomp remains unchanged; see
   [Docker documentation](https://docs.docker.com/engine/security/seccomp/).
4. Review the integrated source and authorize its commit/transfer separately.
   Before deployment, verify production-only DB/R2/secret separation, final
   origins/QR routes, maintenance rollback and backup/restore readiness.
   The operator's DNS/HTTPS/firewall/backup evidence is accepted as provided,
   not independently re-tested through production access in this task.

## Rollback and boundaries

No release is installed; there is no runtime rollback to perform. Keep the two
original worktrees and their commits. Review or abandon only the isolated new
worktree; do not reset main or the approved Phase 1 branch. If later deployment
is approved, retain the previous exact image/config set and maintenance route,
and do not undo database migrations automatically as a rollback shortcut.

The local fixture runner uses a unique Compose project and removes only its
own containers/network/volumes. It performs no global Docker prune or cleanup.

## Historical full isolated Linux result (before the P1 correction)

PASS for the native path: `artboard-phase1-00142e5c19`, all 33 recorded Docker
commands exited zero. Evidence: `results/native-integration-full-linux.log`,
`results/artboard-phase1-00142e5c19/commands.json` and
`results/build-receipts/artboard-phase1-00142e5c19.json`.

- All final API/Web/migrator/bootstrap and disposable fixture images built.
- Source fingerprint matched the recorded image build:
  `8837346ff2a58574c30714646490cab52e1266cda22f3dcedd255b0fa57e0215`.
- Disposable PostgreSQL 18.7: all migrations, two Prisma clients, non-superuser
  role, positive TLS and rejection of wrong CA/identity/plaintext passed.
- Admin bootstrap: idempotency, concurrent creation, refusal to promote an
  artist, input/permission/symlink/deadline negative cases passed. These were
  synthetic accounts in the disposable database, not real admins.
- 20/20 lifecycle/policy unit tests passed again.
- All 31 Generator variants / 51 palettes / 409 PNGs passed with zero browser
  lookups; cancellation passed. Elapsed 38.594 seconds, maximum process RSS
  446,808 KiB for the synthetic batch, not a worst-case capacity measurement.
- Portfolio PDF/preview, 12 QR cards, two decoded formats and legacy alias smoke
  passed. SSR/BFF, nonroot/read-only/writable-state checks, DB outage behavior
  (live 200 / ready 503), recovery, API stop/start and Web restart passed.
- Task-owned Compose containers, network and volumes were removed; subsequent
  label-filtered Docker checks found none. Standalone fixture containers are
  also absent. Pre-existing local services and image tags were not removed.

That earlier integration had 75 reviewable files. The current review separately
inventories the additional P1 corrections and operator handoff. Original main and
Phase 1 worktrees remain at their recorded commits. No deployment approval is
implied; Chromium fallback and current CVE scanning remain open.
