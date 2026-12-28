# Javni portal za građane (plan): kako radi siktz.ba danas

**Status:** analiza i plan, ništa od ovoga nije napravljeno. Izvor: javne stranice siktz.ba (pročitano 28.12.2026.).
Stranice se mogu promijeniti, pa prije izrade provjeriti ponovo. Ono što stranice ne kažu je označeno kao **nepoznato**.

## Šta siktz.ba nudi danas

Sajt je WordPress, a karte i provjere rade preko sistema ParkON. Stranice: Satne i dnevne karte, Mjesečne karte, Povlaštene karte, Doplatne dnevne karte, Kako kupiti kartu, Cjenovnik (PDF), Reklamacije.

### 1. Satne i dnevne karte (`/satne-i-dnevne-karte/`)
Polja: Tip karte (satna ili dnevna), Parking zona (0, 1, 2), Trajanje (sati ili dani), Registarska oznaka ("bez crtica i razmaka"), Email za potvrdu (nije obavezan), tačno vrijeme početka važenja, Ukupno za plaćanje, dugme "Plati karticom".
Cijene: Zona 0: 2,00 KM/sat, 6,00 KM dnevna. Zona 1: 1,00 KM/sat, 5,00 KM dnevna. Zona 2: 0,50 KM/sat, 4,00 KM dnevna.
Karta važi čim je plaćanje završeno. Najveće trajanje: **nepoznato**.

### 2. Mjesečne karte (`/mjesecne-karte/`)
Tok: unos registarske oznake, dugme "Provjeri". Ako karte nema, piše "Nema registrirane karte" i nudi se forma "Kupi novu kartu".
Polja kupovine: Tip karte, Trajanje (mjeseci), Cijena po jedinici, Ime i prezime (nije obavezno), Broj telefona (nije obavezan), Email za potvrdu (nije obavezan), Ukupno, "Kupi kartu". Ime, telefon i email trebaju za obavijest 5 dana prije isteka.
Cijene (KM): Zona 0: mjesečna 100, godišnja 1000. Zona 1: 60 / 600. Zona 2: 40 / 400. Povlaštena stanarska karta (sve zone): 10 / 100.
Povlaštena stanarska karta se prvi put odobrava na blagajni uz dokumentaciju (spisak dokumenata **nepoznat**). Godišnja karta važi 365 dana od aktivacije.
Produženje postojeće karte stranica **ne opisuje**. Pravila dana i sati za mjesečnu kartu stranica **ne navodi**.

### 3. Doplatne dnevne karte, DDPK (`/doplatne-dnevne-karte/`)
Doplatnu kartu izdaje kontrola vozilu koje parkira bez važeće satne, dnevne ili pretplatne karte. Iznos je propisan Odlukom Gradskog vijeća Tuzla, a **stranica ga ne navodi**. Cjenovnik PDF nije imao tekst koji se može pročitati, pa iznos treba uzeti od vlasnika.
Tok: unos registarske oznake (ili broja obavještenja), "Provjeri". Rezultat je "Nema neplaćenih doplatnih karti" ili popis neplaćenih s mjestom i vremenom izdavanja. Plaćanje je karticom, nalog se u sistemu zatvara sam, potvrda stiže emailom. Rok za plaćanje: **nepoznat** (piše samo "u propisanom roku"). Poslije roka kreće prekršajni postupak uz administrativne troškove i troškove prisilne naplate. Prigovor se podnosi službi reklamacija. Dežurni telefon na stranici: 035/252-353.

## Šta to znači za naš sistem

| Potreba | Šta već imamo | Šta fali |
| --- | --- | --- |
| Satna i dnevna karta s weba | `start_session` i tarife (za prijavljene vozače) | Javni (neprijavljeni) tok, tačan početak važenja, plaćanje karticom |
| Mjesečna: provjera, produženje, nova | `permits`, `permit_types`, `buy_permit`, `admin_extend_permit` | Javna provjera po tablici, produženje od istog datuma isteka, obavijest 5 dana prije isteka |
| Provjera doplatnih karata i plaćanje | `violations`, `check_plate`, naplata na blagajni | Javna provjera, plaćanje online, razlikovanje DDPK i prekršajnog naloga, rok |

## Pravila koja moraju važiti za javni portal (sigurnost i lični podaci)

1. **Odjavljeni korisnik ne smije direktno zvati funkcije baze.** Migracija `006` zabranjuje `anon` izvršavanje svih SECURITY DEFINER funkcija (provjera `phase10_test.sql`). Javni portal zato ide preko **servera** (Supabase Edge Function ili mali API) koji ima ograničenje broja pokušaja i CAPTCHA, a ne preko ključa u pregledniku.
2. **Provjera tablice otkriva podatke o vozilu.** Odgovor sadrži samo ono što je potrebno za plaćanje (tablica, mjesto i vrijeme izdavanja, iznos, rok), bez imena i emaila vlasnika. Prije puštanja provjeriti sa pravnikom da je javna provjera po tablici dozvoljena (siktz.ba je već nudi).
3. **Plaćanje samo preko procesora plaćanja.** Broj kartice nikad ne dolazi na naš server. Dok procesor nije izabran, portal radi s oznakom "Probni način" i lažnim plaćanjem.
4. **Račun.** Svaka online uplata dobija račun; fiskalizacija ostaje otvorena (`not_fiscalized`) dok nije riješen fiskalni most.
5. **Ponovljeni zahtjev ne naplaćuje dvaput** (ključ idempotentnosti, isto kao u aplikaciji).

## Otvorena pitanja za vlasnika

1. Da li je ono što kontrolor izdaje **doplatna dnevna karta (DDPK)** ili **prekršajni nalog**? Ili oboje, u dvije faze (DDPK pa nalog poslije roka)?
2. Iznos DDPK po zonama i rok za plaćanje (iz Odluke Gradskog vijeća).
3. Gdje portal živi: stranice unutar postojećeg siktz.ba (ugrađene) ili poseban link s istim izgledom.
4. Procesor plaćanja karticom i ugovor.
5. Da li mjesečna karta vozaču daje i **produženje online** (od datuma isteka) i da li se povlaštene karte smiju kupiti online (stranica kaže da prvi put idu preko blagajne).
