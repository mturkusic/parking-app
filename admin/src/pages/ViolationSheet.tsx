import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { dateTime, money } from '../lib/format';
import { VIOLATION_STATUS } from '../lib/violation';

type Sheet = {
  number: string; plate: string; city: string; zone_code: string; zone_name: string; type_name: string;
  amount_cents: number; currency: string; note: string | null; issued_at: string; inspector_email: string | null; status: string;
};

/**
 * Prikaz i štampa naloga. OBRAZAC JE PROBNI: stvarna forma, pravni osnov i tekst dolaze od naručioca
 * (vidi docs/LEGAL_FISCAL.md). Ovdje su samo podaci koje sistem stvarno čuva.
 */
export default function ViolationSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('violation_print', { p_violation_id: id }).then(({ data, error: e }) => {
      if (e) { setError(errorText(e, 'Ne mogu učitati nalog.')); return; }
      const row = (data as Sheet[])[0];
      if (!row) setError('Nalog nije dostupan.'); else setD(row);
    });
  }, [id]);

  return (
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label="Prekršajni nalog">
      <div className="print-actions">
        <button className="btn primary" onClick={() => window.print()} disabled={!d}>Štampaj</button>
        <button className="btn" onClick={onClose}>Zatvori</button>
      </div>
      <div className="print-sheet">
        {error && <div className="error" role="alert">{error}</div>}
        {!d && !error && <p className="muted">Učitavanje…</p>}
        {d && (
          <>
            <p className="sheet-draft">PROBNI OBRAZAC. Forma i pravni tekst naloga dolaze od naručioca.</p>
            <h1>Prekršajni nalog</h1>
            <p className="sheet-number">{d.number}</p>
            <table className="sheet-table">
              <tbody>
                <tr><th>Tablica</th><td><strong>{d.plate}</strong></td></tr>
                <tr><th>Mjesto</th><td>{d.city}, zona {d.zone_code} ({d.zone_name})</td></tr>
                <tr><th>Datum i vrijeme</th><td>{dateTime(d.issued_at)}</td></tr>
                <tr><th>Prekršaj</th><td>{d.type_name}</td></tr>
                <tr><th>Iznos</th><td><strong>{money(d.amount_cents, d.currency)}</strong></td></tr>
                <tr><th>Napomena</th><td>{d.note ?? '—'}</td></tr>
                <tr><th>Izdao (kontrolor)</th><td>{d.inspector_email ?? '—'}</td></tr>
                <tr><th>Status</th><td>{VIOLATION_STATUS[d.status] ?? d.status}</td></tr>
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
