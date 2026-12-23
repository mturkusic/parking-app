import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { errorText } from '../lib/errors';
import { dateTime, money } from '../lib/format';

type ShiftRow = {
  id: string; cashier_email: string | null; opened_at: string; closed_at: string | null;
  opening_cash_cents: number; expected_cash_cents: number | null; counted_cash_cents: number | null;
  difference_cents: number | null; note: string | null;
};

export default function Shifts() {
  const { range, ui } = useRange();
  const [rows, setRows] = useState<ShiftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    supabase.rpc('staff_shifts', { p_from: range.from.toISOString(), p_to: range.to.toISOString() })
      .then(({ data, error: e }) => {
        if (cancelled) return;
        if (e) setError(errorText(e, 'Ne mogu učitati smjene.')); else setRows((data as ShiftRow[]) ?? []);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [range]);

  return (
    <>
      <h1>Smjene</h1>
      <p className="muted">Blagajničke smjene i razlike pri brojanju gotovine.</p>
      {ui}
      {error && <div className="error" role="alert">{error}</div>}
      {!loading && rows.length === 0 ? <div className="empty tablewrap">Nema smjena u ovom periodu.</div> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Blagajnik</th><th>Otvorena</th><th>Zatvorena</th><th className="num">Početni iznos</th><th className="num">Očekivano</th><th className="num">Izbrojano</th><th className="num">Razlika</th><th>Napomena</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.cashier_email ?? '—'}</td><td>{dateTime(r.opened_at)}</td>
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
