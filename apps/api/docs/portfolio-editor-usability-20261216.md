# Portfolio editor: upotrebljivost i pregled

- Lista draftova više nema filtere starih šablona. Uz svaki draft postoji brisanje sa potvrdom. API provjerava vlasnika, DRAFT status i istoriju izvoza; briše samo nezavisne fajlove tog portfolija, nikada izvorne radove sa profila.
- Datum rođenja automatski umeće tačke tokom unosa cifara. Podržani su brisanje, izmjena u sredini i lijepljenje datuma; validacija kalendara i zabrana budućeg datuma ostaju.
- Izbor radova i uređivanje kolekcije su preko cijelog ekrana. Pretraga i dugme za potvrdu imaju stalno mjesto, dok se sadržaj zasebno skroluje. Naslovna slika bira se iz galerije.
- Isključen rad ostaje sačuvan, ali je ponovo dostupan za dodavanje. Oznaka uključenosti prati i izbor rada i izbor grupe. Premještanje koristi isto postojeće server pravilo bez duplikata i ručnih metapodataka; potvrda je unutar modala.
- Detalji radova mogu se grupisati po kolekcijama. Izmjene portfolija ne mijenjaju izvorni profil.
- Postoji jedan stalno montiran PDF pregled za sve tabove, uključujući Izvoz. Prethodne stranice ostaju prikazane tokom osvježavanja, a već pregledani dizajni koriste memorijski keš (do šest pregleda, ukupno 8 MB). Nema čuvanja ni trošenja kvote za pregled.
- Server dijeli paralelna učitavanja iste slike, učitava najviše četiri slike odjednom i koristi ograničen memorijski keš slika (32 MB, 30 sekundi). Preview i finalni PDF koriste isti renderer i iste slikovne podatke.
- Generisanje prvo eksplicitno čuva izmjene, pa pravi PDF i automatski pokreće preuzimanje. Nove kupovine i trošenje kvote i dalje idu kroz postojeća server pravila; greška preuzimanja ne gubi sačuvanu verziju.
- Kratak CV koristi jednu stranu. Potrebna visina mjeri se stvarnim PDF fontom; duži sadržaj dobija dodatne strane, bez smanjivanja fonta ili odsijecanja stavki.
- Zajedničke granice u `@artboard/portfolio-document-plan`: ime 160 znakova, naziv rada 180, biografija 6000, umjetnički iskaz 1200, opis rada 2000, opis kolekcije 4000. Preporuke su kraće (iskaz oko 60 riječi, opis rada oko 40).
- CV dozvoljava 20 stavki po oblasti, 240 znakova po kratkom polju, 1500 po opisu, 500 po linku i 2000 za vještine/programe. Ukupan CV ima najviše 30.000 znakova. Brojači i validacija koriste iste granice; postojeći tekst se ne skraćuje automatski.

Provjere su izolovane od stvarnih naplata i korisničkih zapisa: `portfolio-usability.browser.cjs`, `portfolio-interface.browser.cjs`, `portfolio-screen-preview.browser.cjs`, `portfolio-image-cache.test.cjs`, `portfolio-draft-deletion.test.cjs` i PDF/CV preview regresije.
