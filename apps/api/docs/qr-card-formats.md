# QR vizit karte — format i logo

Svaki šablon podržava izbor u koraku **Šablon → Format kartice**:

| Format | Gotova kartica | PDF sa prepustom od 3 mm | PNG, 300 dpi |
| --- | --- | --- | --- |
| Standard | 85 × 55 mm | 91 × 61 mm | 1004 × 650 px |
| Izduženi | 90 × 50 mm | 96 × 56 mm | 1063 × 591 px |

Izbor `config.format` čuva se u draftu i snapshotu verzije. Stari draftovi bez tog polja koriste Standard. Promjena šablona zadržava format. Ranije generisani fajlovi ostaju nepromijenjeni; novi izvozi imaju renderer verziju 5.

`packages/qr-card-renderer/formats.cjs` određuje fizičke dimenzije, prepust i rezoluciju za editor i generator. Izduženi format koristi zasebne rasporede u `wide.cjs`; QR, fotografije i logo ne razvlače se da popune drugačiji odnos stranica. PDF zadržava dvije strane, TrimBox, BleedBox, oznake reza i link profila. PNG ne sadrži prepust ili oznake reza.

Svijetle kartice koriste zvanični logo sa crnim natpisom i gradijentnim znakom. Tamne zadržavaju bijeli natpis radi kontrasta. Ovo podešavanje ne pokreće grupni izvoz niti mijenja kvote i naplatu.

Provjere: `node --test apps/web/test/qr-basic.test.cjs apps/web/test/qr-formats.test.cjs` i `node apps/web/test/qr-crop.browser.cjs`. Testovi koriste sintetičke podatke, provjeravaju dekodiranje stvarnih PNG/PDF QR kodova i ne pišu u bazu ili storage korisnika.
