import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { ROLE_LABEL, dateTime } from '../lib/format';

type StaffRow = { id: string; email: string; role: string; created_at: string };
type Found = { id: string; email: string; role: string };
const ROLES = ['user', 'inspector', 'cashier', 'finance', 'admin'];

export default function Staff({ userId }: { userId: string }) {
  const [list, setList] = useState<StaffRow[]>([]);
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [role, setRole] = useState('cashier');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_list_staff');
    if (e) setError(errorText(e, 'Ne mogu učitati osoblje.')); else setList((data as StaffRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function search(e: React.FormEvent) {
    e.preventDefault(); setError(null); setNotice(null); setFound(null);
    const { data, error: er } = await supabase.rpc('admin_find_user', { p_email: email });
    if (er) { setError(errorText(er)); return; }
    const row = (data as Found[])[0];
    if (!row) { setError('Nalog s tim e-mailom ne postoji. Osoba se prvo mora registrovati.'); return; }
    setFound(row); setRole(row.role === 'user' ? 'cashier' : row.role);
  }

  async function apply() {
    if (!found) return;
    if (!window.confirm(`Postaviti ulogu „${ROLE_LABEL[role]}" za ${found.email}?`)) return;
    setBusy(true); setError(null);
    const { error: er } = await supabase.rpc('admin_set_role', { p_user_id: found.id, p_role: role });
    setBusy(false);
    if (er) { setError(errorText(er)); return; }
    setNotice(`Uloga za ${found.email} je postavljena: ${ROLE_LABEL[role]}.`);
    setFound(null); setEmail(''); load();
  }

  return (
    <>
      <h1>Osoblje</h1>
      <p className="muted">Osoba se prvo registruje u aplikaciji, pa joj ovdje dodijeliš ulogu. Uloga „Vozač" skida pristup osoblja.</p>
      <form className="panel" onSubmit={search}>
        <h2>Pronađi nalog</h2>
        <div className="formgrid">
          <label className="field">E-mail
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button className="btn" type="submit">Traži</button>
        </div>
        {found && (
          <div className="formgrid" style={{ marginTop: 14 }}>
            <div><strong>{found.email}</strong><div className="hint">Sada: {ROLE_LABEL[found.role] ?? found.role}</div></div>
            <label className="field">Nova uloga
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </label>
            <button className="btn primary" type="button" onClick={apply} disabled={busy}>{busy ? 'Spremanje…' : 'Postavi ulogu'}</button>
          </div>
        )}
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}
      <h2>Trenutno osoblje</h2>
      <div className="tablewrap">
        <table>
          <thead><tr><th>E-mail</th><th>Uloga</th><th>Nalog napravljen</th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}><td>{s.email}{s.id === userId ? ' (ti)' : ''}</td><td><span className="badge">{ROLE_LABEL[s.role] ?? s.role}</span></td><td>{dateTime(s.created_at)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
