import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { errorText } from '../lib/errors';
import { dateTime, download, money, toCsv } from '../lib/format';
import { VIOLATION_STATUS, violationBadge, type ViolationRow } from '../lib/violation';
import ViolationSheet from './ViolationSheet';

type Row = ViolationRow & { inspector_email: string | null; paid_at: string | null; cancel_reason: string | null };
const PAGE = 50;

export default function Violations({ isAdmin }: { isAdmin: boolean }) {
  const { range, ui } = useRange();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);

  useEffect(() => { setPage(0); }, [range, status]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('staff_violations', {
      p_from: range.from.toISOString(),
      p_to: range.to.toISOString(),
      p_status: status || null,
      p_limit: PAGE,
      p_offset: page * PAGE,
    });
    if (e) setError(errorText(e, 'Ne mogu učitati naloge.'));
    else setRows((data as Row[]) ?? []);
    setLoading(false);
  }, [range, status, page]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      r.plate.toLowerCase().includes(q) ||
      r.number.toLowerCase().includes(q) ||
      (r.zone_code ?? '').toLowerCase().includes(q),
    );
  }, [rows, search]);

  const stats = useMemo(() => {
    let issuedCount = 0;
    let issuedSum = 0;
    let paidCount = 0;
    let paidSum = 0;
    let cancelledCount = 0;

    for (const r of filtered) {
      if (r.status === 'issued') {
        issuedCount++;
        issuedSum += r.amount_cents;
      } else if (r.status === 'paid') {
        paidCount++;
        paidSum += r.amount_cents;
      } else if (r.status === 'cancelled') {
        cancelledCount++;
      }
    }
    return { total: filtered.length, issuedCount, issuedSum, paidCount, paidSum, cancelledCount };
  }, [filtered]);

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

  function exportCsv() {
    const head = ['Broj', 'Izdat', 'Tablica', 'Zona', 'Prekršaj', 'Iznos', 'Valuta', 'Status', 'Plaćeno', 'Kontrolor', 'Napomena', 'Razlog poništenja'];
    const body = filtered.map((r) => [
      r.number,
      dateTime(r.issued_at),
      r.plate,
      r.zone_code,
      r.type_name,
      money(r.amount_cents, r.currency).replace(/\s?KM$/, ''),
      r.currency,
      VIOLATION_STATUS[r.status] ?? r.status,
      r.paid_at ? dateTime(r.paid_at) : '',
      r.inspector_email ?? '',
      r.note ?? '',
      r.cancel_reason ?? '',
    ]);
    download(`nalozi-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([head, ...body]));
  }

  return (
    <>
      <h1>Prekršajni nalozi</h1>
      <p className="muted">Prekršajni nalozi po periodu izdavanja. Naplata se radi na blagajni.</p>
      {ui}

      <div className="cards">
        <div className="card">
          <div className="label">Ukupno naloga (prikaz)</div>
          <div className="value">{stats.total}</div>
        </div>
        <div className="card" style={{ borderColor: '#d97706' }}>
          <div className="label">Izdati (neplaćeni)</div>
          <div className="value" style={{ color: '#b45309' }}>
            {stats.issuedCount} <span style={{ fontSize: 15, fontWeight: 600 }}>({money(stats.issuedSum)})</span>
          </div>
        </div>
        <div className="card" style={{ borderColor: '#1b8a2f' }}>
          <div className="label">Plaćeni</div>
          <div className="value" style={{ color: '#1b8a2f' }}>
            {stats.paidCount} <span style={{ fontSize: 15, fontWeight: 600 }}>({money(stats.paidSum)})</span>
          </div>
        </div>
        <div className="card">
          <div className="label">Poništeni</div>
          <div className="value" style={{ color: '#b91c1c' }}>{stats.cancelledCount}</div>
        </div>
      </div>

      <div className="toolbar" style={{ marginTop: 0 }}>
        <label className="field">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Svi</option>
            <option value="issued">Izdati (neplaćeni)</option>
            <option value="paid">Plaćeni</option>
            <option value="cancelled">Poništeni</option>
          </select>
        </label>
        <label className="field">Pretraga (tablica / broj / zona)
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="npr. A12 ili PN-2026"
          />
        </label>
        <button className="btn" type="button" onClick={exportCsv} disabled={filtered.length === 0}>
          Izvezi u Excel (CSV)
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      {!loading && filtered.length === 0 ? (
        <div className="empty tablewrap">Nema naloga za ovaj upit.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Broj</th>
                <th>Izdat</th>
                <th>Tablica</th>
                <th>Zona</th>
                <th>Prekršaj</th>
                <th className="num">Iznos</th>
                <th>Status</th>
                <th>Kontrolor</th>
                <th>Napomena</th>
                {isAdmin && <th>Akcije</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.number}</strong></td>
                  <td>{dateTime(r.issued_at)}</td>
                  <td><strong>{r.plate}</strong></td>
                  <td>{r.zone_code}</td>
                  <td>{r.type_name}</td>
                  <td className="num">{money(r.amount_cents, r.currency)}</td>
                  <td>
                    <span className={`badge${violationBadge(r.status)}`}>
                      {VIOLATION_STATUS[r.status] ?? r.status}
                    </span>
                    {r.cancel_reason ? <div className="hint">{r.cancel_reason}</div> : null}
                  </td>
                  <td>{r.inspector_email ?? '—'}</td>
                  <td>{r.note ?? '—'}</td>
                  {isAdmin && (
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button className="btn small" type="button" onClick={() => setSheetId(r.id)}>Štampaj</button>
                      {r.status === 'issued' && (
                        <button className="btn small danger" type="button" onClick={() => cancel(r)}>Poništi</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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