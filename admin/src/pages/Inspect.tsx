import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { dateTime, money, newKey, normalizePlate } from '../lib/format';
import { VIOLATION_STATUS, violationBadge, type ViolationRow } from '../lib/violation';
import ViolationSheet from './ViolationSheet';

type Zone = { id: string; code: string; name: string };
type VType = { id: string; name: string; amount_cents: number; currency: string };

type ActiveViolation = {
  id: string;
  number: string;
  plate: string;
  type_name: string | null;
  amount_cents: number;
  currency: string;
  status: string;
  issued_at: string;
  zone_code: string | null;
  zone_name: string | null;
};

type ActiveSession = {
  id: string;
  plate: string;
  start_at: string;
  end_at: string;
  total_cents: number;
  currency: string;
  receipt_number: string | null;
  zone_code: string | null;
  zone_name: string | null;
  zone_city: string | null;
};

type ActiveLongterm = {
  id: string;
  plate: string;
  valid_from: string;
  valid_until: string;
  type_name: string | null;
  zone_code: string | null;
};

type HistoryItem = {
  id: string;
  plate: string;
  start_at: string;
  end_at: string;
  total_cents: number;
  currency: string;
  status: string;
  zone_code: string | null;
  zone_name: string | null;
};

type CheckResult = {
  plate: string;
  has_valid: boolean;
  active_violation: ActiveViolation | null;
  active_session: ActiveSession | null;
  active_longterm: ActiveLongterm | null;
  recent_history: HistoryItem[];
};

function loadZone(): string {
  try { return localStorage.getItem('parking.zone') ?? ''; } catch { return ''; }
}
function saveZone(id: string) {
  try { localStorage.setItem('parking.zone', id); } catch { /* nije bitno */ }
}

export default function Inspect() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [types, setTypes] = useState<VType[]>([]);
  const [mine, setMine] = useState<ViolationRow[]>([]);
  const [zoneId, setZoneId] = useState(loadZone());
  const [plate, setPlate] = useState('');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [typeId, setTypeId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const key = useRef(newKey());

  const loadMine = useCallback(async () => {
    const { data } = await supabase.rpc('my_violations');
    setMine((data as ViolationRow[]) ?? []);
  }, []);

  const loadCatalogs = useCallback(async () => {
    const [z, t] = await Promise.all([
      supabase.from('zones').select('id, code, name').eq('active', true).order('code'),
      supabase.from('violation_types').select('id, name, amount_cents, currency').eq('active', true).order('name'),
    ]);
    if (z.error || t.error) { setError('Ne mogu učitati zone i vrste prekršaja.'); return; }
    const zs = (z.data as Zone[]) ?? [];
    setZones(zs);
    setZoneId((cur) => (zs.some((x) => x.id === cur) ? cur : zs[0]?.id ?? ''));
    const ts = (t.data as VType[]) ?? [];
    setTypes(ts);
    setTypeId((cur) => (ts.some((x) => x.id === cur) ? cur : ts[0]?.id ?? ''));
  }, []);

  useEffect(() => {
    loadCatalogs();
    loadMine();

    const channel = supabase
      .channel('inspect-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'violations' },
        () => { loadMine(); },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'zones' },
        () => { loadCatalogs(); },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'violation_types' },
        () => { loadCatalogs(); },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadCatalogs, loadMine]);

  const pl = normalizePlate(plate);
  const type = types.find((t) => t.id === typeId);
  const resetResult = () => { setResult(null); setNotice(null); key.current = newKey(); };

  async function check(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (pl.length < 3 || pl.length > 12) {
      setError('Tablica nije ispravna (3 do 12 slova i brojeva).');
      return;
    }
    setBusy(true);
    const { data, error: er } = await supabase.rpc('check_plate_all_zones', { p_plate: pl });
    setBusy(false);
    if (er) {
      setError(errorText(er));
      setResult(null);
      return;
    }
    const r = data as {
      has_valid: boolean;
      active_violation: ActiveViolation | null;
      active_session: ActiveSession | null;
      active_longterm: ActiveLongterm | null;
      recent_history: HistoryItem[];
    };
    setResult({
      plate: pl,
      has_valid: !!r?.has_valid,
      active_violation: r?.active_violation ?? null,
      active_session: r?.active_session ?? null,
      active_longterm: r?.active_longterm ?? null,
      recent_history: Array.isArray(r?.recent_history) ? r.recent_history : [],
    });
  }

  async function issue() {
    if (!result || result.has_valid || result.active_violation || !type) return;
    if (!zoneId) { setError('Izaberi zonu za izdavanje naloga.'); return; }
    setError(null);
    if (!window.confirm(`Izdati nalog za ${result.plate}: ${type.name}, ${money(type.amount_cents, type.currency)}?`)) return;
    setBusy(true);
    const { data, error: er } = await supabase.rpc('issue_violation', {
      p_plate: result.plate,
      p_zone_id: zoneId,
      p_type_id: type.id,
      p_note: note.trim() || null,
      p_idempotency_key: key.current,
    });
    setBusy(false);
    if (er) { setError(errorText(er)); return; }
    setNotice(`Nalog je izdat za ${result.plate}.`);
    setResult(null);
    setPlate('');
    setNote('');
    key.current = newKey();
    loadMine();
    setSheetId(data as string);
  }

  return (
    <>
      <h1>Kontrola</h1>
      <p className="muted">
        Upiši tablicu — automatski se provjeravaju sve zone i dugoročne karte. Ako ne važi, prikaže se istorija zadnjih 7 dana.
      </p>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      <form className="panel" onSubmit={check}>
        <div className="formgrid">
          <label className="field">Zona (za nalog)
            <select value={zoneId} onChange={(e) => { setZoneId(e.target.value); saveZone(e.target.value); }}>
              {zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}
            </select>
          </label>
          <label className="field">Tablica
            <input
              value={plate}
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="npr. A12-B-345"
              onChange={(e) => { setPlate(e.target.value); resetResult(); }}
            />
            {plate && <span className="hint">Provjerava se u svim zonama kao: <strong>{pl || '—'}</strong></span>}
          </label>
          <button className="btn primary" type="submit" disabled={busy || !plate.trim()}>
            {busy && !result ? 'Provjera…' : 'Provjeri'}
          </button>
        </div>
      </form>

      {result && result.has_valid && (
        <div className="verdict ok" role="status">
          VAŽI
          <small>
            {result.plate}
            {result.active_longterm
              ? ` · Dugoročna karta${result.active_longterm.type_name ? ' (' + result.active_longterm.type_name + ')' : ''}${result.active_longterm.zone_code ? ', Zona ' + result.active_longterm.zone_code : ''}, do ${dateTime(result.active_longterm.valid_until)}`
              : result.active_session
                ? ` · Plaćena parking sesija${result.active_session.zone_code ? ' (Zona ' + result.active_session.zone_code + (result.active_session.zone_name ? ' - ' + result.active_session.zone_name : '') + ')' : ''}, do ${dateTime(result.active_session.end_at)}`
                : ''}
          </small>
        </div>
      )}

      {result && !result.has_valid && (
        <>
          {result.active_violation ? (
            <div className="verdict no" role="status">
              VEĆ U PREKRŠAJU (DOPLATNA KARTA DO 23:59)
              <small>
                {result.plate} · Nalog {result.active_violation.number} izdat u {dateTime(result.active_violation.issued_at)}
                {result.active_violation.zone_code ? ` · Zona ${result.active_violation.zone_code}` : ''} · Novi nalog se danas ne može izdati.
              </small>
            </div>
          ) : (
            <div className="verdict no" role="status">
              NE VAŽI
              <small>{result.plate} · nema plaćene sesije ni važeće dugoročne karte ni u jednoj zoni</small>
            </div>
          )}

          <div className="panel">
            <h2>Istorija (zadnjih 7 dana)</h2>
            {result.recent_history.length === 0 ? (
              <p className="muted">Nema plaćenih karti u zadnjih 7 dana za ovo vozilo.</p>
            ) : (
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Početak</th>
                      <th>Kraj</th>
                      <th>Zona</th>
                      <th className="num">Iznos</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.recent_history.map((h) => (
                      <tr key={h.id}>
                        <td>{dateTime(h.start_at)}</td>
                        <td>{dateTime(h.end_at)}</td>
                        <td>{h.zone_code ? `${h.zone_code}${h.zone_name ? ' · ' + h.zone_name : ''}` : '—'}</td>
                        <td className="num">{money(h.total_cents, h.currency)}</td>
                        <td>{h.status === 'active' ? 'Istekla' : h.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!result.active_violation && (
            <div className="panel">
              <h2>Izdaj nalog</h2>
              {types.length === 0 && <p className="muted">Nema vrsta prekršaja. Admin ih unosi u Cjeniku.</p>}
              <div className="formgrid">
                <label className="field">Prekršaj
                  <select value={typeId} onChange={(e) => { setTypeId(e.target.value); key.current = newKey(); }}>
                    {types.map((t) => <option key={t.id} value={t.id}>{t.name} · {money(t.amount_cents, t.currency)}</option>)}
                  </select>
                </label>
                <label className="field">Napomena (nije obavezno)
                  <input value={note} maxLength={300} onChange={(e) => { setNote(e.target.value); key.current = newKey(); }} />
                </label>
                <button className="btn primary" type="button" onClick={issue} disabled={busy || !type}>
                  {busy ? 'Izdavanje…' : `Izdaj nalog${type ? ' · ' + money(type.amount_cents, type.currency) : ''}`}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <h2>Moji nalozi</h2>
      {mine.length === 0 ? <div className="empty tablewrap">Još nisi izdao nijedan nalog.</div> : (
        <div className="tablewrap"><table>
          <thead><tr><th>Broj</th><th>Vrijeme</th><th>Tablica</th><th>Zona</th><th>Prekršaj</th><th className="num">Iznos</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {mine.map((v) => (
              <tr key={v.id}>
                <td>{v.number}</td><td>{dateTime(v.issued_at)}</td><td><strong>{v.plate}</strong></td><td>{v.zone_code}</td>
                <td>{v.type_name}</td><td className="num">{money(v.amount_cents, v.currency)}</td>
                <td><span className={`badge${violationBadge(v.status)}`}>{VIOLATION_STATUS[v.status] ?? v.status}</span></td>
                <td><button className="btn small" onClick={() => setSheetId(v.id)}>Štampaj</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {sheetId && <ViolationSheet id={sheetId} onClose={() => setSheetId(null)} />}
    </>
  );
}