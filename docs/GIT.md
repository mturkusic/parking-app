# Git: kako povezati projekat i slati izmjene na GitHub

Za Windows, korak po korak. Naredbe se pišu u terminalu u VS Code (**Terminal → New Terminal**), u folderu projekta (onaj u kojem su `mobile`, `admin`, `supabase`, `docs`).

## 1. Jednom: provjera da je sve spremno

1. Provjeri da je Git instaliran: `git --version`. Ako piše da naredba ne postoji, instaliraj Git sa git-scm.com.
2. Predstavi se Gitu (jednom na računaru):
   ```
   git config --global user.name "Midhat Turkušić"
   git config --global user.email "tvoj-email@primjer.ba"
   ```
3. Na GitHubu napravi **privatni** repozitorij (npr. `parking-app`) **bez** README, `.gitignore` i licence (prazan).

## 2. Jednom: prvo povezivanje

Ako je folder projekta već kloniran iz tog repozitorija, preskoči na korak 3. Inače:

```
git init
git branch -M main
git remote add origin https://github.com/TVOJ-NALOG/parking-app.git
```

## 3. Prije prvog commita: provjeri da nijedna tajna ne ide na GitHub

```
git status
```

Na spisku **ne smije** biti nijedan `.env` fajl (samo `.env.example` je dozvoljen). Fajl `.gitignore` ih već isključuje. Ako ipak vidiš `.env`, **stani** i javi se.

Brza provjera:
```
git ls-files | findstr /i ".env"
```
Smije se pojaviti samo `admin/.env.example` i `mobile/.env.example`. Ovo radi nakon `git add .` iz sljedećeg koraka.

## 4. Svaki put kad završiš dio posla

```
git add .
git status
git commit -m "Kratak opis šta je promijenjeno"
git push -u origin main
```

(`-u origin main` treba samo prvi put, poslije je dovoljno `git push`.)

Pravila za poruku commita: kratka rečenica u prvom licu ili bezlično, npr. `Faza 5: prekršajni nalozi`, `Popravljen ispis naloga`.

## 5. Kako ubaciti isporuku (zip) koju dobiješ od AI asistenta

1. Raspakuj zip **preko** foldera projekta i potvrdi zamjenu fajlova.
2. `git status` prikaže šta je novo ili izmijenjeno. Brzo pregledaj spisak.
3. Pokreni korake iz tačke 4.

Migracije u `supabase/migrations/` nikad ne mijenjaj nakon što su pokrenute u Supabaseu. Nove idu kao novi brojevi (`005_...`).

## 6. Automatska provjera (CI) na GitHubu

Fajl `.github/workflows/ci.yml` na svakom pushu na `main` i na svakom pull requestu pokreće tri provjere:

1. **Testovi baze** (`supabase/tests/run_local_tests.sh`, očekuje `FAIL: 0`).
2. **Mobilna aplikacija:** `npm ci` i `npx tsc --noEmit`.
3. **Web panel:** `npm ci` i `npm run build`.

Rezultat vidiš na GitHubu u tabu **Actions** (zelena kvačica ili crveni X). **CI još nikad nije pokrenut na GitHubu**, pa prvi push može pokazati sitnu grešku u njegovoj konfiguraciji. Ako je crven, otvori neuspjeli korak u Actions i pošalji tekst greške asistentu.

CI ne dira Supabase i ne treba nikakve ključeve ni tajne.

## 7. Ako nešto pođe po zlu

| Poruka | Šta uraditi |
| --- | --- |
| `fatal: not a git repository` | Nisi u folderu projekta, ili nije rađen `git init`. |
| `remote origin already exists` | Već je povezan. Provjeri sa `git remote -v`. |
| `rejected ... fetch first` | Na GitHubu ima izmjena kojih nemaš. Pokreni `git pull --rebase`, pa ponovo `git push`. |
| `Authentication failed` | GitHub traži prijavu preko preglednika ili Personal Access Token umjesto lozinke. |
| U `git status` se pojavi `.env` | **Stani.** Ne radi `git add`. Provjeri da je `.gitignore` u korijenu projekta. |
| Greška o `LF will be replaced by CRLF` | Samo upozorenje. `.gitattributes` to rješava, može se ignorisati. |

**Ako si slučajno poslao tajnu (ključ, lozinku) na GitHub:** brisanje fajla ne pomaže, jer ostaje u historiji. Odmah u Supabaseu promijeni (rotiraj) ključ ili lozinku, pa tek onda čisti historiju.
