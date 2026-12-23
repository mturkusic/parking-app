# Baza podataka

Izvor istine su migracije u `supabase/migrations/`. Ovaj dokument je mapa, ne zamjena za kod.
Redoslijed: `001_init.sql` → `seed.sql` → `002_staff_permits.sql` → `seed_permits.sql` → `003_phase3_screens.sql` → `first_admin.sql`.
Prije 001: u Supabaseu uključiti ekstenzije `postgis` i `btree_gist`.

## Tabele

| Tabela | Šta čuva | Napomena |
| --- | --- | --- |
| `profiles` | Jedan red po korisniku: `role`, `language` | Pravi se automatski pri registraciji (`handle_new_user`). Korisnik smije mijenjati samo `language`. |
| `devices` | Uređaji za push obavijesti | Još se ne koristi |
| `vehicles` | Vozila korisnika (`plate`) | Jedinstveno po (user_id, plate). Tablica se normalizuje triggerom. |
| `zones` | Zone (`code` slovo, `city`, `geom` geography) | Geometrija se ne mijenja iz aplikacije, samo SQL-om |
| `tariffs` | Satne/dnevne tarife po zoni (`duration_minutes`, `price_cents`) | "Satne karte" = tarife, ne `permit_types` |
| `sessions` | Parking sesije (`pending/active/failed/cancelled`) | Nema preklapanja za isto vozilo (exclusion) |
| `payments` | Sva plaćanja: sesije **i** karte | `provider` `fake`/`counter`, `channel` `app/web/cashier`, `method` `card/cash`. Tačno jedan cilj: `session_id` ILI `permit_id`. |
| `deletion_requests` | Zahtjevi za brisanje podataka | |
| `permit_types` | Vrste karata (dnevna, mjesečna, godišnja...) | `zone_id` null = cijeli grad. `sold_online` / `sold_at_counter` |
| `permits` | Prodate karte po tablici | `user_id` null za kupce na blagajni. Nema preklapanja istog obima. |
| `receipts` | Računi, jedan po uspješnoj uplati | `fiscal_status`, `fiscal_ref`, `fiscal_qr`, `fiscal_at` |
| `cash_shifts` | Blagajničke smjene | Jedna otvorena smjena po blagajniku |
| `audit_log` | Evidencija radnji osoblja | Samo dodavanje (trigger) |

## Funkcije (API koji koriste aplikacije)

Sve su `SECURITY DEFINER` s `search_path = public`. Poziva se preko `supabase.rpc('ime', {...})`.

**Vozač (prijavljen korisnik):**
`list_zones()`, `locate_zone(p_lat, p_lng)`, `my_sessions()`,
`start_session(p_vehicle_id, p_tariff_id, p_idempotency_key)` → uuid sesije,
`extend_session(p_session_id, p_tariff_id, p_idempotency_key)`,
`buy_permit(p_permit_type_id, p_vehicle_id, p_idempotency_key, p_channel default 'app', p_valid_from default null)` → uuid karte.

**Blagajnik / admin:**
`open_shift(p_opening_cents)`, `close_shift(p_counted_cents, p_note)` → (očekivano, izbrojano, razlika),
`sell_permit_counter(p_permit_type_id, p_plate, p_method, p_idempotency_key, p_holder, p_valid_from)`.
Očekivani iznos u smjeni = početni iznos + **gotovina** prodana u smjeni (kartica se ne računa).

**Kontrolor / blagajnik / admin:** `check_plate(p_plate, p_zone_id)` → (valid, source `session|permit|none`, valid_until).

**Admin / finansije:** `staff_payments(p_from, p_to, p_channel, p_limit, p_offset)` (najviše 500 po pozivu), `staff_summary(p_from, p_to)`.

**Samo admin:** `admin_find_user(p_email)`, `admin_set_role(p_user_id, p_role)`, `admin_cancel_permit(p_permit_id, p_reason)`, `admin_process_deletion(p_request_id)`.

**Admin / finansije (003):** `staff_permits(p_plate, p_status, p_limit, p_offset)` (pretraga po početku tablice, najviše 200), `staff_shifts(p_from, p_to)` (razlika = izbrojano - očekivano). **Samo admin (003):** `admin_list_staff()`.

**Direktno kroz tabele (RLS: samo admin):** izmjena `tariffs`, `permit_types` i `zones` (samo `name`, `active`). Svaka izmjena ostavlja zapis u `audit_log` (`catalog_insert/update/delete`, staro i novo, bez geometrije) preko triggera `audit_catalog_change`.

**Pomoćne (ne zvati iz klijenta):** `app_role`, `has_role`, `require_role`, `normalize_plate_text`, `next_receipt_number`, `permit_end`, `write_audit`, `make_receipt` (trigger).

## Kodovi grešaka (tekst izuzetka)

`forbidden`, `not_authenticated`, `bad_status`, `permit_overlap`, `vehicle_not_found`, `permit_type_not_found`, `bad_start`, `bad_channel`, `bad_method`, `bad_plate`, `bad_idempotency_key`, `no_open_shift`, `shift_already_open`, `zone_not_found`, `cannot_demote_self`, `bad_role`, `permit_not_found`, `active_items_exist`, `staff_account`, `audit_log_is_append_only`. Klijent ih prevodi u poruke na bosanskom.

## Pravila za izmjene baze

1. Nova migracija = novi fajl `003_...sql` itd. Pokrenuta migracija se ne uređuje.
2. Nova tabela: odmah `enable row level security`, `revoke all ... from anon, authenticated`, pa dati samo potrebno.
3. Nova funkcija: `security definer`, `set search_path = public`, prvo `require_role(...)` ili provjera `auth.uid()`, zatim `revoke execute ... from public, anon, authenticated`, pa `grant execute ... to authenticated`.
4. Svaka radnja osoblja koja mijenja podatke poziva `write_audit(...)`.
5. Trigger funkcije rade s pravima pozivaoca. Ne smiju zvati funkcije kojima je izvršavanje oduzeto (bug iz Faze 1: normalizacija tablice).
6. Funkcija koja koristi PostGIS (`st_*`, `geometry`, `geography`) mora imati `set search_path = public, extensions`.
7. Novi test u `supabase/tests/` za svaku ulogu: šta smije i šta ne smije.
