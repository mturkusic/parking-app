import { CHANNEL_LABEL, FISCAL_LABEL, METHOD_LABEL, STATUS_LABEL, dateTime, money } from '../lib/format';
import type { PaymentRow } from '../lib/types';

export default function PaymentsTable({ rows, loading }: { rows: PaymentRow[]; loading: boolean }) {
  if (!loading && rows.length === 0) return <div className="empty tablewrap">Nema uplata u ovom periodu.</div>;
  const showEmail = rows.some((r) => r.buyer_email !== null);
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>Vrijeme</th><th>Tablica</th><th>Šta je plaćeno</th><th>Kanal</th><th>Način</th>
            <th className="num">Iznos</th><th>Status</th><th>Račun</th><th>Fiskalizacija</th>
            {showEmail && <th>Kupac</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{dateTime(r.created_at)}</td>
              <td><strong>{r.plate ?? '—'}</strong></td>
              <td>{r.description ?? '—'}</td>
              <td>{CHANNEL_LABEL[r.channel] ?? r.channel}</td>
              <td>{r.method ? METHOD_LABEL[r.method] ?? r.method : '—'}</td>
              <td className="num">{money(r.amount_cents, r.currency)}</td>
              <td><span className={`badge${r.status === 'succeeded' ? '' : r.status === 'refunded' ? ' warn' : ' bad'}`}>{STATUS_LABEL[r.status] ?? r.status}</span></td>
              <td>{r.receipt_number ?? '—'}</td>
              <td><span className={`badge${r.fiscal_status === 'fiscalized' ? '' : ' warn'}`}>{FISCAL_LABEL[r.fiscal_status ?? 'not_fiscalized'] ?? r.fiscal_status}</span></td>
              {showEmail && <td>{r.buyer_email ?? '—'}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
