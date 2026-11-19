# ArtBoard početna — optimizacija 19.11.2026.

Opseg je isključivo `/artboard` i komponente koje ta stranica koristi. Nijesu mijenjani CSS, tipografija, boje, dimenzije, rezolucija slika, trajanja vidljivih animacija, backend, baza ili storage. Zajednički header, footer i druge stranice nijesu mijenjani.

## Promjene

1. Galerija umjetnika ne renderuje skrivene hover slike svih 50 kartica pri početnom učitavanju. Priprema ih kada se kartica približi viewportu, odnosno pri hoveru/fokusu. Osnovna slika ostaje u SSR HTML-u, a svih šest rezervnih radova po umjetniku ostaje u podacima radi postojećeg fallbacka.
2. Auto-scroll galerije zakazuje `requestAnimationFrame` samo dok je galerija vidljiva i aktivna. Za vrijeme pauze nakon ručnog korišćenja koristi jedan timeout. Hover, izlazak iz viewporta, skriven tab i reduced motion zaustavljaju petlju. Brzina ostaje 0.035 px/ms; smjenjivanje radova ostaje na 900 ms.
3. Širina beskonačne galerije prati se preko `ResizeObserver`, umjesto čitanja `scrollWidth` u svakom scroll događaju.
4. Slike u donjoj sekciji verifikacije koriste lazy učitavanje. Stranica šalje osam radova koje taj prikaz koristi, umjesto 18 od kojih je deset ostajalo neiskorišćeno. U hero sekciji ostaje svih 18 radova.
5. Browser dobija podatke o avatarima samo autora osam postojećih utisaka. Spisak autora dijele server i komponenta, da ne nastanu različite liste. Tekstovi i postojeći fallback avatari ostaju isti.
6. Statična sekcija „Zašto ArtBoard” renderuje se na serveru umjesto zasebne client granice. Uklonjene su nekorišćene lokalne demo funkcije sa stranice. Slike pregleda alata koriste asinhrono dekodiranje.

## Mjerenje

Lokalni Next development server, Chrome, viewport 1440×1000. CPU mjerenje koristi 4× usporenje i uzorke od približno dvije sekunde. Rezultati nijesu produkcioni Lighthouse rezultat niti garancija za svaki uređaj. Dinamičan izbor umjetnika može malo promijeniti veličinu pojedinačnog odgovora.

| Mjera | Prije | Poslije |
| --- | ---: | ---: |
| Nekompresovan HTML/RSC odgovor | 306770 B | 273702 B, približno 10.8% manje |
| Početni `img` elementi u galeriji | 250 | 100, 60% manje |
| Početni `img` elementi na ArtBoard sadržaju | 304 | 154 |
| Elementi ArtBoard sadržaja u DOM-u | 1913 | 1763 |
| Gallery RAF callbackovi dok je hero u viewportu | 112 u uzorku | 0 |
| Gallery RAF callbackovi dok su discipline u viewportu | 154 u uzorku | 0 |
| Gallery RAF callbackovi dok je galerija vidljiva | 69 u uzorku | 71, normalan rad se nastavlja |

Broj slikovnih elemenata nije isto što i broj prikazanih radova ili količina mrežnog transfera. U početnom mjerenju broj završenih image resource zahtjeva bio je isti (21); ne tvrdimo smanjenje početnog transfera od 60%. Glavni dobitak je manje skrivenih elemenata i odložena priprema galerijskih slika.

U lokalnom 4× CPU uzorku p95 razmak frameova u galeriji bio je 49.9 ms prije i 41.7 ms poslije, a u sekciji disciplina 25.0 ms prije i 16.7 ms poslije. To su pojedinačni uzorci, pa se prednost prvenstveno dokazuje uklonjenim radom van viewporta, manjim početnim DOM-om i odgovorom.

## Očuvanje izgleda

- Poređene su širine, visine i pozicije svih glavnih sekcija na 1440 i 390 px: jednake prije i poslije.
- Poređeni su tekstovi, veličine, težine, letter-spacing i line-height naslova, opisa i veza: jednaki prije i poslije.
- Screenshot poređenje koristi isti izabrani profil u galeriji i reduced motion. Nasumični radovi u hero sekciji i bočnim orbitama maskirani su radi ponovljivosti; njihov broj i geometrija provjereni su zasebno.
- Na mobilnom snimku nema različitih piksela iznad tolerancije od 8 nivoa po RGB kanalu; na desktopu postoji 17 takvih piksela od oko 16.1 miliona (oko 0.0001%).
- Izvorne slike nijesu kompresovane, skalirane ili zamijenjene. Gradijenti i CSS animacije ostaju postojeći.

## Provjere

- Web TypeScript: prošao (`tsc --noEmit --incremental false`).
- `artboard-motion.browser.cjs`: pauziranje van ekrana, povratak, skriven tab, desktop/mobilni raspored i 25 ikonica disciplina.
- `artboard-home-optimization.browser.cjs`: odložene hover slike, broj hero/orbit/utisak elemenata, auto-scroll, hover/fokus, skriven tab, povratak u viewport, pretraga i prazni rezultati, tabovi alata, FAQ, strelice utisaka, reduced motion, mobilni prikaz i rezervne slike nakon simuliranih grešaka učitavanja.
- Nijesu pokretane kupovine, migracije, izmjene podataka, upload ili brisanje fajlova.

## Izmijenjeni fajlovi

- `apps/web/app/artboard/page.tsx`
- `apps/web/components/artboard-community-section.tsx`
- `apps/web/components/artboard-testimonials-section.tsx`
- `apps/web/components/artboard-testimonial-authors.ts` — novi zajednički spisak za ArtBoard utiske
- `apps/web/components/artboard-why-section.tsx`
- `apps/web/components/artboard-verification-side-orbits.tsx`
- `apps/web/components/artboard-tools-section.tsx`
- `apps/web/test/artboard-home-optimization.browser.cjs` — novi browser test
- ovaj izvještaj

Sirova mjerenja i snimci nalaze se u `.tmp/visual-refresh/artboard-opt-before*` i `artboard-opt-after*`.

Preostali trošak su postojeći vidljivi gradijenti, animacije i veličine izvornih fotografija. Njihov izgled i kvalitet nijesu mijenjani radi boljih brojki. Dinamični podaci ostaju svježi; nije uveden cache koji bi odlagao prikaz izmjena umjetnika.
