# Arhitektura

```
 Vozač (telefon)                Osoblje (računar / telefon)
 mobile/  Expo + React Native   admin/  React + Vite (web)
        \                              /
         \   Supabase JS (HTTPS)      /
          v                          v
        +-----------------------------------+
        |  Supabase                         |
        |   Auth  (e-mail + lozinka)        |
        |   Postgres 16 + PostGIS           |
        |    - tabele + RLS pravila         |
        |    - SECURITY DEFINER funkcije    |  <- poslovna pravila i novac
        +-----------------------------------+
                         ^
                         | (planirano, Faza 4) lokalni HTTP
              Fiskalni most na računaru blagajne
                         |
                  Fiskalni uređaj
```

## Osnovno pravilo: aplikacije su "tanke", baza je šef

- Klijenti (mobile, admin) **ne pišu direktno** u tabele sesija, plaćanja, karata, računa ni evidencije. Sve to rade samo kroz funkcije u bazi (`start_session`, `buy_permit`, `sell_permit_counter`, ...).
- Svaka funkcija sama provjerava **ko je pozivalac i koju ulogu ima**. Provjera nije u aplikaciji, jer se aplikacija može zaobići.
- Klijent koristi samo **anon/publishable ključ**. `service_role` ključ se nikad ne stavlja u aplikaciju, panel, `.env` fajl u repozitoriju ni chat.

## Uloge

`profiles.role`: `user` (vozač, zadano), `inspector` (kontrolor), `cashier` (blagajnik), `finance`, `admin`.
Ulogu mijenja samo admin kroz `admin_set_role`. Prvi admin se postavlja ručno skriptom `supabase/first_admin.sql`.

| Šta | user | inspector | cashier | finance | admin |
| --- | :-: | :-: | :-: | :-: | :-: |
| Svoje sesije, vozila, uplate, karte | da | da | da | da | da |
| Kupovina karte (aplikacija/web) | da | | | | |
| `check_plate` (važi / ne važi, bez ličnih podataka) | | da | da | | da |
| Otvaranje/zatvaranje smjene, prodaja karte na blagajni | | | da | | da |
| Pregled svih uplata i zbirova (bez e-maila kupca) | | | | da | da |
| E-mail kupca u uplatama | | | | | da |
| Zone (naziv, aktivnost), tarife, vrste karata | | | | | da |
| Uloge, poništavanje karte, obrada zahtjeva za brisanje, evidencija radnji | | | | | da |
| Izdavanje prekršajnog naloga | | da | | | da |
| Naplata naloga na blagajni, pretraga naloga | | | da | | da |
| Pregled svih naloga | | | | da | da |
| Poništavanje neplaćenog naloga, vrste prekršaja i iznosi | | | | | da |

Tačna pravila su u RLS politikama i `require_role(...)` pozivima u `002_staff_permits.sql`. Ako se tabela i kod razlikuju, **kod je istina**.

## Novac i vrijeme

- Iznosi su **cijeli brojevi u feninzima** (`*_cents`), valuta `BAM`. Nikad float.
- Vrijeme je `timestamptz` (UTC). Prikaz je u `Europe/Sarajevo`. Kalendarski računi za karte (mjesec, godina) rade po lokalnom vremenu (`permit_end`).
- Svako plaćanje ima **idempotency ključ** (jedinstven po korisniku ili blagajniku). Ponovljen zahtjev vraća isti rezultat, ne naplaćuje dvaput.
- Preklapanja zabranjuje baza (exclusion constraint), ne aplikacija: dvije aktivne sesije za isto vozilo, dvije aktivne karte za istu tablicu, grad i zonu.
- Tablica se svuda sprema kao **velika slova i brojevi bez crtica i razmaka** (`A12-B-345` postaje `A12B345`).

## Plaćanje (trenutno LAŽNO)

Plaćanje upisuje red u `payments` sa `provider = 'fake'` (aplikacija) ili `'counter'` (blagajna). Nema stvarne naplate.
Kad se izabere procesor plaćanja, zamjenjuje se **unutrašnjost** `start_session`, `extend_session` i `buy_permit`, a potpisi funkcija i klijenti ostaju isti. Broj kartice nikad ne smije doći na naš server (koristi se procesorov obrazac/SDK).

## Računi i fiskalizacija

Svaka uspješna uplata automatski dobije red u `receipts` (trigger `make_receipt`) sa brojem `R-GGGG-NNNNNN`.
`receipts.fiscal_status` je `not_fiscalized` dok se ne poveže fiskalni uređaj (Faza 4). Vidi `LEGAL_FISCAL.md`.

## Lični podaci

- Evidencija radnji (`audit_log`) je samo za dodavanje: ni izmjena ni brisanje, čak ni vlasniku baze (trigger).
- Kontrolor dobija samo "važi / ne važi", izvor i do kada. Ne vidi ime ni e-mail.
- Brisanje na zahtjev: `admin_process_deletion` anonimizira tablice, odvaja sesije i uplate od osobe i briše nalog, ali **zadržava račune** (knjigovodstvo). Odbija se ako korisnik ima aktivnu sesiju ili kartu, ili je račun osoblja.

## Aplikacije

- `mobile/`: Expo SDK 58, React Native 0.88, TypeScript, Expo Router (`Stack.Protected` za prijavu). Podaci kroz `src/lib/api.ts`. Izgled iz `src/theme/tokens.ts` (generisano iz `docs/reference/tokens.json`, ne mijenjati ručno).
- `admin/`: Vite + React 19 + TypeScript, bez routera (dva taba u `App.tsx`). Isti dizajn tokeni (u `styles.css`).
- Uloga se čita iz `profiles.role`, ali to je samo za prikaz menija. **Prava provodi baza.** Tabovi panela po ulozi: admin (Pregled, Uplate, Blagajna, Kontrola, Karte, Nalozi, Smjene, Cjenovnik, Osoblje), finansije (Pregled, Uplate, Karte, Nalozi, Smjene), blagajnik (Blagajna), kontrolor (Kontrola). Admin vidi i Kontrolu, finansije i Naloge. Definisano u `TABS` u `admin/src/App.tsx`.
- Prodaja na blagajni šalje **idempotency ključ** koji se mijenja čim se promijeni bilo koje polje forme, a ponavlja se samo pri ponovnom pokušaju iste prodaje (dupli klik, pad veze). Isti obrazac treba za svaku novu naplatu.
