import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { CHANNEL_LABEL, money } from '../lib/format';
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
    setLoading(true);
    setError(null);
    Promise.all([
      supabase.rpc('staff_summary', { p_from: range.from.toISOString(), p_to: range.to.toISOString() }),
      supabase.rpc('staff_payments', { p_from: range.from.toISOString(), p_to: range.to.toISOString(), p_limit: 20, p_offset: 0 }),
    ]).then(([s, p]) => {
      if (cancelled) return;
      if (s.error || p.error) {
        setError('Ne mogu učitati podatke. Provjeri vezu i pokušaj ponovo.');
      } else {
        setSummary((s.data as SummaryRow[])[0] ?? null);
        setRecent((p.data as PaymentRow[]) ?? []);
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [range]);

  const cashCents = Number(summary?.cash_cents ?? 0);
  const cardCents = Number(summary?.card_cents ?? 0);
  const revenueCents = Number(summary?.revenue_cents ?? 0);
  const otherCents = Math.max(0, revenueCents - cashCents - cardCents);
  const totalForPie = Math.max(1, cashCents + cardCents + otherCents);

  const cashPct = Math.round((cashCents / totalForPie) * 100);
  const cardPct = Math.round((cardCents / totalForPie) * 100);
  const otherPct = Math.max(0, 100 - cashPct - cardPct);

  // Udio po kanalima iz posljednjih 20 uplata
  const channelStats = useMemo(() => {
    const map: Record<string, number> = {};
    let sum = 0;
    for (const r of recent) {
      if (r.status !== 'succeeded' && r.status !== 'paid') continue;
      const amt = r.amount_cents ?? 0;
      map[r.channel] = (map[r.channel] ?? 0) + amt;
      sum += amt;
    }
    return {
      sum,
      items: Object.entries(map).sort((a, b) => b[1] - a[1]),
    };
  }, [recent]);

  // SVG donut parametri
  const r = 54;
  const circ = 2 * Math.PI * r;
  const cashLen = (cashCents / totalForPie) * circ;
  const cardLen = (cardCents / totalForPie) * circ;
  const otherLen = (otherCents / totalForPie) * circ;

  return (
    <>
      <h1>Pregled i statistika naplate</h1>
      <p className="muted">Prihod i uplate za izabrani period. „Aktivne” sesije i karte se odnose na ovaj trenutak.</p>
      {ui}
      {error && <div className="error" role="alert">{error}</div>}
      {loading && !summary && <p className="muted">Učitavanje…</p>}

      {summary && (
        <>
          <div className="cards">
            <div className="card" style={{ borderColor: '#1d4e89', background: '#dce4f5' }}>
              <div className="label">Ukupan prihod</div>
              <div className="value">{money(revenueCents)}</div>
            </div>
            <div className="card">
              <div className="label">Broj uplata</div>
              <div className="value">{summary.payments_count}</div>
            </div>
            <div className="card">
              <div className="label">Gotovina</div>
              <div className="value" style={{ color: '#1b8a2f' }}>{money(cashCents)}</div>
            </div>
            <div className="card">
              <div className="label">Kartica</div>
              <div className="value" style={{ color: '#1d4e89' }}>{money(cardCents)}</div>
            </div>
            <div className="card">
              <div className="label">Aktivne sesije sada</div>
              <div className="value">{summary.active_sessions}</div>
            </div>
            <div className="card">
              <div className="label">Aktivne karte sada</div>
              <div className="value">{summary.active_permits}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14, marginBottom: 20 }}>
            {/* Grafikon: Gotovina vs Kartica */}
            <div className="panel" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
              <svg width="140" height="140" viewBox="0 0 140 140" aria-label="Grafikon udjela plaćanja">
                <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="22" />
                {revenueCents > 0 && (
                  <>
                    <circle
                      cx="70" cy="70" r={r} fill="none" stroke="#1b8a2f" strokeWidth="22"
                      strokeDasharray={`${cashLen} ${circ}`}
                      strokeDashoffset={0}
                      transform="rotate(-90 70 70)"
                    />
                    <circle
                      cx="70" cy="70" r={r} fill="none" stroke="#1d4e89" strokeWidth="22"
                      strokeDasharray={`${cardLen} ${circ}`}
                      strokeDashoffset={-cashLen}
                      transform="rotate(-90 70 70)"
                    />
                    {otherCents > 0 && (
                      <circle
                        cx="70" cy="70" r={r} fill="none" stroke="#c9642f" strokeWidth="22"
                        strokeDasharray={`${otherLen} ${circ}`}
                        strokeDashoffset={-(cashLen + cardLen)}
                        transform="rotate(-90 70 70)"
                      />
                    )}
                  </>
                )}
                <text x="70" y="66" textAnchor="middle" fontSize="11" fill="#4b5a78" fontWeight="700">UKUPNO</text>
                <text x="70" y="83" textAnchor="middle" fontSize="13" fill="#162238" fontWeight="800">
                  {revenueCents > 0 ? `${(revenueCents / 100).toFixed(0)} KM` : '0 KM'}
                </text>
              </svg>

              <div style={{ display: 'grid', gap: 8, flex: 1, minWidth: 130 }}>
                <h2 style={{ margin: '0 0 4px' }}>Struktura naplate</h2>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span><strong style={{ color: '#1b8a2f' }}>■</strong> Gotovina ({cashPct}%)</span>
                  <strong>{money(cashCents)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span><strong style={{ color: '#1d4e89' }}>■</strong> Kartica ({cardPct}%)</span>
                  <strong>{money(cardCents)}</strong>
                </div>
                {otherCents > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <span><strong style={{ color: '#c9642f' }}>■</strong> Ostalo ({otherPct}%)</span>
                    <strong>{money(otherCents)}</strong>
                  </div>
                )}
              </div>
            </div>

            {/* Pregled po kanalima */}
            <div className="panel" style={{ margin: 0 }}>
              <h2 style={{ margin: '0 0 12px' }}>Uplate po kanalu (zadnjih 20)</h2>
              {channelStats.items.length === 0 ? (
                <p className="muted" style={{ margin: 0 }}>Nema uplata za izabrani period.</p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {channelStats.items.map(([ch, amt]) => {
                    const pct = channelStats.sum > 0 ? Math.round((amt / channelStats.sum) * 100) : 0;
                    return (
                      <div key={ch}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                          <span>{CHANNEL_LABEL[ch] ?? ch} ({pct}%)</span>
                          <strong>{money(amt)}</strong>
                        </div>
                        <div style={{ height: 10, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: '#1d4e89' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <h2>Posljednje uplate</h2>
      <PaymentsTable rows={recent} loading={loading} />
    </>
  );
}