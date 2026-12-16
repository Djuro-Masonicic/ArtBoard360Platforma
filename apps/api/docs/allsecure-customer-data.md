# Podaci kupca i prikaz EUR iznosa

Dopuna 16. decembra 2026. prema primjedbama AllSecure provjere.

Premium izbornik, opis raspona, najava promijenjenog iznosa, istorija plaćanja i zajednički checkout formatter koriste tačno dvije decimale i oznaku EUR, npr. `25,00 EUR`. Backend i dalje računa u cijelim centima, a gateway iznos šalje kao `25.00` uz `currency: "EUR"`.

## Customer objekat

Početna Premium (`INITIAL`), svaka Premium obnova (`RECURRING`), Generator i guest Portfolio/CV (`SINGLE`) šalju `customer.firstName`, `customer.lastName` i `customer.email`. Ime i prezime kupac unosi u checkoutu; na prijavljenom nalogu polja se mogu unaprijed popuniti iz stvarnog imena naloga. Ime vlasnika kartice ostaje odvojeno polje za Payment.js. Email se uvijek čita iz pripadajućeg naloga ili pripremljene narudžbine; checkout ne prihvata zamjenu adrese.

Na zahtjev korisnika adresa, grad, poštanski broj i država obavezni su za svako novo plaćanje i stalno su vidljivi u checkoutu. Frontend provjerava sva četiri polja prije tokenizacije kartice, a backend odbija nedostajuća, prazna i neispravna polja prije rezervacije pokušaja ili poziva banci. Šalju se kao `customer.billingAddress1`, `billingCity`, `billingPostcode` i `billingCountry` prema [Transaction API v3 Customer specifikaciji](https://asxgw.com/documentation/apiv3#customer). Država koristi dvoslovni ISO kod. Nema izmišljenih adresa ili identiteta.

Premium pretplata čuva odobrene podatke imena/adrese u nullable `ArtistSubscription.billingCustomer` JSONB koloni, kako bi obnova nosila iste podatke i kada korisnik kasnije izmijeni javno ime profila. Email se pri svakoj novoj naplati ponovo čita iz naloga. Ova kolona ne sadrži broj kartice, CVV, Payment.js token ili podatke o isteku kartice.

Telefon je opciono polje u checkoutu i šalje se kao `customer.billingPhone` kada je dostupan. Prednost ima broj koji kupac unese za ovu uplatu, zatim prethodno sačuvan Premium billing broj ili važeći broj iz odobrene prijave vezane za njegov stvarni artist nalog. Za gosta se koristi isključivo broj unesen u checkoutu; broj autora iz portfolio snapshot-a ili prijave pronađene samo po emailu ne koristi se kao kontakt kupca. Na zaštićenom checkout kontekstu prijavljenog korisnika poznati broj može se unaprijed popuniti.

Razmaci, crtice, zagrade i slični separatori uklanjaju se, a međunarodni prefiks `00` pretvara se u `+`. Ne dodaje se pretpostavljeni pozivni broj države. Neispravan uneseni broj zaustavlja plaćanje prije tokenizacije i rezervacije pokušaja; neispravan istorijski broj se izostavlja. Prazan unos ne čini telefon obaveznim: koristi se poznati broj naloga ako postoji, a u suprotnom se polje ne šalje. Premium čuva odabrani broj u postojećem billing JSON-u i koristi ga pri obnovama. Nije potrebna nova migracija.

Stare pretplate sa NULL kolonom koriste stvarno ime naloga podijeljeno na ime i prezime i postojeći email. Postojeće registracije bez adrese mogu nastaviti obnovu sa dostupnim podacima; adrese se ne izmišljaju niti naknadno upisuju. Nove uplate uvijek zahtijevaju kompletnu adresu, koja se zatim koristi i za njihove obnove. Ako prezime nedostaje ili postojeći podaci nijesu validni, obnova se ne rezerviše niti šalje dok se podaci ne isprave. Jednokratna guest kupovina ne pretpostavlja da je kupac autor portfolija.

## Objava

Prije pokretanja API-ja ili billing workera sa novim kodom primijeniti migraciju `20261216110000_allsecure_billing_customer` i generisati Prisma klijent. Iz API workspacea pokrenuti `npm run prisma:deploy:railway` sa odgovarajućim staging/sandbox env podešavanjima. Migracija samo dodaje nullable kolonu i ne mijenja postojeće uplate, kartične registracije ili plaćene periode. Dana 16. decembra 2026. primijenjena je na izolovane lokalne baze i postojeću Railway staging/sandbox bazu, nakon provjere da je to jedina migracija na čekanju. Prisma klijent je generisan; push i objava koda nijesu pokrenuti.

Objaviti i frontend: bankarski zahtjev sada sadrži obavezni customer objekat. Za novu provjeru napraviti početnu sandbox kupovinu i ručnu obnovu, pa u AllSecure auditu provjeriti `OUTBOUND / DEBIT / REQUEST` za obje transakcije. Za guest provjeru koristiti stvarne podatke kupca u novim poljima. Izolovani testovi koriste lažni gateway i ne stvaraju stvarne transakcije.
