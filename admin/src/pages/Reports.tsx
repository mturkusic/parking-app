import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { CHANNEL_LABEL, METHOD_LABEL, dateTime, download, money, toCsv } from '../lib/format';
import { VIOLATION_STATUS, type ViolationRow } from '../lib/violation';
import type { PaymentRow, SummaryRow } from '../lib/types';

type ReportType = 'detailed' | 'payments' | 'violations' | 'shifts';

type PaymentExt = PaymentRow & {
  cashier_email?: string | null;
  inspector_email?: string | null;
  user_email?: string | null;
  description?: string | null;
  kind?: string | null;
};

type ShiftRow = {
  id: string;
  cashier_email: string | null;
  opened_at: string;
  closed_at: string | null;
  opening_cash_cents: number;
  expected_cash_cents: number | null;
  counted_cash_cents: number | null;
  difference_cents: number | null;
  note: string | null;
};

type ViolationFull = ViolationRow & {
  inspector_email: string | null;
  paid_at: string | null;
  cancel_reason: string | null;
};

type TotalsBucket = {
  cash: number;
  card: number;
  virman: number;
  total: number;
};

const REPORT_OPTIONS: { id: ReportType; label: string; desc: string }[] = [
  { id: 'detailed', label: 'Detaljan izvještaj (zbirni + uplate)', desc: 'Ukupni prihod, zbirovi po korisniku i lista uplata za period.' },
  { id: 'payments', label: 'Novčane transakcije', desc: 'Pregled svih naplata po korisniku, datumu i načinu plaćanja.' },
  { id: 'violations', label: 'Prekršajni nalozi', desc: 'Izdati, plaćeni i poništeni nalozi za izabrani period.' },
  { id: 'shifts', label: 'Blagajničke smjene', desc: 'Otvorene i zatvorene smjene sa razlikama gotovine.' },
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function monthStartStr() {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

function formatDateBs(isoDate: string) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}.${m}.${y}.`;
}

function getPaymentUser(p: PaymentExt): string {
  return (
    p.cashier_email ||
    p.user_email ||
    p.inspector_email ||
    (p.channel === 'app' ? 'Aplikacija (Online)' : p.channel === 'web' ? 'Web (Online)' : 'Blagajna')
  );
}

function getMethodKey(method: string | null | undefined): 'cash' | 'card' | 'virman' {
  const m = (method ?? '').toLowerCase();
  if (m === 'cash' || m === 'gotovina') return 'cash';
  if (m === 'transfer' || m === 'virman' || m === 'bank') return 'virman';
  return 'card';
}

function getPaymentDesc(p: PaymentExt): string {
  const parts: string[] = [];
  if (p.receipt_number) parts.push(p.receipt_number);
  if (p.plate) parts.push(p.plate);
  if (p.description) parts.push(p.description);
  return parts.length > 0 ? parts.join(' / ') : '—';
}

function getPaymentType(p: PaymentExt): string {
  if (p.kind === 'violation') return 'Prekršajni nalog';
  if (p.kind === 'permit') return 'Dugoročna karta';
  if (p.kind === 'session') return 'Parking sesija';
  return CHANNEL_LABEL[p.channel] ?? p.channel;
}

export default function Reports() {
  const [reportType, setReportType] = useState<ReportType>('detailed');
  const [fromDate, setFromDate] = useState(monthStartStr());
  const [toDate, setToDate] = useState(todayStr());

  const [summary, setSummary] = useState<SummaryRow | null>(null);
  const [payments, setPayments] = useState<PaymentExt[]>([]);
  const [violations, setViolations] = useState<ViolationFull[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string>(new Date().toISOString());

  async function loadReport() {
    if (!fromDate || !toDate) {
      setError('Izaberi početni i krajnji datum.');
      return;
    }
    setLoading(true);
    setError(null);

    const fromIso = new Date(`${fromDate}T00:00:00`).toISOString();
    const toIso = new Date(`${toDate}T23:59:59.999`).toISOString();

    if (reportType === 'detailed' || reportType === 'payments') {
      const [sRes, pRes] = await Promise.all([
        supabase.rpc('staff_summary', { p_from: fromIso, p_to: toIso }),
        supabase.rpc('staff_payments', { p_from: fromIso, p_to: toIso, p_limit: 500, p_offset: 0 }),
      ]);
      if (sRes.error || pRes.error) {
        setError(errorText(sRes.error ?? pRes.error, 'Ne mogu učitati podatke za izvještaj.'));
      } else {
        setSummary((sRes.data as SummaryRow[])[0] ?? null);
        setPayments((pRes.data as PaymentExt[]) ?? []);
      }
    } else if (reportType === 'violations') {
      const { data, error: e } = await supabase.rpc('staff_violations', {
        p_from: fromIso,
        p_to: toIso,
        p_status: null,
        p_limit: 500,
        p_offset: 0,
      });
      if (e) setError(errorText(e, 'Ne mogu učitati prekršajne naloge.'));
      else setViolations((data as ViolationFull[]) ?? []);
    } else if (reportType === 'shifts') {
      const { data, error: e } = await supabase.rpc('staff_shifts', {
        p_from: fromIso,
        p_to: toIso,
      });
      if (e) setError(errorText(e, 'Ne mogu učitati smjene.'));
      else setShifts((data as ShiftRow[]) ?? []);
    }

    setGeneratedAt(new Date().toISOString());
    setLoading(false);
  }

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportType]);

  const activeOption = REPORT_OPTIONS.find((o) => o.id === reportType)!;

  // Grupisani zbirovi po korisniku (blagajniku) + ukupno za sve korisnike
  const paymentTotals = useMemo(() => {
    const byUser: Record<string, TotalsBucket> = {};
    const grand: TotalsBucket = { cash: 0, card: 0, virman: 0, total: 0 };

    for (const p of payments) {
      if (p.status !== 'succeeded' && p.status !== 'paid') continue;
      const user = getPaymentUser(p);
      if (!byUser[user]) {
        byUser[user] = { cash: 0, card: 0, virman: 0, total: 0 };
      }
      const amt = Number(p.amount_cents ?? 0);
      const mKey = getMethodKey(p.method);
      byUser[user][mKey] += amt;
      byUser[user].total += amt;

      grand[mKey] += amt;
      grand.total += amt;
    }

    const users = Object.entries(byUser).sort((a, b) => a[0].localeCompare(b[0]));
    return { users, grand };
  }, [payments]);

  const vStats = useMemo(() => {
    let issued = 0, paid = 0, cancelled = 0, paidSum = 0, issuedSum = 0;
    for (const v of violations) {
      if (v.status === 'issued') { issued++; issuedSum += v.amount_cents; }
      else if (v.status === 'paid') { paid++; paidSum += v.amount_cents; }
      else if (v.status === 'cancelled') cancelled++;
    }
    return { total: violations.length, issued, paid, cancelled, paidSum, issuedSum };
  }, [violations]);

  const sStats = useMemo(() => {
    let expected = 0, counted = 0, diff = 0;
    for (const s of shifts) {
      if (s.expected_cash_cents !== null) expected += s.expected_cash_cents;
      if (s.counted_cash_cents !== null) counted += s.counted_cash_cents;
      if (s.difference_cents !== null) diff += s.difference_cents;
    }
    return { total: shifts.length, expected, counted, diff };
  }, [shifts]);

  function exportCsv() {
    if (reportType === 'detailed' || reportType === 'payments') {
      const head = ['Korisnik (blagajnik)', 'Datum naplate', 'Iznos naplate KM', 'Vrsta', 'Broj naloga/opis', 'Tip'];
      const body = payments.map((p) => [
        getPaymentUser(p),
        dateTime(p.created_at),
        (p.amount_cents / 100).toFixed(2).replace('.', ','),
        p.method ? (METHOD_LABEL[p.method] ?? p.method) : '—',
        getPaymentDesc(p),
        getPaymentType(p),
      ]);
      download(`izvjestaj-uplate-${fromDate}_${toDate}.csv`, toCsv([head, ...body]));
    } else if (reportType === 'violations') {
      const head = ['Broj', 'Izdat', 'Tablica', 'Zona', 'Prekršaj', 'Iznos KM', 'Status'];
      const body = violations.map((v) => [
        v.number,
        dateTime(v.issued_at),
        v.plate,
        v.zone_code,
        v.type_name,
        (v.amount_cents / 100).toFixed(2).replace('.', ','),
        VIOLATION_STATUS[v.status] ?? v.status,
      ]);
      download(`izvjestaj-nalozi-${fromDate}_${toDate}.csv`, toCsv([head, ...body]));
    } else {
      const head = ['Blagajnik', 'Otvorena', 'Zatvorena', 'Početni KM', 'Očekivano KM', 'Izbrojano KM', 'Razlika KM'];
      const body = shifts.map((s) => [
        s.cashier_email ?? '',
        dateTime(s.opened_at),
        s.closed_at ? dateTime(s.closed_at) : 'Otvorena',
        (s.opening_cash_cents / 100).toFixed(2).replace('.', ','),
        s.expected_cash_cents === null ? '' : (s.expected_cash_cents / 100).toFixed(2).replace('.', ','),
        s.counted_cash_cents === null ? '' : (s.counted_cash_cents / 100).toFixed(2).replace('.', ','),
        s.difference_cents === null ? '' : (s.difference_cents / 100).toFixed(2).replace('.', ','),
      ]);
      download(`izvjestaj-smjene-${fromDate}_${toDate}.csv`, toCsv([head, ...body]));
    }
  }

  return (
    <>
      <style>{`
        .reports-grid {
          display: grid;
          grid-template-columns: 300px minmax(0, 1fr);
          gap: 18px;
          align-items: start;
        }
        .a4-desk {
          background: #e2e8f0;
          padding: 16px;
          border-radius: 8px;
          overflow-x: auto;
        }
        .a4-paper {
          background: #fff;
          color: #0f172a;
          width: 100%;
          max-width: 210mm;
          min-height: 297mm;
          margin: 0 auto;
          padding: 14mm 12mm;
          box-shadow: 0 8px 30px rgba(15, 23, 42, 0.16);
          box-sizing: border-box;
          font-size: 11.5px;
          line-height: 1.35;
          overflow: hidden;
        }
        .a4-header {
          border-bottom: 2px solid #0f172a;
          padding-bottom: 8px;
          margin-bottom: 12px;
          display: flex;
          justify-content: space-between;
          gap: 10px;
          align-items: flex-end;
        }
        .a4-title {
          font-size: 15.5px;
          font-weight: 800;
          margin: 10px 0 3px;
          text-align: center;
          text-transform: uppercase;
        }
        .a4-sub {
          text-align: center;
          font-size: 11.5px;
          color: #334155;
          margin: 0 0 14px;
        }
        .a4-kpi {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          margin-bottom: 14px;
        }
        .a4-kpi-box {
          border: 1px solid #cbd5e1;
          border-radius: 4px;
          padding: 7px 9px;
          background: #f8fafc;
        }
        .a4-kpi-box .k-lbl { font-size: 9.5px; color: #475569; text-transform: uppercase; font-weight: 700; }
        .a4-kpi-box .k-val { font-size: 13px; font-weight: 800; margin-top: 2px; color: #0f172a; }
        .a4-table {
          width: 100%;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 10.5px;
        }
        .a4-table th, .a4-table td {
          border: 1px solid #cbd5e1;
          padding: 4px 5px;
          text-align: left;
          vertical-align: top;
          word-break: break-word;
          overflow-wrap: anywhere;
        }
        .a4-table th {
          background: #f1f5f9;
          font-weight: 700;
          font-size: 10px;
        }
        .a4-table .num {
          text-align: right;
          white-space: nowrap;
        }
        .a4-totals-wrap {
          margin-top: 16px;
          display: grid;
          gap: 10px;
          page-break-inside: avoid;
        }
        .a4-total-box {
          border: 1px solid #94a3b8;
          border-radius: 4px;
          padding: 8px 10px;
          background: #f8fafc;
        }
        .a4-total-box.grand {
          border: 2px solid #0f172a;
          background: #e2e8f0;
        }
        .a4-total-title {
          font-weight: 800;
          font-size: 11px;
          margin-bottom: 5px;
          text-transform: uppercase;
        }
        .a4-total-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 8px;
          font-size: 11px;
        }
        .a4-total-item span {
          display: block;
          font-size: 9.5px;
          color: #475569;
        }
        .a4-total-item strong {
          font-size: 12px;
        }
        .a4-footer {
          margin-top: 28px;
          padding-top: 8px;
          border-top: 1px solid #94a3b8;
          text-align: center;
          font-weight: 700;
          font-size: 11px;
          color: #0f172a;
        }
        @media (max-width: 1024px) {
          .reports-grid { grid-template-columns: 1fr; }
          .a4-paper { padding: 12px; min-height: auto; }
          .a4-kpi, .a4-total-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media print {
          body * { visibility: hidden; }
          .a4-paper, .a4-paper * { visibility: visible; }
          .a4-desk { background: none; padding: 0; }
          .a4-paper {
            position: fixed;
            left: 0;
            top: 0;
            width: 100%;
            max-width: none;
            min-height: auto;
            box-shadow: none;
            padding: 10mm;
            margin: 0;
          }
        }
      `}</style>

      <h1>Izvještaji</h1>
      <p className="muted">Izaberi vrstu izvještaja i period, pa pregledaj ili odštampaj na A4 papiru.</p>

      {error && <div className="error" role="alert">{error}</div>}

      <div className="reports-grid">
        {/* LIJEVA STRANA: Izbor izvještaja i parametri */}
        <div className="panel" style={{ margin: 0, display: 'grid', gap: 14 }}>
          <div>
            <h2 style={{ margin: '0 0 8px' }}>Izbor izvještaja</h2>
            <div style={{ display: 'grid', gap: 6 }}>
              {REPORT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReportType(opt.id)}
                  className="btn"
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    background: reportType === opt.id ? '#dce4f5' : '#fff',
                    borderColor: reportType === opt.id ? '#1d4e89' : '#cbd5e1',
                    color: '#0f172a',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.label}</div>
                  <div style={{ fontSize: 11.5, color: '#475569', marginTop: 2 }}>{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, display: 'grid', gap: 10 }}>
            <h2 style={{ margin: 0 }}>Parametri perioda</h2>
            <label className="field">Od datuma
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label className="field">Do datuma
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>

            <button className="btn primary" type="button" onClick={loadReport} disabled={loading}>
              {loading ? 'Generisanje…' : 'Prikaži izvještaj'}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button className="btn" type="button" onClick={() => window.print()}>
                Štampaj A4
              </button>
              <button className="btn" type="button" onClick={exportCsv}>
                Izvezi CSV
              </button>
            </div>
          </div>
        </div>

        {/* DESNA STRANA: A4 pregled papira */}
        <div className="a4-desk">
          <div className="a4-paper">
            <div className="a4-header">
              <div>
                <div style={{ fontWeight: 800, fontSize: 13 }}>JKP Saobraćaj i komunikacije doo Tuzla</div>
                <div style={{ fontSize: 10.5, color: '#475569' }}>Služba naplate i kontrole parkinga</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: 10, color: '#475569' }}>
                <div>Datum ispisa: {dateTime(generatedAt)}</div>
                <div>Format: A4</div>
              </div>
            </div>

            <div className="a4-title">
              Detaljan izvještaj za period od {formatDateBs(fromDate)} do {formatDateBs(toDate)}
            </div>
            <div className="a4-sub">{activeOption.label}</div>

            {(reportType === 'detailed' || reportType === 'payments') && (
              <>
                {summary && (
                  <div className="a4-kpi">
                    <div className="a4-kpi-box">
                      <div className="k-lbl">Ukupan prihod</div>
                      <div className="k-val">{money(Number(summary.revenue_cents))}</div>
                    </div>
                    <div className="a4-kpi-box">
                      <div className="k-lbl">Broj uplata</div>
                      <div className="k-val">{summary.payments_count}</div>
                    </div>
                    <div className="a4-kpi-box">
                      <div className="k-lbl">Gotovina</div>
                      <div className="k-val">{money(paymentTotals.grand.cash)}</div>
                    </div>
                    <div className="a4-kpi-box">
                      <div className="k-lbl">Kartica</div>
                      <div className="k-val">{money(paymentTotals.grand.card)}</div>
                    </div>
                  </div>
                )}

                <table className="a4-table">
                  <colgroup>
                    <col style={{ width: '21%' }} />
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '13%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '16%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Korisnik (blagajnik)</th>
                      <th>Datum naplate</th>
                      <th className="num">Iznos naplate</th>
                      <th>Vrsta</th>
                      <th>Broj naloga/opis</th>
                      <th>Tip</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', color: '#64748b' }}>Nema uplata u izabranom periodu.</td></tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id}>
                          <td>{getPaymentUser(p)}</td>
                          <td>{dateTime(p.created_at)}</td>
                          <td className="num"><strong>{money(p.amount_cents, p.currency)}</strong></td>
                          <td>{p.method ? (METHOD_LABEL[p.method] ?? p.method) : '—'}</td>
                          <td>{getPaymentDesc(p)}</td>
                          <td>{getPaymentType(p)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {/* ZBIROVI PO KORISNIKU I UKUPNO ZA SVE KORISNIKE */}
                <div className="a4-totals-wrap">
                  {paymentTotals.users.map(([user, t]) => (
                    <div className="a4-total-box" key={user}>
                      <div className="a4-total-title">Ukupno za korisnika: {user}</div>
                      <div className="a4-total-grid">
                        <div className="a4-total-item"><span>Gotovina</span><strong>{money(t.cash)}</strong></div>
                        <div className="a4-total-item"><span>Kartica</span><strong>{money(t.card)}</strong></div>
                        <div className="a4-total-item"><span>Virman</span><strong>{money(t.virman)}</strong></div>
                        <div className="a4-total-item"><span>UKUPNO</span><strong>{money(t.total)}</strong></div>
                      </div>
                    </div>
                  ))}

                  <div className="a4-total-box grand">
                    <div className="a4-total-title">Ukupno za sve korisnike</div>
                    <div className="a4-total-grid">
                      <div className="a4-total-item"><span>Gotovina</span><strong>{money(paymentTotals.grand.cash)}</strong></div>
                      <div className="a4-total-item"><span>Kartica</span><strong>{money(paymentTotals.grand.card)}</strong></div>
                      <div className="a4-total-item"><span>Virman</span><strong>{money(paymentTotals.grand.virman)}</strong></div>
                      <div className="a4-total-item"><span>UKUPNO</span><strong>{money(paymentTotals.grand.total)}</strong></div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {reportType === 'violations' && (
              <>
                <div className="a4-kpi">
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Ukupno naloga</div>
                    <div className="k-val">{vStats.total}</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Izdati (neplaćeni)</div>
                    <div className="k-val">{vStats.issued} ({money(vStats.issuedSum)})</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Plaćeni</div>
                    <div className="k-val">{vStats.paid} ({money(vStats.paidSum)})</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Poništeni</div>
                    <div className="k-val">{vStats.cancelled}</div>
                  </div>
                </div>

                <table className="a4-table">
                  <colgroup>
                    <col style={{ width: '16%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '9%' }} />
                    <col style={{ width: '23%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '13%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Broj</th>
                      <th>Izdat</th>
                      <th>Tablica</th>
                      <th>Zona</th>
                      <th>Prekršaj</th>
                      <th>Status</th>
                      <th className="num">Iznos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {violations.length === 0 ? (
                      <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>Nema naloga u izabranom periodu.</td></tr>
                    ) : (
                      violations.map((v) => (
                        <tr key={v.id}>
                          <td><strong>{v.number}</strong></td>
                          <td>{dateTime(v.issued_at)}</td>
                          <td>{v.plate}</td>
                          <td>{v.zone_code}</td>
                          <td>{v.type_name}</td>
                          <td>{VIOLATION_STATUS[v.status] ?? v.status}</td>
                          <td className="num">{money(v.amount_cents, v.currency)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            )}

            {reportType === 'shifts' && (
              <>
                <div className="a4-kpi">
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Broj smjena</div>
                    <div className="k-val">{sStats.total}</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Očekivano</div>
                    <div className="k-val">{money(sStats.expected)}</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Izbrojano</div>
                    <div className="k-val">{money(sStats.counted)}</div>
                  </div>
                  <div className="a4-kpi-box">
                    <div className="k-lbl">Ukupna razlika</div>
                    <div className="k-val">{money(sStats.diff)}</div>
                  </div>
                </div>

                <table className="a4-table">
                  <colgroup>
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '12%' }} />
                  </colgroup>
                  <thead>
                    <tr>
                      <th>Blagajnik</th>
                      <th>Otvorena</th>
                      <th>Zatvorena</th>
                      <th className="num">Početni</th>
                      <th className="num">Očekivano</th>
                      <th className="num">Izbrojano</th>
                      <th className="num">Razlika</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shifts.length === 0 ? (
                      <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>Nema smjena u izabranom periodu.</td></tr>
                    ) : (
                      shifts.map((s) => (
                        <tr key={s.id}>
                          <td>{s.cashier_email ?? '—'}</td>
                          <td>{dateTime(s.opened_at)}</td>
                          <td>{s.closed_at ? dateTime(s.closed_at) : 'Otvorena'}</td>
                          <td className="num">{money(s.opening_cash_cents)}</td>
                          <td className="num">{s.expected_cash_cents === null ? '—' : money(s.expected_cash_cents)}</td>
                          <td className="num">{s.counted_cash_cents === null ? '—' : money(s.counted_cash_cents)}</td>
                          <td className="num">{s.difference_cents === null ? '—' : money(s.difference_cents)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            )}

            <div className="a4-footer">
              JKP Saobraćaj i komunikacije doo Tuzla
            </div>
          </div>
        </div>
      </div>
    </>
  );
}