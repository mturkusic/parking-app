import { supabase } from '@/lib/supabase';

export type ParkingLotMatch = {
  lot_id: string;
  lot_name: string;
  zone_id: string;
  distance_m: number;
};

export type Tariff = {
  id: string;
  name: string;
  duration_minutes: number;
  price_cents: number;
  currency: string;
};

export type GeoJsonArea = {
  type: string;
  coordinates: unknown;
};

export type Zone = {
  id: string;
  city: string;
  code: string;
  name: string;
  geojson: GeoJsonArea;
  center_lat: number;
  center_lng: number;
  tariffs: Tariff[];
};

export type Vehicle = { id: string; plate: string; label: string | null };

export type SessionStatus = 'active' | 'expired' | 'pending' | 'failed' | 'cancelled';

export type ParkingSession = {
  id: string;
  status: SessionStatus;
  start_at: string;
  end_at: string;
  total_cents: number;
  currency: string;
  plate: string;
  zone_id: string;
  zone_city: string;
  zone_code: string;
  zone_name: string;
  parking_lot_name: string | null;
  receipt_number: string | null;
};

const MESSAGES: Record<string, string> = {
  vehicle_already_parked: 'To vozilo već ima aktivan parking u tom periodu.',
  vehicle_not_found: 'Vozilo nije pronađeno.',
  tariff_not_found: 'Ta tarifa nije dostupna.',
  session_not_active: 'Sesija više nije aktivna. Počni novu.',
  session_not_found: 'Sesija nije pronađena.',
  not_authenticated: 'Prijavi se ponovo.',
  bad_idempotency_key: 'Greška u zahtjevu. Pokušaj ponovo.',
};

type DbError = { message?: string; code?: string };

/** Pretvara tehničku grešku iz baze u poruku koju korisnik razumije. */
function friendly(e: DbError): Error {
  const msg = e.message ?? '';
  for (const k of Object.keys(MESSAGES)) {
    if (msg.includes(k)) return new Error(MESSAGES[k]);
  }
  if (/doplatna karta|23:59/i.test(msg)) {
    return new Error(msg);
  }
  if (e.code === '23505') return new Error('To vozilo si već dodao.');
  if (e.code === '23514') {
    return new Error('Neispravna tablica. Koristi slova, brojeve i crticu (3 do 12 znakova).');
  }
  if (e.code === '23503') {
    return new Error('Vozilo ima historiju sesija i ne može se obrisati.');
  }
  if (/network|fetch|failed to/i.test(msg)) {
    return new Error('Nema veze sa serverom. Provjeri internet.');
  }
  return new Error('Došlo je do greške. Pokušaj ponovo.');
}

function check<T>(res: { data: T | null; error: DbError | null }): T {
  if (res.error) throw friendly(res.error);
  return res.data as T;
}

export async function listZones(): Promise<Zone[]> {
  return check(await supabase.rpc('list_zones')) ?? [];
}

export async function locateZone(lat: number, lng: number): Promise<string | null> {
  const id = check(await supabase.rpc('locate_zone', { p_lat: lat, p_lng: lng }));
  return (id as string | null) ?? null;
}

export async function locateParkingLot(lat: number, lng: number): Promise<ParkingLotMatch | null> {
  const rows = check(await supabase.rpc('locate_parking_lot', { p_lat: lat, p_lng: lng })) as ParkingLotMatch[] | null;
  return rows && rows.length > 0 ? rows[0] : null;
}

export async function listVehicles(): Promise<Vehicle[]> {
  const res = await supabase
    .from('vehicles')
    .select('id, plate, label')
    .order('created_at', { ascending: true });
  return check(res) ?? [];
}

export async function addVehicle(plate: string, label: string): Promise<void> {
  const res = await supabase
    .from('vehicles')
    .insert({ plate: plate.trim(), label: label.trim() || null });
  if (res.error) throw friendly(res.error);
}

export async function deleteVehicle(id: string): Promise<void> {
  const res = await supabase.from('vehicles').delete().eq('id', id);
  if (res.error) throw friendly(res.error);
}

export async function mySessions(): Promise<ParkingSession[]> {
  return check(await supabase.rpc('my_sessions')) ?? [];
}

export async function startSession(
  vehicleId: string,
  tariffId: string,
  idempotencyKey: string,
  parkingLotId?: string | null,
): Promise<string> {
  const res = await supabase.rpc('start_session', {
    p_vehicle_id: vehicleId,
    p_tariff_id: tariffId,
    p_idempotency_key: idempotencyKey,
    p_parking_lot_id: parkingLotId ?? null,
  });
  return check(res) as string;
}

export async function extendSession(
  sessionId: string,
  tariffId: string,
  idempotencyKey: string,
): Promise<string> {
  const res = await supabase.rpc('extend_session', {
    p_session_id: sessionId,
    p_tariff_id: tariffId,
    p_idempotency_key: idempotencyKey,
  });
  return check(res) as string;
}

export async function requestDeletion(userId: string): Promise<void> {
  const res = await supabase.from('deletion_requests').insert({ user_id: userId });
  if (res.error) throw friendly(res.error);
}

/** Ključ koji sprječava dvostruku naplatu ako se isti zahtjev pošalje dvaput. */
export function newIdempotencyKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}