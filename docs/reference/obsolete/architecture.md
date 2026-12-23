# Arhitektura: vlastita parking aplikacija (nova verzija osnovnih funkcija ParkON BH)

Datum: 2026-12-20. Ulaz: `recon.md` i `features.csv`. Cilj: isti skup funkcija, drugo ime i dizajn, vlastiti server i baza.

## Odluke koje su već donesene

- Vlastiti server i vlastita baza (nema Supabase, Vercel ni drugih servisa u oblaku za podatke).
- Izgled, ime i logo su potpuno novi (korak `replica-design` i `replica-brand`).
- Zone, tarife i podaci su tvoji, pa je potreban način da ih unosiš (mali admin panel).
- Pretpostavka: prva verzija ne zove tuđi sistem operatera. Provjera plaćenog parkinga ide kroz tvoj vlastiti API (vidi "Kontrolor").

## Stack

| sloj | izbor | zašto |
| --- | --- | --- |
| mobilna aplikacija | Expo (React Native) + TypeScript | jedan kod za Android i iOS |
| server (API) | Node.js + Fastify + TypeScript | jednostavan, brz, dobro dokumentovan |
| baza | PostgreSQL 16 + PostGIS | jedna baza; PostGIS za zone na karti ("u kojoj sam zoni") |
| ORM | Drizzle ili čisti SQL | šema je već u `schema.sql` |
| prijava | email + lozinka (argon2), JWT access + refresh token | sve na tvom serveru, bez vanjskog servisa |
| karta | MapLibre + OpenStreetMap podloga | besplatno, bez ključa po zahtjevu; za veliki promet treba vlastiti ili plaćeni tile server |
| plaćanje karticom | platni procesor s kojim imaš ugovor (provjeriti ponudu banaka i regionalnih procesora u BiH) | broj kartice nikad ne dira tvoj server, čuva se samo token |
| push obavijesti | Firebase Cloud Messaging (Android) i Apple APNs (iOS) | jedini način za push; to su Google i Apple servisi, ne tvoj server |
| poslovi u pozadini | pg-boss (red poslova u istom Postgresu) | bez Redisa, manje dijelova |
| e-mail | SMTP tvog servera ili Postmark/Resend | verifikacija i reset lozinke |
| hosting | tvoj server: Docker Compose (api, postgres, caddy) | Caddy daje HTTPS automatski |
| sigurnosne kopije | `pg_dump` svake noći na drugu lokaciju | bez ovoga je gubitak diska gubitak svega |

Jedna baza, jedan API, bez mikroservisa.

## Šema

12 tabela, pristup kroz provjeru vlasnika u svakom upitu (`user_id` iz JWT-a), ne RLS, jer je baza na vlastitom serveru bez Supabase sloja. Cijela šema je u `schema.sql` i probno je pokrenuta na Postgresu 16 (bez PostGIS dijela, koji nije bio dostupan u testnom okruženju).

Tabele: `users`, `refresh_tokens`, `devices`, `vehicles`, `zones`, `tariffs`, `payment_methods`, `sessions`, `payments`, `webhook_events`, `notifications`, `deletion_requests`.

Pravila u samoj bazi (ne u aplikaciji):

- Isto vozilo ne može imati dvije aktivne sesije koje se preklapaju (exclusion constraint).
- Tablica mora imati ispravan format (velika slova, cifre, crtica).
- Novac je cijeli iznos u feninzima (1 KM = 100), valuta BAM.
- Vrijeme je `timestamptz` u UTC; prikaz u `Europe/Sarajevo`.
- Isti događaj procesora plaćanja obrađuje se samo jednom (`webhook_events`).
- Isti zahtjev za start sesije ne naplaćuje se dvaput (`idempotency_key`).

## API (36 ruta)

| metoda putanja | šta radi | ko | tok |
| --- | --- | --- | --- |
| POST /v1/auth/register | otvara nalog | javno | F01 |
| POST /v1/auth/login | prijava | javno | F01 |
| POST /v1/auth/refresh | novi token | prijavljen | F01 |
| POST /v1/auth/logout | odjava | prijavljen | F01 |
| POST /v1/auth/verify-email | potvrda e-maila | javno | F01 |
| POST /v1/auth/forgot-password | zahtjev za reset | javno | F01 |
| POST /v1/auth/reset-password | novi password | javno | F01 |
| GET /v1/me | podaci o nalogu | prijavljen | F05 |
| PATCH /v1/me | promjena jezika i podataka | prijavljen | F05 |
| DELETE /v1/me | zahtjev za brisanje podataka | prijavljen | F05 |
| POST /v1/devices | registracija push tokena | prijavljen | F02 |
| GET /v1/vehicles | lista vozila | prijavljen | F03 |
| POST /v1/vehicles | dodaj vozilo | prijavljen | F03 |
| PATCH /v1/vehicles/:id | izmjena naziva | vlasnik | F03 |
| DELETE /v1/vehicles/:id | brisanje vozila | vlasnik | F03 |
| GET /v1/zones?lat&lng&radius | zone u blizini | prijavljen | F01 |
| GET /v1/zones/locate?lat&lng | u kojoj sam zoni | prijavljen | F01 |
| GET /v1/zones/:id | zona s tarifama | prijavljen | F01 |
| POST /v1/payment-methods/setup | početak spremanja kartice kod procesora | prijavljen | F01 |
| GET /v1/payment-methods | spremljene kartice (samo zadnje 4 cifre) | prijavljen | F01 |
| DELETE /v1/payment-methods/:id | brisanje kartice | vlasnik | F01 |
| POST /v1/sessions | start sesije + naplata (uz `idempotency_key`) | prijavljen | F01 |
| GET /v1/sessions?status | aktivne i završene sesije | vlasnik | F04 |
| GET /v1/sessions/:id | detalji i preostalo vrijeme | vlasnik | F02 |
| POST /v1/sessions/:id/extend | produženje sesije | vlasnik | F02 |
| GET /v1/sessions/:id/receipt | račun | vlasnik | F04 |
| POST /webhooks/payments | događaji procesora (potpis provjeren) | procesor | F01 |
| GET /v1/inspector/check?plate&zone_id | ima li tablica važeću sesiju | kontrolor | kontrola |
| GET /v1/admin/zones, POST, PATCH | upravljanje zonama | admin | admin |
| GET /v1/admin/tariffs, POST, PATCH | upravljanje tarifama | admin | admin |
| GET /v1/admin/sessions, GET /v1/admin/reports | pregled sesija i izvještaji | admin | admin |

(Ruta `/v1/admin/...` i `inspector` imaju zasebnu ulogu u `users.role`.)

**Poslovi u pozadini (pg-boss):**

| posao | raspored | šta radi |
| --- | --- | --- |
| istek sesija | svake minute | status `active` u `expired` kad prođe `end_at` |
| obavijesti | svake minute | šalje push 15 min prije isteka i pri isteku |
| čišćenje neplaćenih | svakih 5 min | `pending` starije od 10 min postaje `failed` |
| brisanje podataka | noću | anonimizira korisnika koji je zatražio brisanje |

## Kontrolor (zamjena za sistem operatera)

Original se povezuje s platformom operatera. U tvojoj verziji to preuzima `GET /v1/inspector/check`: kontrolor unese tablicu i dobije važi li parking. Ako kasnije želiš vezu s postojećim sistemom (kontroleri, naplatne jedinice), to je posebna integracija i odvojen posao.

## Dijelovi koji "grizu"

- **Vremenske zone:** sve u UTC u bazi, prikaz u `Europe/Sarajevo`, pažnja na prelazak na ljetno vrijeme.
- **Dupla naplata:** klijent šalje `idempotency_key`; webhook se obrađuje jednom.
- **Trka:** dvije sesije za isto vozilo odbija baza, ne aplikacija.
- **Prva kartica ne pokrene sesiju** (prijavljeno u recenzijama originala): sesija se aktivira tek kad webhook potvrdi `succeeded`, a aplikacija pita server za status umjesto da pretpostavi.
- **Lokacija ne radi** (prijavljeno u recenzijama): ručni izbor grada i zone uvijek dostupan; `zones/locate` koristi PostGIS tačku-u-poligonu s tolerancijom.
- **Brisanje podataka:** sesije i računi se zadržavaju zbog evidencije, korisnik se anonimizira (`on delete restrict` na sesijama je namjerno).
- **Push:** radi samo uz Google i Apple; aplikacija mora prikazati i preostalo vrijeme bez push-a.
- **Zaštita:** lozinke argon2, rate limit na prijavu, HTTPS obavezno, tajne samo u env varijablama.

## Redoslijed izrade

1. **Vertikalni isjek (probni plaćanje):** registracija, jedno vozilo, jedna zona iz seed podataka, start sesije s lažnim procesorom, aktivna sesija. Ekrani S01, S02, S04, S05, S07. Tabele: users, vehicles, zones, tariffs, sessions, payments. Rute: auth, vehicles, zones, sessions.
2. **Obavezne funkcije (must):** pravi procesor plaćanja, push obavijesti, historija i računi, lokalizacija. Ekrani S06, S08, S09, S10, S12. Tabele: payment_methods, webhook_events, notifications, devices, refresh_tokens.
3. **Poželjno (should):** produženje, ručni izbor zone (S03), brisanje podataka (S11), admin panel, kontrolor.
4. **Popravke koje otkrije `replica-entrepreneur`:** tarife od 2 i 3 sata (već podržano u šemi), pouzdanija lokacija, ispravan prvi unos kartice.

## Troškovi (ono što nije besplatno)

Kod i alati su besplatni, a ostalo nije: tvoj server, domena, procesor plaćanja (provizija po transakciji), Google Play račun (jednokratna naknada) i Apple Developer račun (godišnja naknada) ako objavljuješ na iOS-u. Provjeri aktuelne iznose kod njih.

## Pravno

Obrada ličnih podataka i plaćanja podliježe zakonima BiH o zaštiti ličnih podataka; za naplatu karticom procesor postavlja svoje uslove. Ovo nije pravni savjet; prije objave provjeri uslove s pravnikom.

## Sljedeći korak

`/replica-design`: boje, fontovi, razmaci i komponente. Ime i logo dolaze u `/replica-brand`.
