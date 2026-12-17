# Pregled i dorada prijava umjetnika

Admin pregled `/admin/admissions/:id` ima šest slobodno dostupnih cjelina. Prebacivanje čuva lokalne izmjene; `Sačuvaj izmjene` ih upisuje. Odobravanje i odbijanje traže posebnu potvrdu. Javni profil se kreira samo odobravanjem.

Sve admin stranice dijele navigacioni sidebar kroz `/admin/layout.tsx`; interni linkovi ostaju u istom tabu. Admin okvir nema javni footer niti link ka javnom sajtu. Na pregledu platforme prijave i portfoliji imaju zasebnu paginaciju (po četiri stavke), uz očuvanje stranice druge liste. Fotografije se prikazuju cijele, a klik otvara uvećani pregled.

## Jedan problematičan rad

1. U **Radovi i fotografije** označiti **Zatraži izmjenu** na radu.
2. U **Odluka i napomene** napisati preciznu poruku umjetniku.
3. Potvrditi **Pošalji zahtjev za izmjene**. Prije slanja se čuvaju izmjene prijave.
4. Umjetnik dobija privatni link `/prijava/ispravka#TOKEN`. Ostali podaci se ne unose ponovo. Označeni radovi se uklanjaju, a po potrebi dodaju zamjenski JPG/PNG fajlovi (ukupno 6–25 radova).
5. Poslije slanja ista prijava je ponovo na pregledu; admin vidi vrijeme ispravke i odgovor umjetnika. Nema automatskog odobravanja.

Prijava u bazi ostaje `PENDING`; novi admin interfejs prikazuje `Tražene izmjene` dok postoji otvoren zahtjev. Time se čuva kompatibilnost sa starim backendom.

## Podaci i isporuka

- Nova, dodatna migracija: `20261217160000_submission_corrections`. Ne mijenja postojeće prijave, naloge ili naplate.
- Prije korišćenja novog toka izvršiti standardni Prisma deployment migracija na odgovarajućoj bazi i generisati Prisma client. Frontend i backend moraju sadržati nove rute.
- Token od 256 bita je u fragmentu linka, ne u URL-u API zahtjeva. U bazi se čuva samo SHA-256 hash. Link važi sedam dana, jednokratan je i prestaje važiti zamjenom zahtjeva, promjenom e-maila ili odobravanjem/odbijanjem prijave.
- Status prihvatanja maila čuva se odvojeno. Ako slanje ne uspije, admin vidi da poruka nije poslata i može ponovo poslati zahtjev sa novim linkom.
- Mail koristi postojeće ArtBoard brendiranje i poštuje postojeći `EMAIL_TEST_RECIPIENT` za testno preusmjeravanje; nema BCC kopije namijenjene naplatama.
- Nova javna ruta ne otkriva kontakt, interne napomene, token hash niti interne storage putanje. Upload zahtijeva važeći token prije čitanja fajlova. Korekcije i admin odluke koriste isti lock, a neuspjeli uploadi se čiste.

## Provjera bez stvarnih mailova

`apps/api/test/submission-revisions.api.test.cjs` koristi samo lokalnu `artboard_recurring_test` bazu i lažne storage/mail servise. `apps/web/test/admin-admissions.browser.cjs` provjerava desktop i mobilni interfejs sa lažnim API-jem.
