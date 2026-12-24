import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { dateTime, money, newKey, normalizePlate } from '../lib/format';
import { VIOLATION_STATUS, violationBadge, type ViolationRow } from '../lib/violation';
import ViolationSheet from './ViolationSheet';

type Zone = { id: string; code: string; name: string };
type VType = { id: string; name: string; amount_cents: number; currency: string };
type Verdict = { valid: boolean; source: string; valid_until: string | null; plate: string };

const SOURCE: Record<string, string> = { session: 'plaćena parking sesija', permit: 'pretplatna karta' };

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
  const [verdict, setVerdict] = useState<Verdict | null>(null);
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
  const resetVerdict = () => { setVerdict(null); setNotice(null); key.current = newKey(); };

  async function check(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null);
    if (pl.length < 3 || pl.length > 12) { setError('Tablica nije ispravna (3 do 12 slova i brojeva).'); return; }
    if (!zoneId) { setError('Izaberi zonu.'); return; }
    setBusy(true);
    const { data, error: er } = await supabase.rpc('check_plate', { p_plate: pl, p_zone_id: zoneId });
    setBusy(false);
    if (er) { setError(errorText(er)); setVerdict(null); return; }
    const r = (data as { valid: boolean; source: string; valid_until: string | null }[])[0];
    setVerdict({ ...r, plate: pl });
  }

  async function issue() {
    if (!verdict || verdict.valid || !type) return;
    setError(null);
    if (!window.confirm(`Izdati nalog za ${verdict.plate}: ${type.name}, ${money(type.amount_cents, type.currency)}?`)) return;
    setBusy(true);
    const { data, error: er } = await supabase.rpc('issue_violation', {
      p_plate: verdict.plate, p_zone_id: zoneId, p_type_id: type.id,
      p_note: note.trim() || null, p_idempotency_key: key.current,
    });
    setBusy(false);
    if (er) { setError(errorText(er)); return; }
    setNotice(`Nalog je izdat za ${verdict.plate}.`);
    setVerdict(null); setPlate(''); setNote(''); key.current = newKey();
    loadMine();
    setSheetId(data as string);
  }

  return (
    <>
      <h1>Kontrola</h1>
      <p className="muted">Upiši tablicu i provjeri važi li parking. Ako ne važi, izdaj nalog.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      <form className="panel" onSubmit={check}>
        <div className="formgrid">
          <label className="field">Zona
            <select value={zoneId} onChange={(e) => { setZoneId(e.target.value); saveZone(e.target.value); resetVerdict(); }}>
              {zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}
            </select>
          </label>
          <label className="field">Tablica
            <input value={plate} autoFocus autoCapitalize="characters" autoComplete="off" placeholder="npr. A12-B-345"
              onChange={(e) => { setPlate(e.target.value); resetVerdict(); }} />
            {plate && <span className="hint">Provjerava se kao: <strong>{pl || '—'}</strong></span>}
          </label>
          <button className="btn primary" type="submit" disabled={busy || !plate.trim()}>{busy && !verdict ? 'Provjera…' : 'Provjeri'}</button>
        </div>
      </form>

      {verdict && verdict.valid && (
        <div className="verdict ok" role="status">VAŽI
          <small>{verdict.plate} · {SOURCE[verdict.source] ?? verdict.source}{verdict.valid_until ? `, do ${dateTime(verdict.valid_until)}` : ''}</small>
        </div>
      )}
      {verdict && !verdict.valid && (
        <>
          <div className="verdict no" role="status">NE VAŽI<small>{verdict.plate} · nema plaćene sesije ni važeće karte u ovoj zoni</small></div>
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