# Samostalna AllSecure sandbox obnova

Za bankarsku provjeru je na stranici `/artist/subscription` dodat dio **AllSecure testna obnova**. Nije potrebna migracija baze.

Opcija se prikazuje samo za `allsecureprovera@gmail.com` i `allprovera@gmail.com`, kada API ima omogućene AllSecure sandbox i Premium recurring opcije, `APP_ENV` nije `production`, a gateway origin je tačno `https://asxgw.paymentsandbox.cloud`. Provjera identiteta i okruženja se ponavlja na serveru prije svakog upisa; klijent ne bira vlasnika pretplate.

Nakon potvrđene prve Premium uplate, aktivan nalog bez otkazivanja i nerazriješenih računa može da potvrdi prikazani iznos i pokrene jednu ubrzanu obnovu. Iznos dolazi iz pretplate, uključujući eventualnu promjenu iznosa za naredni period. Promijenjen iznos zahtijeva novu potvrdu.

POST `/artist-subscriptions/billing/sandbox-renewal` rezerviše novi račun i pokušaj pod istim advisory lock-om kao redovna naplata i otkazivanje. Koristi isti serverski postupak slanja kao worker: `transactionIndicator: RECURRING`, `withRegister: false`, `referenceUuid` potvrđene početne transakcije, bez tokena ili ponovnog unosa kartice. Ova opcija ne pokreće globalni worker i ne zahtijeva `BILLING_WORKER_ENABLED` niti čekanje 18:30.

Probni obračunski period počinje u trenutku zahtjeva, a postojeći računi i vremenske oznake se ne prepisuju. Samo potpisani webhook ili autentifikovana serverska provjera statusa potvrđuju naplatu, ažuriraju pretplatu i šalju postojeću potvrdu. Transportna greška ostavlja trajan nerazriješen pokušaj.

Isti operation key, drugi tab, novi ključ i osvježavanje vraćaju prethodni recurring pokušaj nakon iste uspješne INITIAL aktivacije. Ne šalju novu naplatu. Za novu probnu aktivaciju nakon konačnog neuspjeha koristi se postojeći eksplicitni tok oporavka početnom uplatom. Pri običnom ponovnom uključivanju otkazane pretplate nema nove aktivacije niti novog probnog prava.

GET iste rute vraća dostupnost i postojeći pokušaj samo vlasniku. Kod nerazriješenog pokušaja koristi postojeću ograničenu provjeru statusa. Interfejs ograničeno prati ishod i vodi na postojeće detalje transakcije. Next proxy zadržava sesiju, provjeru porijekla POST-a, JSON sadržaj i ograničenje veličine tijela.

Za javnu upotrebu treba objaviti i API i web izmjene. Lokalna izmjena koda sama po sebi ne dodaje opciju na već objavljen sajt.

Provjere:

- `apps/api/test/premium-billing.api.test.cjs`: izolovani PostgreSQL i sintetički gateway/mail; stvarni RECURRING payload, autorizacija, sandbox granice, saglasnost, promjena iznosa, paralelni zahtjevi, otkazivanje, nejasan odgovor i odbijanje.
- `apps/web/test/premium-subscription.browser.cjs`: stvarni Next session proxy sa lažnim API-jem; nedostupnost prije prve uplate, potvrda iznosa, dupli klik, ponovno otvaranje, nejasan ishod i širine 320/390/1440 px.

Testovi ne koriste javnu bazu, stvarni AllSecure transport ili servis za slanje e-mailova.
