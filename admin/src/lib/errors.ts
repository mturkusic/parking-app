// Prevodi kodove grešaka iz baze u poruke na bosanskom.
const MESSAGES: Record<string, string> = {
  forbidden: 'Nemaš pravo na ovu radnju.',
  not_authenticated: 'Prijava je istekla. Prijavi se ponovo.',
  no_open_shift: 'Nema otvorene smjene. Prvo otvori smjenu.',
  shift_already_open: 'Smjena je već otvorena.',
  permit_overlap: 'Za ovu tablicu već postoji važeća karta za isti period.',
  bad_plate: 'Tablica nije ispravna (3 do 12 slova i brojeva).',
  bad_method: 'Izaberi način plaćanja.',
  bad_start: 'Početak karte nije ispravan.',
  bad_status: 'Nepoznat status.',
  bad_role: 'Nepoznata uloga.',
  bad_idempotency_key: 'Greška zahtjeva. Pokušaj ponovo.',
  permit_type_not_found: 'Vrsta karte nije dostupna.',
  permit_not_found: 'Karta nije pronađena ili je već poništena.',
  cannot_demote_self: 'Ne možeš sam sebi oduzeti ulogu administratora.',
  zone_not_found: 'Zona nije pronađena.',
};

export function errorText(e: { message?: string } | null | undefined, fallback = 'Radnja nije uspjela. Pokušaj ponovo.'): string {
  const m = e?.message ?? '';
  for (const code of Object.keys(MESSAGES)) if (m.includes(code)) return MESSAGES[code];
  if (/duplicate key/i.test(m)) return 'Takav zapis već postoji.';
  if (/row-level security|permission denied/i.test(m)) return MESSAGES.forbidden;
  if (/check constraint/i.test(m)) return 'Unesena vrijednost nije dozvoljena.';
  if (/fetch|network|Failed to/i.test(m)) return 'Nema veze sa serverom. Provjeri internet i pokušaj ponovo.';
  return fallback;
}
