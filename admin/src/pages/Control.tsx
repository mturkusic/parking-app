import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';

interface Zone {
  id: string;
  code: string;
  name: string;
}

interface CheckResult {
  valid: boolean;
  source: 'session' | 'permit' | 'none';
  valid_until: string | null;
}

interface SavedResult {
  plate: string;
  zoneName: string;
  data: CheckResult;
}

const PLATE_KEY = 'control_plate';
const ZONE_KEY = 'control_zone_id';
const RESULT_KEY = 'control_last_result';

const SOURCE_LABEL: Record<CheckResult['source'], string> = {
  session: 'Aktivna parking sesija',
  permit: 'Važeća karta (dnevna/mjesečna/godišnja)',
  none: 'Nema aktivne sesije ni karte',
};

function formatDateTime(iso: string | null) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('bs-BA', {
    timeZone: 'Europe/Sarajevo',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function loadSavedResult(): SavedResult | null {
  try {
    const raw = sessionStorage.getItem(RESULT_KEY);
    return raw ? (JSON.parse(raw) as SavedResult) : null;
  } catch {
    return null;
  }
}

export default function Control() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [zoneId, setZoneId] = useState(() => sessionStorage.getItem(ZONE_KEY) ?? '');
  const [plate, setPlate] = useState(() => sessionStorage.getItem(PLATE_KEY) ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SavedResult | null>(loadSavedResult);

  useEffect(() => {
    supabase.rpc('list_zones').then(({ data, error: err }) => {
      if (err) {
        setError('Ne mogu učitati zone.');
        return;
      }
      const list = (data ?? []) as Zone[];
      setZones(list);
      if (list.length > 0) {
        setZoneId((prev) => (prev && list.some((z) => z.id === prev) ? prev : list[0].id));
      }
    });
  }, []);

  useEffect(() => {
    sessionStorage.setItem(PLATE_KEY, plate);
  }, [plate]);

  useEffect(() => {
    if (zoneId) sessionStorage.setItem(ZONE_KEY, zoneId);
  }, [zoneId]);

  useEffect(() => {
    if (result) {
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
    } else {
      sessionStorage.removeItem(RESULT_KEY);
    }
  }, [result]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const cleaned = plate.trim().toUpperCase();
    if (!cleaned) {
      setError('Upiši registarsku tablicu.');
      return;
    }
    if (!zoneId) {
      setError('Odaberi zonu.');
      return;
    }

    setLoading(true);
    const { data, error: rpcErr } = await supabase.rpc('check_plate', {
      p_plate: cleaned,
      p_zone_id: zoneId,
    });
    setLoading(false);

    if (rpcErr) {
      setError(
        rpcErr.message.includes('forbidden')
          ? 'Nemaš pravo na provjeru tablica.'
          : rpcErr.message.includes('bad_plate')
            ? 'Neispravan format tablice.'
            : 'Greška pri provjeri tablice.',
      );
      return;
    }

    const row = (Array.isArray(data) ? data[0] : data) as CheckResult | undefined;
    if (!row) {
      setError('Baza nije vratila rezultat provjere.');
      return;
    }

    const z = zones.find((x) => x.id === zoneId);
    setResult({
      plate: cleaned,
      zoneName: z ? `${z.code} — ${z.name}` : 'Odabrana zona',
      data: row,
    });
  }

  function clear() {
    setPlate('');
    setResult(null);
    setError(null);
    sessionStorage.removeItem(PLATE_KEY);
    sessionStorage.removeItem(RESULT_KEY);
  }

  return (
    <div>
      <h1>Kontrola tablica</h1>
      <p className="muted">Unesi tablicu i odaberi zonu za provjeru važeće sesije ili karte.</p>

      <form onSubmit={onSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'end', marginTop: 16 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>Tablica</span>
          <input
            type="text"
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            placeholder="npr. A12-B-345"
            autoComplete="off"
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>Zona</span>
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.code} — {z.name}
              </option>
            ))}
          </select>
        </label>

        <button className="btn" type="submit" disabled={loading || !zoneId}>
          {loading ? 'Provjeravam…' : 'Provjeri'}
        </button>

        {(plate || result) && (
          <button className="btn" type="button" onClick={clear} disabled={loading}>
            Očisti
          </button>
        )}
      </form>

      {error && (
        <div className="error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      {result && (
        <div
          style={{
            marginTop: 20,
            padding: 16,
            borderRadius: 8,
            border: `2px solid ${result.data.valid ? '#15803d' : '#b91c1c'}`,
            background: result.data.valid ? '#f0fdf4' : '#fef2f2',
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, color: result.data.valid ? '#15803d' : '#b91c1c' }}>
            {result.data.valid ? 'VAŽI' : 'NE VAŽI'}
          </div>
          <div style={{ marginTop: 8 }}>
            <strong>Tablica:</strong> {result.plate}
          </div>
          <div>
            <strong>Zona:</strong> {result.zoneName}
          </div>
          <div>
            <strong>Izvor:</strong> {SOURCE_LABEL[result.data.source] ?? result.data.source}
          </div>
          {result.data.valid && (
            <div>
              <strong>Važi do:</strong> {formatDateTime(result.data.valid_until)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}