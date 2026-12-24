import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { errorText } from '../lib/errors';
import { dateTime, download, money, toCsv } from '../lib/format';

type ShiftRow = {
  id: string;
  cashier_name: string | null;
  cashier_email: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_cash_cents: number;
  expected_cash_cents: number | null;
  counted_cash_cents: number | null;
  difference_cents: number | null;
  note: string | null;
};

export default function Shifts() {
  const { range, ui } = useRange();
  const [rows, setRows] = useState<ShiftRow[]>([]);
  const [status, setStatus] = useState<'' | 'open' | 'closed'>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    supabase
      .rpc('staff_shifts', { p_from: range.from.toISOString(), p_to: range.to.toISOString() })
      .then(({ data, error: e }) => {
        if (cancelled) return;
        if (e) setError(errorText(e, 'Ne mogu učitati smjene.'));
        else setRows((data as ShiftRow[]) ?? []);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [range]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === 'open' && r.closed_at !== null) return false;
      if (status === 'closed' && r.closed_at === null) return false;
      const cashierText = `${r.cashier_name ?? ''} ${r.cashier_email ?? ''}`.toLowerCase();
      if (q && !cashierText.includes(q) && !(r.note ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, status, search]);

  const stats = useMemo(() => {
    let openCount = 0;
    let expectedSum = 0;
    let countedSum = 0;
    let diffSum = 0;

    for (const r of filtered) {
      if (!r.closed_at) openCount++;
      if (r.expected_cash_cents !== null) expectedSum += r.expected_cash_cents;
      if (r.counted_cash_cents !== null) countedSum += r.counted_cash_cents;
      if (r.difference_cents !== null) diffSum += r.difference_cents;
    }

    return {
      total: filtered.length,
      openCount,
      expectedSum,
      countedSum,
      diffSum,
    };
  }, [filtered]);

  function exportCsv() {
    const head = ['Blagajnik', 'Otvorena', 'Zatvorena', 'Početni iznos KM', 'Očekivano KM', 'Izbrojano KM', 'Razlika KM', 'Napomena'];
    const body = filtered.map((r) => [
      r.cashier_name || r.cashier_email || '',
      dateTime(r.opened_at),
      r.closed_at ? dateTime(r.closed_at) : 'Otvorena',
      (r.opening_cash_cents / 100).toFixed(2).replace('.', ','),
      r.expected_cash_cents === null ? '' : (r.expected_cash_cents / 100).toFixed(2).replace('.', ','),
      r.counted_cash_cents === null ? '' : (r.counted_cash_cents / 100).toFixed(2).replace('.', ','),
      r.difference_cents === null ? '' : (r.difference_cents / 100).toFixed(2).replace('.', ','),
      r.note ?? '',
    ]);
    download(`smjene-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([head, ...body]));
  }

  return (
    <>
      <h1>Smjene</h1>
      <p className="muted">Blagajničke smjene i razlike pri brojanju gotovine.</p>
      {ui}

      <div className="cards">
        <div className="card">
          <div className="label">Ukupno smjena</div>
          <div className="value">{stats.total}</div>
        </div>
        <div className="card" style={stats.openCount > 0 ? { borderColor: '#d97706' } : undefined}>
          <div className="label">Otvorene sada</div>
          <div className="value" style={stats.openCount > 0 ? { color: '#b45309' } : undefined}>{stats.openCount}</div>
        </div>
        <div className="card">
          <div className="label">Očekivano</div>
          <div className="value">{money(stats.expectedSum)}</div>
        </div>
        <div className="card">
          <div className="label">Izbrojano</div>
          <div className="value">{money(stats.countedSum)}</div>
        </div>
        <div className="card" style={{ borderColor: stats.diffSum === 0 ? '#1b8a2f' : '#b91c1c' }}>
          <div className="label">Ukupna razlika</div>
          <div className="value" style={{ color: stats.diffSum === 0 ? '#1b8a2f' : '#b91c1c' }}>
            {stats.diffSum === 0 ? '0,00 KM' : money(stats.diffSum)}
          </div>
        </div>
      </div>

      <div className="toolbar" style={{ marginTop: 0 }}>
        <label className="field">Status
          <select value={status} onChange={(e) => setStatus(e.target.value as '' | 'open' | 'closed')}>
            <option value="">Sve smjene</option>
            <option value="open">Otvorene</option>
            <option value="closed">Zatvorene</option>
          </select>
        </label>
        <label className="field">Pretraga (blagajnik / napomena)
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="npr. Midhat ili blagajna@..."
          />
        </label>
        <button className="btn" type="button" onClick={exportCsv} disabled={filtered.length === 0}>
          Izvezi u Excel (CSV)
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {!loading && filtered.length === 0 ? (
        <div className="empty tablewrap">Nema smjena za ovaj upit.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Blagajnik</th>
                <th>Otvorena</th>
                <th>Zatvorena</th>
                <th className="num">Početni iznos</th>
                <th className="num">Očekivano</th>
                <th className="num">Izbrojano</th>
                <th className="num">Razlika</th>
                <th>Napomena</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.cashier_name || r.cashier_email || '—'}</strong></td>
                  <td>{dateTime(r.opened_at)}</td>
                  <td>{r.closed_at ? dateTime(r.closed_at) : <span className="badge warn">Otvorena</span>}</td>
                  <td className="num">{money(r.opening_cash_cents)}</td>
                  <td className="num">{r.expected_cash_cents === null ? '—' : money(r.expected_cash_cents)}</td>
                  <td className="num">{r.counted_cash_cents === null ? '—' : money(r.counted_cash_cents)}</td>
                  <td className={`num ${r.difference_cents === null ? '' : r.difference_cents === 0 ? 'diff-ok' : 'diff-bad'}`}>
                    {r.difference_cents === null ? '—' : r.difference_cents === 0 ? '0,00 KM' : money(r.difference_cents)}
                  </td>
                  <td>{r.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}