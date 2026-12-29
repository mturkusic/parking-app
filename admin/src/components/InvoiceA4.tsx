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
      <div className="no-print inv-toolbar">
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
            <div>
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
            <div style={{ paddingLeft: 42 }}>+ 387 35 246 666, +387 35 252 353,</div>
            <div>fax: &nbsp;&nbsp;&nbsp;&nbsp;+ 387 35 246 665</div>
            <div>e-mail: kontakt@siktz.ba</div>
            <div>www.siktz.ba</div>
          </div>
        </div>

        {/* Podaci o računu i kupcu */}
        <div className="inv-meta-row">
          <div className="inv-meta-grid">
            <span>Mjesto izdavanja:</span><span>Tuzla</span>
            <span>Datum izdavanja..:</span><span>{data.issueDate}</span>
            <span>Datum isporuke...:</span><span>{data.deliveryDate}</span>
            <span>Rok plaćanja.....:</span><span>{data.dueDate}</span>
            <span>Ugovor broj......:</span><span></span>
            <span>Narudžba broj....:</span><span></span>
            <span>Otpremnica.......:</span><span></span>
            <span>Fiskalni računi..:</span><span>{data.fiscalNumber || '-'}</span>
          </div>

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

        {/* Stavke */}
        <div className="inv-items-head inv-items-cols">
          <div className="l">R.br.</div>
          <div className="l">Šifra i naziv dobra ili usluge</div>
          <div className="c">J.mj.</div>
          <div className="r">Kol.</div>
          <div className="r">Cij.bez<br />PDV-a</div>
          <div className="r">Vrij.bez<br />PDV-a</div>
          <div className="r">PDV<br />Iznos</div>
          <div className="r">Cij.sa<br />PDV-om</div>
          <div className="r">Vrij.sa<br />PDV-om</div>
        </div>

        <div className="inv-items-body inv-items-cols">
          <div className="l">1.</div>
          <div className="l">
            {data.itemCode ? `${data.itemCode} ` : ''}{data.itemName}
            <div style={{ marginTop: 3 }}>{data.periodAndPlate}</div>
          </div>
          <div className="c">kom</div>
          <div className="r">{fmt(qty)}</div>
          <div className="r">{fmt(totalWithoutVat / qty)}</div>
          <div className="r">{fmt(totalWithoutVat)}</div>
          <div className="r">{fmt(vatAmount)}</div>
          <div className="r">{fmt(totalWithVat / qty)}</div>
          <div className="r">{fmt(totalWithVat)}</div>
        </div>

        <div className="inv-items-total inv-items-cols">
          <div className="r" style={{ gridColumn: '1 / 6' }}>Ukupno KM:</div>
          <div className="r">{fmt(totalWithoutVat)}</div>
          <div className="r">{fmt(vatAmount)}</div>
          <div></div>
          <div className="r">{fmt(totalWithVat)}</div>
        </div>

        {/* Način plaćanja i PDV rekapitulacija */}
        <div className="inv-pay-method">Način plaćanja: {data.paymentMethod}</div>

        <div className="inv-vat-wrap">
          <div className="inv-vat-box">
            <div className="inv-vat-head inv-vat-cols">
              <div className="l">PDV</div>
              <div className="r">Ukupno bez PDV-a</div>
              <div className="r">Iznos PDV-a</div>
              <div className="r">Ukupno sa PDV-om</div>
            </div>
            <div className="inv-vat-row inv-vat-cols">
              <div className="l">17,0%</div>
              <div className="r">{fmt(totalWithoutVat)}</div>
              <div className="r">{fmt(vatAmount)}</div>
              <div className="r">{fmt(totalWithVat)}</div>
            </div>
          </div>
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
          background: rgba(0, 0, 0, 0.65);
          z-index: 9999;
          overflow: auto;
          padding: 20px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .inv-toolbar {
          display: flex;
          gap: 8px;
          margin-bottom: 12px;
          justify-content: flex-end;
          width: 210mm;
          max-width: 100%;
        }
        .invoice-a4 {
          width: 210mm;
          height: 297mm;
          background: #fff;
          color: #000;
          padding: 14mm 15mm;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          font-family: Arial, Helvetica, sans-serif;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35);
          flex-shrink: 0;
        }
        .invoice-a4 .l { text-align: left; }
        .invoice-a4 .c { text-align: center; }
        .invoice-a4 .r { text-align: right; }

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
          gap: 12px;
          align-items: center;
          width: 58%;
        }
        .inv-logo {
          width: 78px;
          height: 78px;
          object-fit: contain;
          flex-shrink: 0;
          filter: grayscale(100%) contrast(160%) brightness(85%);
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
        .inv-meta-grid {
          display: grid;
          grid-template-columns: 125px auto;
          row-gap: 3px;
          column-gap: 10px;
          font-size: 11px;
          line-height: 1.3;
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

        .inv-items-cols {
          display: grid;
          grid-template-columns: 5% 35% 6% 6% 10% 10% 8% 10% 10%;
          column-gap: 0;
          align-items: start;
        }
        .inv-items-head {
          border-top: 1px solid #000;
          border-bottom: 1px solid #000;
          padding: 4px 0;
          font-size: 9.5px;
          font-weight: 700;
          line-height: 1.2;
          align-items: end;
        }
        .inv-items-body {
          border-bottom: 1px solid #000;
          padding: 6px 0;
          font-size: 10px;
          line-height: 1.3;
        }
        .inv-items-total {
          padding: 6px 0;
          font-size: 10px;
          font-weight: 700;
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
        .inv-vat-box {
          width: 360px;
        }
        .inv-vat-cols {
          display: grid;
          grid-template-columns: 14% 30% 24% 32%;
          column-gap: 6px;
        }
        .inv-vat-head {
          border-top: 1px solid #000;
          border-bottom: 1px solid #000;
          padding: 3px 0;
          font-size: 10px;
          font-weight: 700;
          white-space: nowrap;
        }
        .inv-vat-row {
          padding: 4px 0;
          font-size: 10px;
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

        @page {
          size: A4 portrait;
          margin: 0;
        }
        @media print {
          html, body {
            width: 210mm !important;
            height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            background: #fff !important;
          }
          body * {
            visibility: hidden !important;
          }
          .invoice-overlay,
          .invoice-overlay * {
            visibility: visible !important;
          }
          .invoice-overlay {
            position: fixed !important;
            inset: 0 !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #fff !important;
            overflow: hidden !important;
            display: block !important;
          }
          .no-print {
            display: none !important;
          }
          .invoice-a4 {
            width: 210mm !important;
            height: 297mm !important;
            padding: 12mm 14mm !important;
            box-shadow: none !important;
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
        }
      `}</style>
    </div>
  );
}