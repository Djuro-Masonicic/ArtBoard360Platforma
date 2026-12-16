# Detaljni pregled — implementacija i provjera

Pregled je 17. 12. prebačen na manifest i učitavanje označenih slika po stranicama. Aktuelna arhitektura, zaštita, performanse i granice keša opisane su u [novom izvještaju](portfolio-preview-performance-20261217.md).

Nova sekcija otvara se preko dugmeta **Detaljni pregled** u Portfolio Builderu, na `/portfolio-builder/[id]/preview`. Uputstvo i svih 15 desktop/mobilnih referenci iz `ArtBoard_Detaljni_Pregled_CODEX_Desktop_Mobile.zip` korišćeni su kao osnova. Font interfejsa je **Alcyone**.

## Implementirano

- Desktop header 64 px; nezavisni sidebar širine 330 px i površina za PDF.
- Mobilni header 196 px, podešavanja iznad PDF-a, normalan vertikalni tok.
- Šest postojećih stilova, naslovne A–G, dvije opcije debljine imena, izbor sekcija, radova i radova kolekcija, numeracija po izboru i validiran QR URL.
- Tabovi Strane / Svi stilovi; šest nezavisnih horizontalnih galerija, keširanje, red zahtjeva i zadržavanje posljednjeg pregleda tokom osvježavanja.
- Stvarne stranice iz postojećeg PDF renderera; broj fizičkih stranica i CV stranica dolazi iz renderovanog dokumenta. Vodeni žig je ponovljeni neutralni ArtBoard znak, ugrađen u piksele prije slanja pregleda.
- Tamna tema mijenja interfejs, bez invertovanja PDF stranica. Tastatura, aria-selected/pressed, checkboxovi i vidljiv fokus.
- Builder prenosi i nesаčuvano stanje. Isti memorijski adapter zadržava uploadovane File/blob slike između ruta. Povratak čuva izbor; dugme za generisanje otvara postojeći Izvoz i koristi njegova postojeća pravila.
- Ako čuvanje drafta ne uspije, prikazuje se greška, ponovni pokušaj i povratak sa nesаčuvanim izmjenama.

## Ponovo korišćeno

`buildPortfolioDocumentPlan`, postojeći PDFKit šabloni svih šest stilova, `portfolioScreenPreview`, postojeći owner/memory adapteri, multipart provjera slika, komande kolekcija, revizije drafta, account theme i postojeći Izvoz. Nije dodat drugi Builder, novi payment tok, novo pravo na čist PDF niti nova migracija baze. Postojeći broj Builder koraka je zadržan.

## Fajlovi ove izmjene

Novi:

- `apps/web/components/portfolio-detailed-preview.tsx`
- `apps/web/components/portfolio-detailed-preview.module.css`
- `apps/web/lib/portfolio-preview-session.ts`
- `apps/web/test/portfolio-detailed-preview.browser.cjs`
- `apps/api/test/portfolio-detailed-preview.test.cjs`

Integracija:

- `apps/web/app/portfolio-builder/[id]/preview/page.tsx`
- `apps/web/components/portfolio-builder-editor-shell.tsx`
- `apps/web/components/guest-portfolio-builder-form.tsx`
- `apps/web/components/portfolio-profile-editor.tsx`
- `apps/web/lib/portfolio-profile-memory.ts`
- `apps/web/lib/portfolio-guest-transport.ts`
- `apps/web/app/api/portfolio-editor/[action]/route.ts`
- `apps/web/app/api/portfolio-commerce/[...operation]/route.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-editor.controller.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-editor.service.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-commerce.controller.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-guest.service.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-live-preview.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-pdf.generator.ts`
- `apps/api/src/modules/portfolio-projects/portfolio-minimal.pages.ts`
- `packages/portfolio-document-plan/minimal.cjs`
- `packages/portfolio-document-plan/index.d.ts`

`nameStyle` i `qrUrl` čuvaju se u postojećem `designConfig.minimal` JSON-u. Stari dizajni bez tih opcija zadržavaju podrazumijevano ponašanje. Neizmijenjeni naslijeđeni CV ostaje čitljiv; klijent ne može ubaciti proizvoljan legacy CV.

## Stvarno izvršene provjere

- Web TypeScript: `npx tsc --noEmit --incremental false --project apps/web/tsconfig.json`.
- API build: `npm run build --workspace @artboard/api`.
- 39 PDF/API provjera: šest stilova i sedam naslovnica, tipografija, nastavci sadržaja/CV-a, Letter, opcije imena/QR-a, vodeni žig, čist export i zaštita endpointa.
- Završna izolovana HTTP provjera: vlasništvo, anonimni pristup, tuđe slike, nebezbjedan QR URL, neizmijenjeni i izmijenjeni legacy CV; prolazi.
- Browser provjera stvarnih komponenti sa izolovanim API odgovorima i stvarnim PDF slikama: kontrole, redosljed, povratak/ponovno otvaranje, keš tabova, tastatura, guest blob slike, existing Export i greška čuvanja.
- Desktop 1536×614; telefon 375/390/425/440 px, uključujući 390×474; tablet 768/1024 px; tamna tema; bez horizontalnog prelivanja dokumenta.
- 13 regresionih browser provjera postojećeg Buildera prolazi.
- Lokalna aplikacija + stvarni backend: guest pregled vraća 200, PDF ima stvarni broj strana, izmjene naslovne/ime/QR stižu u renderer i ostaju pri povratku. Tokom testa su blokirani čuvanje u bazu, kupovina i naplata.

Rezultati i screenshotovi su u `.tmp/detailed-preview/`; logovi `.tmp/detailed-preview-*.log`.

## Granice provjere

Fizički telefoni i Safari nijesu testirani; mobilna provjera je izvršena u Chromium emulaciji. Nije rađena stvarna naplata niti produkcioni deployment. Nije pokretan puni web `next build`; provjereni su TypeScript i stvarna lokalna Next ruta. Owner upisi provjereni su preko izolovanih adaptera, bez mijenjanja stvarnih naloga.

Guest i novi profilni portfolio ostaju privremeni do postojećeg postupka čuvanja/kupovine; ne preživljavaju puni refresh. Prelaz u pregled i nazad čuva ih unutar iste otvorene aplikacije. Memorijski handoff ima ograničenje od jednog sata. Sačuvani owner draft koristi postojeće API upise i revizije.

Nije napravljen git push.
