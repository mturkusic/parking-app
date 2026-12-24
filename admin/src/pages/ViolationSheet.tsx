import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { dateTime, money } from '../lib/format';
import { VIOLATION_STATUS } from '../lib/violation';

type Sheet = {
  number: string;
  plate: string;
  city: string;
  zone_code: string;
  zone_name: string;
  type_name: string;
  amount_cents: number;
  currency: string;
  note: string | null;
  issued_at: string;
  inspector_email: string | null;
  status: string;
};

function addDaysFormatted(iso: string, days: number): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  dt.setDate(dt.getDate() + days);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}.${mm}.${yyyy}.`;
}

/**
 * Prikaz i štampa obavijesti (58mm termalna traka za SUNMI V3H).
 * Svi podaci firme i računa usklađeni su sa stvarnim listićem JKP Saobraćaj i komunikacije d.o.o. Tuzla.
 */
export default function ViolationSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const [d, setD] = useState<Sheet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc('violation_print', { p_violation_id: id }).then(({ data, error: e }) => {
      if (e) { setError(errorText(e, 'Ne mogu učitati obavijest.')); return; }
      const row = (data as Sheet[])[0];
      if (!row) setError('Obavijest nije dostupna.'); else setD(row);
    });
  }, [id]);

  const cleanNumber = d ? d.number.replace(/^PN-?/i, '') : '';
  const purpose = d ? (d.number.toUpperCase().startsWith('PN-') ? d.number.toUpperCase() : `PN-${cleanNumber}`) : '';

  return (
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label="Obavijest">
      <style>{`
        .thermal-ticket {
          width: 58mm;
          max-width: 100%;
          margin: 0 auto;
          padding: 4mm 3mm;
          font-family: "Courier New", Courier, monospace;
          font-size: 11px;
          line-height: 1.35;
          color: #000;
          background: #fff;
          box-sizing: border-box;
        }
        .thermal-center { text-align: center; }
        .thermal-hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
        .thermal-title { font-size: 13px; font-weight: bold; margin: 4px 0 2px; }
        .thermal-num { font-size: 18px; font-weight: bold; margin: 0 0 6px; letter-spacing: 1px; }
        .thermal-amount { font-size: 16px; font-weight: bold; margin: 6px 0 2px; text-align: center; }
        .thermal-row { margin: 2px 0; word-break: break-word; }
        .thermal-note { font-size: 10px; margin-top: 6px; text-align: center; }
        @media print {
          @page { size: 58mm auto; margin: 0; }
          body * { visibility: hidden; }
          .print-overlay, .print-overlay * { visibility: visible; }
          .print-overlay { position: absolute; left: 0; top: 0; width: 58mm; background: #fff; padding: 0; }
          .print-actions { display: none !important; }
          .thermal-ticket { width: 58mm; margin: 0; padding: 2mm 2mm; box-shadow: none; }
        }
      `}</style>

      <div className="print-actions">
        <button className="btn primary" onClick={() => window.print()} disabled={!d}>Štampaj (58mm)</button>
        <button className="btn" onClick={onClose}>Zatvori</button>
      </div>

      <div className="print-sheet thermal-ticket">
        {error && <div className="error" role="alert">{error}</div>}
        {!d && !error && <p className="muted thermal-center">Učitavanje…</p>}
        {d && (
          <>
            <div className="thermal-center">
              <div><strong>JKP Saobracaj i komunikacije doo Tuzla</strong></div>
              <div>75000 Tuzla</div>
              <div>ID: 4209928240003</div>
            </div>

            <hr className="thermal-hr" />

            <div className="thermal-center">
              <div>OBAVIJEST</div>
              <div className="thermal-title">OBAVIJEST BROJ:</div>
              <div className="thermal-num">{cleanNumber}</div>
            </div>

            <div className="thermal-row"><strong>Reg. oznake:</strong> {d.plate}</div>
            <div className="thermal-row"><strong>Zona:</strong> {d.zone_name} ({d.zone_code})</div>
            <div className="thermal-row"><strong>Prekrsaj:</strong> {d.type_name}</div>
            {d.note && <div className="thermal-row"><strong>Napomena:</strong> {d.note}</div>}
            <div className="thermal-row"><strong>Datum:</strong> {dateTime(d.issued_at)}</div>

            <div className="thermal-amount">Iznos: {money(d.amount_cents, d.currency)}</div>
            <div className="thermal-center">Platiti do: {addDaysFormatted(d.issued_at, 8)}</div>

            <hr className="thermal-hr" />

            <div className="thermal-center"><strong>Podaci za uplatu</strong></div>
            <div className="thermal-row"><strong>Primatelj:</strong></div>
            <div className="thermal-row">JKP Saobracaj i komunikacije doo Tuzla</div>
            <div className="thermal-row">II krajiske brigade bb</div>
            <div className="thermal-row">75000 Tuzla</div>
            <div className="thermal-row" style={{ marginTop: 4 }}><strong>Racun primaoca:</strong></div>
            <div className="thermal-row">1321002006584397</div>
            <div className="thermal-row"><strong>Svrha:</strong> {purpose}</div>

            <hr className="thermal-hr" />

            <div className="thermal-note">
              <div>Ovo nije fiskalni racun!</div>
              <div>Nacin placanja: transakcijski ili na blagajni preduzeca</div>
            </div>

            {d.status !== 'issued' && (
              <div className="thermal-center" style={{ marginTop: 6 }}>
                <strong>Status: {VIOLATION_STATUS[d.status] ?? d.status}</strong>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}