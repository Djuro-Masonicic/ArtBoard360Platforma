# Portfolio pregled po stranicama — 17. 12. 2026.

## Ponašanje

Pregled i završni izvoz koriste isti PDFKit renderer. Browser više ne čeka generisanje i rasterizaciju cijelog portfolija prije prve stranice. Prvo dobija mali JSON manifest sa stvarnim brojem fizičkih stranica, njihovim vrstama i zaštićenim adresama JPEG slika. Slike se pripremaju i učitavaju tek kada su blizu vidljivog dijela pregleda; najviše dvije istovremeno.

Za šest aktuelnih stilova server razdvaja logičke cjeline: naslovnu, profil, izdvojene radove, kolekciju, pojedinačni rad, CV i kontakt. Jedna cjelina može imati više fizičkih stranica. Brzi prolaz kroz isti tekstualni raspored, bez slika, određuje stvarne nastavke i numeraciju. Nakon toga se renderuje samo tražena cjelina, a rasterizuje samo tražena fizička stranica.

Rezultati se privremeno keširaju prema podacima koji utiču na odgovarajuću cjelinu. Promjena opisa jednog rada ne mijenja adresu i piksele ostalih stranica. Ako duži CV ili biografija dodaju stranice, narednim cjelinama osvježava se numeracija. Izbor drugog stila zahtijeva novi raspored, ali se već prikazani pregled zadržava dok novi ne bude spreman.

Naslijeđeni i miješani šabloni koriste konzervativan pristup: privatno se generiše i kešira cijeli dokument da bi ostali ispravni raspored i brojevi, a korisniku se i dalje šalju samo tražene označene slike. Oni nemaju istu granularnost regenerisanja kao šest aktuelnih stilova.

Uploadovane fotografije ne šalju se ponovo uz svaku promjenu teksta. Server vraća privremene neprozirne reference na obrađene slike; klijent ih koristi samo za pregled. Ako referenca istekne, klijent jednom ponavlja zahtjev sa originalnim fajlovima. Čuvanje drafta i kupovina koriste postojeće slanje stvarnih fajlova.

## Zaštita pregleda

- Premium vlasnik dobija čiste slike ekranskog pregleda, nezavisno od preostale kvote. Status i rok važenja se provjeravaju iz baze na serveru; ostali nalozi i gosti dobijaju ponavljajući žig iz Detaljnog pregleda. Pregled ne troši kvotu, a PDF datoteka i dalje nastaje samo kroz postojeći izvoz.
- PDF bufferi i izvorni PDF objekti ne napuštaju server kroz preview endpointe. Premium dobija JPEG slike ograničene rezolucije bez žiga, a ne izvorni dokument.
- Vodeni žig je ugrađen u piksele JPEG slike. Uklanjanje DOM elementa, CSS-a ili sloja u PDF čitaču ne uklanja ga.
- Uobičajeni i Detaljni pregled koriste isti ponavljajući neutralni žig kada korisnik nema Premium pristup.
- Owner slika traži prijavljenu sesiju i token vezan za isti nalog. Guest slika ima zasebnu nepredvidivu capability adresu; owner token ne radi na guest endpointu i obratno.
- Preview odgovori imaju `Cache-Control: no-store` (slike dodatno `private`), `X-Content-Type-Options: nosniff` i tačan boolean `X-Portfolio-Watermarked`. Klijent prihvata samo dozvoljene preview adrese i JPEG odgovore sa ovom oznakom. Za goste je obavezno `true`.
- Ključevi keša i tokeni slika razdvajaju čistu i označenu verziju. Ruta vlasničke slike ponovo provjerava Premium pristup, uključujući istek, suspenziju i otkazivanje na kraju važećeg perioda, prije posluživanja čistih piksela iz keša. Već dostavljene slike ekrana korisnik može sačuvati; ne šalju se izvorni PDF, tekstualni slojevi ili pune rezolucije radova.
- Privremene upload reference prihvataju se isključivo u preview postupku; ne daju pristup tuđim slikama niti pravo na završni izvoz.
- Prazni Builder (`/portfolio-builder/new`) takođe koristi server provjeru prijave: proxy šalje autentifikovani pregled na zasebnu zaštićenu `standalone-preview` operaciju. Slike i upload reference ostaju vezane za prijavljeni nalog. Bez prijave ili sa isteklom sesijom koristi se označeni gostujući pregled. Checkout i kupovina ostaju odvojeni.

Prikazane označene slike mogu se sačuvati ili fotografisati, kao svaki sadržaj na ekranu. Ova zaštita sprečava preuzimanje čistog izvornog PDF-a kroz pregled; nije obećanje da je snimak ekrana nemoguć. Postojeći postupak završnog izvoza, provjera prava i potrošnja kvote ostaju odvojeni. Postojeći razvojni testni izvoz i dalje je ograničen na development okruženje.

## Keš i kapacitet

Server: TTL 10 minuta, najviše 64 MB snapshotova / 32 dokumenta, 32 MB rasterizovanih slika, 16 MB privatnih PDF segmenata i 32 MB privremenih uploadova. Ograničeni su broj zapisa, broj zahtjeva na čekanju i paralelni teški poslovi. Duplirani zahtjevi za isti segment spajaju se. Browser zadržava do 16 MB dekodiranih JPEG blobova i ograničen broj manifesta.

Keš je privatan i memorijski, bez upisa u bazu ili javni storage. Trenutna implementacija zahtijeva jedan API proces odnosno vezivanje svih zahtjeva sesije za isti proces. Za više API replika ili PM2/Node cluster potreban je zajednički privatni keš i zajednički potpis tokena, ili odgovarajuće session affinity rutiranje. Restart/istek na jednom procesu vraća klijenta kroz osvježavanje manifesta i ponovno slanje slika.

`Server-Timing` razdvaja raspored, generisanje PDF cjeline, rasterizaciju i cache hit. Prvi zahtjev nakon pokretanja procesa uključuje zagrijavanje fontova i PDF renderera i može biti sporiji.

## Provjere

- Pikseli svih fizičkih stranica šest stilova porede se sa cjelovitim PDF-om istog renderera, sa žigom. Provjeravaju se CV nastavci, numeracija, zasebne zavisnosti radova i kontakta, Letter/Serif, naslijeđeni i miješani dizajni.
- Izolovani HTTP testovi provjeravaju autentikaciju, vlasništvo, razdvajanje owner/guest tokena, označene JPEG odgovore, upload reference i zabranu njihove upotrebe pri čuvanju/kupovini.
- Browser testovi provjeravaju učitavanje vidljivih stranica, očuvanje već učitanih slika, šest galerija stilova, najviše dva paralelna preuzimanja, istek upload reference i mobilni raspored. Postojeće kontrole Buildera, Detaljnog pregleda i Izvoza imaju regresione provjere.
- Stvarni lokalni Next + API test: portfolio od 12 fizičkih stranica prvo je zatražio dvije vidljive slike. Poslije slanja devet fotografija, izmjena teksta i otvaranje Detaljnog pregleda slali su nula novih image fajlova. Svi preview odgovori bili su v2/200 i označeni JPEG; nije bilo grešaka niti poziva naplati. Test je blokirao upise u bazu i kupovinu.
- Web TypeScript i API build provjereni su bez prekidanja lokalnog Next dev servera. Puni Next production build nije pokretan nad njegovim aktivnim `.next` direktorijumom.

Kontrolisani benchmark i lokalni rezultati su u `.tmp/preview-paging/benchmark.json` i `runtime-results.json`; test logovi su `.tmp/preview-paging-*.log`. Benchmark koristi 16 stranica i lokalne testne slike; ne predstavlja garanciju mrežnog vremena za produkciju.

Posljednje mjerenje bez drugih paralelnih testova:

| Postupak | Vrijeme |
| --- | ---: |
| Prethodno: cijeli PDF + rasterizacija svih 16 stranica | 3.877 ms |
| Novo: prvi manifest + prva stranica | 1.295 ms |
| Ponovljeni manifest iz keša | 4 ms |
| Izmjena jednog rada: manifest + slika izmijenjene stranice | 312 ms |

Prvi manifest nema keš dokumenta, ali u ovom poređenju slijedi poslije prethodnog postupka, tako da su fontovi i PDF.js već inicijalizovani. Rezultat zato nije poređenje dva potpuno hladna server procesa. Na stvarnom lokalnom API-ju prvi JPEG nakon pokretanja bio je sporiji; naredni su se pripremali u približno 240–695 ms.

Završno: 35 postojećih PDF dizajn testova, 5 novih testova segmentacije/keša, 14 CV/policy provjera i izolovani HTTP test prolaze. Browser provjere prolaze: 6 za nove stranice, 11 za Detaljni pregled, 13 za Builder i 12 za zajednički prikaz. Web TypeScript i API build prolaze.

Nijesu rađeni produkcioni deployment, naplata, slanje mailova ili git push.

## Dodatna provjera osvježavanja

Proširena browser provjera je prije ispravke pokazala da se poslije izmjene jednog rada 15 neizmijenjenih stranica privremeno uklanja iz DOM-a pa vraća preko DocumentFragment-a. HTTP zahtjeva, novih `src` vrijednosti i `load` događaja za te slike nije bilo, ali je ponovno povezivanje moglo remetiti raspored i scroll anchoring.

Prikaz sada zadržava iste čvorove na istom mjestu i mijenja samo potrebne stranice. Observer ostaje aktivan između manifesta: učitavanja neizmijenjenih slika koja su u toku nastavljaju se, a prekidaju se samo zahtjevi uklonjenih stranica. Poruka o osvježavanju ima rezervisano mjesto da njeno prikazivanje ne pomjera dokument.

Zavisnosti naslovne i kontakta više ne uključuju kompletan tekst biografije. Naslovna i dalje prati prisustvo biografije/mota/opisa rada zbog sadržaja magazinske naslovne; duži tekst koji doda fizičke stranice i dalje mijenja numeraciju narednih stranica.

Rezultat browser testa za 15 neizmijenjenih stranica: **0 DOM uklanjanja, 0 promjena `src`, 0 `load` događaja i 0 novih zahtjeva za slike**. Posebno prolaze promjena naslovne u Detaljnom pregledu i izmjena dok se prethodne slike još učitavaju. Ukupno osam proširenih browser provjera, 12 provjera zajedničkog prikaza, 11 Detaljnog pregleda i web TypeScript prolaze.

Stvarni lokalni API sa sedam stranica: promjena rada, CV teksta, naslovne ili kratke biografije mijenja po jednu stranicu; promjena internog naziva drafta ne mijenja nijednu; ime umjetnika koje se nalazi i u footeru i izbor drugog stila mijenjaju svih sedam. Za promjenu se provjerava manifest cijelog dokumenta; neizmijenjene slike se ne preuzimaju ponovo. Rezultati su u `.tmp/preview-paging/refresh-api-results.json` i `.tmp/preview-paging-refresh-regression.log`.
