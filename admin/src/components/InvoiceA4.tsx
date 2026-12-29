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
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.72)',
        overflowY: 'auto',
        padding: '24px 12px',
      }}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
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
            min-height: 297mm !important;
            margin: 0 !important;
            padding: 12mm 14mm !important;
            box-shadow: none !important;
            border-radius: 0 !important;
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
              gridTemplateColumns: '1.1fr 0.9fr',
              gap: 16,
              alignItems: 'start',
              marginBottom: 14,
            }}
          >
            {/* Lijevo: Logo + Naziv */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src="/logo.png"
                  alt="SIK Tuzla"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                  style={{ width: 64, height: 64, objectFit: 'contain' }}
                />
                <div style={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.28, textAlign: 'center' }}>
                  <div>JAVNO KOMUNALNO PREDUZEĆE</div>
                  <div>&quot;SAOBRAĆAJ I KOMUNIKACIJE</div>
                  <div>- TUZLA&quot; DOO TUZLA</div>
                </div>
              </div>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 9.5,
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
                fontSize: 10.5,
                lineHeight: 1.32,
                paddingTop: 4,
              }}
            >
              <div>II krajiške brigade bb - Kojšino</div>
              <div>75000 Tuzla</div>
              <div>Bosna i Hercegovina</div>
              <div>telefon: + 387 35 360 888,</div>
              <div style={{ paddingLeft: 56 }}>+ 387 35 246 666, +387 35 252 353,</div>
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
                fontSize: 11,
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
                fontSize: 11.5,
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
                <div style={{ marginTop: 4, fontSize: 10.5 }}>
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
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: 10.5,
            }}
          >
            <thead>
              <tr
                style={{
                  borderTop: '1px solid #000',
                  borderBottom: '1px solid #000',
                  textAlign: 'right',
                }}
              >
                <th style={{ textAlign: 'left', padding: '5px 4px', width: 32 }}>R.br.</th>
                <th style={{ textAlign: 'left', padding: '5px 4px' }}>Šifra i naziv dobra ili usluge</th>
                <th style={{ textAlign: 'center', padding: '5px 4px', width: 36 }}>J.mj.</th>
                <th style={{ padding: '5px 4px', width: 42 }}>Kol.</th>
                <th style={{ padding: '5px 4px', width: 62 }}>Cij.bez<br />PDV-a</th>
                <th style={{ padding: '5px 4px', width: 62 }}>Vrij.bez<br />PDV-a</th>
                <th style={{ padding: '5px 4px', width: 58 }}>PDV<br />Iznos</th>
                <th style={{ padding: '5px 4px', width: 62 }}>Cij.sa<br />PDV-om</th>
                <th style={{ padding: '5px 4px', width: 64 }}>Vrij.sa<br />PDV-om</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid #000', verticalAlign: 'top' }}>
                <td style={{ padding: '8px 4px' }}>1.</td>
                <td style={{ padding: '8px 4px' }}>
                  <div>{data.itemName}</div>
                  {data.periodAndPlate && (
                    <div style={{ marginTop: 4, fontStyle: 'italic' }}>{data.periodAndPlate}</div>
                  )}
                </td>
                <td style={{ textAlign: 'center', padding: '8px 4px' }}>kom</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>1,00</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>{fmt(net)}</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>{fmt(net)}</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>{fmt(vat)}</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>{fmt(total)}</td>
                <td style={{ textAlign: 'right', padding: '8px 4px' }}>{fmt(total)}</td>
              </tr>
            </tbody>
          </table>

          {/* UKUPNO KM */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              fontSize: 10.5,
              fontWeight: 700,
              marginTop: 6,
              marginBottom: 14,
            }}
          >
            <div style={{ width: 95, textAlign: 'right' }}>Ukupno KM:</div>
            <div style={{ width: 62, textAlign: 'right' }}>{fmt(net)}</div>
            <div style={{ width: 58, textAlign: 'right' }}>{fmt(vat)}</div>
            <div style={{ width: 126, textAlign: 'right' }}>{fmt(total)}</div>
          </div>

          {/* NAČIN PLAĆANJA + PDV REKAPITULACIJA */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: 20,
            }}
          >
            <div style={{ fontSize: 11.5 }}>
              Način plaćanja: <strong>{data.paymentMethod}</strong>
            </div>
            <table
              style={{
                borderCollapse: 'collapse',
                fontSize: 10.5,
                minWidth: 320,
              }}
            >
              <thead>
                <tr style={{ borderTop: '1px solid #000', borderBottom: '1px solid #000' }}>
                  <th style={{ textAlign: 'left', padding: '3px 6px' }}>PDV</th>
                  <th style={{ textAlign: 'right', padding: '3px 6px' }}>Ukupno bez PDV-a</th>
                  <th style={{ textAlign: 'right', padding: '3px 6px' }}>Iznos PDV-a</th>
                  <th style={{ textAlign: 'right', padding: '3px 6px' }}>Ukupno sa PDV-om</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ padding: '4px 6px' }}>17,0%</td>
                  <td style={{ textAlign: 'right', padding: '4px 6px' }}>{fmt(net)}</td>
                  <td style={{ textAlign: 'right', padding: '4px 6px' }}>{fmt(vat)}</td>
                  <td style={{ textAlign: 'right', padding: '4px 6px' }}>{fmt(total)}</td>
                </tr>
              </tbody>
            </table>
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