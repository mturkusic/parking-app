# Dokumentacija

Počni ovdje. Redoslijed čitanja za nastavak rada:

1. [`STATUS.md`](STATUS.md): šta je gotovo, šta nije, šta nije provjereno, **sljedeći korak**.
2. [`ROADMAP.md`](ROADMAP.md): faze sa kriterijima prihvatanja.
3. [`ARCHITECTURE.md`](ARCHITECTURE.md): kako je sistem složen, uloge, pravila za novac i podatke.
4. [`DATABASE.md`](DATABASE.md): tabele, funkcije, kodovi grešaka, pravila za izmjene baze.
5. [`DECISIONS.md`](DECISIONS.md): zašto je urađeno ovako.
6. [`SETUP.md`](SETUP.md): postavljanje od nule, korak po korak (Windows).
7. [`TESTING.md`](TESTING.md): kako testirati i šta test NE pokriva.
8. [`LEGAL_FISCAL.md`](LEGAL_FISCAL.md): fiskalizacija i lični podaci, otvorena pitanja.
9. [`GIT.md`](GIT.md): povezivanje s GitHubom, commit, push i automatska provjera (CI).
10. [`reference/`](reference/README.md): istraživanje ParkON BH, lista funkcija, dizajn tokeni.

Pravila za AI asistente su u [`../AGENTS.md`](../AGENTS.md).

## Rječnik

| Izraz | Značenje |
| --- | --- |
| Sesija | Plaćeno parkiranje u zoni za vozilo, u ograničenom trajanju |
| Karta (permit) | Dnevna, mjesečna ili godišnja pretplata za tablicu |
| Zona | Parking područje (slovo, grad) s tarifama |
| Blagajna / smjena | Šalter gdje se prodaje karta; smjena je radno razdoblje blagajnika s brojanjem gotovine |
| Kontrolor | Osoba na terenu koja provjerava važi li parking |
| Prekršajni nalog | Kazna za parkiranje bez važeće sesije ili karte |
| Fiskalni most | Planirani program na računaru blagajne koji povezuje panel i fiskalni uređaj |
| RLS | Row Level Security: pravila u Postgresu o tome koje redove ko vidi |
| RPC | Poziv funkcije u bazi iz aplikacije (`supabase.rpc`) |
