# AllSecure korekcije — 14. decembar 2026.

Korekcije su pripremljene nakon primjedbi AllSecurea. Navedene provjere ne šalju mailove i ne izvršavaju stvarnu naplatu.

## Kontakt u footeru

Zajednički footer prikazuje puni naziv trgovca, adresu „Dalmatinska 152, 81000 Podgorica, Crna Gora“, telefon +382 67 444 884, e-mail info@artstudio360.me i radno vrijeme ponedjeljak–petak 08:00–16:00. Telefon i e-mail su aktivni linkovi. Podaci dolaze iz zajedničke konfiguracije trgovca; ponovljeni e-mail u ArtBoard copyright redu je uklonjen.

## Redosljed logotipa

Footer prikazuje Visa → Maestro → Mastercard → Hipotekarna banka → AllSecure → Visa Secure → Mastercard Identity Check. Redosljed odgovara i DOM-u i vizuelnom prikazu nakon preloma redova na telefonu. Banka i AllSecure ostaju linkovani; korišćeni su postojeći originalni logotipi.

Na stranici plaćanja zadržan je postojeći raspored: kartični logotipi su uz formu, bez ponavljanja u footeru. Kontakt podaci su dostupni i u tom footeru.

## Uslovi plaćanja

Postojeće adrese sekcija su sačuvane:

- `/uslovi-koriscenja#sigurnost-placanja`: kartice koje se prihvataju, AllSecure i Hipotekarna banka, tok potvrde naplate i digitalne isporuke, SSL/TLS, tokenizacija, PCI DSS Level 1, 3D Secure i registracija kartice za odobrene automatske obnove.
- `/uslovi-koriscenja#reklamacije`: izričito navedeno da se djelimičan ili potpun povraćaj, bez obzira na razlog, obavlja isključivo preko iste kartice, posredstvom banke na zahtjev trgovca.
- Izjava o konverziji za Crnu Goru ostaje dostupna na lokalnom i engleskom jeziku, u uslovima i u detaljima plaćanja.

Primjer o rezervaciji sredstava do predaje kurirskoj službi nije preuzet: ArtBoard koristi DEBIT naplatu digitalnih usluga. Postojeća pravila o odustanku i reklamacijama su sačuvana.

Tekstovi se dijele između pravne stranice i odjeljka „Više o plaćanju“ radi izbjegavanja različitih izjava.

## Provjere

- `node apps/web/test/allsecure-compliance.browser.cjs`: 27 browser provjera, širine 320, 390, 768, 1024 i 1440 px; bez grešaka.
- Stvarna Next.js stranica `/uslovi-koriscenja`: kontakt, redosljed logotipa i tekstovi provjereni na 320, 390 i 1440 px.
- `node --test apps/web/test/legal-policy.test.cjs`: 4 prolazna testa.
- `node --test apps/api/test/payment-receipt.test.cjs`: 9 prolaznih testova sa sintetičkim podacima i mock poštom.
- Web i API TypeScript provjere prolaze.

Snimci su u `.tmp/allsecure-compliance-2026-12-14/`: `footer-1440.png`, `footer-390.png`, `footer-320.png` i `live-contact-*.png`.

## Objava

Verzija uslova plaćanja u zajedničkoj konfiguraciji je `2026-12-14`. Pri objavi treba uskladiti frontend i API, jer frontend šalje ovu verziju uz saglasnost kupca, a API je provjerava. Izmjena adrese u zajedničkoj konfiguraciji primjenjuje se i na podatke trgovca u potvrdama kupovine.

## Izvori

- Primjedbe AllSecurea i dostavljeni fajlovi: `12.Načini-plaćanja.txt`, `13.Zaštita-podataka-kartice.txt`, `15.Povraćaj-sredstava.txt`, `22.Izjava-konverzije-plaćanja(CG).txt`.
- [AllSecure — obavezne i preporučene izjave](https://help.allsecure.xyz/sr-latn-rs/3-uskladivanje/152-lista-obaveznih-i-preporucenih-izjava-na-internet-prodajnom-mestu).
- [AllSecure — konverzija plaćanja za Crnu Goru](https://help.allsecure.xyz/sr-latn-rs/3-uskladivanje/155-izjava-o-konverziji-placanja-crna-gora).
- [Pošta Crne Gore — kontakt i poštanski broj Podgorice](https://www.postacg.me/centar-za-korisnike/kontakti/).
