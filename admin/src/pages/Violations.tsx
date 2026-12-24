import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { errorText } from '../lib/errors';
import { dateTime, money } from '../lib/format';
import { VIOLATION_STATUS, violationBadge, type ViolationRow } from '../lib/violation';
import ViolationSheet from './ViolationSheet';

type Row = ViolationRow & { inspector_email: string | null; paid_at: string | null; cancel_reason: string | null };
const PAGE = 50;
const STATUS_KEY = 'violations_filter_status';
const PAGE_KEY = 'violations_filter_page';

export default function Violations({ isAdmin }: { isAdmin: boolean }) {
  const { range, ui } = useRange();
  const [status, setStatus] = useState(() => sessionStorage.getItem(STATUS_KEY) ?? '');
  const [page, setPage] = useState(() => {
    const saved = Number(sessionStorage.getItem(PAGE_KEY));
    return Number.isFinite(saved) && saved >= 0 ? saved : 0;
  });
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);

  useEffect(() => {
    sessionStorage.setItem(STATUS_KEY, status);
  }, [status]);

  useEffect(() => {
    sessionStorage.setItem(PAGE_KEY, String(page));
  }, [page]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.rpc('staff_violations', {
      p_from: range.from.toISOString(), p_to: range.to.toISOString(),
      p_status: status || null, p_limit: PAGE, p_offset: page * PAGE,
    });
    if (e) setError(errorText(e, 'Ne mogu učitati naloge.')); else setRows((data as Row[]) ?? []);
    setLoading(false);
  }, [range, status, page]);
  useEffect(() => { load(); }, [load]);

  async function cancel(r: Row) {
    const reason = window.prompt(`Poništiti nalog ${r.number} (${r.plate})?\nUpiši razlog:`);
    if (reason === null) return;
    if (!reason.trim()) { setError('Razlog je obavezan.'); return; }
    setError(null);
    const { error: e } = await supabase.rpc('cancel_violation', { p_violation_id: r.id, p_reason: reason.trim() });
    if (e) { setError(errorText(e)); return; }
    setNotice(`Nalog ${r.number} je poništen.`);
    load();
  }

  const total = rows.reduce((a, r) => a + (r.status === 'paid' ? r.amount_cents : 0), 0);

  return (
    <>
      <h1>Nalozi</h1>
      <p className="muted">Prekršajni nalozi po periodu izdavanja. Naplata se radi na blagajni.</p>
      {ui}
      <div className="toolbar" style={{ marginTop: 0 }}>
        <label className="field">Status
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Svi</option><option value="issued">Izdati (neplaćeni)</option><option value="paid">Plaćeni</option><option value="cancelled">Poništeni</option>
          </select>
        </label>
        <span className="muted">Plaćeno na ovoj stranici: <strong>{money(total)}</strong></span>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}
      {!loading && rows.length === 0 ? <div className="empty tablewrap">Nema naloga u ovom periodu.</div> : (
        <div className="tablewrap"><table>
          <thead><tr><th>Broj</th><th>Izdat</th><th>Tablica</th><th>Zona</th><th>Prekršaj</th><th className="num">Iznos</th><th>Status</th><th>Kontrolor</th><th>Napomena</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.number}</td><td>{dateTime(r.issued_at)}</td><td><strong>{r.plate}</strong></td><td>{r.zone_code}</td><td>{r.type_name}</td>
                <td className="num">{money(r.amount_cents, r.currency)}</td>
                <td><span className={`badge${violationBadge(r.status)}`}>{VIOLATION_STATUS[r.status] ?? r.status}</span>{r.cancel_reason ? <div className="hint">{r.cancel_reason}</div> : null}</td>
                <td>{r.inspector_email ?? '—'}</td><td>{r.note ?? '—'}</td>
                <td style={{ display: 'flex', gap: 6 }}>
                  {isAdmin && <button className="btn small" onClick={() => setSheetId(r.id)}>Štampaj</button>}
                  {isAdmin && r.status === 'issued' && <button className="btn small" onClick={() => cancel(r)}>Poništi</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <div className="pager">
        <button className="btn small" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>Prethodna</button>
        <span className="muted">Stranica {page + 1}</span>
        <button className="btn small" disabled={rows.length < PAGE || loading} onClick={() => setPage((p) => p + 1)}>Sljedeća</button>
      </div>
      {sheetId && <ViolationSheet id={sheetId} onClose={() => setSheetId(null)} />}
    </>
  );
}