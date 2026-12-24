# Postavljanje od nule (Windows, korak po korak)

Za nastavak rada na računaru koji već ima projekat vidi samo odjeljak 5.

## 1. Alati

- **Node.js 22 LTS**, verzija 22.13 ili novija (ili 24.3+). Neparne verzije (23, 25) ne rade. Provjera: `node -v`.
- **Git** i **Visual Studio Code**.
- Na telefonu: **Expo Go** (Play Store / App Store).
- Račun na **Supabase** (besplatan plan je dovoljan za razvoj) i na **GitHub**.

## 2. Supabase projekat

**Koristi poseban projekat samo za parking.** Ne pokretati migracije u bazi koja već služi drugoj aplikaciji (sudar imena tabela, vidi `DECISIONS.md` odluka 18).

1. Napravi projekat. Region **EU (Frankfurt)**. Sačuvaj lozinku baze (ne šalji je nikome).
2. **Database → Extensions**: uključi `postgis` i `btree_gist`.
3. **SQL Editor → New query**. Redom, svaki fajl u zasebnom upitu (kopiraj sav sadržaj, zalijepi, **Run**, mora "Success"):
   1. `supabase/migrations/001_init.sql`
   2. `supabase/seed.sql` (probna zona A u Tuzli s tarifama)
   3. `supabase/migrations/002_staff_permits.sql`
   4. `supabase/seed_permits.sql` (probne vrste karata i cijene)
   5. `supabase/migrations/003_phase3_screens.sql`
   6. `supabase/migrations/004_violations.sql`
   7. `supabase/migrations/005_zone_edit.sql`
4. **Authentication → Providers → Email**: za razvoj možeš isključiti "Confirm email". **Uključi ponovo prije stvarne upotrebe.**
5. **Project Settings → API**: kopiraj **Project URL** i **anon / publishable** ključ.
   Nikad `service_role` ni `secret` ključ u aplikaciju ili panel.

## 3. Mobilna aplikacija

U folderu `mobile`:
```
copy .env.example .env
```
U `.env` upiši `EXPO_PUBLIC_SUPABASE_URL` i `EXPO_PUBLIC_SUPABASE_KEY`. Zatim:
```
npm install
npx expo start
```
Skeniraj QR kod u Expo Go (iPhone: običnom kamerom). Telefon i računar na istoj Wi-Fi mreži, bez VPN-a.

Ako zapne:
| Simptom | Rješenje |
| --- | --- |
| "Nedostaje podešavanje" u aplikaciji | `.env` nije ispravan. Popravi pa `npx expo start --clear` |
| Poruka da SDK nije podržan | Ažuriraj Expo Go |
| Telefon ne vidi računar | `npx expo start --tunnel` |
| `ERESOLVE` pri `npm install` | Ne dodavati pakete bez provjere. `react` i `react-dom` moraju imati **istu** verziju (19.3.0 u `mobile/`) |
| PowerShell: "skripte onemogućene" | Koristi Command Prompt |

## 4. Prvi admin i web panel

1. U mobilnoj aplikaciji se registruj svojim e-mailom.
2. U `supabase/first_admin.sql` zamijeni `OVDJE-UPISI-SVOJ-EMAIL@primjer.ba` svojim e-mailom (zadrži navodnike) i pokreni u SQL Editoru. Rezultat: 1 red s ulogom `admin`.
3. U folderu `admin`:
   ```
   copy .env.example .env
   ```
   U `.env` upiši `VITE_SUPABASE_URL` i `VITE_SUPABASE_KEY`. Zatim:
   ```
   npm install
   npm run dev
   ```
4. Otvori ispisanu adresu (obično http://localhost:5173) i prijavi se.

Druge uloge (blagajnik, kontrolor, finansije): korisnik se prvo registruje u aplikaciji. Ulogu najlakše postavlja admin u panelu (tab **Osoblje**). Prvog admina i hitne slučajeve rješava SQL Editor:
```sql
update public.profiles set role = 'cashier'   -- ili inspector, finance, admin
 where id = (select id from auth.users where email = 'osoba@primjer.ba');
```
Funkcija `admin_set_role` radi samo kad je poziva prijavljen admin (iz panela), a ne iz SQL Editora.

## 5. Nastavak rada na postojećem računaru

```
git pull
cd mobile && npm install      (ako se promijenio package.json)
cd ../admin && npm install
```
Nove migracije (`003_...` i dalje) pokrenuti u SQL Editoru, redom, jednom.

## 6. Provjera da je sve u redu

- `mobile`: `npx tsc --noEmit` (mora proći bez ispisa).
- `admin`: `npm run build` (mora proći).
- Baza: vidi `TESTING.md`.
