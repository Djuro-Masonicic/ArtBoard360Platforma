# Podešavanje ArtBoard početne stranice

ArtBoard početna i javne ArtBoard stranice dijele tipografske vrijednosti iz `apps/web/app/artboard/typography.css`. ArtStudio početna koristi iste varijable za težine fontova i razmake slova, uz svoje veličine fontova i prored. Dashboardi, editori i PDF/PNG šabloni imaju zasebne stilove.

## Tipografija

Zajedničke vrijednosti su na početku `apps/web/app/artboard/typography.css`. Promijeni ih tu da bi se promjena prenijela na početnu i ostale javne ArtBoard stranice. Varijable `--ab-home-*` u `artboard-home.css` su aliasi tih vrijednosti i mogu služiti za izuzetke samo na početnoj.

| Uloga | Varijabla | Vrijednost |
| --- | --- | --- |
| Eyebrow / mala oznaka iznad naslova | `--ab-type-eyebrow-weight` | `700` |
| Razmak slova eyebrow oznaka | `--ab-type-eyebrow-spacing` | `0.5px` |
| Naslovi | `--ab-type-heading-weight` | `700` |
| Razmak slova hero naslova | `--ab-type-hero-spacing` | `-0.035em` |
| Razmak slova glavnih naslova sekcija | `--ab-type-heading-spacing` | `-0.038em` |
| Razmak slova naslova kartica | `--ab-type-card-spacing` | `-0.025em` |
| Opisni tekst, citati i liste pogodnosti | `--ab-type-body-weight` | `500` |
| Razmak slova body teksta | `--ab-type-body-spacing` | `0px` |
| Posebno istaknuti tekst / imena umjetnika | `--ab-type-emphasis-weight` | `600` |
| CTA | `--ab-type-cta-weight` | `700` |
| Razmak slova CTA | `--ab-type-cta-spacing` | `0.3px` |

ArtStudio povezivanje nalazi se u `apps/web/components/art-studio-home.module.css`: osnovna težina koristi zajednički body token, a blok pri kraju fajla mapira naslove, body, eyebrow i CTA na zajedničke varijable. Eyebrow pravila uključuju oznake projekata, uloge članova tima, statistiku i male kontakt oznake. Veličine fontova, prored, boje i hover animacije se ovim povezivanjem ne mijenjaju. Identitet na umjetničkim karticama zadržava težinu 600, a discipline 500 / 0,5 px.

Hero naslovi i brojke u sekciji statistike koriste `--ab-type-hero-size: clamp(34px, 5.4vw, 68px)` (alias početne: `--ab-home-hero-font-size`). Promjenom te varijable mijenjaju se zajedno i na desktopu i na telefonu.

| Uloga | Zajednička veličina |
| --- | --- |
| Naslov stranice | `--ab-type-hero-size`: `clamp(34px, 5.4vw, 68px)` |
| Glavni naslov sekcije | `--ab-type-section-size`: `clamp(32px, 5vw, 65px)` |
| Naslov panela, paketa, pravnog člana | `--ab-type-panel-size`: `clamp(21px, 2vw, 30px)` |
| Naslov kartice | `--ab-type-card-size`: `clamp(18px, 1.8vw, 25px)` |
| Uvodni tekst | `--ab-type-lead-size`: `clamp(15px, 1.35vw, 18px)` |
| Osnovni tekst | `--ab-type-body-size`: `15px` |
| Napomena i CTA | `12.5px` |
| Eyebrow | `11px` |

Javne rute bira `apps/web/lib/artboard-public-typography.ts`, a `SiteChrome` dodaje `data-ab-public-type`. Tako CSS ne može zahvatiti dashboard, `/generator`, `/qr-vizit-karta`, Portfolio Builder editor, preview, download ili admin. Javne stranice uključuju umjetnike i profile, oglase i objavu oglasa, pakete, Portfolio Builder ulaznu stranicu, kontakt, pravila, prijavu, pristup nalogu i stranice pretplate/plaćanja. Engleski aliasi profila koriste ista pravila.

Posebne uloge se označavaju atributom `data-ab-type`: `section-title`, `panel-title`, `card-title`, `lead`, `body`, `caption`, `eyebrow`, `cta`, `price` ili `stats`. Naslov u kartici ili formi ostaje manji od glavnog naslova sekcije.

Javne stranice koriste zajedničku skalu prema ulozi teksta; pojedine sekcije početne zadržavaju ranije odobrene izuzetke, uključujući naslov Oglasne table. Cijene koriste težinu 600, a identitet na karticama umjetnika zadržava posebne stilove. Nova eyebrow oznaka na javnim stranicama može koristiti klasu koja sadrži `eyebrow` ili atribut `data-ab-type="eyebrow"`.

## Učitavanje i prikaz fontova

U `apps/web/app/artboard/typography.css` su i dvije varijable koje upravljaju prikazom fontova na javnim ArtStudio i ArtBoard stranicama:

- `--public-font-smoothing: auto`: podrazumijevano zaglađivanje sistema; uklanja razliku između sekcija koje su ranije forsirale `antialiased` i onih koje nijesu.
- `--public-font-synthesis-weight: none`: browser ne pravi vještačko podebljavanje; pravi kurziv ostaje dostupan.

`usesPublicFontRendering()` u `apps/web/lib/artboard-public-typography.ts` bira javne rute. `SiteChrome` dodaje atribut `data-public-font-rendering` oko javnog sadržaja, headera i footera. Ovo pravilo ne mijenja veličinu, težinu, prored ili razmak slova. Dashboard i editori ne dobijaju taj atribut.

`apps/web/app/layout.tsx` koristi jednu Alcyone porodicu i svih osam normalnih i osam kurzivnih težina. Normalni Medium 500 i Bold 700 izdvojeni su u prioritetni `next/font/local` poziv kako bi ih produkcija predučitala, bez predučitavanja ostalih 14 fajlova ili dupliranja tih težina. `display: swap` i postojeći fallback ostaju isti. Prioritet učitavanja je u zajedničkom root layoutu; pravila zaglađivanja ostaju ograničena na javne stranice. Preload linkovi se provjeravaju u standardnom produkcionom Turbopack buildu. Lokalni Windows webpack build u ovoj provjeri nije emitovao font manifest, pa na njemu preload nije potvrđen; fontovi su se učitali kroz CSS.

Provjera: `node apps/web/test/public-font-rendering.browser.cjs`. Za lokalno pokrenut produkcioni build postaviti `ARTBOARD_WEB_URL` na njegovu adresu i `ARTBOARD_EXPECT_FONT_PRELOAD=1`. Test provjerava scope, predučitavanje i svih 16 stvarno korišćenih fontova preko Chrome DevTools protokola. Prikaz na stvarnom Mac/Safari uređaju treba dodatno vizuelno potvrditi; zaglađivanje različitih operativnih sistema ne može garantovati identične piksele.

## Bijeli gradijent u hero sekciji

Na početku `artboard-home.css` nalaze se trenutne vrijednosti:

```css
--ab-hero-mist-width: 59%;
--ab-hero-mist-height: 94%;
--ab-hero-mist-core: 44%;
--ab-hero-mist-fade: 55%;
--ab-hero-mist-edge: 77%;
```

- `width`: horizontalni poluprečnik gradijenta; povećaj, recimo, sa `54%` na `60%` za širu bijelu zonu.
- `height`: vertikalni poluprečnik; povećaj ako treba više bijele zone iznad i ispod teksta.
- `core`: do koje tačke gradijenta bijela ostaje skoro potpuno neprozirna. Veća vrijednost bolje skriva radove iza teksta.
- `fade` i `edge`: položaji prelaza ka providnom rubu. Zadrži `core < fade < edge < 100%`.

Selektor `.artboard-platform-page .artboard-redesign-hero::after` u istom fajlu sadrži `radial-gradient()`. Tu se podešavaju boja, providnost `rgba()` i centar `at 50% 48%`.

Telefon ima zasebne vrijednosti u `@media (max-width: 640px)`: širina `88%`, visina `48%`, jezgro `48%`. One nadjačavaju početne vrijednosti na toj širini, pa njih mijenjaj za mobilni prikaz.

## Gustina i raspored radova

`apps/web/lib/artboard-hero.ts` sadrži `artBoardHeroCardPaths`: 28 putanja izlaska radova. Broj radova koji početna traži izvodi se iz dužine tog niza (`ARTBOARD_HERO_ARTWORK_COUNT`), bez ponavljanja slika ako ih nema dovoljno u izvoru.

- Dodaj putanju u niz za više radova na desktopu ili ukloni putanju za manje.
- `x`, `y` i `rotate` određuju završni položaj i rotaciju na desktopu; `mobileX` i `mobileY` određuju položaj na telefonu.
- Do 640 px limit je postavljen na 30 kartica, ali se prikazuje najviše onoliko koliko postoji putanja i dostupnih radova (trenutno 28 putanja). Za promjenu limita uskladi `ARTBOARD_HERO_MOBILE_ARTWORK_COUNT` sa CSS pravilom `:nth-child(n + 31)`; broj u tom selektoru mora biti za jedan veći od limita.

Animacija ravnomjerno raspoređuje kartice kroz ciklus od 8,4 sekunde, posebno za desktop i telefon. Van ekrana i u neaktivnom tabu animacije ostaju pauzirane. Kada je uključeno smanjeno kretanje, radovi su statični.
