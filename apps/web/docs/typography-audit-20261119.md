# Provjera tipografije — 19. novembar 2026.

Pravila nijesu dosljedno primijenjena kroz projekat. ArtStudio početna stranica ih uglavnom poštuje; ArtBoard početna ih primjenjuje djelimično, a druge javne stranice većinom imaju zasebna starija pravila.

Ovo je analiza. Aplikacioni kod, CSS, dimenzije, baza i storage nijesu mijenjani tokom provjere.

## Dogovor koji je korišćen za provjeru

| Element | Pravilo |
| --- | --- |
| Eyebrow | `font-weight: 500` |
| Naslovi h1–h6 i manji naslovi | `font-weight: 700` |
| Običan opisni tekst | `font-weight: 300` |
| CTA | `font-weight: 700; letter-spacing: 0.3px` |
| Ime na kartici umjetnika | Poseban dogovor: `font-weight: 600`, dva reda |
| Discipline na kartici umjetnika | Poseban dogovor: `font-weight: 500; letter-spacing: 0.5px` |
| Cijena i naziv paketa na ArtBoard početnoj | Poseban dogovor: `font-weight: 600; font-size: clamp(21px, 2vw, 30px)` |

Ranija standardizacija veličina je povučena. Zbog toga različite `font-size`, `clamp()`, `line-height` i razmaci između slova u naslovima nijesu sami po sebi greška. Nije dogovoreno da svi tekstovi imaju `letter-spacing: 0.3px`: to pravilo se odnosi na CTA. Navigacija, oznake, filteri, statistika i tekstualna isticanja zahtijevaju procjenu prema svojoj ulozi.

Prvobitni odobreni opseg standardizacije bile su ArtStudio i ArtBoard javne stranice. Dashboardi, editori i izgled generisanih dokumenata nijesu tada bili uključeni. Njihove drugačije vrijednosti zato nijesu automatski regresija.

## Obuhvat i metoda

- Pregledano 450 izvornih CSS/TS/TSX/CJS fajlova u `apps/web`, `apps/api/src` i `packages`, bez zavisnosti, build izlaza i testova.
- Parsirano svih 37 CSS fajlova: 945 `font-weight`, 501 `letter-spacing`, 1498 `font-size`, 673 `line-height` i 66 `font-family` deklaracija. Broj deklaracija uključuje responsive pravila, naslijeđene stilove i prepisane vrijednosti; **nije broj grešaka**.
- Provjereni i stilovi unutar JS/TS stringova, SVG atributi, Tailwind klase i registracija fontova za generisane fajlove.
- Browser: 14 javno dostupnih ruta, svaka na 1440 i 390 px; 1230 uzoraka izračunatih stilova. Uzorci obuhvataju i elemente izvan trenutnog viewporta ako su prisutni u rasporedu.
- Nema browser runtime grešaka ni horizontalnog preliva u provjerenim osnovnim stanjima.
- Nije obavljena prijava, slanje forme, kupovina ili generisanje dokumenata. Privatni dashboard/editor tokovi provjereni su u izvoru, bez tvrdnje da su svi njihovi prikazi testirani u browseru. Otvoreni meniji, hover i stanja nakon validacije nijesu iscrpno obuhvaćeni.

## Stvarno prikazano u browseru

Vrijednosti u tabeli odnose se na reprezentativne glavne naslove, uvodne opise i navedene CTA elemente. Footer oznake, statistika, filteri i dogovoreni izuzeci za kartice nijesu tretirani kao običan body tekst.

| Stranica | Izmjereno | Ocjena |
| --- | --- | --- |
| `/` — ArtStudio početna | 34 naslova: 700; 10 eyebrow elemenata: 500; 43 opisna p/blockquote uzorka: 300; 14 prepoznatih CTA: 700 / 0.3px | Osnovna pravila su primijenjena u provjerenim elementima |
| `/artboard` | Većina naslova 700, eyebrow 500 i opisa 300. Naslov disciplina 800, uvod disciplina 400. Dio CTA ima 700 / 0.6875px | Djelimično; postoje kasnija prepisivanja i novija pravila po referenci |
| `/umjetnici` | Hero naslov 800; završni naslov 820; eyebrow 800; uvodni opis 400; završni CTA 800 / 0.24px | Nije usklađeno sa osnovnim pravilima |
| `/umjetnik/aleksandar-radevic` | Naslovi 800/820; eyebrow 800; uvodni opis 400 | Nije usklađeno |
| `/portfolio-builder` — landing | Naslov 800; glavni eyebrow 800; uvodni opis 400 | Nije usklađeno; ovo je javni landing, ne PDF ili editor |
| `/oglasi` | Naslovi 750/800; eyebrow 800; opis 400; „Objavi oglas besplatno” 800 / normal | Nije usklađeno |
| `/paketi` | Naslovi 800; uvodni opis 400; CTA 800 / 0.6875px | Nije usklađeno |
| `/artboard/kontakt` | Naslov 800; eyebrow forme 800; opis 400; slanje poruke 800 / 0.6875px | Nije usklađeno |
| `/kontakt` | Naslov 800; eyebrow forme 800; opis 400; slanje poruke 800 / 0.6875px | Nije usklađeno iako pripada Studio površini |
| `/usluge` | Naslovi 400/800; opisi 400; glavne sadržajne CTA veze 700 / normal | Nije usklađeno |
| `/uslovi-koriscenja` | Naslovi i eyebrow 800; opisni tekst 500; CTA 800 / 0.6875px | Nije usklađeno |
| `/prijava` | Glavni naslovi 900; eyebrow 800; opisi 400/500; početni CTA 800 / 0.6875px | Nije usklađeno |
| `/artist/login` | Naslovi 900; eyebrow 800; opisi 400/500; prijava 800 / 0.52px | Nije usklađeno |
| `/pretplata/placanje?proizvod=premium` | Naslovi 800; opisi 400; glavni CTA 800 / 0.6875px | Nije usklađeno; provjera bez pokretanja plaćanja |

Na mobilnom prikazu ostaju iste navedene vrijednosti težina. `em` razmaci se računaju prema lokalnoj veličini fonta, pa npr. `0.055em` pri 12.5px postaje `0.6875px`, a ne dogovorenih `0.3px`.

## Zašto zajednička pravila ne pokrivaju sve

1. U [globals.css](../app/globals.css) oko linije 16505 pravila su ograničena na `.artboard-platform-page`. Mnoge javne stranice koriste CSS module sa sopstvenim korijenom, pa ih ta pravila ne obuhvataju. Zajednički header i footer takođe ne dobijaju automatski te stilove iz sadržaja stranice.
2. U [art-studio-home.module.css](../components/art-studio-home.module.css) oko linije 1082 pravila su ograničena na lokalnu `.page` početne stranice. Ona ne standardizuju zasebne stranice Kontakt i Usluge.
3. Specifičniji selektori za `#umjetnici .artboard-community__button` i `#prijava .artboard-verification__button` u [globals.css](../app/globals.css) postavljaju `letter-spacing: 0.055em`. Browser potvrđuje da ta vrijednost pobjeđuje zajedničkih 0.3px.
4. [artboard-home.css](../app/artboard/artboard-home.css) postavlja naslov disciplina na 800 i uvod na 400 sa `!important`. To su noviji stilovi rekonstrukcije prema referenci, koje treba svjesno uskladiti ili zadržati kao dokumentovan izuzetak. Pravilo za cijene/pakete 600 je zasebno traženo i treba ga zadržati.
5. Na stranici Umjetnici noviji hero i završni CTA ostali su na lokalnim 800/820 vrijednostima; posljednja proširenja nijesu primijenila opšta pravila težina.

## Tačni izvori za korekciju javnih stranica

| Dio | Izvor |
| --- | --- |
| Hero, opis, eyebrow i CTA stranice Umjetnici | [artists-page.module.css](../components/artists-page.module.css), `.heroCopy h1`, `.lead`, `.eyebrow`, `.ctaCopy h2`, pravilo za dugmad |
| Javni profil umjetnika | [artist-profile-page.module.css](../app/artists/[slug]/artist-profile-page.module.css) |
| Portfolio Builder landing | [portfolio-builder-landing.module.css](../components/portfolio-builder-landing.module.css) |
| Oglasi | [opportunities-page.module.css](../components/opportunities-page.module.css) |
| Paketi | [packages-page.module.css](../components/packages-page.module.css), posebno `.title`, `.planHeading h2`, `.page .action` |
| Obje kontakt stranice | [contact-page.module.css](../components/contact-page.module.css), `.intro h1`, `.formEyebrow`, `.submitButton` |
| Usluge | [services-page.module.css](../app/usluge/services-page.module.css) i pripadajuće Tailwind klase u stranici |
| Pravne stranice | [legal-policy-document.module.css](../components/legal-policy-document.module.css) i [uslovi-koriscenja.module.css](../app/uslovi-koriscenja/uslovi-koriscenja.module.css) |
| Prijava i login | [prijava-page.module.css](../components/prijava-page.module.css), [auth-page-shell.module.css](../components/auth-page-shell.module.css) i njihove naslovne klase |
| Plaćanje | [payment-workspace.module.css](../components/payment-workspace.module.css) |
| Zajednički header/footer | [artboard-site-header.module.css](../components/artboard-site-header.module.css), [artist-profile-footer.module.css](../components/artist-profile-footer.module.css), dodatna pravila u `globals.css` |

## Šta je ispravno i treba sačuvati

- Kartice umjetnika na ArtStudio početnoj i stranici Umjetnici: ime 600; discipline 500 uz 0.5px. Potvrđeno izračunatim stilovima.
- Manji naslovi alata `.toolTitleRow strong` na ArtStudio početnoj: 700.
- CTA na ArtStudio početnoj: 700 i 0.3px u provjerenom skupu.
- ArtBoard početna: cijene i nazivi paketa imaju posebno traženih 600; to nije greška prema opštem pravilu za naslove.
- Filtri disciplina koriste 700 prema naknadno dostavljenoj referenci. To su kontrole, ne eyebrow ili body tekst.
- Različite veličine naslova i postojeći responsive rasporedi ostaju važeći nakon povlačenja prethodne standardizacije veličina.

## Dashboard, editori i generisani fajlovi

U stilovima dashboarda, Portfolio Buildera, Generatora i QR editora postoje samostalne 500/600/700/750/800/850 vrijednosti i lokalni razmaci. U rendererima Generatora takođe postoje brojna pravila 400–800. Nije uspostavljen univerzalan tipografski sloj za te površine, ali one nijesu bile dio ranije odobrenog opsega.

PDF generator koristi PDFKit i vlastitu registraciju fontova (`registerMinimalFonts` u `apps/api/src/modules/portfolio-projects/portfolio-minimal.pages.ts`). QR izvoz koristi SVG tekst i vlastita mjerenja u `packages/qr-card-renderer/physical.cjs`. Generator izvoza ima zasebne font-face deklaracije i HTML renderere. CSS javnih stranica ne određuje njihov konačni izgled. Njih treba provjeravati prema prihvaćenim šablonima, bez masovnog nametanja pravila za marketinške stranice.

U [layout.tsx](../app/layout.tsx) registrovani su Alcyone rezovi 100, 200, 300, 400, 500, 600, 700 i 900, u normalnoj i italic varijanti. Nema zasebno registrovanog 800 reza, dok CSS na mnogim mjestima traži 800, 820 i 850. To je dodatna nedosljednost između deklarisanih težina i raspoloživih rezova, a ne dokaz da na svim tim mjestima trenutno postoji vidljiva greška. Generator izvoza zasebno vezuje i težinu 800 za Black font; nije ista registracija kao u web layoutu.

## Predloženi sljedeći korak

Uskladiti javne stranice po ulozi elementa: eyebrow 500, naslovi 700, opisi 300 i CTA 700 / 0.3px. Krenuti od stranice Umjetnici, zatim zajedničkog headera/footera, pa preostalih javnih stranica iz tabele.

Zadržati postojeće veličine, razmake u rasporedu i dogovorene izuzetke. Ne primjenjivati pravilo preko svih `p`, `strong`, `a` ili `button` elemenata bez razlikovanja njihove uloge: time bi se promijenili filteri, cijene, statusi i kartice. Dashboardi, editori i PDF/PNG šabloni ostaju zaseban opseg.

Sirovi lokalni nalazi: `.tmp/visual-refresh/typography-static-audit.json`, `typography-inline-audit.json` i `typography-browser-audit.json`. Ti inventari su pomoćni nalazi; konačna ocjena gore uzima u obzir CSS kaskadu i dogovorene izuzetke.
