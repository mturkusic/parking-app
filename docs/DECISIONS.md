# Odluke i razlozi

Format: šta je odlučeno, zašto, i šta bi trebalo da se promijeni da odluku preispitamo.

1. **Supabase umjesto vlastitog servera.** Prvi plan je bio vlastiti server (Fastify, Docker, Caddy; vidi `reference/obsolete/`). Vlasnik je želio "svoj server i bazu", ali ima Supabase nalog, a to je Postgres kojem se podaci mogu preseliti. Lakše je za razvoj, a šema je obični Postgres. Preispitati ako bude zahtjeva da podaci ostanu u vlastitom data centru (Supabase se može i sam hostovati).
2. **Pravila u bazi, ne u aplikaciji.** Aplikacije se mogu zaobići, baza ne. Svaka funkcija provjerava ulogu. Cijena: poslovna logika je u SQL-u (PL/pgSQL), pa programer mora znati SQL.
3. **Novac u feninzima (integer), vrijeme u UTC.** Izbjegava greške zaokruživanja i vremenskih zona. Kalendarski mjesec/godina karte računa se po lokalnom vremenu Sarajeva.
4. **Idempotency ključ za svako plaćanje.** Mobilne mreže ponavljaju zahtjeve. Bez ključa bi se naplatilo dvaput.
5. **Zabrana preklapanja u bazi (exclusion constraint).** Dvije istovremene sesije ili karte istog obima su nemoguće čak i uz grešku u aplikaciji.
6. **Lažno plaćanje dok nema procesora.** `provider = 'fake'`/`'counter'`, jasno označeno u aplikaciji ("Probni način"). Interfejs funkcija je namjerno spreman za zamjenu.
7. **Tablica = samo slova i brojevi.** `A12-B-345`, `a12 b 345` i `A12B345` su ista tablica. Uvedeno u 002 nakon što je test pokazao da se crtica i bez crtice tretiraju kao dvije tablice.
8. **Račun nastaje automatski pri uplati (trigger).** Fiskalni status je odvojen (`not_fiscalized`), da se fiskalizacija može povezati poslije bez mijenjanja uplata.
9. **Fiskalizacija kroz lokalni most, ne iz preglednika.** Preglednik ne može direktno razgovarati s uređajem na stolu. Most sluša samo na localhostu. Ne radimo vlastitu fiskalizaciju: koristi se postojeći fiskalni uređaj vlasnika.
10. **Satne karte su tarife zone, ne vrste karata.** `tariffs` (1h, 2h, 3h, cijeli dan) za sesije; `permit_types` za dnevne/mjesečne/godišnje po tablici.
11. **Poništena karta = status `cancelled` + uplata `refunded`.** Stvarni povrat novca i fiskalni storno rade se izvan baze (procesor, fiskalni uređaj). Baza samo bilježi.
12. **Brisanje ličnih podataka zadržava račune.** Račune i iznose zadržavamo zbog knjigovodstva, a vezu s osobom i tablice anonimiziramo. Rok čuvanja određuje pravnik.
13. **Kontrolor ne vidi lične podatke.** `check_plate` vraća samo važi/ne važi, izvor i rok.
14. **Panel je web, ne Windows aplikacija.** Radi u pregledniku, isti kod za računar i telefon, ista baza. Ako zatreba `.exe`, panel se može upakovati.
15. **Pinovane (zaključane) verzije paketa u `mobile/` i `admin/`.** Expo SDK 58 je novi i `react` / `react-dom` moraju biti iste verzije (19.3.0 u mobile). Rađeno nakon `ERESOLVE` greške kod vlasnika.
16. **Bez ikona u tab traci (mobile).** Paket `@expo/vector-icons` je pravio sukob verzija. Riješiti kasnije, bez dodavanja paketa koji lome `npm install`.
17. **Dizajn je originalan.** Boje, font (Manrope, otvorena licenca) i ikone (Lucide) su napravljeni od nule. Nije kopirano ništa iz ParkON BH. Zone se razlikuju slovom i uzorkom, ne samo bojom.
18. **Poseban Supabase projekat samo za parking.** U vlasnikovom prvom Supabase projektu već postoje tuđe tabele (npr. `cash_transactions` koja ovisi o `cash_shifts`), pa `002` nije mogla proći i nije se smjelo brisati s `CASCADE`. Parking ima svoj projekat. Ne miješati ga s drugim aplikacijama u istoj bazi.
19. **PostGIS u šemi `extensions`, funkcije za zone s `search_path = public, extensions`.** Supabase tako instalira PostGIS. Bez toga `001` pada s `type "geometry" does not exist`. Svaka nova funkcija koja koristi PostGIS mora imati `extensions` u `search_path`.
20. **Duplirani nalog: 60 minuta.** Za istu tablicu i zonu ne može se izdati novi nalog (osim poništenog) u roku od 60 minuta od prethodnog. To je zadana zaštita od greške kontrolora, a ne pravno pravilo. Mijenja se u `issue_violation` (004) kad vlasnik odredi pravilo.
21. **Nema unaprijed upisanih kazni ni zvaničnog obrasca.** Iznose kazni i vrste prekršaja unosi admin (Cjenovnik). Štampani nalog je označen kao PROBNI obrazac dok vlasnik ne pošalje zvanični. Iznos se prepisuje u nalog pri izdavanju.
22. **Nalog se ne može izdati za tablicu koja važi, a plaćen nalog se ne poništava u bazi.** Plaćen nalog traži povrat izvan baze (kao i karta); `cancel_violation` radi samo za neplaćene.
23. **Nalozi čuvaju tablicu i pri brisanju ličnih podataka.** Nalog je službena evidencija, pa ga `admin_process_deletion` ne anonimizira. Pravnik treba potvrditi rok čuvanja (`LEGAL_FISCAL.md`).
24. **Git i automatska provjera (CI).** Repozitorij ima `.gitattributes` (kraj reda LF za SQL i skripte, bitno na Windowsu), `.gitignore` (nikad `.env`) i GitHub Actions radni tok koji na svakom pushu pokreće testove baze, provjeru tipova mobilne aplikacije i build panela. Vidi `GIT.md`.
25. **Admin mijenja oznaku i grad zone, ali ne i oblik.** Oznaka (A, B...) i grad se uređuju u Cjenovniku (migracija 005; okidač čisti unos, oznaka je velikim slovima do 5 znakova, par grad+oznaka je jedinstven). Oblik zone na karti se i dalje mijenja samo kroz bazu, jer ga ne možemo bezbjedno testirati bez PostGIS-a. Nove zone se još ne dodaju iz panela.
26. **Panel na telefonu: tabele postaju kartice.** Ispod 720 px se svaki red tabele prikazuje kao kartica s nazivima kolona ispred vrijednosti. Oznake kolona dodaje `admin/src/lib/stackTables.ts` jednom za sve tabele, pa nove tabele rade bez dodatnog posla. Meni je traka koja se prevlači prstom.
27. **Mapa u aplikaciji je OpenStreetMap (Leaflet u WebView-u), ne Google.** Google mapa traži ključ i račun za naplatu, a samostalni APK se bez ključa zatvarao. Leaflet se treba ugraditi u aplikaciju (ne učitavati s CDN-a), a adresa pločica ide u `EXPO_PUBLIC_MAP_TILE_URL`, jer javni OSM serveri nisu predviđeni za pravi promet.
28. **Javni portal ide preko servera, ne preko direktnog poziva baze.** Odjavljeni korisnik (`anon`) nema pravo izvršavati funkcije baze (migracija 006), pa će portal za provjeru tablice i plaćanje imati vlastiti server s ograničenjem pokušaja. Vidi `docs/PORTAL_SIKTZ.md`.
30. **Brend: logo JKP-a i tamnoplava paleta.** Logo je u `brand/` (izvor `logo-original.svg`, očišćene varijante, README). Paleta (`#0b2a5b` naglasak) je ista u aplikaciji, panelu i `docs/reference/tokens.json`. Znak se koristi za ikonu i splash (Android 12+ siječe ikonu u krug, pa puni logo s tekstom ne ide na splash). Bočni meni panela je tamnoplav (bio je narandžast po slikama starog sistema); vraća se promjenom `--sidebar-*` varijabli u `admin/src/styles.css`.

