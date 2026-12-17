# ArtBoard pošiljaoci

Sva slanja i dalje prolaze kroz `ResendMailService`. Prikazano ime je `ArtBoard`.

| Poruke | Pošiljalac | Varijabla |
| --- | --- | --- |
| Kontakt, oglasi i opšta obavještenja | `notifications@artstudio360.me` | `RESEND_NOTIFICATIONS_FROM_EMAIL` |
| Premium aktivacija/obnova, Generator, Portfolio/CV i neuspjele naplate | `payments@artstudio360.me` | `RESEND_PAYMENTS_FROM_EMAIL` |
| Prijave umjetnika i dorade, pristup nalogu, promjena lozinke i brisanje naloga | `accounts@artstudio360.me` | `RESEND_ACCOUNTS_FROM_EMAIL` |

Sve tri varijable su opcione i prihvataju format `ArtBoard <adresa@artstudio360.me>`. Ako određena varijabla nije podešena, ta grupa koristi postojeći `RESEND_FROM_EMAIL`. Podrazumijevani pošiljalac ostaje obavezan, pa stari deploymenti nastavljaju slati sa svoje verifikovane adrese.

## Aktivacija

1. Verifikovati `artstudio360.me` za slanje u Resendu. Verifikovani poddomen `notifications.artstudio360.me` ne verifikuje glavni domen. Postojeće MX zapise za Namecheap Private Email sačuvati; Resend receiving ostaviti isključen.
2. Objaviti backend sa podrškom za ove varijable. Bez nove verzije backenda sve poruke koriste samo `RESEND_FROM_EMAIL`.
3. U backend okruženju postaviti `RESEND_FROM_EMAIL` na `ArtBoard <notifications@artstudio360.me>` i tri posebne varijable prema tabeli. Ponovo pokrenuti/deployovati backend.
4. GitHub billing workflow koristi tajnu `BILLING_RESEND_FROM_EMAIL`; za job postaviti `ArtBoard <payments@artstudio360.me>`. Worker šalje samo poruke o naplati, pa je njegov podrazumijevani pošiljalac adresa za plaćanja.

Ova promjena ne mijenja primaoce, postojeće testno preusmjeravanje, sandbox BCC kopiju, idempotency ključeve ni sadržaj potvrda. Ne kreira inboxe na Namecheapu. Testovi `payment-mail-routing.test.cjs` koriste lažni Resend transport i ne šalju stvarne mailove.
