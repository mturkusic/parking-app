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
  zone_fields_required: 'Grad, oznaka i naziv zone ne smiju biti prazni.',
  zone_code_too_long: 'Oznaka zone može imati najviše 5 znakova.',
  zone_code_taken: 'U tom gradu već postoji zona s tom oznakom.',
  plate_valid: 'Parking za ovu tablicu trenutno važi. Nalog se ne može izdati.',
  violation_exists: 'Za ovu tablicu i zonu je nalog već izdat u posljednjih 60 minuta.',
  violation_type_not_found: 'Vrsta prekršaja nije dostupna.',
  violation_not_found: 'Nalog nije pronađen.',
  violation_not_payable: 'Nalog je već plaćen ili poništen.',
  violation_paid: 'Plaćen nalog se ne može poništiti. Povrat novca radi se zasebno.',
  violation_not_cancellable: 'Nalog je već poništen.',
  reason_required: 'Razlog je obavezan.',
  note_too_long: 'Napomena je predugačka (najviše 300 znakova).',
  search_required: 'Upiši tablicu ili broj naloga.',
  idempotency_conflict: 'Greška zahtjeva. Osvježi stranicu i pokušaj ponovo.',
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
