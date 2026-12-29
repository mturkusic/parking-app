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
  itemName: string;
  periodAndPlate?: string;
  totalWithVat: number;
  referentName: string;
  contractNo?: string;
  orderNo?: string;
  deliveryNoteNo?: string;
};

function fmt(n: number) {
  return n.toFixed(2).replace('.', ',');
}

export default function InvoiceA4({
  data,
  onClose,
}: {
  data: InvoiceData;
  onClose: () => void;
}) {
  const total = data.totalWithVat;
  const net = total / 1.17;
  const vat = total - net;

  const printInvoice = () => {
    window.print();
  };

  return (
    <div
      className="invoice-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.72)',
        overflowY: 'auto',
        overflowX: 'auto',
        padding: '24px 12px',
      }}
    >
      <style>{`
        /* Čvrst reset globalnih stilova aplikacije unutar A4 računa */
        #invoice-a4-print,
        #invoice-a4-print * {
          box-sizing: border-box !important;
        }

        #invoice-a4-print .inv-logo {
          display: block !important;
          width: auto !important;
          max-width: 100% !important;
          height: 58px !important;
          object-fit: contain !important;
          margin: 0 auto !important;
          flex-shrink: 0 !important;
        }

        #invoice-a4-print table {
          display: table !important;
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          border-collapse: collapse !important;
          table-layout: fixed !important;
          background: transparent !important;
          box-shadow: none !important;
          margin: 0 !important;
          border: none !important;
        }

        #invoice-a4-print colgroup {
          display: table-column-group !important;
        }

        #invoice-a4-print col {
          display: table-column !important;
        }

        #invoice-a4-print thead {
          display: table-header-group !important;
        }

        #invoice-a4-print tbody {
          display: table-row-group !important;
        }

        #invoice-a4-print tr {
          display: table-row !important;
          background: transparent !important;
          border: none !important;
          box-shadow: none !important;
          margin: 0 !important;
          padding: 0 !important;
        }

        #invoice-a4-print th,
        #invoice-a4-print td {
          display: table-cell !important;
          width: auto !important;
          min-width: 0 !important;
          max-width: none !important;
          background: transparent !important;
          color: #000 !important;
          border-left: none !important;
          border-right: none !important;
          box-shadow: none !important;
          text-transform: none !important;
          letter-spacing: normal !important;
          white-space: normal !important;
          word-break: break-word !important;
          font-size: 9.5px !important;
          line-height: 1.25 !important;
          float: none !important;
        }

        /* Forsiraj lijevo poravnanje za R.br. i Naziv stavke */
        #invoice-a4-print .inv-items td:nth-child(1),
        #invoice-a4-print .inv-items td:nth-child(2) {
          text-align: left !important;
        }

        /* Potpuno ugasi mobilne pseudo-labele ako ih globalni CSS dodaje */
        #invoice-a4-print td::before,
        #invoice-a4-print th::before,
        #invoice-a4-print td::after,
        #invoice-a4-print th::after {
          content: none !important;
          display: none !important;
        }

        #invoice-a4-print th {
          font-weight: 700 !important;
          border-top: 1px solid #000 !important;
          border-bottom: 1px solid #000 !important;
        }

        #invoice-a4-print .inv-items td {
          border-top: none !important;
          border-bottom: 1px solid #000 !important;
        }

        #invoice-a4-print .inv-vat th {
          border-top: 1px solid #000 !important;
          border-bottom: 1px solid #000 !important;
        }

        #invoice-a4-print .inv-vat td {
          border-top: none !important;
          border-bottom: none !important;
        }

        @page {
          size: A4 portrait;
          margin: 0;
        }

        @media print {
          html,
          body {
            width: 210mm !important;
            height: 297mm !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body * {
            visibility: hidden !important;
          }

          .invoice-modal-overlay {
            position: static !important;
            padding: 0 !important;
            margin: 0 !important;
            background: #fff !important;
            overflow: visible !important;
          }

          #invoice-a4-print,
          #invoice-a4-print * {
            visibility: visible !important;
          }

          #invoice-a4-print {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 210mm !important;
            height: 297mm !important;
            min-height: 297mm !important;
            max-height: 297mm !important;
            margin: 0 !important;
            padding: 12mm 14mm !important;
            box-shadow: none !important;
            border-radius: 0 !important;
            overflow: hidden !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Dugmad (ne štampaju se) */}
      <div
        className="no-print"
        style={{
          maxWidth: '210mm',
          margin: '0 auto 12px',
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
        }}
      >
        <button className="btn" type="button" onClick={onClose}>
          Zatvori
        </button>
        <button className="btn primary" type="button" onClick={printInvoice}>
          Štampaj / Sačuvaj PDF
        </button>
      </div>

      {/* A4 Dokument */}
      <div
        id="invoice-a4-print"
        style={{
          width: '210mm',
          minHeight: '297mm',
          margin: '0 auto',
          background: '#fff',
          color: '#000',
          padding: '14mm 15mm',
          boxSizing: 'border-box',
          overflow: 'hidden',
          boxShadow: '0 8px 30px rgba(0,0,0,0.35)',
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: '11.5px',
          lineHeight: 1.35,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          {/* ZAGLAVLJE */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.12fr 0.88fr',
              gap: 16,
              alignItems: 'center',
              marginBottom: 14,
            }}
          >
            {/* Lijevo: Samo logo (bez duplog teksta) + adresa */}
            <div style={{ textAlign: 'center' }}>
              <img
                className="inv-logo"
                src="/logo-full.svg"
                alt='JKP "Saobraćaj i komunikacije - Tuzla" d.o.o. Tuzla'
              />
              <div
                style={{
                  marginTop: 6,
                  fontSize: 9.2,
                  textAlign: 'center',
                  fontFamily: '"Courier New", Courier, monospace',
                  lineHeight: 1.3,
                }}
              >
                <div>Administrativne prostorije - poslovna jedinica 2</div>
                <div>ul. Zlatarska br. 11, Tuzla, Bosna i Hercegovina</div>
                <div>ID broj: 4209928240054, PDV broj: 2099282240003</div>
              </div>
            </div>

            {/* Desno: Kontakt podaci */}
            <div
              style={{
                fontFamily: '"Courier New", Courier, monospace',
                fontSize: 10,
                lineHeight: 1.32,
                paddingTop: 4,
              }}
            >
              <div>II krajiške brigade bb - Kojšino</div>
              <div>75000 Tuzla</div>
              <div>Bosna i Hercegovina</div>
              <div>telefon: + 387 35 360 888,</div>
              <div style={{ paddingLeft: 54 }}>+ 387 35 246 666, +387 35 252 353,</div>
              <div>fax: &nbsp;&nbsp;&nbsp;&nbsp;+ 387 35 246 665</div>
              <div>e-mail: &nbsp;kontakt@siktz.ba</div>
              <div>www.siktz.ba</div>
            </div>
          </div>

          {/* METAPODACI + OKVIR KUPCA */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.05fr 0.95fr',
              gap: 18,
              alignItems: 'start',
              marginTop: 10,
              marginBottom: 16,
            }}
          >
            {/* Lijevo: podaci o računu */}
            <div
              style={{
                fontFamily: '"Courier New", Courier, monospace',
                fontSize: 10.5,
                lineHeight: 1.48,
              }}
            >
              <div>Mjesto izdavanja:&nbsp; Tuzla</div>
              <div>Datum izdavanja.:&nbsp; {data.issueDate}</div>
              <div>Datum isporuke..:&nbsp; {data.deliveryDate}</div>
              <div>Rok plaćanja....:&nbsp; {data.dueDate}</div>
              <div>Ugovor broj.....:&nbsp; {data.contractNo || ''}</div>
              <div>Narudžba broj...:&nbsp; {data.orderNo || ''}</div>
              <div>Otpremnica......:&nbsp; {data.deliveryNoteNo || ''}</div>
              <div>Fiskalni računi.:&nbsp; {data.fiscalNumber || '—'}</div>
            </div>

            {/* Desno: Okvir firme */}
            <div
              style={{
                border: '1px solid #111',
                borderRadius: 6,
                padding: '12px 14px',
                textAlign: 'center',
                fontSize: 11,
                lineHeight: 1.45,
                minHeight: 88,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{data.companyName}</div>
              {data.companyAddress && <div>{data.companyAddress}</div>}
              {data.companyCity && <div>{data.companyCity}</div>}
              {(data.companyPdv || data.companyId) && (
                <div style={{ marginTop: 4, fontSize: 10 }}>
                  {data.companyPdv ? `Pdv br: ${data.companyPdv}` : ''}
                  {data.companyPdv && data.companyId ? '  ' : ''}
                  {data.companyId ? `Ident.br: ${data.companyId}` : ''}
                </div>
              )}
            </div>
          </div>

          {/* NASLOV RAČUNA */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              marginBottom: 8,
              fontSize: 12,
              fontWeight: 700,
              fontStyle: 'italic',
            }}
          >
            <span>Račun broj: {data.invoiceNumber}</span>
            <span style={{ fontSize: 10.5, fontStyle: 'normal', fontWeight: 600 }}>Str. 1 od 1</span>
          </div>

          {/* TABELA STAVKI */}
          <table className="inv-items" style={{ tableLayout: 'fixed', width: '100%' }}>
            <colgroup>
              <col style={{ width: '5%' }} />
              <col style={{ width: '35%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '7%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9.5%' }} />
              <col style={{ width: '9.5%' }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '5px 2px' }}>R.br.</th>
                <th style={{ textAlign: 'left', padding: '5px 4px' }}>Šifra i naziv dobra ili usluge</th>
                <th style={{ textAlign: 'center', padding: '5px 2px' }}>J.mj.</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>Kol.</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>Cij.bez<br />PDV-a</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>Vrij.bez<br />PDV-a</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>PDV<br />Iznos</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>Cij.sa<br />PDV-om</th>
                <th style={{ textAlign: 'right', padding: '5px 2px' }}>Vrij.sa<br />PDV-om</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ verticalAlign: 'top' }}>
                <td style={{ textAlign: 'left', padding: '8px 2px' }}>1.</td>
                <td style={{ textAlign: 'left', padding: '8px 4px', wordBreak: 'break-word' }}>
                  <div>{data.itemName}</div>
                  {data.periodAndPlate && (
                    <div style={{ marginTop: 4, fontStyle: 'italic' }}>{data.periodAndPlate}</div>
                  )}
                </td>
                <td style={{ textAlign: 'center', padding: '8px 2px' }}>kom</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>1,00</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(net)}</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(net)}</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(vat)}</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(total)}</td>
                <td style={{ textAlign: 'right', padding: '8px 2px' }}>{fmt(total)}</td>
              </tr>
            </tbody>
          </table>

          {/* UKUPNO KM (poravnato po istim kolonama kao tabela) */}
          <table className="inv-vat" style={{ tableLayout: 'fixed', width: '100%', marginTop: 4, marginBottom: 14 }}>
            <colgroup>
              <col style={{ width: '54%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9%' }} />
              <col style={{ width: '9.5%' }} />
              <col style={{ width: '9.5%' }} />
            </colgroup>
            <tbody>
              <tr>
                <td style={{ textAlign: 'right', padding: '4px 6px', fontWeight: 700, borderTop: 'none', borderBottom: 'none' }}>
                  Ukupno KM:
                </td>
                <td />
                <td style={{ textAlign: 'right', padding: '4px 2px', fontWeight: 700 }}>{fmt(net)}</td>
                <td style={{ textAlign: 'right', padding: '4px 2px', fontWeight: 700 }}>{fmt(vat)}</td>
                <td />
                <td style={{ textAlign: 'right', padding: '4px 2px', fontWeight: 700 }}>{fmt(total)}</td>
              </tr>
            </tbody>
          </table>

          {/* NAČIN PLAĆANJA + PDV REKAPITULACIJA */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: 20,
              gap: 16,
            }}
          >
            <div style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
              Način plaćanja: <strong>{data.paymentMethod}</strong>
            </div>
            <div style={{ width: 320, maxWidth: '100%', flexShrink: 0 }}>
              <table className="inv-vat" style={{ tableLayout: 'fixed', width: '100%' }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: 'left', padding: '3px 4px', width: '16%' }}>PDV</th>
                    <th style={{ textAlign: 'right', padding: '3px 4px', width: '28%' }}>Ukupno bez PDV-a</th>
                    <th style={{ textAlign: 'right', padding: '3px 4px', width: '26%' }}>Iznos PDV-a</th>
                    <th style={{ textAlign: 'right', padding: '3px 4px', width: '30%' }}>Ukupno sa PDV-om</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ padding: '4px 4px' }}>17,0%</td>
                    <td style={{ textAlign: 'right', padding: '4px 4px' }}>{fmt(net)}</td>
                    <td style={{ textAlign: 'right', padding: '4px 4px' }}>{fmt(vat)}</td>
                    <td style={{ textAlign: 'right', padding: '4px 4px' }}>{fmt(total)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* NAPOMENE */}
          <div style={{ fontSize: 11, lineHeight: 1.7, marginBottom: 26 }}>
            <div>
              Za uplatu: <strong>{fmt(total)} KM</strong>
            </div>
            <div>U cijenu je uračunat PDV.</div>
            <div style={{ marginTop: 6 }}>
              Povlaštena stanarska karta može se koristiti samo za vozilo za koje je izdata i isključivo u BLOKU na koji je izdata.
            </div>
            <div style={{ marginTop: 8 }}>Referent: {data.referentName}</div>
          </div>

          {/* POTPISI */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 40,
              marginTop: 18,
              textAlign: 'center',
              fontSize: 11,
            }}
          >
            <div>
              <div>Fakturisao:</div>
              <div style={{ borderBottom: '1px solid #000', marginTop: 44, marginInline: 28 }} />
            </div>
            <div>
              <div>Primio:</div>
              <div style={{ borderBottom: '1px solid #000', marginTop: 44, marginInline: 28 }} />
            </div>
          </div>
        </div>

        {/* FOOTER */}
        <div
          style={{
            borderTop: '1px solid #000',
            paddingTop: 6,
            textAlign: 'center',
            fontSize: 9.5,
            lineHeight: 1.5,
          }}
        >
          <div>
            ID broj: 4209928240003 &nbsp; PDV broj: 209928240003 &nbsp; Porezni broj: 03013120 &nbsp; Općinski sud u Tuzli, broj: 032-0-Reg-23-000174
          </div>
          <div style={{ marginTop: 3 }}>
            Račun broj: 1321002006584397, NLB banka, dd Tuzla &nbsp; 5555000007120926, Nova banka ad Banja Luka
          </div>
        </div>
      </div>
    </div>
  );
}