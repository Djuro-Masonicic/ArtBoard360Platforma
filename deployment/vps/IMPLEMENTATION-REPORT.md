> **Historical report ? superseded for deployment.** The approved current release is browser-free. Browser installation, custom seccomp candidates, browser ENV and Chromium acceptance instructions in this document must not be applied. Use RELEASE-ACCEPTANCE.md, ENVIRONMENT.md and NATIVE-GENERATOR-ACCEPTANCE.md. Historical findings remain unchanged below.

# ArtBoard360 — Phase 1 implementation report

> Historical implementation evidence. The subsequent targeted final review,
> corrections and rebuilt-image evidence are in [FINAL-REVIEW.md](FINAL-REVIEW.md).
> Its inventory, findings and readiness verdict supersede the corresponding
> earlier figures below; earlier test records remain available for comparison.

Datum: 19.12.2026. Predmet: izolovani lokalni worktree; nikakav VPS deployment.
Izvještaj je zaključen nakon lokalnih i stvarnih Linux provjera. Evidencija
komandi je u lokalnom, ignorisanom `results/` direktorijumu.

## 1. Executive summary

Implementiran je odvojeni VPS paket: API/Web Debian image-i, Compose, migrator,
admin bootstrap, worker kontrole, health i PostgreSQL TLS konfiguracija. Postojeći
Railway/Vercel deployment fajlovi nijesu prepisani. Nema commit-a, push-a, merge-a,
stvarne migracije, pristupa VPS-u, stvarnoj bazi, R2-u, email ili payment servisu.

**Ukupno: READY WITH CONDITIONS za Phase1/M8 pripremu; javno puštanje NOT READY.**
API/Web, migrator, bootstrap, TLS, native render i lifecycle provjere prošli su.
**Generatorov Chromium sandbox je BLOCKED** na lokalnom Docker hostu: `No usable
sandbox!`. Nije zaobiđen sandbox, promijenjen host ili uključen Generator worker.
Preostale nezavisne VPS/public-launch provjere ostaju obavezne.

## 2. Aktuelno Git stanje

Originalni `main` i implementacioni worktree imaju HEAD
`e67816071aeaa48051ba2422a2761fab82c8d980`. Izmjene su samo unstaged/untracked u
implementacionom worktree-u. Nije korišćen stash, reset, clean ili force operacija.
Početni i završni originalni main su čisti; staged promjena nema.

## 3. Implementacioni worktree i branch

Branch: `infra/vps-phase1`.
Worktree: `C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma\.data\vps-phase1`.
Novi worktree i njegova instalacija zavisnosti nijesu mijenjali originalni
node_modules, .env ili već pokrenute development servise.

## 4. Potvrda implementacione osnove

Osnova je odobreni novi `e678160`, ne stari production commit. Pregledane su
prethodne R2 alias/import, QR export i QR rewrite promjene. Novi runtime zadržava
legacy-media-map JSON, relativne renderer putanje, potrebne SVG/fontove i oba QR
formata. Snapshot-i nijesu prepisivani niti ponovo hashovani.

## 5. Originalni main worktree

Original: `C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma`.
Ostaje na main/e678160. `.data/vps-phase1` je zaseban Git worktree u ignorisanoj
putanji. Samo Git worktree metapodaci dodati su u zajednički Git direktorijum;
tracked source, staging i main referenca nijesu promijenjeni.

## 6. Production grana

`production` i lokalni `origin/production` ostaju
`18b54caef359a1a76410b6a00cd524db99c50502`. Početni read-only `ls-remote` potvrdio
je remote main=e678160 i production=18b54ca. Nijedna write Git remote operacija
nije izvršena. Aktivni Railway/Vercel servisi nijesu kontaktirani radi izmjena.

## 7. Inventar fajlova

Ukupno 56 source/dokumentacionih fajlova: 11 izmijenjenih i 45 novih. Kompletan inventar:

| Status | Fajl |
|---|---|
| Izmijenjen | `apps/api/src/app.module.ts` |
| Izmijenjen | `apps/api/src/config/env.ts` |
| Izmijenjen | `apps/api/src/main.ts` |
| Izmijenjen | `apps/api/src/modules/artist-collections/collections-prisma.service.ts` |
| Izmijenjen | `apps/api/src/modules/auth/auth.service.ts` |
| Izmijenjen | `apps/api/src/modules/portfolio-projects/portfolio-commerce.service.ts` |
| Izmijenjen | `apps/api/src/modules/promotions/promotion.generator.ts` |
| Izmijenjen | `apps/api/src/modules/promotions/promotions.service.ts` |
| Izmijenjen | `apps/api/src/prisma/prisma.service.ts` |
| Izmijenjen | `apps/web/next.config.ts` |
| Izmijenjen | `scripts/test/export-all-artist-qr-cards.test.cjs` |
| Nov | `apps/api/scripts/bootstrap-admin.ts` |
| Nov | `apps/api/src/common/managed-worker.ts` |
| Nov | `apps/api/src/config/database-connection.ts` |
| Nov | `apps/api/src/config/runtime-policy.ts` |
| Nov | `apps/api/src/health/health.module.ts` |
| Nov | `apps/web/app/health/live/route.ts` |
| Nov | `apps/web/app/health/ready/route.ts` |
| Nov | `deployment/vps/.gitignore` |
| Nov | `deployment/vps/ENVIRONMENT.md` |
| Nov | `deployment/vps/IMAGE-LOCK.json` |
| Nov | `deployment/vps/IMPLEMENTATION-REPORT.md` |
| Nov | `deployment/vps/README.md` |
| Nov | `deployment/vps/api.Dockerfile` |
| Nov | `deployment/vps/api.Dockerfile.dockerignore` |
| Nov | `deployment/vps/api.env.example` |
| Nov | `deployment/vps/bootstrap.env.example` |
| Nov | `deployment/vps/compose.env.example` |
| Nov | `deployment/vps/compose.production.yml` |
| Nov | `deployment/vps/compose.smoke.yml` |
| Nov | `deployment/vps/healthcheck.cjs` |
| Nov | `deployment/vps/migrate.cjs` |
| Nov | `deployment/vps/migration-url.cjs` |
| Nov | `deployment/vps/migrator.env.example` |
| Nov | `deployment/vps/prisma.config.ts` |
| Nov | `deployment/vps/prune-runtime.cjs` |
| Nov | `deployment/vps/test/api.env.example` |
| Nov | `deployment/vps/test/bootstrap.env.example` |
| Nov | `deployment/vps/test/build-with-mock.cjs` |
| Nov | `deployment/vps/test/compose.env.example` |
| Nov | `deployment/vps/test/context-audit.cjs` |
| Nov | `deployment/vps/test/database.cjs` |
| Nov | `deployment/vps/test/init.sql` |
| Nov | `deployment/vps/test/inspect-images.cjs` |
| Nov | `deployment/vps/test/migrator.env.example` |
| Nov | `deployment/vps/test/rendering.cjs` |
| Nov | `deployment/vps/test/run-linux.cjs` |
| Nov | `deployment/vps/test/signal-fixture.cjs` |
| Nov | `deployment/vps/test/tls-postgres.Dockerfile` |
| Nov | `deployment/vps/test/tls-postgres.sh` |
| Nov | `deployment/vps/test/unit.cjs` |
| Nov | `deployment/vps/test/verify-local.cjs` |
| Nov | `deployment/vps/validate-web-build.cjs` |
| Nov | `deployment/vps/web.Dockerfile` |
| Nov | `deployment/vps/web.Dockerfile.dockerignore` |
| Nov | `deployment/vps/web.env.example` |

Grupe novog koda:

- API: bootstrap-admin CLI; managed-worker; runtime-policy; database-connection;
  health.module; uski importi/lifecycle izmjene u AppModule, main, env, AuthService,
  oba Prisma servisa, PromotionsService/Generator i PortfolioCommerceService.
- Web: dvije health rute i uslovni VPS output tracing root u next.config.ts.
- Regresioni test: postojeći QR export test sada podržava importovan node:path i
  eksplicitno provjerava i legacy i VPS konfiguraciju bez izmjene QR rewrite-a.
- `deployment/vps/`: Dockerfile-ovi i njihove source allowlist datoteke, production
  i disposable smoke Compose, pet odvojenih ENV primjera, TLS/migrator/health/build
  helperi, dokumentacija i test harness.

Generisani next-env.d.ts vraćen je na zatečeni sadržaj. Build outputs, rezultati,
canary fajlovi i testni certifikati nijesu source za commit.

## 8. Diff summary

Nema package.json/package-lock promjena, novih migracija, Prisma schema promjena,
renderer/template poslovnih izmjena ili modifikacija starih Dockerfile-ova.
Tracked diff: 11 fajlova, 65 dodatih i 29 uklonjenih redova; uz njih 45 novih
fajlova navedenih iznad. Git diff --stat ne uključuje sadržaj novih fajlova.
`git diff --check` prolazi u radnom worktree-u.

## 9. Izmjene zajedničkog aplikacionog koda

| Fajl / funkcija | Zašto / VPS ponašanje | Railway/Vercel i default / dokaz |
|---|---|---|
| config/runtime-policy.ts / readRuntimePolicy | Fail-closed eksplicitni VPS režim, admin/worker/sandbox/resource kontrole | Unset profil zadržava TEST worker=true i legacy Chrome; unit staging test |
| config/env.ts | Uključuje runtimePolicy; nema production seed fallback-a | Nema nove obavezne TEST varijable; postojeći APP_ENV=staging default-i očuvani |
| auth.service.ts / onModuleInit | VPS nema startup admin upis | Legacy non-business-production auto-seed ostaje pod starim default-om |
| config/database-connection.ts | VPS target i CA/SAN provjera | Bez VPS profila vraća isti `{connectionString}`; unit passthrough |
| prisma.service.ts + collections-prisma.service.ts | TLS adapter i zajednička worker-drain barijera prije oba disconnect-a | Iste model/adapter verzije i query logika; unit actual-hook ordering |
| common/managed-worker.ts | Lokalni single-flight, stop polling, bounded drain, abort | Isti poll intervali; bez nove obavezne TEST varijable |
| promotions.service.ts | Isti SKIP LOCKED/lease/finalization; prati i čeka heartbeat, ne uzima novi posao pri gašenju | Mock aktivni Generator/drain i stari renderer/quota testovi; nema kvota/payment izmjene |
| promotion.generator.ts | Matching managed Chromium + obavezni sandbox; abort zatvara browser | Izvan VPS-a isti OS candidates i Playwright sandbox=false default; render sadržaj ne mijenja |
| portfolio-commerce.service.ts | Kontrolisani recovery poller; čeka transakcije, isti advisory lock/release | Interval 60s i quota/release pravila ostaju; mock active recovery test |
| health.module.ts, app.module.ts, main.ts | Generic live/DB-ready; readiness pada na SIGTERM prije drain-a | Dvije aditivne rute; auth/payment/CSRF poslovna pravila ne mijenja |
| Web health/live i ready | Bounded provjera internog API-ja, no-store | Aditivne rute, bez novih browser tajni |
| next.config.ts | Samo ARTBOARD_BUILD_PROFILE=vps postavlja monorepo tracing root | Existing Vercel build bez flag-a ostaje isto konfigurisan; QR rewrite oba režima testiran |
| scripts/test/export-all-artist-qr-cards.test.cjs | VM loader dobija node require/dirname i izolovani build flag | Test izmjena; public rute/stilovi ostaju isti |

Nove VPS-only obavezne varijable, kompatibilni default-i i rebuild/recreate pravila
su kompletno navedeni u [ENVIRONMENT.md](ENVIRONMENT.md).

Precizne source reference (linije u ovoj reviziji): `runtime-policy.ts:2`
readRuntimePolicy; `database-connection.ts:6` verifiedDatabaseConfig i `:17`
databasePoolConfig; `managed-worker.ts:4` zajednička barijera; `prisma.service.ts:28`
i `collections-prisma.service.ts:14` disconnect ordering; `auth.service.ts:63`
startup gate; `promotions.service.ts:149` processNext; `promotion.generator.ts:35`
sandbox launch; `portfolio-commerce.service.ts:63` recovery; `bootstrap-admin.ts:8`
uski bootstrap; `next.config.ts:6` uslovni tracing. Svi API moduli su pod
`apps/api/src`, a bootstrap pod `apps/api/scripts`.

## 10. API Dockerfile

**IMPLEMENTED AND TESTED za build, HTTP/DB i native runtime; Chromium sandbox BLOCKED.**
Pinned official Node 22.24.0 bookworm-slim/glibc, OpenSSL/CA prije Prisma engine
izbora, čisti npm ci svih workspace manifesta, generisanje oba Prisma klijenta,
TypeScript build, odvojeni production-dependencies i matching browser stage.
Runtime nema devDependencies/Prisma CLI; CLI ima zaseban migrator target.
Non-root 999:987; direktni Node, ne dotenv/npm wrapper.

Sačuvani: nested API Sharp 0.35.3, Canvas native paket, PDFKit/PDF.js podaci,
API TTF + Web WOFF2 fontovi i ArtBoard SVG logo, tri renderer workspace paketa,
generated main i collections Prisma runtime. Managed browser revision proizlazi
iz playwright-core lock-a. User seed, migracije i test imports nijesu startup.

## 11. Web Dockerfile

**IMPLEMENTED AND TESTED: Linux production build, SSR/BFF/health, ograničenja i restart.**
Pinned Debian Node, čisti npm ci, no-secret build sa localhost mock API-jem,
Next production SSR/BFF i runtime bez TypeScript kompajlera. Runtime next.config
je transpajliran JS. Webpack build cache se uklanja; runtime cache zasebno mountuje.
Nije uveden globalni basePath ni standalone refactor. Rewrites `/artboard/umjetnik`
ostaju. NEXT_PUBLIC vrijednosti su build-time, INTERNAL_API_BASE_URL runtime.
Web nikada ne dobija DB, R2, email ili payment privatne ključeve.

## 12. Production Compose

**IMPLEMENTED AND TESTED lokalno; VPS nije kontaktiran.** Eksterna `artboard-prod`, bez PostgreSQL
i Nginx servisa. API/Web bind samo 127.0.0.1:4000/3000. Non-root UID/GID,
read_only, cap_drop ALL, no-new-privileges, init, no-swap memory limits, CPU/PID,
ograničeni tmpfs, 75s stop i json-file rotacija 10m x3. Migrator/bootstrap imaju
profiles i restart=no; ne pokreću se običnim `up` bez profila. Smoke overlay koristi
novu jedinstvenu internal mrežu, sintetički PG i nula host portova.

## 13. Migrator

**IMPLEMENTED AND TESTED na disposable PostgreSQL18.7; VPS target nije testiran.**
`migrate.cjs` ne učitava AppModule/dotenv. Eksplicitni deployment Prisma config
koristi postojeći schema i istorijskih 34 migracije. DIRECT_URL i target/CA
validiraju se prije subprocess-a; ne postoji fallback na root .env. Redakcija
URL-a/lozinke na stdout/stderr; SIGTERM se prosljeđuje child-u. Exit 2 odbijena
konfiguracija, 1 neuspjeh, 0 samo uspješan migrate deploy. Nema reset/resolve/seed.

## 14. Admin bootstrap

**IMPLEMENTED AND TESTED: offline i stvarni fixture CLI/hash/idempotency PASS.**
Zaseban uski CLI bez Nest app-a. Email/name/password validacija, postojeći scrypt
helper, potvrda create-initial-admin, zaštićeni file ili bounded non-TTY stdin.
Nema password argumenta/default-a/loga. Existing admin nije resetovan; existing
artist se ne promoviše. Unique-race obrađen. CLI exit0 created/already-exists,
exit1 generička bezbjedna greška. Server startup sa ADMIN_AUTO_SEED=false ne upisuje
admina. Bootstrap profile nije automatski lifecycle aplikacije.

## 15. Worker controls

**IMPLEMENTED AND TESTED za kontrolu lifecycle-a: 15/15 Linux unit/mock testova,
uključujući actual Prisma-hook ordering, aktivne servise i SIGTERM.**
VPS oba flag-a eksplicitna, template false. TEST defaults true, intervali 2s/60s.
ManagedWorker zaključava active promise prije async preflight-a, zaustavlja nove
claim-e, čeka aktivni posao do timeout-a. Generator heartbeat je single-flight i
čeka se u finally; signal gasi browser, prekinuti PROCESSING lease ostaje za
postojeći recovery. Recovery zadržava advisory lock i postojeću release logiku.
Timeout abortuje i odbija drain; oba Prisma disconnect-a se uskraćuju. Docker može
poslije 75s prisilno završiti proces; lease/timeout recovery i dalje je potreban.
Nema promjene billing CLI-ja ili automatske naplate.

## 16. Health

**IMPLEMENTED AND TESTED: mock i stvarni Linux DB-outage/restart testovi PASS.**
API `/health/live`: generic alive/stopping, 200/503. `/health/ready`: najviše 2s HTTP
čekanje na SELECT1, jedan pending DB probe, bez stack/credentials/details. Web live
200; ready provjerava interni API timeout 2.5s, bez redirect-a/cache-a. Healthchecks
ne šalju mail/payment/R2 operacije. Startup i gašenje imaju odvojenu semantiku;
health ne tvrdi da render/plaćanje/email/storage rade.

## 17. Kompletna ENV matrix

[ENVIRONMENT.md](ENVIRONMENT.md) obuhvata API/Web, Compose/build, migrator/admin,
required/optional/secrets, defaults, validaciju, fail behaviour, public/private
razlike i rebuild/recreate. Primjeri sadrže samo placeholders i namjerno nijesu
spremni za realni startup bez kontrolisane konfiguracije. Root .env nije source.

## 18. PostgreSQL TLS

**IMPLEMENTED AND TESTED na fixture-u: pg i native Prisma engine pozitivan TLS,
pogrešan CA i pogrešan hostname; pg plaintext odbijen.**
pg adapter dobija eksplicitni CA i rejectUnauthorized=true + checkServerIdentity
za raw URL host/IP. SSL/host URL override-i su zabranjeni. Target provjera zahtijeva
artboard_app/artboard/5432 i eksplicitni VPS_DATABASE_HOST; poznati Railway host
odbijen. Native Prisma engine zasebno dobija strict SSL URL i PEM CA. Testni
server certifikati nastaju samo u disposable volume-u; app vidi samo public CA.
Za stvarni 172.29.10.1 server potreban je odgovarajući IP SAN; nikad zaobići SAN
provjeru. Host CA/private key nijesu čitani niti mijenjani.

## 19. Security i secret handling

ENV i tajne isključeni Docker source allowlist-om; konteksno canary testiranje
provjerava stvarni preneseni sadržaj. Ranija široka directory negacija otkrivena
i ispravljena; posljednji canary konteksti 3.868.160 / 58.912.256 B bez .next/results.
Build nema realnih tajni, browser bundle dobija samo public vrijednosti.
Pinned Node/PG digest-i su provjereni na registry-ju i zapisani u IMAGE-LOCK.json.

Nema Docker socket/privileged/host network/SYS_ADMIN, izmjena host AppArmor/seccomp
ili --no-sandbox fallback-a. Ovo nije potpuni security audit. Ostaju prethodni
proxy trust, Origin/CSRF, legacy email recipients i medijska izolacija launch gate-i.

## 20. Runtime permissions

API 999:987, Web 997:986, migrator/bootstrap 999:987; tajne root-owned 0600 izvan
checkout-a, roditelj 0700 ili posebno pregledana deploy grupa. Public CA 0644 u
zaštićenom parent-u, read-only mount; nikad server key. State direktorijumi 0700 sa
tačnim numeričkim vlasništvom; nema 0777 ili širokog chown-a nad host putanjama.
Testni permissions helper mijenja samo task-owned named volume-e. Stvarni Linux
inspect/write-check potvrđuje UID/GID, 0700 state i dozvoljeni tmpfs/state upis;
upis u root filesystem je odbijen. Production bind-mount host provjera ostaje kasnije.

## 21. Resource budget

| Service | RAM / memory+swap cap | CPU | PIDs | Privremeno / stanje |
|---|---:|---:|---:|---|
| API | 3 GiB / 3 GiB | 2 | 256 | tmpfs768m, shm512m, state999:987 |
| Web | 1.5 GiB / 1.5 GiB | 1.5 | 128 | tmpfs128m, cache997:986 |
| Migrator | 768 MiB / 768 MiB | 0.5 | 128 | tmpfs128m, one-shot |
| Bootstrap | 256 MiB / 256 MiB | 0.5 | 64 | tmpfs32m, one-shot |

API+Web+migrator=5.25GiB prije host PostgreSQL/OS. Ne pokretati oba CLI-ja i build
sa punim javnim opterećenjem. Swap cap jednak memory cap znači bez dodatnog swap-a;
tmpfs/shm/native/Chromium se računaju u cgroup memory, nijesu besplatna rezerva.
Heap 1536/768MiB nije ukupni RSS. Početni limiti nijesu load-test kapacitet VPS-a.

## 22. Build test results

**PASS za sva četiri finalna image-a i lokalne source provjere.**

| Stvarna komanda / provjera | Exit | Okruženje i dokaz |
|---|---:|---|
| `npm ci --no-audit --no-fund` u Docker dependencies stage-u | 0 | Čista Linux instalacija iz postojećeg lock-a, ne host node_modules |
| `npm run prisma:generate --workspace @artboard/api && npm run build --workspace @artboard/api` | 0 | Linux image build; oba generatora7.8.0 + API tsc |
| `node node_modules/typescript/bin/tsc -p apps/api/tsconfig.build.json` | 0 | Windows worktree, local results api-build.log |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false -p apps/web/tsconfig.json` | 0 | Windows worktree, web-typecheck.log |
| `node deployment/vps/test/build-with-mock.cjs` | 0 | Windows i Linux, stvarni `next build apps/web --webpack`, sintetički loopback API |
| `docker compose --env-file deployment/vps/test/compose.env.example -f deployment/vps/compose.production.yml config --no-env-resolution --quiet` | 0 | Production config syntax; bez čitanja stvarnih ENV fajlova |
| `node deployment/vps/test/context-audit.cjs` | 0 | Stvarni Docker source context tar, lažni canary, file list; context-f5fcb546c54a4436 |
| `node deployment/vps/test/verify-local.cjs` | 0 | API/Web types, unit, 61 regresija, native rendering; local-1797642702060 |
| `node deployment/vps/test/run-linux.cjs` | 1 | Posljednji full-build run58873a4c48: image build i DB/native/constraints PASS; pogrešan HTTP test metod potom ispravljen |
| `node deployment/vps/test/run-linux.cjs --image-release=artboard-phase1-58873a4c48` | 1 | Reuse istih finalnih image-a u novoj praznoj mreži; sve do Chromiuma PASS, sandbox BLOCKED |
| `node deployment/vps/test/inspect-images.cjs artboard-phase1-58873a4c48` | 0 | Sva četiri image-a: OS/arch/UID/dependencies/assets/history/config bez private ENV |
| `git -c core.safecrlf=false diff --check` | 0 | Worktree source whitespace |

Za harness su **svi stvarni docker argumenti, exit kodovi i relevantan stdout/stderr**
u `results/<run>/commands.json` i pojedinačnim `command-N.log` fajlovima. `verify-local`
analogno ima results.json i pet logova. To su lokalni ignorisani dijagnostički
artefakti, ne dio Docker konteksta ili budućeg Git commit-a.

Finalni provjereni image-i su linux/amd64, Nodev22.24.0:

| Image / fixture tag58873a4c48 | Image ID | Veličina (bytes, ne sabirati shared layers) |
|---|---|---:|
| artboard-api | sha256:39dd2bf772fe9607f59a56ed2382bef785cfaefc210843994fd31a9bca526623 | 1033968096 |
| artboard-web | sha256:40eb8d67514d3a3a5aaa65a8cd029610645913bf87b072bbc6772b09c664a56a | 425092101 |
| artboard-migrator | sha256:99867a95f4446463d6db3f3a5c2711aaf43eab6b9da90989ac0ec596934c6730 | 770047018 |
| artboard-bootstrap | sha256:ac0e21b91114cda21a1e50f0f9a4f5b4e2a8dbe68b1279e4aeda3f3e31cfdeb0 | 770047253 |

Ovo su lokalni testni identifikatori, nijesu objavljeni registry release-i niti
odobren produkcioni commit. apt/browser instalacije i Docker frontend nijesu
potpuno hermetički uprkos pinned base digest-u i npm lock-u. Existing Next static
probe loguje uhvaćeni DYNAMIC_SERVER_USAGE za `/`; build završava exit0, ta ruta
ostaje dinamička i runtime SSR je testiran odvojeno.

## 23. Runtime smoke test results

**PASS za stvarne Linux provjere**, finalni run `artboard-phase1-350eee9769`
koristi provjerene image-e `artboard-phase1-58873a4c48` u novoj praznoj mreži/bazi.
Reuse preskače samo identičan image build; ponavlja DB/TLS i sve runtime testove.

| Provjera | Exit / dokaz |
|---|---|
| API/Web healthy startup bez worker-a | 0, command7 |
| API UID999:987, readonly, writable tmpfs/state0700, bez CLI/TS | 0, command9 |
| Web UID997:986 i iste restrikcije | 0, command12 |
| HostConfig memory/swap/CPU/PID/capabilities/security/shm | 0, command11/14, constraints.json |
| Web live/ready iz API kontejnera | 0, command15 |
| BFF PATCH /api/artist/profile bez sesije odbijen401 | 0, command15; nije authenticated e2e |
| SSR GET /artboard | 0, command15; prazna sintetička baza |
| Gašenje samo disposable PG | 0, command16 |
| API/Web live200 i ready503, generic status, bounded odgovor | 0, command17 |
| PG/API/Web oporavak i readiness | 0, command18/19 |
| API stop i startup | 0, command20/21; drain vidljiv u logs |
| Web restart i healthy | 0, command22/23 |
| Task-only cleanup kontejnera/mreže/volume-a | 0, command26 |

Stvarni Docker Engine29.1.3/DesktopWSL Linux korišćen je lokalno; to nije Netcup
host. Stvarni VPS bind mounts/firewall/backup nijesu dokazani ovim fixture-om.
Završni `docker ps/network ls/volume ls` potvrdio je nula task-owned kontejnera,
mreža i volume-a. Postojeći `artboard-pgadmin` i `artboard-allsecure-test-20261201`
i dalje rade. Testni image-i/cache i ignorisana evidencija ostavljeni su za pregled;
globalni prune nije izvršen. Testni server privatni ključevi nestali su brisanjem
isključivo pripadajućih disposable volume-a.

## 24. Rendering test results

Windows i stvarni Linux native PASS: PDFKit PDF456472B, 5 PDF.js preview strana, Canvas, Sharp0.35.3,
12 QR template/format kombinacija i stvarno dekodiranje No Cover oba formata,
1396 legacy aliasa. Peak native fixture RSS222688KiB u posljednjem lokalnom run-u;
to nije full load benchmark. Linux native run imao je 316264KiB peak RSS na malom
fixture-u; finalni run319024KiB. Rezultat je iz runtime image-a bez stvarnih servisa.
**Chromium/Generator end-to-end: BLOCKED**, command24 exit1, Playwright managed
Chromium1248 nije mogao pokrenuti sandbox pod zadatim Docker/host ograničenjima.
Native render prolaz nije zamjena za browser render. Nije korišćen --no-sandbox.

## 25. Database test results

**PASS na stvarnom disposable Linux PostgreSQL18.7.** Strict pg/native-engine TLS
pozitivni i negativni slučajevi, svih 34 migracije (provjeren i broj završenih
_prisma_migrations redova), oba klijenta, non-superuser i admin idempotency.
Migrator config rejection daje exit2; bootstrap sa kratkom lozinkom exit1;
validni bootstrap stdin i ponavljanje exit0, hash nepromijenjen. Nema pristupa
aktivnoj Railway bazi, produkcionom serveru ili stvarnim podacima.

## 26. R2 i QR regression

**61/61 postojećih pure/render testova PASS.** Četiri baseline scripts/test suite-a
pokrivaju copy/cutover planning, immutable snapshot zabrane, media URL aliasing,
kontakt fallback, finalni QR domen/prefiks i public typography. Novi QR config
test provjerava nepromijenjen rewrite u legacy/VPS režimu. Native smoke provjerava
Base64 passthrough, sve alias-e i 12 stvarnih QR rendera, bez R2 poziva.
Nema ponovnog stvarnog bulk export-a 71 profila; njegov planning/render je testiran
sintetički. Nema memory zaključka za 71 paralelni render iz ovog malog fixture-a.

## 27. TEST environment regression

Neizmijenjeni: stari API/Web Dockerfile, root docker-compose, railpack, Vercel,
GitHub billing workflow, package manifests/lock, Prisma schema/migracije, mail,
payment i storage poslovne klase. TEST ne dobija nove obavezne ENV varijable.
Shared lifecycle promjene su unit/mock/render testirane; stvarni TEST login,
checkout/delivery i aktivni worker end-to-end nijesu pokretani jer je pristup
stvarnim servisima zabranjen. Uspješan raniji Railway/Vercel deploy nije korišćen
kao zamjena za ove testove.

## 28. Neuspješni testovi i ispravke

- Standardni sandbox blokirao npm/Docker/Node child spawn (EPERM/pipe permission).
  Ponovljeno odobrenim execution alatom bez promjene sistemskih prava.
- Prvi unit statički assert pogrešno je prepoznao riječ AppModule u komentaru;
  zamijenjen funkcionalnim migration-config testom, prošao.
- Prva QR config regresija nije imala require u VM sandbox-u poslije novog
  node:path importa; test loader i legacy/VPS tvrdnje ispravljeni; 61/61 prošlo.
- Prvi image build završio uspješno, ali je fixture `up --wait` tretirao uspješni
  one-shot permissions exit0 kao neuspjeh. Helper sada ide kroz `run --rm`, PG se
  čeka posebno. Task resursi očišćeni.
- Prvi Prisma image emitovao nedostajući OpenSSL detection warning. API base sada
  eksplicitno instalira OpenSSL/CA prije generisanja/CLI-ja.
- Canary kontekst pokazao nepotrebne build/cache/result fajlove. Uklonjene široke
  parent directory negacije; pooštren test; finalni context export PASS.
- Strict allowlist build otkrio nedostajuće Web actions/hooks i renderer JSON/CSS
  assete; eksplicitno su uključeni, bez ponovnog otvaranja cijelog context-a.
- PostgreSQL18 fixture inicijalizacija pala je zbog naslijeđenog umask077 iz
  generisanja testnih ključeva. Test wrapper vraća umask022 prije PG entrypoint-a;
  privatni ključevi ostaju 0600. Ovo nije promjena host PostgreSQL-a.
- Image inspect pokazao da npm --omit=dev sam zadržava opcione Prisma/TypeScript
  peer alate. Ni --omit=peer nije uklonio sve peer direktorijume. Runtime sada
  eksplicitno uklanja poznate Prisma/TypeScript build alatke i bin linkove samo
  unutar Docker stage-a; finalni image test provjerava odsustvo. Migrator zadržava CLI.
- Ponovno pokretanje fixture permissions helpera sa već ispravnim 0700 ownership-om
  nije bilo idempotentno. Helper sada preskače već ispravne task volume-e, a app
  mountovi imaju nocopy=true; nije dodata capability aplikacionim kontejnerima.
- HTTP smoke je greškom tražio GET na PATCH-only profile proxy-ju i dobio405.
  Test je ispravljen na stvarni PATCH bez sesije; očekivani401 i SSR200 potvrđeni.
- Jedan ponovljeni fixture run je uhvatio PG privremeni Unix init server kao ready,
  prije TCP listener-a (ECONNREFUSED). Fixture health sada zahtijeva stvarni
  TCP SELECT1 uz libpq verify-full CA/SAN, a finalni run je prošao.
- Preostali stvarni neuspjeh: Chromium `No usable sandbox!`, exit1. Browser je
  stvarno pokušao launch sa chromiumSandbox=true. Nema silent fallback-a niti
  host privilege promjene. Ovaj problem nije označen PASS ili NOT RUN.

Očekivani negativni TLS/auth/timeout testovi imaju nonzero child rezultate i
PostgreSQL TLS rejection poruke; to su potvrđene zaštite, ne neobjašnjene greške.

## 29. Neizvršeni testovi

Stvarni VPS UID mount/CA/SAN/grants, host firewall/Nginx/DNS/TLS, pravi backup restore,
realni R2/Resend/AllSecure, produkcioni payment/billing, stvarni korisnici, browser
login/editor/full checkout i realni paralelni upload/render load nijesu testirani.
Ovo je namjerno ograničenje autorizacije, ne PASS. Stvarni Linux rezultati su
navedeni odvojeno; Windows rezultat nije prikazan kao Linux dokaz.

## 30. Preostali blockeri

Jedini preostali neuspjeh izvršenog fixture smoka je Chromium sandbox. Za Generator
je potrebno zasebno pregledati user-namespace/seccomp/AppArmor uslove i odobriti
bezbjedno rješenje. U ovom zadatku nema promjene tih sistemskih podešavanja niti
proširivanja capabilities; PROMOTION_WORKER_ENABLED ostaje false u primjeru.
Za javni PROD ostaju zasebne odluke/provjere: odobreni release commit, VPS konkretni
CA/SAN/grants/backup-restore, domen/API routing/Nginx/SSL, produkcione naplate,
email provider/isporuka/recipients, produkcioni R2/media/backups, proxy/CSRF i
upload/render admission/load budget. Ne mijenjati TEST da bi se zaobišli gate-ovi.

## 31. Prioritized issues

| Prioritet | Pitanje | Gate |
|---|---|---|
| P0 | Pogrešan realni target/tajne/privilegije | Zaseban target verification prije stvarnog M9; fail-closed profile nije dokaz operatorove namjere |
| P1 | Chromium sandbox BLOCKED; ostali Linux runtime/TLS testovi PASS | Zasebno pregledana host/container sandbox strategija; bez silent fallback-a |
| P1 | Host CA/IP SAN/migration grants/restore | Potvrditi na VPS-u tek uz odobrenje |
| P1 | Javni payment/email/R2/proxy i memory limiti | Posebni launch gate-ovi, ne aktivirati u Phase1 |
| P2 | Legacy javni R2 aliasi i snapshot retention | Kontrolisan plan podataka/backup-a, bez immutable izmjena |
| P2 | Veliki upload/Base64/WAL/native memory | Load test i spoljašnji admission control; Phase2/3 zasebno |
| P3 | Reproducibility apt/browser downloads, image SBOM/patching | Pinned base/lock jesu, apt repozitorijum/frontend nijesu potpuno hermetički |

## 32. Predloženi M8

Plan, nije izvršen na VPS-u. Review diff → odobren commit → immutable release
direktorijum/tag punog commit-a → build/pull svih provjerenih image digest-a →
provjera arhitekture/assets/image history → odvojeni secret fajlovi i target
identitet → Compose config --quiet. Sačuvati prethodne release-e/image-e/state.
Build nije dozvola da se izvrši migracija. Tačne buduće build komande su u README.

## 33. Predloženi M9

Plan, nije izvršen na VPS-u. Potvrditi bazu/role/CA/IP SAN i pgcrypto prava;
pre-migration backup i dokaz restore-a u odvojenom resursu; jedan migrator
`--profile migration run --rm --no-deps migrator`. Nonzero zaustavlja rollout;
nikakav reset/seed/resolve automatski. Provjeriti _prisma_migrations/schema/indekse,
onda odobreni admin bootstrap stdin. Stvarni app user ne treba superuser.

## 34. Predloženi M10

Plan, nije izvršen na VPS-u. Samo nakon M9: API oba worker-a false → live/ready →
Web → interni HTTP/SSR/BFF/cookie/upload/preview/export smoke uz kontrolisane
integracije. Provjeriti uid/mount/logrotate/resource limite i shutdown. Sandbox
render prije uključivanja Generatora; posebno odobriti worker enable. Payment
ostaje isključen. Javni ingress/DNS/SSL tek poslije preostalih launch gate-ova.

## 35. Rollback

Neuspješan build: stari release ostaje. Neuspješan startup/health: stop samo
kandidata, prethodni kompatibilni digest/env/release, bez brisanja state-a.
Migracija: halt i dijagnoza; nema automatske down migracije. Provjeriti backward
schema kompatibilnost ili odobriti forward fix/restore u zasebnu bazu uz procjenu
gubitka novih upisa. Admin CLI: validirati input/CA/target; idempotentno ponoviti
bez password reset-a. Worker: disable/drain/inspect leases. TLS: popraviti CA/SAN,
ne isključivati provjeru. Renderer: kompatibilni image/assets, ne gasiti sandbox.
DB restore ne vraća obrisane R2 objekte: zasebna media backup/recovery politika.
Railway/Vercel rollback nije dio VPS rollback-a.

## 36. Final readiness verdict

**READY WITH CONDITIONS za Phase1/M8 pripremu. Public launch: NOT READY.**

| Cilj | Konačni status |
|---|---|
| Local image build | READY FOR M8 IMAGE BUILD — sva četiri image-a stvarno izgrađena i pregledana na Linuxu |
| VPS image build | READY WITH CONDITIONS: odobren commit i pregled dokaza; bez VPS pristupa sada |
| Production DB migrations | NOT READY: stvarni target/CA/grants/backup gate nije odobren/testiran |
| Internal application smoke | READY WITH CONDITIONS — API/Web/DB/native PASS; Generator browser BLOCKED; VPS-specific provjere kasnije |
| Public production launch | NOT READY: više namjerno odvojenih launch gate-ova |

Zaustaviti se prije commit/push/merge/deploy-a. Ovaj izvještaj nije autorizacija
za sljedeću fazu niti tvrdnja da su postojeći TEST servisi ponovo e2e provjereni.
