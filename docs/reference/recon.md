# Recon mapa: ParkON BH (Android, iOS)

Opseg: mobilna aplikacija za pronalazak zone, pokretanje i plaćanje parkinga u BiH (korisnička strana). Operaterska desktop aplikacija je zabilježena, ali je izvan prve verzije.
Za koga: nije određeno (vlastiti proizvod / lokalni operater / niša). Odluka utiče na korak `replica-architect`.
Datum: 2026-12-20

## Važna napomena o pouzdanosti

Javni izvori daju spisak funkcija i recenzije korisnika, ali **ne opisuju ekrane**. Ekrani i tokovi ispod su zaključeni iz opisa funkcija i recenzija. Svaki red ima oznaku: `potvrđeno` (piše u opisu ili recenziji) ili `pretpostavka` (logičan zaključak). Za pravu inventuru ekrana treba proći kroz vlastiti nalog u aplikaciji.

## Izvori

| # | izvor | URL | napomena |
| --- | --- | --- | --- |
| 1 | Google Play listing | https://play.google.com/store/apps/details?id=com.argonsistemi.parkonbh | opis, recenzije, data safety; 5K+ preuzimanja, ocjena oko 2.2 (33 recenzije) |
| 2 | Stranica proizvoda | https://argon.ba/product/parkon-bh | modularno rješenje, povezivanje s parking platformom, javni i privatni modeli plaćanja |
| 3 | Desktop aplikacija (operater) | https://www.argon.ba/product/parking-desktop-aplikacija | moduli: Tarife, Pretplatnici, Izvještaji, Operaterski nadzor, Konfiguracija opreme |
| 4 | SourceForge opis | https://sourceforge.net/app/parkon-bh/android/ | isti spisak funkcija, potvrda razvijača |
| 5 | App Store | nije pronađen | pretraga nije vratila iOS listing za ParkON BH (SmartParkBH i BH Parking su druge aplikacije) |

Razvijač: Argon Sistemi d.o.o., Sarajevo.

## Osnovna petlja

Korisnik odabere vozilo i zonu, plati bezgotovinski u aplikaciji i dobija obavijesti dok sesija traje.

## Ekrani (zaključeno)

| ID | ekran | kako se dolazi | svrha | ključne komponente | stanja | pouzdanost |
| --- | --- | --- | --- | --- | --- | --- |
| S01 | Registracija / prijava | prvo otvaranje | nalog korisnika | forma, validacija | greška | pretpostavka |
| S02 | Karta zona | početni ekran | interaktivna karta parking zona | karta, markeri zona, pretraga | lokacija odbijena, lokacija neuspjela, učitavanje | potvrđeno |
| S03 | Odabir zone | s karte ili ručno | ručni izbor kad lokacija ne radi | lista zona | prazno | potvrđeno (recenzija: u Tuzli ručni izbor) |
| S04 | Odabir vozila | prije starta | izbor registarske tablice | lista tablica | nema vozila | potvrđeno |
| S05 | Odabir trajanja | nakon zone i vozila | 1 sat ili cijeli dan | birač trajanja | | potvrđeno (recenzija: samo 1 h ili dan) |
| S06 | Plaćanje karticom | pri startu | unos i čuvanje kartice | forma kartice | greška plaćanja | potvrđeno |
| S07 | Aktivna sesija | nakon plaćanja | preostalo vrijeme, status | brojač, dugme produži/zaustavi | aktivna, ističe, istekla | potvrđeno (status i obavijesti) |
| S08 | Historija sesija | meni | aktivne i završene sesije | lista, račun | prazno | potvrđeno |
| S09 | Moja vozila | meni | više tablica na jednom nalogu | lista, forma za dodavanje | prazno | potvrđeno |
| S10 | Račun / potvrda | iz historije | račun za sesiju | detalji sesije | | potvrđeno |
| S11 | Postavke / profil | meni | nalog, jezik, brisanje podataka | | | pretpostavka (data safety: brisanje na zahtjev) |
| S12 | Obavijesti | sistemski | upozorenje prije isteka | push | | potvrđeno |

## Tokovi

```
F01 Korisnik plati parking
    S02 karta -> S04 vozilo -> S05 trajanje -> S06 plaćanje -> S07 aktivna sesija
    klikova na srećnom putu: oko 5 (pretpostavka)
    edge: lokacija ne radi (ručno S03), prva kartica ne pokrene sesiju (prijavljena greška),
          zona izvan pokrivenosti, nema vozila u nalogu

F02 Korisnik provjeri status i obavijest
    S07 -> push prije isteka
    edge: aplikacija ugašena, obavijest propuštena

F03 Korisnik doda vozilo
    S09 -> forma tablice -> S04
    edge: duplikat tablice, neispravan format

F04 Korisnik pregleda historiju i račun
    S08 -> S10
    edge: prazna historija

F05 Korisnik obriše podatke
    S11 -> zahtjev za brisanje   (pretpostavka)
```

## Komponente

| komponenta | varijante | stanja | gdje |
| --- | --- | --- | --- |
| Karta sa zonama | zone u bojama, trenutna lokacija | učitavanje, bez lokacije | S02 |
| Lista (zona, vozila, sesija) | s ikonom, s akcijom | prazno, učitavanje | S03, S04, S08, S09 |
| Dugme | primarno, sekundarno | default, onemogućeno, učitavanje | sve |
| Forma (tablica, kartica) | tekst, broj | greška, validacija | S01, S06, S09 |
| Brojač sesije | aktivno, upozorenje | ističe, isteklo | S07 |
| Obavijest (push) | upozorenje, potvrda | | S07, S12 |

## Zaključeni model podataka

```
Korisnik     id, email/telefon, jezik, created_at
             dokaz: S01, data safety (brisanje podataka); pouzdanost: srednja
Vozilo       id, korisnik_id, tablica, naziv
             dokaz: više tablica po nalogu; pouzdanost: visoka
Zona         id, grad, naziv, geometrija, tarifa_id, operater_id
             dokaz: karta zona, prilagođene zone za BiH; pouzdanost: visoka
Tarifa       id, zona_id, trajanje (1 h, dan), cijena
             dokaz: recenzija (samo 1 h ili dan), modul Tarife u desktop aplikaciji; pouzdanost: srednja
Sesija       id, korisnik_id, vozilo_id, zona_id, start_at, end_at, status (aktivna | istekla | završena), iznos
             dokaz: S07, S08; pouzdanost: visoka
Plaćanje     id, sesija_id, način (kartica), status, iznos, račun
             dokaz: S06, S10, data safety (financijski podaci); pouzdanost: srednja
Operater     id, naziv, platforma (integracija)
             dokaz: "povezivanje s parking platformom"; pouzdanost: srednja
```

Veze: Korisnik 1-n Vozilo, Korisnik 1-n Sesija, Vozilo 1-n Sesija, Zona 1-n Tarifa, Zona 1-n Sesija, Sesija 1-1 Plaćanje, Operater 1-n Zona.

## Šta korisnici kažu (javne recenzije, uzorak od 3)

- Plaćanje karticom radi, ali pri prvom unosu kartice parking sesija se ne pokrene.
- Lokacija često ne radi u Tuzli, pa se zona bira ručno iako je dozvola data.
- Moguće je platiti samo 1 sat ili cijeli dan; traže se 2 i 3 sata.

Uzorak je mali; za ozbiljnu analizu koristi `replica-entrepreneur`.

## Operaterska strana (desktop aplikacija, zabilježeno)

Moduli: Tarife, Pretplatnici, Izvještaji, Operaterski nadzor, Konfiguracija opreme. Izvan opsega prve verzije.

## Izvan opsega (ne može ili ne treba kopirati)

- Integracija s parking platformama i uređajima operatera (kontroleri, naplatne jedinice): ugovori i hardver operatera.
- Podaci o zonama i tarifama konkretnih gradova: pripadaju operaterima.
- Platni procesor i kartična plaćanja: traže ugovor s procesorom i usklađenost (PCI).
- Brend, logo, tekstovi i grafike ParkON BH.
- Mreža operatera i pretplatnika.

## Veličina

Ekrana 12 (zaključeno), tokova 5, entiteta 7. Teški dijelovi: integracija s operaterskim sistemom (provjera plaćenih sesija), plaćanje karticom, tačna lokacija i zone, pouzdane push obavijesti. Veličina: M za samu mobilnu aplikaciju s lažnim operaterom i probnim plaćanjem; L ako treba prava integracija s operaterima i procesorom.

## Sljedeći korak

`/replica-architect`, ali prvo treba odlučiti: za koga je klon i hoće li se povezivati s pravim operaterom.
