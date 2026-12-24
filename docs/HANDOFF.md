# HANDOFF: Protokol za nastavak rada

Ovaj fajl postoji da bilo koji programer ili AI asistent može nastaviti rad u minuti, bez pogađanja i bez pitanja "zašto je ovo ovako".

## Zlatno pravilo rada (Workflow)

1. **Svaki novi korak počinje provjerom:** `docs/STATUS.md` → sekcija `SLJEDEĆI KORAK`.
2. **Arhitektura:** Sva poslovna logika i sigurnost su u Postgresu (`SECURITY DEFINER`, `set search_path = public`, `require_role(...)`, `write_audit(...)`). Klijenti (`mobile/` i `admin/`) su tanki i nikad ne pišu direktno u `sessions`, `payments`, `permits`, `receipts`, `audit_log`.
3. **Migracije:** Samo se dodaju novi fajlovi (`004_*.sql`, `005_*.sql`). Već pokrenute migracije (`001`, `002`, `003`) se **nikad ne mijenjaju**.
4. **Prije kraja bilo koje sesije (obavezno ažuriranje):**
   - Ažuriraj tabelu i `SLJEDEĆI KORAK` u `docs/STATUS.md`.
   - Ako je dodata tabela ili funkcija, dopiši je u `docs/DATABASE.md`.
   - Ako je donesena tehnička odluka, zapiši je kao novu stavku u `docs/DECISIONS.md` (sa datumom i razlogom: "Zašto je ovo ovako").
   - Za svaku novu SQL funkciju dodaj test po ulogama u `supabase/tests/` i pokreni `bash supabase/tests/run_local_tests.sh` (mora biti `FAIL: 0`).

## Šta je već urađeno i zašto je tako

- **Novac:** Uvijek cijeli brojevi u feningima (`integer cents`, valuta `BAM`), radi izbjegavanja floating-point grešaka.
- **Vrijeme:** U bazi `timestamptz` (UTC), prikaz u aplikacijama `Europe/Sarajevo`.
- **Plaćanja:** Trenutno simulirana (`provider = 'fake'` za aplikaciju, `'counter'` za blagajnu). Crvena oznaka "Probni način" ostaje dok se ne uvede pravi procesor (Faza 6).
- **Fiskalizacija:** Svi računi ostaju `fiscal_status = 'not_fiscalized'` dok se ne dobije dokumentacija fiskalnog uređaja (Faza 4).
- **Tablice:** Uvijek normalizovane putem `normalize_plate_text`.
- **PostGIS:** Funkcije koje koriste `st_*`, `geometry` ili `geography` moraju imati `set search_path = public, extensions`.
- **Paketi:** U `mobile/` i `admin/` verzije su zaključane (`react` i `react-dom` 19.3.0). Ne ažurirati bez potrebe i bez provjere `npx tsc --noEmit` / `npm run build`.

## Šablon za predaju smjene (zalijepi u `STATUS.md` nakon svakog zadatka)

- **Urađeno:** [kratko 1-2 rečenice]
- **Novi fajlovi / migracije:** [npr. `004_violations.sql`]
- **Testirano:** [komanda i rezultat, npr. `FAIL: 0`, `npm run build OK`]
- **Nije provjereno:** [šta vlasnik mora ručno provjeriti na pravoj bazi/uređaju]
- **Sljedeći tačan korak:** [jedna konkretna rečenica šta sljedeći radi]
