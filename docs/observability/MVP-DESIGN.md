# Application Logs MVP — početni dizajn

Ovaj dokument čuva početni prijedlog. Nakon odobrenja razvoja, trenutno
implementirani obim i provjere opisani su u [IMPLEMENTATION.md](IMPLEMENTATION.md).

Polazni audit: [AUDIT.md](AUDIT.md). Ovo je dizajn, ne implementacija. Nema novih
biblioteka, Prisma modela/migracija, endpointa ili podešavanja u aplikaciji.

## Najmanji koristan obim

Prva cjelina: bezbjedno strukturirano logovanje u API/Web, korelacija, centralna
klasifikacija grešaka, Generator/Portfolio/Guest/QR/login/storage/email događaji,
ograničen best-effort upis odabranih grešaka i stranica `/admin/application-logs`.
Dodati minimalni pouzdani audit za čitanje logova i kritične moderacijske promjene;
ne odlagati ga iza grafikona posjeta. Puna User/Feature Analytics i praćenje
posjetilaca ostaju kasnije faze.

Bez Docker socket-a, novih stalnih servisa, Prometheus/Loki/Dozzle/Sentry
preduslova, provider payloadova ili promjene korisničkih tokova. Prvo koristiti
postojeći Nest LoggerService adapter i Node AsyncLocalStorage/JSON serializaciju.
Pino razmotriti samo ako benchmark pokaže korist; sada nema razloga uvoditi ga.
Savremena Nest dokumentacija sadrži i v12 opcije: implementacija ostaje kompatibilna
sa zaključanim Nest 11 / Node 22, bez pretpostavke da v12 redaction API već postoji.
[Nest logger](https://docs.nestjs.com/techniques/logger),
[Node async context](https://nodejs.org/api/async_context.html).

```mermaid
flowchart LR
  W[Web / BFF] --> A[API: provjereni kontekst]
  A --> S[Sanitizovan katalog događaja]
  J[Worker: job + pokušaj] --> S
  S --> L[Ograničeni JSON stdout/stderr]
  S --> Q[Best-effort red za greške]
  Q --> E[PostgreSQL: ApplicationError]
  M[Admin kritična akcija] --> T[Poslovna transakcija + AuditLog]
  U[Admin: auth + posebno pravo] --> E
  U --> T
```

## Kontekst i redakcija prije svih izlaza

Jedan verzionisan event envelope: eventId (server UUID), occurredAt UTC,
environment, service (`api|web|worker`), module, eventName, level, outcome,
requestId?, correlationId?, actorType, actorId?, entityType?, entityId?, attempt?,
durationMs?, errorCode?, release, fingerprint? i dozvoljeni metadata.
Identitet glumca dolazi isključivo iz provjerenog session guarda, ne bodyja.
Release je kontrolisani runtime SHA (ili eksplicitno `unknown` u dev-u), ne poziv
Git-a, čitanje ENV dumpa ili korisnički header. Environment dolazi iz postojeće
politike; feature flag ne smije oslabiti deployment-profile/TLS validaciju.

Predložene granice: metadata do **2 KiB**, kompletan događaj do **4 KiB**,
dozvoljeni broj/dubina polja, fiksne enum/dimenzije i poruke do 240 znakova.
Za očekivane greške koristiti katalog poruka, ne exception.message iz providera.
Ne serijalizovati proizvoljne Error objekte, gettere, cause chain, request ili
response. Redakcija/validacija prije skraćivanja i prije stdout/DB/reda.

Zabraniti lozinke, cookie/JWT/header vrijednosti, sve kartične podatke uključujući
fragmente, authCode, tokene i private object keys/URL-ove, DB URL, email/telefon,
slike/Base64/PDF, slobodni tekst biografije i raw stack. Retenirati samo sigurne
stack frame oznake fajla/funkcije ako su posebno odobrene za stdout; nikad query
parametre, lokalne ENV vrijednosti ili sadržaj ulaznog dokumenta. Katalog +
allowlist je primarni mehanizam; regex denylist je dodatna zaštita.

HTTP: middleware postavlja kontekst prije parsiranja/guardova, a `finish`/`close`
listener bilježi konačan status/trajanje ili prekid. Ruta se pretvara u dozvoljeni
template/routeId, npr. `/auth/artist/setup/:token`, bez tokena i queryja. Health,
assets/prefetch i polling nisu aktivnosti; HTTP access redovi ne idu svi u DB.
Filter prijavljuje exception jednom; service/worker log označava već prijavljen
uzrok kako ne bi nastali dupli ERROR zapisi. Log koji sam ne uspije ne poziva
isti logger/filter rekurzivno. Ne gutati unhandled rejection/fatal exit.
Health kvar evidentirati kao promjenu stanja sa cooldown-om, ne po svakom probe-u.
MVP brojači prikazuju „zabilježene greške“, uz drop/disabled upozorenje; nisu
tvrdnja da je zabilježena apsolutno svaka greška tokom outage-a ili crasha.

### Korelacija bez povjerenja u browser

API uvijek generiše svoj requestId; ne vjeruje dolaznom X-Request-ID ni traceparent
samo zbog ispravnog formata. U odgovoru vraća bezbjedni X-Request-ID. BFF generiše
svoj span i povezuje ga sa ID-jem iz **konfigurisanog API odgovora**. Dodati helper
u services/api i u direktne proxy putanje; ne logovati bearer token.

Za posao koristiti postojeći, serverom kreiran generation/export ID kao trajni
correlationId. Enqueue događaj povezuje HTTP requestId sa jobId; worker pokušaj
ima novi span i isti jobId. Ne mijenjati immutable snapshot, hash, operationKey,
lease token ili renderer reviziju radi logovanja. Poslije restarta ALS kontekst
nije dostupan: job korelacija ostaje tačna, a nepoznati originalni requestId ostaje
null. Kada se uvede ActivityEvent, prihvaćeni enqueue zapis može čuvati taj link
trajno. Ne obećavati pun istorijski trace samo iz RAM-a.

Jedan isti end-to-end ID od Nginx-a zahtijeva zaseban provjeren trust ugovor
(proxy mora uklanjati klijentski header i mora biti jedini ulaz), ili dodatni
autentifikovani internal transport. To nije razlog za novi obavezni TEST secret
ili izmjenu Nginx-a tokom ovog razvoja. Za sada odvojeni povezani spanovi.

## Katalog i semantika događaja

Ovo su server-side događaji. INFO uglavnom ide u stdout, odabrani ERROR/WARN u
ApplicationError; važna administratorska promjena ide u AuditLog.

| Događaj | Autoritativna tačka / pravilo |
|---|---|
| `auth.login.succeeded` / `auth.login.rejected` | Nakon provjere naloga; invalid credentials nisu 500. Ne čuvati uneseni email ni lozinku, actorId samo ako je provjeren |
| `auth.logout.cookie_cleared` | Stvarni Web logout action, nakon brisanja cookieja. Ne tvrditi da je server poništio sve potpisane tokene |
| `auth.setup.completed`, `auth.password_reset.completed` | Nakon stvarne izmjene; ne logovati reset/setup token ili URL |
| `generator.request.accepted` | Tek poslije committed enqueue-a; dupli idempotentni zahtjev nije novi posao |
| `generator.attempt.started` | Nakon uspješnog claim commit-a, attempt broj iz postojećeg reda |
| `generator.attempt.failed`, `generator.retry.recovered` | Pokušaj i konačni ishod odvojeni; nema automatskog dupliranja uspjeha |
| `generator.completed` | Tek nakon fenced READY/file finalization commit-a. Telemetry greška poslije tog commit-a **ne smije** vratiti posao u FAILED |
| `generator.lease_heartbeat.failed` / `worker.drain.failed` | Stabilni uzrok, job/worker ID i trajanje; leaseToken ostaje tajna i nikad se ne loguje |
| `portfolio.created`, `portfolio.export.completed` | Poslovna transakcija/verzija potvrđena; ne preview i ne retry iste verzije |
| `portfolio.preview.completed`, `guest.preview.completed` | Operativno trajanje/cache status; bez per-page DB poplave i bez brojenja u plaćene izvoze |
| `guest.purchase.prepared` | Snapshot narudžbine je sačuvan; ne znači da je naplata uspješna. Bez kopiranja snapshot-a |
| `qr.export.completed` | Poslije READY commit-a, postojeći export ID, dozvoljeni format/template; bez kontakt vrijednosti |
| `download.response.completed` / `download.response.aborted` | Fajl/HTTP stream dostavljen do definisane granice. Ne dokazuje da je korisnik sačuvao fajl; redownload nije nova generacija |
| `storage.operation.failed` | Dozvoljeni tip operacije, timeout/klasifikacija/trajanje, entity ID; bez imena fajla, key-a ili signed URL-a |
| `email.send.accepted` / `email.send.failed` | Resend API rezultat; odvojeno od `email.delivered`/`email.bounced`, koji zahtijevaju kasniji verifikovani webhook |
| `http.request.failed` / `web.upstream.failed` | Konačni 5xx ili provjeren transport failure, routeId, bez raw payloada |
| `admin.submission.approved/rejected/revision_requested` | Transakcijski audit poslije izmjene; actor iz AdminAuthGuard konteksta |
| `admin.artwork.deleted`, `admin.opportunity.status_changed` | Minimalan dozvoljeni prije/poslije sažetak u istoj poslovnoj transakciji |
| `admin.logs.read` / `admin.logs.access_denied` | Koji admin i koji tip/range pregleda, ne redovi rezultata ili privatni sadržaj |

AllSecure/billing instrumentacija je kasnija, odvojeno odobrena integracija samo
stabilnih ishoda. Ne mijenjati callback, settlement, recurring, postojeći audit ili
kupovinu kredita u ovom MVP-u. Nema naplata ili stvarnih poruka radi testiranja.

Tehnička deduplikacija: eventId jedinstven pri ponovljenom batch pokušaju. Poslovna
deduplikacija: brojati završene postojeće generation/export/version ID-jeve;
eventId sam ne sprečava dva različita događaja o istom poslu. Analytics kasnije
koristi stabilni outcomeKey po entity/version-u; admin i preview događaji ne
povećavaju user-generated-success brojače.

## Predložene tabele i migracije — još nisu kreirane

Prvi odobreni DB korak bio bi aditivan, bez ALTER-a postojećih poslovnih kolona,
brisanja podataka ili novih provider pristupa.

| Model | Predložene tipizovane kolone | Pravila |
|---|---|---|
| `ApplicationError` | id UUID/eventId, occurredAt/ingestedAt TIMESTAMPTZ(6), service/environment/module/eventName, level/outcome, errorCode, message, requestId/correlationId, actorType/actorId, entityType/entityId, durationMs, attempt, release, fingerprint, metadata JSONB | Čuva odabrane greške/upozorenja; nema raw stacka/bodyja; CHECK za dozvoljene nivoe, dužine i JSONB object/byte limit |
| `AuditLog` | id UUID, occurredAt TIMESTAMPTZ(6), actorType/actorId, action, entityType/entityId, requestId, release, beforeSummary/afterSummary JSONB | Append-only ugovor; dozvoljeni minimalni sažeci, ne puna kopija entiteta; kritična mutation + audit u istoj transakciji |
| `ActivityEvent` — kasnije | UUID/event ID, UTC vrijeme, actor/entity, eventName, source, outcomeKey, dozvoljene dimenzije | Samo verifikovane akcije i odobrene posjete, bez arbitrary eventName/body endpointa |
| `AnalyticsDaily` — kasnije | businessDate DATE, timezone, metric, bounded dimension key, value, calculatedAt/version | Jedinstveni metric/date/dimension ključevi i ponovljiv upsert; nije skladište niza user ID-jeva |

Predloženi prvi migration naziv: `add_application_errors_and_audit_logs`.
Postojeće Prisma `gen_random_uuid()` konvencije; svi novi vremenski trenuci
TIMESTAMPTZ. Ne pretvarati stare DateTime kolone usput. Ne mijenjati generator/
collections compatibility politiku; regenerisati/testirati oba postojeća klijenta.

Indeksi ApplicationError: `(occurredAt DESC,id DESC)`, `(module,occurredAt DESC,id
DESC)`, `(requestId,occurredAt DESC)`, `(fingerprint,occurredAt DESC)`,
`(actorId,occurredAt DESC)`; entity indeks dodati samo ako plan stvarnog upita to
traži. Audit: vrijeme/id i entity/action/vrijeme. Izbjegavati GIN nad proizvoljnim
metadata i indeks svakog filtera bez mjerenja. Group count/first/last računati na
ograničenom periodu, ne inkrementirati jedan vrući brojač za svaki error.

Audit zahtijeva INSERT/SELECT bez aplikativnog UPDATE/DELETE pristupa tom modelu;
app rola nije vlasnik tabele, privilegije provjeriti lokalnim SQL fixture-om.
Promjena privilegija vlasnika/migratora na stvarnoj bazi nije autorizovana. Audit
retention i finansijski podaci imaju zasebnu poslovnu/pravnu politiku. Ako kritični
audit upis ne uspije, mutation se rollbackuje; to mora biti svjesno odobreni ugovor,
ne neprimjetno ponašanje best-effort queue-a. Za log-read koji zahtijeva audit,
neuspjeh evidencije odbija taj admin read, ali ne obara javnu aplikaciju.

## Red, pad baze i shutdown

Početne projektovane granice, za mjerenje u izolovanom TEST-u:

- Najviše 256 već sanitizovanih događaja / 1 MiB serializovanog reda po API procesu.
- Jedan writer, batch do 25 događaja, flush najviše jednom u sekundi; bez novog
  stalnog servisa ili novog neograničenog connection pool-a.
- DB čekanje/upit imaju stvarno ograničenje i prekid; sam Promise.race nije query
  cancellation. Ne dozvoliti preklapajuće flush-eve kada je prethodni timeoutovan,
  ali stvarni upit još traje. Testirati Prisma transaction/statement timeout.
- Na kvar: kontrolisan drop i cooldown 30 s, najviše jedan ograničeni retry; nema
  beskonačnog retryja. Drop count, circuit stanje i zadnji flush/delay vidljivi u
  internom admin statusu i sanitizovanom stdout sažetku; nisu samo nestali događaji.
- DB nije preduslov stdout ispisa. I stdout sink mora poštovati backpressure i
  biti ograničen; blokiran pipe i DB istovremeno mogu izgubiti best-effort greške.
- Pri gašenju: zaustaviti prijem telemetrije poslije završnih poslovnih događaja,
  dati najviše 2 s za flush, označiti odbačeno i tek onda disconnect. Ne zamijeniti
  ManagedWorker claim/drain/fencing barrier niti produžiti postojeći ukupni deadline.
- Nije garantovana trajnost best-effort greške u trenutku crasha. Audit ne koristi
  ovaj red. Ako se kasnije traži garantovana activity statistika, odobriti
  transakcijski outbox ili čitanje iz poslovnih tabela, ne obećavati exactly-once RAM.

ApplicationError retention: predlog 30 dana, brisanje u batch-evima do 1.000,
odvojen disabled-by-default job, bez DELETE-a nad audit/poslovnim tabelama.
Activity 90 dana tek po posebnom odobrenju; uskladiti sa backup/restore pravilima.

## Admin API i prikaz

| Ruta | Ugovor |
|---|---|
| `GET /admin/application-logs` | Cursor po UTC vremenu i id-u, default 50/max 100, period default 24 h/max 31 dan; enum filteri module/service/severity/errorCode, UUID actor/request/entity, validan release |
| `GET /admin/application-logs/summary` | Ograničeni isti period; error/warn i fingerprint count/first/last, bez punog skeniranja istorije |
| `GET /admin/application-logs/:id` | Samo sanitizovani detalji, bez provider payloadova ili direktnog R2/link pristupa |

Sva tri: AdminAuthGuard **i** zaseban capability guard. Pošto role model još ne
postoji, najjednostavniji privremeni ugovor je eksplicitni server-side allowlist
admin UUID-eva, unset = deny. Ne email vrijednosti niti klijentski actor ID.
Predlog rate limita 30 čitanja/min po provjerenom admin ID-u/procesu, ograničena
mapa; nije obećanje globalnog limita preko više replika. SQL isključivo parametri,
stroga validacija datuma/cursora/filtera i query timeout; `private, no-store`.
Bez izvoza logova, brisanja, raw-stream endpointa ili slobodnog SQL/text pretraživača.

UI u postojećem AdminWorkspace-u: nova stavka „Aplikativne greške“, neutralne
ikonice, postojeći Alcyone/tipografske varijable, bijele kartice/siva podloga,
pregledne statusne oznake, mobilna lista, keyboard fokus i server-side paginacija.
Prikaz vremena Europe/Podgorica uz tačan UTC trenutak u detaljima; filter pretvara
granice u UTC i uključuje DST testove. Status disabled/unavailable/empty razdvojiti:
nedostupna baza nije „nema grešaka“. Bez automatskog agresivnog polling-a.

Predloženi opcioni flagovi (niti jedan još nije dodat):
`OBSERVABILITY_ENABLED=false`, `OBSERVABILITY_DB_ENABLED=false`,
`OBSERVABILITY_ADMIN_ENABLED=false`, `OBSERVABILITY_READER_ADMIN_IDS` unset,
`OBSERVABILITY_RETENTION_ENABLED=false`, `APP_RELEASE_SHA` optional/unknown.
Default OFF radi bez nove tabele i bez novih obaveznih TEST ENV vrijednosti.
DB enabled prije migracije daje jasan not-ready/cooldown status; nema automatske
migracije, startup seed-a ili promjene postojeće deployment-profile politike.
Flagovi kontrolišu nove događaje/DB/UI, **ne isključuju redakciju** već postojećih
log putanja koje se u okviru odobrene instrumentacije zamijene bezbjednim pozivima.

## Predviđeni fajlovi nakon odobrenja

Ovo je plan inventara, ne lista već izvršenih izmjena. Tačan diff se pregledava
po fazi. Nema potrebe mijenjati package.json/lockfile, Dockerfile, deployment
profile/TLS, renderer pakete, kvote ili billing radi osnovnog MVP-a.

| Grupa | Predloženi novi fajlovi / postojeće tačke izmjene |
|---|---|
| Event ugovor | `apps/api/src/observability/event-catalog.ts`, `event.types.ts`, `sanitize-event.ts`, `request-context.ts`, `structured-logger.ts` |
| HTTP registracija | `observability.module.ts`, `request-context.middleware.ts`; izmjene `apps/api/src/main.ts`, `app.module.ts`, postojećeg exception filtera i request interceptor-a |
| Greške i bounded sink | `error-buffer.service.ts`, `application-errors.service.ts`, `application-errors.controller.ts`, `application-errors.dto.ts` |
| Admin pravo / audit | `observability-read.guard.ts`, `audit.service.ts`; actor kontekst iz postojećeg AdminAuthGuard-a; mali odobreni hook-ovi u moderacijskim servisima i transakcijama |
| Prisma | Aditivni modeli u `apps/api/prisma/schema.prisma`, jedna nova `prisma/migrations/<timestamp>_add_application_errors_and_audit_logs/migration.sql`; compatibility schema samo ako konkretan generator ugovor to zahtijeva |
| Poslovna instrumentacija | `promotions.service.ts`, `qr-cards.service.ts`, Portfolio service/commerce i PDF log mjesta, `r2-storage.service.ts`, promotion/QR storage wrapperi, `resend-mail.service.ts`, `auth.service.ts`; samo kontekst i bezbjedni događaji, ne rezultat/algoritam |
| Web/BFF | `apps/web/lib/observability/server-event.ts`, `api-context.ts`; `services/api.ts`, promotion/QR/portfolio proxy putanje; `actions/admin-auth.ts`, `app/artist/login/actions.ts` za stvarni logout |
| Admin UI | `apps/web/services/application-logs.ts`, `app/admin/application-logs/page.tsx`, lokalni error/loading fallbacki, `components/admin-application-logs.tsx` i CSS module; jedna stavka postojećeg `admin-workspace.tsx` |
| Konfiguracija | Opcioni parser u API/Web config-u i odvojena dokumentacija/prijedlozi primjera; nema izmjene trenutno testiranog release ugovora ili stvarnog ENV-a |
| Testovi | API redaction/context/filter/buffer/authorization/audit fixture testovi; Web BFF/UI testovi; disposable PG18 migration/retention/privilege/rollback i performansni fixture-i pod novim task tagovima |

Client-error ingest, `instrumentation.ts`, ActivityEvent, AnalyticsDaily i javni
page-view tracker nisu dio početnog A+B inventara. BFF/server greške prvo daje
server. Ne povećavati diff promjenom svih 43 fetch poziva odjednom; helper i
kritične putanje prvo, ostale kroz isti ugovor u sljedećem pregledanom koraku.

## Kasnija analitika: definicije prije grafikona

DAU: jedinstveni autentifikovani ARTIST account ID-evi sa kvalifikovanom akcijom u
lokalnom kalendarskom danu. WAU/MAU: COUNT DISTINCT nad unijom događaja za posljednjih
7/30 lokalnih dana, sa eksplicitno označenim prozorom, ne zbir dnevnih unique brojeva.
Aktivnost na dan prihvatanja korisničkog zahtjeva, ne na dan kada odloženi worker
završi posao. Isključiti admin, poll/autosave/health/prefetch i pozadinske retryje.
Novi nalozi i odobreni javni umjetnici su različiti brojevi. Anonymous visitor
tracking, session ID, bot filteri, consent i obavještenje o privatnosti zahtijevaju
poseban dogovor; MVP ih ne prikuplja. Cookie helper ostaje fail-closed.

Feature statistika: brojevi poslova iz postojećih završnih redova, proizvedeni
materijali iz pripadajućih file redova, download zahtjevi odvojeno, latencija
queue/render/storage/end-to-end zasebno. p50/p95 iz pojedinačnih mjerenja ili
spojivog histograma, ne prosjek dnevnih percentila. Agregati se ponovo računaju
za zatvoren interval sa stabilnim ključem; kasni događaj ponovo računa pogođeni
dan. MAU i retention kohorte ne izvoditi iz analytics_daily simple counter-a.

## Resursi, testovi i povratak

Na VPS-u 4 vCPU / oko 8 GiB ne dodavati novi daemon. Projektovani serializovani
red do 1 MiB; **procjena**, ne mjerenje: dodatni module RSS 8–24 MiB uz mali obim,
uz testni budžet <32 MiB i bez dodatnog procesa. Native rendering dominira CPU-em,
ali observability ne smije naslijediti njegove Buffere ili produžiti latency.

Ilustrativno: ako red + indeksi u prosjeku zauzmu 3 KiB, 100 grešaka/dan ×30 je
oko 9 MiB; 5.000/dan ×30 oko 440 MiB. To **ne uključuje** WAL, bloat, TOAST, backup
kopije i burst overhead. Izmjeriti pg_total_relation_size/WAL i restore vrijeme;
ne tretirati 4 KiB ograničenje eventa kao garantovanu veličinu DB reda.

Acceptance nakon odobrenja:

1. Synthetic secrets u body/header/query/path/exception/cause/Base64/embedded JSON,
   getter/cycle/Unicode/truncation: ništa zabranjeno u stdout, DB, UI ili queue-u.
2. Unknown HTTP greška, očekivani 400/401/409 i HttpException 503; guard/parser
   rejection i response close; tačan završni status, nema duplog error eventa.
3. Paralelni requesti/ALS izolacija, forged ID/header/actor, BFF failure i worker
   restart; korelacija preko jobId ostaje tačna bez snapshot promjena.
4. Sva 31 Generator verzija/51 paleta, isti bytes/dimenzije/kvote, retry i izgubljena
   lease; telemetry write failure poslije READY ne mijenja poslovni rezultat.
5. Portfolio/Guest/PDF/preview i QR regresije, cached/repeated downloads, storage i
   mail mock prihvatanje/rejection; bez pravih bucketa ili slanja poruka/naplata.
6. DB nedostupna/spora, pool pun, queue i stdout backpressure, circuit/drop count,
   restart/SIGTERM: nema blokiranja korisničke operacije, memory/timeout su ograničeni.
7. Admin anonymous/artist/neovlašćeni admin odbijeni i direktno na API-ju; autorizovan
   read/detalj/range/cursor/rate limit i sigurno auditiranje; bez beskonačne audit petlje.
8. Audit rollback zajedno sa mutation, zabranjeni UPDATE/DELETE, migration na
   postojećim fixture podacima i oba Prisma klijenta, provjeren backup/restore.
9. Fixture tačne metrike/DST/UTC, duplicate/retry i page prefetch negativni testovi
   prije kasnijih Analytics dashboarda. Ne prikazivati buduće metrike kao dostupne.
10. Benchmark OFF/ON pod istim paralelnim render opterećenjem: p50/p95 API latencije,
    CPU/RSS/queue peak, DB WAL/size. Budžet: bez značajnog render usporenja i cilj
    <5% p95 HTTP overhead; to su kriterijumi za mjerenje, ne tvrdnje sada.

Faze: A stdout/redakcija/kontekst → B trajne greške + osnovni audit/admin UI →
C verifikovani activity događaji → D User/Feature Analytics → E agregati/retention/
notifikacije. Retention za novu error tabelu dolazi uz njeno uključivanje; kritični
audit uz kritične admin promjene, ne tek faza E. Svaka faza ima zaseban review i
TEST rezultate. Za A+B procjena 4–7 radnih dana sa regresijama; planerska procjena,
ne rok i ne dokaz da je ostatak trivijalan.

Rollback: isključiti opcione flagove, zadržati nove podatke, vratiti prethodni
odobreni app image samo pri zasebno odobrenom release-u. Aditivne tabele ostaju;
nema automatskog DROP-a, brisanja audit-a ili revertovanja poslovnih transakcija.
Stari app mora raditi pored novih tabela. Grant/policy rollback zahtijeva zaseban
review i ne smije proširiti privilegije. Produkcioni imagei koje sada testiramo
nisu kandidati za izmjenu/retag/rebuild ovog zadatka.
