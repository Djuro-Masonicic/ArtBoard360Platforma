# ArtBoard — lokalna procjena VPS kapaciteta, 4. novembar 2026.

## Zaključak za kupovinu

Završen je i **Linux test sa zajedničkim limitom od 4 CPU / 7 GiB, bez swapa**:
100 virtuelnih korisnika tokom 30 minuta, uz periodične stvarne izvoze i privatno
preuzimanje. Svih 87.052 zahtjeva dugog opterećenja prošlo je bez HTTP grešaka;
interne API 5xx: **0**. p95: **180 ms**, vrh cijelog cgroup-a: **3,94 GiB**.

**4 vCPU / 8 GB RAM-a je razumna početna konfiguracija** za testiranu mješavinu
posjeta i povremenih izvoza. Oko 1 GiB budžeta ostavljen je za sistem; varijanta
6 vCPU / 12 GB daje dodatnu rezervu. Ovo nije dokaz za 100 istovremenih generisanja.
Stvarni OVH CPU, disk i mreža nijesu izmjereni: prije godišnjeg zakupa preporučujem
probni mjesec i poređenje istog scenarija na tom VPS-u. Detalji Linux dopune su niže.

U ranijem Windows prolazu ravnomjerno raspoređenih 100 korisnika prošlo je bez grešaka, i uz
portfolio/Slider renderovanje. Nagli dolazak 100 korisnika na istu dinamičku
stranicu izazvao je isteke čekanja na transakcije. Taj scenario **nije prošao**
kao test stabilnosti. Nabavka više RAM-a sama ne potvrđuje rješenje ovih grešaka.

## Okruženje i izolacija

- Windows 11, Intel i5-12450H, 12 logičkih procesora, približno 15,7 GiB fizičkog RAM-a.
- Produkcioni API build i zaseban kompletan produkcioni Next.js 16.2.6 webpack build.
- API i Next su Windows procesi bez hardverskih CPU/RAM limita.
- Zaseban PostgreSQL 16 Docker kontejner: **1 CPU / 768 MiB**, loopback port 55439.
- Svaki pokušaj kreira novi kontejner i praznu bazu `artboard_capacity` u njemu.
  Cijeli postojeći lanac migracija uspješno je primijenjen samo na tu bazu.
- 100 testnih Premium naloga, 3.000 izvornih radova, 100 privatnih portfolija sa
  po 12 snapshot radova. Potvrđeno da Next profil prikazuje ime iz testne baze.
- Ni `.env` ni produkciona baza nijesu korišćeni. Storage ima nevažeće testne
  kredencijale. Generatori koriste lokalne sintetičke slike u memoriji.
- Nema R2, email, bankarskih ili produkcionih upisa/brisanja. Testni kontejneri
  i procesi su zaustavljeni; lokalni testni artefakti ostavljeni su za pregled.

## Opterećenje

Virtuelni korisnik ima najviše jedan aktivan zahtjev, zatim pravi pauzu od
1,5–2,5 sekunde. Mješavina: 30% ArtBoard HTML, 20% javni profil HTML, 20% API
lista umjetnika, 10% autentifikovani dashboard, 10% čitanje privatnog portfolija,
10% promjena korisničke teme. Nije pokrenuto 100 stvarnih browsera; JS hidracija,
slike, CSS i mrežni saobraćaj preko CDN-a nijesu dio ovog HTTP opterećenja.

### Kratke navale — prvi završeni prolaz

Svi korisnici počinju na `/artboard` u intervalu od jedne sekunde. Faze traju
oko 30 sekundi, uz završavanje započetih zahtjeva.

| Korisnici | Zahtjevi | p95 odgovora | Vrh radnog skupa API + Next |
| --- | ---: | ---: | ---: |
| 10 | 146 | 188 ms | 502 MiB |
| 25 | 367 | 289 ms | 798 MiB |
| 50 | 682 | 982 ms | 1.285 MiB |
| 100 | 1.167 | 2.254 ms | 1.431 MiB |
| 100 + dva rendera | 1.339 | 3.699 ms | 2.464 MiB |

Spoljašnji HTTP statusi bili su 200, ali log sadrži **287 obrađenih internih
izuzetaka**, pretežno Prisma P2028: `Unable to start a transaction in the given
time`. Broj ponovljenih poruka u logu nije broj nezavisnih grešaka. Next može
vratiti HTTP 200 sa rezervnim prikazom kada API ne uspije; zbog toga ovaj
prolaz nije dokaz stabilnosti na 100 korisnika.

Prvi runner još nije imao brojanje API 5xx po fazama, pa se greške iz tog
prolaza ne mogu precizno pripisati svakoj fazi. Izvještaj ne proglašava sve
HTTP 200 odgovore potpuno ispravnim. Drugi prolaz uvodi zasebno brojanje.

### Ravnomjerni dolazak — drugi završeni prolaz

Korisnici počinju na različitim putanjama tokom deset sekundi. Svaka faza
traje 60 sekundi, uz završavanje započetih zahtjeva.

| Scenario | Zahtjevi | p50 / p95 / p99 | Spoljašnje greške | Interne API 5xx |
| --- | ---: | --- | ---: | ---: |
| 100 korisnika | 2.748 | 37 / 148 / 228 ms | 0 | 0 |
| 100 korisnika + PDF i Slider render | 2.724 | 35 / 121 / 212 ms | 0 | 0 |

Razlika između p95 u ova dva prolaza je posljedica različitog rasporeda
dolazaka i zagrijavanja, a nije tvrdnja da renderovanje ubrzava sajt.

Interni API je u tim fazama odgovorio na 3.574 i 3.547 zahtjeva, uključujući
pozive koje Next pravi serveru. Prosječno opterećenje je približno 44 zahtjeva
u sekundi na strani testnih korisnika, uz dodatne interne pozive.

Drugi prolaz: vrh radnog skupa bez rendera **1.160 MiB**, uz rendere **2.466
MiB**. Vrh privatno rezervisane memorije uz rendere **2.146 MiB**. Uzorkovani
prosjek CPU-a aplikacije iznosi približno 1,0–1,2 lokalna jezgra. PostgreSQL
je na kraju faza koristio približno 74–76 MiB; veličina baze je oko 12 MB.
To nije mjerenje buduće velike baze ili cjelokupnog sistemskog RAM-a.

## Generisanje fajlova

Koristi se stvarni PDFKit, Sharp i Chromium iz produkcionih generatora.
Izolovano su provjereni PDF potpis i dimenzije spojene PNG slike.

| Render, prvi prolaz | Vrijeme | Izlaz |
| --- | ---: | --- |
| QR kartica | 1,23 s | 2 PNG + PDF, ukupno 2,60 MB |
| Portfolio, 30 radova / 39 strana | 2,64 s | 148,17 MB PDF — iznad limita isporuke |
| Slider, 9 radova | 9,58 s | 11 PNG slajdova + spojeni PNG, ukupno 27,14 MB |
| Panorama | 2,43 s | 3 PNG slajda + spojeni PNG, ukupno 25,97 MB |

Četiri paralelna rendera završila su za oko 11,2 s, uz najveći uzorkovani
radni skup aplikacije i Chromium procesa **2.568 MiB (oko 2,51 GiB)**.
To nije preporučena produkciona paralelnost; potrebno ju je ograničiti.

Drugi prolaz koristi i manji portfolio iz postojećeg devet-radova fixture-a:
16 strana, render 0,90 s samostalno, 1,64 s zajedno sa HTTP opterećenjem i
Sliderom. Slider je tada trajao 6,58 s. Taj PDF je i dalje velik: **58,00 MB**.

Oba PDF primjera koriste namjerno teške sintetičke slike: 30 različitih
1600×2000 JPEG izvora, ukupno 68,40 MB, sa mnogo šuma i slabijom kompresijom.
PDF rezultat nije uspješan end-to-end izvoz: prelazi trenutni prag od 50 MiB.
Render test ne ide kroz servisne kvote, rezervacije, storage ili download.
Treba provjeriti normalizaciju i veličine reprezentativnih fotografija prije
zaključka o stvarnoj brzini izvoza i kapacitetu isporuke. To nije popravljano
u ovom zadatku i nije dokaz potrebe za skupljim serverom.

## Ograničenja mjerenja

- Test nije izvršen na OVH infrastrukturi niti u Linux kontejneru sa ukupnim
  limitom od 4/8 ili 6/12. Laptop procesor nije zamjena za dijeljeni VPS CPU.
- Klijent opterećenja, sampler i servisi dijele računar. Njihova konkurencija
  sa Windowsom i drugim aplikacijama utiče na vremena.
- Aplikaciona memorija uključuje Next, API i njihove Chromium potomke, ali
  ne uključuje OS, Docker VM, bazu, sampler ili sam generator opterećenja.
  Dio memorije sintetičkih izvora ostaje u API procesu tokom cijelog testa.
- Radni skup više procesa može dvostruko brojati dijeljene stranice. Privatna
  memorija nije isto što i fizički rezidentni RAM. Uzorkovanje oko jedne
  sekunde može propustiti kraće vrhove, posebno vrlo brze rendere.
- Nema mjerenja hladnog starta 100 browsera, stvarnih mrežnih kašnjenja,
  dugog rada pod opterećenjem, produkcionog diska ili RAM vrha tokom builda.
- Jedan početni pokušaj odbačen je zbog neispravnog fixture-a sa istim URL-om
  više radova. Ispravka je samo u testnim podacima, bez izmjene aplikacije.

## Prije godišnje kupovine

1. Provjeriti ponašanje kod nagle navale: bazenski red čekanja/Prisma
   transakcije i ponovljene upite dinamičkih javnih stranica; ponoviti burst test.
2. Izdvojiti generisanje iz API procesa i postaviti ograničenu paralelnost.
3. Provjeriti optimizaciju slika i sve PDF primjere ispod limita isporuke.
4. Lokalni Linux prolaz sa zajedničkim limitom i stvarnim export servisima sada
   je završen (dopuna niže). Ponoviti poređenje na izabranom VPS-u, uz fizički
   odvojen klijent, stvarni R2 i produkcionu mrežu.
5. Izmjeriti i build/deploy ili build raditi izvan produkcionog VPS-a.
6. Uključiti vanjski backup baze, praćenje slobodnog diska i grešaka.

## Izmijenjeni fajlovi i provjere

Dodati su samo `apps/api/scripts/capacity/{build-web.cjs,run.cjs,probe-api.cjs,
sample.ps1,README.md}` i ovaj izvještaj. Backend poslovna logika, frontend,
Prisma šema, produkciona baza i storage nijesu mijenjani. Nema deploya.

- API TypeScript build prolazi.
- Izolovani produkcioni Next build, uključujući TypeScript, prolazi.
- `node --check` za tri CJS skripte i `git diff --check` prolaze.
- Završena dva prolaza; jedan seed pokušaj je odbačen kako je opisano iznad.
- Testni procesi i kapacitetni Docker kontejneri su zaustavljeni.

Sirovi lokalni dokazi (u `.gitignore`, nijesu za objavljivanje):

- `.tmp/capacity-2026-11-04T18-12-43-562Z/results.json` i `api.log`
- `.tmp/capacity-2026-11-04T18-12-43-562Z/resources.jsonl`
- `.tmp/capacity-2026-11-04T18-18-20-386Z/results.json` i `api.log`
- `.tmp/capacity-2026-11-04T18-18-20-386Z/resources.jsonl`

Ponovljivi postupak i detalji: `../scripts/capacity/README.md`.

## Dopuna: završeni Linux test sa jednim zajedničkim budžetom

Puni prolaz: **19:03–19:37 UTC, 4. novembar 2026.** Izolovani testni image:
`artboard-capacity-linux:local`; source commit `0788b3bb534aceaa547ba737a7e73758e87eb62c`.
Jedan kontejner obuhvata PostgreSQL 16, produkcioni API i Next, PDFKit, Sharp,
Chromium i testni kontrolni proces. Nije sabiran niz nezavisnih limita.

- CPU `cpu.max`: `400000 100000`, odnosno ukupno četiri CPU.
- Memorija `memory.max`: `7516192768` bajtova, odnosno 7 GiB. Swap je isključen.
- Load generator radi van tog cgroup-a, na istom fizičkom Windows računaru.
  Docker Linux VM ima približno 7,62 GiB; ovo nije udaljeni VPS benchmark.
- Svježi testni PostgreSQL klaster; cijeli lanac migracija primijenjen je samo tu.
  100 Premium naloga, 3.000 izvornih radova, 100 portfolija sa po 12 radova.
- Izvori su 30 sintetičkih teksturisanih JPEG slika od 1200 × 1500 px, oko
  300 KB po slici. Nijesu korisničke slike i nijesu isti veliki stress izvori iz Windows testa.
- API koristi produkcione module, guardove, DTO validaciju i exception filter.
  Testni bootstrap ne uključuje per-request logging interceptor i CORS konfiguraciju.

### Rezultati posjeta

| Linux scenario | Zahtjevi | p95 | p99 | HTTP greške | API 5xx |
| --- | ---: | ---: | ---: | ---: | ---: |
| Navala 10 korisnika / 30 s | 150 | 66 ms | 85 ms | 0 | 0 |
| Navala 25 korisnika / 30 s | 373 | 98 ms | 203 ms | 0 | 0 |
| Navala 50 korisnika / 30 s | 736 | 279 ms | 730 ms | 0 | 0 |
| Navala 100 korisnika / 30 s | 1.352 | 1.185 ms | 1.450 ms | 0 | 0 |
| 100 korisnika / 30 min, uz periodične izvoze | 87.052 | 180 ms | 810 ms | 0 | 0 |

Dugi scenario koristi istu mješavinu putanja i pauze od 1,5–2,5 sekunde opisane
ranije; dolasci su raspoređeni tokom deset sekundi. Medijana: **25 ms**.
Započeti izvozi završavaju se prije gašenja: faza je ukupno trajala 1.821,988 s,
od čega je prozor novih posjeta 1.800 s. To je približno 48 zahtjeva/s testnih posjetilaca.
U mjerenim fazama ukupno ima 89.672 browsing zahtjeva i 117.468 API odgovora,
uključujući pozive iz Next-a i export provjere. API 5xx je 0 u svim fazama.

Prosječno zauzeće u dugom scenariju: **1,41 lokalno CPU jezgro od četiri**.
Zabilježeno je 348 CPU throttling perioda, približno 1,9% perioda te faze;
kratki CPU vrhovi jesu dotakli limit, ali nijesu izazvali greške.
API event-loop p99: 35 ms, maksimum: 873,5 ms.

Vrh izmjeren kernelovim `memory.peak`: **4.031 MiB / 3,94 GiB**. Uzorkovanje
jednom u sekundi vidjelo je 3.846 MiB, pa se za preporuku koristi veći kernelov
vrh. Između izvoza memorija je uglavnom oko 2,0–2,2 GiB; na kraju 1.245 MiB.
Brojači `memory.events max`, `oom` i `oom_kill`: **0**. Kontejner je uredno
zaustavljen, izlazni kod 0, `OOMKilled=false`. Samih 4 GB ukupnog server RAM-a
ne bih birao za ovu postavku, zbog izmjerenog vrha i dodatnih potreba sistema.

Prethodni Windows P2028 scenario nije ponovljen na ovom Linux prolazu. Ovo nije
izmjena ili dokazana popravka produkcionog pool-a: promijenjeno je testno
okruženje, uključujući lokalnu vezu aplikacije sa bazom.

### Stvarni izvozi, kvote, verzije i privatna isporuka

Transport prema S3/R2 zamijenjen je isključivo lokalnim testnim filesystemom.
Produkcioni storage servis i dalje provjerava putanje, MIME i veličinu fajlova.
Stvarni API izvršava vlasničke provjere, rezervaciju/finalizaciju kvote, PDF
verzije, QR evidenciju, promotion red poslova i provjeru checksum-a pri isporuci.
Nema direktnog zaobilaženja tih servisa kao u prethodnom Windows render testu.

Završeno je **16 punih ciklusa** (jedan početni, dvije paralelne sesije i 13
periodičnih tokom dugog scenarija). Svaki ciklus uključuje sljedeće:

| Izvoz i provjerena isporuka | Broj | Vrijeme ciklusa po tipu, min–max | Veličina isporučenog primjera |
| --- | ---: | ---: | ---: |
| Portfolio PDF, 12 radova / 16 strana | 16 | 1,14–1,87 s | oko 6,04 MB |
| QR PDF (generator priprema i prednju/zadnju PNG stranu) | 16 | 1,37–1,77 s | oko 1,24 MB PDF |
| Slider, 11 PNG slajdova + spojena slika u ZIP-u | 16 | 14,48–28,92 s | oko 20,97 MB ZIP |
| Panorama, 3 PNG slajda + spojena slika u ZIP-u | 16 | 5,59–18,18 s | oko 13,52 MB ZIP |

Vremena uključuju čekanje reda, generisanje, isporuku i provjere prava; nijesu
izolovani CPU render benchmark. Dvije paralelne sesije koriste stvarni red
promotion generatora. Slider ZIP ima 12 PNG fajlova i spojeni prikaz 11.880 ×
1.440 px; Panorama ima četiri PNG fajla i spojeni prikaz 3.240 × 1.440 px.
Provjereni su PDF potpisi, PNG dimenzije i sadržaj ZIP arhiva.

Dodatno, tokom dugog opterećenja pokrenuta su **četiri paralelna PDF izvoza**
drugih testnih vlasnika: svi POST 201, download 200, 4,34–4,60 s po klijentu,
po jedna PDF verzija i potrošena kvota. Ukupno je tako potvrđeno **20 portfolio
izvoza**, uz 16 QR i 32 promotion generisanja. Nema export grešaka u ciklusima.

Za sva četiri tipa provjeren je anonimni download 401 i download tuđeg vlasnika
404. Dodatno su korišćene stvarne Next proxy rute i sesijski kolačić: vlasnik
dobija cijeli fajl, SHA-256 je jednak direktnom API odgovoru, sačuvani su
`Content-Disposition` i `Cache-Control` headeri; anonimni/tuđi zahtjevi ostaju
401/404. Ovo su HTTP provjere, bez browser interakcije i TLS-a.

Posljednji direktni SQL uzorak prije završnog ciklusa (19:36:57 UTC): baza oko
13,23 MB, 11 konekcija, deadlocks 0, privremeni disk zapisi 0, rollbacks 0;
sve dotad evidentirane QR/promotion generacije READY i PDF rezervacije COMMITTED.
Završni ciklus nakon tog uzorka zasebno je potvrdio uspjeh i isporuku kroz API.

### Granice zaključka i preostale provjere

- Ovo potvrđuje opisanu mješavinu **100 posjetilaca i povremenih izvoza** na
  lokalnom Linuxu. Nije test 100 istovremenih rendera ili 100 punih browsera.
- Stvarni OVH shared CPU, disk, mreža, R2 kašnjenje i R2 greške nijesu izmjereni.
  Testni objekti su lokalni; nema javnog CDN opterećenja, TLS-a ili backupa.
- Nije izmjeren server build unutar istog runtime budžeta; build je obavljen
  odvojeno. Preporučujem da budući VPS ne izvršava build zajedno sa ovim opterećenjem.
- Veliki PDF stress rezultat iz ranijeg testa ostaje važeći nalaz: pojedini
  izvori mogu napraviti PDF preko limita 50 MiB. Ovaj normalni fixture prolazi
  isporuku, ali to nije popravka optimizacije svih korisničkih slika.
- Za veći obim izvoza i dalje treba razmotriti zaseban worker i ograničenu
  paralelnost. Trideset minuta nije višednevni test stabilnosti.

Za 8 GB početni budžet nalaz je ohrabrujući; dodatni RAM nije zamjena za
kontrolu generisanja ili optimizaciju prevelikih PDF-ova. Probni mjesec na
stvarnom VPS-u daje pouzdaniji osnov za godišnji zakup od samog lokalnog testa.

### Fajlovi, ponavljanje i izolacija

Linux dopuna dodaje u `apps/api/scripts/capacity/`:

- `linux.Dockerfile` i `linux.Dockerfile.dockerignore` — dozvoljeni izvori za build.
- `linux-container.cjs` — zaseban klaster i servisi u jednom cgroup-u.
- `linux-storage.cjs` — lokalna zamjena samo S3 transporta, bez R2 pristupa.
- `linux-exports.cjs` — stvarni API izvozi, provjere privatnosti i spojenih PNG-ova.
- `linux-run.cjs` — opterećenje i uzorkovanje resursa van app cgroup-a.
- `pdf-burst.cjs`, `proxy-check.cjs`, `summarize.cjs` — dodatne provjere i sažetak.

Dopunjeni su postojeći `probe-api.cjs`, `README.md` i ovaj izvještaj. Poslovni
backend, frontend, Prisma šema, radna i produkciona baza i R2 nijesu mijenjani.
Nema deploya, push-a, kupovine servera niti brisanja podataka. Svi sopstveni
testni kontejneri su zaustavljeni i zadržani za pregled.

Linux API TypeScript build i kompletan produkcioni Next build prolaze. Sintaksa
svih deset CJS skripti prolazi, kao i `git diff --check`. Razvojni smoke pokušaji
izostavljeni su iz rezultata: u testnom pokretanju ispravljeni su Chromium HOME
prava, životni ciklus Windows drivera i signal za uredno zaustavljanje.

Sirovi lokalni dokazi, bez objavljivanja fixture tokena:

- `.tmp/capacity-linux-2026-11-04T19-03-16-143Z/results.json` i `summary.json`
- isti direktorijum: `resources.jsonl`, `parallel-pdfs.json`, `web-proxy-check.json`
- isti direktorijum: `database-progress.jsonl`, `image-inspect.json`, `api.log`, `web.log`, `migrate.log`
- kratki uspješni smoke: `.tmp/capacity-linux-2026-11-04T19-01-03-924Z/results.json`

Tačne komande i ograničenja: `../scripts/capacity/README.md`.
