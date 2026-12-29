import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    let loginEmail = identifier.trim();
    if (!loginEmail.includes('@')) {
      const { data: foundEmail, error: rpcErr } = await supabase.rpc('email_for_username', {
        p_username: loginEmail,
      });
      if (rpcErr || !foundEmail) {
        setError('Korisničko ime ne postoji.');
        setBusy(false);
        return;
      }
      loginEmail = foundEmail as string;
    }

    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });
    if (authErr) setError('Pogrešan e-mail/korisničko ime ili lozinka.');
    setBusy(false);
  }

  return (
    <div className="login">
      <img
        className="login-logo"
        src="/logo.png"
        alt="JKP Saobraćaj i komunikacije-Tuzla"
        width={260}
        height={90}
      />
      <h1>Parking panel</h1>
      <p className="muted">Prijava za osoblje.</p>
      <form onSubmit={submit}>
        <label className="field">E-mail ili korisničko ime
          <input
            type="text"
            autoComplete="username"
            required
            placeholder="npr. midhat.t ili ime@firma.ba"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </label>
        <label className="field">Lozinka
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Prijava…' : 'Prijavi se'}
        </button>
      </form>
    </div>
  );
}