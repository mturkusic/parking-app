# Komponente: parking aplikacija (mobilna, prvo Android i iOS)

Svi nazivi boja, razmaka i radijusa dolaze iz `tokens.json`. Nikad sirovi hex u komponentama. Svi tekstovi su pisani iznova (bosanski), ništa iz originala.

Opšta pravila:
- Mjesto za dodir najmanje 48 px (`size.touch`).
- Svaka interaktivna stvar ima vidljiv fokus (2 px prsten, boja `accent`) i čitač ekrana naziv.
- Boja nikad nije jedini nosilac značenja (status ima i ikonu i riječ).
- Ikone: Lucide (MIT), ne tuđe.
- Font: Manrope (otvorena licenca), učitan kroz `expo-font`.

## Dugme
  varijante  primarno (accent), sekundarno (obrub), tekstualno, opasno (danger)
  veličine   sm 40, md 48, lg 56
  stanja     default, pritisnuto, fokus, onemogućeno, učitavanje (zadrži tekst za čitač ekrana)
  tokeni     radius md, tip base/700, razmak 16 horizontalno
  koristi se S01, S05, S06, S07, S09

## Polje za unos (tablica, e-mail, lozinka, kartica)
  veličine   visina 52, obrub `border-input`
  stanja     default, fokus (prsten accent), greška (obrub danger + poruka ispod), onemogućeno
  pravila    oznaka uvijek iznad polja (ne samo placeholder); tablica automatski velika slova
  koristi se S01, S06, S09

## Karta sa zonama
  elementi   podloga, poligoni zona (ispuna s uzorkom + obrub), oznaka zone (slovo), tačka "ti si ovdje"
  stanja     učitavanje, bez dozvole za lokaciju (poruka + dugme "Izaberi zonu ručno"), lokacija neuspjela (isto), prazno (nema zona u blizini)
  pravila    zone se razlikuju oznakom i uzorkom, ne samo bojom; dodir na zonu otvara tablicu s tarifama
  koristi se S02, S03

## Donja ploča (bottom sheet)
  sadržaj    izabrana zona, tarife, izbor vozila, dugme "Plati i počni"
  tokeni     radius lg gore, shadow sheet
  stanja     skupljena, proširena, učitavanje cijene, greška
  koristi se S02, S04, S05

## Kartica tarife (1 sat, 2 sata, 3 sata, cijeli dan)
  elementi   trajanje, cijena (npr. "2,00 KM"), izabrano stanje
  stanja     default, izabrano (surface-accent + obrub accent + oznaka ✓), onemogućeno
  koristi se S05

## Brojač sesije
  elementi   preostalo vrijeme (tip timer 48), zona, tablica, vrijeme isteka
  stanja     aktivna, ističe za manje od 15 min (warning + ikona + riječ "Ističe uskoro"), istekla (danger + riječ "Isteklo")
  dugmad     "Produži" (primarno), "Račun"
  pravila    čitač ekrana saopštava preostalo vrijeme tekstom, ne samo brojem koji se mijenja svake sekunde
  koristi se S07

## Lista (zone, vozila, sesije)
  varijante  red s naslovom i opisom, red s akcijom, red s oznakom statusa
  stanja     učitavanje (skeleton), prazno (kratka poruka + dugme), greška (pokušaj ponovo)
  koristi se S03, S04, S08, S09

## Oznaka statusa (chip)
  varijante  aktivna (success), ističe (warning), istekla (neutralna), neuspjela (danger)
  pravila    uvijek ikona + riječ
  koristi se S07, S08

## Kartica plaćanja
  elementi   marka, "•••• 1234", istek, izbor ili brisanje
  pravila    prikazuje se samo zadnje 4 cifre; broj kartice se unosi u formu procesora, ne u naša polja
  koristi se S06

## Obavijest u aplikaciji (toast) i push
  varijante  informacija, upozorenje, greška, uspjeh
  pravila    toast nestaje poslije 4 s osim greške; push 15 min prije isteka i pri isteku
  koristi se S07, S12

## Donja navigacija
  stavke     Karta, Sesije, Vozila, Profil (4)
  visina     64, aktivna stavka accent + oznaka teksta
  koristi se sve glavne ekrane

## Prazna stanja i greške (tekstovi pisani iznova)
  nema vozila        "Dodaj prvo vozilo da počneš parkirati."
  nema sesija        "Ovdje će biti tvoje sesije."
  bez lokacije       "Ne možemo naći tvoju lokaciju. Izaberi zonu ručno."
  plaćanje nije prošlo  "Plaćanje nije uspjelo. Nije ti ništa naplaćeno. Pokušaj ponovo."

## Provjera
  Kontrast: 14 parova, 0 grešaka (WCAG AA). Pokretanje: `python3 contrast.py tokens.json`.
  Prije izrade ekrana primitive treba napraviti u izolaciji (ekran `/design` u aplikaciji) i snimiti ga, kao provjeru sistema.
