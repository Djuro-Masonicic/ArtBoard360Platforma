# Admin provjera — 18.12.2026.

Izmjene su lokalne; pregled nije objavljen na GitHubu ili produkciji.

## Obuhvat

| Sekcija | Provjera / ponašanje |
| --- | --- |
| Prijava administratora | Pogrešna lozinka, odsustvo/istek tokena i umjetnički token ne omogućavaju admin akcije. Layout šalje neprijavljenog korisnika na `/login`. |
| Pregled | Zajednički sidebar, ista stranica pri navigaciji, paginacija nedavne aktivnosti, broj svih profila iz admin API-ja. |
| Prijave | Javno slanje, čuvanje izmjena, validacija radova/discipline, odobravanje, odbijanje i zaštita od zastarjelog upisa. Odobravanje kreira jedan profil/nalog. Pristupni mail je adresiran podnosiocu; neuspjelo slanje se prikazuje adminu. |
| Dorada prijave | Označavanje radova, privatni link, uklanjanje/zamjena rada i ponovno slanje. Iskorišćen link prestaje da važi. |
| Umjetnici | Zaštićen admin katalog uključuje nacrte i arhivu. Pretražuje ime, javni i nalogov e-mail, disciplinu i tekstove. Skriveni profili ostaju van javnog kataloga. Lista ima paginaciju. Ovo je pregled profila, ne novi admin editor objavljenog profila. |
| Upload rada | Admin može dodati rad izabranom umjetniku. Umjetnički/anonimni token ne može koristiti admin upload; nepostojeći umjetnik i nedostajući fajl se odbijaju. |
| Portfoliji | Lista i detalji, paginacija i admin PDF pregled. Pregled koristi admin rutu, ima vodeni žig i ne kreira izvoz/verziju niti troši korisničku kvotu. Clean export za admina ostaje zabranjen. |
| Kupovine | Lista, detalji i prikaz zamrznutog sadržaja. Opoziv traži potvrdu i pogađa samo linkove konkretne kupovine; ne mijenja uplatu i nije refundacija. Generator kupovina nema PDF isporuku. |
| Zahtjevi za brisanje | Pregled i preuzimanje zahtjeva, zaštita od zastarjelog statusa. Akcija ne briše automatski nalog, radove ili storage; fizičko brisanje nije implementirano ovim pregledom. |
| Poruke / Podešavanja | Označeni moduli u pripremi. Nemaju aktivan inbox ili upis sistemskih podešavanja. |

## Ispravljeni problemi

- Prazan datum je blokirao odobravanje otvorenih oglasa.
- Liste umjetnika i portfolija nijesu imale dostupne naredne stranice.
- Admin umjetnici su koristili javni katalog, sakrivali nacrte/arhivu i nijesu pretraživali e-mail uprkos tekstu polja.
- Admin portfolio preview je pozivao vlasnikovu rutu i prikazivao kontrole namijenjene korisničkom editoru.
- Neispravan UUID portfolija je stizao do baze i završavao greškom 500.
- Kupovine su imale zastarjelu tvrdnju da AllSecure nije aktivan, sirove datume/iznose i neposredan opoziv bez potvrde.
- Greška slanja pristupnog maila nakon odobravanja nije bila vidljiva administratoru.

## Izolacija i testovi

`opportunities.fixture.cjs` kreira jedinstvenu privremenu bazu na lokalnom Docker PostgreSQL-u i briše je u završnom hooku. Pravi Nest kontroleri, guardovi, servisi i Prisma rade nad tom bazom; mail i storage su zamijenjeni memorijskim servisima. Nije instanciran AllSecure checkout niti pokrenuta naplata. Ne koristiti ove testove nad staging/produkcijskom bazom.

```powershell
node --test apps/api/test/admin-functions.api.test.cjs apps/api/test/opportunities.api.test.cjs
node --test apps/web/test/admin-preview-route.test.cjs apps/web/test/admin-artwork-upload.test.cjs
node apps/web/test/admin-admissions.browser.cjs
node apps/web/test/admin-workspace.browser.cjs
node apps/web/test/admin-opportunities.browser.cjs
node apps/web/test/admin-delivery-revoke.browser.cjs
```

Lokalne stvarne admin stranice dodatno se provjeravaju samo čitanjem, na 1440, 768 i 390 px. Ne odobravati stvarne prijave/oglase ili opozivati postojeće isporuke tokom automatizovanog pregleda.

Završni rezultat: 16 API testova (10 za ostale admin funkcije + 6 za oglase), 9 testova proxy ruta, 2 širine za pregled/doradu prijava, 4 širine zajedničke navigacije/paginacije i 2 širine potvrde opoziva. Stvarni lokalni sajt: 12 stranica/detaljnih prikaza × 3 širine = 36 prolaza; anonimni pristup i neispravni parametri takođe prolaze. Backend build i TypeScript provjera frontenda prolaze. Tok testiranja nije slao stvarne mailove, radio naplate ili mijenjao postojeće prijave/oglase/kupovine.
