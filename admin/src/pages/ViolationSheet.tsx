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

/**
 * Prikaz i štampa prekršajnog naloga u formatu 80mm termalnog (fiskalnog) računa.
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

  const numericAmount = d ? d.amount_cents / 100 : 0;
  const baseNet = numericAmount > 0 ? numericAmount / 1.17 : 0;
  const vat = numericAmount > 0 ? numericAmount - baseNet : 0;
  const fmt = (n: number) => `${n.toFixed(2).replace('.', ',')} KM`;

  return (
    <div className="print-overlay" role="dialog" aria-modal="true" aria-label="Prekršajni nalog">
      <style>{`
        .receipt-paper {
          font-family: "Courier New", Courier, monospace;
          width: 100%;
          max-width: 300px;
          margin: 0 auto;
          background: #fff;
          color: #000;
          padding: 14px 12px 18px;
          font-size: 12px;
          line-height: 1.35;
          box-sizing: border-box;
          box-shadow: 0 2px 12px rgba(0, 0, 0, 0.14);
        }
        .receipt-paper * { box-sizing: border-box; }
        .receipt-center { text-align: center; }
        .receipt-bold { font-weight: 700; }
        .receipt-upper { text-transform: uppercase; }
        .receipt-sep {
          border: none;
          border-top: 1px dashed #000;
          margin: 7px 0;
        }
        .receipt-sep-double {
          border: none;
          border-top: 2px solid #000;
          margin: 7px 0;
        }
        .receipt-row {
          display: flex;
          justify-content: space-between;
          gap: 8px;
          margin: 2px 0;
        }
        .receipt-row span:last-child { text-align: right; }
        .receipt-total {
          font-size: 15px;
          font-weight: 700;
          margin: 4px 0;
        }
        .receipt-small { font-size: 10.5px; }
        .receipt-demo-box {
          margin-top: 10px;
          padding: 5px;
          border: 1px dashed #000;
          text-align: center;
          font-size: 10.5px;
          font-weight: 700;
        }
        @media print {
          .print-overlay {
            position: static !important;
            background: #fff !important;
            padding: 0 !important;
          }
          .print-actions { display: none !important; }
          .print-sheet {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            background: none !important;
          }
          .receipt-paper {
            max-width: 100%;
            box-shadow: none;
            padding: 4px 2px;
          }
        }
      `}</style>

      <div className="print-actions">
        <button className="btn primary" onClick={() => window.print()} disabled={!d}>Štampaj</button>
        <button className="btn" onClick={onClose}>Zatvori</button>
      </div>

      <div className="print-sheet" style={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0 }}>
        {error && <div className="error" role="alert">{error}</div>}
        {!d && !error && <p className="muted">Učitavanje…</p>}
        {d && (
          <div className="receipt-paper">
            <div className="receipt-center receipt-bold">JKP „SAOBRAĆAJ I KOMUNIKACIJE-TUZLA“</div>
            <div className="receipt-center">d.o.o. Tuzla</div>
            <div className="receipt-center receipt-small">Tuzla, Bosna i Hercegovina</div>
            <div className="receipt-center receipt-small">Kontrola — Služba naplate parkinga</div>

            <hr className="receipt-sep" />
            <div className="receipt-center receipt-bold receipt-upper">PREKRŠAJNI NALOG (PROBNI)</div>
            <div className="receipt-center receipt-small">Nalog br: {d.number}</div>
            <hr className="receipt-sep" />

            <div className="receipt-row"><span>Datum/vrijeme:</span><span>{dateTime(d.issued_at)}</span></div>
            <div className="receipt-row"><span>Broj naloga:</span><span className="receipt-bold">{d.number}</span></div>
            <div className="receipt-row"><span>Tablica:</span><span className="receipt-bold">{d.plate}</span></div>
            <div className="receipt-row"><span>Mjesto:</span><span>{d.city}, zona {d.zone_code} ({d.zone_name})</span></div>
            <div className="receipt-row"><span>Status:</span><span>{VIOLATION_STATUS[d.status] ?? d.status}</span></div>
            <div className="receipt-row"><span>Kontrolor:</span><span>{d.inspector_email ?? '—'}</span></div>
            {d.note && (
              <div className="receipt-row"><span>Napomena:</span><span>{d.note}</span></div>
            )}

            <hr className="receipt-sep" />
            <div className="receipt-bold">{d.type_name}</div>
            <div className="receipt-row">
              <span>1,00 x {money(d.amount_cents, d.currency)}</span>
              <span className="receipt-bold">{money(d.amount_cents, d.currency)} E</span>
            </div>
            <hr className="receipt-sep" />

            {numericAmount > 0 && (
              <>
                <div className="receipt-row receipt-small"><span>OSNOVICA (E 17%):</span><span>{fmt(baseNet)}</span></div>
                <div className="receipt-row receipt-small"><span>PDV (E 17%):</span><span>{fmt(vat)}</span></div>
                <hr className="receipt-sep" />
              </>
            )}

            <div className="receipt-row receipt-total">
              <span>UKUPNO:</span>
              <span>{money(d.amount_cents, d.currency)}</span>
            </div>

            <hr className="receipt-sep-double" />
            <div className="receipt-center receipt-small">IBFM: PROBNI-000000</div>
            <div className="receipt-center receipt-small">BF: {d.number}</div>
            <div className="receipt-center receipt-small" style={{ marginTop: 6 }}>HVALA NA RAZUMIJEVANJU!</div>

            <div className="receipt-demo-box">
              NEFISKALIZIRANI PROBNI ISPIS<br />
              Forma i pravni tekst dolaze od naručioca.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}