# Zakon, fiskalizacija i lični podaci

**Ovo NIJE pravni savjet.** Zasnovano na sažecima i člancima iz decembra 2026., ne na cijelim tekstovima zakona. Konačne odluke: računovođa, Porezna uprava FBiH i pravnik.

## Fiskalizacija (Federacija BiH)

- Novi **Zakon o fiskalizaciji transakcija** (Sl. novine FBiH 9/26) na snazi je od 12.2.2026. Uvodi prijavu svake transakcije Poreznoj upravi u realnom vremenu preko centralne platforme.
- **Primjena** počinje tek po donošenju podzakonskih akata, najkasnije do augusta 2027. Porezna uprava je javno upozorila da je taj rok ozbiljno upitan. U trenutku pisanja nisu usvojeni podzakonski akti.
- Do tada važi raniji zakon (81/09) i postojeći fiskalni uređaji (navodno upotrebljivi do 2031).
- Zato projekat ima polja `fiscal_status/ref/qr/at` u `receipts` i **ne pravi vlastitu fiskalizaciju**. Plan: fiskalni most prema postojećem uređaju (Faza 4), kasnije prilagodljiv novom sistemu.
- **Otvoreno (provjeriti prije Faze 4):** smije li se postojeći uređaj koristiti s novim softverom, traži li novi softver certifikaciju ili prijavu, i da li prekršajni nalozi i parking uopšte podliježu fiskalizaciji na isti način kao prodaja karata (to određuje računovođa).

## Lični podaci

Važi novi državni zakon (Sl. glasnik BiH 12/25). Ugrađeno u sistem: samo potrebni podaci, brisanje na zahtjev (`deletion_requests`, `admin_process_deletion`), evidencija radnji osoblja (`audit_log`), kontrolor bez uvida u lične podatke, prava po ulogama.

**Nije pokriveno kodom (rješava organizacija):** evidencija obrade, pravni osnov i rokovi čuvanja po vrsti podatka, obavijest o povredi podataka nadležnom organu u roku od 72 sata, ugovori s obrađivačima (Supabase, procesor plaćanja, hosting), obavještenje o privatnosti u aplikaciji. Dio zakona o kaznama i početku primjene nije pročitan.

## Prekršajni nalozi

Nalog smije izdati samo ovlašteno lice, na osnovu propisa i odluke o iznosima. Forma naloga, polja i iznosi moraju biti **preuzeti od vlasnika**, ne izmišljeni. Prije korištenja treba potvrditi da nalog iz nove aplikacije ima istu pravnu važnost kao postojeći.

Sistem čuva tablicu, zonu, vrijeme, vrstu prekršaja, iznos i kontrolora uz svaki nalog (tabela `violations`, bez direktnog pristupa klijenata, sve radnje u evidenciji). **Nalozi se ne anonimizuju pri zahtjevu za brisanje podataka** jer su službena evidencija: pravnik treba potvrditi rok čuvanja i pravni osnov. Štampani nalog je trenutno **PROBNI obrazac** (`admin/src/pages/ViolationSheet.tsx`).

## Prije stvarne upotrebe (lista)

1. Računovođa potvrdio fiskalni tok.
2. Pravnik pregledao obavještenje o privatnosti i rokove čuvanja.
3. Ugovor s procesorom plaćanja.
4. Uključena potvrda e-maila (Confirm email).
5. Rezervne kopije baze podešene i isprobane.
6. Zvanični obrazac prekršajnog naloga, odluka o iznosima i potvrda da nalog iz sistema ima istu pravnu važnost.
