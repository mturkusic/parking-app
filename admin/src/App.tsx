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
import { watchTables } from './lib/stackTables';

// Stabilna funkcija: kad se <main> pojavi, tabele dobijaju oznake kolona za prikaz na telefonu.
const mainRef = (el: HTMLElement | null) => (el ? watchTables(el) : undefined);

type Tab = 'overview' | 'payments' | 'counter' | 'inspect' | 'permits' | 'violations' | 'shifts' | 'pricing' | 'staff';
// Koje uloge vide koji tab. Prava ipak provodi baza, ovo je samo meni.
const TABS: { id: Tab; label: string; roles: string[] }[] = [
  { id: 'overview', label: 'Pregled', roles: ['admin', 'finance'] },
  { id: 'payments', label: 'Novčane transakcije', roles: ['admin', 'finance'] },
  { id: 'counter', label: 'Blagajna', roles: ['admin', 'cashier'] },
  { id: 'inspect', label: 'Kontrola', roles: ['admin', 'inspector'] },
  { id: 'permits', label: 'Dugoročne karte', roles: ['admin', 'finance'] },
  { id: 'violations', label: 'Prekršajni nalozi', roles: ['admin', 'finance'] },
  { id: 'shifts', label: 'Smjene', roles: ['admin', 'finance'] },
  { id: 'pricing', label: 'Zone i cjenovnik', roles: ['admin'] },
  { id: 'staff', label: 'Osoblje', roles: ['admin'] },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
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
    setRole(null); setRoleError(null);
    if (!session) return;
    supabase.from('profiles').select('role').eq('id', session.user.id).single()
      .then(({ data, error }) => {
        if (error || !data) setRoleError('Ne mogu pročitati ulogu naloga.');
        else setRole(data.role as string);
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

  const tabs = role ? TABS.filter((t) => t.roles.includes(role)) : [];
  const allowed = tabs.length > 0;
  const current: Tab | null = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id ?? null;

  return (
    <div className="shell">
      <div className="banner">Probni način: plaćanja su simulirana, a fiskalizacija još nije povezana.</div>
      <header className="topbar">
        <span className="brand">Parking panel</span>
        {allowed && (
          <nav className="nav" aria-label="Glavna navigacija">
            {tabs.map((t) => (
              <button key={t.id} aria-current={current === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </nav>
        )}
        <span className="who">
          <span className="who-text">{session.user.email}{role ? ` · ${ROLE_LABEL[role] ?? role}` : ''}</span>
          <button className="btn small" onClick={() => supabase.auth.signOut()}>Odjava</button>
        </span>
      </header>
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
        {current === 'violations' && <Violations isAdmin={role === 'admin'} />}
        {current === 'permits' && <Permits canCancel={role === 'admin'} />}
        {current === 'shifts' && <Shifts />}
        {current === 'pricing' && <Pricing />}
        {current === 'staff' && <Staff userId={session.user.id} />}
      </main>
    </div>
  );
}