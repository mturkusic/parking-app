import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { money } from '../lib/format';
import type { PaymentRow, SummaryRow } from '../lib/types';
import PaymentsTable from './PaymentsTable';

export default function Overview() {
  const { range, ui } = useRange();
  const [summary, setSummary] = useState<SummaryRow | null>(null);
  const [recent, setRecent] = useState<PaymentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    Promise.all([
      supabase.rpc('staff_summary', { p_from: range.from.toISOString(), p_to: range.to.toISOString() }),
      supabase.rpc('staff_payments', { p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_limit: 10, p_offset: 0 }),
    ]).then(([s, p]) => {
      if (cancelled) return;
      if (s.error || p.error) setError('Ne mogu učitati podatke. Provjeri vezu i pokušaj ponovo.');
      else {
        setSummary((s.data as SummaryRow[])[0] ?? null);
        setRecent((p.data as PaymentRow[]) ?? []);
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [range]);

  const tiles: [string, string][] = summary ? [
    ['Prihod', money(Number(summary.revenue_cents))],
    ['Broj uplata', String(summary.payments_count)],
    ['Gotovina', money(Number(summary.cash_cents))],
    ['Kartica', money(Number(summary.card_cents))],
    ['Aktivne sesije sada', String(summary.active_sessions)],
    ['Aktivne karte sada', String(summary.active_permits)],
  ] : [];

  return (
    <>
      <h1>Pregled</h1>
      <p className="muted">Prihod i uplate za izabrani period. „Aktivne” sesije i karte se odnose na ovaj trenutak.</p>
      {ui}
      {error && <div className="error" role="alert">{error}</div>}
      {loading && !summary && <p className="muted">Učitavanje…</p>}
      <div className="cards">
        {tiles.map(([label, value]) => (
          <div className="card" key={label}><div className="label">{label}</div><div className="value">{value}</div></div>
        ))}
      </div>
      <h2>Posljednje uplate</h2>
      <PaymentsTable rows={recent} loading={loading} />
    </>
  );
}
