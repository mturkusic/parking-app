import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { CHANNEL_LABEL, dateTime, money } from '../lib/format';

type PermitRow = {
  id: string;
  plate: string;
  type_name: string;
  valid_from: string;
  valid_to: string;
  status: string;
  sold_channel: string;
  price_cents: number;
  currency: string;
  holder_label: string | null;
  buyer_email: string | null;
  phone?: string | null;
  note?: string | null;
  created_at: string;
};

type PermitType = {
  id: string;
  name: string;
  kind: string;
  period_unit: string;
  period_count: number;
  city: string;
  price_cents: number;
  currency: string;
  active: boolean;
  valid_days?: number[];
  valid_from_hour?: number;
  valid_to_hour?: number;
};

type ZoneOpt = { id: string; code: string; name: string };

const PAGE = 50;
const DAYS = [
  { n: 1, label: 'PON' },
  { n: 2, label: 'UTO' },
  { n: 3, label: 'SRI' },
  { n: 4, label: 'ČET' },
  { n: 5, label: 'PET' },
  { n: 6, label: 'SUB' },
  { n: 7, label: 'NED' },
];

export default function Permits({ canCancel }: { canCancel: boolean }) {
  const [plate, setPlate] = useState('');
  const [status, setStatus] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<PermitRow[]>([]);
  const [types, setTypes] = useState<PermitType[]>([]);
  const [zones, setZones] = useState<ZoneOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [q, setQ] = useState('');

  // Modal za novu kategoriju dugoročne karte
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catPeriod, setCatPeriod] = useState<'day' | 'month' | 'year'>('year');
  const [catQty, setCatQty] = useState(1);
  const [catDays, setCatDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [catFromH, setCatFromH] = useState(0);
  const [catToH, setCatToH] = useState(24);
  const [catPrice, setCatPrice] = useState('0');
  const [catZones, setCatZones] = useState<string[]>([]);
  const [savingCat, setSavingCat] = useState(false);

  // Modal za izmjenu karte
  const [editRow, setEditRow] = useState<PermitRow | null>(null);
  const [editPlate, setEditPlate] = useState('');
  const [editHolder, setEditHolder] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal za produženje karte
  const [extRow, setExtRow] = useState<PermitRow | null>(null);
  const [extDate, setExtDate] = useState('');
  const [savingExt, setSavingExt] = useState(false);

  useEffect(() => { setPage(0); }, [q, status, typeFilter]);

  const loadMeta = useCallback(async () => {
    const [pt, z] = await Promise.all([
      supabase
        .from('permit_types')
        .select('id, name, kind, period_unit, period_count, city, price_cents, currency, active, valid_days, valid_from_hour, valid_to_hour')
        .order('name'),
      supabase.from('zones').select('id, code, name').eq('active', true).order('code'),
    ]);
    if (pt.data) setTypes(pt.data as PermitType[]);
    if (z.data) setZones(z.data as ZoneOpt[]);
  }, []);

  useEffect(() => { loadMeta(); }, [loadMeta]);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    const { data, error: e } = await supabase.rpc('staff_permits', {
      p_plate: q || null,
      p_status: status || null,
      p_limit: PAGE,
      p_offset: page * PAGE,
    });
    if (e) {
      setError(errorText(e, 'Ne mogu učitati karte.'));
    } else {
      let list = (data as PermitRow[]) ?? [];
      if (typeFilter) {
        list = list.filter((r) => r.type_name === typeFilter);
      }
      setRows(list);
    }
    setLoading(false);
  }, [q, status, page, typeFilter]);

  useEffect(() => { load(); }, [load]);

  function openEdit(r: PermitRow) {
    setEditRow(r);
    setEditPlate(r.plate);
    setEditHolder(r.holder_label ?? '');
    setEditPhone(r.phone ?? '');
    setEditNote(r.note ?? '');
    setError(null);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editRow || !editPlate.trim()) return;
    setSavingEdit(true);
    setError(null);
    const { error: err } = await supabase.rpc('admin_update_permit', {
      p_permit_id: editRow.id,
      p_plate: editPlate.trim(),
      p_holder_label: editHolder.trim() || null,
      p_phone: editPhone.trim() || null,
      p_note: editNote.trim() || null,
    });
    setSavingEdit(false);
    if (err) { setError(errorText(err, 'Ne mogu sačuvati izmjene.')); return; }
    setEditRow(null);
    setNotice('Karta je uspješno izmijenjena.');
    load();
  }

  function openExtend(r: PermitRow) {
    setExtRow(r);
    const base = new Date(r.valid_to) > new Date() ? new Date(r.valid_to) : new Date();
    const next = new Date(base);
    next.setMonth(next.getMonth() + 1);
    setExtDate(next.toISOString().slice(0, 16));
    setError(null);
  }

  function addQuick(months: number) {
    if (!extRow) return;
    const base = new Date(extRow.valid_to) > new Date() ? new Date(extRow.valid_to) : new Date();
    const next = new Date(base);
    next.setMonth(next.getMonth() + months);
    setExtDate(next.toISOString().slice(0, 16));
  }

  async function saveExtend(e: React.FormEvent) {
    e.preventDefault();
    if (!extRow || !extDate) return;
    setSavingExt(true);
    setError(null);
    const { error: err } = await supabase.rpc('admin_extend_permit', {
      p_permit_id: extRow.id,
      p_new_valid_to: new Date(extDate).toISOString(),
    });
    setSavingExt(false);
    if (err) { setError(errorText(err, 'Ne mogu produžiti kartu.')); return; }
    setExtRow(null);
    setNotice('Važenje karte je uspješno produženo.');
    load();
  }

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

  function toggleDay(n: number) {
    setCatDays((prev) => (prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort()));
  }

  function toggleZone(id: string) {
    setCatZones((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) { setError('Naziv usluge je obavezan.'); return; }
    const priceCents = Math.round(Number(catPrice.replace(',', '.')) * 100);
    if (!Number.isFinite(priceCents) || priceCents < 0) {
      setError('Unesi ispravnu cijenu u KM.');
      return;
    }

    const kind =
      catPeriod === 'year' ? 'yearly' :
      catPeriod === 'month' ? 'monthly' :
      'daily';

    setSavingCat(true);
    setError(null);
    const { data: inserted, error: err } = await supabase
      .from('permit_types')
      .insert({
        name: catName.trim(),
        kind,
        period_unit: catPeriod,
        period_count: Math.max(1, Number(catQty)),
        city: 'Tuzla',
        zone_id: catZones.length === 1 ? catZones[0] : null,
        price_cents: priceCents,
        currency: 'BAM',
        sold_online: true,
        sold_at_counter: true,
        active: true,
        valid_days: catDays,
        valid_from_hour: catFromH,
        valid_to_hour: catToH,
      })
      .select('id')
      .single();

    if (err || !inserted) {
      setError(errorText(err, 'Ne mogu sačuvati kategoriju.'));
      setSavingCat(false);
      return;
    }

    if (catZones.length > 0) {
      await supabase.from('permit_type_zones').insert(
        catZones.map((zone_id) => ({ permit_type_id: inserted.id, zone_id })),
      );
    }

    setSavingCat(false);
    setCatOpen(false);
    setCatName('');
    setCatPrice('0');
    setCatZones([]);
    setNotice('Nova kategorija dugoročne karte je dodana.');
    loadMeta();
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1>Dugoročne karte</h1>
          <p className="muted">Upravljanje stalnim kartama po zonama i blokovima.</p>
        </div>
        {canCancel && (
          <button className="btn primary" type="button" onClick={() => setCatOpen(true)}>
            + Nova kategorija
          </button>
        )}
      </div>

      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); setQ(plate); }}>
        <label className="field">Kategorija
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">Sve karte</option>
            {types.map((t) => (
              <option key={t.id} value={t.name}>{t.name}</option>
            ))}
          </select>
        </label>
        <label className="field">Tablica (početak)
          <input value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="npr. A34" />
        </label>
        <label className="field">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Svi</option>
            <option value="active">Aktivne</option>
            <option value="cancelled">Poništene</option>
          </select>
        </label>
        <button className="btn" type="submit">Traži</button>
      </form>

      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      {!loading && rows.length === 0 ? (
        <div className="empty tablewrap">Nema karata za ovaj upit.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Korisnik</th>
                <th>Registarske oznake</th>
                <th>Važi od</th>
                <th>Važi do</th>
                <th>Tip karte</th>
                <th>Status</th>
                <th>Kanal</th>
                <th className="num">Cijena</th>
                <th>Telefon</th>
                <th>Napomena</th>
                {canCancel && <th>Akcije</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expired = r.status === 'active' && new Date(r.valid_to) < new Date();
                return (
                  <tr key={r.id}>
                    <td>{r.holder_label ?? r.buyer_email ?? '—'}</td>
                    <td><strong>{r.plate}</strong></td>
                    <td>{dateTime(r.valid_from)}</td>
                    <td>{dateTime(r.valid_to)}</td>
                    <td>{r.type_name}</td>
                    <td>
                      <span className={`badge${r.status === 'cancelled' ? ' bad' : expired ? ' warn' : ''}`}>
                        {r.status === 'cancelled' ? 'Poništena' : expired ? 'Istekla' : 'Važi'}
                      </span>
                    </td>
                    <td>{CHANNEL_LABEL[r.sold_channel] ?? r.sold_channel}</td>
                    <td className="num">{money(r.price_cents, r.currency)}</td>
                    <td>{r.phone ?? '—'}</td>
                    <td>{r.note ?? '—'}</td>
                    {canCancel && (
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button className="btn small" type="button" onClick={() => openEdit(r)}>Izmjena</button>
                        {r.status === 'active' && (
                          <>
                            <button className="btn small primary" type="button" onClick={() => openExtend(r)}>Produži</button>
                            <button className="btn small danger" type="button" onClick={() => cancel(r)}>Izbriši</button>
                          </>
                        )}
                      </td>
                    )}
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

      {editRow && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
          }}
        >
          <form
            onSubmit={saveEdit}
            style={{
              background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 440,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)', display: 'grid', gap: 12,
            }}
          >
            <h2 style={{ margin: 0 }}>Izmjena karte ({editRow.type_name})</h2>
            <label className="field">Registarske oznake
              <input value={editPlate} onChange={(e) => setEditPlate(e.target.value)} required />
            </label>
            <label className="field">Korisnik / Vlasnik
              <input value={editHolder} onChange={(e) => setEditHolder(e.target.value)} />
            </label>
            <label className="field">Broj telefona
              <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} />
            </label>
            <label className="field">Napomena / Broj predmeta
              <input value={editNote} onChange={(e) => setEditNote(e.target.value)} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button className="btn small" type="button" onClick={() => setEditRow(null)}>Odustani</button>
              <button className="btn primary" type="submit" disabled={savingEdit}>{savingEdit ? 'Čuvam…' : 'Sačuvaj'}</button>
            </div>
          </form>
        </div>
      )}

      {extRow && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
          }}
        >
          <form
            onSubmit={saveExtend}
            style={{
              background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 420,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)', display: 'grid', gap: 12,
            }}
          >
            <h2 style={{ margin: 0 }}>Produženje karte: {extRow.plate}</h2>
            <div className="muted" style={{ fontSize: 13 }}>
              Trenutno važi do: <strong>{dateTime(extRow.valid_to)}</strong>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn small" type="button" onClick={() => addQuick(1)}>+1 mjesec</button>
              <button className="btn small" type="button" onClick={() => addQuick(3)}>+3 mjeseca</button>
              <button className="btn small" type="button" onClick={() => addQuick(6)}>+6 mjeseci</button>
              <button className="btn small" type="button" onClick={() => addQuick(12)}>+1 godina</button>
            </div>
            <label className="field">Novi datum važenja do
              <input type="datetime-local" value={extDate} onChange={(e) => setExtDate(e.target.value)} required />
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button className="btn small" type="button" onClick={() => setExtRow(null)}>Odustani</button>
              <button className="btn primary" type="submit" disabled={savingExt}>{savingExt ? 'Produžujem…' : 'Potvrdi produženje'}</button>
            </div>
          </form>
        </div>
      )}

      {catOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
          }}
        >
          <form
            onSubmit={saveCategory}
            style={{
              background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 520,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)', display: 'grid', gap: 12,
            }}
          >
            <h2 style={{ margin: 0 }}>Unos nove kategorije dugoročne karte</h2>

            <label className="field">Naziv usluge
              <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="npr. BLOK 7 - GODIŠNJA" required />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">Period važenja
                <select value={catPeriod} onChange={(e) => setCatPeriod(e.target.value as 'day' | 'month' | 'year')}>
                  <option value="day">Dan</option>
                  <option value="month">Mjesec</option>
                  <option value="year">Godina</option>
                </select>
              </label>
              <label className="field">Količina važenja
                <input type="number" min={1} value={catQty} onChange={(e) => setCatQty(Number(e.target.value))} />
              </label>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Važi za dane (PON – NED)</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {DAYS.map((d) => {
                  const on = catDays.includes(d.n);
                  return (
                    <button
                      key={d.n}
                      type="button"
                      className={`btn small${on ? '' : ' ghost'}`}
                      onClick={() => toggleDay(d.n)}
                      style={on ? undefined : { opacity: 0.5 }}
                    >
                      {d.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="field">Važi od sata (0–24)
                <input type="number" min={0} max={24} value={catFromH} onChange={(e) => setCatFromH(Number(e.target.value))} />
              </label>
              <label className="field">Važi do sata (0–24)
                <input type="number" min={0} max={24} value={catToH} onChange={(e) => setCatToH(Number(e.target.value))} />
              </label>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Pripadnost geo zonama / blokovima</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {zones.map((z) => {
                  const on = catZones.includes(z.id);
                  return (
                    <label key={z.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                      <input type="checkbox" checked={on} onChange={() => toggleZone(z.id)} />
                      {z.code} · {z.name}
                    </label>
                  );
                })}
              </div>
            </div>

            <label className="field">Preporučena cijena (KM)
              <input value={catPrice} onChange={(e) => setCatPrice(e.target.value)} placeholder="npr. 100.00" />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button className="btn small" type="button" onClick={() => setCatOpen(false)}>Odustani</button>
              <button className="btn primary" type="submit" disabled={savingCat}>{savingCat ? 'Čuvam…' : 'Potvrdi unos'}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}