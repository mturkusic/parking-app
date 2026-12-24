# Parking Admin Panel — Status projekta
**Zadnje ažuriranje:** 24. decembar 2026.  
**Stack:** React + TypeScript + Vite + Supabase (PostgreSQL) + Vercel  
**Repo:** `mturkusic/parking-app` (folder `admin/`)

---

## 1. Šta je urađeno do sada

### UI / Layout (`App.tsx`, `style.css`)
- Prebačen raspored sa gornje navigacije na **lijevi bočni meni (sidebar)** po uzoru na desktop sistem JKP "Saobraćaj i komunikacije-Tuzla" (`#c9642f` pozadina, aktivna stavka `#c02828`, dno sa dugmetom **Odjava**, emailom i ulogom).
- Responsive podrška za mobilne uređaje (sidebar se pretvara u horizontalnu traku).
- Nazivi tabova usklađeni sa poslovnim sistemom:
  - `Pregled` (`overview`)
  - `Dugoročne karte` (`permits`)
  - `Novčane transakcije` (`payments`)
  - `Prekršajni nalozi` (`violations`)
  - `Blagajna` (`counter`)
  - `Kontrola` (`inspect`)
  - `Smjene` (`shifts`)
  - `Zone i cjenovnik` (`pricing`)
  - `Osoblje` (`staff`)

### Dugoročne karte (`admin/src/pages/Permits.tsx`)
- Filter po **kategoriji** (`permit_types`), **tablici** i **statusu**.
- Modal **`+ Nova kategorija`** za unos kategorija dugoročnih karata (`name`, `kind`, `period_unit`, `period_count`, `valid_days` PON–NED, `valid_from_hour`, `valid_to_hour`, više zona/blokova preko `permit_type_zones`, preporučena cijena u KM).
- Proširena tabela sa kolonama: `Korisnik`, `Registarske oznake`, `Važi od`, `Važi do`, `Tip karte`, `Status`, `Kanal`, `Cijena`, `Telefon`, `Napomena`, `Akcije`.
- Akcije na svakom redu (za admina):
  - **`Izmjena`** (tablica, vlasnik, telefon, napomena / broj predmeta)
  - **`Produži`** (brzi izbor +1/+3/+6/+12 mjeseci ili ručni datum `datetime-local`)
  - **`Izbriši`** (poništenje uz obavezan razlog)

### Novčane transakcije (`admin/src/pages/Payments.tsx`)
- Sumarne kartice za trenutnu stranicu: **Gotovina**, **Kartica**, **Virman**, **Ukupno**.
- Dva izvoza:
  - **`Izvezi u Excel (CSV)`** (detaljni izvoz)
  - **`Izvezi za SPIN (CSV)`** (format za računovodstvo: Datum, Broj računa, Tablica, Opis, Kanal, Način plaćanja, Iznos KM, Status, Kupac)

### Pregled i statistika naplate (`admin/src/pages/Overview.tsx`)
- Sumarne kartice (istaknut Ukupan prihod, Broj uplata, Gotovina, Kartica, Aktivne sesije sada, Aktivne karte sada).
- **SVG Donut grafikon** (bez vanjskih biblioteka) za strukturu naplate (Gotovina / Kartica / Ostalo).
- **Pregled po kanalima** (progress barovi za zadnjih 20 uplata).
- Tabela posljednjih uplata.

### Prekršajni nalozi (`admin/src/pages/Violations.tsx`)
- Sumarne kartice: **Ukupno naloga**, **Izdati (neplaćeni)**, **Plaćeni**, **Poništeni**.
- Brza pretraga po tablici, broju naloga ili zoni.
- **`Izvezi u Excel (CSV)`** za trenutno filtrirane naloge.
- Dugmad **`Štampaj`** (`ViolationSheet`) i **`Poništi`** (za admina).

---

## 2. Izmjene u bazi (Supabase SQL)

### Tabele
- `public.permit_types`: dodane kolone `valid_days integer[]`, `valid_from_hour integer`, `valid_to_hour integer`.
  - **Važna ograničenja (`CHECK`):**
    - `kind` ∈ `('hourly', 'daily', 'monthly', 'yearly')`
    - `period_unit` ∈ `('minute', 'day', 'month', 'year')`
    - `period_count > 0`, `price_cents >= 0`
- `public.permit_type_zones`: nova tabela veze (`permit_type_id`, `zone_id`).
- `public.permits`: dodane kolone `phone text`, `note text`.

### RPC funkcije
- `public.staff_permits(p_plate, p_status, p_limit, p_offset)` — ažurirana da vraća i `phone`, `note`.
- `public.admin_update_permit(p_permit_id, p_plate, p_holder_label, p_phone, p_note)` — izmjena karte.
- `public.admin_extend_permit(p_permit_id, p_new_valid_to)` — produženje važenja karte.

---

## 3. Sljedeći koraci (za nastavak)
- [ ] `admin/src/pages/Shifts.tsx` — pregled i dorada smjena
- [ ] `admin/src/pages/Counter.tsx` — blagajna (prodaja karata / naplata naloga)
- [ ] `admin/src/pages/Pricing.tsx` — zone i cjenovnik
- [ ] Povezivanje prave fiskalizacije i plaćanja (trenutno je aktivan probni način)