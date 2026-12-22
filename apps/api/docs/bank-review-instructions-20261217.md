# ArtBoard — uputstvo za bankarsku provjeru plaćanja

Pripremljeno: 17. 12. 2026.

Sajt: https://art-board360-platforma-web.vercel.app

Prijava: https://art-board360-platforma-web.vercel.app/artist/login

Nalog: **stefan.kostic@hb.co.me**. Lozinka se dostavlja odvojeno, u pratećem mailu.

Nalog je aktivan i nije potrebna registracija niti potvrda email adrese. Početno je na besplatnom planu, bez aktivne Premium pretplate i sačuvane kartice. Pripremljena su tri probna rada; profil nije objavljen u javnom katalogu umjetnika.

Plaćanje je u **AllSecure sandbox režimu**. Koristite testne kartice i 3D Secure podatke predviđene za provjeru od strane AllSecurea/banke. Stvarni novac se ne naplaćuje.

## Obim provjere

Postoje dva tipa plaćanja:

- **Premium — ponavljajuća (recurring) naplata.** Početna uplata aktivira mjesečnu pretplatu i registraciju kartice kod AllSecurea, uz eksplicitnu saglasnost korisnika. Redovne obnove koriste referencu te registracije, bez ponovnog unosa kartice.
- **Jednokratna naplata.** Dopuna Generatora, dodatni Portfolio izvoz i Portfolio PDF kupljen bez naloga koriste isti princip jednokratne kartične naplate. Ne pokreću automatske buduće naplate.

Za provjeru procesa plaćanja predlažemo Premium scenario i jedan jednokratni scenario po vašem izboru. Nije potrebno ispitivati sve alate niti sve jednokratne kupovine. Scenario kupovine kao gost naveden je kao dodatna alternativa.

## 1. Premium — početna uplata

1. Prijavite se pripremljenim nalogom.
2. Otvorite **Pretplata → Aktiviraj Premium**, ili direktno:
   https://art-board360-platforma-web.vercel.app/pretplata/placanje?proizvod=premium
3. Izaberite mjesečni iznos od **8,90 EUR** do **30,00 EUR**. Premium mogućnosti su iste za sve ponuđene iznose.
4. Unesite tražene podatke kupca: ime, prezime, email i obaveznu adresu za plaćanje — adresu, grad, poštanski broj i državu. Telefon unesite ako je dostupan.
5. Prihvatite uslove kupovine, mjesečnu naplatu do otkazivanja i čuvanje kartice kod AllSecurea za automatsku obnovu.
6. Izaberite **Nastavi na unos kartice**, provjerite broj narudžbine i iznos, pa unesite testnu karticu i potvrdite plaćanje. Završite 3D Secure provjeru ako bude zatražena.
7. Nakon konačne serverske potvrde provjerite status transakcije, aktivaciju Premium plana i email potvrdu na adresi bankarskog naloga.

## 2. Premium — ponovljena naplata

Nakon uspješne početne uplate, ubrzanu testnu obnovu pokrećemo sa naše strane kroz billing job. Nije potrebno javljati nam za početnu uplatu.

Job šalje **RECURRING** transakciju koristeći referencu prethodno registrovane kartice. Rezultat se evidentira u istoriji Premium plaćanja i dostavlja emailom.

Za provjeru ostavite pretplatu aktivnom i karticu registrovanom dok se ne završi ovaj scenario. Zatim možete provjeriti opcije u nastavku.

Upravljanje pretplatom:
https://art-board360-platforma-web.vercel.app/artist/subscription

- **Promijeni iznos:** novi iznos važi od narednog obračunskog perioda.
- **Otkaži članstvo:** zaustavlja buduće obnove; Premium ostaje dostupan do kraja plaćenog perioda. Kartična registracija uklanja se kroz job nakon isteka otkazanog članstva, osim ako je pretplata prethodno nastavljena.
- **Obriši karticu:** šalje Deregister zahtjev AllSecureu i uklanja registraciju za buduće naplate. Ovo nije povraćaj prethodne uplate.

## 3. Jednokratna naplata — dopuna Generatora

Ovo je najkraći scenario jednokratne naplate. Dostupan je i prije i nakon aktiviranja Premium plana.

1. Prijavljeni na nalog otvorite:
   https://art-board360-platforma-web.vercel.app/pretplata/placanje?proizvod=generator
2. Provjerite da kupujete **set od 10 dodatnih objava za 4,90 EUR**.
3. Popunite tražene podatke kupca i adresu, prihvatite uslove i nastavite na unos testne kartice.
4. Potvrdite plaćanje i eventualni 3D Secure zahtjev.
5. Provjerite status transakcije i email potvrdu. Na nalog se dodaje tačno 10 kupljenih objava.

Nije potrebno prethodno potrošiti uključene objave, generisati sadržaj niti imati Premium. Kupljene objave ne ističu. Svaka naredna kupovina zahtijeva novu potvrdu korisnika i predstavlja novu jednokratnu naplatu.

**Alternativa:** dodatni Portfolio izvoz košta **4,90 EUR** i koristi isti tip jednokratne naplate. Dugme za dodatni izvoz prikazuje se kada se potroši uključeni besplatni/mjesečni izvoz. Nije potrebno trošiti kvote samo radi provjere ovog dodatnog scenarija ako je provjerena dopuna Generatora.

## 4. Jednokratna kupovina kao gost — Portfolio PDF

1. Otvorite privatni/incognito prozor, bez prijave na ArtBoard nalog.
2. Otvorite:
   https://art-board360-platforma-web.vercel.app/portfolio-builder/new
3. U koraku **Podaci** unesite ime i email za potvrdu kupovine. Možete koristiti `stefan.kostic@hb.co.me`; nije potrebno kreirati novi nalog.
4. U koraku za radove dodajte jednu ili više slika iz priloženog fajla **PROBNI-RADOVI.zip**. Izaberite dizajn.
5. U koraku **Izvoz** izaberite dugme za plaćanje **4,90 EUR**.
6. Na stranici plaćanja popunite obavezne podatke i adresu, provjerite iznos i broj narudžbine, prihvatite uslove i dovršite plaćanje testnom karticom.
7. Nakon potvrde preuzmite otključani PDF. Potvrda i link za pristup narudžbini stižu na uneseni email. Prijava na nalog nije potrebna.

## 5. Status i potvrde transakcija

Za izabrane scenarije provjerite:

- jasan status uspješnog ili neuspješnog plaćanja;
- broj narudžbine, iznos sa dvije decimale i valutu EUR;
- tip i maskirani broj kartice, autorizacioni kod kada ga sandbox dostavi, datum i vrijeme transakcije;
- iste podatke u email potvrdi;
- kod odbijanja — razlog/kod odbijanja dobijen od AllSecurea i mogućnost novog pokušaja.

Naplatom se smatra konačna potvrda servera, a ne samo povratak iz kartične forme. Kod odbijene naplate proizvod se ne otključava i uključena prava se ne dodjeljuju.

## Kontakt za podršku tokom provjere

ArtBoard / „ART STUDIO 360“ D.O.O. Podgorica

Telefon: +382 67 262 203
