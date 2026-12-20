# Browser-free release security review — 2026-12-20

Local evidence only. Residual vulnerability review and native Netcup acceptance
remain release gates. No production GO, deployment, provider operation, global
ignore rule or security-policy exception is implied by this report.

## Scanner and evidence identity

Final image release: `artboard-phase1-98d663397a`; identities and byte sizes are in
[RELEASE-ACCEPTANCE.md](RELEASE-ACCEPTANCE.md). All scans used image archives,
not a Docker socket. Scanner: official Trivy **0.77.0**, immutable image digest
`sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36`.
The fresh database was updated **2026-12-20T07:12:13.438584139Z**, downloaded
08:34:20Z, next update **2026-12-21T07:12:13.438583839Z**. The scans completed
on December 20, before that freshness window ended. Re-scan for a later release.

Only the scanner database download used public registry access. Subsequent scans
were network-none, nonroot, read-only, no capabilities, NNP, bounded 2 CPU/2 GiB/
128 PIDs, with a 1 GiB temporary filesystem. `--skip-db-update`,
`--skip-java-db-update` and `--offline-scan` used this verified fresh database;
they do not excuse an absent/stale DB. Both vulnerability and secret scanners ran.

Raw scans, CycloneDX SBOMs, DB metadata, archives and archive SHA256 receipts are
outside Git/OneDrive:
`C:\Users\djuro\ArtBoard-Recovery\Native-Acceptance\phase1-security-20261220`.
The `reports` subdirectory has `before-api.json`, `before-web.json`,
`final-<service>.json.json` and `final-<service>.cyclonedx.json` for API, Web,
migrator and bootstrap. The double `.json.json` is the actual recorded filename.
No report was filtered to suppress unfixed vulnerabilities. Scanner warnings
about bundled third-party canvas SBOM accuracy are retained; scanning is not a
proof that every native binary has a complete vulnerability inventory.

## Before / after

The before columns are a fresh scan of this task's browser-free checkpoint
images using the same database. They are **not** the old VPS image's reported
829 findings / 12 CRITICAL / 214 HIGH. Different image/DB dates are not directly
comparable.

| Scope | CRITICAL | HIGH | MEDIUM | LOW | UNKNOWN | Total | Secret findings |
|---|---:|---:|---:|---:|---:|---:|---:|
| API before | 9 | 99 | 213 | 116 | 10 | 447 | 0 |
| API final | 1 | 9 | 111 | 97 | 10 | 228 | 0 |
| Web before | 9 | 97 | 207 | 108 | 10 | 431 | 0 |
| Web final | 1 | 9 | 104 | 89 | 10 | 213 | 0 |
| Migrator final | 1 | 9 | 112 | 97 | 10 | 229 | 0 |
| Bootstrap final | 1 | 9 | 112 | 97 | 10 | 229 | 0 |

All final CRITICAL/HIGH findings are Debian source-package findings. Final
language-package findings: API has one MEDIUM (`csv-parse`); Web has none;
migrator/bootstrap have two MEDIUM (`csv-parse`, `glob`). Fresh lockfile npm audit
fell from **35 findings (5 C / 17 H / 11 M / 2 L)** to **4 MODERATE / 0 H / 0 C**.
The latter includes development dependency/metavulnerability chains and does not
mean four runtime vulnerabilities. Raw npm evidence is `.tmp/audit-before.json`
and `.tmp/audit-after.json` in the integration worktree, deliberately ignored.

## Compatible dependency remediation

Manifest ranges were retained; lock-only targeted updates used public npm data,
with install scripts disabled during audit/update. No `audit fix --force`, schema
change, migration, Next major, Nest major, Prisma major or distro switch occurred.

| Dependency | Before | Final | Decision / tested surface |
|---|---|---|---|
| Next | 16.2.6 | 16.5.3 | Same major; build, SSR/API proxy and health pass |
| Nest packages | 11.1.24 | 11.2.14 | Same major; API bootstrap, HTTP/readiness pass |
| Prisma / client / adapter-pg / config | 7.8.0 | 7.10.1 | Same major; both clients, migrations, TLS and bootstrap pass |
| Sharp | 0.34.5 root / 0.35.3 API | 0.35.6 deduplicated | Existing ranges; SVG/PNG/PDF/QR and visual comparisons pass |
| PDF.js | 6.1.200 | 6.5.438 | Same major; Guest/Portfolio page rendering and previews pass |
| proxy-addr | 2.0.7 | 2.0.8 | Compatible critical fix |
| cross-spawn | 7.0.6 | 7.1.2 | Compatible update; build/CLI lifecycle pass |
| multer | 2.1.1 | 2.5.0 | Compatible update; API startup and regression suite pass |
| body-parser | 2.2.2 | 2.4.0 | Compatible update; HTTP startup/health pass |
| fast-uri | 3.1.2 | 3.1.9 | Compatible update |
| brace-expansion | 1.1.15 | 1.1.22 | Compatible transitive fix |
| nanoid | 3.3.12 | 3.3.20 | Compatible transitive fix |
| postcss | included 8.4.31 | 8.5.23 | Vulnerable older nested copy eliminated |
| source-map-js | 1.2.1 | 1.3.0 | Compatible transitive update |
| shell-quote | 1.8.3 | 1.12.0 | Compatible dev chain; no runtime package manager |
| concurrently / esbuild | 9.2.1 / 0.28.0 | 9.2.5 / 0.28.2 | Compatible build/dev chain |
| mysql2 / deepmerge-ts | prior Prisma transitive tree | 3.24.4 / 8.0.2 | Resolved by Prisma's supported update; database/config tests pass |
| Effect | 3.20.0 pinned by Prisma config | 3.22.6 | Exact compatible 3.x root override; migrator/bootstrap tests pass |
| nodemailer | unused direct dependency | removed | No runtime import; Resend implementation unchanged |
| tar | global npm dependency tree | absent with global npm | Runtime and one-shot images invoke Node directly, not npm |

Effect is the only new override, for Prisma config's older exact pin. This is not
a blanket exclusion or an unrelated forced major upgrade. Removing unused
nodemailer does not change Resend senders or delivery logic. No real emails ran.

Upstream checks: [Next advisories](https://github.com/vercel/next.js/security/advisories),
[Next fixed range](https://github.com/vercel/next.js/security/advisories/GHSA-7v27-pfr2-q832),
[proxy-addr](https://github.com/advisories/GHSA-jqcg-44mw-7w3h),
[Multer](https://github.com/advisories/GHSA-q7qp-rjg7-q26m),
[Sharp](https://github.com/advisories/GHSA-wq5f-xc86-pv6w),
[PDF.js](https://github.com/advisories/GHSA-hq66-cqwq-w95j),
[Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw),
[shell-quote](https://github.com/advisories/GHSA-w7jw-789q-3m8p).

## OS packaging and remaining CRITICAL/HIGH findings

The refreshed official **Node 22.24.0 / Debian 12 bookworm-slim** image is pinned
by digest in both Dockerfiles and IMAGE-LOCK.json. Installed packages were upgraded
from Bookworm repositories during the final build. Debian 13 is not silently
substituted: mixing suites or locally rebuilding fundamental libraries would add
an ABI qualification project and still would not fix every finding below.
The host remains Debian 13; container userspace is independently Debian 12.15.

All rows below are reported in **each** of the four final images. Library/package
presence is not equivalent to exposure of the affected utility/daemon. These are
reviewed deferral proposals, not permission to ignore findings at deployment.

| Finding / raw severity | Installed component(s) | Fix availability as checked 2026-12-20 | Presence, exposure, mitigation and deferral reason |
|---|---|---|---|
| [CVE-2023-45853](https://security-tracker.debian.org/tracker/CVE-2023-45853), CRITICAL | zlib1g `1:1.2.13.dfsg-1+deb12u1` | No applicable Bookworm zlib binary patch; Debian notes the vulnerable contrib/minizip code is not built by this version | zlib present; minizip package/file absent in final API/Web. **Vendor-not-affected for this zlib binary** based on Debian's notes. Keep raw CRITICAL rather than blanket-ignore. Does not classify unrelated bundled libraries as safe. |
| [CVE-2026-91094](https://security-tracker.debian.org/tracker/CVE-2026-91094), HIGH | dpkg `1.21.23` | Bookworm postponed; fix in unstable `1.23.12`, not available as a supported Bookworm update | Package tooling present; application does not unpack quilt source packages. Nonroot, read-only rootfs, no capabilities/privilege escalation or source-package service. Defer until distribution fix; do not mix unstable packages. |
| [CVE-2026-41992](https://security-tracker.debian.org/tracker/CVE-2026-41992), HIGH | gzip `1.12-1` | Bookworm postponed; trixie fixed `1.13-1+deb13u1` | Utility present; no application path invokes it on uploaded LZW/LZH data. Node zlib is a separate path. Same read-only/nonroot restrictions. Distro switch solely for this finding is not justified without full ABI testing. |
| [CVE-2026-54369](https://security-tracker.debian.org/tracker/CVE-2026-54369), HIGH | libacl1 `2.3.1-3` | Bookworm postponed; fix adds new `acl_*_at` ABI in 2.4, not individually backportable per Debian | Library present; no privileged application ACL pathname operations or writable host bind mounts. Cap-drop ALL/NNP limits escalation. Defer supported OS update; do not graft new ABI into Bookworm. |
| [CVE-2026-16742](https://security-tracker.debian.org/tracker/CVE-2026-16742), HIGH twice | libsystemd0 and libudev1 `252.39-1~deb12u2` | Bookworm postponed; current stable trixie also affected; upstream fix newer | Libraries present, affected systemd-homed daemon absent in API/Web inspection, not started in any image; no host DBus/login service. Source-package association has no identified reachable homed path here. Retain findings and reassess OS update. |
| [CVE-2025-69720](https://security-tracker.debian.org/tracker/CVE-2025-69720), HIGH three times | libtinfo6, ncurses-base, ncurses-bin `6.4-4` | No fixed Bookworm version in current database; stable trixie also affected | infocmp exists; no app call accepts terminal descriptions or invokes it. No interactive terminal/service exposure. Nonroot/read-only/NNP; defer distro patch, not a universal non-exploitability claim. |
| [CVE-2026-9538](https://security-tracker.debian.org/tracker/CVE-2026-9538), HIGH | perl-base `5.36.0-7+deb12u4` | Bookworm/trixie postponed | Perl base exists; vulnerable `Archive/Tar.pm` absent in final API/Web inspection; no app Perl archive parser. Source-package association/utility exposure limited; defer distribution patch. |

This accounts for all **1 C + 9 H per image** (seven unique IDs, package-level
duplicates retained). It does not assert general immunity to local compromise.
Read-only/NNP/capability controls reduce exposure; they are not CVE fixes.

Remaining language MEDIUM findings:

- `csv-parse 6.2.1`, CVE-2026-85063; fixed 7.0.2 requires a new major. Its only
  application import is `apps/api/scripts/import-helpers.ts`, a manual import
  script, not an API route or bootstrap/migration action. Runtime dependency
  closure conservatively retains the declared API dependency. Defer major/parser
  contract review; never enable arbitrary CSV import on this release assumption.
- `glob 7.2.3`, CVE-2026-144291, only migrator/bootstrap dev chain; Trivy reports
  14.0.6 as fixed, while fresh npm audit reports no compatible fix. Runtime API/Web
  do not contain that chain. Do not override old rimraf/ts-node-dev to glob 14
  across incompatible APIs. CLI inputs are operator-controlled, not a service.
- npm audit also reports the development parents `rimraf` and `ts-node-dev` as
  metavulnerabilities of that chain. They are not extra runtime findings.

## Final scan/SBOM integrity

SHA256 values below bind the raw records kept outside Git. They do not replace
the image IDs or build receipt. CycloneDX includes dependency components, not an
assertion that every component is vulnerable.

| Service | Vulnerability + secret JSON SHA256 | CycloneDX SHA256 | SBOM components |
|---|---|---|---:|
| API | `4fef4391d6eb1f2ba02ccdd82d412ec1dc8f1c571ed2d9f17d196c1c096cd202` | `64c8dcbb8a9dd9fde4ececedd8b5f732b3679271ad2a13bbb67a3b8868ba41f2` | 588 |
| Web | `02b9a8ee83af488cbcacb04ae8f41e38b4ed17fbf0b3325183c152bd4947539b` | `153ceb3b9fa3948259671699db0b5756961c144848d8ff230d8dcece6fc9593c` | 435 |
| Migrator | `f77a585065158c3351600fbf7e25e2765ef0722c6bbbbe5df58b080d7d422d8f` | `93ef00be1008a1626a0adb393b305f594abfdf34b4d314408481672bdceeb813` | 864 |
| Bootstrap | `c9fc4e601e1ee4e5f6d71dcf30ce1fa40a52fdc725e726ca32afe272cd218252` | `30ef176be6bed2b16ded0bfdb812c65762b8528ee1dadf17f20739d72ccd04fc` | 864 |

Decision: compatible HIGH/CRITICAL application dependency fixes are complete and
tested locally. A zero-HIGH/CRITICAL image claim would be false. Before public
cutover, the operator must review residual findings, fresh scan age, actual native
acceptance and production-specific exposure. No ignore file or security setting
was changed to turn a failure into a pass.
