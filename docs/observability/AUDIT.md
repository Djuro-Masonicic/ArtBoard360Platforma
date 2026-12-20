# ArtBoard observability — početni audit

Datum: 20.12.2026. Status: analiza i prijedlog, bez implementacije ili aktiviranja.
Polazna specifikacija: `ArtBoard_Observability_Analytics_Plan.md` koji je korisnik
dostavio. Dokument traži prvo audit i najmanji koristan MVP, a tek zatim odobrenje
implementacije. Navedene planirane tabele i metrike nisu postojeće funkcionalnosti.

## Izolacija rada

| Stavka | Vrijednost |
|---|---|
| Worktree | `.data/observability-analytics` |
| Branch | `feat/observability-analytics` |
| Polazni commit | `e37fa9c2ed434714bccc0376fd6da44ab000dd59` |
| Zaštićeni integration branch | `infra/vps-generator-integration`, bez izmjena |
| Main | `9b6c2663d8f51fb49a905fa3ddedb7cdd37999be`, bez izmjena |
| Phase 1 | `ad09c1caeb632b973d41246386867a32265b0f5e`, bez izmjena |

Nova grana nastavlja od završenog browser-free integration izvora, ne od starijeg
maina. Nisu pokretani Docker build/run/prune, migracije, aplikacija, emailovi ili
naplate. Pet finalnih imagea nije mijenjano. Nisu čitani stvarni ENV fajlovi ili
kredencijali niti kontaktirani produkcioni servisi. Ako native acceptance prijavi
grešku aplikacije, ovaj razvoj se pauzira radi tog prioriteta; promjene se ne
prenose automatski između worktreeova.

## Šta stvarno postoji

Reference sa `apps/` prefiksom su od korijena ovog worktreea; skraćene API putanje
su od `apps/api/src/`. Brojevi redova odnose se na navedeni polazni commit, ne na
neku buduću implementaciju.

| Oblast | Potvrđeno u kodu | Praznina / posljedica |
|---|---|---|
| API bootstrap | `apps/api/src/main.ts:13` kreira Nest aplikaciju; redovi 39–40 registruju filter/interceptor | Nema zajedničkog strukturiranog konteksta, release SHA ili sistemskog request ID-ja |
| HTTP log | `common/interceptors/request-logging.interceptor.ts:17`, `finalize` na 24; tekstualni method + originalUrl + status + trajanje | Puni URL može nositi query/path tokene. Status pri `finalize` nije pouzdano konačan nakon filtera; guard/body-parser odbijanja nisu kompletno pokrivena |
| Exception filter | `common/filters/http-exception.filter.ts:17`; posebno P2002, zatim HttpException, nepoznate greške na 50 | Nepoznati exception ispisuje se kao sirov objekat; očekivani HTTP 5xx ne prolaze taj ispis. Nema stabilnog event/error ID-ja ni trajnog opšteg registra |
| Prisma | `prisma/prisma.service.ts:18` uključuje Prisma warn/error, collections client ima svoj adapter | Postoje engine logovi mimo centralnog loggera; ne smiju se slijepo preusmjeravati sa query parametrima ili connection stringom |
| Managed workers | `common/managed-worker.ts:17–39`: enabled/draining/stopped/drain-failed poruke i postojeći shutdown barrier | Tekstualni životni ciklus, bez standardnog job/attempt/duration konteksta; sam worker nije evidencija uspješnih generisanja |
| Generator | `modules/promotions/promotions.service.ts:103` enqueue; 152–193 claim/lease/heartbeat/fenced finalization | Neke greške se pretvaraju u GENERATION_FAILED bez zadržavanja bezbjedno klasifikovanog uzroka. Heartbeat catch je tih. READY mora ostati autoritativan nakon transakcije |
| Portfolio / Guest | `portfolio-projects.service.ts:508–533` finalni izvoz; `portfolio-commerce.service.ts:175–196` kupovina/preuzimanje; R2 PDF cache na `storage/r2-storage.service.ts:324` | Postoje verzije, rezervacije i purchase statusi; preview/cached PDF i finalni izvoz nisu ista operacija niti ista metrika |
| PDF logovi | `modules/portfolio-projects/portfolio-pdf.generator.ts`, pet console poziva | Ispisuju dio image URL-a i exception. Moguća privatna putanja ili token u URL-u; potrebno bezbjedno prevesti poruke bez promjene renderovanja |
| QR | `modules/qr-cards/qr-cards.service.ts:251` export; 343–375 READY/FAILED; 396 download | Postoje export ID, status, errorCode i downloadCount; nedostaje standardna operativna dijagnostika |
| R2 | `storage/r2-storage.service.ts:308` upload error, 392 presign error; odvojeni promotion/QR storage wrapperi | Miješani console pozivi, izvorni naziv fajla/object path/error mogu biti privatni. Nema jedinstvenog trajanja i stabilnog koda za sve wrapper putanje |
| Email | `mail/resend-mail.service.ts:498–527` start/sent/error + messageId/trajanje | Pojedine poruke sadrže email adrese ili provider error. `sent` znači da je API prihvatio zahtjev, ne potvrđenu dostavu/bounce |
| Login | `modules/auth/auth.service.ts:68–126`, AdminUser/ArtistAccount.lastLoginAt | Čuva se samo posljednji uspješan login; nema historije koja omogućava login trend ili DAU/MAU |
| Logout | API `modules/auth/auth.controller.ts:77` vraća success; Web `apps/web/actions/admin-auth.ts:44` i `apps/web/app/artist/login/actions.ts:71` brišu cookie | Stvarni UI tok ne poziva API logout. Događaj mora opisati uklanjanje cookieja, ne opoziv svih tokena ili zatvaranje taba |
| Platni audit | `modules/payments/allsecure-audit.service.ts:18,117–138`: ALS, correlation UUID, sanitizacija i kontrolisan DB-failure log | Koristan postojeći domen, ali nije opšti error store. Ne kopirati njegove payloadove, kartične fragmente ili identitete u novu telemetriju |
| Admin zaštita | `auth/admin-auth.guard.ts:17`, `apps/web/app/admin/layout.tsx:12` i `lib/admin-session.ts:76` | Postoji server-side admin provjera. AdminUser nema granularna prava za logs/audit/analytics; UI meni nije autorizacija |
| Admin početna | `apps/web/app/admin/page.tsx:78–92`, postojeća server-side paginacija i safeLoad | Brojači dolaze iz poslovnih lista; nisu istorijska analitika. Nema Application Logs stranice |
| Javna statistika | `modules/stats/stats.service.ts:16`: umjetnici/radovi/discipline iz tabela | To su trenutni javni brojevi sa filterima, ne ukupan broj naloga, aktivnih korisnika ili pretplata |
| Oglasi views | `opportunities.service.ts:487`, `opportunities-page.tsx:243–252` | Klijent deduplikuje po sessionStorage; server inkrementira. To nije dokaz jedinstvenih korisnika, bot filtera ili legitimne posjete |
| Consent | `apps/web/lib/cookie-consent.ts:19` + preferences UI | Postoji izbor analitičkih kolačića; nije uvedena kompletna telemetrija posjeta. Sam helper nije dokaz pravne usklađenosti budućeg praćenja |
| Web/BFF | `services/api.ts:19`, portfolio proxy i promotion/QR route handleri | Ne propagiraju jedinstven request ID. Postoji više fetch ulaza, pa izmjena samo apiFetch ne bi obuhvatila sve |
| Error boundaries | `apps/web/app/admin/error.tsx`, artist/dashboard/error.tsx i druge | Korisnički fallback postoji; nema centralnog ingest-a za izabrane browser greške |
| Health | `apps/api/src/health/health.module.ts:9–29` i Web health rute | Liveness/readiness nisu page views niti korisničke aktivnosti. Sačuvati postojeće ponašanje i ograničenja DB probe |

Inventar eksplicitnih `console.info/warn/error/log` poziva u `apps/api/src`:
**34 poziva u 12 fajlova**. U Web `app/api` postoji **43 direktna fetch poziva u
34 fajla** (pored zajedničkog services helpera i drugih proxy helpera). To je
statički inventar, ne mjerenje količine produkcionih događaja.

Nije pronađena aktivna Pino/Winston/Sentry integracija ili Next instrumentation
ulaz. Ne treba dodavati novi servis samo zato što ga plan pominje.

## Postojeći podaci koje treba iskoristiti

| Izvor istine | Namjena / ograničenje |
|---|---|
| AdminUser / ArtistAccount | Trenutni nalozi i posljednji login; odvojiti administratore. Ne tumačiti Artist broj kao broj login naloga |
| Artist / ArtistSubmission / RevisionRequest | Objavljeni profili i tok prijave/korekcije; trenutni status nije kompletna istorija ko je izvršio sve promjene |
| ArtistSubscription | Free/Premium stanje i periodi. Aktivno članstvo izračunavati po istoj entitlement politici kao aplikacija, uključujući otkazano članstvo do isteka; ne samo status enum |
| PromotionGeneration + GeneratedFile | Broj završenih poslova i proizvedenih slajdova; attempts je retry broj, ne broj novih uspjeha; createdAt→completedAt uključuje čekanje u redu |
| QrCardExport | Završeni exporti i formati; redownload nije nova generacija |
| PortfolioVersion / ExportUsage | Finalne verzije i committed kvote; preview/cache hit se ne broje kao finalno generisanje |
| PortfolioPurchase / PaymentEvent / SubscriptionInvoice / PaymentAttempt | Autoritativni poslovni ishodi i deduplikacija. Bez novog obračuna naplate ili reinterpretacije audit payloadova |
| AllSecureLog | Postojeći platni operativni trag, ne univerzalni security audit |

Prisma reference: `apps/api/prisma/schema.prisma:145,196,236,296,350,675,718,751,794,835,858,1012`.
Modeli `ApplicationError`, `ActivityEvent`, `AuditLog`, `AnalyticsDaily` ne postoje.
Schema generiše dva klijenta; compatibility schema je zaseban postojeći fajl.
Potrebno je provjeriti oba klijenta tokom buduće aditivne migracije, a ne uvoditi
novu paralelnu bazu ili mijenjati strict-TLS adaptere.

Postojeći downloadCount ne dokazuje da je kupac sačuvao fajl na disk, a
completedAt-createdAt ne daje čisto render vrijeme. Istorijski p95 rendera i
DAU/WAU/MAU ne mogu se rekonstruisati iz ovih tabela bez izmišljanja podataka.

## Razlike u odnosu na polazni plan

1. U pregledanom Compose izvoru logger je `json-file`, **10m × 3**, bez `compress`
   opcije (`deployment/vps/compose.production.yml:7–9`). Plan navodi 20 MB × 5 i
   kompresiju. Ne mijenjamo konfiguraciju niti tvrdimo kako je podešen stvarni
   host — host nije pregledan. To je zasebna infrastrukturna odluka.
2. Postojeći AllSecure ALS i sanitizator ostaju zasebni. Njegov sanitizator namjerno
   dopušta neke platne podatke koje opšta analitika ne smije prihvatiti.
3. Full URL, raw exception i mail recipient logovi moraju se riješiti **prije**
   centralnog skupljanja; centralizacija sadašnjih ispisa bi samo umnožila rizik.
4. Kritični audit odobravanja/odbijanja i administratorskog pristupa logovima ne
   treba čekati kraj naprednih dashboarda. Audit ima drugačiji ugovor od best-effort
   grešaka/analitike.
5. Request ID ne smije biti preuzet iz klijentskog headera samo zato što liči na
   UUID. ALS ne preživljava restart niti automatski prelazi u drugi proces.

Redosljed Nest middleware→guards→interceptors→filters potvrđuje zašto interceptor
sam ne daje kompletnu evidenciju odbijanja. Tehnička referenca:
[Nest request lifecycle](https://docs.nestjs.com/faq/request-lifecycle).

## Preporuka

Prvi isporučivi rezultat treba da bude **Aplikativne greške u adminu**: bezbjedni
JSON događaji, korelacija zahtjeva/poslova, odabrane trajne greške, filteri/detalji,
paginacija i audit osjetljivog administratorskog pristupa. Ne praviti odmah svih
pet analitičkih dashboarda, javni tracking endpoint ili metrike bez izvora.

Detaljan MVP, katalog događaja, predložene migracije, budući fajlovi, operativni
limiti, regresije i faze: [MVP-DESIGN.md](MVP-DESIGN.md).

Ograničenja dokaza: ovo je source-only audit. Nisu očitani stvarni logovi, baza,
DNS, Nginx, imagei ili provider izvještaji. Nema tvrdnje da se navedeni rizik već
desio, da postoji curenje podataka ili da su performanse nove funkcionalnosti
izmjerene. Implementacija i TEST izvršavanje su naredna faza nakon odobrenja.
