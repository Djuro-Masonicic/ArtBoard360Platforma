# Samostalna AllSecure sandbox obnova

Za bankarsku provjeru je na stranici `/artist/subscription` dodat dio **AllSecure testna obnova**. Nije potrebna migracija baze.

Opcija se prikazuje samo za `allsecureprovera@gmail.com`, `allprovera@gmail.com` i izričito odobrene interne testne naloge `djuromas+test@gmail.com` i `djuromas@gmail.com`, kada API ima omogućene AllSecure sandbox i Premium recurring opcije, `APP_ENV` nije `production`, a gateway origin je tačno `https://asxgw.paymentsandbox.cloud`. Provjera identiteta i okruženja se ponavlja na serveru prije svakog upisa; klijent ne bira vlasnika pretplate. Osnovni interni nalog dodat je za provjeru javne Premium kupovine i GitHub obnove 15. decembra 2026.

Za automatsku provjeru prve obnove postoji i poseban worker režim `PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED=true`: GitHub provjerava na svakih 30 minuta i nakon prve potvrđene uplate šalje najviše jednu ubrzanu obnovu po `INITIAL` transakciji. Privremeni automatski režim važi za sve aktivne Premium naloge sa AllSecure sandbox pretplatom, nezavisno od liste email adresa za ručno dugme. Ne treba kliknuti ručnu testnu obnovu dok se provjerava automatska: ranija ručna obnova zauzima taj prvi slot. Sljedeća mjesečna obnova nije na svakih 30 minuta. Poslije provjere režim se gasi istom varijablom. Detalji i polja izvještaja su u `premium-recurring-payments.md`.

Za provjeru bez čekanja: nakon uspješne nove početne Premium uplate administrator može ručno pokrenuti GitHub workflow i isključiti read-only opciju. `workflow_dispatch` automatski postavlja `PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE=true`; taj jedan prvi test izvršava se odmah, uz sve iste sandbox i idempotency provjere. Ne mijenjaju se datumi ili istorija u bazi. Ponovni start workflowa ne pravi dodatnu ubrzanu naplatu za isti `INITIAL`. Ručni read-only pregled koristi isti kriterijum bez slanja bankarskog zahtjeva.

Nakon potvrđene prve Premium uplate, aktivan nalog bez otkazivanja i nerazriješenih računa može da potvrdi prikazani iznos i pokrene ubrzanu obnovu. Od 15. decembra 2026. test se može ponoviti nakon svake uspješne obnove, uz novu, početno neoznačenu saglasnost za svaki iznos. Iznos dolazi iz pretplate, uključujući eventualnu promjenu iznosa za naredni period. Promijenjen iznos zahtijeva novu potvrdu. Otkazana pretplata, obrisana kartica, odbijena ili nerazriješena naplata ne dozvoljavaju novi test.

POST `/artist-subscriptions/billing/sandbox-renewal` rezerviše novi račun i pokušaj pod istim advisory lock-om kao redovna naplata i otkazivanje. Koristi isti serverski postupak slanja kao worker: `transactionIndicator: RECURRING`, `withRegister: false`, `referenceUuid` potvrđene početne transakcije, bez tokena ili ponovnog unosa kartice. Ova opcija ne pokreće globalni worker i ne zahtijeva `BILLING_WORKER_ENABLED` niti čekanje 18:30.

Probni obračunski period počinje u trenutku zahtjeva, a postojeći računi i vremenske oznake se ne prepisuju. Samo potpisani webhook ili autentifikovana serverska provjera statusa potvrđuju naplatu, ažuriraju pretplatu i šalju postojeću potvrdu. Transportna greška ostavlja trajan nerazriješen pokušaj.

Isti operation key uvijek vraća isti recurring pokušaj. Za posebno potvrđeni naredni test browser šalje novi ključ i `afterAttemptId` posljednjeg prikazanog recurring pokušaja. Server pod zaključavanjem poredi taj ID sa posljednjim pokušajem na istom nalogu. Dupli klik, paralelni zahtjev sa drugim ključem, zahtjev iz starog taba ili odgovor izgubljen u transportu vraćaju već pokrenutu transakciju. Ne šalju dodatnu naplatu. Tek novi prikaz posljednje uspješne transakcije i nova potvrda omogućavaju sljedeći test. Za oporavak nakon konačnog neuspjeha koristi se postojeći eksplicitni tok početnom uplatom.

GET iste rute vraća dostupnost i postojeći pokušaj samo vlasniku. Kod nerazriješenog pokušaja koristi postojeću ograničenu provjeru statusa. Interfejs ograničeno prati ishod i vodi na postojeće detalje transakcije. Next proxy zadržava sesiju, provjeru porijekla POST-a, JSON sadržaj i ograničenje veličine tijela.

Za javnu upotrebu treba objaviti i API i web izmjene. Lokalna izmjena koda sama po sebi ne dodaje opciju na već objavljen sajt.

Provjere:

- `apps/api/test/premium-billing.api.test.cjs`: izolovani PostgreSQL i sintetički gateway/mail; stvarni RECURRING payload, autorizacija, sandbox granice, saglasnost, promjena iznosa, paralelni zahtjevi, otkazivanje, nejasan odgovor i odbijanje.
- `apps/web/test/premium-subscription.browser.cjs`: stvarni Next session proxy sa lažnim API-jem; nedostupnost prije prve uplate, potvrda iznosa, dupli klik, ponovno otvaranje, nejasan ishod i širine 320/390/1440 px.
- `apps/web/test/artist-dashboard-plan.browser.cjs`: novi raspored plana i potrošnje, Premium i jednokratne uplate u istoriji, detalji transakcija i autentifikovana paginacija, svijetla/tamna tema na desktopu, tabletu i telefonu.

Dashboard istorija sada objedinjuje plaćene `SubscriptionInvoice` račune i plaćene/refundirane `PortfolioPurchase` kupovine u istom SQL sortiranju i paginaciji. Premium račun se prikazuje jednom, uz oznaku početne uplate ili obnove i link ka postojećim detaljima vlasnikove transakcije. Nema nove migracije, prepisivanja starih uplata niti izmišljenih fiskalnih računa.

Testovi ne koriste javnu bazu, stvarni AllSecure transport ili servis za slanje e-mailova.
