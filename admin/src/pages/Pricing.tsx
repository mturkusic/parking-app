import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { centsToInput, money, parseMoney } from '../lib/format';

type TabKey = 'zones' | 'lots' | 'tariffs' | 'permits' | 'violations';

type Zone = {
  id: string;
  city: string;
  code: string;
  name: string;
  color: string | null;
  center_lat: number | null;
  center_lng: number | null;
  radius_m: number | null;
  active: boolean;
};

type ParkingLot = {
  id: string;
  zone_id: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  radius_m: number | null;
  capacity: number | null;
  active: boolean;
};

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
  const [tab, setTab] = useState<TabKey>('zones');
  const [zones, setZones] = useState<Zone[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [types, setTypes] = useState<PType[]>([]);
  const [vtypes, setVtypes] = useState<VType[]>([]);
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [z, t, p, v, l] = await Promise.all([
      supabase.from('zones').select('id, city, code, name, color, center_lat, center_lng, radius_m, active').order('code'),
      supabase.from('tariffs').select('id, zone_id, name, duration_minutes, price_cents, active').order('duration_minutes'),
      supabase.from('permit_types').select('id, name, kind, period_unit, period_count, city, price_cents, sold_online, sold_at_counter, active').order('name'),
      supabase.from('violation_types').select('id, name, amount_cents, active').order('name'),
      supabase.from('parking_lots').select('id, zone_id, name, address, lat, lng, radius_m, capacity, active').order('name'),
    ]);
    if (z.error || t.error || p.error || v.error || l.error) setError('Ne mogu učitati cjenovnik.');
    setZones((z.data as Zone[]) ?? []);
    setTariffs((t.data as Tariff[]) ?? []);
    setTypes((p.data as PType[]) ?? []);
    setVtypes((v.data as VType[]) ?? []);
    setLots((l.data as ParkingLot[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const done = (msg: string) => { setError(null); setNotice(msg); load(); };
  const fail = (e: { message?: string }) => { setNotice(null); setError(errorText(e)); };

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'zones', label: 'Zone', count: zones.length },
    { key: 'lots', label: 'Parkirališta', count: lots.length },
    { key: 'tariffs', label: 'Tarife', count: tariffs.length },
    { key: 'permits', label: 'Vrste karata', count: types.length },
    { key: 'violations', label: 'Vrste prekršaja', count: vtypes.length },
  ];

  return (
    <>
      <h1>Zone i cjenovnik</h1>
      <p className="muted">
        Izmjena cijena važi samo za nove kupovine. Postojeće sesije i karte ostaju kako su plaćene.
        Svaka izmjena ostaje u evidenciji radnji.
      </p>

      {/* Navigacija po tabovima */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '14px 0 18px', borderBottom: '1px solid #cbd5e1', paddingBottom: 10 }}>
        {tabs.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              className={`btn ${active ? 'primary' : ''}`}
              onClick={() => { setTab(t.key); setError(null); setNotice(null); }}
              style={!active ? { background: '#fff', color: '#0f172a', borderColor: '#cbd5e1' } : undefined}
            >
              {t.label} <span style={{ opacity: 0.85, fontWeight: 400 }}>({t.count})</span>
            </button>
          );
        })}
      </div>

      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      {tab === 'zones' && (
        <>
          <h2>Zone</h2>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Oznaka</th><th>Grad</th><th>Naziv</th><th>Boja</th><th>GPS Lat</th><th>GPS Lng</th><th>Radijus (m)</th><th>Aktivna</th><th></th></tr>
              </thead>
              <tbody>
                {zones.length === 0 ? (
                  <tr><td colSpan={9} className="muted">Još nema zona. Dodaj prvu ispod.</td></tr>
                ) : (
                  zones.map((z) => <ZoneRow key={z.id} z={z} onDone={done} onFail={fail} />)
                )}
              </tbody>
            </table>
          </div>
          <NewZone defaultCity={zones[0]?.city ?? 'Tuzla'} onDone={done} onFail={fail} />
        </>
      )}

      {tab === 'lots' && (
        <>
          <h2>Parkirališta (lokacije vezane za zonu)</h2>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Zona</th><th>Naziv</th><th>Adresa</th><th>GPS Lat</th><th>GPS Lng</th><th>Radijus (m)</th><th>Mjesta</th><th>Aktivno</th><th></th></tr>
              </thead>
              <tbody>
                {lots.length === 0 ? (
                  <tr><td colSpan={9} className="muted">Još nema parkirališta. Dodaj prvo ispod.</td></tr>
                ) : (
                  lots.map((l) => <LotRow key={l.id} lot={l} zones={zones} onDone={done} onFail={fail} />)
                )}
              </tbody>
            </table>
          </div>
          <NewLot zones={zones} onDone={done} onFail={fail} />
        </>
      )}

      {tab === 'tariffs' && (
        <>
          <h2>Tarife za satno i dnevno parkiranje</h2>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Zona</th><th>Naziv</th><th>Trajanje (min)</th><th>Cijena (KM)</th><th>Aktivna</th><th></th></tr>
              </thead>
              <tbody>
                {tariffs.length === 0 ? (
                  <tr><td colSpan={6} className="muted">Još nema tarifa. Dodaj prvu ispod.</td></tr>
                ) : (
                  tariffs.map((t) => <TariffRow key={t.id} t={t} zone={zones.find((z) => z.id === t.zone_id)} onDone={done} onFail={fail} />)
                )}
              </tbody>
            </table>
          </div>
          <NewTariff zones={zones} onDone={done} onFail={fail} />
        </>
      )}

      {tab === 'permits' && (
        <>
          <h2>Vrste karata (mjesečne, dvomjesečne, godišnje, stanarske)</h2>
          <p className="hint">Naziv koji upišeš ovdje prikazuje se i na blagajni i na zvaničnim A4 izvještajima.</p>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Naziv</th><th>Trajanje</th><th>Cijena (KM)</th><th>Online</th><th>Blagajna</th><th>Aktivna</th><th></th></tr>
              </thead>
              <tbody>
                {types.length === 0 ? (
                  <tr><td colSpan={7} className="muted">Još nema vrsta karata. Dodaj prvu ispod.</td></tr>
                ) : (
                  types.map((p) => <TypeRow key={p.id} p={p} onDone={done} onFail={fail} />)
                )}
              </tbody>
            </table>
          </div>
          <NewType city={zones[0]?.city ?? 'Tuzla'} onDone={done} onFail={fail} />
        </>
      )}

      {tab === 'violations' && (
        <>
          <h2>Vrste prekršaja i iznosi kazni</h2>
          <p className="hint">Iznose unosi i potvrđuje naručilac prema važećoj odluci. Iznos se pri izdavanju naloga prepisuje u nalog, pa kasnija izmjena ne mijenja već izdate naloge.</p>
          <div className="tablewrap">
            <table>
              <thead>
                <tr><th>Naziv</th><th>Iznos (KM)</th><th>Aktivna</th><th></th></tr>
              </thead>
              <tbody>
                {vtypes.length === 0 ? (
                  <tr><td colSpan={4} className="muted">Još nema vrsta prekršaja. Dodaj prvu ispod.</td></tr>
                ) : (
                  vtypes.map((x) => <VTypeRow key={x.id} v={x} onDone={done} onFail={fail} />)
                )}
              </tbody>
            </table>
          </div>
          <NewVType onDone={done} onFail={fail} />
        </>
      )}
    </>
  );
}

type RowProps = { onDone: (m: string) => void; onFail: (e: { message?: string }) => void };

function parseNum(v: string): number | null {
  const s = v.trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function ZoneRow({ z, onDone, onFail }: { z: Zone } & RowProps) {
  const [code, setCode] = useState(z.code);
  const [city, setCity] = useState(z.city);
  const [name, setName] = useState(z.name);
  const [color, setColor] = useState(z.color ?? '#2563eb');
  const [lat, setLat] = useState(z.center_lat != null ? String(z.center_lat) : '');
  const [lng, setLng] = useState(z.center_lng != null ? String(z.center_lng) : '');
  const [radius, setRadius] = useState(z.radius_m != null ? String(z.radius_m) : '500');
  const [active, setActive] = useState(z.active);

  const pLat = parseNum(lat);
  const pLng = parseNum(lng);
  const pRad = parseNum(radius);

  const dirty =
    code !== z.code ||
    city !== z.city ||
    name !== z.name ||
    color !== (z.color ?? '#2563eb') ||
    pLat !== z.center_lat ||
    pLng !== z.center_lng ||
    pRad !== z.radius_m ||
    active !== z.active;

  async function save() {
    if (!code.trim() || !city.trim() || !name.trim()) return;
    const { error } = await supabase.from('zones').update({
      city: city.trim(),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      color,
      center_lat: pLat,
      center_lng: pLng,
      radius_m: pRad != null ? Math.round(pRad) : null,
      active,
    }).eq('id', z.id);
    if (error) onFail(error); else onDone(`Zona ${code.trim().toUpperCase()} je sačuvana.`);
  }

  async function remove() {
    if (!window.confirm(`Obrisati zonu ${z.code} (${z.name})?`)) return;
    const { error } = await supabase.from('zones').delete().eq('id', z.id);
    if (error) onFail(error); else onDone(`Zona ${z.code} je obrisana.`);
  }

  return (
    <tr>
      <td><input value={code} maxLength={5} style={{ minWidth: 60, textTransform: 'uppercase', fontWeight: 700 }} onChange={(e) => setCode(e.target.value)} aria-label={`Oznaka zone ${z.code}`} /></td>
      <td><input value={city} maxLength={60} style={{ minWidth: 80 }} onChange={(e) => setCity(e.target.value)} aria-label={`Grad zone ${z.code}`} /></td>
      <td><input value={name} maxLength={80} style={{ minWidth: 120 }} onChange={(e) => setName(e.target.value)} aria-label={`Naziv zone ${z.code}`} /></td>
      <td><input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label={`Boja zone ${z.code}`} /></td>
      <td><input value={lat} inputMode="decimal" placeholder="44.5384" style={{ width: 95 }} onChange={(e) => setLat(e.target.value)} aria-label={`GPS lat ${z.code}`} /></td>
      <td><input value={lng} inputMode="decimal" placeholder="18.6752" style={{ width: 95 }} onChange={(e) => setLng(e.target.value)} aria-label={`GPS lng ${z.code}`} /></td>
      <td><input value={radius} inputMode="numeric" placeholder="500" style={{ width: 70 }} onChange={(e) => setRadius(e.target.value)} aria-label={`Radijus ${z.code}`} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label={`Zona ${z.code} aktivna`} /></td>
      <td style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" disabled={!dirty} onClick={save}>Sačuvaj</button>
        <button className="btn small" onClick={remove} title="Obriši zonu">Obriši</button>
      </td>
    </tr>
  );
}

function NewZone({ defaultCity, onDone, onFail }: { defaultCity: string } & RowProps) {
  const [code, setCode] = useState('');
  const [city, setCity] = useState(defaultCity);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#2563eb');
  const [lat, setLat] = useState('44.5384');
  const [lng, setLng] = useState('18.6752');
  const [radius, setRadius] = useState('500');

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || !city.trim() || !name.trim()) { onFail({ message: 'Unesi oznaku, grad i naziv zone.' }); return; }
    const { error } = await supabase.from('zones').insert({
      city: city.trim(),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      color,
      center_lat: parseNum(lat),
      center_lng: parseNum(lng),
      radius_m: parseNum(radius) != null ? Math.round(parseNum(radius)!) : null,
      active: true,
    });
    if (error) onFail(error);
    else {
      onDone(`Zona ${code.trim().toUpperCase()} je dodana.`);
      setCode(''); setName('');
    }
  }

  return (
    <form className="panel" onSubmit={add}>
      <h2>Nova zona</h2>
      <div className="formgrid">
        <label className="field">Oznaka<input value={code} maxLength={5} placeholder="npr. 3" onChange={(e) => setCode(e.target.value)} /></label>
        <label className="field">Grad<input value={city} maxLength={60} onChange={(e) => setCity(e.target.value)} /></label>
        <label className="field">Naziv<input value={name} maxLength={80} placeholder="npr. Zelena zona" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Boja<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>
        <label className="field">GPS Lat<input value={lat} inputMode="decimal" onChange={(e) => setLat(e.target.value)} /></label>
        <label className="field">GPS Lng<input value={lng} inputMode="decimal" onChange={(e) => setLng(e.target.value)} /></label>
        <label className="field">Radijus (m)<input value={radius} inputMode="numeric" onChange={(e) => setRadius(e.target.value)} /></label>
        <button className="btn" type="submit">Dodaj zonu</button>
      </div>
      <p className="hint">GPS koordinate i radijus služe da mobilna aplikacija automatski prepozna zonu u kojoj se vozač nalazi.</p>
    </form>
  );
}

function TariffRow({ t, zone, onDone, onFail }: { t: Tariff; zone?: Zone } & RowProps) {
  const [name, setName] = useState(t.name);
  const [price, setPrice] = useState(centsToInput(t.price_cents));
  const [active, setActive] = useState(t.active);
  const cents = parseMoney(price);
  const dirty = name !== t.name || cents !== t.price_cents || active !== t.active;
  async function save() {
    if (cents === null || !name.trim()) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('tariffs').update({ name: name.trim(), price_cents: cents, active }).eq('id', t.id);
    if (error) onFail(error); else onDone(`Tarifa „${name.trim()}" je sačuvana: ${money(cents)}.`);
  }
  async function remove() {
    if (!window.confirm(`Obrisati tarifu „${t.name}"?`)) return;
    const { error } = await supabase.from('tariffs').delete().eq('id', t.id);
    if (error) onFail(error); else onDone(`Tarifa „${t.name}" je obrisana.`);
  }
  return (
    <tr>
      <td>{zone ? `${zone.code} · ${zone.name}` : '—'}</td>
      <td><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="Naziv tarife" /></td>
      <td>{t.duration_minutes}</td>
      <td><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Cijena u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Tarifa aktivna" /></td>
      <td style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button>
        <button className="btn small" onClick={remove} title="Obriši tarifu">Obriši</button>
      </td>
    </tr>
  );
}

function NewTariff({ zones, onDone, onFail }: { zones: Zone[] } & RowProps) {
  const [zoneId, setZoneId] = useState('');
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [price, setPrice] = useState('');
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
  const [name, setName] = useState(p.name);
  const [price, setPrice] = useState(centsToInput(p.price_cents));
  const [online, setOnline] = useState(p.sold_online);
  const [counter, setCounter] = useState(p.sold_at_counter);
  const [active, setActive] = useState(p.active);
  const cents = parseMoney(price);
  const dirty = name !== p.name || cents !== p.price_cents || online !== p.sold_online || counter !== p.sold_at_counter || active !== p.active;
  async function save() {
    if (cents === null || !name.trim()) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('permit_types').update({ name: name.trim(), price_cents: cents, sold_online: online, sold_at_counter: counter, active }).eq('id', p.id);
    if (error) onFail(error); else onDone(`Vrsta karte „${name.trim()}" je sačuvana: ${money(cents)}.`);
  }
  async function remove() {
    if (!window.confirm(`Obrisati vrstu karte „${p.name}"?`)) return;
    const { error } = await supabase.from('permit_types').delete().eq('id', p.id);
    if (error) onFail(error); else onDone(`Vrsta karte „${p.name}" je obrisana.`);
  }
  return (
    <tr>
      <td><input value={name} maxLength={80} style={{ minWidth: 160, fontWeight: 600 }} onChange={(e) => setName(e.target.value)} aria-label="Naziv vrste karte" /></td>
      <td>{p.period_count} {UNIT_LABEL[p.period_unit] ?? p.period_unit}</td>
      <td><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Cijena u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} aria-label="Prodaje se online" /></td>
      <td><input type="checkbox" checked={counter} onChange={(e) => setCounter(e.target.checked)} aria-label="Prodaje se na blagajni" /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Vrsta aktivna" /></td>
      <td style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button>
        <button className="btn small" onClick={remove} title="Obriši vrstu karte">Obriši</button>
      </td>
    </tr>
  );
}

function NewType({ city, onDone, onFail }: { city: string } & RowProps) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('monthly');
  const [count, setCount] = useState('1');
  const [price, setPrice] = useState('');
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
        <label className="field">Naziv<input value={name} placeholder="npr. Dvomjesečna karta" onChange={(e) => setName(e.target.value)} /></label>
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
  const [name, setName] = useState(v.name);
  const [amount, setAmount] = useState(centsToInput(v.amount_cents));
  const [active, setActive] = useState(v.active);
  const cents = parseMoney(amount);
  const dirty = name !== v.name || cents !== v.amount_cents || active !== v.active;
  async function save() {
    if (cents === null || !name.trim()) { onFail({ message: 'check constraint' }); return; }
    const { error } = await supabase.from('violation_types').update({ name: name.trim(), amount_cents: cents, active }).eq('id', v.id);
    if (error) onFail(error); else onDone(`Prekršaj „${name.trim()}" je sačuvan: ${money(cents)}.`);
  }
  async function remove() {
    if (!window.confirm(`Obrisati vrstu prekršaja „${v.name}"?`)) return;
    const { error } = await supabase.from('violation_types').delete().eq('id', v.id);
    if (error) onFail(error); else onDone(`Prekršaj „${v.name}" je obrisan.`);
  }
  return (
    <tr>
      <td><input value={name} maxLength={120} style={{ minWidth: 200, fontWeight: 600 }} onChange={(e) => setName(e.target.value)} aria-label="Naziv prekršaja" /></td>
      <td><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Iznos u KM" style={cents === null ? { borderColor: 'var(--danger)' } : undefined} /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Vrsta prekršaja aktivna" /></td>
      <td style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" disabled={!dirty || cents === null} onClick={save}>Sačuvaj</button>
        <button className="btn small" onClick={remove} title="Obriši prekršaj">Obriši</button>
      </td>
    </tr>
  );
}

function NewVType({ onDone, onFail }: RowProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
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

function LotRow({ lot, zones, onDone, onFail }: { lot: ParkingLot; zones: Zone[] } & RowProps) {
  const [zoneId, setZoneId] = useState(lot.zone_id);
  const [name, setName] = useState(lot.name);
  const [address, setAddress] = useState(lot.address ?? '');
  const [lat, setLat] = useState(lot.lat != null ? String(lot.lat) : '');
  const [lng, setLng] = useState(lot.lng != null ? String(lot.lng) : '');
  const [radius, setRadius] = useState(lot.radius_m != null ? String(lot.radius_m) : '120');
  const [capacity, setCapacity] = useState(lot.capacity != null ? String(lot.capacity) : '');
  const [active, setActive] = useState(lot.active);

  const pLat = parseNum(lat);
  const pLng = parseNum(lng);
  const pRad = parseNum(radius);
  const pCap = parseNum(capacity);

  const dirty =
    zoneId !== lot.zone_id ||
    name !== lot.name ||
    address !== (lot.address ?? '') ||
    pLat !== lot.lat ||
    pLng !== lot.lng ||
    pRad !== lot.radius_m ||
    pCap !== lot.capacity ||
    active !== lot.active;

  async function save() {
    if (!name.trim() || !zoneId) return;
    const { error } = await supabase.from('parking_lots').update({
      zone_id: zoneId,
      name: name.trim(),
      address: address.trim() || null,
      lat: pLat,
      lng: pLng,
      radius_m: pRad != null ? Math.round(pRad) : null,
      capacity: pCap != null ? Math.round(pCap) : null,
      active,
    }).eq('id', lot.id);
    if (error) onFail(error); else onDone(`Parkiralište „${name.trim()}" je sačuvano.`);
  }

  async function remove() {
    if (!window.confirm(`Obrisati parkiralište „${lot.name}"?`)) return;
    const { error } = await supabase.from('parking_lots').delete().eq('id', lot.id);
    if (error) onFail(error); else onDone(`Parkiralište „${lot.name}" je obrisano.`);
  }

  return (
    <tr>
      <td>
        <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} aria-label="Zona parkirališta">
          {zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}
        </select>
      </td>
      <td><input value={name} maxLength={80} style={{ minWidth: 130 }} onChange={(e) => setName(e.target.value)} aria-label="Naziv parkirališta" /></td>
      <td><input value={address} maxLength={120} style={{ minWidth: 130 }} onChange={(e) => setAddress(e.target.value)} aria-label="Adresa parkirališta" /></td>
      <td><input value={lat} inputMode="decimal" placeholder="44.5384" style={{ width: 95 }} onChange={(e) => setLat(e.target.value)} aria-label="GPS lat" /></td>
      <td><input value={lng} inputMode="decimal" placeholder="18.6752" style={{ width: 95 }} onChange={(e) => setLng(e.target.value)} aria-label="GPS lng" /></td>
      <td><input value={radius} inputMode="numeric" placeholder="120" style={{ width: 70 }} onChange={(e) => setRadius(e.target.value)} aria-label="Radijus u metrima" /></td>
      <td><input value={capacity} inputMode="numeric" placeholder="—" style={{ width: 65 }} onChange={(e) => setCapacity(e.target.value)} aria-label="Broj mjesta" /></td>
      <td><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} aria-label="Parkiralište aktivno" /></td>
      <td style={{ display: 'flex', gap: 6 }}>
        <button className="btn small" disabled={!dirty} onClick={save}>Sačuvaj</button>
        <button className="btn small" onClick={remove} title="Obriši parkiralište">Obriši</button>
      </td>
    </tr>
  );
}

function NewLot({ zones, onDone, onFail }: { zones: Zone[] } & RowProps) {
  const [zoneId, setZoneId] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('44.5384');
  const [lng, setLng] = useState('18.6752');
  const [radius, setRadius] = useState('120');
  const [capacity, setCapacity] = useState('');

  useEffect(() => { if (!zoneId && zones.length) setZoneId(zones[0].id); }, [zones, zoneId]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !zoneId) { onFail({ message: 'Odaberi zonu i unesi naziv parkirališta.' }); return; }
    const pLat = parseNum(lat);
    const pLng = parseNum(lng);
    const pRad = parseNum(radius);
    const pCap = parseNum(capacity);
    const { error } = await supabase.from('parking_lots').insert({
      zone_id: zoneId,
      name: name.trim(),
      address: address.trim() || null,
      lat: pLat,
      lng: pLng,
      radius_m: pRad != null ? Math.round(pRad) : 120,
      capacity: pCap != null ? Math.round(pCap) : null,
      active: true,
    });
    if (error) onFail(error);
    else {
      onDone(`Parkiralište „${name.trim()}" je dodano.`);
      setName(''); setAddress(''); setCapacity('');
    }
  }

  return (
    <form className="panel" onSubmit={add}>
      <h2>Novo parkiralište</h2>
      <div className="formgrid">
        <label className="field">Zona
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {zones.map((z) => <option key={z.id} value={z.id}>{z.code} · {z.name}</option>)}
          </select>
        </label>
        <label className="field">Naziv<input value={name} maxLength={80} placeholder="npr. Trg slobode" onChange={(e) => setName(e.target.value)} /></label>
        <label className="field">Adresa<input value={address} maxLength={120} placeholder="npr. Turalibegova bb" onChange={(e) => setAddress(e.target.value)} /></label>
        <label className="field">GPS Lat<input value={lat} inputMode="decimal" onChange={(e) => setLat(e.target.value)} /></label>
        <label className="field">GPS Lng<input value={lng} inputMode="decimal" onChange={(e) => setLng(e.target.value)} /></label>
        <label className="field">Radijus (m)<input value={radius} inputMode="numeric" onChange={(e) => setRadius(e.target.value)} /></label>
        <label className="field">Kapacitet (mjesta)<input value={capacity} inputMode="numeric" placeholder="npr. 45" onChange={(e) => setCapacity(e.target.value)} /></label>
        <button className="btn" type="submit">Dodaj parkiralište</button>
      </div>
      <p className="hint">Koordinate lako uzmeš desnim klikom na Google Maps (prva stavka je Lat, Lng).</p>
    </form>
  );
}