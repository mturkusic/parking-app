# Parking panel (Faza 2)

Web panel za osoblje. Tabovi zavise od uloge:

| Uloga | Tabovi |
| --- | --- |
| Admin | Pregled, Uplate, Blagajna, Kontrola, Karte, Nalozi, Smjene, Cjenovnik, Osoblje |
| Finansije | Pregled, Uplate, Karte, Nalozi, Smjene (samo čitanje) |
| Blagajnik | Blagajna (smjena, prodaja karata, naplata naloga, zatvaranje) |
| Kontrolor | Kontrola (provjera tablice, izdavanje i štampa naloga) |

## Prije pokretanja
1. U Supabase SQL Editoru moraju biti pokrenuti `001`, `seed`, `002`, `seed_permits`, `003`, `004` i `first_admin.sql` (vidi `docs/SETUP.md`).
2. Napravi fajl `.env` (kopiraj `.env.example`) i upiši Project URL i anon/publishable ključ.
   Nikad `service_role` ni secret ključ.

## Pokretanje (PowerShell ili Command Prompt, u folderu `admin`)
    npm install
    npm run dev

Otvori adresu koju ispiše (obično http://localhost:5173) i prijavi se admin e-mailom.

## Provjera prije objave
    npm run build

Rezultat je folder `dist` koji se može postaviti na bilo koji web hosting (HTTPS je obavezan).
