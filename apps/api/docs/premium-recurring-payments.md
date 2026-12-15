# Premium: prva uplata i mjesečna obnova

> Dopune 15–16. decembra 2026: [posebna saglasnost, prikaz, ručni Deregister i automatsko uklanjanje kartice nakon isteka otkazanog Premiuma](premium-saved-card.md). Te dopune zamjenjuju ranije napomene da profil ne prikazuje karticu i da brisanje nije podržano.

Implementacija: 2. decembar 2026. **Migracija je primijenjena na zajedničku Railway testnu bazu. Stvarni AllSecure sandbox INITIAL i RECURRING prošli su, uključujući potpisani javni webhook i mail potvrde. Lokalni Windows job ostaje zakazan za 18:30; cloud job nije aktiviran, po odluci korisnika.**

## Ponovljeni sandbox test, 8. decembar 2026.

Na zahtjev korisnika ponovljen je cijeli recurring tok na novom testnom nalogu **Mila Testović (TEST)**. Taj nalog je prethodno kroz Payment.js imao potvrđen `INITIAL` i registrovanu sandbox referencu; nije korišćena tuđa kartica niti produkcioni bankarski konektor.

- Privatni backup pretplate, prvog računa i pokušaja sačuvan je prije izmjene. Isključivo radi ubrzanog testa, prvi plaćeni period pomjeren je na 8. novembar–8. decembar 2026, a dospijeće na 8. decembar u 18:30 Europe/Podgorica. `paidAt`, početni bankarski rezultat i registrovana referenca nijesu mijenjani. Razlog i stari/novi datumi evidentirani su u `AllSecureLog` kao `PREMIUM_SANDBOX_TEST / USER_APPROVED_ACCELERATED_RENEWAL`.
- Read-only provjera prije obrade: `due: 1, unresolved: 0`. Provjereno je da nema drugih dospjelih pretplata.
- Svježi API build i postojeći `node scripts/run-billing-test-job.cjs` obradili su jednu pretplatu: `processed: 1, reconciled: 0`. Poslat je tačno jedan `RECURRING` DEBIT od **8,90 EUR**, uz `withRegister: false`.
- Javni Railway webhook provjerio je potpis, postavio pokušaj na `SUCCEEDED`, račun na `PAID` i pretplatu na `ACTIVE`. Novi period traje **8. decembar 2026–8. januar 2027. u 18:30 Europe/Podgorica**. Nalog ima dva plaćena računa: prethodni INITIAL i ovu obnovu.
- Resend read-only provjera poruke koja sadrži ID novog računa potvrđuje `last_event=delivered` na adresu tog testnog naloga. To potvrđuje dostavu, ne otvaranje poruke.
- Ponovno pokretanje istog joba: `processed: 0, reconciled: 0`; konačna provjera `due: 0, unresolved: 0`. Ostali su tačno dva računa i jedan outbound DEBIT za ovaj test, bez duple naplate.
- Ponovljeno je **28/28 izolovanih Premium API testova**, uključujući retry/suspenziju, paralelne workere, ponovljene webhookove i obradu više od 100 pretplata. API build prolazi.

Backup, rezultat i potvrda dostave nalaze se u ignorisanom `.data/premium-renewal-20261208/` folderu; runner log je `.data/billing-test-job/2026-12-08.log`. Novi test nije zahtijevao migraciju niti promjenu bankarskog koda. Lokalni raspored ostaje dnevno u 18:30; cloud worker nije aktiviran.

## Potvrđeni sandbox test, 2. decembar 2026.

Testiran je samo izričito odobreni postojeći testni nalog. Njegovo prethodno mock stanje privatno je sačuvano u ignorisanom `.backups/recurring-20261202/` folderu prije izmjene.

1. Stvarni Payment.js token dobijen je bez ispisa ili čuvanja tokena. `INITIAL`, `withRegister: true`, iznos 8,90 EUR: AllSecure je prihvatio zahtjev; javni Railway webhook je provjerio potpis i postavio pokušaj na `SUCCEEDED`, račun na `PAID`, a pretplatu na `ACTIVE`.
2. Isključivo za ubrzani sandbox test, period tog naloga i pripadajućeg prvog računa pomjeren je na 2. novembar–2. decembar, sa dospijećem 2. decembra u 18:30. Stvarni `paidAt` i bankarske potvrde nijesu mijenjani. Ova namjerna simulacija proteklog mjeseca evidentirana je kao `PREMIUM_SANDBOX_TEST / USER_APPROVED_ACCELERATED_RENEWAL` u `AllSecureLog`; zato se datumi testnog perioda razlikuju od stvarnog vremena prve uplate.
3. Postojeći Windows task `ArtBoard-Premium-Billing-Test-1830` ručno je pokrenut u 20:52. Pokrenuo je isti backend CLI koji koristi dnevni raspored, obradio jednu pretplatu i završio sa kodom 0.
4. `RECURRING`, `withRegister: false`, 8,90 EUR: AllSecure je prihvatio obnovu koristeći potvrđenu serversku referencu prve transakcije, bez ponovnog unosa kartice. Potpisani javni webhook potvrdio je drugi `SUCCEEDED` pokušaj i drugi `PAID` račun. Pretplata je aktivna do **2. januara 2027. u 18:30 Europe/Podgorica**.
5. Oba računa imaju `notificationSentKey=PAID`. Dodatna read-only provjera Resend API-ja potvrđuje `last_event=delivered` za obje poruke, povezane sa tačnim ID-jevima računa i odobrenom adresom. To nije dokaz da je korisnik otvorio poruku niti garancija da poruka nije završila u spam folderu.
6. Isti Windows task ponovo je pokrenut nakon uspješne obnove: `processed: 0, reconciled: 0`, kod završetka 0. Ostala su tačno dva računa i dva uspješna pokušaja (INITIAL i RECURRING); ponavljanje nije poslalo treću naplatu.

Privatni rezultat i ID-jevi nalaze se u `.data/premium-live-test/verification.json`; izvršavanje taska je zabilježeno u `.data/billing-test-job/`. Ovi fajlovi, backup i privatni env nijesu u gitu. Test ne potvrđuje live bankarski konektor niti stvarnu naplatu novca.

## Pravila

- Premium: 890 centi ili cijeli euro od 10 do 30 EUR. Iznos se validira na serveru i zamrzava u računu prije pozivanja banke.
- Prva uplata: Payment.js token, izričita saglasnost, `INITIAL`, `withRegister: true`.
- Obnova: `RECURRING`, `withRegister: false`, `referenceUuid` potvrđene početne transakcije. ArtBoard ne čuva PAN, CVV, Payment.js token ni AllSecure lozinke u tabelama.
- Naplata dospijeva na mjesečni datum u **18:30 Europe/Podgorica**, nezavisno od sata prve kupovine. Dan 31 privremeno se svodi na posljednji dan kraćeg mjeseca; prvobitni dan ostaje sačuvan.
- Jedan automatski pokušaj po lokalnom kalendarskom danu, najviše tri ukupno po računu. Prvi pokušaj je uključen u broj tri.
- Samo pouzdano potvrđena greška `2006` (nedovoljno sredstava) dozvoljava ponavljanje sljedećeg dana. Nepoznate greške, istekla/izgubljena kartica ili zahtjev za novom autentifikacijom traže ručnu uplatu. Tekst greške se ne koristi za donošenje ove odluke.
- Timeout, prekid veze, neispravan odgovor ili Status API `8001` nijesu dokaz neuspjeha. Prethodni pokušaj ostaje nerazriješen; nema novog DEBIT poziva. Potreban je potvrđen konačan rezultat ili ručna operativna provjera.
- Kratak grace period traje najviše do 18:30 trećeg dana nakon dospijeća. Čuva se preostala stara kvota; ne otvara se nova kvota prije potvrđene uplate. Nakon treće odbijene naplate, trajnog odbijanja ili isteka grace perioda pristup je suspendovan, uz očuvane podatke.
- Ručna obnova novom karticom koristi novi `INITIAL`, uz novu saglasnost. Nakon potvrde počinje pun novi mjesečni period. Ne može se pokrenuti dok prethodna transakcija ima nejasan ishod.
- Otkazivanje zaustavlja buduće pokušaje, bez skraćivanja već plaćenog pristupa. Već poslati pokušaj može završiti; potvrda ne poništava otkazivanje.
- Promjena iznosa važi od narednog računa. Već pripremljen račun zadržava cijenu. Otkazano članstvo može se ponovo uključiti bez naplate samo dok postoji aktivan plaćeni period.
- Postojeći mock periodi se ne pretvaraju automatski u bankarske pretplate. Njihov istek i postojeće kvote ostaju po prethodnim pravilima.

## Gdje se šta nalazi

| Fajl | Namjena |
| --- | --- |
| `src/modules/payments/premium-billing.service.ts` | Priprema računa, vlasništvo, saglasnost, zaključavanje, INITIAL/RECURRING, provjera statusa, potvrda, retry i mail |
| `src/modules/payments/billing-calendar.ts` | Lokalni datum, 18:30, DST, mjesečni datum i kratki mjeseci |
| `src/modules/payments/premium-billing.controller.ts` | Autentifikovane Premium rute i strogi DTO |
| `src/modules/payments/allsecure-gateway.service.ts` | Potpisani DEBIT i GET Status API; mrežni timeout i redigovani logovi |
| `src/modules/payments/allsecure-webhook.service.ts` | Usmjeravanje provjerenog webhooka na jednokratnu ili Premium naplatu |
| `src/modules/payments/allsecure-audit.service.ts` | AllSecureLog sa stvarnim umjetnikom, proizvodom PREMIUM, iznosom, računom i pokušajem; bez kartičnih tajni |
| `src/modules/payments/payments.module.ts` | DI povezivanje API servisa |
| `src/modules/artist-subscriptions/subscription-access.ts` | Pristup, suspenzija i kvota koja se ne resetuje u grace periodu |
| `src/modules/artist-subscriptions/artist-subscriptions.service.ts` | Postojeće cancel/reactivate operacije delegiraju bankarske pretplate novom servisu |
| `src/modules/portfolio-projects/mock-payments.service.ts` | Mock koristi isti lock; ne može prepisati pripremljenu bankarsku naplatu |
| `src/modules/artist-subscriptions/subscription-overview.service.ts` | Iznos, naredni datum, pokušaji, suspenzija i posljednjih 20 računa vlasnika |
| `src/modules/portfolio-projects/portfolio-payment-context.service.ts` | Objavljivanje feature zastavice i konteksta prve/zaostale Premium uplate |
| `src/mail/resend-mail.service.ts` | Potvrda ili neuspjeh Premium uplate, uz postojeći test-recipient režim |
| `scripts/billing-renewals.ts` | Jednokratna konzolna komanda iz istog backend projekta, bez pokretanja HTTP servera |
| `../../scripts/run-billing-test-job.cjs` | Lokalni sandbox runner; čita postojeći privatni env, čuva privatne rezultate i podržava read-only `--check` |
| `../../scripts/install-billing-test-task.ps1` | Windows Task Scheduler, dnevno 18:30; zahtijeva dostupnu korisničku sesiju i uključen računar |
| `../../.github/workflows/premium-billing-test.yml` | Pripremljen cloud raspored 18:30 Europe/Podgorica; ne radi bez posebnih Secrets i varijable za uključivanje |
| `prisma/schema.prisma` | Proširenje ArtistSubscription; SubscriptionInvoice i SubscriptionPaymentAttempt |
| `prisma/migrations/20261202120000_premium_recurring/migration.sql` | Tačan SQL za zasebno odobrenje |
| `../web/components/payment-workspace.tsx` | Saglasnost, Payment.js, jedna priprema računa, povratak i ograničena provjera statusa |
| `../web/components/payment-purchase-loader.tsx` | Ponovno učitavanje istog pokušaja nakon autentifikacije kartice |
| `../web/app/pretplata/placanje/page.tsx` | Premium URL sa narudzbina=attemptId |
| `../web/app/api/artist/subscription/billing/[...path]/route.ts` | BFF: HttpOnly sesija, ograničeno tijelo, provjera porijekla izmjena |
| `../web/lib/allsecure-payment-proxy.ts` | Zajednički bankarski proxy; returnOrigin izvodi server |
| `../web/components/artist-subscription-panel.tsx` | Prikaz pokušaja, obnove, promjene iznosa i istorije |
| `../web/lib/payment-context.ts`, `../web/lib/subscription-overview.ts` | Frontend tipovi odgovora |
| `.env.example`, `src/config/env.ts`, `package.json` | Zastavice i komande |

## API tok

1. `POST /artist-subscriptions/billing/intents`: `{ amountCents, operationKey, consent: true }`. Vlasnik je iz sesije. Kreira račun i pokušaj `CREATED`; isti operationKey ne duplira račun.
2. `POST /payments/allsecure/premium/attempts/:id/debit`: `{ transactionToken, returnOrigin? }`. BFF izvodi returnOrigin. Server zaključava vlasnika, upisuje `SUBMITTED`, zatim šalje INITIAL van DB transakcije.
3. 3DS povratak: `/pretplata/placanje?proizvod=premium&narudzbina=:attemptId`. Povratak browsera sam po sebi ne aktivira Premium.
4. `GET /artist-subscriptions/billing/attempts/:id[/checkout-context]`: privatni status. Nerazriješena transakcija provjerava se potpisanim Status API-jem, najviše jednom na 30 sekundi po pokušaju. Browser automatski provjerava najviše dva minuta; zatim ostaje ručno dugme.
5. Potpisani webhook `POST /payments/allsecure/webhook` ili provjereni Status API zaključava vlasnika i potvrđuje iznos, valutu, tip i identitet transakcije. Tek nakon toga period postaje plaćen. Ponovljena potvrda ne produžava period niti resetuje kvotu.
6. `POST /artist-subscriptions/billing/amount`: `{ amountCents }`. Čuva se iznos za naredni račun.
7. Postojeći `/artist-subscriptions/cancel` i `/reactivate` rade i za sopstveni AllSecure raspored. ArtBoard upravlja rasporedom; ne kreira se paralelni AllSecure scheduler.

## Tabele i zaštita od duple naplate

`ArtistSubscription` ostaje veza sa nalogom. Nova polja su monthlyAmountCents, pendingAmountCents, renewalAnchorDay, nextBillingDate, registeredTransactionId, recurringConsentAt/version, graceUntil i suspendedAt. Registered reference ostaje samo na serveru.

`SubscriptionInvoice`: jedan mjesečni račun, iznos/valuta, period, dospijeće, broj automatskih pokušaja, naredni datum i stanje. `PAID` je potvrđeno plaćanje; `OPEN` čeka pokušaj; `ACTION_REQUIRED` i `EXHAUSTED` traže korisnika.

`SubscriptionPaymentAttempt`: jedan bankarski merchantTransactionId, vrsta INITIAL/RECURRING, operationKey, lokalni datum pokušaja, gateway UUID, status i kod greške. Ne čuva token kartice.

Zajednički PostgreSQL advisory lock po vlasniku koriste naplata, otkazivanje i kvote. SQL dodatno ograničava broj pokušaja na 0–3, jedan automatski pokušaj po računu/danu i jedan nerazriješen pokušaj po računu. Mrežni pozivi ne drže DB transakciju otvorenom. Nerazriješen pokušaj poslije pada procesa ide na provjeru statusa, nikada na ponovno slanje istog DEBIT-a.

Mail se šalje nakon DB potvrde. Račun čuva notificationKey, notificationClaimedAt i notificationSentKey; ponovno slanje koristi isti Resend idempotency key. Neuspjeh maila ne vraća uplatu i ne pokreće novu naplatu. Worker ponovo pokušava nedostavljene poruke. Resend idempotency nije zamjena za trajnu evidenciju; dug prekid sa nepoznatim ishodom maila može zahtijevati operativni pregled.

## Migracija i aktivacija

Korisnik je 2. decembra odobrio tačan SQL migracije `20261202120000_premium_recurring`. Primijenjena je samo ta migracija, nakon provjere da nema drugih pending/failed migracija. Checksum primijenjenog SQL-a je `deb80959b75df31187682d874718fa7a544a98f9c3331ef43b2e23dd282fea66`. Sve prethodne vrijednosti tri postojeće pretplate ostale su nepromijenjene; njihove privatne kopije su u ignorisanom `.backups/recurring-20261202/` folderu. Nema brisanja ili automatskog pretvaranja mock članstava u bankarske pretplate.

Post-migration provjera potvrđuje da postoje `SubscriptionInvoice`, `SubscriptionPaymentAttempt` i nova opciona polja. Read-only provjera lokalnog runnera potvrđuje termin 18:30 i uspješan pristup zajedničkoj testnoj bazi, bez naplate i slanja maila.

Podešavanja:

1. Migracija je već primijenjena. Pri narednom deployu provjeriti migration status; ne ponavljati SQL ručno.
2. API: `APP_ENV=staging`, postojeći AllSecure sandbox kredencijali i `ALLSECURE_SANDBOX_ENABLED=true`. Premium se uključuje istim eksplicitnim sandbox switchom kada `PREMIUM_RECURRING_ENABLED` nije postavljen; `PREMIUM_RECURRING_ENABLED=false` ga izričito isključuje. API/local: `BILLING_WORKER_ENABLED=false`.
3. Samo namjenski worker: ista testna baza i AllSecure/Resend konfiguracija, `BILLING_WORKER_ENABLED=true`. Privatne kredencijale postaviti direktno u Variables; ne slati ih kroz chat i ne upisivati u git.
4. Vercel nema novu tajnu ni novu Premium zastavicu. Koristi API katalog i postojeći javni Payment.js integration key.
5. Build: `npm run build --workspace @artboard/api`.
6. Jedno pokretanje worker procesa: `npm run billing:renewals --workspace @artboard/api`. Proces se završi nakon obrade; nije drugi HTTP backend.
7. Lokalni Windows task `ArtBoard-Premium-Billing-Test-1830` je instaliran. Sljedeće pokretanje nakon instalacije je 3. decembra 2026. u 18:30; današnji termin je prošao prije instalacije. Task zahtijeva uključen računar i dostupnu Windows sesiju. `StartWhenAvailable` omogućava naknadno pokretanje propuštenog termina; ne podiže računar iz sleep stanja.
8. INITIAL registracija i RECURRING obnova sa fiksnih 8,90 EUR potvrđene su stvarnim sandboxom, kako je opisano iznad. Promjena iznosa za naredni period i scenariji odbijanja imaju izolovane testove; nijesu dodatno slati banci u ovom testu od dvije transakcije.

Stvarni `APP_ENV=production` ostaje blokiran postojećom sandbox zaštitom. Ovo ne uključuje live bankarsku naplatu.

### Lokalni job i kontrola

```powershell
# Poslije izmjena backend koda prvo osvježiti dist.
npm run build --workspace @artboard/api

# Read-only provjera. Ne šalje DEBIT niti mail.
node scripts/run-billing-test-job.cjs --check

# Stvarno pokretanje sandbox obrade dospjelih bankarskih pretplata.
node scripts/run-billing-test-job.cjs

# Pregled rasporeda i rezultata; privatni dnevnik nije u gitu.
Get-ScheduledTaskInfo -TaskName ArtBoard-Premium-Billing-Test-1830
Get-Content .data/billing-test-job/last-run.json

# Isključivanje lokalnog schedulera prije prelaska na cloud/VPS.
Disable-ScheduledTask -TaskName ArtBoard-Premium-Billing-Test-1830
```

Runner koristi `C:\Users\<korisnik>\.artboard-secrets\allsecure.env`, ili eksplicitni `--env-file`. Ne prepisuje privatni env i ne prenosi njegove vrijednosti drugom hosting servisu. CLI podržava i `BILLING_CHECK_ONLY=true` za operativnu provjeru.

Od 15. decembra 2026. runner u terminalu prikazuje i stvarne brojače: `--check` ispisuje dospjele pretplate i nerazriješene transakcije, a izvršavanje broj obrađenih pokušaja naplate i provjerenih prethodnih pokušaja. Obrada pokušaja nije potvrda uspješne naplate; konačan rezultat ostaje u webhook/status evidenciji. Oba režima čuvaju iste javne brojače u `result` polju `.data/billing-test-job/last-run.json`. Detaljni stdout/stderr ostaju u privatnom lokalnom dnevniku. Prije korišćenja novog ispisa osvježiti API build.

### Priprema jednog dospijeća za test konzolnog joba

Za aktivan nalog sa potvrđenim INITIAL-om i sačuvanom karticom koristi se posebna konzolna komanda. Podrazumijevani režim je pregled; bez `--apply` ne mijenja datume niti upisuje audit. Dozvoljeni su samo eksplicitni sandbox review nalozi, ista staging konfiguracija i postojeći privatni env kao kod runnera.

```powershell
# Prvo pregled, bez izmjena.
node scripts/prepare-billing-test.cjs --email "djuromas+test@gmail.com"

# Izričito pomjeranje samo testne pretplate na današnje dospijeće.
node scripts/prepare-billing-test.cjs --email "djuromas+test@gmail.com" --apply

# Provjera treba da pokaže jednu dospjelu pretplatu, bez nerazriješenih naplata.
node scripts/run-billing-test-job.cjs --check

# Posebna komanda koja zaista pokreće sandbox obradu.
node scripts/run-billing-test-job.cjs
```

Priprema je dostupna za primjenu poslije 18:30 Europe/Podgorica, tako da test odmah može proći kroz redovni worker bez izmjene sata ili pravila naplate. Pod istim zaključavanjem naloga kao worker provjerava aktivnost, registraciju kartice, saglasnost, završene račune i odsustvo drugih dospjelih/nerazriješenih transakcija. Ne uključuje ponovo otkazano članstvo niti vraća obrisanu karticu.

Prije upisa čuva samo prethodne i nove datume/anchor, ID naloga i reviziju u ignorisanom `.data/billing-test-job/preparations/` folderu. Mijenja isključivo `currentPeriodStart`, `currentPeriodEnd`, `nextBillingDate` i `renewalAnchorDay` testne pretplate: simulirani prethodni mjesec završava danas u 18:30. Plaćeni računi, iznosi, kartična referenca, saglasnosti i potvrde ostaju netaknuti. Promjena je evidentirana u `AllSecureLog` kao `PREMIUM_SANDBOX_TEST / DUE_PREPARED`.

Priprema ne poziva gateway ili mail servis. Naredno ručno ili zakazano pokretanje joba može obraditi pripremljenu pretplatu. Ponavljanje pripreme prije obrade ne pravi dodatni upis; poslije već izvršenog današnjeg konzolnog testa odbija novu pripremu za isti obračunski period. Izolovani testovi provjeravaju pregled bez izmjena, obavezan backup, čuvanje računa i tačno jednu obradu pravim workerom uz lažni bankarski transport.

### GitHub scheduler i ubrzana prva sandbox obnova

Na zahtjev korisnika 16. decembra 2026. uklonjen je automatski raspored iz workflowa `Premium billing (AllSecure sandbox)`. Workflow se pokreće ručno kroz `Run workflow` i koristi istu backend konzolnu komandu, bez HTTP servera. `workflow_dispatch` po defaultu radi read-only provjeru. `concurrency` ne prekida već poslatu obradu, a SQL zaštite sprečavaju duple naplate. Redovne mjesečne naplate i dalje poštuju termin 18:30 i datum dospijeća; ručno pokretanje provjerava samo ono što je tada spremno. Uklanjanje rasporeda stupa na snagu tek nakon pusha izmijenjenog workflowa na podrazumijevanu granu.

Za završnu AllSecure provjeru repo varijabla `PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=true` uključuje jednu automatsku ubrzanu obnovu po potvrđenoj početnoj (`INITIAL`) uplati. Na izričit zahtjev korisnika važi za sve aktivne Premium naloge sa AllSecure pretplatom, bez ograničenja email adrese. Opcija i dalje radi isključivo sa sandbox konektorom i na workeru; podrazumijevano je isključena. Na API servisu nije potrebno uključiti ovu varijablu. Privremeni režim isključiti nakon provjere sa AllSecureom; ne radi na produkcionom/live konektoru.

Lista kandidata se čita u stranicama od 100 naloga. Ovo proširenje automatskog joba ne otvara ručno dugme za neograničene testne naplate svim korisnicima: ručni review endpoint i CLI za simulaciju dospijeća zadržavaju svoju listu odobrenih naloga.

Pri ručnom `Run workflow` pokretanju workflow postavlja `PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=true`: svaka još neobnovljena Premium pretplata sa potvrđenom početnom uplatom može dobiti svoju jednu obnovu odmah, bez čekanja 30 minuta ili 18:30. Početna uplata mora već biti konačno potvrđena i njen timestamp mora prethoditi obnovi. Read-only ručni pregled koristi isti kriterijum, ali ništa ne naplaćuje. Backend zadržava mogućnost odložene prve obnove nakon 30 minuta kada immediate opcija nije uključena, ali trenutni workflow nema automatski raspored.

Za AllSecure test: potvrditi novu početnu Premium uplatu na sajtu, zatim u GitHub Actions otvoriti `Premium billing (AllSecure sandbox)` → `Run workflow` → `main`, isključiti `Read-only readiness check` i pokrenuti. Nije potreban SQL, promjena datuma pretplate ili čekanje 30 minuta. Workflow obrađuje sve kvalifikovane pretplate; nalozi sa već izvršenim testom ne dobijaju još jedan ubrzani pokušaj. Poslije prve obnove provjeriti `firstRenewalsProcessed`, istoriju plaćanja i potvrde.

Za izričito ponavljanje testa na ISTOM već obnovljenom nalogu postoji `scripts/sql/reset-premium-renewal-test.sql`. U pgAdminu nad sandbox bazom promijeniti samo `SET LOCAL artboard.test_email`, izvršiti cijeli fajl, pa ručno pokrenuti workflow bez read-only opcije. Skripta ne briše prethodne pokušaje niti mijenja plaćene račune, kartičnu registraciju ili početnu uplatu. Pod istim advisory lock-om provjerava aktivnu sandbox pretplatu i tekući plaćeni račun, odbija otkazivanje/brisanje kartice i započete ili neuspjele nezavršene naplate. Zatvara samo prazne `OPEN` račune bez ijednog pokušaja, priprema novo dospijeće i u `AllSecureLog / PREMIUM_SANDBOX_TEST / DUE_RESET` čuva prethodne datume, pripremljeni period i ID-jeve zatvorenih praznih računa.

Ponovljeni SQL prije naplate vraća postojeću pripremu, bez drugog reseta. Zakazani job ne obrađuje taj posebno pripremljeni test; ručni workflow obrađuje ga u bilo koje doba dana, uključujući prije 18:30. Naplata je nova redovna `RECURRING` transakcija sa postojećom registrovanom karticom. Poslije uspješne obrade ponovni workflow bez SQL-a ne naplaćuje ponovo. Novi SQL nakon završene naplate priprema još jedan posebno zatražen test. Važeća cijena prikazuje se u rezultatu upita; samo izvršavanje SQL-a ne poziva banku/mail. Ovaj test se u izvještaju broji u `processed`, a ne u `firstRenewalsProcessed`.

Pod zaključavanjem ponovo provjerava aktivan nalog i plaćeni period, odgovarajuću registraciju kartice, odsustvo otkazivanja, brisanja kartice, otvorenih računa i bilo kojeg ranijeg `RECURRING` pokušaja nakon iste početne uplate. Ručno izvršena testna obnova takođe zauzima taj slot. Paralelni workeri i kasnija pokretanja ne šalju još jednu ubrzanu obnovu, čak ni ako je pokušaj neuspješan ili neizvjestan. Neizvjestan pokušaj provjerava se kroz postojeći status postupak.

Uspješno poravnanje pravi standardan račun i potvrdu, dodaje obnovu u istoriju i ostavlja sljedeće dospijeće u narednom mjesecu. Početne račune, potvrde i datume prve uplate ne prepisujemo. Nova eksplicitna `INITIAL` uplata nakon isteka/oporavka može dobiti svoj jedan test. Audit rezervacije koristi `PREMIUM_SANDBOX_FIRST_RENEWAL / RESERVED`. Za isključivanje ubrzanog režima postaviti varijablu na `false`; redovna mjesečna obrada ostaje dostupna.

Read-only izvještaj dodaje `sandboxFirstRenewal: { enabled, delayMinutes, due }`, gdje je `delayMinutes: 0` za ručni workflow, a `30` za zakazani. Izvršavanje u uključenom režimu dodaje `firstRenewalsProcessed`, koji je dio ukupnog `processed` broja. Read-only ne rezerviše račun, ne skraćuje pretplatu i ne poziva banku/mail.

Za aktivaciju su potrebni repo Secrets: `BILLING_DATABASE_URL`, `BILLING_ALLSECURE_API_USERNAME`, `BILLING_ALLSECURE_API_PASSWORD`, `BILLING_ALLSECURE_API_KEY`, `BILLING_ALLSECURE_SHARED_SECRET`, `BILLING_RESEND_API_KEY`, `BILLING_RESEND_FROM_EMAIL`, te repo varijabla `PREMIUM_BILLING_TEST_ENABLED=true`. Opcioni `BILLING_EMAIL_TEST_RECIPIENT` ostaviti prazno za slanje kupcu. Za izričito traženu privremenu sandbox kopiju podesiti repo varijablu `BILLING_PAYMENT_TEST_COPY_EMAIL=djuromasonicic12345@gmail.com`; API i lokalni job koriste ekvivalentni `PAYMENT_TEST_COPY_EMAIL`. Workflowu nijesu potrebni pravi R2 ključevi niti tajna autentifikacije javnog API-ja.

Privremena kopija odnosi se na potvrde i neuspjele naplate Premiuma, Generatora i Portfolio/CV kupovine. Kupac ostaje `To` primalac, testna kopija je `BCC`, uz isti postojeći idempotency ključ. U sandboxu ova opcija za potvrde plaćanja ima prednost nad starim `EMAIL_TEST_RECIPIENT` preusmjeravanjem. Ne dodaje kopiju emailovima za promjenu lozinke ili drugim obavještenjima i ne radi na produkcionom/live konektoru. Za isključivanje kopije ukloniti novu varijablu. Da bi se oba primaoca koristila i kada javni webhook prvi potvrdi uplatu, objavljeni API i worker moraju imati isti kod i istu postavku kopije.

15. decembra 2026. korisnik je podesio GitHub Secrets i aktivirao workflow. Potvrđena su read-only i redovna izvršavanja sa nulom dospjelih/nerazriješenih naplata. Lokalni Windows task `ArtBoard-Premium-Billing-Test-1830` je provjeren i ugašen. Na javnom sajtu je posebno potvrđena dostava nove Premium potvrde kupcu i testne BCC kopije. Samo ovi koraci ne potvrđuju prvu ubrzanu bankarsku naplatu novog režima: nju zasebno provjeriti poslije objave izmjena i uključivanja nove varijable.

GitHub podržava [IANA vremensku zonu u rasporedu](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), ali pokretanje može kasniti; za garantovan operativni nadzor kasnije koristiti VPS systemd timer sa `OnCalendar=*-*-* 18:30:00 Europe/Podgorica` i `Persistent=true`. Tačnost trenutka naplate ne oslanja se na pretpostavku da cloud job počinje baš u sekundu.

## Testovi i granice

Provjera 2. decembra 2026: **28/28 Premium API testova**, ponovljeno sa terminom 18:30; **49/49 regresionih API testova**, **24/24 checkout browser provjera**, **6/6 browser provjera upravljanja pretplatom**. API i web TypeScript prolaze; API build i optimizovani Next checkout build prolaze. Pored ovih izolovanih testova, posebno odobrene dvije stvarne AllSecure sandbox transakcije i javni webhook uspješno su provjereni kako je opisano iznad. Izolovani testovi ne šalju zahtjeve banci, mail servisu ili R2-u.

- `test/premium-billing.api.test.cjs`: realni Nest, provjera sesije, potpis webhooka, PostgreSQL zaključavanje i tačne DB izmjene. Pokriva paralelne workere, HTTP pokušaje, ponovljene webhookove, timeout/status, retry/suspenziju, ručnu obnovu, kvote, cijene, DST, otkazivanje u toku i DI modula.
- `test/allsecure-checkout.api.test.cjs`: regresija jednokratnih portfolio/CV/Generator plaćanja.
- `../web/test/allsecure-checkout.browser.cjs`: stvarni Next BFF, sintetički Payment.js, povratak/reload, saglasnost, status i responsive prikaz. Screenshotovi i rezultati su u `.tmp/allsecure-browser/`.
- `../web/test/premium-subscription.browser.cjs`: promjena narednog iznosa, otkazivanje, nastavak bez ponovne naplate, istorija, suspenzija i nerazriješena transakcija. Screenshotovi i rezultati su u `.tmp/premium-subscription-browser/`.

Test sa 105 dospjelih pretplata provjerava da worker obrađuje i narednu stranicu nakon prvih 100 zapisa. Paralelni webhookovi ne dupliraju ni uplatu ni mail: rezervacija maila ponovo provjerava već dostavljeni ključ u samom atomskom upisu.

Za ponavljanje koristiti **isključivo** namjensku lokalnu PostgreSQL bazu `artboard_recurring_test` na `127.0.0.1`, nikada Railway URL. Postaviti ARTBOARD_BILLING_TEST_DATABASE_URL privatno u terminalu, zatim iz korijena projekta:

```powershell
node apps/api/test/setup-premium-billing-db.cjs
node --test apps/api/test/premium-billing.api.test.cjs
$env:ARTBOARD_CHECKOUT_BUILD = '1'
node apps/web/test/allsecure-checkout.browser.cjs
node apps/web/test/premium-subscription.browser.cjs
```

Setup gradi prethodnu šemu iz lokalnog schema fajla i primjenjuje tačan SQL nove migracije u praznoj testnoj bazi. Ne briše i ne resetuje postojeće tabele. Testovi koriste izmišljene naloge, lažni bankarski transport i lažni mail.

Preostale operativne granice: ručna provjera nerazriješenih bankarskih transakcija i refund/chargeback obrada. Automatsko uklanjanje kartice nakon isteka otkazanog Premiuma opisano je u dopuni za sačuvane kartice; to nije detekcija datuma isteka same platne kartice. Worker koristi paginaciju po 100 zapisa i obrađuje naredne stranice u istom pokretanju; bankarske pozive šalje redom. Prije većeg obima treba dodati monitoring trajanja i upozorenja za nerazriješene transakcije. Za aktivnu karticu se ne prikazuje izmišljeni brand/last4. Promjena kartice trenutno ide kroz eksplicitnu obnovu suspendovanog članstva.
