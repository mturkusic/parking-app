import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useRange } from '../lib/range';
import { CHANNEL_LABEL, FISCAL_LABEL, METHOD_LABEL, STATUS_LABEL, dateTime, download, money, toCsv } from '../lib/format';
import type { PaymentRow } from '../lib/types';
import PaymentsTable from './PaymentsTable';

const PAGE = 50;
const EXPORT_MAX = 5000;

export default function Payments() {
  const { range, ui } = useRange();
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => { setPage(0); }, [range, channel]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(null);
    supabase.rpc('staff_payments', {
      p_from: range.from.toISOString(),
      p_to: range.to.toISOString(),
      p_channel: channel || null,
      p_limit: PAGE,
      p_offset: page * PAGE,
    }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) setError('Ne mogu učitati uplate. Provjeri vezu i pokušaj ponovo.');
      else setRows((data as PaymentRow[]) ?? []);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [range, channel, page]);

  // Zbir po načinu plaćanja za trenutno prikazane redove (kao na desktop izvještaju)
  const totals = useMemo(() => {
    let cash = 0;
    let card = 0;
    let transfer = 0;
    let other = 0;
    let all = 0;

    for (const r of rows) {
      if (r.status !== 'succeeded' && r.status !== 'paid') continue;
      const amt = r.amount_cents ?? 0;
      all += amt;
      const m = (r.method ?? '').toLowerCase();
      if (m === 'cash' || m === 'gotovina') cash += amt;
      else if (m === 'card' || m === 'kartica') card += amt;
      else if (m === 'bank_transfer' || m === 'virman' || m === 'transfer') transfer += amt;
      else other += amt;
    }

    return { cash, card, transfer, other, all };
  }, [rows]);

  async function fetchAllForExport(): Promise<PaymentRow[] | null> {
    setExporting(true);
    setError(null);
    const all: PaymentRow[] = [];
    for (let off = 0; off < EXPORT_MAX; off += 500) {
      const { data, error } = await supabase.rpc('staff_payments', {
        p_from: range.from.toISOString(),
        p_to: range.to.toISOString(),
        p_channel: channel || null,
        p_limit: 500,
        p_offset: off,
      });
      if (error) {
        setError('Izvoz nije uspio. Pokušaj ponovo.');
        setExporting(false);
        return null;
      }
      const batch = (data as PaymentRow[]) ?? [];
      all.push(...batch);
      if (batch.length < 500) break;
    }
    setExporting(false);
    return all;
  }

  async function exportCsv() {
    const all = await fetchAllForExport();
    if (!all) return;
    const head = ['Vrijeme', 'Tablica', 'Šta je plaćeno', 'Kanal', 'Način', 'Iznos', 'Valuta', 'Status', 'Račun', 'Fiskalizacija', 'Kupac'];
    const body = all.map((r) => [
      dateTime(r.created_at),
      r.plate,
      r.description,
      CHANNEL_LABEL[r.channel] ?? r.channel,
      r.method ? METHOD_LABEL[r.method] ?? r.method : '',
      money(r.amount_cents, r.currency).replace(/\s?KM$/, ''),
      r.currency,
      STATUS_LABEL[r.status] ?? r.status,
      r.receipt_number,
      FISCAL_LABEL[r.fiscal_status ?? 'not_fiscalized'] ?? r.fiscal_status,
      r.buyer_email,
    ]);
    download(`uplate-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([head, ...body]));
  }

  async function exportSpinCsv() {
    const all = await fetchAllForExport();
    if (!all) return;
    const head = ['Datum', 'Broj racuna', 'Tablica', 'Opis', 'Kanal', 'Nacin placanja', 'Iznos KM', 'Status', 'Kupac'];
    const body = all
      .filter((r) => r.status === 'succeeded' || r.status === 'paid')
      .map((r) => [
        dateTime(r.created_at),
        r.receipt_number ?? '',
        r.plate ?? '',
        r.description ?? '',
        CHANNEL_LABEL[r.channel] ?? r.channel,
        r.method ? METHOD_LABEL[r.method] ?? r.method : '',
        (r.amount_cents / 100).toFixed(2).replace('.', ','),
        STATUS_LABEL[r.status] ?? r.status,
        r.buyer_email ?? '',
      ]);
    download(`spin-izvoz-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([head, ...body]));
  }

  return (
    <>
      <h1>Novčane transakcije</h1>
      <p className="muted">Sve uplate za izabrani period sa zbirom po načinu plaćanja i izvozom za Excel / SPIN.</p>
      {ui}

      <div className="cards">
        <div className="card">
          <div className="label">Gotovina (ova stranica)</div>
          <div className="value">{money(totals.cash, 'BAM')}</div>
        </div>
        <div className="card">
          <div className="label">Kartica (ova stranica)</div>
          <div className="value">{money(totals.card, 'BAM')}</div>
        </div>
        <div className="card">
          <div className="label">Virman (ova stranica)</div>
          <div className="value">{money(totals.transfer, 'BAM')}</div>
        </div>
        <div className="card" style={{ borderColor: '#1d4e89', background: '#dce4f5' }}>
          <div className="label">Ukupno (ova stranica)</div>
          <div className="value">{money(totals.all, 'BAM')}</div>
        </div>
      </div>

      <div className="toolbar" style={{ marginTop: 0 }}>
        <label className="field">Kanal
          <select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">Svi</option>
            <option value="app">Aplikacija</option>
            <option value="web">Web</option>
            <option value="cashier">Blagajna</option>
          </select>
        </label>
        <button className="btn" onClick={exportCsv} disabled={exporting}>
          {exporting ? 'Izvoz…' : 'Izvezi u Excel (CSV)'}
        </button>
        <button className="btn primary" onClick={exportSpinCsv} disabled={exporting}>
          {exporting ? 'Izvoz…' : 'Izvezi za SPIN (CSV)'}
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      <PaymentsTable rows={rows} loading={loading} />

      <div className="pager">
        <button className="btn small" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>Prethodna</button>
        <span className="muted">Stranica {page + 1}</span>
        <button className="btn small" disabled={rows.length < PAGE || loading} onClick={() => setPage((p) => p + 1)}>Sljedeća</button>
      </div>
    </>
  );
}