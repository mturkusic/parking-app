# STATUS: gdje je projekat stao

**Ažurirano:** 23.12.2026. (Faza 3 napravljena) **Ovo je prvi fajl koji čita svako ko nastavlja rad (čovjek ili AI).**
Pravilo: ko god završi dio posla, ažurira ovaj fajl u istom koraku (vidi odjeljak "Kako nastaviti").

## Šta je projekat

Vlastita parking aplikacija (u stilu ParkON BH, ali novo ime, dizajn i vlastita baza) za grad Tuzla, BiH.
Tri dijela:

1. **Mobilna aplikacija za vozače** (`mobile/`): karta zona, plaćanje parkinga, vozila, historija.
2. **Web panel za osoblje** (`admin/`): uplate, pregled; kasnije blagajna, kontrola, nalozi, izvještaji.
3. **Baza i pravila** (`supabase/`): Postgres u Supabaseu. Sva poslovna pravila i sigurnost su u bazi.

Vlasnik projekta: Midhat Turkušić (IT inženjer, Tuzla). Piše bosanski (ijekavica). Radi na Windowsu s VS Code.

## Stanje po dijelovima

| Dio | Stanje | Provjereno kako |
| --- | --- | --- |
| Baza 001 (vozači, sesije, plaćanje, zone) | Gotovo | Test na Postgresu 16 (bez PostGIS-a). Radi na pravom Supabaseu kod vlasnika. |
| Baza 002 (uloge, karte, blagajna, računi, brisanje podataka) | Gotovo, **pokrenuto na vlasnikovom novom Supabase projektu** | 102 automatske provjere (`supabase/tests/`) |
| Mobilna aplikacija | Gotova prva verzija, **radi na telefonu vlasnika** (prijava prošla) | tsc, Android i iOS bundle, ručno na telefonu |
| Mobilna: kupovina karata | **Nije napravljeno** (funkcija `buy_permit` u bazi postoji) | |
| Web panel: prijava, Pregled, Uplate | Gotovo, **radi s pravom bazom** (vlasnik potvrdio 23.12.) | ručno + test u pregledniku |
| Baza 003 (popis osoblja, smjene, karte, evidencija promjena cjenovnika) | Gotovo, **još nije pokrenuto na pravom Supabaseu** | 137 automatskih provjera (001-003), 0 grešaka |
| Web panel Faza 3: Blagajna, Karte, Smjene, Cjenovnik, Osoblje (uloge vide različite tabove) | Gotovo, **još nije probano s pravom bazom** | tsc, build, 30 provjera u pregledniku s lažnim Supabase odgovorima (`admin/tests/`) |
| Web panel: kontrola tablica, nalozi, izvještaji | **Nije napravljeno** | |
| Prekršajni nalozi (tabela, funkcije, ekran kontrolora, štampa) | **Nije napravljeno ni projektovano u bazi** | |
| Fiskalizacija (fiskalni most) | **Nije napravljeno.** Čeka model uređaja i dokumentaciju protokola | |
| Pravo plaćanje karticom | **Nije napravljeno.** Plaćanje je simulirano (`provider = 'fake'` / `'counter'`) | |
| Push obavijesti, reset lozinke, ikone u navigaciji | Nije napravljeno | |
| Ime i logo (`replica-brand`) | Nije urađeno. Privremeni naziv "parking-app" / "Parking panel" | |
| Baza 003 (popis osoblja, smjene, karte, evidencija promjena cjenovnika) | **Gotovo, radi na pravom Supabaseu** (vlasnik potvrdio 23.12.) | 137 automatskih provjera + ručno na pravoj bazi 
| Web panel Faza 3: Blagajna, Karte, Smjene, Cjenovnik, Osoblje | **Gotovo, radi s pravom bazom** (vlasnik potvrdio 23.12.) | Kreirano vozilo i karta, pregled uplata na panelu, mjesečna karta preko blagajne, otvaranje i zatvaranje blagajne |
| Mobilna aplikacija (`mobile/`) | **Radi na Androidu (Expo Go)** | Kreirano vozilo i karta, podaci o uplati vidljivi u admin panelu |

## Trenutni presjek i SLJEDEĆI KORAK (23.12.2026.)

**Faza 3 je u potpunosti završena i potvrđena na pravoj bazi.**

1. **Aktivna faza — Faza 5 (Prekršajni nalozi i kontrola):**
   - `check_plate(p_plate, p_zone_id)` već postoji u bazi (`002_staff_permits.sql`).
   - Prvi dio (ne zavisi od forme naloga): ekran kontrolora u `admin/` koji poziva `check_plate` i prikazuje "važi / ne važi" + `valid_until`.
   - Drugi dio (čeka podatke od vlasnika): migracija `004_violations.sql`, tabela `violations`, funkcije `issue_violation`, `pay_violation_counter`, `cancel_violation`, te ispis/PDF naloga.
2. **Blokirana faza — Faza 4 (Fiskalni most):**
   - Čeka: model fiskalnog uređaja, način spajanja (USB/serijski/mreža), protokol i potvrdu Porezne uprave/računovođe.

**Podaci koji se čekaju od vlasnika za dovršetak Faze 5:**
1. Polja prekršajnog naloga (prazan primjerak obrasca).
2. Iznosi kazni (po zoni/prekršaju ili fiksni) i eventualni rok/popust.
3. Pravilo protiv dupliranja (npr. zabrana novog naloga istoj tablici u roku od X sati / isti dan).

## Nije provjereno (ne pretpostavljaj da radi)

- **PostGIS dio lokalno** nije testiran (nema ga u testnom Postgresu), ali **na pravom Supabaseu radi**: vlasnik potvrdio da se zona prikazuje, sesija plaća i uplata vidi u panelu.
- **Brisanje naloga iz Supabase prijave** (`admin_process_deletion` briše iz `auth.users`). U testu je `auth.users` zamjena. Isprobati prvo na probnom nalogu.
- **Ekrani Faze 3 s pravom bazom** (Blagajna, Karte, Smjene, Cjenovnik, Osoblje) i migracija 003. Provjereno samo s lažnim odgovorima i lokalnim testom baze.
- Smjer plaćanja karticom i fiskalizacija nisu povezani: račun uvijek ostaje `not_fiscalized`.
- `001_init.sql` je ispravljen nakon prvog pokretanja (PostGIS šema `extensions`). Na vlasnikovom **novom** Supabase projektu mora proći iz početka. Stari projekat vlasnika ima tuđe tabele i ne koristi se za parking.
- Ništa od ovoga nije provjereno na iOS uređaju. Samo na Androidu vlasnika (Expo Go).

## Poznata ograničenja i dugovi

- Zona u `seed.sql` je **probni pravougaonik u centru Tuzle**, ne prava zona. Cijene su probne.
- Cijene karata u `seed_permits.sql` su **probne** (dnevna 8 KM, mjesečna 40 KM, godišnja 400 KM).
- Tab traka u mobilnoj aplikaciji nema ikona (sukob verzija paketa `@expo/vector-icons` s Reactom).
- `mobile/` i `admin/` imaju zaključane (pinned) verzije paketa. Ne ažurirati bez razloga i bez provjere `npm install` i `npm run build`.
- Aplikacija ne šalje push obavijesti, pa obavijest o isteku sesije nije moguća.
- Računi su `not_fiscalized`. To je namjerno dok se ne poveže fiskalni uređaj.

## SLJEDEĆI KORAK (ovdje nastavi)

1. **Vlasnik:** pokrenuti `003_phase3_screens.sql` u Supabaseu, pa isprobati Blagajnu (dodijeliti sebi ili probnom nalogu ulogu blagajnika) i ostale ekrane. Javiti šta ne radi.
2. **Faza 5: prekršajni nalozi i kontrola** (vidi `ROADMAP.md`). Treba prazan primjerak naloga i iznosi kazni od vlasnika. Ekran kontrolora i `check_plate` mogu početi i prije toga.
3. **Faza 4: fiskalni most** čeka od vlasnika: model uređaja, način spajanja, dokumentacija protokola.

Čekaju se od vlasnika (ne blokiraju Fazu 5 osim iznosa i forme naloga):
1. Tačan model fiskalnog uređaja, način spajanja (USB, serijski, mreža) i dokumentacija protokola.
2. Prazan primjerak prekršajnog naloga i iznosi kazni.
3. Potvrda Porezne uprave ili računovođe da se uređaj smije koristiti s novim softverom.

## Kako nastaviti (za čovjeka ili AI)

1. Pročitaj `AGENTS.md` (u korijenu), pa ovaj fajl, pa `ROADMAP.md`.
2. Pokreni `supabase/tests/run_local_tests.sh`. Mora ispisati `FAIL: 0`. Ako ne, popravi prije bilo čega novog.
3. Radi samo jednu fazu iz `ROADMAP.md`. Provjeri kriterije prihvatanja te faze.
4. Svaku promjenu baze piši kao **novu migraciju** (`003_...sql`), nikad ne mijenjaj već pokrenute (`001`, `002`) osim ako vlasnik nije još pokrenuo. Vlasnik je **već pokrenuo 001**, a 002 tek treba.
5. Za svaku novu funkciju u bazi dodaj provjere u `supabase/tests/` za svaku ulogu.
6. Na kraju ažuriraj tabelu "Stanje po dijelovima" i "Sljedeći korak" u ovom fajlu i dodaj odluke u `DECISIONS.md`.
