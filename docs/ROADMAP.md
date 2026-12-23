# Plan rada po fazama

Svaka faza ima **kriterije prihvatanja**: faza je gotova tek kad su svi ispunjeni i provjereni. Radi jednu fazu odjednom.
Opšta pravila za svaku fazu: nova migracija, testovi po ulogama, `STATUS.md` ažuriran, bez `service_role` ključa u klijentu.

## Gotovo

- **Faza 0:** mobilna aplikacija za vozače + baza 001 (`mobile/`, `001_init.sql`).
- **Faza 1:** baza za osoblje, karte, račune, smjene (`002_staff_permits.sql`, test: 102/102).
- **Faza 2:** web panel: prijava po ulozi, Pregled, Uplate, izvoz u CSV (`admin/`).
- **Faza 3:** Blagajna (smjene, prodaja karata, zatvaranje s razlikom), Karte (pretraga, poništavanje), Smjene, Cjenovnik (zone, tarife, vrste karata), Osoblje (uloge); migracija `003`. Čeka potvrdu vlasnika na pravoj bazi.

## Faza 4: Fiskalni most (BLOKIRANO: čeka podatke od vlasnika)

Potrebno prije početka: model uređaja, način spajanja, dokumentacija protokola, potvrda Porezne uprave/računovođe (vidi `LEGAL_FISCAL.md`).

Šta: mali program na računaru blagajne (Node ili .NET, odluka po protokolu uređaja) koji sluša **samo na localhostu**, prima račun od panela i šalje komande uređaju, pa vraća broj računa i QR. Panel upisuje `fiscal_ref`, `fiscal_qr`, `fiscal_at`, `fiscal_status` u `receipts` (nova funkcija s provjerom uloge).

Kriteriji prihvatanja:
1. Račun se fiskalizira jednim klikom, a rezultat se vidi u Uplatama.
2. Pad uređaja ili mosta ne gubi uplatu: račun ostaje `not_fiscalized` i može se ponovo poslati. Nikad dvostruki fiskalni račun za istu uplatu.
3. Storno poništene karte ide kroz uređaj (ne samo oznaka u bazi).
4. Isprobano na pravom uređaju, uz računovođu.

## Faza 5: Prekršajni nalozi i kontrola

Šta: tabela `violations` (jedinstven broj, tablica, zona, kontrolor, vrijeme, iznos, status `issued/paid/cancelled`, razlog), funkcije `issue_violation`, `pay_violation_counter`, `cancel_violation` (admin), te ekran za kontrolora.
- Ekran kontrolora: unos tablice (kamera/skeniranje tek na kraju faze), prikaz "važi / ne važi", dugme "Izdaj nalog" ako ne važi, štampa (prvo PDF/ispis u pregledniku; Bluetooth štampač po modelu uređaja).
- Plaćanje naloga na blagajni (isti tok kao karta, uz fiskalni račun) i online (Faza 6).
- Forma naloga i iznosi kazni **dolaze od vlasnika** (prazan primjerak naloga, odluka o iznosima). Ne izmišljati polja ni iznose.

Kriteriji prihvatanja:
1. Nalog se ne može izdati za tablicu koja trenutno važi.
2. Isti nalog se ne može platiti dvaput, ni izdati dvaput za isti prekršaj u kratkom roku (pravilo odrediti s vlasnikom).
3. Kontrolor ne vidi lične podatke vlasnika vozila.
4. Svaki izdat i poništen nalog je u evidenciji radnji.

## Faza 6: Pravo plaćanje i online plaćanje naloga

- Izbor procesora plaćanja (ugovor, provizija, 3-D Secure, procesor koji radi u BiH). Odluka vlasnika.
- Zamjena unutrašnjosti `start_session`, `extend_session`, `buy_permit` (potpisi ostaju). Webhook potvrde plaćanja kroz Supabase Edge Function koja provjerava potpis procesora.
- Mobilna: kupovina karata (ekran koji zove `buy_permit`).
- Web stranica za plaćanje naloga po broju naloga i tablici.
- Brisanje "Probni način" tek kad ovo radi.

## Faza 7: Izvještaji i završni poslovi

- Izvještaji dnevni i mjesečni po zoni i kanalu, izvoz za računovodstvo, pregled isteka pretplatničkih karata, evidencija radnji u panelu.
- Push obavijesti (istek sesije), reset lozinke, ikone u navigaciji, tamni režim u mobilnoj.
- Ime i logo (`replica-brand`), objava u Google Play i App Store, hosting panela (HTTPS), rezervne kopije baze.
- Pravni pregled: zaštita ličnih podataka, rokovi čuvanja, evidencija obrade.

## Redoslijed i zavisnosti

3 → 5 može paralelno s 4 (nalozi se mogu graditi s `not_fiscalized` računima). 6 treba izbor procesora. 7 je na kraju. Faza 3 ne zavisi ni od čega osim što vlasnik potvrdi da panel radi.
