> Premium prva uplata i mjesečna obnova: [premium-recurring-payments.md](premium-recurring-payments.md). Migracija zajedničke testne baze je primijenjena 2. decembra 2026. Stvarni AllSecure sandbox INITIAL i RECURRING od po 8,90 EUR uspješno su potvrđeni potpisanim javnim webhookom, uz mail potvrde. Lokalni job ostaje zakazan za 18:30; cloud job nije aktiviran po odluci korisnika. Ranije bilješke o toku ispod treba čitati uz ovu dopunu.

# AllSecure plaćanje u ArtBoard projektu

## Dopuna 8. decembra 2026: ponovni pokušaj nakon odbijanja

Na stranici plaćanja Portfolio/CV, Generator i Premium imaju dugme **Pokušaj ponovo** nakon neuspjele naplate. Klik samo priprema novi unos kartice; naplata zahtijeva novu korisnikovu potvrdu. `PENDING` ili nepoznat ishod ne dozvoljavaju novi pokušaj, a `PAID` nudi postojeću isporuku.

Za Portfolio/CV i Generator nova kupovina zadržava isti serverski iznos, valutu, vlasnika, email i zamrznuti sadržaj. Stara kupovina i bankarski događaji ostaju netaknuti. Veza je postojeći `PortfolioPaymentEvent`, sa providerom `artboard-retry` i jedinstvenim ključem `retry:<prethodni-id>`; nova tabela ili migracija nijesu potrebne. Zaključavanje prethodne kupovine obezbjeđuje da ponovljeni/paralelni klikovi vrate istog nasljednika.

| Browser ruta | API ruta | Pristup |
| --- | --- | --- |
| `POST /api/portfolio-commerce/purchases/:id/retry` | `POST /payments/allsecure/purchases/:id/retry` | Važeći HttpOnly delivery cookie |
| `POST /api/artist/promotions/purchases/:id/retry` | `POST /payments/allsecure/generator/purchases/:id/retry` | Provjerena sesija i vlasništvo |

Obje rute prihvataju samo prazno JSON tijelo. API zahtijeva `FAILED`, bez `paidAt`, sa provjerenim AllSecure webhook događajem. Odgovor gatewaya ili tvrdnja browsera nijesu dovoljni. Next posrednik provjerava origin; novu tajnu isporuke postavlja samo u cookie ograničen na novu kupovinu i ne vraća je u browser JSON. Server zadržava prvobitni rok važenja pristupa. Prije novog DEBIT zahtjeva API provjerava i prethodne kupovine: naknadno potvrđena stara uplata blokira novu naplatu.

Premium koristi postojeće billing intents i pokušaje: dugme uklanja završeni pokušaj iz prikaza, zadržava iznos i traži novi unos kartice i saglasnost. Postojeće serverske provjere vlasništva i neriješenih pokušaja ostaju obavezne. Dozvoljen je i novi pokušaj nakon potvrđeno otkazanog Premium pokušaja.

Lijevi sažetak zajedničke stranice je sticky od širine 1024 px za sve proizvode i statuse. Visoki sažeci mogu prvo da se pomjere dok im dno ne postane vidljivo; na telefonu ostaje normalan raspored. Loader pri prelasku iz Portfolio Buildera ostaje prisutan do završetka navigacije.

Provjere ove dopune: **57/57 API testova** sa izolovanim PostgreSQL-om i zamjenskim gateway/mail servisima, **32 checkout browser provjere**, **17 navigacionih provjera**, **24 provjere rasporeda** kroz šest varijanti stranice na računaru i telefonu; API i web TypeScript prolaze. Nema stvarne naplate, slanja maila ili izmjene zajedničke testne baze u ovim provjerama. Ovi rezultati ne potvrđuju deploy javnog Vercel/Railway okruženja.

Stanje implementacije: 4. decembar 2026.

Ovaj vodič objašnjava kako su povezani stranica plaćanja, Payment.js, Next.js posrednik, NestJS backend, baza, AllSecure webhook i isporuka PDF-a. Na kraju su koraci za prvi test i postupak traženja greške.

Povezan je **sandbox tok za portfolio, zaseban CV i dopunu Generatora (10 objava za 4,90 €)**. Premium prva bankarska uplata i mjesečna obnova sada su implementirane; migracija je primijenjena, a postojeći eksplicitni sandbox switch omogućava i Premium osim ako je `PREMIUM_RECURRING_ENABLED=false`. Mock simulacija je uklonjena iz checkouta i blokirana na Next.js i API rutama. Stara env zastavica je ne može ponovo aktivirati. Istorijske narudžbine i ranije dodijeljena prava se ne brišu. QR vizit karta koristi postojeće Free/Premium pravo: nema zasebnog jednokratnog proizvoda niti novouvedene cijene.

### Dopuna Generatora — dodato 2. decembra 2026.

Korisnik iz Generatora otvara `/pretplata/placanje?proizvod=generator`. Forma neposredno koristi **AllSecure sandbox** za test karticom, bez izbora simulatora. Od 11. decembra 2026. priprema kupovine počinje klikom na **Nastavi na unos kartice**, nakon prihvatanja uslova i prije prikaza kartičnih polja. Priprema sama ne tokenizuje karticu i ne šalje DEBIT.

1. `PaymentWorkspace.prepareOrder()` poziva `POST /api/artist/promotions/purchases`, uz `operationKey`. Next.js uzima autentifikacioni token iz HttpOnly sesije; browser ne određuje vlasnika ili cijenu. Tek dobijeni ID otključava kartična polja; `paySandbox()` zahtijeva postojeću `PENDING` narudžbinu.
2. `PromotionPurchaseService.intent()` zaključava nalog, provjerava aktivnog vlasnika i upisuje `PortfolioPurchase`: `GENERATOR_PACK`, `PENDING`, `490 EUR centi`, snapshot sa `credits: 10` i ključem pokušaja. Ponovljeni ili paralelni zahtjev istog naloga i ključa dobija istu kupovinu. Nema upisa `PortfolioProject` ni Guest delivery granta.
3. `POST /api/artist/promotions/purchases/:id/allsecure-payment` koristi zajednički [allsecure-payment-proxy.ts](../../web/lib/allsecure-payment-proxy.ts). Posrednik provjerava origin, veličinu i oblik zahtjeva, dodaje sesiju i sam izvodi povratni origin.
4. API prima `POST /payments/allsecure/generator/purchases/:id/debit`. `ArtistAuthGuard` provjerava sesiju; `AllSecureCheckoutService` provjerava vlasništvo, proizvod, iznos, valutu i broj kredita, pa ponavlja provjeru pod zaključavanjem kupovine. Rezerviše jedan pokušaj i poziva postojeći `AllSecureGatewayService.debit()` sa `transactionIndicator: SINGLE`, `withRegister: false`. Ovo ne registruje karticu za pretplatu.
5. Povratak je na `/pretplata/placanje?proizvod=generator&narudzbina=<id>`. Refresh koristi `GET /api/portfolio-commerce/generator-purchases/:id/checkout-context`; status koristi `GET /api/artist/promotions/purchases/:id`. Obje rute zahtijevaju sesiju i pripadnost nalogu; UUID nije pravo pristupa.
6. Postojeći potpisani webhook `/payments/allsecure/webhook` provjerava iznos, valutu, tip i identitet transakcije. U jednoj DB transakciji upisuje `VERIFIED`, postavlja `PAID` i preko `creditPromotionPurchase()` dodaje **jedan** `PromotionCreditLedger` zapis sa 10 kredita. Jedinstveni `purchaseId` i zaključavanje sprečavaju dupliranje. Greška upisa kredita vraća cijelu transakciju; nema stanja PAID bez kredita.
7. Tek poslije prvog uspješnog commita šalje se potvrda kupovine mailom. `PortfolioPurchaseMailService` provjerava postojanje kredita, a `ResendMailService.sendGeneratorPurchaseConfirmation()` šalje cijenu, ID i link kupovine koji zahtijeva prijavu. Nema PDF linka niti javne tajne pristupa nalogu. Potvrda nije fiskalni račun.

Kupljeni krediti nemaju rok isteka; Generator prvo troši uključenu Free/Premium kvotu, pa kupljene kredite. Prethodna logika potrošnje nije promijenjena. Svi novi DEBIT i webhook događaji koriste postojeći `AllSecureLog` sa proizvodom i identitetom vlasnika; kartični tokeni, tajne i potpuna kartična polja se ne čuvaju.

**Nema nove migracije, novih kredencijala ili promjene R2 konfiguracije za dopunu.** Koristi iste postojeće AllSecure sandbox postavke. Poslije deploya API-ja i weba treba ručno provjeriti jednu dopunu od početka do povratka iz stvarnog sandboxa. Automatizovani testovi koriste zamjenski gateway/mail i izolovani PostgreSQL, bez naplate.

Postojeća ograničenja: ako webhook ne stigne, kupovina ostaje `PENDING`, krediti se ne dodaju; automatska provjera traje najviše dva minuta pa ostaje ručna provjera statusa. Ako mail servis zakaže poslije potvrde, uplata i krediti ostaju važeći; nema trajnog outboxa/automatskog ponavljanja maila. Recurring Premium i automatsko usaglašavanje transakcija nijesu dio ovog koraka.

Provjera ovog koraka: **49/49 API testova** sa stvarnim transakcijama izolovanog PostgreSQL-a, **19/19 checkout browser provjera** kroz optimizovani Next build/start i **15/15 portfolio navigacionih provjera**. API build i API/web TypeScript prolaze. Provjereni su vlasništvo, fiksna cijena, paralelna naplata, dupli webhook, povratak/refresh, greška upisa kredita, neizvjestan mrežni rezultat, potvrda mailom i prikaz kupljenih kredita u Free/Premium kvoti. Stvarna banka, inbox i zajednička Railway baza nijesu korišćeni u tim testovima.

## Tri različita načina testiranja

| Režim | Kontaktira AllSecure | Koristi karticu | Šta provjerava |
| --- | --- | --- | --- |
| Automatizovani izolovani testovi | Ne | Lažni tokeni i zamjenska Payment.js biblioteka | Naš kod, rute, bazu, zaključavanja i prikaz stanja |
| Mock simulacija u aplikaciji | Ukinuta 4. decembra | Ne | Nove simulirane potvrde su blokirane; istorijski zapisi ostaju dostupni |
| AllSecure sandbox | Da, testni sistem | Isključivo AllSecure testnu karticu | Komunikaciju sa stvarnim testnim trgovcem, eventualnu bankarsku potvrdu i dolazak webhooka |

Sandbox je blokiran kada je `APP_ENV=production`. `APP_ENV=staging` omogućava eksplicitno uključen sandbox i uz `NODE_ENV=production`, koji služi optimizacijama frameworka. Bez `APP_ENV` produkcioni build se i dalje smatra pravom produkcijom i blokira sandbox. Uklanjanje mocka ne uključuje stvarnu bankarsku naplatu: AllSecure sandbox i dalje zahtijeva svoju konfiguraciju. Tačna konfiguracija zajedničkog testnog okruženja nalazi se na kraju dokumenta.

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
| [apps/web/components/payment-workspace.tsx](../../web/components/payment-workspace.tsx) | Glavni prikaz, slajder za Premium, direktni AllSecure checkout, `paySandbox()` i `refreshBankStatus()` |
| [apps/web/components/allsecure-card-fields.tsx](../../web/components/allsecure-card-fields.tsx) | Učitava Payment.js, pravi iframe polja i šalje dobijeni token funkciji `onToken` |
| [apps/web/components/payment-workspace.module.css](../../web/components/payment-workspace.module.css) | Izgled stranice i kontejnera kartičnih polja |
| [apps/web/lib/payment-context.ts](../../web/lib/payment-context.ts) | TypeScript ugovor za podatke stranice plaćanja |
| [apps/web/lib/payment-context.server.ts](../../web/lib/payment-context.server.ts) | Serversko učitavanje konteksta za prijavljenog ili neprijavljenog korisnika |
| [apps/web/components/portfolio-guest-checkout.tsx](../../web/components/portfolio-guest-checkout.tsx) | Guest priprema preview i nepromjenjivu narudžbinu |
| [apps/web/components/portfolio-account-purchase.tsx](../../web/components/portfolio-account-purchase.tsx) | Prijavljeni korisnik priprema kupovinu dodatnog izvoza |
| [apps/web/lib/portfolio-guest-transport.ts](../../web/lib/portfolio-guest-transport.ts) | Priprema multipart zahtjeva sa Guest sadržajem i slikama; pravi nasumičnu tajnu |
| [apps/web/app/api/portfolio-commerce/[...operation]/route.ts](../../web/app/api/portfolio-commerce/%5B...operation%5D/route.ts) | Postojeći posrednik za pripremu kupovine, status i PDF; postavlja HttpOnly kolačić i odbija stare mock upisne rute |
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

## ArtBoard mejlovi — dizajn 13

Potvrde kupovine, statusi plaćanja i druga aplikaciona obavještenja koriste izabrani dizajn **Portfolio omot (13)**: ArtBoard logotip, svijetli naslovni blok sa znakom, crni CTA i kontinuirana gradijentna linija. `artboard-mail-frame.ts` dodaje isti okvir jednom, a svaka poruka zadržava svoje stvarne podatke, primaoce, privatne linkove i ključeve za idempotentnost. Prikazno ime pošiljaoca je `ArtBoard`; verifikovana adresa iz `RESEND_FROM_EMAIL` ostaje ista.

PNG logotip, znak i gradijent nalaze se u `apps/web/public/email/`. Regenerišu se komandom `node scripts/build-email-assets.cjs`. Linija koristi pravu gradijentnu PNG sliku i CSS `linear-gradient`, sa jednobojnim rezervnim prikazom kada su slike i CSS pozadine blokirane. Ne zavisi od podrške za SVG u mejl klijentu. Testna isporuka ostaje označena, potvrde čuvaju sve transakcione podatke i ne postaju fiskalni račun. Testovi ove promjene koriste isključivo lažni transport i ne šalju stvarne mejlove.

## Priprema narudžbine prije naplate

Za novu kupovinu iz naloga (Portfolio/CV, Generator ili Premium), korisnik prvo potvrđuje uslove i bira **Nastavi na unos kartice**. Uspješna priprema prikazuje stvarni broj narudžbine i zaključava iznos. Greška pripreme zadržava kartična polja zatvorena, a ponovni pokušaj koristi isti `operationKey`. Premium promjena iznosa prije uspješne pripreme koristi novi ključ; pripremljen iznos se više ne mijenja. Obnova stranice koristi postojeći ID iz URL-a. Guest narudžbina pripremljena u editoru odmah ima ID i nema dodatni korak pripreme.

Kartični, sigurnosni i partnerski logotipi su jednom prikazani u formi, iznad kartičnih polja; footer na toj ruti zadržava naziv trgovca, bez ponavljanja logotipa. Na ostalim javnim stranicama oznake ostaju u footeru. Verzija uslova plaćanja je `2026-12-11`; web i API treba objaviti zajedno jer API provjerava verziju saglasnosti. Registarski broj je `51341357`, a radno vrijeme ponedjeljak–petak, 08:00–16:00, prema podacima trgovca od 13. decembra 2026. Kontakt telefon trgovca je +382 67 444 884. Javni podaci trgovca nemaju testne oznake.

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

Portfolio i CV kupovina nijesu Premium slajder. Slajder nudi 8,90 € i cijele iznose 10–30 € za Premium. Server priprema i zamrzava taj iznos za početnu bankarsku uplatu; detalji su u vodiču za recurring naplatu.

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

Sandbox izbor zavisi od API kataloga (`allsecureSandboxEnabled=true` i `APP_ENV` različit od `production`), čak i kada Next koristi optimizovani produkcioni build za staging. Prikazuje se za `portfolio` i prijavljenog vlasnika u `generator` toku. CV se u ovom prikazu vodi kroz portfolio putanju; backend kupovinu razlikuje preko `product=CV`.

Nema izbora mock/sandbox. Ako je AllSecure sandbox dostupan, prikazuju se kartična polja; u suprotnom plaćanje ostaje nedostupno.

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

Webhook servis obrađuje i `GENERATOR_PACK` kroz postojeći idempotentni upis kredita. Dopuna koristi zasebnu autentifikovanu checkout rutu, opisanu na početku dokumenta. Portfolio ruta sa delivery tajnom ne prihvata Generator kupovine.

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

`SITE_BASE_URL` je kanonska adresa našeg frontenda za mail linkove i podrazumijevani povratak iz bankarskog toka. Next.js posrednik za checkout izvodi `returnOrigin` iz provjerenog same-origin zahtjeva. API ga provjerava prema `WEB_ORIGIN`/`SITE_BASE_URL` listi, pa lokalno pokrenuta kupovina može da se vrati na localhost iako je mail link javni Vercel. Callback i dalje dolazi isključivo iz serverske konfiguracije. `SITE_BASE_URL` nije adresa AllSecure servera.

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

Sandbox UI radi i u optimizovanom `next build`/`next start` prikazu kada API katalog vrati `allsecureSandboxEnabled: true`. API nezavisno provjerava `APP_ENV` i sandbox flag; prikaz forme ne daje dodatna prava za naplatu.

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
13. Na stranici plaćanja koristi prikazanu **AllSecure sandbox** formu. Simulacija više nije dostupna.
14. Prihvati uslove, unesi testnu karticu koju je AllSecure odobrio za tvoj sandbox nalog i klikni `Plati testnom karticom` jednom.
15. Ako dobiješ bankarsku potvrdu, završi testni postupak i sačekaj povratak.
16. Provjeri da naša narudžbina postane `PAID`, da postoji AllSecure UUID i provjeren webhook događaj, a zatim pokušaj preuzimanje PDF-a.
17. Istu transakciju provjeri u AllSecure sandbox portalu. Zabilježi samo ID kupovine, vrijeme, HTTP status, tip odgovora i konačni rezultat. Nemoj kopirati token, tajne ili kompletna auth zaglavlja.

Premium ima zaseban bankarski checkout opisan u [premium-recurring-payments.md](premium-recurring-payments.md). Takođe ne koristi staru mock-plaćenu ili već pokrenutu AllSecure narudžbinu za novi pokušaj.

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
| Ponavljaju se GET zahtjevi sa statusom PENDING | To je provjera naše baze, ne nova naplata. Automatski prestaje najkasnije poslije dva minuta; pojedinačni zahtjev ima timeout 10 sekundi, greška prekida automatsku provjeru. Ručno dugme Provjeri status ostaje dostupno |
| Callback hostname vraća ENOTFOUND | Quick Tunnel adresa više nema DNS zapis. Pokrenuti tunel, postaviti aktuelni ALLSECURE_CALLBACK_URL i restartovati API. Promjena env-a ne mijenja callback već poslat za postojeću transakciju |
| Webhook vraća 401 | Potpis, shared secret, datum, tačni bajtovi, Content-Type ili putanja se ne podudaraju |
| Webhook vraća 409 | Iznos, valuta, UUID ili kupovina ne odgovaraju našoj evidenciji |
| PAID, ali PDF nije dostupan | Grant i broj preuzimanja, privatni R2, ograničenje veličine i PDF generator; ne naplaćivati ponovo |

Gateway trenutno pretvara neuspješan HTTP odgovor procesora ili neispravan JSON u generičku 503 poruku. To ograničava detaljnu dijagnostiku prve bankarske greške. Za dodatnu dijagnostiku treba izdvajati bezbjedne kodove/status, bez ispisivanja kredencijala, tokena ili kompletnog zahtjeva.

Ako je naplata poslana, a odgovor neizvjestan, prvo provjeri AllSecure portal i postojeću narudžbinu. Nemoj ručno mijenjati `PAID`, brisati `checkout:<id>` događaj ili praviti drugu naplatu dok rezultat prethodne nije razjašnjen.

Povratak browsera sa bankarske potvrde nije serverski dokaz naplate. Ako stara Quick Tunnel adresa više ne radi, za postojeću transakciju prvo potvrdi rezultat u merchant portalu i provjeri mogućnost ponovne dostave webhooka na dostupnu adresu sa AllSecure podrškom. Nova adresa u lokalnom env-u važi za nove zahtjeve; sama ne nadoknađuje izgubljenu potvrdu ranijeg zahtjeva. UI poslije isteka provjeravanja ne mijenja `PENDING` u `FAILED` ili `PAID`.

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
| Build | Optimizovani Next build može prikazati sandbox UI prema API katalogu; prava produkcija blokira sandbox na API-ju |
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
| Status API | Povezan za Premium; za jednokratne kupovine preostaje serversko usaglašavanje kada webhook nedostaje |
| Ponovni pokušaji | Premium retry/suspenzija implementirani; ne oslobađati neizvjesne naplate automatski |
| Generator | Checkout, vlasništvo, kreditiranje i mail povezani; preostaje ručni test sa stvarnim AllSecure sandbox trgovcem poslije deploya |
| Premium prva uplata | Implementirana i testirana izolovano; preostaju odobrena migracija i stvarni sandbox test |
| Premium obnova | Implementirana konzolna komanda; preostaju aktivacija jednog schedulera i test sa stvarnim sandbox konektorom |
| Promjena iznosa i otkazivanje | Usklađivanje bankarske i naše pretplatničke evidencije |
| Refund i chargeback | Posebna obrada; trenutni DEBIT webhook ih ne obrađuje |
| Dodatni gateway odgovori | Bezbjedna podrška za `HTML` ako je zatraži konkretni konektor |
| E-mail isporuka | Potvrda kupovine i privatni link su povezani; trajni red slanja, automatski retry i fiskalni račun još nijesu implementirani |
| Produkcija | Posebno uključivanje, produkcioni kredencijali/origin/biblioteka, stalna HTTPS callback adresa i testiranje |
| Konačni izgled forme | Uskladiti sa finalnim dizajnom; kartična polja ostaju AllSecure iframeovi |

## E-mail potvrda kupovine — 2. decembar 2026.

Nakon prvog serverski potvrđenog prelaska kupovine portfolija ili zasebnog CV-a u `PAID`, šalje se potvrda kroz postojeći Resend servis. Slanje počinje poslije commit-a transakcije. Iznos, valuta, proizvod i adresa primaoca čitaju se iz serverske evidencije kupovine. Ponovljeni ili paralelni webhook ne pokreće novi mail. Mock i AllSecure sandbox potvrde jasno su označene kao testne, bez stvarne naplate. Postojeće plaćene kupovine se ne obrađuju retroaktivno.

Ovo je potvrda kupovine, a ne fiskalni račun. UX forme, bankarska potvrda i PDF generator nijesu mijenjani u ovom koraku.

### Fajlovi i redosljed

1. `src/modules/payments/allsecure-webhook.service.ts` potvrđuje bankarski događaj i nakon prvog `PAID` poziva mail servis. `src/modules/portfolio-projects/portfolio-commerce.service.ts` radi isto za postojeću pouzdanu/mock potvrdu.
2. `src/modules/portfolio-projects/portfolio-purchase-mail.service.ts` zaključava kupovinu i izdaje zaseban pristup samo za isporuku. Koristi postojeći `PortfolioDeliveryGrant`; nema novog modela ili migracije.
3. `src/mail/resend-mail.service.ts` priprema tekst i HTML potvrde i šalje ih preko Resenda. Sadržaj potvrde, privatni link, token, email i gateway odgovor se ne ispisuju u log ovog slanja.
4. Link vodi na `/portfolio-delivery/[id]#access=...`. Tajni dio je URL fragment, koji se ne šalje u HTTP adresi ili referrer-u. `apps/web/components/portfolio-email-access.tsx` ga uklanja iz adresne trake i razmjenjuje kroz POST.
5. `apps/web/app/api/portfolio-commerce/purchases/[id]/email-access/route.ts` provjerava pristup na backendu, zahtijeva `PAID` i postavlja postojeći HttpOnly kolačić ograničen na tu kupovinu. Zatim se otvara postojeća stranica plaćanja sa preuzimanjem. Nalog nije potreban ni u drugom browseru.

Email token se izvodi domain-separated HMAC-om sa postojećim `ADMIN_AUTH_SECRET`; baza čuva samo njegov hash. Originalni browser grant ostaje nepromijenjen. Email grant ima svoj limit od pet preuzimanja i ne produžava postojeći rok pristupa. Opoziv svih grantova kupovine obuhvata i njega; ne izdaje se novi pristup ako više nema aktivnog granta. Otvaranje mail linka samo po sebi ne preuzima PDF i ne troši preuzimanja.

### Podešavanje prije push-a/deploya

- API koristi postojeće `RESEND_API_KEY` i `RESEND_FROM_EMAIL`; pošiljalac/domen mora biti odobren kod Resenda. Tajne ostaju u privatnom env-u, ne u Gitu.
- `SITE_BASE_URL` je javna HTTPS adresa frontenda na produkciji. Lokalno je dozvoljen `http://localhost:3000`. Lokalni mail link može se otvoriti samo tamo gdje je taj frontend dostupan.
- Dok je `EMAIL_TEST_RECIPIENT` postavljen, svi mailovi idu na tu testnu adresu. Ukloni ga tek kada želiš stvarnu isporuku na email kupca. Ne mijenja se automatski u kodu.
- Restartuj API nakon izmjene env-a. Nema novih obaveznih env ključeva ili migracije.
- Privatni PDF storage je odvojena konfiguracija. Slanje maila ne popravlja nedostajući `R2_PRIVATE_PDF_BUCKET_NAME` niti potvrđuje da je PDF generisan; mail daje pristup postojećoj isporuci.

### Granice pouzdanosti

Ako Resend odbije poruku, kupovina ostaje `PAID`; bilježi se bezbjedna greška sa ID-em kupovine. Trenutno nema trajnog outbox-a, evidencije dostave niti automatskog ponavljanja poslije pada procesa. Ako se proces ugasi između commit-a i slanja, mail može izostati. Ponovljeni webhook namjerno ne šalje mail ponovo. Za pouzdano automatsko nadoknađivanje potreban je zaseban trajni red slanja.

Resendu se šalje stabilan idempotency ključ po kupovini; njegovo deduplikovanje ima ograničen rok (24 sata), pa nije zamjena za trajnu evidenciju dostave. Direktan ponovni poziv internog mail servisa poslije tog roka može poslati novu poruku; javna ruta za ponovno slanje nije dodata.

API testovi koriste zasebnu bazu `artboard_allsecure_test` i zamjenski Resend transport. Pokrivaju prvi `PAID`, paralelne duplikate, cijenu iz baze, pristup preko hashiranog granta, testno preusmjeravanje emaila, neuspjelo slanje i zabranu obnavljanja istečenog/opozvanog pristupa. Browser test `apps/web/test/portfolio-checkout-navigation.browser.cjs` provjerava stvarnu novu Next rutu uz lažni API. Ne šalje se pravi mail niti pokreće naplata.

Završna provjera: **24/24 API testa**, **15/15 browser provjera**, API i web TypeScript prolaze. Browser provjera obuhvata otvaranje mail linka u novom browseru, HttpOnly kolačić, odbijanje podmetnutog tokena i neplaćene kupovine, bez tokena u HTTP adresama ili browser storageu. Stvarna isporuka u inbox nije testirana ovim izolovanim testovima.

## Podaci potvrde transakcije — usklađivanje 10. decembra 2026.

Prikaz statusa na stranici i HTML/plain-text e-mail koriste isti `paymentReceiptRows()` iz `payment-receipt-summary.ts`. Zajednički ugovor je u zavisnostima neopterećenom `payment-receipt.types.ts`; frontend ne uvozi serverski parser, Prisma ili konfiguraciju sa tajnama.

Potvrda sadrži uslugu, uspješan/neuspješan status, primljeni kod i opis rezultata, broj narudžbine, iznos i valutu, tip i posljednje četiri cifre kartice, broj transakcije, autorizacioni kod i **vrijeme potvrde kao posljednji podatak transakcije**. Zadržan je i raniji prikaz prvih šest cifara. Za Exchange se čitaju `returnData.type`/`lastFourDigits` (i ugniježđeni `creditcardData`); podržani su i nazivi `paymentBrand`/`last4Digits`.

`extraData.authCode`, odnosno alternativni `ConnectorTxID3`, normalizuje se na prvih šest alfanumeričkih karaktera; kraći/neispravan kod i mogući PAN odbacuju se. Neuspjela naplata nema odobren autorizacioni kod. Kodovi/opisi čitaju se iz `errorCode`/`errorMessage`, `errors[].code`/`message`/`adapterMessage` i odgovarajućih alternativnih polja. Ako numerički kod nije dostavljen, može se prikazati stvarno primljeni `result` (`OK`/`ERROR`) ili `transactionStatus`; **ne izmišljamo bankarski kod `00`, autorizaciju ili detaljan razlog**. Slobodan tekst prolazi maskiranje tajni i kartičnih podataka i HTML escaping. Za starije potvrde bez tih podataka prikazuje se da nijesu dostavljeni.

Vrijeme predstavlja prijem provjerene potvrde kod nas, ne nepostojeće polje u Exchange poruci. Kod jednokratnog webhooka isti trenutak koristi se u receipt-u, potvrđenom događaju i `paidAt`; dupli webhook ga ne mijenja. Potvrda se čuva u istoj transakciji kao promjena statusa. U browser i e-mail ide samo eksplicitna javna projekcija, nikada operativni request/response log.

Za PORTFOLIO/CV/GENERATOR_PACK poslije prvog provjerenog prelaska u `FAILED` sada se šalje `sendPaymentFailureNotice()`. Ovaj e-mail ne pravi delivery grant, ne dodaje kredite i ne sadrži privatni PDF link. Ne šalje se za neprovjeren/pending callback ili mrežni timeout. Duplikati ga ne šalju ponovo, a transport ima ključ `payment-failure/<orderId>/<transactionId>`. Greška slanja ne poništava rezultat naplate; kao i za raniju potvrdu uspjeha, može zahtijevati ručni ponovni pokušaj slanja. Premium zadržava postojeći sistem notification claim/idempotency i sada u obavještenje o odbijanju uključuje receipt tačno tog neuspjelog pokušaja.

Nema nove migracije ni env ključa. Izmjene treba objaviti i na API-ju (Railway) i na frontendu (Vercel); stari e-mailovi se ne mijenjaju i ne šalju se retroaktivno. Osnova: [AllSecure obavezni podaci potvrde](https://help.allsecure.xyz/sr-latn-rs/3-uskladivanje/60-koje-podatke-treba-da-parsiram-na-stranici-sa-statusom-transakcije), [API v3 response i status](https://asxgw.com/documentation/apiv3).

## AllSecure operativni logovi — 2. decembar 2026.

Tabela je `AllSecureLog`. Migracija: `prisma/migrations/20261202110000_allsecure_audit_log/migration.sql`. Dodaje samo tabelu, indekse i opcionu vezu sa `PortfolioPurchase`; ne mijenja istorijske kupovine ili njihove statuse. Stara tabela `PortfolioPaymentEvent` ostaje autoritativna evidencija potvrda/deduplikacije; operativni log nije dokaz uspješne naplate.

### Šta se bilježi

| Polja | Značenje |
| --- | --- |
| `id`, `createdAt`, `correlationId` | ID reda, vrijeme i zajednička veza svih događaja jednog HTTP zahtjeva |
| `environment`, `sandbox` | Režim aplikacije i sandbox flag u trenutku događaja |
| `direction`, `operation`, `stage` | Ulaz/izlaz/interna obrada; CHECKOUT/DEBIT/WEBHOOK; prijem, zahtjev, odgovor, greška, duplikat, primjena, završetak HTTP-a |
| `method`, `endpoint`, `httpStatus`, `durationMs` | Pozvana ruta, HTTP rezultat i trajanje; API ključ u gateway putanji je uklonjen |
| `purchaseId`, `claimedPurchaseId` | Provjereno povezana kupovina nasuprot nepotvrđenom ID-u iz dolaznog zahtjeva |
| `product`, `amountCents`, `currency`, `portfolioId` | Šta se plaća i iznos iz sačuvane kupovine. Snapshot portfolija dostupan je kroz vezu `purchase`, ne kopira se u svaki log |
| `artistAccountId`, `artistId`, `artistName`, `artistEmail`, `buyerEmail` | Nalog/umjetnik iz kupovine i kontakt kupca. Za Guest je nalog prazan, ime dolazi iz snapshot-a. `artistEmail` je email naloga |
| `gatewayTransactionId`, `callbackUrl` | AllSecure UUID i stvarna callback adresa poslata uz taj DEBIT zahtjev |
| `signatureVerified`, `statusBefore`, `statusAfter` | Provjera potpisa i rezultat obrade kupovine; duplikat se bilježi, ali ne naplaćuje niti šalje mail ponovo |
| `errorCode` | Mrežni kod, npr. ENOTFOUND/timeout, HTTP/validaciona greška; ne čuva se proizvoljan stack trace ili poruka koja može sadržati tajne |
| `requestData`, `responseData`, `metadata` | Očišćen pregled dozvoljenih polja; prisustvo auth/potpisa bez vrijednosti, Content-Type/Date, hash primljenog tijela i fingerprint konfiguracije baze |

`AllSecureAuditMiddleware` se registruje u `main.ts` prije body parser-a. Zato i neispravan JSON, DTO, nedostajući pristup kupovini, isključen sandbox i odbijen potpis imaju ulaznu evidenciju i HTTP ishod. Gateway servis čuva DEBIT zahtjev prije mrežnog poziva i zatim pregled odgovora ili grešku. Webhook guard bilježi provjeru potpisa, a servis validaciju/primjenu/duplikat. Direktne GET provjere statusa naše baze, browser Payment.js iframeovi i mailovi nijesu AllSecure server-to-server pozivi i ne ulaze u ovu tabelu.

Identitet umjetnika se ne preuzima iz browser `artistId`/`ownerId` polja. Log dobija vezu sa kupovinom tek poslije autorizacije ili provjerenog podudaranja webhooka. Nepotvrđeni ID ostaje `claimedPurchaseId`; odbijen događaj ne dokazuje da je pozivalac vlasnik tog umjetnika.

### Podaci koje namjerno ne čuvamo

Od 10. decembra 2026. logovanje koristi prošireni JSON pregled (`metadata.auditVersion = 2`). Čuvaju se i ranije nepoznata polja, kompletna struktura `returnData`/`extraData`, `transactionStatus`, `authCode`/`authorizationCode`, kodovi i tekst grešaka, primitive u nizovima i `null` vrijednosti. Nema više allowliste koja je izostavljala cijele objekte kroz `omittedFields`. Za DEBIT i STATUS postoje zahtjev, odgovor, HTTP status, trajanje i očišćena HTTP zaglavlja; STATUS bilježi i mrežnu grešku/timeout/neispravan JSON. Za naše AllSecure rute `HTTP_COMPLETED` sadrži završni parsirani zahtjev i odgovor backend-a (uključujući webhook `OK` ili validacionu grešku), uz hash originalnog primljenog tijela. Middleware posmatra odgovor bez promjene sadržaja koji dobija pozivalac.

`allsecure-log-sanitizer.ts` i dalje maskira PAN, CVV/CVC, rok važenja kartice, fingerprint/kriptograme, tokene, delivery pristup, Authorization/Cookie/X-Signature, API ključ, lozinku i shared secret. Prepoznati broj kartice čuva se samo maskirano (npr. `411111******1111`), a eksplicitni `firstSixDigits`/`lastFourDigits` ostaju ako imaju tačno šest/četiri cifre. Autorizacioni kod naplate nije API kredencijal i ostaje vidljiv. Poznate tajne se uklanjaju i kada ih provider ponovi u poruci greške; URL putanje, query i fragment se uklanjaju jer mogu sadržati pristupne tokene. Ista pravila važe u sandboxu; nema prekidača za sirove kartične podatke.

Log nije kopija svih bajtova HTTP poruke: neparsabilan JSON/HTML zamjenjuje se oznakom `[OMITTED_NON_JSON]`, veličinom i SHA-256 otiskom. Važe granice od 16 nivoa, 5.000 čvorova, 1.000 elemenata po objektu/nizu, 65.536 znakova po stringu i ukupni tekstualni budžet 256 KiB po pregledu; skraćivanje je eksplicitno označeno. Promjena ne traži migraciju, ne dopunjava stare redove i ne presreće direktnu Payment.js/iframe komunikaciju browsera sa AllSecure-om. Za javni webhook potreban je deploy novog API-ja na Railway; restart lokalnog API-ja mijenja samo lokalne pozive.

Izolovana provjera bez baze/gateway-a: `node apps/api/test/allsecure-audit.test.cjs`. Provjerava strukturu/maske, granice, DEBIT/STATUS odgovore i greške, korelaciju i završni webhook odgovor koristeći sintetičke poruke i lažni HTTP transport.

Logove otvaraj u Prisma Studio kao `AllSecureLog`, sortiraj `createdAt` opadajuće i filtriraj po `purchaseId` ili `correlationId`. Nema nove javne API rute za čitanje logova. Sadrže email/ime, pa su namijenjeni administratoru sa pristupom bazi. Ne objavljivati dump logova u Gitu niti držati produkcioni Prisma Studio javno dostupan. Automatsko čišćenje/retention i poseban admin UI nijesu dodati.

### Izvorni webhook JSON i autorizacioni kod

Poslije uspješne provjere potpisa, a prije parsiranja bankarskog događaja i obrade kupovine, upisuje se zaseban `AllSecureLog` red: `operation=WEBHOOK`, `stage=RAW_PAYLOAD`, `signatureVerified=true`. `requestData` dolazi direktno iz `request.rawBody`, ne iz naknadno normalizovanog DTO-a. Čuvaju se struktura JSON-a, nepoznata polja konektora, nizovi, `null` i izvorne vrijednosti `authCode`/`ConnectorTxID3`, uključujući eventualni sufiks prije izdvajanja šest karaktera za potvrdu. Odsutno polje se ne dodaje; prazna i `null` vrijednost ostaju razlikovane.

Ovo je **sanitizovani prikaz izvornog JSON-a**, ne doslovan zapis svih bajtova: PAN se maskira, CVV/CVC, tokeni, potpisi i ostale tajne se uklanjaju, a postojeće granice veličine/dubine ostaju aktivne. `metadata` sadrži `bodySource=rawBody`, `payloadFormat=sanitized_json`, `redacted=true`, originalni `byteLength` i `bodySha256`. Neispravan potpis ne dobija ovaj verifikovani zapis; postojeća `RECEIVED`/`REJECTED` evidencija ostaje dostupna. Ne mijenja se originalni Buffer ni odluka o naplati. Ovaj dodatni dijagnostički zapis koristi postojeće best-effort ponašanje audit servisa; njegov neuspjeh ne ponavlja naplatu niti mijenja webhook rezultat.

U pgAdmin Query Tool-u:

```sql
SELECT "createdAt", "correlationId", "signatureVerified", "requestData", metadata
FROM public."AllSecureLog"
WHERE operation = 'WEBHOOK' AND stage = 'RAW_PAYLOAD'
ORDER BY "createdAt" DESC
LIMIT 20;
```

Za određenu narudžbinu možeš dodati `AND "requestData"->>'merchantTransactionId' = '<referenca narudžbine>'`. Povezivanje sa ostalim fazama ide preko `correlationId`, jer u trenutku prijema još nije obavljeno vezivanje za kupovinu. Nije potrebna migracija ili novi env ključ. Za webhook koji stiže na Railway potreban je deploy novog API koda na Railway; lokalni restart ne mijenja javni webhook. Zapis važi za nove prijeme, uključujući eventualnu ponovnu dostavu postojeće poruke; ne dopunjava stare redove retroaktivno.

Za lokalni pgAdmin u Dockeru pokreni `npm run db:admin` iz korijena projekta. Skripta `scripts/start-pgadmin.cjs` koristi privatni `~/.artboard-secrets/allsecure.env` (opciono `--env-file`), istim prioritetom kao Prisma Studio bira `DIRECT_URL`/`DATABASE_URL` i prihvata samo javnu Railway testnu bazu. Otvara `http://127.0.0.1:5050` bez dodatne pgAdmin prijave; server je unaprijed registrovan kao **ArtBoard - zajednicka TEST baza (Railway)**. Kontejner se zove `artboard-pgadmin`, dostupan je samo ovom računaru, a podešavanja ostaju u Docker volume-u. Generisani `pgpass` i ostala lokalna konfiguracija su u ignorisanom `.data/pgadmin`; ne kopirati ih u Git. Skripta ne pokreće API, migracije ili billing job. Za zaustavljanje: `docker stop artboard-pgadmin`.

U pgAdminu proširi server → Databases → svoju bazu → Schemas → public → Tables → `AllSecureLog`, pa desni klik → **View/Edit Data → Last 100 Rows**. Za čitljiviji pregled u Query Tool-u možeš izvršiti read-only upit `SELECT "createdAt", operation, stage, "product", "purchaseId", "httpStatus", "requestData", "responseData", metadata FROM public."AllSecureLog" ORDER BY "createdAt" DESC LIMIT 100;`. pgAdmin prikazuje istu zajedničku bazu, pa SQL izmjene utiču i na lokalnu i na javnu testnu aplikaciju.

Prijem zahtjeva i izlazni DEBIT zahtjev upisuju se prije obrade/pozivanja banke. Ako taj upis ne uspije, zahtjev se odbija prije naplate. Poslije bankarskog poziva ne može postojati atomska transakcija banke i naše baze: ako kasniji log ne može da se upiše, rezultat naplate se ne poništava i ne ponavlja se DEBIT. Bilježi se statična greška u server logu; početni red ostaje dostupan. HTTP_COMPLETED zapis je završna telemetrija poslije odgovora i može izostati pri naglom gašenju procesa.

### Lokalni i javni webhook

`ALLSECURE_CALLBACK_URL` je HTTPS adresa **API rute** `/payments/allsecure/webhook`, ne proizvoljna adresa objavljenog Next.js sajta. Trenutni frontend nema Next proxy za dolazni bankarski webhook. API mora imati istu kupovinu u istoj bazi, odgovarajući connector shared secret i ispravan originalni potpis/tijelo/putanju. Gateway i webhook guard blokiraju sandbox u `APP_ENV=production`; javni testni API koristi `APP_ENV=staging` i eksplicitni sandbox flag.

| Checkout/baza | Primalac webhooka | Rezultat |
| --- | --- | --- |
| Lokalni API + lokalna baza | Tunel do istog lokalnog API-ja | Odgovarajući razvojni tok |
| Lokalni API + lokalna baza | Javni API + druga baza | Ne nalazi kupovinu; ne potvrđuje lokalnu narudžbinu |
| Poseban javni staging + njegova testna baza | Isti staging API i ista testna baza | Odgovarajući javni sandbox tok nakon posebne konfiguracije |
| Objavljeni Next frontend bez webhook proxy rute | URL frontenda umjesto API-ja | Nije dovoljna javna adresa; ruta ne postoji |

Fingerprint baze u metadata se izvodi iz hosta/porta/imena baze bez lozinke. Pomaže poređenju konfiguracija, ali različiti aliasi/pooler adrese istog servera mogu dati različit fingerprint; nije samostalni dokaz fizički različitih baza. Trenutna dijagnostika `ENOTFOUND` odnosila se na tada podešenu lokalnu callback adresu, a ne na AllSecure odgovor ili nepostojeći istorijski audit red. Nova tabela ne popunjava podatke retroaktivno i ne provjerava DNS callbacka pri svakoj naplati.

Bez audit tabele AllSecure rute vraćaju 503 prije obrade. Migracija je prvo provjerena lokalno, a 2. decembra 2026. uz posebno odobrenje primijenjena i na zajedničku Railway **testnu** bazu. Potvrđeni su tabela, 32 kolone, primarni i šest dodatnih indeksa, validan FK i završena Prisma migracija sa istim SQL checksumom. Nema preostalih ili neuspjelih migracija. Deploy aplikacije i buduća prava produkciona baza nijesu mijenjani.

Provjera audit implementacije: **34/34 izolovana API testa**, API/web TypeScript i API build prolazili su prije staging izmjena opisanih ispod. Pokriveni su povezivanje sa Guest/nalogom umjetnika, korelacija paralelnih zahtjeva, stvarno poslata callback adresa, redakcija, ENOTFOUND, duplikati, neispravan potpis/JSON i nedostajuća kupovina. Ako audit upis zakaže prije obrade nema DEBIT poziva; ako zakaže poslije potvrde ne poništava PAID. Lokalni smoke je poslao samo sintetički webhook bez potpisa: 401, tri audit reda, bez poziva banke i bez promjene broja/statusa kupovina. Sintetički redovi su ostavljeni u lokalnoj tabeli; stare kupovine nijesu dopunjavane izmišljenim logovima.

## Zajednicko testno okruzenje — localhost, Railway i Vercel

Dogovoreno 2. decembra 2026: localhost i postojeći Vercel su testna okruženja. Koriste **postojeću bazu javnog Railway API-ja**. Buduća prava produkcija dobija zasebnu bazu, domen, tajne i merchant konfiguraciju. Ovaj dogovor ne kopira, spaja niti briše dosadašnju lokalnu bazu. Stare lokalne narudžbine neće automatski postati dostupne u javnoj bazi.

| Dio | Adresa / uloga |
| --- | --- |
| Lokalni frontend | `http://localhost:3000` |
| Lokalni API | `http://localhost:4000`, pristupa zajedničkoj testnoj bazi preko javnog PostgreSQL TCP proxyja |
| Javni testni frontend | `https://art-board360-platforma-web.vercel.app` |
| Javni testni API | `https://artboardapi-production-1cb6.up.railway.app` |
| Interna API adresa | `artboardapi.railway.internal` — samo unutar Railway mreže; ovo nije adresa baze |
| Bankarski webhook za nove kupovine | `https://artboardapi-production-1cb6.up.railway.app/payments/allsecure/webhook` |

### 1. Railway API — Variables

Naredne vrijednosti nijesu tajne:

```dotenv
APP_ENV=staging
ALLSECURE_SANDBOX_ENABLED=true
ALLSECURE_API_ORIGIN=https://asxgw.paymentsandbox.cloud
ALLSECURE_CALLBACK_URL=https://artboardapi-production-1cb6.up.railway.app/payments/allsecure/webhook
SITE_BASE_URL=https://art-board360-platforma-web.vercel.app
WEB_ORIGIN=http://localhost:3000,https://art-board360-platforma-web.vercel.app
```

Railway optimizovani runtime zadržava `NODE_ENV=production`. Nemoj ga mijenjati u `development` da bi uključio sandbox. `APP_ENV` parsira `apps/api/src/config/app-environment.ts`; nedostajuća vrijednost pod `NODE_ENV=production` znači pravu produkciju, a ne staging. Pogrešno napisana vrijednost zaustavlja API startup.

U Railway Variables direktno postavi iste **sandbox** `ALLSECURE_API_USERNAME`, `ALLSECURE_API_PASSWORD`, `ALLSECURE_API_KEY` i `ALLSECURE_SHARED_SECRET` iz privatnog fajla. Nemoj ih slati u chat ili commitovati. Postojeću vezu API-ja sa njegovim PostgreSQL servisom zadrži; unutar Railway mreže interna adresa baze je odgovarajuća. Naziv servisa koji sadrži riječ `production` ne određuje naš `APP_ENV`.

### 2. Lokalni API — privatni allsecure.env

U `C:\Users\djuro\.artboard-secrets\allsecure.env` upiši iste gornje netajne vrijednosti. U Railway **PostgreSQL** servisu kopiraj `DATABASE_PUBLIC_URL` u lokalne `DATABASE_URL` i `DIRECT_URL`. Ne koristi `.railway.internal` sa svog računara. Čuvaj konekcioni URL samo u privatnom fajlu; sadrži lozinku. `DIRECT_URL` mora biti direktna PostgreSQL veza, ne transaction pooler.

Lokalni API zadržava razvojni `NODE_ENV`; `APP_ENV=staging` označava kojoj evidenciji pripadaju njegovi logovi. Oba API-ja moraju imati iste sandbox merchant/shared-secret postavke. Uskladi i postojeći `ADMIN_AUTH_SECRET` za potpise sesija/mail linkova, Resend sender i privatni R2 bucket: zajednička baza sama po sebi ne izjednačava te konfiguracije. `EMAIL_TEST_RECIPIENT` i dalje može preusmjeravati sve testne mailove.

Lokalni API pokreni iz korijena projekta:

```powershell
node node_modules/dotenv-cli/cli.js --no-expand -e "C:/Users/djuro/.artboard-secrets/allsecure.env" -- npm run start:dev --workspace @artboard/api
```

### 3. Frontend adrese

Lokalni `apps/web/.env.local`:

```dotenv
API_BASE_URL=http://localhost:4000
INTERNAL_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=<POSTOJECI_JAVNI_SANDBOX_KEY>
```

Vercel Environment Variables za postojeći testni deploy (i njegov odabrani deployment environment):

```dotenv
API_BASE_URL=https://artboardapi-production-1cb6.up.railway.app
INTERNAL_API_BASE_URL=https://artboardapi-production-1cb6.up.railway.app
NEXT_PUBLIC_API_BASE_URL=https://artboardapi-production-1cb6.up.railway.app
NEXT_PUBLIC_ALLSECURE_PUBLIC_INTEGRATION_KEY=<ISTI_JAVNI_SANDBOX_KEY>
```

Nakon izmjena Variables i objave novog koda redeployuj Railway i Vercel; lokalno restartuj spoljne procese. Next javni key se ugrađuje pri buildu. Na frontend ne postavljaj API lozinku, API ključ ili shared secret.

### 4. Migracija i provjera prije testne naplate

Ove staging izmjene ne traže novu šemu. Ranije dodata migracija `20261202110000_allsecure_audit_log` mora biti prisutna i na zajedničkoj testnoj bazi **prije deploya API-ja sa audit middlewareom**. SQL je u `apps/api/prisma/migrations/20261202110000_allsecure_audit_log/migration.sql`: dodaje samo `AllSecureLog`, indekse i FK, bez izmjene postojećih kupovina. Prvo pregledaj status svih migracija; ne pokreći nekritički druge pending migracije. **Primijenjena 2. decembra 2026. uz posebno odobrenje korisnika**, poslije provjere da je jedina pending migracija. Završna read-only provjera potvrđuje sve objekte, SQL checksum i urednu Prisma evidenciju, bez preostalih/neuspjelih migracija. Nijesu izvršavani testni DEBIT, webhook, slanje maila ili upis probnih kupovina na zajedničkoj bazi.

Kada su URL i tajne usklađeni:

1. Read-only provjeri pristup zajedničkoj bazi, status migracija i postojanje `AllSecureLog`.
2. Na javnom API-ju provjeri `GET /portfolio-commerce/checkout-catalog`: očekuje se `allsecureSandboxEnabled: true`.
3. Nova kupovina napravljena lokalno mora biti vidljiva u istoj bazi koju koristi javni webhook. Ne kopiraj stare lokalne kupovine niti ponavljaj nejasnu staru naplatu.
4. Pokreni novu sandbox kupovinu jednom; pregledaj povezane `AllSecureLog` redove: lokalni DEBIT i javni WEBHOOK imaju isti `purchaseId`, različite request `correlationId` vrijednosti i `environment=staging`.
5. Samo provjeren potpis + ispravan iznos/valuta/transakcija mijenjaju status u `PAID`. Tada testiraj mail link i privatni PDF.
6. Ponovi novu kupovinu sa Vercela. Povratak ostaje na Vercelu; lokalna kupovina se vraća na localhost. Cookie sa jedne adrese nije automatski dostupan na drugoj. Mail pristup na Vercelu izdaje svoj ograničeni cookie.

Quick Tunnel i proxy na 4010 nijesu potrebni za ovaj zajednički tok: callback ide direktno javnom Railway API-ju. Promjena callback konfiguracije važi za nove DEBIT zahtjeve; ne prepisuje adresu već poslatu uz staru transakciju.

### 5. Granice ove isporuke

Lokalni kod je pripremljen za staging; Railway/Vercel Variables i deploy ne mijenjaju se iz ovog zadatka jer nema prijavljenog pristupa tim servisima. Javna veza iz privatnog fajla je provjerena, a audit migracija primijenjena na zajedničku testnu bazu uz posebno odobrenje. Aktivacija novog koda i sandbox postavki na javnom okruženju još nije potvrđena.

Potvrđeno na izolovanoj bazi: **38/38 API testova**, uključujući produkcioni `NODE_ENV` sa `APP_ENV=staging`, potpisani webhook, mail, blokadu stvarne produkcije i validaciju povratnih adresa. Checkout browser test prolazi **13 provjera u dev režimu** i **14 kroz optimizovani Next build/start**, bez runtime grešaka; API/web TypeScript prolaze. Browser test koristi sintetičku Payment.js biblioteku i lokalni lažni API; ne šalje podatke banci, R2-u ili pravim mail primaocima. Prava sandbox transakcija nije izvršena ovim testovima.

Komande za izolovani browser checkout test iz korijena repozitorijuma:

```powershell
node apps/web/test/allsecure-checkout.browser.cjs
$env:ARTBOARD_CHECKOUT_BUILD='1'
node apps/web/test/allsecure-checkout.browser.cjs
Remove-Item Env:ARTBOARD_CHECKOUT_BUILD
```

API test zahtijeva poseban PostgreSQL `artboard_allsecure_test` na `127.0.0.1`, naveden kroz `ARTBOARD_ALLSECURE_TEST_DATABASE_URL`; test odbija druga imena baze i učitava samo sintetičke env vrijednosti. Nikada ga ne usmjeravati na zajedničku bazu.

## Zvanična uputstva

- [AllSecure Transaction API V3](https://asxgw.com/documentation/apiv3)
- [AllSecure Payment.js integracija](https://asxgw.com/documentation/gateway#payment-js-javascript-integration)
- [AllSecure proces integracije i usklađivanja](https://help.allsecure.xyz/sr-latn-rs/1-opste-teme/105-proces-integracije-i-uskladivanja-sa-standardima)

Ovaj fajl opisuje trenutno ponašanje koda. Promjene bankarskog konektora ili uključivanje produkcije treba uskladiti sa odgovarajućim zvaničnim uputstvima i ažurirati ovaj vodič.


## Provjera editora i ukidanje simulatora — 4. decembar 2026.

- Portfolio Builder prije pripreme kupovine provjerava ime, e-mail, neispravan uneseni datum i Behance link, sadržaj PDF-a i nesačuvane izmjene. Nedostajući podatak otvara korak Podaci i fokusira polje. Redovni izvoz kroz postojeću kvotu ne dobija novo obavezno e-mail polje.
- Generator provjerava ime na objavi i postojeća pravila šablona: broj radova, naslov Slider Carousela i naziv Grid Carousel kolekcije. Provjera se izvršava i prije odlaska na dopunu kredita.
- QR provjerava ime, izabrane kontakte, njihov format i dostupnost javnog profila. QR i dalje koristi postojeća prava, bez novog jednokratnog proizvoda.
- Zajednička poruka navodi konkretna polja, otvara odgovarajući korak, ima dugme za zatvaranje i gradijentnu liniju do automatskog nestanka nakon osam sekundi. Ispravan ponovljeni zahtjev uklanja staru poruku. Backend i dalje sam provjerava prava, cijenu i podatke.
- MOCK_PAYMENTS_ENABLED je zastarjela opcija: ni vrijednost true ne otvara simulaciju. Zatvoren je i stari Premium demo-checkout. Web i API treba deployovati iz ovog commita. Nema migracije, promjene radne baze ni brisanja istorijskih kupovina.

Provjere su odvojene od zajedničke testne baze i stvarne banke:

- apps/api/test/allsecure-checkout.api.test.cjs: 52 testa na izolovanoj lokalnoj bazi; potpisani sintetički webhook, cijene, vlasništvo, paralelni zahtjevi, mail, stvarno generisanje i parsiranje Portfolio/CV PDF-a, ograničeni privatni pristup i greške storagea.
- apps/api/test/mock-payments.api.test.cjs: Nest guard i servis blokiraju sve stare ishode prije bilo kakvog pristupa zavisnostima; stara zastavica ne reaktivira simulator.
- apps/api/test/premium-billing.api.test.cjs: 28 provjera na izolovanoj bazi, uključujući INITIAL/RECURRING potvrde, obnovu u 18:30, ponovljene pokušaje, paralelne zahtjeve i zabranu demo aktivacije preko bankarskog toka.
- apps/web/test/allsecure-checkout.browser.cjs: stvarne Next rute i PaymentWorkspace uz izolovani Payment.js/API; direktni checkout, provjera statusa i prekid pollinga, zabrana mock ruta, privatni link iz maila i PDF preuzimanje.
- apps/web/test/editor-validation.test.cjs i editor-validation.browser.cjs: pravila i stvarni editori, otvaranje koraka, fokus polja, zabrana zahtjeva prije ispravke, nastavak nakon ispravke i mobilna poruka. Browser slike su u .tmp/editor-validation/.

Mail transport i privatni storage su zamijenjeni izolovanim implementacijama u testovima. Ove provjere ne predstavljaju novi stvarni AllSecure sandbox pokušaj niti potvrdu dostave u stvarni inbox.
