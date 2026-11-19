# ArtStudio — kompletan spisak clamp() izraza

Standardizacija tipografije je povučena. Ponovo se primjenjuju pojedinačna
komponentna pravila navedena ispod, uključujući njihove responsive varijante.

Prilog je HTML DOM ArtStudio komponente i sadrži **12 inline clamp() izraza**. Svi određuju dimenzije orbitalnih slika; nijedan ne određuje font-size. Kompletan CSS nije priložen, pa su dodatni popisi ispod iz trenutnih lokalnih fajlova, a ne potvrđena mjerenja originalnog Claude Artifakta.

Obuhvaćen je cijeli `apps/web/components/art-studio-home.module.css`, uključujući header, footer, responsive pravila i animaciju. Neke nove klase nijesu prisutne u dostavljenom starijem HTML-u.

- 112 pojavljivanja; 89 jedinstvenih izraza.
- 30 pojavljivanja u font-size deklaracijama.
- 82 pojavljivanja za raspored, razmake, dimenzije, bordere i animaciju.

## 1. Svi clamp izrazi direktno iz priloženog HTML-a

| Element | Svojstvo | Izraz |
| --- | --- | --- |
| Prsten 1 | `--orbit-radius` | `clamp(494px, 57.2vmin, 702px)` |
| Prsten 1, slika 1 | `--orbit-item-size` | `clamp(78px, 9.6vmin, 118px)` |
| Prsten 1, slika 2 | `--orbit-item-size` | `clamp(83px, 10.4vmin, 125px)` |
| Prsten 1, slika 3 | `--orbit-item-size` | `clamp(75px, 9.1vmin, 112px)` |
| Prsten 2 | `--orbit-radius` | `clamp(676px, 78vmin, 962px)` |
| Prsten 2, slika 1 | `--orbit-item-size` | `clamp(86px, 10.6vmin, 130px)` |
| Prsten 2, slika 2 | `--orbit-item-size` | `clamp(94px, 11.7vmin, 143px)` |
| Prsten 2, slika 3 | `--orbit-item-size` | `clamp(83px, 10.4vmin, 127px)` |
| Prsten 3 | `--orbit-radius` | `clamp(858px, 98.8vmin, 1209px)` |
| Prsten 3, slika 1 | `--orbit-item-size` | `clamp(84px, 10.4vmin, 128px)` |
| Prsten 3, slika 2 | `--orbit-item-size` | `clamp(99px, 12.3vmin, 151px)` |
| Prsten 3, slika 3 | `--orbit-item-size` | `clamp(88px, 11.1vmin, 135px)` |

`vmin` je 1% manje dimenzije viewporta (širine ili visine).

## 2. Veličine fontova — komponentni CSS

| Linija | Selektor | Svojstvo | Izraz | Kontekst |
| ---: | --- | --- | --- | --- |
| 197 | `.heroCopy h1` | `font-size` | `clamp(34px, min(4.5vw, 8.6vh), 72px)` | Osnovno pravilo |
| 210 | `.heroCopy > p:not(.eyebrow)` | `font-size` | `clamp(15px, 1.25vw, 17px)` | Osnovno pravilo |
| 308 | `.centerTitle` | `font-size` | `clamp(30px, 3.5vw, 50px)` | Osnovno pravilo |
| 403 | `.areaCard h3` | `font-size` | `clamp(22px, 2.1vw, 29px)` | Osnovno pravilo |
| 529 | `.missionCopy h2` | `font-size` | `clamp(26px, min(3.44vw, 7.04vh), 54px)` | Osnovno pravilo |
| 532 | `.missionCopy > p:not(.eyebrow)` | `font-size` | `clamp(15px, 1.35vw, 18px)` | Osnovno pravilo |
| 564 | `.artboardHero h2, .lightHeading h2` | `font-size` | `clamp(40px, 5.2vw, 72px)` | Osnovno pravilo |
| 567 | `.artboardHero h2` | `font-size` | `clamp(34px, 3.0vw, 68px)` | Osnovno pravilo |
| 571 | `.artboardHeroCopy > p:not(.lightEyebrow)` | `font-size` | `clamp(15px, 1.35vw, 18px)` | Osnovno pravilo |
| 645 | `.featureTitle h3` | `font-size` | `clamp(20px, 1.85vw, 25px)` | Osnovno pravilo |
| 652 | `.lightHeading > div` | `font-size` | `clamp(15px, 1.25vw, 18px)` | Osnovno pravilo |
| 667 | `.toolsIntro h2` | `font-size` | `clamp(30px, 3.5vw, 50px)` | Osnovno pravilo |
| 668 | `.toolsIntro > p:last-child` | `font-size` | `clamp(15px, 1.35vw, 18px)` | Osnovno pravilo |
| 678 | `.toolColumnHeader h3` | `font-size` | `clamp(19px, 1.9vw, 26px)` | Osnovno pravilo |
| 802 | `.stat strong` | `font-size` | `clamp(52px, 6vw, 84px)` | Osnovno pravilo |
| 815 | `.teamHeading h2, .projectsHeading h2, .testimonials h2, .contactIntro h2` | `font-size` | `clamp(44px, 5.4vw, 78px)` | Osnovno pravilo |
| 818 | `.teamHeading > p:last-child` | `font-size` | `clamp(16px, 1.3vw, 20px)` | Osnovno pravilo |
| 829 | `.teamCard h3` | `font-size` | `clamp(23px, 2.2vw, 32px)` | Osnovno pravilo |
| 830 | `.teamBody` | `font-size` | `clamp(14px, 1.05vw, 16px)` | Osnovno pravilo |
| 846 | `.quote > span` | `font-size` | `clamp(80px, 10vw, 150px)` | Osnovno pravilo |
| 847 | `.quote blockquote` | `font-size` | `clamp(30px, 3.4vw, 50px)` | Osnovno pravilo |
| 853 | `.projectsHeading > p` | `font-size` | `clamp(17px, 1.4vw, 21px)` | Osnovno pravilo |
| 865 | `.projectCard h3` | `font-size` | `clamp(19px, 1.7vw, 25px)` | Osnovno pravilo |
| 885 | `.testimonials h2` | `font-size` | `clamp(32px, min(4.3vw, 6.3vh), 68px)` | Osnovno pravilo |
| 913 | `.contactIntro h2` | `font-size` | `clamp(26px, min(3.44vw, 5.04vh), 54px)` | Osnovno pravilo |
| 915 | `.contactIntro > p:not(.eyebrow)` | `font-size` | `clamp(15px, 1.35vw, 18px)` | Osnovno pravilo |
| 922 | `.contactOptionCopy strong` | `font-size` | `clamp(14px, 1.05vw, 15px)` | Osnovno pravilo |
| 999 | `.lightHeading h2` | `font-size` | `clamp(38px, 10.5vw, 50px)` | @media (max-width: 600px) |
| 1006 | `.teamHeading h2, .projectsHeading h2, .testimonials h2` | `font-size` | `clamp(39px, 11vw, 52px)` | @media (max-width: 600px) |
| 1007 | `.teamCard h3` | `font-size` | `clamp(22px, 7vw, 29px)` | @media (max-width: 600px) |

## 3. Raspored, dimenzije i razmaci — komponentni CSS

| Linija | Selektor | Svojstvo | Izraz | Kontekst |
| ---: | --- | --- | --- | --- |
| 49 | `.header` | `top` | `clamp(10px, 1.2vw, 16px)` | Osnovno pravilo |
| 57 | `.header` | `padding` | `clamp(16px, 1.8vw, 24px)` | Osnovno pravilo |
| 162 | `.hero` | `grid-template-columns` | `clamp(160px, 16vw, 280px)` | Osnovno pravilo |
| 162 | `.hero` | `grid-template-columns` | `clamp(160px, 16vw, 280px)` | Osnovno pravilo |
| 164 | `.hero` | `gap` | `clamp(24px, 4vw, 80px)` | Osnovno pravilo |
| 177 | `.heroCopy` | `gap` | `clamp(14px, 2.4vh, 26px)` | Osnovno pravilo |
| 178 | `.heroCopy` | `padding` | `clamp(24px, 5vh, 56px)` | Osnovno pravilo |
| 178 | `.heroCopy` | `padding` | `clamp(8px, 1.5vw, 24px)` | Osnovno pravilo |
| 216 | `.heroRail` | `--rail-gap` | `clamp(10px, 1.1vw, 18px)` | Osnovno pravilo |
| 217 | `.heroRail` | `--rail-tile` | `clamp(112px, 13vw, 192px)` | Osnovno pravilo |
| 275 | `.posterRing i` | `border` | `clamp(6px, 0.7vw, 10px)` | Osnovno pravilo |
| 293 | `.darkSection` | `padding` | `clamp(72px, 9vw, 140px)` | Osnovno pravilo |
| 293 | `.darkSection` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 293 | `.darkSection` | `padding` | `clamp(64px, 8vw, 128px)` | Osnovno pravilo |
| 320 | `.areaGrid` | `gap` | `clamp(24px, 2.6vw, 40px)` | Osnovno pravilo |
| 321 | `.areaGrid` | `margin-top` | `clamp(40px, 5vw, 72px)` | Osnovno pravilo |
| 457 | `.mission` | `min-height` | `clamp(780px, 108vh, 1160px)` | Osnovno pravilo |
| 459 | `.mission` | `padding` | `clamp(40px, 5vw, 80px)` | Osnovno pravilo |
| 459 | `.mission` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 459 | `.mission` | `padding` | `clamp(130px, 15vw, 240px)` | Osnovno pravilo |
| 523 | `.missionCopy` | `gap` | `clamp(18px, 2.4vw, 30px)` | Osnovno pravilo |
| 540 | `.lightFrame` | `margin` | `clamp(8px, 1.1vw, 16px)` | Osnovno pravilo |
| 547 | `.tools, .community` | `padding` | `clamp(64px, 7vw, 110px)` | Osnovno pravilo |
| 547 | `.tools, .community` | `padding` | `clamp(22px, 5vw, 72px)` | Osnovno pravilo |
| 556 | `.artboardIntro` | `padding` | `clamp(44px, 5.5vw, 84px)` | Osnovno pravilo |
| 556 | `.artboardIntro` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 556 | `.artboardIntro` | `padding` | `clamp(36px, 4.5vw, 70px)` | Osnovno pravilo |
| 561 | `.artboardHero` | `gap` | `clamp(28px, 4vw, 72px)` | Osnovno pravilo |
| 562 | `.artboardHeroCopy` | `gap` | `clamp(20px, 2.4vw, 30px)` | Osnovno pravilo |
| 597 | `.logoStage` | `padding` | `clamp(12px, 2vw, 32px)` | Osnovno pravilo |
| 598 | `.logoStage > div` | `width` | `clamp(170px, 19vw, 290px)` | Osnovno pravilo |
| 601 | `.artboardActions` | `margin-top` | `clamp(4px, 0.8vw, 10px)` | Osnovno pravilo |
| 624 | `.platformGrid` | `gap` | `clamp(16px, 2vw, 28px)` | Osnovno pravilo |
| 624 | `.platformGrid` | `margin-top` | `clamp(40px, 5vw, 64px)` | Osnovno pravilo |
| 659 | `.tools` | `padding` | `clamp(36px, 4.5vw, 70px)` | Osnovno pravilo |
| 659 | `.tools` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 665 | `.toolsIntro` | `gap` | `clamp(16px, 2vw, 26px)` | Osnovno pravilo |
| 671 | `.toolsGrid` | `--rg` | `clamp(40px, 4vw, 64px)` | Osnovno pravilo |
| 671 | `.toolsGrid` | `gap` | `clamp(28px, 3.4vw, 56px)` | Osnovno pravilo |
| 671 | `.toolsGrid` | `margin-top` | `clamp(56px, 6vw, 96px)` | Osnovno pravilo |
| 672 | `.toolColumn` | `gap` | `clamp(26px, 2.6vw, 34px)` | Osnovno pravilo |
| 676 | `.toolColumnHeader` | `padding` | `clamp(14px, 1.4vw, 18px)` | Osnovno pravilo |
| 750 | `.toolsCtaRow` | `margin-top` | `clamp(32px, 4vw, 56px)` | Osnovno pravilo |
| 761 | `.artistCarousel` | `margin` | `clamp(40px, 5vw, 72px)` | Osnovno pravilo |
| 761 | `.artistCarousel` | `margin` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 762 | `.artistCarouselTrack` | `gap` | `clamp(16px, 1.8vw, 24px)` | Osnovno pravilo |
| 765 | `.artistCarouselCard` | `flex` | `clamp(230px, 18vw, 280px)` | Osnovno pravilo |
| 789 | `100%` | `transform` | `clamp(8px, 0.9vw, 12px)` | @keyframes as360-zq |
| 800 | `.stats` | `gap` | `clamp(44px, 7vw, 110px)` | Osnovno pravilo |
| 800 | `.stats` | `padding` | `clamp(22px, 5vw, 72px)` | Osnovno pravilo |
| 801 | `.statNumbers` | `gap` | `clamp(28px, 4vw, 64px)` | Osnovno pravilo |
| 810 | `.team, .projects, .contact` | `padding` | `clamp(84px, 9vw, 140px)` | Osnovno pravilo |
| 810 | `.team, .projects, .contact` | `padding` | `clamp(24px, 5vw, 72px)` | Osnovno pravilo |
| 819 | `.teamGrid` | `gap` | `clamp(14px, 1.6vw, 24px)` | Osnovno pravilo |
| 820 | `.teamCard` | `gap` | `clamp(18px, 2vw, 30px)` | Osnovno pravilo |
| 823 | `.teamPhoto` | `min-height` | `clamp(260px, 24vw, 340px)` | Osnovno pravilo |
| 826 | `.teamCardCopy` | `padding` | `clamp(14px, 1.6vw, 22px)` | Osnovno pravilo |
| 826 | `.teamCardCopy` | `padding` | `clamp(10px, 1.2vw, 18px)` | Osnovno pravilo |
| 826 | `.teamCardCopy` | `padding` | `clamp(10px, 1.2vw, 16px)` | Osnovno pravilo |
| 854 | `.projectRail` | `grid-auto-columns` | `clamp(16px, 2vw, 28px)` | Osnovno pravilo |
| 854 | `.projectRail` | `gap` | `clamp(16px, 2vw, 28px)` | Osnovno pravilo |
| 854 | `.projectRail` | `margin-top` | `clamp(40px, 5vw, 72px)` | Osnovno pravilo |
| 862 | `.projectBody` | `padding` | `clamp(20px, 2vw, 28px)` | Osnovno pravilo |
| 873 | `.projectActions` | `margin-top` | `clamp(32px, 4vw, 48px)` | Osnovno pravilo |
| 882 | `.testimonials` | `padding` | `clamp(24px, 3vw, 48px)` | Osnovno pravilo |
| 882 | `.testimonials` | `padding` | `clamp(72px, 9vw, 132px)` | Osnovno pravilo |
| 883 | `.testimonials header` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 887 | `.testimonialStage` | `margin` | `clamp(36px, 4.5vw, 64px)` | Osnovno pravilo |
| 887 | `.testimonialStage` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 889 | `.testimonialRail` | `grid-auto-columns` | `clamp(280px, calc((100% - (3 * clamp(18px, 2.2vw, 26px))) / 4), 360px)` | Osnovno pravilo |
| 889 | `.testimonialRail` | `grid-auto-columns` | `clamp(18px, 2.2vw, 26px)` | Osnovno pravilo |
| 889 | `.testimonialRail` | `gap` | `clamp(18px, 2.2vw, 26px)` | Osnovno pravilo |
| 891 | `.testimonialCard` | `padding` | `clamp(20px, 2.2vw, 28px)` | Osnovno pravilo |
| 910 | `.contact` | `padding` | `clamp(48px, 6vw, 96px)` | Osnovno pravilo |
| 910 | `.contact` | `padding` | `clamp(20px, 5vw, 72px)` | Osnovno pravilo |
| 911 | `.contactInner` | `gap` | `clamp(24px, 3vw, 56px)` | Osnovno pravilo |
| 912 | `.contactIntro` | `gap` | `clamp(18px, 2.2vw, 28px)` | Osnovno pravilo |
| 912 | `.contactIntro` | `padding` | `clamp(8px, 2vw, 32px)` | Osnovno pravilo |
| 932 | `.contactFormPanel` | `padding` | `clamp(28px, 4vw, 56px)` | Osnovno pravilo |
| 932 | `.contactFormPanel` | `border-radius` | `clamp(10px, 1vw, 14px)` | Osnovno pravilo |
| 961 | `.footer` | `padding` | `clamp(24px, 5vw, 72px)` | Osnovno pravilo |
| 976 | `.projectRail` | `grid-auto-columns` | `clamp(16px, 2vw, 28px)` | @media (max-width: 900px) |

## 4. Jedinstveni izrazi — komponentni CSS

- `clamp(10px, 1.2vw, 16px)`
- `clamp(16px, 1.8vw, 24px)`
- `clamp(160px, 16vw, 280px)`
- `clamp(24px, 4vw, 80px)`
- `clamp(14px, 2.4vh, 26px)`
- `clamp(24px, 5vh, 56px)`
- `clamp(8px, 1.5vw, 24px)`
- `clamp(34px, min(4.5vw, 8.6vh), 72px)`
- `clamp(15px, 1.25vw, 17px)`
- `clamp(10px, 1.1vw, 18px)`
- `clamp(112px, 13vw, 192px)`
- `clamp(6px, 0.7vw, 10px)`
- `clamp(72px, 9vw, 140px)`
- `clamp(20px, 5vw, 72px)`
- `clamp(64px, 8vw, 128px)`
- `clamp(30px, 3.5vw, 50px)`
- `clamp(24px, 2.6vw, 40px)`
- `clamp(40px, 5vw, 72px)`
- `clamp(22px, 2.1vw, 29px)`
- `clamp(780px, 108vh, 1160px)`
- `clamp(40px, 5vw, 80px)`
- `clamp(130px, 15vw, 240px)`
- `clamp(18px, 2.4vw, 30px)`
- `clamp(26px, min(3.44vw, 7.04vh), 54px)`
- `clamp(15px, 1.35vw, 18px)`
- `clamp(8px, 1.1vw, 16px)`
- `clamp(64px, 7vw, 110px)`
- `clamp(22px, 5vw, 72px)`
- `clamp(44px, 5.5vw, 84px)`
- `clamp(36px, 4.5vw, 70px)`
- `clamp(28px, 4vw, 72px)`
- `clamp(20px, 2.4vw, 30px)`
- `clamp(40px, 5.2vw, 72px)`
- `clamp(34px, 3.0vw, 68px)`
- `clamp(12px, 2vw, 32px)`
- `clamp(170px, 19vw, 290px)`
- `clamp(4px, 0.8vw, 10px)`
- `clamp(16px, 2vw, 28px)`
- `clamp(40px, 5vw, 64px)`
- `clamp(20px, 1.85vw, 25px)`
- `clamp(15px, 1.25vw, 18px)`
- `clamp(16px, 2vw, 26px)`
- `clamp(40px, 4vw, 64px)`
- `clamp(28px, 3.4vw, 56px)`
- `clamp(56px, 6vw, 96px)`
- `clamp(26px, 2.6vw, 34px)`
- `clamp(14px, 1.4vw, 18px)`
- `clamp(19px, 1.9vw, 26px)`
- `clamp(32px, 4vw, 56px)`
- `clamp(230px, 18vw, 280px)`
- `clamp(8px, 0.9vw, 12px)`
- `clamp(44px, 7vw, 110px)`
- `clamp(28px, 4vw, 64px)`
- `clamp(52px, 6vw, 84px)`
- `clamp(84px, 9vw, 140px)`
- `clamp(24px, 5vw, 72px)`
- `clamp(44px, 5.4vw, 78px)`
- `clamp(16px, 1.3vw, 20px)`
- `clamp(14px, 1.6vw, 24px)`
- `clamp(18px, 2vw, 30px)`
- `clamp(260px, 24vw, 340px)`
- `clamp(14px, 1.6vw, 22px)`
- `clamp(10px, 1.2vw, 18px)`
- `clamp(23px, 2.2vw, 32px)`
- `clamp(14px, 1.05vw, 16px)`
- `clamp(80px, 10vw, 150px)`
- `clamp(30px, 3.4vw, 50px)`
- `clamp(17px, 1.4vw, 21px)`
- `clamp(20px, 2vw, 28px)`
- `clamp(19px, 1.7vw, 25px)`
- `clamp(32px, 4vw, 48px)`
- `clamp(24px, 3vw, 48px)`
- `clamp(72px, 9vw, 132px)`
- `clamp(32px, min(4.3vw, 6.3vh), 68px)`
- `clamp(36px, 4.5vw, 64px)`
- `clamp(280px, calc((100% - (3 * clamp(18px, 2.2vw, 26px))) / 4), 360px)`
- `clamp(18px, 2.2vw, 26px)`
- `clamp(20px, 2.2vw, 28px)`
- `clamp(48px, 6vw, 96px)`
- `clamp(24px, 3vw, 56px)`
- `clamp(18px, 2.2vw, 28px)`
- `clamp(8px, 2vw, 32px)`
- `clamp(26px, min(3.44vw, 5.04vh), 54px)`
- `clamp(14px, 1.05vw, 15px)`
- `clamp(28px, 4vw, 56px)`
- `clamp(10px, 1vw, 14px)`
- `clamp(38px, 10.5vw, 50px)`
- `clamp(39px, 11vw, 52px)`
- `clamp(22px, 7vw, 29px)`

## Kako čitati spisak

- `clamp(minimum, prilagodljiva vrijednost, maksimum)` ograničava vrijednost na zadati opseg.
- `vw` zavisi od širine, a `vh` od visine viewporta.
- Više redova za isti selektor i svojstvo može značiti više izraza u istoj deklaraciji ili ugniježđeni clamp.
- Responsive pravila mogu zamijeniti osnovnu deklaraciju.
- Konačna veličina zavisi od kaskade komponentnih i responsive pravila.
- Linije se odnose na stanje fajlova prilikom izvlačenja.
