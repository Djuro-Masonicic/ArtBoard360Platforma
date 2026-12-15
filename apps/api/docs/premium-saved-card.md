# Premium kartica: saglasnost i brisanje

Implementacija: 15. decembar 2026. Ovo proširuje [Premium recurring tok](premium-recurring-payments.md). Jednokratne kupovine ostaju `SINGLE`, bez registracije kartice.

## Šta kupac vidi

Na Premium checkoutu postoje dvije odvojene, početno neoznačene saglasnosti: mjesečna pretplata/uslovi kupovine i **„Saglasan/na sam da AllSecure sačuva moju karticu za automatsku obnovu Premium pretplate.”** Backend zahtijeva obje, pri pripremi i stvarnom slanju početne naplate. Verzija nove saglasnosti i vrijeme prihvatanja čuvaju se uz pokušaj početne uplate; postojećim korisnicima se ne upisuje izmišljena saglasnost.

Na stranici naloga **Pretplata** prikazuje se tip registrovane kartice, prvih šest i posljednje četiri cifre. Podaci dolaze iz potvrde uspješne početne uplate koja odgovara trenutnoj registraciji. Ako neki dio nije dostavljen, prikazuje se napomena; puni broj kartice i CVV/CVC se ne prikupljaju. Za karticu postoji dugme **Obriši karticu** sa dodatnom potvrdom.

Pri prihvaćenom zahtjevu za brisanje zaustavljaju se buduće automatske obnove. Plaćeni period, kvote, istorija uplata i preuzeti materijali ostaju sačuvani. AllSecure mora potvrditi brisanje prije nego što se kartica prikaže kao obrisana. Poslije isteka plaćenog perioda nova aktivacija zahtijeva ponovni unos kartice i novu saglasnost.

## API i obrada rezultata

| Browser ruta | Backend ruta | Sadržaj |
| --- | --- | --- |
| `POST /api/artist/subscription/billing/card-removals` | `POST /artist-subscriptions/billing/card-removals` | `operationKey` UUID, neupotrebljivi hash `cardId`, `consent: true` |
| `GET /api/artist/subscription/billing/card-removals/:operationKey` | `GET /artist-subscriptions/billing/card-removals/:operationKey` | Status zahtjeva samo vlasniku |

Browser koristi postojeću HttpOnly sesiju; POST zahtijeva isti origin i ograničen JSON. Vlasnik, bankarska referenca i bankarski identifikator operacije određuju se na serveru. Javni odgovor ne sadrži referencu kojom se može ponoviti naplata.

Backend šalje potpisani `POST /api/v3/transaction/{apiKey}/deregister` sa `merchantTransactionId` i `referenceUuid` trenutne registracije, prema [AllSecure API v3 dokumentaciji](https://asxgw.com/documentation/apiv3#deregister). Nema iznosa, nove naplate ni isporuke kredita. Zahtjev i odgovor koriste postojeći sanitizovani AllSecure audit.

- `SUCCEEDED`: potvrđen `FINISHED` odgovor, provjereni status ili potpisani callback. Kartica je obrisana.
- `FAILED`: konačno odbijanje, kartica ostaje vidljiva; obnova ostaje isključena. Novi pokušaj traži novu izričitu potvrdu.
- `SUBMITTED`, `PENDING`, `UNKNOWN`: ishod nije konačno potvrđen. Kartica ostaje prikazana, obnova i nova registracija su blokirane. Provjera statusa ne šalje novi Deregister.

Rezervacija operacije i prekid obnove koriste isto zaključavanje naloga kao recurring worker. Nerazriješena naplata blokira brisanje. Isti ključ ili novi paralelni zahtjev za istu karticu vraća postojeću operaciju. Definitivno odbijen zahtjev može se ponoviti novim ključem; timeout se ne ponavlja automatski.

Potpisani `DEREGISTER` callback se obrađuje odvojeno od `DEBIT` poruke. Rezultat mora odgovarati tačnoj operaciji, vrsti transakcije i već vezanom bankarskom UUID-u; ako je referenca prisutna, mora odgovarati kartici. Uspjeh se ne može prepisati kasnijim odbijanjem.

Stara registraciona referenca ostaje kao istorijski podatak zbog identiteta prethodnog recurring perioda. Trajna evidencija brisanja blokira njenu upotrebu u workeru, ručnoj testnoj obnovi, reaktivaciji i promjeni iznosa. Ona nije javno dostupna. Nerazriješen zahtjev se razrješava webhookom ili provjerom statusa iz profila; nema automatskog ponavljanja Deregister poziva.

## Migracija i provjera

Prije pokretanja novog API-ja primijeniti migraciju `20261215150000_premium_saved_card` i generisati Prisma klijent. Migracija dodaje samo tabelu operacija brisanja i dvije nullable kolone saglasnosti. Ne mijenja postojeće kartice, uplate ili plaćene periode. Dana 15. decembra 2026. primijenjena je na izolovanu lokalnu bazu i postojeću zajedničku Railway staging/sandbox bazu, nakon provjere da je jedina migracija na čekanju. Prisma klijent i lokalni backend build su osvježeni. Kod ove izmjene nije pushovan niti deployovan.

Izolovane provjere, bez banke, stvarnog brisanja kartice, maila ili R2:

- `test/premium-billing.api.test.cjs`: 48 testova sa pravim PostgreSQL-om, Nest auth/validacijom i potpisima; uključuje novu saglasnost, Deregister, konkurentnost, timeout, callback, kvote i zaštitu budućih obnova.
- `../web/test/allsecure-checkout.browser.cjs` uz `ARTBOARD_CHECKOUT_BUILD=1`: optimizovani Next build, pravi BFF i sintetički platni sistem; dodatno provjerava obje saglasnosti, prikaz kartice, potvrdu brisanja, greške, izgubljen odgovor, osvježavanje i širine 1440/768/390/320 px.
- API i web TypeScript, postojeće potvrde plaćanja i test granice frontend/server importa.

Za završnu AllSecure provjeru potrebni su nova sandbox Premium uplata sa obje saglasnosti, pregled kartice na profilu i izričito potvrđeno brisanje te iste sandbox kartice. Izolovani testovi ne potvrđuju podršku Deregister operacije na njihovom konkretnom bankarskom konektoru.
