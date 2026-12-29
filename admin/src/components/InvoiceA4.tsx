export type InvoiceData = {
  invoiceNumber: string;
  fiscalNumber?: string;
  issueDate: string;
  deliveryDate: string;
  dueDate: string;
  paymentMethod: string;
  companyName: string;
  companyAddress?: string;
  companyCity?: string;
  companyPdv?: string;
  companyId?: string;
  itemCode?: string;
  itemName: string;
  periodAndPlate: string;
  quantity?: number;
  totalWithVat: number;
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
      <div className="no-print" style={{ display: 'flex', gap: 8, marginBottom: 12, justifyContent: 'flex-end', width: '210mm', maxWidth: '100%' }}>
        <button className="btn primary" onClick={() => window.print()}>
          Štampaj A4 račun
        </button>
        <button className="btn" onClick={onClose}>
          Zatvori
        </button>
      </div>

      <div className="invoice-a4">
        {/* Gornje zaglavlje */}
        <div className="inv-header">
          <div className="inv-header-left">
            <img src="/logo-light.png" alt="SIKTZ" className="inv-logo" />
            <div className="inv-company-title-wrap">
              <div className="inv-company-title">
                JAVNO KOMUNALNO PREDUZEĆE<br />
                "SAOBRAĆAJ I KOMUNIKACIJE<br />
                - TUZLA" DOO TUZLA
              </div>
              <div className="inv-company-sub">
                Administrativne prostorije - poslovna jedinica 2<br />
                ul. Zlatarska br. 11, Tuzla, Bosna i Hercegovina<br />
                ID broj: 4209928240054, PDV broj: 209928240003
              </div>
            </div>
          </div>

          <div className="inv-header-right">
            <div>II krajiške brigade bb - Kojšino</div>
            <div>75000 Tuzla</div>
            <div>Bosna i Hercegovina</div>
            <div>telefon: + 387 35 360 888,</div>
            <div style={{ paddingLeft: 40 }}>+ 387 35 246 666, +387 35 252 353,</div>
            <div>fax: &nbsp;&nbsp;&nbsp;&nbsp;+ 387 35 246 665</div>
            <div>e-mail: kontakt@siktz.ba</div>
            <div>www.siktz.ba</div>
          </div>
        </div>

        {/* Podaci o računu i kupcu */}
        <div className="inv-meta-row">
          <table className="inv-meta-table">
            <tbody>
              <tr><td>Mjesto izdavanja:</td><td>Tuzla</td></tr>
              <tr><td>Datum izdavanja..:</td><td>{data.issueDate}</td></tr>
              <tr><td>Datum isporuke...:</td><td>{data.deliveryDate}</td></tr>
              <tr><td>Rok plaćanja.....:</td><td>{data.dueDate}</td></tr>
              <tr><td>Ugovor broj......:</td><td></td></tr>
              <tr><td>Narudžba broj....:</td><td></td></tr>
              <tr><td>Otpremnica.......:</td><td></td></tr>
              <tr><td>Fiskalni računi..:</td><td>{data.fiscalNumber || '-'}</td></tr>
            </tbody>
          </table>

          <div className="inv-buyer-box">
            <div className="inv-buyer-name">{data.companyName}</div>
            {data.companyAddress && <div>{data.companyAddress}</div>}
            <div>{data.companyCity || '75000 Tuzla'}</div>
            {(data.companyPdv || data.companyId) && (
              <div className="inv-buyer-ids">
                Pdv br: {data.companyPdv || '-'} &nbsp; Ident.br: {data.companyId || '-'}
              </div>
            )}
          </div>
        </div>

        {/* Naslov računa */}
        <div className="inv-title-row">
          <span>Račun broj: {data.invoiceNumber}</span>
          <span className="inv-page-no">Str. 1 od 1</span>
        </div>

        {/* Tabela stavki */}
        <table className="inv-items-table">
          <thead>
            <tr>
              <th style={{ width: '5%', textAlign: 'left' }}>R.br.</th>
              <th style={{ width: '35%', textAlign: 'left' }}>Šifra i naziv dobra ili usluge</th>
              <th style={{ width: '6%', textAlign: 'center' }}>J.mj.</th>
              <th style={{ width: '6%', textAlign: 'right' }}>Kol.</th>
              <th style={{ width: '10%', textAlign: 'right' }}>Cij.bez<br />PDV-a</th>
              <th style={{ width: '10%', textAlign: 'right' }}>Vrij.bez<br />PDV-a</th>
              <th style={{ width: '8%', textAlign: 'right' }}>PDV<br />Iznos</th>
              <th style={{ width: '10%', textAlign: 'right' }}>Cij.sa<br />PDV-om</th>
              <th style={{ width: '10%', textAlign: 'right' }}>Vrij.sa<br />PDV-om</th>
            </tr>
          </thead>
          <tbody>
            <tr className="inv-item-row">
              <td>1.</td>
              <td>
                {data.itemCode ? `${data.itemCode} ` : ''}{data.itemName}
                <div style={{ marginTop: 3 }}>{data.periodAndPlate}</div>
              </td>
              <td style={{ textAlign: 'center' }}>kom</td>
              <td style={{ textAlign: 'right' }}>{fmt(qty)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithoutVat / qty)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithoutVat)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(vatAmount)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithVat / qty)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithVat)}</td>
            </tr>
            <tr className="inv-total-row">
              <td colSpan={5} style={{ textAlign: 'right' }}>Ukupno KM:</td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithoutVat)}</td>
              <td style={{ textAlign: 'right' }}>{fmt(vatAmount)}</td>
              <td></td>
              <td style={{ textAlign: 'right' }}>{fmt(totalWithVat)}</td>
            </tr>
          </tbody>
        </table>

        {/* Način plaćanja i PDV rekapitulacija */}
        <div className="inv-pay-method">Način plaćanja: {data.paymentMethod}</div>

        <div className="inv-vat-wrap">
          <table className="inv-vat-table">
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>PDV</th>
                <th style={{ textAlign: 'right' }}>Ukupno bez PDV-a</th>
                <th style={{ textAlign: 'right' }}>Iznos PDV-a</th>
                <th style={{ textAlign: 'right' }}>Ukupno sa PDV-om</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>17,0%</td>
                <td style={{ textAlign: 'right' }}>{fmt(totalWithoutVat)}</td>
                <td style={{ textAlign: 'right' }}>{fmt(vatAmount)}</td>
                <td style={{ textAlign: 'right' }}>{fmt(totalWithVat)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="inv-notes">
          <div>Za uplatu: {data.amountInWords || `${fmt(totalWithVat)} KM`}</div>
          <div style={{ marginTop: 8 }}>U cijenu je uračunat PDV.</div>
          <div style={{ marginTop: 14 }}>
            {data.note || 'Povlaštena stanarska karta može se koristiti samo za vozilo za koje je izdata i isključivo u BLOKU na koji je izdata.'}
          </div>
          <div style={{ marginTop: 12 }}>Referent: {data.referentName}</div>
        </div>

        {/* Potpisi */}
        <div className="inv-sign-row">
          <div className="inv-sign-box">
            <div>Fakturisao:</div>
            <div className="inv-sign-line"></div>
          </div>
          <div className="inv-sign-box">
            <div>Primio:</div>
            <div className="inv-sign-line"></div>
          </div>
        </div>

        {/* Podnožje */}
        <div className="inv-footer">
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
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.65);
          z-index: 9999;
          overflow: auto;
          padding: 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .invoice-a4 {
          width: 210mm;
          min-height: 297mm;
          background: #fff !important;
          color: #000 !important;
          padding: 14mm 15mm;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          font-family: Arial, Helvetica, sans-serif;
          box-shadow: 0 8px 30px rgba(0,0,0,0.35);
          overflow: hidden;
        }
        .invoice-a4 table {
          border-collapse: collapse !important;
          background: transparent !important;
          box-shadow: none !important;
          margin: 0 !important;
          width: auto !important;
        }
        .invoice-a4 tr,
        .invoice-a4 tbody,
        .invoice-a4 thead {
          background: transparent !important;
        }
        .invoice-a4 th,
        .invoice-a4 td {
          background: transparent !important;
          color: #000 !important;
          border: none !important;
          box-shadow: none !important;
          font-family: Arial, Helvetica, sans-serif !important;
          text-transform: none !important;
          letter-spacing: normal !important;
          white-space: normal !important;
        }
        .inv-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          border-bottom: 1px solid #000;
          padding-bottom: 10px;
          gap: 12px;
        }
        .inv-header-left {
          display: flex;
          gap: 10px;
          align-items: center;
          width: 58%;
        }
        .inv-logo {
          width: 58px;
          height: auto;
          flex-shrink: 0;
        }
        .inv-company-title {
          font-weight: 700;
          font-size: 12.5px;
          line-height: 1.25;
        }
        .inv-company-sub {
          font-size: 9.5px;
          line-height: 1.3;
          margin-top: 4px;
        }
        .inv-header-right {
          font-size: 10.5px;
          line-height: 1.35;
          width: 40%;
        }
        .inv-meta-row {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-top: 16px;
        }
        .inv-meta-table td {
          padding: 2px 10px 2px 0 !important;
          font-size: 11px !important;
          line-height: 1.35 !important;
          vertical-align: top !important;
        }
        .inv-buyer-box {
          border: 1px solid #000;
          border-radius: 10px;
          padding: 12px 14px;
          width: 245px;
          flex-shrink: 0;
          text-align: center;
          font-size: 11px;
          line-height: 1.4;
          box-sizing: border-box;
        }
        .inv-buyer-name {
          font-weight: 700;
          margin-bottom: 6px;
        }
        .inv-buyer-ids {
          margin-top: 8px;
          font-size: 10px;
        }
        .inv-title-row {
          display: flex;
          justify-content: space-between;
          margin-top: 18px;
          margin-bottom: 6px;
          font-weight: 700;
          font-style: italic;
          font-size: 12.5px;
        }
        .inv-page-no {
          font-style: normal;
          font-weight: 400;
          font-size: 10.5px;
        }
        .inv-items-table {
          width: 100% !important;
          table-layout: fixed !important;
        }
        .inv-items-table thead tr {
          border-top: 1px solid #000 !important;
          border-bottom: 1px solid #000 !important;
        }
        .inv-items-table th {
          padding: 4px 3px !important;
          font-size: 9.5px !important;
          font-weight: 700 !important;
          line-height: 1.2 !important;
          vertical-align: bottom !important;
        }
        .inv-items-table td {
          padding: 6px 3px !important;
          font-size: 10px !important;
          line-height: 1.3 !important;
          vertical-align: top !important;
        }
        .inv-item-row {
          border-bottom: 1px solid #000 !important;
        }
        .inv-total-row td {
          font-weight: 700 !important;
          padding-top: 6px !important;
        }
        .inv-pay-method {
          margin-top: 14px;
          font-size: 11px;
        }
        .inv-vat-wrap {
          display: flex;
          justify-content: flex-end;
          margin-top: 12px;
        }
        .inv-vat-table {
          width: 310px !important;
        }
        .inv-vat-table thead tr {
          border-top: 1px solid #000 !important;
          border-bottom: 1px solid #000 !important;
        }
        .inv-vat-table th,
        .inv-vat-table td {
          padding: 3px 6px !important;
          font-size: 10px !important;
        }
        .inv-notes {
          margin-top: 18px;
          font-size: 11px;
          line-height: 1.4;
        }
        .inv-sign-row {
          display: flex;
          justify-content: space-around;
          margin-top: 40px;
          font-size: 11px;
        }
        .inv-sign-box {
          text-align: center;
          width: 180px;
        }
        .inv-sign-line {
          border-bottom: 1px solid #000;
          margin-top: 42px;
        }
        .inv-footer {
          margin-top: auto;
          padding-top: 12px;
          border-top: 1px solid #000;
          font-size: 9.5px;
          text-align: center;
          line-height: 1.45;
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