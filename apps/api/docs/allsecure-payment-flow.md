# AllSecure plaćanje u ArtBoard projektu

Stanje implementacije: 1. decembar 2026.

Ovaj vodič objašnjava kako su povezani stranica plaćanja, Payment.js, Next.js posrednik, NestJS backend, baza, AllSecure webhook i isporuka PDF-a. Na kraju su koraci za prvi test i postupak traženja greške.

Trenutno je povezan **sandbox tok za postojeće portfolio i CV narudžbine**. Prva transakcija preko stvarnog AllSecure sandbox trgovca još nije potvrđena. Premium naplata preko banke, mjesečna obnova i bankarska dopuna Generatora još nijesu povezane. Njihov postojeći mock tok ostaje dostupan prema postojećim postavkama.

## Tri različita načina testiranja

| Režim | Kontaktira AllSecure | Koristi karticu | Šta provjerava |
| --- | --- | --- | --- |
| Automatizovani izolovani testovi | Ne | Lažni tokeni i zamjenska Payment.js biblioteka | Naš kod, rute, bazu, zaključavanja i prikaz stanja |
| Mock simulacija u aplikaciji | Ne | Ne | Simulirani uspjeh, odbijanje i otkazivanje; uspjeh zaista upisuje testna prava u povezanu bazu |
| AllSecure sandbox | Da, testni sistem | Isključivo AllSecure testnu karticu | Komunikaciju sa stvarnim testnim trgovcem, eventualnu bankarsku potvrdu i dolazak webhooka |

Sandbox je implementaciono blokiran kada je `NODE_ENV=production`. Postojeći mock u produkciji je zasebna funkcionalnost i ne znači da je bankarska integracija uključena.

**Zeleni automatizovani testovi ne predstavljaju potvrdu da je banka prihvatila prvu transakciju.**

## Osnovni pojmovi

| Pojam | Značenje u ovom projektu |
| --- | --- |
| Narudžbina ili kupovina | Zapis `PortfolioPurchase` sa sadržajem, uslugom, iznosom i statusom |
| Snapshot | Sačuvana kopija sadržaja koji se kupuje; kasnije uređivanje profila ne prepisuje tu kopiju |
| Token kartice | Privremena vrijednost koju Payment.js vraća nakon slanja kartičnih podataka AllSecureu; nije potvrda naplate |
| Tajna pristupa narudžbini | Nasumični niz od 64 heksadecimalna znaka koji daje ograničeni pristup konkretnoj narudžbini |
| Webhook ili callback | Serverska poruka koju AllSecure šalje našem backendu o rezultatu transakcije |
| Redirect | Preusmjeravanje browsera na potvrdu i nazad; sam povratak nije dokaz uspješne naplate |
| Idempotentnost | Ponavljanje iste potvrde ne stvara duplu kupovinu ili duplo dodjeljuje prava |
| Polling | Browser u razmacima pita naš backend koji status već postoji u našoj bazi |
| Reconciliation | Dodatna provjera statusa direktno kod AllSecurea kada nedostaje pouzdana potvrda; još nije implementirana |

Token kartice i tajna pristupa narudžbini su **dvije različite stvari**. Token ide od Payment.js do serverskog poziva naplate. Tajna narudžbine ostaje u HttpOnly kolačiću i služi pristupu kupovini i PDF-u.

## Cijeli tok na jednom mjestu

```mermaid
sequenceDiagram
    actor U as Korisnik
    participant E as Portfolio editor
    participant N as Next.js server
    participant A as NestJS API
    participant DB as PostgreSQL
    participant AS as AllSecure sandbox
    participant R2 as Privatni R2 storage

    U->>E: Plati
    E->>N: Sadržaj ili ID svog projekta
    N->>A: Zahtjev za kreiranje kupovine
    A->>DB: PortfolioPurchase PENDING i DeliveryGrant
    A-->>N: ID i cijena kupovine
    N-->>U: HttpOnly kolačić i detalji kupovine
    U->>N: Otvori stranicu plaćanja
    N->>A: Učitaj kupovinu uz tajnu pristupa
    A-->>U: Podaci narudžbine i dostupni testni režimi
    U->>AS: Kartica kroz Payment.js iframe polja
    AS-->>U: Token kartice
    U->>N: ID kupovine i token
    N->>A: Token i tajna iz HttpOnly kolačića
    A->>DB: Provjera pristupa i rezervacija pokušaja pod zaključavanjem
    A->>AS: Potpisani DEBIT sa iznosom iz baze
    AS-->>A: PENDING, FINISHED, REDIRECT ili greška
    A-->>U: Rezultat pokretanja i eventualna HTTPS adresa
    opt Bankarska potvrda
        U->>AS: Potvrdi transakciju
        AS-->>U: Povratak na stranicu plaćanja
    end
    AS->>A: Potpisani webhook
    A->>DB: Provjeri iznos, valutu i transakciju, evidentiraj PAID ili FAILED
    U->>N: Provjera statusa narudžbine
    N->>A: Status uz tajnu pristupa
    A-->>U: Status iz naše baze
    U->>N: Preuzmi PDF
    N->>A: Provjera pristupa i plaćanja
    A->>R2: Generisanje ili čitanje privatnog PDF-a
    A-->>U: PDF kroz zaštićenu rutu
```

## Mapa fajlova

Putanje u tabelama računaju se od korijena repozitorijuma. Linkovi vode na odgovarajuće lokalne fajlove.

### Frontend i Next.js

| Fajl | Uloga |
| --- | --- |
| [apps/web/app/pretplata/placanje/page.tsx](../../web/app/pretplata/placanje/page.tsx) | Ulazna stranica; čita `proizvod`, `portfolio` i `narudzbina` iz URL-a |
| [apps/web/components/payment-purchase-loader.tsx](../../web/components/payment-purchase-loader.tsx) | Učitava pripremljenu narudžbinu pomoću njenog ID-a i postojećeg kolačića |
| [apps/web/components/payment-workspace.tsx](../../web/components/payment-workspace.tsx) | Glavni prikaz, slajder za Premium, izbor mock/sandbox, `paySandbox()` i `refreshBankStatus()` |
| [apps/web/components/allsecure-card-fields.tsx](../../web/components/allsecure-card-fields.tsx) | Učitava Payment.js, pravi iframe polja i šalje dobijeni token funkciji `onToken` |
| [apps/web/components/payment-workspace.module.css](../../web/components/payment-workspace.module.css) | Izgled stranice i kontejnera kartičnih polja |
| [apps/web/lib/payment-context.ts](../../web/lib/payment-context.ts) | TypeScript ugovor za podatke stranice plaćanja |
| [apps/web/lib/payment-context.server.ts](../../web/lib/payment-context.server.ts) | Serversko učitavanje konteksta za prijavljenog ili neprijavljenog korisnika |
| [apps/web/components/portfolio-guest-checkout.tsx](../../web/components/portfolio-guest-checkout.tsx) | Guest priprema preview i nepromjenjivu narudžbinu |
| [apps/web/components/portfolio-account-purchase.tsx](../../web/components/portfolio-account-purchase.tsx) | Prijavljeni korisnik priprema kupovinu dodatnog izvoza |
| [apps/web/lib/portfolio-guest-transport.ts](../../web/lib/portfolio-guest-transport.ts) | Priprema multipart zahtjeva sa Guest sadržajem i slikama; pravi nasumičnu tajnu |
| [apps/web/app/api/portfolio-commerce/[...operation]/route.ts](../../web/app/api/portfolio-commerce/%5B...operation%5D/route.ts) | Postojeći posrednik za pripremu kupovine, status, PDF i mock; postavlja HttpOnly kolačić |
| [apps/web/app/api/portfolio-commerce/purchases/[id]/allsecure-payment/route.ts](../../web/app/api/portfolio-commerce/purchases/%5Bid%5D/allsecure-payment/route.ts) | Nova ruta koja šalje token i tajnu narudžbine našem backendu |
| [apps/web/lib/env.ts](../../web/lib/env.ts) | Određuje internu adresu našeg API-ja |

### Backend

| Fajl | Uloga |
| --- | --- |
| [apps/api/src/modules/payments/payments.module.ts](../src/modules/payments/payments.module.ts) | Registruje checkout i webhook controllere, servise i guardove |
| [apps/api/src/modules/payments/allsecure-checkout.controller.ts](../src/modules/payments/allsecure-checkout.controller.ts) | Prima ID kupovine, token kartice i tajnu iz zaglavlja |
| [apps/api/src/modules/payments/allsecure-checkout.service.ts](../src/modules/payments/allsecure-checkout.service.ts) | Autorizuje kupovinu, rezerviše pokušaj i sastavlja podatke naplate |
| [apps/api/src/modules/payments/allsecure-gateway.service.ts](../src/modules/payments/allsecure-gateway.service.ts) | Jedino mjesto u ovom toku koje šalje serverski DEBIT zahtjev AllSecureu |
| [apps/api/src/modules/payments/allsecure-signature.ts](../src/modules/payments/allsecure-signature.ts) | Računa SHA-512 hash tijela i HMAC-SHA512 potpis zahtjeva |
| [apps/api/src/modules/payments/allsecure-response.ts](../src/modules/payments/allsecure-response.ts) | Provjerava oblik JSON odgovora procesora i izdvaja dozvoljena polja |
| [apps/api/src/modules/payments/allsecure-webhook.controller.ts](../src/modules/payments/allsecure-webhook.controller.ts) | Prima originalne bajtove webhooka i vraća `OK` nakon obrade |
| [apps/api/src/modules/payments/allsecure-webhook.guard.ts](../src/modules/payments/allsecure-webhook.guard.ts) | Provjerava potpis poruke prije izvršavanja webhook servisa |
| [apps/api/src/modules/payments/allsecure-webhook-signature.ts](../src/modules/payments/allsecure-webhook-signature.ts) | Provjerava vrijeme, Base64 format potpisa i koristi `timingSafeEqual` |
| [apps/api/src/modules/payments/allsecure-webhook-payload.ts](../src/modules/payments/allsecure-webhook-payload.ts) | Provjerava ID, UUID, iznos, valutu i rezultat poruke |
| [apps/api/src/modules/payments/allsecure-webhook.service.ts](../src/modules/payments/allsecure-webhook.service.ts) | Transakciono evidentira potvrdu, provjerava pripadnost i mijenja status kupovine |
| [apps/api/src/modules/portfolio-projects/portfolio-commerce.controller.ts](../src/modules/portfolio-projects/portfolio-commerce.controller.ts) | Priprema kupovina, status, isporuka, admin rute i postojeći `GuestProcessingGuard` |
| [apps/api/src/modules/portfolio-projects/portfolio-commerce.service.ts](../src/modules/portfolio-projects/portfolio-commerce.service.ts) | Snapshot, cijene kupovine, grantovi, `authorizeCheckout()`, status i privatni PDF |
| [apps/api/src/modules/portfolio-projects/portfolio-payment-context.service.ts](../src/modules/portfolio-projects/portfolio-payment-context.service.ts) | Šalje frontendu kontekst, kvotu i informaciju da li je sandbox omogućen |
| [apps/api/src/modules/portfolio-projects/portfolio-payment-context.controller.ts](../src/modules/portfolio-projects/portfolio-payment-context.controller.ts) | Rute za katalog i podatke stranice plaćanja |
| [apps/api/src/modules/portfolio-projects/portfolio-prices.ts](../src/modules/portfolio-projects/portfolio-prices.ts) | Serverski cjenovnik za nove portfolio kupovine i dozvoljeni Premium iznosi |
| [apps/api/src/modules/portfolio-projects/portfolio-guest.service.ts](../src/modules/portfolio-projects/portfolio-guest.service.ts) | Provjera Guest sadržaja i obrada priloženih slika |
| [apps/api/src/config/env.ts](../src/config/env.ts) | Čitanje konfiguracije iz procesa, bez držanja vrijednosti ključeva u kodu |
| [apps/api/src/main.ts](../src/main.ts) | `rawBody: true`, globalna DTO validacija i pokretanje API-ja |
| [apps/api/prisma/schema.prisma](../prisma/schema.prisma) | Definicije tabela kupovine, događaja i grantova |

## Priprema narudžbine prije naplate

### Guest

Guest editor drži nezavršen rad u memoriji otvorene stranice. Browser `File` objekti i objektni URL-ovi služe privremenim slikama. To nije sačuvani `PortfolioProject`.

Klik na `PDF preview` šalje sadržaj serveru radi privremene obrade i vraća PDF sa watermarkom. Taj pregled ne predstavlja kupovinu.

Klik na `Plati` priprema narudžbinu i automatski otvara zajedničku formu plaćanja, bez dodatnog ekrana sa statusom:

1. Frontend napravi `operationKey` i nasumičnu tajnu pristupa.
2. Sadržaj i slike šalju se na `POST /api/portfolio-commerce/guest/purchase`.
3. Next.js proslijedi zahtjev API-ju na `/portfolio-commerce/guest/purchase`.
4. `PortfolioGuestService` provjeri sadržaj, slike i izbor PDF stranica.
5. Slike se normalizuju i u ovom toku predstavljaju kao `data:image/jpeg;base64,...` vrijednosti u snapshotu. Pri ovoj pripremi nema zasebnog uploada tih Guest slika u R2.
6. `PortfolioCommerceService` provjeri da sadržaj može da se generiše u PDF i da je veličina prihvatljiva. Ti probni čisti PDF bajtovi se ne vraćaju kao besplatan finalni izvoz.
7. U bazu se upisuju `PortfolioPurchase` i `PortfolioDeliveryGrant`.
8. Next.js postavlja HttpOnly kolačić i vraća ID kupovine.
9. Editor odmah otvara `/pretplata/placanje?proizvod=portfolio&narudzbina=<id>`. Tu su forma plaćanja i, nakon serverske potvrde, preuzimanje PDF-a. Stari `/portfolio-purchase/<id>` linkovi preusmjeravaju na tu stranicu, uz istu provjeru pristupa kolačićem.

Snapshot i podaci neophodni za kupovinu tada ostaju na serveru. Guest i dalje ne dobija draft koji može uređivati ili ponovo otvoriti kao projekat.

### Prijavljeni Free ili Premium korisnik

Za dodatni plaćeni izvoz koristi se `POST /api/portfolio-commerce/projects/:id/purchase`.

Next.js čita postojeću sesiju, a API preko `ArtistAuthGuard` izvodi identitet prijavljenog naloga. Servis provjerava da projekat pripada tom nalogu i da nema raspoloživo ili već rezervisano pravo izvoza koje prvo treba iskoristiti.

Kupovina dobija snapshot postojećeg projekta. U `PaymentWorkspace.paySandbox()` postoji i priprema te kupovine ako je korisnik došao sa ID-em svog projekta, a još nema ID narudžbine.

### Gdje se određuje cijena

Nove Guest i dodatne portfolio kupovine koriste [portfolio-prices.ts](../src/modules/portfolio-projects/portfolio-prices.ts):

```ts
guestExportCents: 490
extraExportCents: 490
currency: "EUR"
```

`490` znači 4,90 €. Nova kupovina taj iznos upisuje u `PortfolioPurchase.amountCents`. Poziv naplate zatim čita **upisani iznos kupovine**, a ne novu cijenu iz browsera ili trenutni cjenovnik. Starije kupovine zadržavaju ranije sačuvani iznos.

Portfolio i CV kupovina nijesu Premium slajder. Slajder trenutno nudi 8,90 € i cijele iznose 10–30 € za Premium prikaz i postojeći mock tok. Njegov izbor još nije povezan sa bankarskom pretplatom.

## Pristup kupovini bez Guest naloga

Kolačić se zove:

```text
portfolio_delivery_<ID_KUPOVINE>
```

Postavlja ga postojeći Next.js posrednik, uz sljedeće osobine:

| Osobina | Vrijednost ili ponašanje |
| --- | --- |
| `httpOnly` | JavaScript stranice ne može pročitati sadržaj kolačića |
| `sameSite` | `strict` |
| `secure` | Uključen u produkciji |
| `path` | `/api/portfolio-commerce/purchases/<ID_KUPOVINE>` |
| Trajanje | Sedam dana |

Baza čuva hash tajne, vezu sa kupovinom, rok i eventualni opoziv. Hash se trenutno računa postojećom funkcijom `contentHash(secret)`, koja koristi JSON serijalizaciju vrijednosti. Pri provjeri se koristi ista funkcija.

Zbog ograničenog `path` atributa nova AllSecure Next.js ruta mora biti ispod iste putanje kupovine. To je razlog za izbor `/api/portfolio-commerce/purchases/:id/allsecure-payment`.

Sam UUID ne daje pristup. Ako korisnik otvori isti URL u drugom browseru, obriše kolačiće, ili grant istekne ili bude opozvan, pristup se odbija. To još nije sistem automatske isporuke linka e-mailom.

## Otvaranje stranice plaćanja

Primjer putanje za pripremljenu kupovinu:

```text
/pretplata/placanje?proizvod=portfolio&narudzbina=<ID_KUPOVINE>
```

`page.tsx` prepoznaje `narudzbina` i prikazuje `PaymentPurchaseLoader`. Loader poziva:

```text
GET /api/portfolio-commerce/purchases/:id/checkout-context
```

Next.js dodaje tajnu iz kolačića. Backend provjerava grant i vraća podatke kupovine, iznos, opis dokumenta i, ako postoji, nalog i kvotu vlasnika.

Sandbox izbor se prikazuje samo kada frontend nije produkcioni build, API katalog ima `allsecureSandboxEnabled=true`, a proizvod je `portfolio`. CV se u ovom prikazu vodi kroz portfolio putanju; backend kupovinu razlikuje preko `product=CV`.

Ako su mock i sandbox dostupni, početni izbor je mock. Za bankarski sandbox test moraš izričito kliknuti `AllSecure sandbox`.

## Payment.js i tokenizacija

`AllSecureCardFields` trenutno učitava sandbox biblioteku:

```text
https://asxgw.paymentsandbox.cloud/js/integrated/payment.1.3.min.js
```

API origin na backendu dolazi iz konfiguracije. Adresa ove frontend biblioteke je trenutno izričito sandbox adresa u komponenti, jer produkcioni tok još nije uključen. Prije produkcije treba usaglasiti i izvor biblioteke i produkcionu konfiguraciju.

Komponenta čita **javni** integration key iz `NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY`. Ovaj ključ je namijenjen browseru i nije isto što i tajni API ključ ili shared secret.

`payment.init()` pravi odvojena iframe polja za broj kartice i CVV. Naš React drži ime na kartici, mjesec i godinu isteka. Naš kod ne čita PAN ili CVV.

Klik na `Plati testnom karticom`:

1. Provjerava spremnost iframe polja i lokalni unos imena i isteka.
2. Blokira dvostruki klik dok traje postupak.
3. Poziva `payment.tokenize(...)`.
4. Čeka token, uz ograničenje čekanja od 30 sekundi.
5. Poziva `PaymentWorkspace.paySandbox(token)`.

Token ostaje u trenutnom pozivu. Ne upisuje se u bazu, localStorage, sessionStorage, URL ili aplikacione logove. Uspješna tokenizacija sama ne mijenja kupovinu u `PAID`.

## Next.js ruta koja prosljeđuje token

Browser šalje:

```http
POST /api/portfolio-commerce/purchases/<ID_KUPOVINE>/allsecure-payment
Content-Type: application/json

{"transactionToken":"<PRIVREMENI_TOKEN_IZ_PAYMENT_JS>"}
```

U tijelu nema iznosa, valute, `artistId`, `ownerId` ili kartičnih podataka.

Nova Next.js ruta provjerava oblik ID-a, podudaranje `Origin` zaglavlja sa našom stranicom, JSON content type, prisustvo kolačića i maksimalnu veličinu tijela od 8192 bajta. Tijelo čita u ograničenim djelovima.

Zatim poziva naš backend:

```http
POST /payments/allsecure/purchases/<ID_KUPOVINE>/debit
Content-Type: application/json
X-Portfolio-Delivery: <TAJNA_IZ_HTTPONLY_KOLACICA>

{"transactionToken":"<PRIVREMENI_TOKEN_IZ_PAYMENT_JS>"}
```

Posrednik čeka najviše 30 sekundi. Frontend čeka svoj zahtjev najviše 35 sekundi. Ako odgovor nije pouzdano primljen, poruka korisniku traži provjeru statusa prije novog pokušaja.

## Backend priprema i šalje naplatu

### Controller i validacija

`AllSecureCheckoutController` registruje `POST /payments/allsecure/purchases/:id/debit`.

`ParseUUIDPipe` provjerava ID. DTO dozvoljava samo neprazan token bez razmaka, dužine do 4096 znakova. Globalni `ValidationPipe` odbija dodatna nedozvoljena polja.

Ruta koristi postojeći `GuestProcessingGuard`: ograničenje je po API procesu, najviše dva aktivna zahtjeva i deset zahtjeva po IP adresi u minuti. Ovo nije distribuirani limiter za više servera.

Checkout ne koristi webhook guard. Pristup kupovini provjerava se tajnom narudžbine. Webhook guard služi provjeri potpisanih poruka koje dolaze od AllSecurea.

### Rezervacija prije mrežnog poziva

`AllSecureCheckoutService.start()` prvo provjerava sandbox konfiguraciju i callback adresu, a zatim pristup kupovini.

Unutar PostgreSQL transakcije:

1. Zaključava red kupovine sa `SELECT ... FOR UPDATE`.
2. Ponovo provjerava grant putem `authorizeCheckout(..., tx)`.
3. Dozvoljava samo `PENDING` kupovine proizvoda `PORTFOLIO` ili `CV`, valutu `EUR`, pozitivan iznos i odgovarajući početni provider.
4. Odbija već povezanu platnu transakciju ili postojeći događaj `checkout:<id>`.
5. Postavlja `provider=allsecure` i `providerOrderRef=<id kupovine>`.
6. Upisuje događaj `RECEIVED` u `PortfolioPaymentEvent`, sa ključem `checkout:<id>` koji označava rezervisan pokušaj naplate.
7. Završava transakciju.

Mrežni poziv banci kreće tek poslije ovog upisa. Zaključavanje baze se ne drži dok se čeka AllSecure.

Ovo trenutno znači **jedan pokušaj AllSecure naplate po narudžbini**. Ako mreža prekine vezu, rezervacija ostaje. Ne postoji automatsko brisanje pokušaja ili bezuslovno ponovno slanje.

### Tačno mjesto poziva AllSecureu

Poziv radi `AllSecureGatewayService.debit()`:

```text
POST https://asxgw.paymentsandbox.cloud/api/v3/transaction/<API_KEY>/debit
```

Checkout servis iz baze sastavlja:

```json
{
  "merchantTransactionId": "<ID_KUPOVINE>",
  "amount": "4.90",
  "currency": "EUR",
  "transactionToken": "<TOKEN_IZ_PAYMENT_JS>",
  "callbackUrl": "https://<AKTUELNI_TUNEL>/payments/allsecure/webhook",
  "successUrl": "http://localhost:3000/pretplata/placanje?proizvod=portfolio&narudzbina=<ID_KUPOVINE>",
  "cancelUrl": "<ISTA_POVRATNA_ADRESA>",
  "errorUrl": "<ISTA_POVRATNA_ADRESA>",
  "transactionIndicator": "SINGLE",
  "withRegister": false,
  "description": "ArtBoard portfolio"
}
```

Iznos je primjer nove kupovine; stvarni zahtjev koristi iznos konkretnog reda. Za CV opis je `ArtBoard CV`. Ako kupovina ima `buyerEmail`, dodaje se `customer.email`.

`SINGLE` i `withRegister=false` znače da ovaj tok ne priprema karticu za našu buduću mjesečnu pretplatu.

### Autentifikacija zahtjeva

Gateway koristi Basic Auth sa API korisničkim imenom i lozinkom, kao i `X-Signature`.

`allsecure-signature.ts`:

1. Izračuna SHA-512 hash tačnih bajtova JSON tijela.
2. Sastavi HTTP metod, hash, Content-Type, datum i putanju zahtjeva, odvojene znakom novog reda.
3. Izračuna HMAC-SHA512 pomoću shared secreta i rezultat pretvori u Base64.

JSON se serijalizuje jednom. Potpis se računa nad istim tijelom koje se šalje. Putanja potpisa sadrži API ključ, pa kompletne izlazne URL-ove i zaglavlja ne treba kopirati u javne logove ili screenshotove.

Gateway čeka odgovor najviše 20 sekundi i ne slijedi HTTP preusmjeravanje serverskog poziva. Browseru se zasebno vraća provjerena adresa iz JSON odgovora ako je potrebna korisnička potvrda.

## Obrada odgovora i bankarske potvrde

| Odgovor | Trenutno ponašanje |
| --- | --- |
| `PENDING` | Prikazuje se čekanje provjerenog webhooka |
| `FINISHED` | I dalje se čeka provjeren webhook; sam ovaj odgovor ne postavlja našu kupovinu na `PAID` |
| `REDIRECT` uz `success=true` | Provjerava se puna HTTPS adresa bez korisničkog imena i lozinke; browser se preusmjerava |
| `ERROR` ili `success=false` | Prikazuje se odbijanje zahtjeva; za konačno stanje koristi se naša serverska evidencija |
| `HTML` ili nepoznat tip | Ne izvršava se vraćeni HTML; prikazuje se potreba za dodatnom obradom i provjerom statusa |
| Timeout, neispravan odgovor ili HTTP greška procesora | Vraća se neizvjestan rezultat, a rezervacija pokušaja ostaje |

Ako odgovor sadrži UUID transakcije, servis ga veže za kupovinu pod novim zaključavanjem. Ako je webhook već stigao i upisao isti UUID, to je dozvoljeno. Drugi UUID se ne prepisuje preko postojećeg.

Događaj pokretanja ostaje `RECEIVED` za uspješan sinhroni odgovor ili dobija `REJECTED` za negativan odgovor. To su vrijednosti dozvoljene postojećim SQL ograničenjem; nijedna ne znači da je kupovina plaćena. Za status plaćanja koristi se kupovina i zaseban provjeren webhook događaj.

Sve tri povratne adrese vode na istu stranicu narudžbine. Stranica učitava stanje iz baze; URL ne određuje uspjeh, odbijanje ili otkazivanje. Zatvaranje bankarske stranice takođe ne dokazuje da naplata nije izvršena.

## Webhook i potvrda plaćanja

AllSecure šalje:

```text
POST /payments/allsecure/webhook
```

### Provjera poruke

`main.ts` uključuje `rawBody: true`, jer je za potpis potreban originalni niz bajtova, a ne ponovo serijalizovan JSON.

`AllSecureWebhookGuard` zahtijeva:

- Uključen sandbox režim i postojeći shared secret.
- Originalno tijelo poruke, `Content-Type`, `X-Signature` i datum.
- `X-Date`, ako postoji; inače standardno `Date` zaglavlje.
- Datum u rasponu od 60 sekundi od vremena servera.
- Ispravan Base64 potpis dužine 64 dekodirana bajta.
- Podudaranje potpisa izračunatog nad metodom, stvarnom putanjom, tijelom i zaglavljima.

Server treba da ima tačno sistemsko vrijeme. Tunel i proxy moraju sačuvati putanju, originalne bajtove i potpisna zaglavlja. Kod trenutno ne prihvata nepotpisane callback poruke kao alternativu.

### Provjera poslovnih podataka

Parser provjerava `result`, `merchantTransactionId`, `uuid`, `transactionType`, iznos i `EUR` valutu. Iznos pretvara u cente bez računanja sa decimalnim floating-point vrijednostima; dodatna treća decimala je dozvoljena samo ako je nula.

Servis trenutno obrađuje samo `DEBIT`. Odbija refund i druge vrste transakcija, kao i posebne poruke o promjeni network tokena koje ne predstavljaju potvrdu kupovine.

Pod zaključavanjem reda provjerava da:

- Kupovina ima provider `allsecure` i odgovarajući `providerOrderRef`.
- Iznos i valuta odgovaraju sačuvanoj kupovini.
- UUID odgovara već vezanoj transakciji, ako postoji.
- Proizvod i trenutno stanje podržavaju ovu obradu.
- Ista poslovna potvrda nije već obrađena.

Hash kombinacije identifikatora, vrste, rezultata, iznosa i valute služi kao ključ protiv dupliranja. Hash originalnog tijela ostaje u događaju; kompletna kartična ili webhook poruka se ne upisuje kao sirovi JSON događaj.

| Webhook rezultat | Promjena naše kupovine |
| --- | --- |
| `OK` | `PAID`, uz `paidAt` |
| `ERROR` | `FAILED`, osim ako je kupovina već `PAID` |
| `PENDING` | Ne otključava kupovinu; postojeći status ostaje |
| Ponovljena ista potvrda | Bez novog poslovnog događaja ili ponovnog dodjeljivanja prava |
| Kasni `ERROR` poslije `PAID` | Ne poništava raniju potvrđenu uplatu |
| Kasni `OK` poslije `FAILED` | Može potvrditi kupovinu kao `PAID` |

Controller vraća HTTP 200 i tekst `OK` tek nakon uspješne obrade. Ako potpis, podaci ili upis nijesu ispravni, ne vraća lažni `OK`.

Webhook servis već ima granu za `GENERATOR_PACK` i postojeći idempotentni upis kredita. **Novi checkout servis ipak ne prihvata Generator kupovinu**, pa ta grana sama ne znači da je bankarska kupovina Generatora završena.

## Status u browseru i isporuka PDF-a

Poslije pokretanja naplate backend vraća `allsecureStarted=true` uz podatke narudžbine. Browser zato i nakon ponovnog učitavanja zna da ne treba nuditi novi pokušaj ili prelazak na mock.

`PaymentWorkspace` automatski provjerava status kroz našu Next.js rutu. Prva provjera je zakazana poslije oko jedne sekunde, zatim se provjere razdvajaju sa dvije sekunde. Najviše ih je 60 u jednom ciklusu efekta; trajanje zavisi i od odgovora mreže i promjene stanja.

```text
GET /api/portfolio-commerce/purchases/:id
```

Provjera staje na `PAID`, `FAILED` ili `CANCELED`, ili nakon ograničenog broja pokušaja. Dugme `Provjeri status` omogućava novu provjeru **naše baze**. Još ne zove AllSecure Status API i ne može samo razriješiti transakciju čiji webhook nije stigao.

Na `PAID` se prikazuje `Preuzmi PDF`:

```text
GET /api/portfolio-commerce/purchases/:id/pdf
```

Backend provjerava grant, rok, opoziv, status `PAID` i broj preuzimanja. Postojeći podrazumijevani grant dozvoljava pet preuzimanja.

PDF se generiše ili čita kroz postojeći `getOrCreatePurchasePdf()` i privatni R2 storage. Potvrda naplate sama ne mora odmah napraviti PDF fajl; generisanje ili čitanje se izvršava pri zahtjevu za isporuku. Za nalog i projekat postojeći commerce servis evidentira i PDF verziju i plaćeni izvoz.

Ako privatni storage nije ispravno podešen ili je dostignut limit fajla, uplata može biti potvrđena, a isporuka može prijaviti grešku. To treba rješavati kao problem isporuke, bez nove naplate.

Administrator koristi postojeće stranice `/admin/portfolio-purchases` i `/admin/portfolio-purchases/:id`. Odgovarajuće API rute su pod `AdminAuthGuard`; pregled kupovine i opoziv grantova nijesu javne operacije.

Automatsko slanje računa ili linka e-mailom još nije završeno. Tekst na postojećoj stranici o slanju e-maila ne treba uzeti kao dokaz da ta automatizacija već radi.

## Šta se upisuje u bazu

### PortfolioPurchase

| Polje | Svrha |
| --- | --- |
| `id` | Naš ID kupovine; u ovom toku isti je `merchantTransactionId` |
| `product` | `PORTFOLIO` ili `CV` za novi sandbox checkout |
| `status` | `PENDING`, `PAID` ili `FAILED` prema obradi |
| `amountCents`, `currency` | Serverski sačuvana cijena; to je izvor iznosa naplate |
| `snapshot`, `snapshotHash` | Sadržaj koji se kupuje i hash tog sadržaja |
| `artistAccountId`, `portfolioId` | Veza sa nalogom i projektom kada postoje |
| `buyerEmail` | Kontakt sa pripremljene kupovine |
| `provider` | Prije naplate `allsecure-pending`, nakon rezervacije `allsecure`; mock je zaseban provider |
| `providerOrderRef` | Referenca kojom povezujemo webhook sa kupovinom |
| `providerPaymentRef` | AllSecure UUID transakcije |
| `paidAt` | Vrijeme potvrde plaćanja u našoj evidenciji |

### PortfolioPaymentEvent

Čuva pokušaj pokretanja i provjerene poslovne potvrde. Važna polja su `purchaseId`, `provider`, `deduplicationKey`, `payloadHash`, `status` i `verifiedAt`.

`RECEIVED` uz ključ `checkout:<id>` znači rezervisan pokušaj prije izlaznog poziva; nije dokaz da je AllSecure već primio zahtjev. Ako se proces ugasi između upisa i HTTP poziva, za bezbjedan nastavak potrebna je provjera stanja, a ne automatska pretpostavka da uplata postoji ili ne postoji. Negativan sinhroni odgovor mijenja ovaj događaj u `REJECTED` i ne omogućava automatsko ponavljanje naplate.

`VERIFIED` označava provjeren webhook događaj. Treba pogledati i status same kupovine: provjereno obavještenje može sadržati `PENDING` ili `ERROR`.

### PortfolioDeliveryGrant

Čuva hash tajne, `purchaseId`, `expiresAt`, `revokedAt`, `maximumDownloads` i `downloads`. To je ograničeni pristup kupovini i PDF-u, bez prava uređivanja portfolija.

## Konfiguracija i kredencijali

### Privatni serverski fajl

Lokacija koja je dogovorena za lokalne tajne:

```text
C:\Users\djuro\.artboard-secrets\allsecure.env
```

Fajl je van repozitorijuma. Stvarne vrijednosti se ne unose u ovaj dokument, chat, screenshot ili Git.

Potrebna imena promjenljivih:

```dotenv
ALLSECURE_SANDBOX_ENABLED=true
ALLSECURE_API_ORIGIN=https://asxgw.paymentsandbox.cloud
ALLSECURE_API_USERNAME=<TESTNO_API_KORISNICKO_IME>
ALLSECURE_API_PASSWORD=<TESTNA_API_LOZINKA>
ALLSECURE_API_KEY=<TESTNI_API_KLJUC>
ALLSECURE_SHARED_SECRET=<TESTNI_SHARED_SECRET>
ALLSECURE_CALLBACK_URL=https://<AKTUELNI_QUICK_TUNNEL_HOST>/payments/allsecure/webhook
SITE_BASE_URL=http://localhost:3000
```

`SITE_BASE_URL` je adresa našeg frontenda za povratak iz bankarskog toka. Nije adresa AllSecure servera.

`ALLSECURE_CALLBACK_URL` je javna HTTPS adresa našeg webhooka. Mora sadržati tačnu putanju `/payments/allsecure/webhook`, bez query parametara ili fragmenta. Quick Tunnel može dobiti novu adresu pri svakom pokretanju.

### Javni ključ za frontend

U `apps/web/.env.local` treba da postoji:

```dotenv
NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=<JAVNI_TESTNI_INTEGRATION_KLJUC>
```

Samo ovaj javni integration key smije imati `NEXT_PUBLIC_` prefiks. API lozinka, API ključ i shared secret ostaju na backendu.

`apps/web/lib/env.ts` određuje adresu našeg API-ja, podrazumijevano `http://localhost:4000`. Interni API URL i AllSecure API origin su različite adrese.

### Restart nakon promjene konfiguracije

Promjena vrijednosti u privatnom `allsecure.env` fajlu zahtijeva potpuno zaustavljanje i ponovno pokretanje spoljnog `dotenv` procesa. Samo automatsko ponovno pokretanje `ts-node-dev` djeteta može naslijediti stare vrijednosti.

Backend pokreći iz korijena projekta ovom komandom:

```powershell
node node_modules/dotenv-cli/cli.js --no-expand -e "C:/Users/djuro/.artboard-secrets/allsecure.env" -- npm run start:dev --workspace @artboard/api
```

`--no-expand` sprečava da znak `$` u kredencijalima bude protumačen kao referenca na drugu promjenljivu. Ako je isto ime promjenljive već postavljeno u terminalu, postojeća vrijednost procesa može imati prednost; koristi terminal bez zastarjelih AllSecure override vrijednosti.

Frontend pokreni u drugom terminalu:

```powershell
npm run dev:web
```

Za ovaj sandbox UI koristi razvojni režim. Produkcioni `next build` i `next start` namjerno ne prikazuju novu sandbox formu.

## Lokalni webhook preko ograničenog tunela

Lokalni backend na portu 4000 banka ne može direktno pozvati. Za test koristimo javni Cloudflare Quick Tunnel, ali **samo preko ograničenog lokalnog webhook proxyja**:

```text
AllSecure
  -> javni HTTPS Quick Tunnel
  -> 127.0.0.1:4010, samo POST /payments/allsecure/webhook
  -> 127.0.0.1:4000/payments/allsecure/webhook
```

Tunel usmjeri na port **4010**. Port 4000 sadrži i druge API rute; nije cilj ovog testnog javnog pristupa.

Proxy je sada skripta [scripts/allsecure-webhook-proxy.cjs](../../../scripts/allsecure-webhook-proxy.cjs). Ne čita kredencijale i ne upisuje fajlove. U VS Code terminalu, iz korijena projekta, pokreni sljedeće komande. Očekivana poruka je `Webhook proxy je pokrenut: http://127.0.0.1:4010`. Za gašenje koristi `Ctrl+C`. Proxy može raditi prije backenda; dok backend nije pokrenut, proslijeđeni webhook zahtjev vraća 502.

```powershell
cd "C:\Users\djuro\OneDrive\Desktop\ArtBoardPlatforma"
npm run dev:webhook-proxy
```

Ostavi taj terminal otvoren. U sljedećem terminalu pokreni već instalirani `cloudflared`:

```powershell
& 'C:\Program Files (x86)\cloudflared\cloudflared.exe' tunnel --url http://127.0.0.1:4010
```

Sačekaj da ispiše javnu `https://...trycloudflare.com` adresu. Tu novu adresu koristi u `ALLSECURE_CALLBACK_URL`, uz `/payments/allsecure/webhook`, i zatim pokreni ili potpuno restartuj backend sa privatnim env fajlom.

Za provjeru dostupnosti bez naplate možeš poslati nepotpisani test na aktuelnu javnu adresu:

```powershell
curl.exe -i -X POST "https://<AKTUELNI_HOST>/payments/allsecure/webhook" -H "Content-Type: application/json" --data "{}"
```

Očekivanje je HTTP **401**, jer nema važećeg potpisa. To potvrđuje dolazak do zaštićene rute, a ne uspjeh plaćanja. Ako dobiješ 502, provjeri backend; ako dobiješ 503, provjeri sandbox konfiguraciju; javna druga ruta treba da vrati 404.

## Koraci za prvi AllSecure sandbox test

1. Otvori projekat i sačuvaj sve izmjene.
2. Pokreni Docker Desktop i postojeću lokalnu bazu projekta. Ako je koristiš pod ranijim imenom kontejnera, komanda je `docker start artboardplatforma-postgres-1`. Ovo nije komanda za migraciju ili brisanje.
3. U svom editoru provjeri privatni `allsecure.env` i javni frontend integration key. Ne šalji njihove stvarne vrijednosti u chat.
4. U posebnom terminalu iz korijena projekta pokreni `npm run dev:webhook-proxy`. To pokreće webhook proxy na 4010; ostavi terminal otvoren.
5. Pokreni Cloudflare tunel prema 4010 i preuzmi novu javnu adresu.
6. U privatni env fajl postavi aktuelni `ALLSECURE_CALLBACK_URL` i lokalni `SITE_BASE_URL=http://localhost:3000`.
7. Pokreni backend navedenom `dotenv --no-expand` komandom. Ako je ranije radio, potpuno ga zaustavi i ponovo pokreni.
8. Pokreni frontend komandom `npm run dev:web`.
9. Za najjednostavniji prvi test koristi Guest portfolio u novom privatnom prozoru browsera, na `http://localhost:3000/portfolio-builder/new`.
10. Unesi testno ime, e-mail i najmanji dozvoljeni sadržaj dokumenta. Koristi testne slike. Za prvu provjeru nije potreban veliki portfolio.
11. U koraku Izvoz klikni `Plati`. Nakon pripreme narudžbine automatski se otvara forma plaćanja. Sam prelazak na formu ne pokreće AllSecure naplatu.
12. Ostani u istom prozoru browsera, jer se pristup narudžbini nalazi u njegovom HttpOnly kolačiću.
13. Na stranici plaćanja izaberi **AllSecure sandbox**, a ne mock simulaciju.
14. Prihvati uslove, unesi testnu karticu koju je AllSecure odobrio za tvoj sandbox nalog i klikni `Plati testnom karticom` jednom.
15. Ako dobiješ bankarsku potvrdu, završi testni postupak i sačekaj povratak.
16. Provjeri da naša narudžbina postane `PAID`, da postoji AllSecure UUID i provjeren webhook događaj, a zatim pokušaj preuzimanje PDF-a.
17. Istu transakciju provjeri u AllSecure sandbox portalu. Zabilježi samo ID kupovine, vrijeme, HTTP status, tip odgovora i konačni rezultat. Nemoj kopirati token, tajne ili kompletna auth zaglavlja.

Za provjeru prve testne uplate ne koristi Premium slajder. On još nema bankarski checkout. Takođe ne koristi staru mock-plaćenu ili već pokrenutu AllSecure narudžbinu za novi pokušaj.

U AllSecure testnom nalogu treba da budu usaglašeni javni integration key, API kredencijali i merchant/connector podešavanja. Treba potvrditi da taj konektor podržava izabrani Transaction API V3, potpisane callback poruke i planirani 3D Secure tok. Samo uspješno dobijen Payment.js token još ne potvrđuje te postavke.

## Kako čitati grešku

| Simptom | Prvo mjesto provjere |
| --- | --- |
| Sandbox izbor nije prikazan | Da li je proizvod portfolio; frontend mora biti dev; API mora biti restartovan sa `ALLSECURE_SANDBOX_ENABLED=true` |
| Nedostaje javni integration ključ | `apps/web/.env.local`, tačno ime promjenljive i restart frontenda |
| Iframe polja se ne učitavaju | Browser Network zahtjev za Payment.js, blokiranje spoljne biblioteke i javni testni ključ |
| Tokenizacija uspije, ali naplata ne krene | Nova Next.js POST ruta, zatim API checkout ruta; to su odvojeni koraci |
| HTTP 403 iz Next.js POST rute | `Origin` mora odgovarati adresi stranice; koristi isti hostname, npr. dosljedno `localhost` |
| HTTP 404 za narudžbinu | Isti browser, ispravan ID, postojeći HttpOnly kolačić, grant nije istekao ili opozvan |
| HTTP 400 | DTO, token ili webhook podaci nijesu prihvatljivi |
| HTTP 409 pri naplati | Narudžbina je već pokrenuta, plaćena, drugog proizvoda/procesora ili više nije podobna |
| HTTP 503 prije naplate | Sandbox nije uključen, nedostaje konfiguracija ili callback nije prihvatljiva HTTPS adresa |
| HTTP 503 poslije slanja | Gateway odgovor nije pouzdano primljen ili je neispravan; ne ponavljaj uplatu naslijepo |
| AllSecure traži dodatnu potvrdu | Obradi `REDIRECT`; trenutni kod ne izvršava proizvoljan `HTML` odgovor |
| Bankarski portal pokazuje uspjeh, a naš status ostaje PENDING | Javni callback URL, tunel, proxy, potpis, sistemsko vrijeme i API webhook log |
| Webhook vraća 401 | Potpis, shared secret, datum, tačni bajtovi, Content-Type ili putanja se ne podudaraju |
| Webhook vraća 409 | Iznos, valuta, UUID ili kupovina ne odgovaraju našoj evidenciji |
| PAID, ali PDF nije dostupan | Grant i broj preuzimanja, privatni R2, ograničenje veličine i PDF generator; ne naplaćivati ponovo |

Gateway trenutno pretvara neuspješan HTTP odgovor procesora ili neispravan JSON u generičku 503 poruku. To ograničava detaljnu dijagnostiku prve bankarske greške. Za dodatnu dijagnostiku treba izdvajati bezbjedne kodove/status, bez ispisivanja kredencijala, tokena ili kompletnog zahtjeva.

Ako je naplata poslana, a odgovor neizvjestan, prvo provjeri AllSecure portal i postojeću narudžbinu. Nemoj ručno mijenjati `PAID`, brisati `checkout:<id>` događaj ili praviti drugu naplatu dok rezultat prethodne nije razjašnjen.

## Šta je potvrđeno testovima

Rezultati iz implementacije od 1. decembra 2026:

| Provjera | Rezultat i granica |
| --- | --- |
| Novi API testovi | 17/17 prolazi uz stvarni PostgreSQL u zasebnom testnom kontejneru; AllSecure HTTP odgovori su zamijenjeni testnim odgovorima |
| Paralelni pokušaji | Stvarni row lock; dva istovremena HTTP zahtjeva daju jedan DEBIT poziv |
| Rollback | Greška upisa događaja poništava rezervaciju prije mrežnog poziva |
| Opoziv pristupa tokom obrade | Grant se ponovo provjerava nakon zaključavanja |
| Webhook | Provjeren potpis, duplikati, paralelne potvrde, pogrešan iznos/valuta/UUID i redosljed odgovora |
| Browser test | Devet provjera, stvarna Next.js ruta, zamjenska Payment.js biblioteka i lokalni testni API |
| Mobilni prikaz | U izolovanom testu nema horizontalnog prelivanja |
| TypeScript | API i web prolaze |
| Build | API i Next.js produkcioni build prolaze; uspješan produkcioni build ne uključuje sandbox UI |
| Stariji test autorizacije | 24/26; dva ista pada postoje i sa prethodnim commerce/context servisima, zbog nepotpunih fixture podataka kolekcija |
| Prva stvarna sandbox transakcija | Još nije izvršena i potvrđena |

Testni fajlovi:

- [apps/api/test/allsecure-checkout.api.test.cjs](../test/allsecure-checkout.api.test.cjs)
- [apps/web/test/allsecure-checkout.browser.cjs](../../web/test/allsecure-checkout.browser.cjs)

API test zahtijeva `ARTBOARD_ALLSECURE_TEST_DATABASE_URL` koji pokazuje na zasebnu localhost bazu nazvanu `artboard_allsecure_test`. Test pravi svoje tabele samo u toj bazi. Ne usmjeravati ga na radnu ili produkcionu bazu.

Browser test se pokreće komandom `node apps/web/test/allsecure-checkout.browser.cjs`. Pravi izolovani harness u `.tmp/allsecure-browser`, koristi port 3135, lažnu biblioteku i lažni lokalni API. Screenshotovi iz tog foldera prikazuju testni sadržaj.

## Šta još treba implementirati

| Oblast | Preostali posao |
| --- | --- |
| Prvi sandbox rezultat | Potvrditi konektor i stvarnu uplatu kroz merchant nalog, webhook i privatni PDF |
| Status API | Serverska provjera procesora kada webhook nedostaje ili je rezultat neizvjestan |
| Ponovni pokušaji | Model i pravila novih pokušaja nakon potvrđenog neuspjeha; ne oslobađati neizvjesne naplate automatski |
| Generator | Autorizovan bankarski checkout za `GENERATOR_PACK`; postojeća kupovina kredita nema isti Guest delivery grant tok |
| Premium prva uplata | Serverska evidencija izabranog dozvoljenog iznosa, kupovina i aktivacija nakon potvrde |
| Premium obnova | Dogovoreni card-on-file/recurring tok, saglasnost, čuvanje odgovarajuće reference i mjesečna obrada |
| Promjena iznosa i otkazivanje | Usklađivanje bankarske i naše pretplatničke evidencije |
| Refund i chargeback | Posebna obrada; trenutni DEBIT webhook ih ne obrađuje |
| Dodatni gateway odgovori | Bezbjedna podrška za `HTML` ako je zatraži konkretni konektor |
| E-mail isporuka | Stvarno slanje računa/linka i dogovor kako se obnavlja ograničeni pristup |
| Produkcija | Posebno uključivanje, produkcioni kredencijali/origin/biblioteka, stalna HTTPS callback adresa i testiranje |
| Konačni izgled forme | Uskladiti sa finalnim dizajnom; kartična polja ostaju AllSecure iframeovi |

## Zvanična uputstva

- [AllSecure Transaction API V3](https://asxgw.com/documentation/apiv3)
- [AllSecure Payment.js integracija](https://asxgw.com/documentation/gateway#payment-js-javascript-integration)
- [AllSecure proces integracije i usklađivanja](https://help.allsecure.xyz/sr-latn-rs/1-opste-teme/105-proces-integracije-i-uskladivanja-sa-standardima)

Ovaj fajl opisuje trenutno ponašanje koda. Promjene bankarskog konektora ili uključivanje produkcije treba uskladiti sa odgovarajućim zvaničnim uputstvima i ažurirati ovaj vodič.
