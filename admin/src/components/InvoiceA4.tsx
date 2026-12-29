export type InvoiceData = {
  invoiceNumber: string;
  fiscalNumber?: string;
  issueDate: string; // npr. 29.12.2026.
  deliveryDate: string;
  dueDate: string;
  paymentMethod: string; // 'Virman', 'Gotovina', 'Kartica'
  companyName: string;
  companyAddress?: string;
  companyCity?: string;
  companyPdv?: string;
  companyId?: string;
  itemCode?: string;
  itemName: string;
  periodAndPlate: string; // npr. Decembar 2026-Decembar 2027, A88-T-874
  quantity?: number;
  totalWithVat: number; // u KM, npr. 150.00
  amountInWords?: string;
  referentName: string;
  note?: string;
};

export default function InvoiceA4({ data, onClose }: { data: InvoiceData; onClose: () => void }) {
  const qty = data.quantity ?? 1;
  const totalWithVat = data.totalWithVat;
  const totalWithoutVat = totalWithVat / 1.17;
  const vatAmount = totalWithVat - totalWithoutVat;

  const fmt = (n: number) =>
    n.toLocaleString('bs-BA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="invoice-overlay">
      <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 12, justifyContent: 'flex-end' }}>
        <button className="btn" onClick={() => window.print()}>
          Štampaj A4 račun
        </button>
        <button className="btn small" onClick={onClose}>
          Zatvori
        </button>
      </div>

      <div className="invoice-a4">
        {/* Gornje zaglavlje */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #000', paddingBottom: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', maxWidth: '58%' }}>
            <img src="/logo-light.png" alt="SIKTZ" style={{ width: 70, height: 'auto' }} />
            <div style={{ fontSize: 12, lineHeight: 1.3 }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                JAVNO KOMUNALNO PREDUZEĆE<br />
                "SAOBRAĆAJ I KOMUNIKACIJE<br />
                - TUZLA" DOO TUZLA
              </div>
              <div style={{ fontSize: 10, marginTop: 4 }}>
                Administrativne prostorije - poslovna jedinica 2<br />
                ul. Zlatarska br. 11, Tuzla, Bosna i Hercegovina<br />
                ID broj: 4209928240054, PDV broj: 209928240003
              </div>
            </div>
          </div>

          <div style={{ fontSize: 11, lineHeight: 1.35, textAlign: 'left', minWidth: '38%' }}>
            <div>II krajiške brigade bb - Kojšino</div>
            <div>75000 Tuzla</div>
            <div>Bosna i Hercegovina</div>
            <div>telefon: + 387 35 360 888,</div>
            <div style={{ paddingLeft: 44 }}>+ 387 35 246 666, +387 35 252 353,</div>
            <div>fax: &nbsp;&nbsp;&nbsp;&nbsp;+ 387 35 246 665</div>
            <div>e-mail: kontakt@siktz.ba</div>
            <div>www.siktz.ba</div>
          </div>
        </div>

        {/* Podaci o računu i kupcu */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18, fontSize: 12 }}>
          <table style={{ borderCollapse: 'collapse', lineHeight: 1.5 }}>
            <tbody>
              <tr><td style={{ paddingRight: 16 }}>Mjesto izdavanja:</td><td>Tuzla</td></tr>
              <tr><td>Datum izdavanja..:</td><td>{data.issueDate}</td></tr>
              <tr><td>Datum isporuke...:</td><td>{data.deliveryDate}</td></tr>
              <tr><td>Rok plaćanja.....:</td><td>{data.dueDate}</td></tr>
              <tr><td>Ugovor broj......:</td><td></td></tr>
              <tr><td>Narudžba broj....:</td><td></td></tr>
              <tr><td>Otpremnica.......:</td><td></td></tr>
              <tr><td>Fiskalni računi..:</td><td>{data.fiscalNumber || '-'}</td></tr>
            </tbody>
          </table>

          <div style={{ border: '1px solid #000', borderRadius: 12, padding: '12px 18px', minWidth: 270, textAlign: 'center', fontSize: 12, height: 'fit-content' }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>{data.companyName}</div>
            <div>{data.companyAddress || ''}</div>
            <div>{data.companyCity || '75000 Tuzla'}</div>
            <div style={{ marginTop: 8 }}>
              Pdv br: {data.companyPdv || '-'} &nbsp; Ident.br: {data.companyId || '-'}
            </div>
          </div>
        </div>

        {/* Naslov računa */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20, marginBottom: 6, fontWeight: 700, fontStyle: 'italic', fontSize: 13 }}>
          <span>Račun broj: {data.invoiceNumber}</span>
          <span style={{ fontStyle: 'normal', fontWeight: 400, fontSize: 11 }}>Str. 1 od 1</span>
        </div>

        {/* Tabela stavki */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
          <thead>
            <tr style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
              <th style={{ textAlign: 'left', padding: '4px 2px' }}>R.br.</th>
              <th style={{ textAlign: 'left', padding: '4px 2px' }}>Šifra i naziv dobra ili usluge</th>
              <th style={{ textAlign: 'center', padding: '4px 2px' }}>J.mj.</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>Kol.</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>Cij.bez<br />PDV-a</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>Vrij.bez<br />PDV-a</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>PDV<br />Iznos</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>Cij.sa<br />PDV-om</th>
              <th style={{ textAlign: 'right', padding: '4px 2px' }}>Vrij.sa<br />PDV-om</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid #000', verticalAlign: 'top' }}>
              <td style={{ padding: '8px 2px' }}>1.</td>
              <td style={{ padding: '8px 2px' }}>
                {data.itemCode ? `${data.itemCode} ` : ''}{data.itemName}
                <div style={{ marginTop: 4 }}>{data.periodAndPlate}</div>
              </td>
              <td style={{ textAlign: 'center', padding: '8px 2px' }}>kom</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(qty)}</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(totalWithoutVat / qty)}</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(totalWithoutVat)}</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(vatAmount)}</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(totalWithVat / qty)}</td>
              <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(totalWithVat)}</td>
            </tr>
            <tr style={{ fontWeight: 700 }}>
              <td colSpan={5} style={{ textAlign: 'right', padding: '6px 2px' }}>Ukupno KM:</td>
              <td style={{ textAlign: 'right', padding: '6px 2px' }}>{fmt(totalWithoutVat)}</td>
              <td style={{ textAlign: 'right', padding: '6px 2px' }}>{fmt(vatAmount)}</td>
              <td></td>
              <td style={{ textAlign: 'right', padding: '6px 2px' }}>{fmt(totalWithVat)}</td>
            </tr>
          </tbody>
        </table>

        {/* Način plaćanja i PDV rekapitulacija */}
        <div style={{ marginTop: 18, fontSize: 12 }}>Način plaćanja: {data.paymentMethod}</div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 11, minWidth: 320 }}>
            <thead>
              <tr style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
                <th style={{ textAlign: 'left', padding: '3px 8px' }}>PDV</th>
                <th style={{ textAlign: 'right', padding: '3px 8px' }}>Ukupno bez PDV-a</th>
                <th style={{ textAlign: 'right', padding: '3px 8px' }}>Iznos PDV-a</th>
                <th style={{ textAlign: 'right', padding: '3px 8px' }}>Ukupno sa PDV-om</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ padding: '4px 8px' }}>17,0%</td>
                <td style={{ textAlign: 'right', padding: '4px 8px' }}>{fmt(totalWithoutVat)}</td>
                <td style={{ textAlign: 'right', padding: '4px 8px' }}>{fmt(vatAmount)}</td>
                <td style={{ textAlign: 'right', padding: '4px 8px' }}>{fmt(totalWithVat)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: 22, fontSize: 12 }}>
          <div>Za uplatu: {data.amountInWords || `${fmt(totalWithVat)} KM`}</div>
          <div style={{ marginTop: 10 }}>U cijenu je uračunat PDV.</div>
          <div style={{ marginTop: 18 }}>
            {data.note || 'Povlaštena stanarska karta može se koristiti samo za vozilo za koje je izdata i isključivo u BLOKU na koji je izdata.'}
          </div>
          <div style={{ marginTop: 14 }}>Referent: {data.referentName}</div>
        </div>

        {/* Potpisi */}
        <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 42, fontSize: 12 }}>
          <div style={{ textAlign: 'center', width: 200 }}>
            <div>Fakturisao:</div>
            <div style={{ borderBottom: '1px solid #000', marginTop: 45 }}></div>
          </div>
          <div style={{ textAlign: 'center', width: 200 }}>
            <div>Primio:</div>
            <div style={{ borderBottom: '1px solid #000', marginTop: 45 }}></div>
          </div>
        </div>

        {/* Podnožje */}
        <div style={{ marginTop: 'auto', paddingTop: 16, borderTop: '1px solid #000', fontSize: 10, textAlign: 'center', lineHeight: 1.5 }}>
          <div>
            ID broj: 4209928240003 &nbsp; PDV broj: 209928240003 &nbsp; Porezni broj: 03013120 &nbsp; Općinski sud u Tuzli, broj: 032-0-Reg-23-000174
          </div>
          <div>
            Račun broj: 1321002006584397, NLB banka, dd Tuzla &nbsp;&nbsp; 5555000007120926, Nova banka ad Banja Luka
          </div>
        </div>
      </div>

      <style>{`
        .invoice-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,0.65); z-index: 9999;
          overflow: auto; padding: 20px; display: flex; flex-direction: column; align-items: center;
        }
        .invoice-a4 {
          width: 210mm; min-height: 297mm; background: #fff; color: #000;
          padding: 16mm; box-sizing: border-box; display: flex; flex-direction: column;
          font-family: Arial, Helvetica, sans-serif;
        }
        @media print {
          body * { visibility: hidden; }
          .invoice-overlay, .invoice-overlay * { visibility: visible; }
          .invoice-overlay { position: static; background: none; padding: 0; }
          .no-print { display: none !important; }
          .invoice-a4 { width: 100%; min-height: auto; padding: 10mm; box-shadow: none; }
        }
      `}</style>
    </div>
  );
}
