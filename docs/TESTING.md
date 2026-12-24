# Testiranje

## Baza (najvažnije: tu su novac i prava)

Test pokreće privremeni Postgres na tvom računaru. **Ne dira tvoj Supabase.**
```
bash supabase/tests/run_local_tests.sh
```
- Potreban je PostgreSQL 15+ (server i contrib). Linux ili macOS direktno, Windows preko WSL-a.
- Ako `initdb` nije na PATH-u: `PGBIN=/putanja/do/bin bash supabase/tests/run_local_tests.sh`.
- Očekivan kraj ispisa: `PASS: 217   FAIL: 0` (phase1_test.sql 102, phase3_test.sql 35, phase5_test.sql 62, phase6_test.sql 18). Skripta vraća grešku ako ima ijedan FAIL.

Šta radi: `stubs.sql` pravi zamjene za Supabase (`auth.users`, `auth.uid()`, uloge `anon`/`authenticated`), pokreće 001 + seed + 002 + seed_permits, pa `phase1_test.sql`. Test se predstavlja kao svaki korisnik (`set role authenticated; set test.uid = '...'`) i provjerava šta smije i šta ne smije.

**Ograničenja ovog testa (iskreno):**
- **PostGIS je zamijenjen tekstom**, pa se zone na karti (`list_zones`, `locate_zone`) ovdje NE provjeravaju.
- `auth.users` je jednostavna tabela, pa se ne provjerava šta Supabase stvarno radi pri brisanju naloga.
- Testira se 002 (osoblje, karte, računi). Provjere za 001 (sesije, plaćanje vozača) su rađene ručno pri izradi i **nisu sačuvane kao fajl**. Dodati ih u `supabase/tests/phase0_test.sql` je dobar prvi zadatak.

Kako dodati test za novu funkciju: u `phase1_test.sql` (ili novom fajlu) koristi pomoćne funkcije
- `t.eq(opis, stvarno, očekivano)`: poredi vrijednosti.
- `t.err(opis, 'sql', 'dio teksta greške')`: očekuje grešku.
- `t.rows(opis, 'sql', broj)`: očekuje tačno toliko izmijenjenih redova.
Obavezno pokrij: **vozač**, **tuđi podaci**, **uloga koja ne smije**, **anon**, **ponovljen zahtjev (idempotentnost)**, **preklapanje**.

## Mobilna aplikacija

- Tipovi: `cd mobile && npx tsc --noEmit`
- Sastavljanje: `npx expo export --platform android` (i `ios`)
- Ručno na telefonu (Expo Go): prijava, vozilo, karta/zona, plaćanje, produženje, historija.
- Nema automatskih testova korisničkog sučelja.

## Web panel

- `cd admin && npm run build` (uključuje provjeru tipova).
- Skripte u `admin/tests/` (Playwright, lažni Supabase odgovori; upute u `admin/tests/README.md`): `phase2_ui_test.cjs` (prijava, Pregled, Uplate, izvoz) `phase3_ui_test.cjs` (30 provjera: tabovi po ulozi, blagajna s ponovnim pokušajem i istim ključem, zatvaranje smjene, karte, cjenovnik, osoblje) `phase6_ui_test.cjs` (9 provjera: izmjena oznake i grada zone, poruka za duplikat, prikaz na telefonu od 390 px) i `phase5_ui_test.cjs` (27 provjera: Kontrola, izdavanje naloga s istim ključem pri ponovnom pokušaju, štampa, naplata naloga, Nalozi, vrste prekršaja). One provjeravaju ekrane i šta panel šalje, **ne i da baza radi**.

## Automatski, na GitHubu (CI)

`.github/workflows/ci.yml` na svakom pushu i pull requestu pokreće: testove baze, `tsc` za mobilnu aplikaciju i `npm run build` za panel. Ako CI padne, ne spajati u `main` dok se ne popravi. Prvi pokušaj je pao samo u dijelu "Testovi baze": skripta je očekivala korisnika `postgres`, a na GitHubovom računaru ga nema. Ispravljeno sa `initdb -U postgres`; provjereno lokalno kao običan korisnik i kao root. Dijelovi za mobilnu aplikaciju i panel su lokalno prošli iz čiste instalacije.

## Šta mora proći prije objave stvarnim korisnicima

1. Test baze: `FAIL: 0`.
2. Ručni test na pravom Supabaseu: sve uloge (blagajnik, finansije, admin, kontrolor), te brisanje podataka na probnom nalogu. Zone na karti su već potvrđene na pravom Supabaseu.
3. Provjera sigurnosti: u pregledniku kao običan vozač pokušati pozvati `staff_payments` (mora `forbidden`) i pročitati tuđe podatke (mora prazno).
4. "Confirm email" uključen. Probni način maknut tek kad postoji pravo plaćanje.
5. Pravni i fiskalni pregled (`LEGAL_FISCAL.md`).
