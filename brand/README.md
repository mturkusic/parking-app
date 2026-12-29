# Logo i boje (brend)

Logo je firme JKP "Saobraćaj i komunikacije-Tuzla" d.o.o. Izvor je `logo-original.svg` (CorelDRAW izvoz, nije mijenjan).

| Fajl | Šta je |
| --- | --- |
| `logo-original.svg` | Original koji je vlasnik poslao. Ima prazan prostor oko znaka, skrivenu crvenu kopiju izvan platna i dvije iste ugrađene slike (553 KB). |
| `logo-full.svg` | Očišćen i izrezan puni logo, tamnoplavi tekst. Za svijetlu pozadinu. |
| `logo-full-light.svg` | Isti, ali s bijelim tekstom. Za tamnoplavu pozadinu (bočni meni panela). |
| `logo-mark.svg` | Samo znak (plavi kvadrat sa strelicom), bez teksta i lukova. Za ikonu aplikacije. |

Znak je u originalu **rasterska slika** (532 x 628 px) unutar SVG-a, pa se pri velikim ikonama malo zamuti. Ako firma ima pravi vektorski znak, zamijeni ga ovdje i ponovo napravi PNG-ove ispod.

## Gdje se koriste (PNG kopije)

- `mobile/assets/logo.png`: prijava i zaglavlja u aplikaciji.
- `mobile/assets/icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `splash-icon.png`, `favicon.png`: ikona aplikacije i početni ekran. Znak na tamnoplavoj (`#0b2a5b`) pozadini.
- `admin/public/logo.png` (prijava), `logo-light.png` (bočni meni), `logo-mark.png`, `favicon.png` (ikona u kartici preglednika).

## Boje

Izvedene iz logoa i iste u aplikaciji (`mobile/src/theme/tokens.ts`), panelu (`admin/src/styles.css`) i `docs/reference/tokens.json`.

| Ime | Vrijednost | Gdje |
| --- | --- | --- |
| Tamnoplava (naglasak) | `#0b2a5b` | dugmad, zaglavlja, bočni meni, pozadina ikone |
| Tekst logoa | `#000080` | samo u logou |
| Plava iz znaka | `#758cc6` | samo u logou |
| Aktivna stavka menija | `#2f56a8` | panel |

Pri izmjeni boja mijenjaju se **sva tri** mjesta. Kontrast je provjeren (bijelo na `#0b2a5b` je 14:1, na `#2f56a8` 7:1).
