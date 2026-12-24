# Parking aplikacija

Mobilna aplikacija za vozače (Android i iOS), web panel za osoblje i baza (Supabase).
**Git i GitHub: [`docs/GIT.md`](docs/GIT.md).**

**Dokumentacija i stanje projekta: [`docs/README.md`](docs/README.md). Za nastavak rada počni sa [`docs/STATUS.md`](docs/STATUS.md).**
AI asistenti: pročitaj [`AGENTS.md`](AGENTS.md).

**Probni način:** plaćanje je simulirano. Ništa se ne naplaćuje. Pravi procesor plaćanja dolazi kasnije.

## Šta je u folderu

```
supabase/migrations/001_init.sql          šema baze, pravila sigurnosti i funkcije vozača
supabase/seed.sql                         probna zona i tarife
supabase/migrations/002_staff_permits.sql osoblje, uloge, karte, blagajna, računi, brisanje podataka
supabase/seed_permits.sql                 probne vrste karata i cijene
supabase/first_admin.sql                  postavlja prvog admina
supabase/tests/                           automatski testovi baze
mobile/                                   aplikacija za vozače (Expo)
admin/                                    web panel za osoblje (Vite + React)
docs/                                     dokumentacija, stanje i plan
```

## Šta ti treba na računaru

- **Node.js 22 LTS** (verzija 22.13 ili novija) ili 24.3+. Neparne verzije (23, 25) ne rade.
- **Git** i **Visual Studio Code**.
- Na telefonu aplikacija **Expo Go** (Play Store / App Store).

Provjera u terminalu: `node -v` (treba pisati v22.13 ili više).

---

## Korak 1: Supabase (baza), jednom

1. U Supabase projektu: **Database → Extensions**. Uključi `postgis` i `btree_gist`.
2. **SQL Editor → New query**. Otvori `supabase/migrations/001_init.sql` u VS Code, kopiraj SVE, zalijepi i klikni **Run**. Treba da piše "Success".
3. Opet **New query**, zalijepi `supabase/seed.sql`, **Run**. Ovo pravi probnu zonu A u Tuzli s četiri tarife.
4. Za brzo testiranje, u **Authentication** postavkama za e-mail (Providers → Email) možeš isključiti "Confirm email". Tada se nalog može odmah koristiti, bez potvrde iz pošte. Uključi ponovo prije stvarne upotrebe.
5. U **Project Settings → API** kopiraj **Project URL** i **anon / publishable** ključ.

> Nikad ne koristi `service_role` ni `secret` ključ u aplikaciji. Taj ključ zaobilazi sva pravila sigurnosti.

## Korak 2: Pokretanje aplikacije

U terminalu, u folderu `mobile`:

```
copy .env.example .env        (Windows; na Macu: cp .env.example .env)
```

Otvori `.env` i upiši svoj URL i ključ. Zatim:

```
npm install
npx expo start
```

Na telefonu otvori **Expo Go** i skeniraj QR kod iz terminala (iPhone: skeniraj običnom kamerom).
Telefon i računar moraju biti na istoj Wi-Fi mreži.

Ako ne radi:
- Poruka da SDK nije podržan: ažuriraj Expo Go na telefonu.
- Telefon ne vidi računar: probaj `npx expo start --tunnel`.
- Promijenio si `.env`: pokreni `npx expo start --clear`.

## Korak 3: Šta probati

1. **Napravi nalog** (e-mail i lozinka od najmanje 8 znakova).
2. Tab **Vozila**: dodaj tablicu, npr. `A12-B-345`.
3. Tab **Karta**: ako nisi u Tuzli, aplikacija neće prepoznati zonu. To je namjerno, pokaže se poruka. Klikni **Izaberi zonu ručno**.
4. Izaberi trajanje i vozilo, klikni **Plati i počni**.
5. Tab **Sesije**: brojač odbrojava. **Produži** dodaje vrijeme.
6. Probaj i: isto vozilo dvaput u isto vrijeme (odbijeno), drugi nalog (ne vidi tuđe).

## Šta još NE postoji

- Pravo plaćanje karticom (treba ugovor s platnim procesorom).
- Push obavijesti (upozorenje 15 min prije isteka).
- Ikone u navigaciji, tamni režim, reset lozinke.
- Admin panel za zone i tarife (zasad se unose u Supabase).
- Kontrolor (provjera ima li tablica važeći parking).
- Brisanje vozila koje ima historiju sesija nije moguće (namjerno, zbog evidencije).

## Git

```
git add .
git commit -m "Prva verzija"
git push
```

Fajl `.env` je u `.gitignore` i ne ide na GitHub.
