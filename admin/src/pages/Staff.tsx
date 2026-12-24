import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { ROLE_LABEL, dateTime } from '../lib/format';

type StaffRow = {
  id: string;
  email: string;
  role: string;
  created_at: string;
  full_name: string | null;
  username: string | null;
};
type Found = { id: string; email: string; role: string };
type PermRow = { module: string; can_view: boolean; can_edit: boolean; can_delete: boolean };

const ROLES = ['user', 'inspector', 'cashier', 'finance', 'admin'];

const MODULES: { key: string; label: string }[] = [
  { key: 'overview', label: 'Pregled' },
  { key: 'permits', label: 'Dugoročne karte' },
  { key: 'payments', label: 'Novčane transakcije' },
  { key: 'violations', label: 'Prekršajni nalozi' },
  { key: 'counter', label: 'Blagajna' },
  { key: 'inspect', label: 'Kontrola' },
  { key: 'shifts', label: 'Smjene' },
  { key: 'pricing', label: 'Zone i cjenovnik' },
  { key: 'staff', label: 'Osoblje' },
  { key: 'reports', label: 'Izvještaji' },
];

export default function Staff({ userId }: { userId: string }) {
  const [list, setList] = useState<StaffRow[]>([]);
  const [filterText, setFilterText] = useState('');
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [role, setRole] = useState('cashier');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Modal za uređivanje imena, prezimena i korisničkog imena
  const [editUser, setEditUser] = useState<StaffRow | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Modal za dinamička prava pristupa
  const [permUser, setPermUser] = useState<StaffRow | null>(null);
  const [perms, setPerms] = useState<Record<string, { can_view: boolean; can_edit: boolean; can_delete: boolean }>>({});
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('admin_list_staff');
    if (e) setError(errorText(e, 'Ne mogu učitati osoblje.'));
    else setList((data as StaffRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const filteredList = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return list;
    return list.filter((s) => {
      const roleLabel = (ROLE_LABEL[s.role] ?? s.role).toLowerCase();
      return (
        (s.full_name ?? '').toLowerCase().includes(q) ||
        (s.username ?? '').toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [list, filterText]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setFound(null);
    const { data, error: er } = await supabase.rpc('admin_find_user', { p_email: email });
    if (er) { setError(errorText(er)); return; }
    const row = (data as Found[])[0];
    if (!row) { setError('Nalog s tim e-mailom ne postoji. Osoba se prvo mora registrovati.'); return; }
    setFound(row);
    setRole(row.role === 'user' ? 'cashier' : row.role);
  }

  async function apply() {
    if (!found) return;
    if (!window.confirm(`Postaviti ulogu „${ROLE_LABEL[role]}" za ${found.email}?`)) return;
    setBusy(true);
    setError(null);
    const { error: er } = await supabase.rpc('admin_set_role', { p_user_id: found.id, p_role: role });
    setBusy(false);
    if (er) { setError(errorText(er)); return; }
    setNotice(`Uloga za ${found.email} je postavljena: ${ROLE_LABEL[role]}.`);
    setFound(null);
    setEmail('');
    load();
  }

  function openEdit(s: StaffRow) {
    setError(null);
    setEditUser(s);
    setEditFullName(s.full_name ?? '');
    setEditUsername(s.username ?? '');
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    setSavingProfile(true);
    setError(null);
    const { error: err } = await supabase.rpc('admin_update_profile', {
      p_user_id: editUser.id,
      p_full_name: editFullName,
      p_username: editUsername,
    });
    setSavingProfile(false);
    if (err) {
      setError(errorText(err, 'Greška pri čuvanju podataka profila.'));
      return;
    }
    setNotice(`Podaci za ${editUser.email} su uspješno sačuvani.`);
    setEditUser(null);
    load();
  }

  function defaultPermsForRole(r: string) {
    const map: Record<string, { can_view: boolean; can_edit: boolean; can_delete: boolean }> = {};
    for (const m of MODULES) {
      if (r === 'admin') {
        map[m.key] = { can_view: true, can_edit: true, can_delete: true };
      } else if (r === 'finance') {
        map[m.key] = {
          can_view: ['overview', 'permits', 'payments', 'violations', 'shifts', 'reports'].includes(m.key),
          can_edit: false,
          can_delete: false,
        };
      } else if (r === 'cashier') {
        map[m.key] = {
          can_view: m.key === 'counter',
          can_edit: m.key === 'counter',
          can_delete: false,
        };
      } else if (r === 'inspector') {
        map[m.key] = {
          can_view: m.key === 'inspect',
          can_edit: m.key === 'inspect',
          can_delete: false,
        };
      } else {
        map[m.key] = { can_view: false, can_edit: false, can_delete: false };
      }
    }
    return map;
  }

  async function openPerms(s: StaffRow) {
    setPermUser(s);
    setLoadingPerms(true);
    setError(null);
    const base = defaultPermsForRole(s.role);

    const { data } = await supabase
      .from('user_permissions')
      .select('module, can_view, can_edit, can_delete')
      .eq('user_id', s.id);

    if (data && data.length > 0) {
      for (const row of data as PermRow[]) {
        base[row.module] = {
          can_view: row.can_view,
          can_edit: row.can_edit,
          can_delete: row.can_delete,
        };
      }
    }
    setPerms(base);
    setLoadingPerms(false);
  }

  function togglePerm(modKey: string, field: 'can_view' | 'can_edit' | 'can_delete') {
    setPerms((prev) => {
      const cur = prev[modKey] ?? { can_view: false, can_edit: false, can_delete: false };
      const next = { ...cur, [field]: !cur[field] };
      if ((field === 'can_edit' || field === 'can_delete') && next[field]) {
        next.can_view = true;
      }
      if (field === 'can_view' && !next.can_view) {
        next.can_edit = false;
        next.can_delete = false;
      }
      return { ...prev, [modKey]: next };
    });
  }

  async function savePerms(e: React.FormEvent) {
    e.preventDefault();
    if (!permUser) return;
    setSavingPerms(true);
    setError(null);

    for (const m of MODULES) {
      const p = perms[m.key] ?? { can_view: false, can_edit: false, can_delete: false };
      const { error: err } = await supabase.rpc('admin_set_user_permission', {
        p_user_id: permUser.id,
        p_module: m.key,
        p_can_view: p.can_view,
        p_can_edit: p.can_edit,
        p_can_delete: p.can_delete,
      });
      if (err) {
        setError(errorText(err, 'Greška pri čuvanju prava.'));
        setSavingPerms(false);
        return;
      }
    }

    setSavingPerms(false);
    setNotice(`Prava pristupa za ${permUser.email} su uspješno sačuvana u bazi.`);
    setPermUser(null);
  }

  return (
    <>
      <h1>Osoblje i prava pristupa</h1>
      <p className="muted">
        Osoba se prvo registruje u aplikaciji, pa joj ovdje dodijeliš ulogu, upišeš ime i prezime / korisničko ime i prilagodiš prava po modulima.
      </p>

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
            <div>
              <strong>{found.email}</strong>
              <div className="hint">Sada: {ROLE_LABEL[found.role] ?? found.role}</div>
            </div>
            <label className="field">Nova uloga
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </label>
            <button className="btn primary" type="button" onClick={apply} disabled={busy}>
              {busy ? 'Spremanje…' : 'Postavi ulogu'}
            </button>
          </div>
        )}
      </form>

      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 20, marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Trenutno osoblje ({filteredList.length})</h2>
        <input
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Pretraga (ime, e-mail, uloga)…"
          style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #cbd5e1', minWidth: 220 }}
        />
      </div>

      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>Ime i prezime</th>
              <th>Korisničko ime</th>
              <th>E-mail</th>
              <th>Uloga</th>
              <th>Nalog napravljen</th>
              <th>Akcije</th>
            </tr>
          </thead>
          <tbody>
            {filteredList.length === 0 ? (
              <tr><td colSpan={6} className="muted">Nema rezultata za ovu pretragu.</td></tr>
            ) : (
              filteredList.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.full_name || '—'}</strong>{s.id === userId ? ' (ti)' : ''}</td>
                  <td>{s.username ? <code>{s.username}</code> : '—'}</td>
                  <td>{s.email}</td>
                  <td><span className="badge">{ROLE_LABEL[s.role] ?? s.role}</span></td>
                  <td>{dateTime(s.created_at)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn small" type="button" onClick={() => openEdit(s)}>
                        Uredi
                      </button>
                      <button className="btn small" type="button" onClick={() => openPerms(s)}>
                        Prava pristupa
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal za uređivanje imena, prezimena i korisničkog imena */}
      {editUser && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
          }}
        >
          <form
            onSubmit={saveProfile}
            style={{
              background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 420,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)', display: 'grid', gap: 12,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Uredi profil</h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{editUser.email}</div>
            </div>

            <label className="field">Ime i prezime
              <input
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                placeholder="npr. Midhat Turkušić"
              />
            </label>

            <label className="field">Korisničko ime (za prijavu)
              <input
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                placeholder="npr. midhat.t"
              />
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button className="btn small" type="button" onClick={() => setEditUser(null)}>Odustani</button>
              <button className="btn primary" type="submit" disabled={savingProfile}>
                {savingProfile ? 'Čuvam…' : 'Sačuvaj'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal za prava pristupa */}
      {permUser && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50,
          }}
        >
          <form
            onSubmit={savePerms}
            style={{
              background: '#fff', borderRadius: 10, padding: 20, width: '100%', maxWidth: 560,
              boxShadow: '0 20px 50px rgba(0,0,0,0.2)', display: 'grid', gap: 12,
            }}
          >
            <div>
              <h2 style={{ margin: 0 }}>Prava pristupa: {permUser.full_name || permUser.email}</h2>
              <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                Osnovna uloga: <strong>{ROLE_LABEL[permUser.role] ?? permUser.role}</strong>
              </div>
            </div>

            {loadingPerms ? (
              <p className="muted">Učitavanje prava…</p>
            ) : (
              <div className="tablewrap" style={{ margin: 0 }}>
                <table>
                  <thead>
                    <tr>
                      <th>Modul / Tab</th>
                      <th style={{ textAlign: 'center' }}>Vidi</th>
                      <th style={{ textAlign: 'center' }}>Uređuje</th>
                      <th style={{ textAlign: 'center' }}>Briše</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MODULES.map((m) => {
                      const p = perms[m.key] ?? { can_view: false, can_edit: false, can_delete: false };
                      return (
                        <tr key={m.key}>
                          <td><strong>{m.label}</strong></td>
                          <td style={{ textAlign: 'center' }}>
                            <input type="checkbox" checked={p.can_view} onChange={() => togglePerm(m.key, 'can_view')} />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input type="checkbox" checked={p.can_edit} onChange={() => togglePerm(m.key, 'can_edit')} />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input type="checkbox" checked={p.can_delete} onChange={() => togglePerm(m.key, 'can_delete')} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
              <button className="btn small" type="button" onClick={() => setPermUser(null)}>Odustani</button>
              <button className="btn primary" type="submit" disabled={savingPerms || loadingPerms}>
                {savingPerms ? 'Čuvam…' : 'Sačuvaj prava'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}