# STATUS: gdje je projekat stao

**Ažurirano:** 29.12.2026. (logo i plava paleta u aplikaciji i panelu, ikona i splash, plan javnog portala) **Ovo je prvi fajl koji čita svako ko nastavlja rad (čovjek ili AI).**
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
| Baza 005 (admin mijenja oznaku i grad zone) | Gotovo, **još nije pokrenuto na pravom Supabaseu** | 18 novih provjera, ukupno 217 (001-005), 0 grešaka |
| Panel na telefonu (meni koji se prevlači, tabele kao kartice) | Gotovo, provjereno u preglednikom s lažnim odgovorima (390 px) | `phase6_ui_test.cjs` 9/9; stvarni telefon još nije probano |
| Baza 004 (prekršajni nalozi, vrste prekršaja, naplata naloga, zajednička provjera važenja) | Gotovo, **još nije pokrenuto na pravom Supabaseu** | 199 automatskih provjera (001-004), 0 grešaka |
| Web panel Faza 5: Kontrola (provjera tablice, izdavanje naloga, štampa), Nalozi (pregled, poništavanje), naplata naloga na Blagajni, vrste prekršaja u Cjeniku | Gotovo, **još nije probano s pravom bazom** | tsc, build, 27 provjera u pregledniku s lažnim odgovorima |
| Prekršajni nalog: **zvanični obrazac, iznosi kazni, pravni tekst** | **Nema ih.** Štampa je PROBNI obrazac; iznosi se unose u Cjeniku (nema unaprijed upisanih kazni) | čeka vlasnika |
| Kontrola: skeniranje tablice kamerom, Bluetooth štampač | **Nije napravljeno** (samo ručni unos tablice i štampa iz preglednika) | |
| Web panel: izvještaji | **Nije napravljeno** | |
| Fiskalizacija (fiskalni most) | **Nije napravljeno.** Čeka model uređaja i dokumentaciju protokola | |
| Pravo plaćanje karticom | **Nije napravljeno.** Plaćanje je simulirano (`provider = 'fake'` / `'counter'`) | |
| Push obavijesti, reset lozinke, ikone u navigaciji | Nije napravljeno | |
| Mapa u aplikaciji | **OpenStreetMap preko Leaflet-a u WebView-u** (Gemini, 27.12.), `react-native-maps` se više ne koristi. Zone, oznake, "Moja lokacija", automatsko praćenje lokacije na 15 m | tsc prolazi; **radi li u samostalnom APK-u i uz stvarne pločice nije potvrđeno** |
| Vozila: unos tablica | BiH i strane tablice (Gemini, 27.12.). Aplikacija formatira BiH tablicu u `A12-B-345` i mijenja O/0 po položaju; baza sprema samo slova i brojeve (`A12B345`) | tsc; pravilo O/0 postoji samo u aplikaciji, ne u bazi ni u panelu (vidi nalaz 7) |
| Javni portal za građane (siktz.ba: satne i mjesečne karte, provjera i plaćanje doplatnih karata) | **Nije napravljeno.** Plan i analiza u `docs/PORTAL_SIKTZ.md` | čeka odluke vlasnika |
| Logo i paleta | **Urađeno 28-29.12.:** logo JKP-a u aplikaciji (prijava, zaglavlja), u panelu (prijava, bočni meni, ikona u kartici), ikona aplikacije i splash iz znaka; tamnoplava `#0b2a5b` paleta ista u aplikaciji, panelu i `docs/reference/tokens.json`. Vidi `brand/README.md` | tsc, build, `expo prebuild` (ikone, boja splasha), snimci panela; **nije provjereno na telefonu** (ikona i splash tek u novom APK-u) |
| Ime aplikacije | Još privremeno: "Parking App" / "Parking Tuzla" / "Parking panel". Pravo ime (replica-brand) nije izabrano | čeka vlasnika |

## Nije provjereno (ne pretpostavljaj da radi)

- **PostGIS dio lokalno** nije testiran (nema ga u testnom Postgresu), ali **na pravom Supabaseu radi**: vlasnik potvrdio da se zona prikazuje, sesija plaća i uplata vidi u panelu.
- **Brisanje naloga iz Supabase prijave** (`admin_process_deletion` briše iz `auth.users`). U testu je `auth.users` zamjena. Isprobati prvo na probnom nalogu.
- **Ekrani Faza 3 i 5 s pravom bazom** (Blagajna, Karte, Smjene, Cjenovnik, Osoblje, Kontrola, Nalozi) i migracije 003 i 004. Provjereno samo s lažnim odgovorima i lokalnim testom baze.
- **CI na GitHubu** (`.github/workflows/ci.yml`) još nikad nije pokrenut na GitHubu. Prvi push može pokazati sitne greške u njegovoj konfiguraciji.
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

## OTVORENI NALAZI (revizija prave baze, 25.12.2026)
RIJEŠENO 25.12.: `006_security_lockdown.sql` (pokrenut na pravoj bazi, uspjelo) i `007_sync_live_state.sql` (u repozitoriju; baza iz migracija 001-007 poređena s ispisom prave baze, razlika nema; na živoj bazi ga ne treba pokretati). Sljedeća migracija je 008 (pravila dugoročnih karata i evidencija), pa 009-011.
Nalazi 1, 3 (kod), 4 i 5 (evidencija) su i dalje otvoreni. Novo: `admin_extend_permit` i `admin_update_permit` ne pišu u evidenciju (admin može produžiti kartu bez uplate i bez traga); zones/parking_lots/permit_type_zones nemaju okidač za evidenciju dodavanja i brisanja; `staff_report_payments` vraća najviše 1000 redova (izvoz za SPIN se tiho skraćuje).
Izvor: ispis `introspect_structure.sql` i `introspect_functions.sql` iz prave Supabase baze + pregled koda na GitHubu.
Dio baze je mijenjan izvan migracija (Gemini, direktno u Supabaseu), pa repozitorij i baza NISU isti.
1. **Prijava korisničkim imenom otkriva e-mail.** `email_for_username(text)` je SECURITY DEFINER i dostupna odjavljenom korisniku (anon); `admin/src/pages/Login.tsx` je koristi, a poruka "Korisničko ime ne postoji." otkriva koja imena postoje. Tijelo funkcije NIJE viđeno. Odluka vlasnika: ukloniti prijavu korisničkim imenom (samo e-mail) ili je preseliti na server s ograničenjem pokušaja. Migracija 006 je namjerno ne dira.
2. **anon ima nepotrebna prava** (11 funkcija, tabele parking_lots i permit_type_zones). RLS trenutno blokira upis, ali to je jedina brana. Popravlja `006_security_lockdown.sql` (testirana, phase10).
3. **Panel i baza se ne slažu:** `zones` nema pravo INSERT ni UPDATE nad color/center_lat/center_lng/radius_m, a `permit_type_zones` ima RLS bez politika. `Permits.tsx` ne provjerava grešku pri upisu zona za kartu, pa javi uspjeh i kad ništa nije sačuvano. 006 daje prava; kod treba popraviti.
4. **Pravila dugoročnih karata se ne provjeravaju pri kontroli:** `plate_validity` ne gleda `valid_days`, `valid_from_hour`, `valid_to_hour` ni `permit_type_zones`; karta za više zona dobije `zone_id = null` i važi u cijelom gradu.
5. **Okidači i tijela funkcija nisu viđena:** `introspect_structure.sql` je imao grešku (sekcija okidača prazna); popravljeno, a `introspect_more.sql` traži i tijela email_for_username, admin_update_profile, my_sessions, handle_new_user, extend_session. U mojim migracijama `zones_audit` je samo AFTER UPDATE (dodavanje i brisanje zone se ne bilježi); stanje u pravoj bazi je neprovjereno.
6. Migracije 009 (my_permits), 010 (reports), 011 (zone_shapes, treba PostGIS) i ZoneMap/Reports/Karte u aplikaciji su napisane i testirane, ali NISU isporučene dok se ne uskladi model zona (krugovi i `parking_lots` kod Geminija, poligoni kod mene).

7. **Mapa u aplikaciji (Geminijeva izvedba, 27.12.):** `mobile/src/app/(tabs)/index.tsx` učitava Leaflet s `unpkg.com` (CDN), pa mapa ne radi ako je unpkg nedostupan ili nema interneta, a pločice se traže s `tile.openstreetmap.org` bez HTTP Referera (WebView nema `baseUrl`), što OSM politika traži i što može dati 403. Javni OSM serveri nisu za pravi promet. Plan: ugraditi Leaflet u aplikaciju, dodati `baseUrl`, adresu pločica staviti u `EXPO_PUBLIC_MAP_TILE_URL`. Paket `react-native-maps` je ostao u `package.json`, a ne koristi se (ukloniti).
8. **Pravilo O/0 u tablicama** živi samo u `mobile/src/lib/format.ts`. Panel (`admin/src/lib/format.ts`) i baza (`normalize_plate`) ga ne primjenjuju, pa kontrolor koji upiše `012K345` ne nađe vozilo upisano kao `O12K345`. Treba jedno pravilo u bazi.
9. **Doplatna dnevna karta (DDPK) i prekršajni nalog su na siktz.ba dva različita akta:** doplatna karta se plaća u roku, a tek nakon roka kreće prekršajni postupak. Naš model ima samo `violations` ("nalozi"). Prije javnog portala treba odlučiti da li je `violations` DDPK ili prekršajni nalog (vidi `PORTAL_SIKTZ.md`).

10. **Testovi panela u pregledniku (`admin/tests/*.cjs`) su zastarjeli u odnosu na Geminijeve izmjene** (novi nazivi tabova, polje boje u zoni, prijava e-mailom ili korisničkim imenom). Stanje 29.12.: phase3 15/17, phase5 21/23, phase6 8/9, phase2 ne prolazi (isto na neizmijenjenom repozitoriju). Selektor prijave je popravljen, ostalo treba uskladiti s novim tabovima.
11. **Splash ekran:** stari ključ `splash` u `app.json` nije imao učinka (Android je dobijao bijelu pozadinu). Zamijenjen pluginom `expo-splash-screen` (`58.0.16`, tamnoplava pozadina, znak).

## SLJEDEĆI KORAK (ovdje nastavi)

1. **Vlasnik:** pokrenuti `003_phase3_screens.sql`, `004_violations.sql` i `005_zone_edit.sql` u Supabaseu (redom), pa isprobati: Blagajna, Kontrola, Nalozi. Za Kontrolu treba ulogu Kontrolor (tab Osoblje) i bar jednu vrstu prekršaja (Cjenovnik). Prvi `git push` (vidi `docs/GIT.md`) i provjera da CI prolazi.
2. **Faza 4: fiskalni most** čeka od vlasnika: model uređaja, način spajanja, dokumentacija protokola.
3. **Faza 6: pravo plaćanje i online plaćanje naloga** čeka izbor procesora plaćanja.
4. **Prekršajni nalog:** kad vlasnik pošalje zvanični obrazac i iznose, zamijeniti probni obrazac u `admin/src/pages/ViolationSheet.tsx` i unijeti iznose u Cjeniku.

Čekaju se od vlasnika:
1. Tačan model fiskalnog uređaja, način spajanja (USB, serijski, mreža) i dokumentacija protokola.
2. Prazan primjerak prekršajnog naloga i iznosi kazni (potvrđeni od nadležnog).
3. Potvrda Porezne uprave ili računovođe da se uređaj smije koristiti s novim softverom.
4. Izbor procesora plaćanja.
5. Pravilo za duple naloge: sada je zadano 60 minuta za istu tablicu i zonu (vidi `DECISIONS.md`, odluka 20).

## Kako nastaviti (za čovjeka ili AI)

1. Pročitaj `AGENTS.md` (u korijenu), pa ovaj fajl, pa `ROADMAP.md`.
2. Pokreni `supabase/tests/run_local_tests.sh`. Mora ispisati `FAIL: 0`. Ako ne, popravi prije bilo čega novog.
3. Radi samo jednu fazu iz `ROADMAP.md`. Provjeri kriterije prihvatanja te faze.
4. Svaku promjenu baze piši kao **novu migraciju** (`003_...sql`), nikad ne mijenjaj već pokrenute (`001`, `002`) osim ako vlasnik nije još pokrenuo. Vlasnik je **već pokrenuo 001**, a 002 tek treba.
5. Za svaku novu funkciju u bazi dodaj provjere u `supabase/tests/` za svaku ulogu.
6. Na kraju ažuriraj tabelu "Stanje po dijelovima" i "Sljedeći korak" u ovom fajlu i dodaj odluke u `DECISIONS.md`.
