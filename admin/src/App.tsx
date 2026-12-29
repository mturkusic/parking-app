import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { configured, supabase } from './lib/supabase';
import { ROLE_LABEL } from './lib/format';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Payments from './pages/Payments';
import Counter from './pages/Counter';
import Permits from './pages/Permits';
import Shifts from './pages/Shifts';
import Pricing from './pages/Pricing';
import Staff from './pages/Staff';
import Inspect from './pages/Inspect';
import Violations from './pages/Violations';
import ArcGisMapPage from './pages/ArcGisMapPage';
import { watchTables } from './lib/stackTables';
import Reports from './pages/Reports';

// Stabilna funkcija: kad se <main> pojavi, tabele dobijaju oznake kolona za prikaz na telefonu.
const mainRef = (el: HTMLElement | null) => (el ? watchTables(el) : undefined);

type Tab = 'overview' | 'payments' | 'counter' | 'inspect' | 'permits' | 'violations' | 'shifts' | 'pricing' | 'map' | 'staff' | 'reports';

type Perm = {
  module: string;
  can_view: boolean;
  can_edit: boolean;
  can_delete: boolean;
};

const TABS: { id: Tab; label: string; roles: string[] }[] = [
  { id: 'overview', label: 'Pregled', roles: ['admin', 'finance'] },
  { id: 'permits', label: 'Dugoročne karte', roles: ['admin', 'finance'] },
  { id: 'payments', label: 'Novčane transakcije', roles: ['admin', 'finance'] },
  { id: 'violations', label: 'Prekršajni nalozi', roles: ['admin', 'finance'] },
  { id: 'counter', label: 'Blagajna', roles: ['admin', 'cashier'] },
  { id: 'inspect', label: 'Kontrola', roles: ['admin', 'inspector'] },
  { id: 'shifts', label: 'Smjene', roles: ['admin', 'finance'] },
  { id: 'pricing', label: 'Zone i cjenovnik', roles: ['admin'] },
  { id: 'map', label: 'Mapa zona', roles: ['admin', 'finance', 'cashier', 'inspector'] },
  { id: 'staff', label: 'Osoblje', roles: ['admin'] },
  { id: 'reports', label: 'Izvještaji', roles: ['admin', 'finance'] },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [perms, setPerms] = useState<Record<string, Perm> | null>(null);
  const [ready, setReady] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('overview');

  useEffect(() => {
    if (!configured) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setRole(null);
    setPerms(null);
    setRoleError(null);
    if (!session) return;

    Promise.all([
      supabase.from('profiles').select('role').eq('id', session.user.id).single(),
      supabase.rpc('my_permissions'),
    ]).then(([profRes, permRes]) => {
      if (profRes.error || !profRes.data) {
        setRoleError('Ne mogu pročitati ulogu naloga.');
        return;
      }
      setRole(profRes.data.role as string);

      if (!permRes.error && Array.isArray(permRes.data) && permRes.data.length > 0) {
        const map: Record<string, Perm> = {};
        for (const p of permRes.data as Perm[]) {
          map[p.module] = p;
        }
        setPerms(map);
      } else {
        // Fallback ako RPC nije dostupan
        setPerms({});
      }
    });
  }, [session]);

  if (!configured) {
    return (
      <div className="setup">
        <h1>Nedostaje podešavanje</h1>
        <p>U folderu <code>admin</code> napravi fajl <code>.env</code> (kopiraj <code>.env.example</code>) i upiši
          Supabase Project URL i anon/publishable ključ. Zatim ponovo pokreni <code>npm run dev</code>.</p>
      </div>
    );
  }
  if (!ready) return <div className="page muted">Učitavanje…</div>;
  if (!session) return <Login />;

  const hasDynamicPerms = perms !== null && Object.keys(perms).length > 0;
  const tabs = role
    ? hasDynamicPerms
      ? TABS.filter((t) => t.id === 'map' || perms[t.id]?.can_view)
      : TABS.filter((t) => t.roles.includes(role))
    : [];

  const allowed = tabs.length > 0;
  const current: Tab | null = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id ?? null;

  const canManagePermits = role === 'admin' || Boolean(perms?.permits?.can_edit || perms?.permits?.can_delete);
  const canManageViolations = role === 'admin' || Boolean(perms?.violations?.can_edit || perms?.violations?.can_delete);

  return (
    <div className="shell">
      <div className="banner">Probni način: plaćanja su simulirana, a fiskalizacija još nije povezana.</div>
      <div className="layout">
        <aside className="sidebar" aria-label="Bočni izbornik">
          <div className="sidebar-brand">
            <img
              className="brand-logo"
              src="/logo-light.png"
              alt="JKP Saobraćaj i komunikacije-Tuzla"
              width={220}
              height={76}
            />
            <span className="brand-sub">Upravljačka ploča</span>
          </div>
          {allowed && (
            <nav className="nav" aria-label="Glavna navigacija">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  aria-current={current === t.id ? 'page' : undefined}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          )}
          <div className="sidebar-foot">
            <button className="btn small logout-btn" onClick={() => supabase.auth.signOut()}>
              Odjava
            </button>
            <div className="who-text" title={session.user.email}>
              {session.user.email}
            </div>
            {role && (
              <div className="who-role">{ROLE_LABEL[role] ?? role}</div>
            )}
          </div>
        </aside>

        <main className="page" ref={mainRef}>
          {roleError && <div className="error" role="alert">{roleError}</div>}
          {role === null && !roleError && <p className="muted">Učitavanje…</p>}
          {role !== null && !allowed && (
            <>
              <h1>Nemaš pristup ovom dijelu</h1>
              <p className="muted">Ovaj panel koriste administratori, finansije, blagajnici i kontrolori. Ako bi trebalo da imaš
                pristup, obrati se administratoru.</p>
            </>
          )}
          {current === 'overview' && <Overview />}
          {current === 'payments' && <Payments />}
          {current === 'counter' && <Counter userId={session.user.id} />}
          {current === 'inspect' && <Inspect />}
          {current === 'violations' && <Violations isAdmin={canManageViolations} />}
          {current === 'permits' && <Permits canCancel={canManagePermits} />}
          {current === 'shifts' && <Shifts />}
          {current === 'pricing' && <Pricing />}
          {current === 'map' && <ArcGisMapPage />}
          {current === 'staff' && <Staff userId={session.user.id} />}
          {current === 'reports' && <Reports />}
        </main>
      </div>
    </div>
  );
}