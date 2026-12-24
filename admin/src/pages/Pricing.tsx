import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { centsToInput, money, parseMoney } from '../lib/format';

type Zone = { id: string; city: string; code: string; name: string; active: boolean };
type Tariff = { id: string; zone_id: string; name: string; duration_minutes: number; price_cents: number; active: boolean };
type VType = { id: string; name: string; amount_cents: number; active: boolean };
type PType = { id: string; name: string; kind: string; period_unit: string; period_count: number; city: string; price_cents: number; sold_online: boolean; sold_at_counter: boolean; active: boolean };

const KINDS: Record<string, { label: string; unit: string }> = {
  daily: { label: 'Dnevna', unit: 'day' },
  monthly: { label: 'Mjesečna', unit: 'month' },
  yearly: { label: 'Godišnja', unit: 'year' },
};
const UNIT_LABEL: Record<string, string> = { day: 'dan', month: 'mjesec', year: 'godina', minute: 'min' };

export default function Pricing() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [types, setTypes] = useState<PType[]>([]);
  const [vtypes, setVtypes] = useState<VType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [z, t, p, v] = await Promise.all([
      supabase.from('zones').select('id, city, code, name, active').order('code'),
      supabase.from('tariffs').select('id, zone_id, name, duration_minutes, price_cents, active').order('duration_minutes'),
      supabase.from('permit_types').select('id, name, kind, period_unit, period_count, city, price_cents, sold_online, sold_at_counter, active').order('name'),
      supabase.from('violation_types').select('id, name, amount_cents, active').order('name'),
    ]);
    if (z.error || t.error || p.error || v.error) setError('Ne mogu učitati cjenovnik.');
    setZones((z.data as Zone[]) ?? []); setTariffs((t.data as Tariff[]) ?? []); setTypes((p.data as PType[]) ?? []); setVtypes((v.data as VType[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const done = (msg: string) => { setError(null); setNotice(msg); load(); };
  const fail = (e: { message?: string }) => { setNotice(null); setError(errorText(e)); };

  return (
    <>
      <h1>Cjenovnik</h1>
      <p className="muted">Izmjena cijena važi samo za nove kupovine. Postojeće sesije i karte ostaju kako su plaćene. Svaka izmjena ostaje u evidenciji radnji.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      <h2>Zone</h2>
      <div className="tablewrap"><table>
        <thead><tr><th>Oznaka</th><th>Grad</th><th>Naziv</th><th>Aktivna</th><th></th></tr></thead>
        <tbody>{zones.map((z) => <ZoneRow key={z.id} z={z} onDone={done} onFail={fail} />)}</tbody>
      </table></div>
      <p className="hint">Ovdje mijenjaš oznaku, grad, naziv i aktivnost zone. Oblik zone na karti se ne mijenja ovdje. Nova zona ili promjena granica radi se kroz bazu.</p>

      <h2 style={{ marginTop: 28 }}>Tarife za satno parkiranje</h2>
      <div className="tablewrap"><table>
        <thead><tr><th>Zona</th><th>Naziv</th><th>Trajanje (min)</th><th>Cijena (KM)</th><th>Aktivna</th><th></th></tr></thead>
        <tbody>{tariffs.map((t) => <TariffRow key={t.id} t={t} zone={zones.find((z) => z.id === t.zone_id)} onDone={done} onFail={fail} />)}</tbody>
      </table></div>
      <NewTariff zones={zones} onDone={done} onFail={fail} />

      <h2 style={{ marginTop: 28 }}>Vrste karata (dnevne, mjesečne, godišnje)</h2>
      <div className="tablewrap"><table>
        <thead><tr><th>Naziv</th><th>Trajanje</th><th>Cijena (KM)</th><th>Online</th><th>Blagajna</th><th>Aktivna</th><th></th></tr></thead>
        <tbody>{types.map((p) => <TypeRow key={p.id} p={p} onDone={done} onFail={fail} />)}</tbody>
      </table></div>
      <NewType city={zones[0]?.city ?? 'Tuzla'} onDone={done} onFail={fail} />

      <h2 style={{ marginTop: 28 }}>Vrste prekršaja i iznosi kazni</h2>
      <p className="hint">Iznose unosi i potvrđuje naručilac prema važećoj odluci. Sistem ne sadrži unaprijed upisane kazne. Iznos se pri izdavanju naloga prepisuje u nalog, pa kasnija izmjena ne mijenja već izdate naloge.</p>
      <div className="tablewrap"><table>
        <thead><tr><th>Naziv</th><th>Iznos (KM)</th><th>Aktivna</th><th></th></tr></thead>
        <tbody>{vtypes.length === 0 ? <tr><td colSpan={4} className="muted">Još nema vrsta prekršaja. Dodaj prvu ispod.</td></tr> : vtypes.map((x) => <VTypeRow key={x.id} v={x} onDone={done} onFail={fail} />)}</tbody>
      </table></div>
      <NewVType onDone={done} onFail={fail} />
    </>
  );
}

type RowProps = { onDone: (m: string) => void; onFail: (e: { message?: string }) => void };

function ZoneRow({ z, onDone, onFail }: { z: Zone } & RowProps) {
  const [code, setCode] = useState(z.code); const [city, setCity] = useState(z.city);
  const [name, setName] = useState(z.name); const [active, setActive] = useState(z.active);
  const dirty = code !== z.code || city !== z.city || name !== z.name || active !== z.active;
  async function save() {
    if (!code.trim() || !city.trim() || !name.trim()) return;
    const { error } = await supabase.from('zones').update({ city: city.trim(), code: code.trim().toUpperCase(), name: name.trim(), active }).eq('id', z.id);
    if (error) onFail(error); else onDone(`Zona ${code.trim().toUpperCase()} je sačuvana.`);
  }
  return (
    <tr>
      <td><input value={code} maxLength={5} style={{ minWidth: 70, textTransform: 'uppercase', fontWeight: 700 }} onChange={(e) => setCode(e.target.value)} aria-label={`Oznaka zone ${z.code}`} /></td>
      <td><input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} aria-label={`Grad zone ${z.code}`} /></td>
      <td><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label={`Naziv zone ${z.code}`} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label={`Zona ${z.code} aktivna`} /></td>
      <td><button className="btn small" disabled={!dirty} onClick={save}>Sačuvaj</button></td>
    </tr>
  );
}

function TariffRow({ t, zone, onDone, onFail }: { t: Tariff; zone?: Zone } & RowProps) {
  const [name, setName] = useState(t.name); const [price, setPrice] = useState(centsToInput(t.price_cents)); const [active, setActive] = useState(t.active);
  const cents = parseMoney(price);
  const dirty = name !== t.name || cents !== t.price_cents || active !== t.active;
  async function save() {
    if (cents === null || !name.trim()) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('tariffs').update({ name: name.trim(), price_cents: cents, active }).eq('id', t.id);
    if (error) onFail(error); else onDone(`Tarifa „${name.trim()}" je sačuvana: ${money(cents)}.`);
  }
  return (
    <tr><td>{zone ? `${zone.code} · ${zone.name}` : '—'}</td>
      <td><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Naziv tarife" /></td>
      <td>{t.duration_minutes}</td>
      <td><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Cijena u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Tarifa aktivna" /></td>
      <td><button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button></td></tr>
  );
}

function NewTariff({ zones, onDone, onFail }: { zones: Zone[] } & RowProps) {
  const [zoneId, setZoneId] = useState(''); const [name, setName] = useState(''); const [minutes, setMinutes] = useState('60'); const [price, setPrice] = useState('');
  useEffect(() => { if (!zoneId && zones.length) setZoneId(zones[0].id); }, [zones, zoneId]);
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseMoney(price); const mins = parseInt(minutes, 10);
    if (cents === null || !name.trim() || !zoneId || !(mins > 0)) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('tariffs').insert({ zone_id: zoneId, name: name.trim(), duration_minutes: mins, price_cents: cents });
    if (error) onFail(error); else { onDone(`Tarifa „${name.trim()}" je dodana.`); setName(''); setPrice(''); }
  }
  return (
    <form className="panel" onSubmit={add}>
      <h2>Nova tarifa</h2>
      <div className="formgrid">
        <label className="field">Zona<select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>{zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}</select></label>
        <label className="field">Naziv<input value={name} placeholder="npr. 4 sata" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Trajanje (min)<input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label className="field">Cijena (KM)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <button className="btn" type="submit">Dodaj tarifu</button>
      </div>
      <p className="hint">Za istu zonu ne mogu postojati dvije tarife istog trajanja.</p>
    </form>
  );
}

function TypeRow({ p, onDone, onFail }: { p: PType } & RowProps) {
  const [price, setPrice] = useState(centsToInput(p.price_cents));
  const [online, setOnline] = useState(p.sold_online); const [counter, setCounter] = useState(p.sold_at_counter); const [active, setActive] = useState(p.active);
  const cents = parseMoney(price);
  const dirty = cents !== p.price_cents || online !== p.sold_online || counter !== p.sold_at_counter || active !== p.active;
  async function save() {
    if (cents === null) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('permit_types').update({ price_cents: cents, sold_online: online, sold_at_counter: counter, active }).eq('id', p.id);
    if (error) onFail(error); else onDone(`Vrsta karte „${p.name}" je sačuvana: ${money(cents)}.`);
  }
  return (
    <tr><td><strong>{p.name}</strong></td><td>{p.period_count} {UNIT_LABEL[p.period_unit] ?? p.period_unit}</td>
      <td><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Cijena u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} aria-label="Prodaje se online" /></td>
      <td><input type="checkbox" checked={counter} onChange={(e) => setCounter(e.target.checked)} aria-label="Prodaje se na blagajni" /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Vrsta aktivna" /></td>
      <td><button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button></td></tr>
  );
}

function NewType({ city, onDone, onFail }: { city: string } & RowProps) {
  const [name, setName] = useState(''); const [kind, setKind] = useState('monthly'); const [count, setCount] = useState('1'); const [price, setPrice] = useState('');
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseMoney(price); const n = parseInt(count, 10);
    if (cents === null || !name.trim() || !(n > 0)) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('permit_types').insert({ name: name.trim(), kind, period_unit: KINDS[kind].unit, period_count: n, city, price_cents: cents });
    if (error) onFail(error); else { onDone(`Vrsta karte „${name.trim()}" je dodana.`); setName(''); setPrice(''); }
  }
  return (
    <form className="panel" onSubmit={add}>
      <h2>Nova vrsta karte</h2>
      <div className="formgrid">
        <label className="field">Naziv<input value={name} placeholder="npr. Polugodišnja karta" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Tip<select value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
        <label className="field">Koliko ({UNIT_LABEL[KINDS[kind].unit]})<input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
        <label className="field">Cijena (KM)<input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <button className="btn" type="submit">Dodaj vrstu</button>
      </div>
      <p className="hint">Važi za cijeli grad {city}. Nova vrsta se odmah prodaje i online i na blagajni.</p>
    </form>
  );
}

function VTypeRow({ v, onDone, onFail }: { v: VType } & RowProps) {
  const [amount, setAmount] = useState(centsToInput(v.amount_cents)); const [active, setActive] = useState(v.active);
  const cents = parseMoney(amount);
  const dirty = cents !== v.amount_cents || active !== v.active;
  async function save() {
    if (cents === null) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('violation_types').update({ amount_cents: cents, active }).eq('id', v.id);
    if (error) onFail(error); else onDone(`Prekršaj „${v.name}" je sačuvan: ${money(cents)}.`);
  }
  return (
    <tr><td><strong>{v.name}</strong></td>
      <td><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Iznos u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Vrsta prekršaja aktivna" /></td>
      <td><button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button></td></tr>
  );
}

function NewVType({ onDone, onFail }: RowProps) {
  const [name, setName] = useState(''); const [amount, setAmount] = useState('');
  async function add(e: React.FormEvent) {
    e.preventDefault();
    const cents = parseMoney(amount);
    if (cents === null || !name.trim()) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('violation_types').insert({ name: name.trim(), amount_cents: cents });
    if (error) onFail(error); else { onDone(`Prekršaj „${name.trim()}" je dodan.`); setName(''); setAmount(''); }
  }
  return (
    <form className="panel" onSubmit={add}>
      <h2>Nova vrsta prekršaja</h2>
      <div className="formgrid">
        <label className="field">Naziv<input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Iznos (KM)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <button className="btn" type="submit">Dodaj prekršaj</button>
      </div>
    </form>
  );
}
