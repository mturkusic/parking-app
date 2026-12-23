import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { CHANNEL_LABEL, dateTime, money } from '../lib/format';

type PermitRow = {
  id: string; plate: string; type_name: string; valid_from: string; valid_to: string; status: string;
  sold_channel: string; price_cents: number; currency: string; holder_label: string | null;
  buyer_email: string | null; created_at: string;
};
const PAGE = 50;

export default function Permits({ canCancel }: { canCancel: boolean }) {
  const [plate, setPlate] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<PermitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => { setPage(0); }, [q, status]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.rpc('staff_permits', {
      p_plate: q || null, p_status: status || null, p_limit: PAGE, p_offset: page * PAGE,
    });
    if (e) setError(errorText(e, 'Ne mogu učitati karte.')); else setRows((data as PermitRow[]) ?? []);
    setLoading(false);
  }, [q, status, page]);
  useEffect(() => { load(); }, [load]);

  async function cancel(r: PermitRow) {
    const reason = window.prompt(`Poništiti kartu ${r.plate} (${r.type_name})?\nUpiši razlog:`);
    if (reason === null) return;
    if (!reason.trim()) { setError('Razlog je obavezan.'); return; }
    setError(null);
    const { error: e } = await supabase.rpc('admin_cancel_permit', { p_permit_id: r.id, p_reason: reason.trim() });
    if (e) { setError(errorText(e)); return; }
    setNotice(`Karta ${r.plate} je poništena, a uplata označena kao vraćena. Povrat novca i fiskalni storno rade se zasebno.`);
    load();
  }

  return (
    <>
      <h1>Karte</h1>
      <p className="muted">Sve prodate dnevne, mjesečne i godišnje karte.</p>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setQ(plate); }}>
        <label className="field">Tablica (početak)
          <input value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="npr. A12" />
        </label>
        <label className="field">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Svi</option><option value="active">Aktivne</option><option value="cancelled">Poništene</option>
          </select>
        </label>
        <button className="btn" type="submit">Traži</button>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}
      {!loading && rows.length === 0 ? <div className="empty tablewrap">Nema karata za ovaj upit.</div> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Tablica</th><th>Karta</th><th>Vrijedi od</th><th>Vrijedi do</th><th>Status</th><th>Kanal</th><th className="num">Cijena</th><th>Vlasnik</th>{rows.some((r) => r.buyer_email) && <th>Kupac</th>}{canCancel && <th></th>}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const expired = r.status === 'active' && new Date(r.valid_to) < new Date();
                return (
                  <tr key={r.id}>
                    <td><strong>{r.plate}</strong></td><td>{r.type_name}</td>
                    <td>{dateTime(r.valid_from)}</td><td>{dateTime(r.valid_to)}</td>
                    <td><span className={`badge${r.status === 'cancelled' ? ' bad' : expired ? ' warn' : ''}`}>{r.status === 'cancelled' ? 'Poništena' : expired ? 'Istekla' : 'Važi'}</span></td>
                    <td>{CHANNEL_LABEL[r.sold_channel] ?? r.sold_channel}</td>
                    <td className="num">{money(r.price_cents, r.currency)}</td>
                    <td>{r.holder_label ?? '—'}</td>
                    {rows.some((x) => x.buyer_email) && <td>{r.buyer_email ?? '—'}</td>}
                    {canCancel && <td>{r.status === 'active' && <button className="btn small" onClick={() => cancel(r)}>Poništi</button>}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="pager">
        <button className="btn small" disabled={page === 0 || loading} onClick={() => setPage((p) => p - 1)}>Prethodna</button>
        <span className="muted">Stranica {page + 1}</span>
        <button className="btn small" disabled={rows.length < PAGE || loading} onClick={() => setPage((p) => p + 1)}>Sljedeća</button>
      </div>
    </>
  );
}
