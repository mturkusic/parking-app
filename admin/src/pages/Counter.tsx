import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { errorText } from '../lib/errors';
import { centsToInput, dateTime, download, money, newKey, normalizePlate, parseMoney, toCsv, METHOD_LABEL } from '../lib/format';
import { VIOLATION_STATUS, violationBadge, type ViolationRow } from '../lib/violation';
import InvoiceA4, { type InvoiceData } from '../components/InvoiceA4';

type Shift = { id: string; opened_at: string; opening_cash_cents: number };
type PermitType = { id: string; name: string; price_cents: number; currency: string };
type ExistingPermit = {
  id: string;
  plate: string;
  permit_type_id: string | null;
  customer_name?: string | null;
  holder_label?: string | null;
  is_legal_entity?: boolean | null;
  company_name?: string | null;
  company_address?: string | null;
  company_city?: string | null;
  company_id_broj?: string | null;
  company_pdv_broj?: string | null;
  invoice_number?: string | null;
  fiscal_receipt_number?: string | null;
  payment_method?: string | null;
  valid_from?: string | null;
  valid_to?: string | null;
  permit_type?: { name: string } | null;
  [key: string]: unknown;
};
type Sale = {
  id: string;
  created_at: string;
  amount_cents: number;
  currency: string;
  method: string | null;
  receipt_number: string | null;
  status: string;
  kind: string;
  permit_id?: string | null;
  permit: {
    plate: string;
    permit_type: { name: string } | null;
    is_legal_entity?: boolean | null;
    customer_name?: string | null;
    holder_label?: string | null;
    company_name?: string | null;
    company_address?: string | null;
    company_city?: string | null;
    company_id_broj?: string | null;
    company_pdv_broj?: string | null;
    invoice_number?: string | null;
    fiscal_receipt_number?: string | null;
    payment_method?: string | null;
  } | null;
  violation: { plate: string; number: string } | null;
};
type CloseResult = { expected_cents: number; counted_cents: number; difference_cents: number };

function formatBsDate(d: Date) {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}.`;
}

function printReceipt(title: string, lines: [string, string][]) {
  const w = window.open('', '_blank', 'width=380,height=720');
  if (!w) return;

  const getVal = (keyPart: string) =>
    lines.find(([k]) => k.toLowerCase().includes(keyPart.toLowerCase()))?.[1] ?? '—';

  const receiptNo = getVal('račun');
  const timeStr = getVal('vrijeme');
  const methodStr = getVal('način');
  const amountStr = getVal('iznos');
  const plateStr = getVal('tablica');
  const serviceStr =
    lines.find(([k]) => ['vrsta karte', 'usluga', 'prekršaj'].includes(k.toLowerCase()))?.[1] ?? title;

  const numericAmount = parseFloat(
    amountStr.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'),
  );
  const hasNum = !Number.isNaN(numericAmount) && numericAmount > 0;
  const baseNet = hasNum ? numericAmount / 1.17 : 0;
  const vat = hasNum ? numericAmount - baseNet : 0;
  const fmt = (n: number) => `${n.toFixed(2).replace('.', ',')} KM`;

  const extraLines = lines.filter(
    ([k]) =>
      ![
        'račun',
        'vrijeme',
        'način plaćanja',
        'iznos',
        'tablica',
        'vrsta karte',
        'usluga',
        'prekršaj',
      ].includes(k.toLowerCase()),
  );

  const extraHtml = extraLines
    .map(([k, v]) => `<div class="row"><span>${k}:</span><span>${v}</span></div>`)
    .join('');

  w.document.write(`<!doctype html>
<html lang="bs">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Courier New", Courier, monospace;
      background: #e5e7eb;
      margin: 0;
      padding: 16px 8px;
      color: #000;
      font-size: 12px;
      line-height: 1.35;
    }
    .actions {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin-bottom: 14px;
    }
    .btn {
      font-family: Arial, sans-serif;
      font-size: 13px;
      font-weight: 700;
      padding: 8px 18px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #fff;
      color: #0f172a;
      cursor: pointer;
    }
    .btn.primary {
      background: #0f2557;
      border-color: #0f2557;
      color: #fff;
    }
    .paper {
      width: 300px;
      max-width: 100%;
      margin: 0 auto;
      background: #fff;
      padding: 14px 12px 18px;
      box-shadow: 0 2px 12px rgba(0,0,0,0.12);
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .upper { text-transform: uppercase; }
    .sep { border: none; border-top: 1px dashed #000; margin: 7px 0; }
    .sep-double { border: none; border-top: 2px solid #000; margin: 7px 0; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
    .row span:last-child { text-align: right; }
    .total { font-size: 15px; font-weight: 700; margin: 4px 0; }
    .small { font-size: 10.5px; }
    .demo-box {
      margin-top: 10px;
      padding: 5px;
      border: 1px dashed #000;
      text-align: center;
      font-size: 10.5px;
      font-weight: 700;
    }
    @page {
      margin: 6mm;
    }
    @media print {
      body {
        background: #fff;
        padding: 0;
        margin: 0;
      }
      .actions {
        display: none !important;
      }
      .paper {
        width: 80mm !important;
        max-width: 80mm !important;
        margin: 0 auto !important;
        padding: 4mm 3mm !important;
        box-shadow: none !important;
      }
    }
  </style>
</head>
<body>
  <div class="actions">
    <button class="btn primary" onclick="window.print()">Štampaj</button>
    <button class="btn" onclick="window.close()">Zatvori</button>
  </div>

  <div class="paper">
    <div class="center bold">JKP „SAOBRAĆAJ I KOMUNIKACIJE-TUZLA“</div>
    <div class="center">d.o.o. Tuzla</div>
    <div class="center small">Tuzla, Bosna i Hercegovina</div>
    <div class="center small">Blagajna — Služba naplate parkinga</div>

    <hr class="sep" />
    <div class="center bold upper">FISKALNI RAČUN (PROBNI)</div>
    <div class="center small">${title}</div>
    <hr class="sep" />

    <div class="row"><span>Datum/vrijeme:</span><span>${timeStr}</span></div>
    <div class="row"><span>Broj računa:</span><span>${receiptNo}</span></div>
    <div class="row"><span>Tablica:</span><span class="bold">${plateStr}</span></div>
    ${extraHtml}

    <hr class="sep" />
    <div class="bold">${serviceStr}</div>
    <div class="row">
      <span>1,00 x ${amountStr}</span>
      <span class="bold">${amountStr} E</span>
    </div>
    <hr class="sep" />

    ${
      hasNum
        ? `
      <div class="row small"><span>OSNOVICA (E 17%):</span><span>${fmt(baseNet)}</span></div>
      <div class="row small"><span>PDV (E 17%):</span><span>${fmt(vat)}</span></div>
      <hr class="sep" />
    `
        : ''
    }

    <div class="row total">
      <span>UKUPNO:</span>
      <span>${amountStr}</span>
    </div>
    <div class="row">
      <span>${methodStr.toUpperCase()}:</span>
      <span>${amountStr}</span>
    </div>
    <div class="row small">
      <span>POVRAT:</span>
      <span>0,00 KM</span>
    </div>

    <hr class="sep-double" />
    <div class="center small">IBFM: PROBNI-000000</div>
    <div class="center small">BF: ${receiptNo !== '—' ? receiptNo : '000001'}</div>
    <div class="center small" style="margin-top:6px;">HVALA NA POSJETI!</div>

    <div class="demo-box">
      NEFISKALIZIRANI PROBNI ISPIS<br/>
      Dokument nije fiskaliziran.
    </div>
  </div>
</body>
</html>`);
  w.document.close();
}

export default function Counter({ userId }: { userId: string }) {
  const [shift, setShift] = useState<Shift | null>(null);
  const [loading, setLoading] = useState(true);
  const [types, setTypes] = useState<PermitType[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [referentName, setReferentName] = useState<string>('Blagajnik');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [closed, setClosed] = useState<CloseResult | null>(null);
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    const [shiftRes, userRes] = await Promise.all([
      supabase
        .from('cash_shifts')
        .select('id, opened_at, opening_cash_cents')
        .eq('cashier_id', userId)
        .is('closed_at', null)
        .maybeSingle(),
      supabase.from('profiles').select('full_name, email').eq('id', userId).maybeSingle(),
    ]);

    if (userRes.data) {
      const p = userRes.data as { full_name?: string | null; email?: string | null };
      setReferentName(p.full_name || p.email || 'Blagajnik');
    }

    if (shiftRes.error) {
      setError(errorText(shiftRes.error, 'Ne mogu učitati smjenu.'));
      setLoading(false);
      return;
    }

    const s = (shiftRes.data as Shift | null) ?? null;
    setShift(s);

    if (s) {
      const [t, p] = await Promise.all([
        supabase
          .from('permit_types')
          .select('id, name, price_cents, currency')
          .eq('active', true)
          .eq('sold_at_counter', true)
          .order('name'),
        supabase
          .from('payments')
          .select(
            'id, created_at, amount_cents, currency, method, receipt_number, status, kind, violation_id, permit_id, permit:permits(plate, is_legal_entity, customer_name, holder_label, company_name, company_address, company_city, company_id_broj, company_pdv_broj, invoice_number, fiscal_receipt_number, payment_method, permit_type:permit_types(name))',
          )
          .eq('shift_id', s.id)
          .order('created_at', { ascending: false }),
      ]);

      if (t.error) setError(errorText(t.error, 'Ne mogu učitati vrste karata.'));
      else if (p.error) setError(errorText(p.error, 'Ne mogu učitati uplate smjene.'));

      setTypes((t.data as PermitType[]) ?? []);
      const rawSales = (p.data as unknown as (Sale & { violation_id?: string | null })[]) ?? [];

      const vIds = [...new Set(rawSales.map((r) => r.violation_id).filter(Boolean))] as string[];
      if (vIds.length > 0) {
        const { data: vData } = await supabase
          .from('violations')
          .select('id, plate, number')
          .in('id', vIds);
        const vMap = new Map((vData ?? []).map((v) => [v.id, { plate: v.plate, number: v.number }]));
        setSales(
          rawSales.map((r) => ({
            ...r,
            violation: r.violation_id ? vMap.get(r.violation_id) ?? null : null,
          })),
        );
      } else {
        setSales(rawSales.map((r) => ({ ...r, violation: null })));
      }
    } else {
      setTypes([]);
      setSales([]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !shift) return <p className="muted">Učitavanje…</p>;

  return (
    <>
      <h1>Blagajna</h1>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <div className="success" role="status">{notice}</div>}
      {closed && <CloseSummary r={closed} />}
      {!shift ? (
        <OpenShift
          onOpened={(msg) => {
            setClosed(null);
            setNotice(msg);
            load();
          }}
          onError={setError}
        />
      ) : (
        <>
          <ShiftBar shift={shift} sales={sales} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14, alignItems: 'start' }}>
            <SellForm
              types={types}
              referentName={referentName}
              onError={setError}
              onOpenInvoice={setInvoiceData}
              onSold={(msg) => {
                setNotice(msg);
                setClosed(null);
                load();
              }}
            />
            <PayViolation
              onError={setError}
              onPaid={(msg) => {
                setNotice(msg);
                setClosed(null);
                load();
              }}
            />
          </div>
          <SalesSection
            sales={sales}
            referentName={referentName}
            onOpenInvoice={setInvoiceData}
          />
          <CloseShift
            onError={setError}
            onClosed={(r) => {
              setClosed(r);
              setNotice(null);
              load();
            }}
          />
        </>
      )}

      {invoiceData && (
        <InvoiceA4 data={invoiceData} onClose={() => setInvoiceData(null)} />
      )}
    </>
  );
}

function CloseSummary({ r }: { r: CloseResult }) {
  const ok = r.difference_cents === 0;
  return (
    <div className="panel" role="status" style={{ borderColor: ok ? '#1b8a2f' : '#b91c1c' }}>
      <h2>Smjena zatvorena</h2>
      <p>Očekivano u blagajni: <strong>{money(r.expected_cents)}</strong> · Izbrojano: <strong>{money(r.counted_cents)}</strong></p>
      <p className={ok ? 'diff-ok' : 'diff-bad'}>
        {ok ? 'Razlike nema.' : `Razlika: ${money(r.difference_cents)} (${r.difference_cents > 0 ? 'višak' : 'manjak'}).`}
      </p>
    </div>
  );
}

function OpenShift({ onOpened, onError }: { onOpened: (msg: string) => void; onError: (m: string | null) => void }) {
  const [amount, setAmount] = useState('0,00');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    const cents = parseMoney(amount);
    if (cents === null) { onError('Upiši iznos u KM, npr. 50,00.'); return; }
    setBusy(true);
    const { error } = await supabase.rpc('open_shift', { p_opening_cents: cents });
    setBusy(false);
    if (error) onError(errorText(error));
    else onOpened('Smjena je otvorena.');
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Otvori smjenu</h2>
      <p className="muted">Prije prodaje upiši koliko gotovine je u blagajni na početku smjene.</p>
      <div className="formgrid">
        <label className="field">Početni iznos (KM)
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Otvaranje…' : 'Otvori smjenu'}</button>
      </div>
    </form>
  );
}

function ShiftBar({ shift, sales }: { shift: Shift; sales: Sale[] }) {
  const ok = sales.filter((s) => s.status === 'succeeded');
  const cash = ok.filter((s) => s.method === 'cash').reduce((a, s) => a + s.amount_cents, 0);
  const card = ok.filter((s) => s.method === 'card').reduce((a, s) => a + s.amount_cents, 0);
  return (
    <div className="cards">
      <div className="card">
        <div className="label">Smjena otvorena</div>
        <div className="value" style={{ fontSize: 16 }}>{dateTime(shift.opened_at)}</div>
      </div>
      <div className="card">
        <div className="label">Početni iznos</div>
        <div className="value">{money(shift.opening_cash_cents)}</div>
      </div>
      <div className="card">
        <div className="label">Gotovina prodana</div>
        <div className="value" style={{ color: '#1b8a2f' }}>{money(cash)}</div>
      </div>
      <div className="card">
        <div className="label">Kartica prodana</div>
        <div className="value" style={{ color: '#1d4e89' }}>{money(card)}</div>
      </div>
      <div className="card">
        <div className="label">Ukupan promet</div>
        <div className="value">{money(cash + card)}</div>
      </div>
      <div className="card" style={{ borderColor: '#1d4e89', background: '#dce4f5' }}>
        <div className="label">Očekivano u blagajni</div>
        <div className="value">{money(shift.opening_cash_cents + cash)}</div>
      </div>
    </div>
  );
}

function SellForm({
  types,
  referentName,
  onSold,
  onError,
  onOpenInvoice,
}: {
  types: PermitType[];
  referentName: string;
  onSold: (msg: string) => void;
  onError: (m: string | null) => void;
  onOpenInvoice: (inv: InvoiceData) => void;
}) {
  const [typeId, setTypeId] = useState('');
  const [plate, setPlate] = useState('');
  const [method, setMethod] = useState<'cash' | 'card'>('cash');
  const [holder, setHolder] = useState('');

  // Pravno lice polja
  const [isLegal, setIsLegal] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyAddress, setCompanyAddress] = useState('');
  const [companyCity, setCompanyCity] = useState('75000 Tuzla');
  const [companyIdBroj, setCompanyIdBroj] = useState('');
  const [companyPdvBroj, setCompanyPdvBroj] = useState('');
  const [invoicePaymentMethod, setInvoicePaymentMethod] = useState<'Virman' | 'Gotovina' | 'Kartica'>('Virman');
  const [fiscalNo, setFiscalNo] = useState('');

  // Brza pretraga postojećih karata i trenutno učitana karta
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResults, setLookupResults] = useState<ExistingPermit[] | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [loadedPermit, setLoadedPermit] = useState<ExistingPermit | null>(null);

  const [busy, setBusy] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const key = useRef(newKey());
  const touch = () => {
    key.current = newKey();
  };

  useEffect(() => {
    if (!typeId && types.length) setTypeId(types[0].id);
  }, [types, typeId]);

  const type = types.find((t) => t.id === typeId);
  const pl = normalizePlate(plate);

  function clearLoaded() {
    setLoadedPermit(null);
    setPlate('');
    setHolder('');
    setIsLegal(false);
    setCompanyName('');
    setCompanyAddress('');
    setCompanyCity('75000 Tuzla');
    setCompanyIdBroj('');
    setCompanyPdvBroj('');
    setFiscalNo('');
    touch();
  }

  async function searchExisting(rawQuery?: string) {
    onError(null);
    const q = (rawQuery ?? lookupQuery).trim();
    if (!q) {
      setLookupResults(null);
      return;
    }
    setLookupBusy(true);
    const cleanPlate = normalizePlate(q);
    const { data, error } = await supabase
      .from('permits')
      .select('*, permit_type:permit_types(name)')
      .or(
        `plate.ilike.%${cleanPlate}%,customer_name.ilike.%${q}%,holder_label.ilike.%${q}%,company_name.ilike.%${q}%`,
      )
      .order('created_at', { ascending: false })
      .limit(8);
    setLookupBusy(false);
    if (error) {
      onError(`Pretraga nije uspjela: ${error.message}`);
      return;
    }
    const rows = (data as unknown as ExistingPermit[]) ?? [];
    if (rows.length === 1) {
      applyRenewal(rows[0]);
      setLookupResults(null);
    } else {
      setLookupResults(rows);
    }
  }

  useEffect(() => {
    const q = lookupQuery.trim();
    if (q.length < 3) {
      setLookupResults(null);
      return;
    }
    const timer = setTimeout(() => {
      searchExisting(q);
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupQuery]);

  function applyRenewal(p: ExistingPermit) {
    setLoadedPermit(p);
    setPlate(p.plate);
    if (p.permit_type_id) setTypeId(p.permit_type_id);

    const legal = Boolean(
      p.is_legal_entity ||
        (p.company_name && p.company_name.trim() !== '') ||
        (p.company_id_broj && p.company_id_broj.trim() !== '') ||
        (p.company_pdv_broj && p.company_pdv_broj.trim() !== ''),
    );

    const labelStr = typeof p.holder_label === 'string' ? p.holder_label.trim() : '';
    const custStr = typeof p.customer_name === 'string' ? p.customer_name.trim() : '';
    const compStr = typeof p.company_name === 'string' ? p.company_name.trim() : '';

    if (legal) {
      setIsLegal(true);
      setCompanyName(compStr || labelStr);
      setHolder(custStr && custStr !== compStr ? custStr : '');
      setCompanyAddress(p.company_address || '');
      setCompanyCity(p.company_city || '75000 Tuzla');
      setCompanyIdBroj(p.company_id_broj || '');
      setCompanyPdvBroj(p.company_pdv_broj || '');
      setFiscalNo(p.fiscal_receipt_number || '');
      if (
        p.payment_method === 'Virman' ||
        p.payment_method === 'Gotovina' ||
        p.payment_method === 'Kartica'
      ) {
        setInvoicePaymentMethod(p.payment_method);
      }
    } else {
      setIsLegal(false);
      setHolder(custStr || labelStr);
      setCompanyName('');
      setCompanyAddress('');
      setCompanyCity('75000 Tuzla');
      setCompanyIdBroj('');
      setCompanyPdvBroj('');
      setFiscalNo(p.fiscal_receipt_number || '');
    }

    setLookupResults(null);
    touch();
  }

  async function saveChangesOnly() {
    if (!loadedPermit) return;
    onError(null);
    if (pl.length < 3 || pl.length > 12) {
      onError('Tablica nije ispravna (3 do 12 slova i brojeva).');
      return;
    }
    if (isLegal && !companyName.trim()) {
      onError('Upiši naziv pravnog lica / firme.');
      return;
    }

    setSavingEdit(true);
    const { data, error } = await supabase
      .from('permits')
      .update({
        plate: pl,
        permit_type_id: typeId || loadedPermit.permit_type_id,
        is_legal_entity: isLegal,
        customer_name: holder.trim() || null,
        holder_label: (isLegal ? companyName.trim() : holder.trim()) || null,
        company_name: isLegal ? companyName.trim() : null,
        company_address: isLegal ? companyAddress.trim() || null : null,
        company_city: isLegal ? companyCity.trim() || null : null,
        company_id_broj: isLegal ? companyIdBroj.trim() || null : null,
        company_pdv_broj: isLegal ? companyPdvBroj.trim() || null : null,
        fiscal_receipt_number: fiscalNo.trim() || loadedPermit.fiscal_receipt_number || null,
        payment_method: isLegal ? invoicePaymentMethod : METHOD_LABEL[method] ?? method,
      })
      .eq('id', loadedPermit.id)
      .select('id');
    setSavingEdit(false);

    if (error) {
      onError(`Izmjena nije sačuvana: ${error.message}`);
      return;
    }
    if (!data || data.length === 0) {
      onError('Izmjena nije upisana (nemaš UPDATE dozvolu / RLS politiku na tabeli permits).');
      return;
    }

    const updated: ExistingPermit = {
      ...loadedPermit,
      plate: pl,
      permit_type_id: typeId || loadedPermit.permit_type_id,
      permit_type: type ? { name: type.name } : loadedPermit.permit_type,
      is_legal_entity: isLegal,
      customer_name: holder.trim() || null,
      holder_label: (isLegal ? companyName.trim() : holder.trim()) || null,
      company_name: isLegal ? companyName.trim() : null,
      company_address: isLegal ? companyAddress.trim() || null : null,
      company_city: isLegal ? companyCity.trim() || null : null,
      company_id_broj: isLegal ? companyIdBroj.trim() || null : null,
      company_pdv_broj: isLegal ? companyPdvBroj.trim() || null : null,
      fiscal_receipt_number: fiscalNo.trim() || loadedPermit.fiscal_receipt_number || null,
      payment_method: isLegal ? invoicePaymentMethod : METHOD_LABEL[method] ?? method,
    };
    setLoadedPermit(updated);
    onSold(`Podaci za kartu ${pl} su uspješno izmijenjeni u bazi (bez nove naplate).`);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    if (!type) { onError('Izaberi vrstu karte.'); return; }
    if (pl.length < 3 || pl.length > 12) { onError('Tablica nije ispravna (3 do 12 slova i brojeva).'); return; }
    if (isLegal && !companyName.trim()) {
      onError('Upiši naziv pravnog lica / firme.');
      return;
    }

    setBusy(true);
    const { data, error } = await supabase.rpc('sell_permit_counter', {
      p_permit_type_id: type.id,
      p_plate: pl,
      p_method: method,
      p_idempotency_key: key.current,
      p_holder: (isLegal ? companyName.trim() : holder.trim()) || null,
    });
    if (error) {
      setBusy(false);
      onError(errorText(error));
      return;
    }

    const permitId = data as string;
    const pay = await supabase
      .from('payments')
      .select('receipt_number')
      .eq('permit_id', permitId)
      .maybeSingle();
    const rn = (pay.data as { receipt_number: string | null } | null)?.receipt_number ?? null;
    const invoiceNum = rn || `1058-${Date.now().toString().slice(-4)}`;

    const { data: updatedRows, error: updateErr } = await supabase
      .from('permits')
      .update({
        is_legal_entity: isLegal,
        customer_name: holder.trim() || null,
        holder_label: (isLegal ? companyName.trim() : holder.trim()) || null,
        company_name: isLegal ? companyName.trim() : null,
        company_address: isLegal ? companyAddress.trim() || null : null,
        company_city: isLegal ? companyCity.trim() || null : null,
        company_id_broj: isLegal ? companyIdBroj.trim() || null : null,
        company_pdv_broj: isLegal ? companyPdvBroj.trim() || null : null,
        invoice_number: isLegal ? invoiceNum : null,
        fiscal_receipt_number: fiscalNo.trim() || rn || null,
        payment_method: isLegal ? invoicePaymentMethod : METHOD_LABEL[method] ?? method,
      })
      .eq('id', permitId)
      .select('id');

    if (updateErr) {
      setBusy(false);
      onError(`Karta je kreirana, ali podaci firme nisu upisani: ${updateErr.message}`);
      return;
    }
    if (!updatedRows || updatedRows.length === 0) {
      setBusy(false);
      onError('Karta je kreirana, ali podaci firme nisu upisani (nedostaje UPDATE RLS politika na tabeli permits).');
      return;
    }
    setBusy(false);

    onSold(
      `${loadedPermit ? 'Karta produžena' : 'Karta izdata'}: ${pl}, ${type.name}, ${money(type.price_cents, type.currency)} (${METHOD_LABEL[method]}).${rn ? ` Račun ${rn}.` : ''}`,
    );

    const today = formatBsDate(new Date());

    if (isLegal) {
      onOpenInvoice({
        invoiceNumber: invoiceNum,
        fiscalNumber: fiscalNo.trim() || rn || undefined,
        issueDate: today,
        deliveryDate: today,
        dueDate: today,
        paymentMethod: invoicePaymentMethod,
        companyName: companyName.trim(),
        companyAddress: companyAddress.trim() || undefined,
        companyCity: companyCity.trim() || undefined,
        companyPdv: companyPdvBroj.trim() || undefined,
        companyId: companyIdBroj.trim() || undefined,
        itemName: type.name,
        periodAndPlate: `${today} · ${pl}`,
        totalWithVat: type.price_cents / 100,
        referentName,
      });
    } else {
      printReceipt(loadedPermit ? 'Potvrda o produženju karte' : 'Potvrda o prodaji karte', [
        ['Račun', rn ?? '—'],
        ['Tablica', pl],
        ['Vrsta karte', type.name],
        ...(holder.trim() ? [['Vlasnik', holder.trim()] as [string, string]] : []),
        ['Način plaćanja', METHOD_LABEL[method] ?? method],
        ['Iznos', money(type.price_cents, type.currency)],
        ['Vrijeme', dateTime(new Date().toISOString())],
      ]);
    }

    clearLoaded();
  }

  return (
    <form className="panel" onSubmit={submit} style={{ margin: 0 }}>
      <h2>Prodaj / produži kartu</h2>

      {/* Pretraga postojeće karte */}
      <div style={{ marginBottom: 14, padding: 10, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Brza pretraga za izmjenu ili produženje (tablica ili ime)</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={lookupQuery}
            onChange={(e) => setLookupQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                searchExisting();
              }
            }}
            placeholder="npr. A88-T-874 ili prezime / firma…"
            style={{ flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
          />
          <button className="btn small" type="button" onClick={() => searchExisting()} disabled={lookupBusy}>
            {lookupBusy ? 'Tražim…' : 'Traži'}
          </button>
        </div>

        {lookupResults && lookupResults.length === 0 && (
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Nema postojeće karte za ovaj upit.</div>
        )}

        {lookupResults && lookupResults.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {lookupResults.map((p) => {
              const displayName =
                p.is_legal_entity
                  ? p.company_name || p.holder_label || 'Pravno lice'
                  : p.customer_name || p.holder_label || 'Bez imena';
              return (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 8px',
                    background: '#fff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                >
                  <div>
                    <strong>{p.plate}</strong> · {p.permit_type?.name ?? 'Karta'}
                    <div className="muted" style={{ fontSize: 11 }}>{displayName}</div>
                  </div>
                  <button className="btn small primary" type="button" onClick={() => applyRenewal(p)}>
                    Učitaj / Produži
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pregled svih trenutnih podataka iz baze za učitanu kartu */}
      {loadedPermit && (
        <div
          style={{
            marginBottom: 14,
            padding: 10,
            background: '#eff6ff',
            border: '1px solid #93c5fd',
            borderRadius: 8,
            fontSize: 12,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <strong style={{ color: '#1e3a8a' }}>Trenutni podaci u bazi: {loadedPermit.plate}</strong>
            <button className="btn small" type="button" onClick={clearLoaded}>
              Odustani
            </button>
          </div>
          <div>
            Karta: <strong>{loadedPermit.permit_type?.name ?? '—'}</strong> · Tip:{' '}
            <strong>{loadedPermit.is_legal_entity ? 'Pravno lice' : 'Fizičko lice'}</strong>
          </div>

          {loadedPermit.is_legal_entity ? (
            <>
              <div>
                Firma: <strong>{loadedPermit.company_name || loadedPermit.holder_label || '—'}</strong>
                {loadedPermit.company_address ? ` · ${loadedPermit.company_address}` : ''}
                {loadedPermit.company_city ? `, ${loadedPermit.company_city}` : ''}
              </div>
              {loadedPermit.customer_name &&
                loadedPermit.customer_name.trim() !==
                  (loadedPermit.company_name || '').trim() && (
                  <div>
                    Kupac (ime i prezime): <strong>{loadedPermit.customer_name}</strong>
                  </div>
                )}
            </>
          ) : (
            <div>
              Kupac: <strong>{loadedPermit.customer_name || loadedPermit.holder_label || 'Bez imena'}</strong>
            </div>
          )}

          {loadedPermit.is_legal_entity && (loadedPermit.company_id_broj || loadedPermit.company_pdv_broj) && (
            <div>
              ID: <strong>{loadedPermit.company_id_broj || '—'}</strong> · PDV:{' '}
              <strong>{loadedPermit.company_pdv_broj || '—'}</strong>
            </div>
          )}
          <div style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: '4px 12px', color: '#334155' }}>
            {loadedPermit.payment_method && (
              <span>Način plaćanja: <strong>{loadedPermit.payment_method}</strong></span>
            )}
            {loadedPermit.invoice_number && (
              <span>A4 račun: <strong>{loadedPermit.invoice_number}</strong></span>
            )}
            {loadedPermit.fiscal_receipt_number && (
              <span>Fiskalni: <strong>{loadedPermit.fiscal_receipt_number}</strong></span>
            )}
            {typeof loadedPermit.status === 'string' && (
              <span>Status: <strong>{loadedPermit.status}</strong></span>
            )}
            {typeof loadedPermit.valid_from === 'string' && (
              <span>Od: <strong>{dateTime(loadedPermit.valid_from)}</strong></span>
            )}
            {typeof loadedPermit.valid_to === 'string' && (
              <span>Do: <strong>{dateTime(loadedPermit.valid_to)}</strong></span>
            )}
            {typeof loadedPermit.created_at === 'string' && (
              <span>Uneseno: <strong>{dateTime(loadedPermit.created_at)}</strong></span>
            )}
          </div>
        </div>
      )}

      {/* Tip kupca: Fizičko / Pravno lice */}
      <div className="radios" role="radiogroup" style={{ marginBottom: 12 }}>
        <label>
          <input type="radio" name="buyerType" checked={!isLegal} onChange={() => setIsLegal(false)} /> Fizičko lice
        </label>
        <label>
          <input type="radio" name="buyerType" checked={isLegal} onChange={() => setIsLegal(true)} /> Pravno lice (A4 račun)
        </label>
      </div>

      {types.length === 0 && (
        <p className="muted">Nema vrsta karata dostupnih za prodaju na blagajni. Admin ih podešava u Cjeniku.</p>
      )}

      <div className="formgrid">
        <label className="field">Vrsta karte
          <select value={typeId} onChange={(e) => { setTypeId(e.target.value); touch(); }}>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name} · {money(t.price_cents, t.currency)}</option>)}
          </select>
        </label>
        <label className="field">Tablica
          <input
            value={plate}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="npr. A12-B-345"
            onChange={(e) => { setPlate(e.target.value); touch(); }}
          />
          {plate && <span className="hint">Upisuje se kao: <strong>{pl || '—'}</strong></span>}
        </label>
        <label className="field">Ime i prezime (nije obavezno)
          <input value={holder} maxLength={80} onChange={(e) => { setHolder(e.target.value); touch(); }} />
        </label>
      </div>

      {isLegal && (
        <div className="formgrid" style={{ marginTop: 10, padding: 10, background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8 }}>
          <label className="field">Naziv firme *
            <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder='npr. O.D. "INTERART"' />
          </label>
          <label className="field">Adresa firme
            <input value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} placeholder="npr. M.M.Dizdara, Stupine B2" />
          </label>
          <label className="field">Grad
            <input value={companyCity} onChange={(e) => setCompanyCity(e.target.value)} />
          </label>
          <label className="field">ID broj (JIB)
            <input value={companyIdBroj} onChange={(e) => setCompanyIdBroj(e.target.value)} />
          </label>
          <label className="field">PDV broj
            <input value={companyPdvBroj} onChange={(e) => setCompanyPdvBroj(e.target.value)} />
          </label>
          <label className="field">Br. fiskalnog računa (opciono)
            <input value={fiscalNo} onChange={(e) => setFiscalNo(e.target.value)} placeholder="npr. 19071" />
          </label>
          <label className="field">Način plaćanja na A4 računu
            <select value={invoicePaymentMethod} onChange={(e) => setInvoicePaymentMethod(e.target.value as 'Virman' | 'Gotovina' | 'Kartica')}>
              <option value="Virman">Virman</option>
              <option value="Gotovina">Gotovina</option>
              <option value="Kartica">Kartica</option>
            </select>
          </label>
        </div>
      )}

      <div className="field" style={{ margin: '12px 0' }}>Evidencija u blagajni
        <div className="radios" role="radiogroup">
          <label><input type="radio" name="method" checked={method === 'cash'} onChange={() => { setMethod('cash'); touch(); }} /> Gotovina</label>
          <label><input type="radio" name="method" checked={method === 'card'} onChange={() => { setMethod('card'); touch(); }} /> Kartica</label>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {loadedPermit && (
          <button
            className="btn"
            type="button"
            disabled={savingEdit || busy}
            onClick={saveChangesOnly}
          >
            {savingEdit ? 'Čuvanje…' : 'Sačuvaj izmjene (bez naplate)'}
          </button>
        )}
        <button className="btn primary" type="submit" disabled={busy || savingEdit || !type}>
          {busy
            ? 'Obrada…'
            : loadedPermit
              ? `Naplati${type ? ' ' + money(type.price_cents, type.currency) : ''} i produži (${isLegal ? 'A4' : 'fiskalni'})`
              : `Naplati${type ? ' ' + money(type.price_cents, type.currency) : ''} i izdaj ${isLegal ? 'A4 račun' : 'kartu'}`}
        </button>
      </div>
      <p className="hint">Probni način: plaćanje i račun nisu fiskalizirani.</p>
    </form>
  );
}

function PayViolation({ onPaid, onError }: { onPaid: (msg: string) => void; onError: (m: string | null) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<ViolationRow[] | null>(null);
  const [method, setMethod] = useState<'cash' | 'card'>('cash');
  const [busy, setBusy] = useState<string | null>(null);
  const keys = useRef<Record<string, string>>({});

  async function search(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    const t = q.trim();
    if (!t) { onError('Upiši tablicu ili broj naloga.'); return; }
    const isNumber = /^n-/i.test(t);
    const { data, error } = await supabase.rpc('find_violations', isNumber ? { p_number: t } : { p_plate: t });
    if (error) { onError(errorText(error)); return; }
    setFound((data as ViolationRow[]) ?? []);
  }

  async function pay(v: ViolationRow) {
    onError(null);
    const k = `${v.id}:${method}`;
    keys.current[k] ??= newKey();
    setBusy(v.id);
    const { data, error } = await supabase.rpc('pay_violation_counter', {
      p_violation_id: v.id,
      p_method: method,
      p_idempotency_key: keys.current[k],
    });
    setBusy(null);
    if (error) { onError(errorText(error)); return; }
    const payRes = await supabase.from('payments').select('receipt_number').eq('id', data as string).maybeSingle();
    const rn = (payRes.data as { receipt_number: string | null } | null)?.receipt_number;
    delete keys.current[k];
    onPaid(`Nalog ${v.number} je plaćen: ${money(v.amount_cents, v.currency)} (${METHOD_LABEL[method]}).${rn ? ` Račun ${rn}.` : ''}`);
    printReceipt('Potvrda o naplati naloga', [
      ['Račun', rn ?? '—'],
      ['Broj naloga', v.number],
      ['Tablica', v.plate],
      ['Prekršaj', v.type_name],
      ['Način plaćanja', METHOD_LABEL[method] ?? method],
      ['Iznos', money(v.amount_cents, v.currency)],
      ['Vrijeme', dateTime(new Date().toISOString())],
    ]);
    setFound((cur) => (cur ?? []).map((x) => (x.id === v.id ? { ...x, status: 'paid' } : x)));
  }

  return (
    <div className="panel" style={{ margin: 0 }}>
      <h2>Naplata prekršajnog naloga</h2>
      <form className="formgrid" onSubmit={search}>
        <label className="field">Tablica ili broj naloga
          <input
            value={q}
            autoComplete="off"
            placeholder="npr. A12-B-345 ili N-2026-000001"
            onChange={(e) => { setQ(e.target.value); setFound(null); }}
          />
        </label>
        <button className="btn" type="submit">Traži</button>
      </form>
      {found && found.length === 0 && <p className="muted">Nema naloga za ovaj upit.</p>}
      {found && found.length > 0 && (
        <>
          <div className="field" style={{ margin: '12px 0' }}>Način plaćanja
            <div className="radios" role="radiogroup">
              <label><input type="radio" name="vmethod" checked={method === 'cash'} onChange={() => setMethod('cash')} /> Gotovina</label>
              <label><input type="radio" name="vmethod" checked={method === 'card'} onChange={() => setMethod('card')} /> Kartica</label>
            </div>
          </div>
          <div className="tablewrap">
            <table>
              <thead><tr><th>Broj</th><th>Izdat</th><th>Tablica</th><th>Prekršaj</th><th className="num">Iznos</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {found.map((v) => (
                  <tr key={v.id}>
                    <td>{v.number}</td>
                    <td>{dateTime(v.issued_at)}</td>
                    <td><strong>{v.plate}</strong></td>
                    <td>{v.type_name}</td>
                    <td className="num">{money(v.amount_cents, v.currency)}</td>
                    <td><span className={`badge${violationBadge(v.status)}`}>{VIOLATION_STATUS[v.status] ?? v.status}</span></td>
                    <td>
                      {v.status === 'issued' && (
                        <button className="btn small primary" disabled={busy !== null} onClick={() => pay(v)}>
                          {busy === v.id ? 'Naplata…' : `Naplati ${money(v.amount_cents, v.currency)}`}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function SalesSection({
  sales,
  referentName,
  onOpenInvoice,
}: {
  sales: Sale[];
  referentName: string;
  onOpenInvoice: (inv: InvoiceData) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter((s) =>
      (s.permit?.plate ?? s.violation?.plate ?? '').toLowerCase().includes(q) ||
      (s.permit?.company_name ?? '').toLowerCase().includes(q) ||
      (s.permit?.customer_name ?? s.permit?.holder_label ?? '').toLowerCase().includes(q) ||
      (s.receipt_number ?? '').toLowerCase().includes(q) ||
      (s.violation?.number ?? '').toLowerCase().includes(q) ||
      (s.permit?.permit_type?.name ?? '').toLowerCase().includes(q),
    );
  }, [sales, search]);

  function exportCsv() {
    const head = ['Vrijeme', 'Tablica', 'Kupac / Firma', 'Usluga / Karta', 'Način', 'Iznos KM', 'Račun', 'Status'];
    const body = filtered.map((s) => [
      dateTime(s.created_at),
      s.permit?.plate ?? s.violation?.plate ?? '',
      s.permit?.is_legal_entity ? s.permit?.company_name ?? '' : s.permit?.customer_name ?? s.permit?.holder_label ?? '',
      s.kind === 'violation'
        ? `Prekršajni nalog${s.violation?.number ? ` (${s.violation.number})` : ''}`
        : s.permit?.permit_type?.name ?? '',
      s.method ? METHOD_LABEL[s.method] ?? s.method : '',
      (s.amount_cents / 100).toFixed(2).replace('.', ','),
      s.receipt_number ?? '',
      s.status,
    ]);
    download(`smjena-prodaja-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([head, ...body]));
  }

  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Prodaja u ovoj smjeni ({filtered.length})</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pretraga (tablica / firma / račun)…"
            style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid #cbd5e1' }}
          />
          <button className="btn small" type="button" onClick={exportCsv} disabled={filtered.length === 0}>
            Izvezi (CSV)
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty tablewrap">Nema prodaje za ovaj upit.</div>
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Vrijeme</th>
                <th>Tablica</th>
                <th>Karta / Nalog</th>
                <th>Način</th>
                <th className="num">Iznos</th>
                <th>Račun</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const plate = s.permit?.plate ?? s.violation?.plate ?? '—';
                const serviceLabel =
                  s.kind === 'violation'
                    ? `Prekršajni nalog${s.violation?.number ? ` (${s.violation.number})` : ''}`
                    : s.permit?.permit_type?.name ?? '—';

                return (
                  <tr key={s.id}>
                    <td>{dateTime(s.created_at)}</td>
                    <td>
                      <strong>{plate}</strong>
                      {s.permit?.company_name && <div className="muted" style={{ fontSize: 11 }}>{s.permit.company_name}</div>}
                    </td>
                    <td>{serviceLabel}</td>
                    <td>{s.method ? METHOD_LABEL[s.method] ?? s.method : '—'}</td>
                    <td className="num">{money(s.amount_cents, s.currency)}</td>
                    <td>{s.receipt_number ?? '—'}</td>
                    <td style={{ whiteSpace: 'nowrap', display: 'flex', gap: 4 }}>
                      <button
                        className="btn small"
                        type="button"
                        onClick={() =>
                          printReceipt(s.kind === 'violation' ? 'Potvrda o naplati naloga' : 'Potvrda o prodaji karte', [
                            ['Račun', s.receipt_number ?? '—'],
                            ...(s.violation?.number ? [['Broj naloga', s.violation.number] as [string, string]] : []),
                            ['Tablica', plate],
                            ['Usluga', serviceLabel],
                            ['Način plaćanja', s.method ? METHOD_LABEL[s.method] ?? s.method : '—'],
                            ['Iznos', money(s.amount_cents, s.currency)],
                            ['Vrijeme', dateTime(s.created_at)],
                          ])
                        }
                      >
                        Štampaj
                      </button>
                      {s.kind !== 'violation' && s.permit && (
                        <button
                          className="btn small"
                          type="button"
                          onClick={() => {
                            const dt = formatBsDate(new Date(s.created_at));
                            onOpenInvoice({
                              invoiceNumber: s.permit?.invoice_number || s.receipt_number || '1058-0001',
                              fiscalNumber: s.permit?.fiscal_receipt_number || s.receipt_number || undefined,
                              issueDate: dt,
                              deliveryDate: dt,
                              dueDate: dt,
                              paymentMethod: s.permit?.payment_method || (s.method ? METHOD_LABEL[s.method] ?? s.method : 'Gotovina'),
                              companyName: s.permit?.company_name || s.permit?.customer_name || s.permit?.holder_label || 'Fizičko lice',
                              companyAddress: s.permit?.company_address || undefined,
                              companyCity: s.permit?.company_city || undefined,
                              companyPdv: s.permit?.company_pdv_broj || undefined,
                              companyId: s.permit?.company_id_broj || undefined,
                              itemName: serviceLabel,
                              periodAndPlate: `${dt} · ${plate}`,
                              totalWithVat: s.amount_cents / 100,
                              referentName,
                            });
                          }}
                        >
                          A4
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CloseShift({ onClosed, onError }: { onClosed: (r: CloseResult) => void; onError: (m: string | null) => void }) {
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    onError(null);
    const cents = parseMoney(counted);
    if (cents === null) { onError('Upiši izbrojani iznos u KM, npr. 120,50.'); return; }
    if (!window.confirm(`Zatvoriti smjenu s izbrojanih ${centsToInput(cents)} KM? Poslije toga se ne može dodati prodaja u ovu smjenu.`)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('close_shift', { p_counted_cents: cents, p_note: note.trim() || null });
    setBusy(false);
    if (error) { onError(errorText(error)); return; }
    const row = (data as CloseResult[])[0];
    onClosed(row);
  }
  return (
    <form className="panel" onSubmit={submit} style={{ marginTop: 18 }}>
      <h2>Zatvori smjenu</h2>
      <p className="muted">Izbroji gotovinu u blagajni i upiši iznos. Sistem računa razliku. Kartična plaćanja se ne broje.</p>
      <div className="formgrid">
        <label className="field">Izbrojano u blagajni (KM)
          <input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
        </label>
        <label className="field">Napomena (nije obavezno)
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button className="btn danger" type="submit" disabled={busy}>{busy ? 'Zatvaranje…' : 'Zatvori smjenu'}</button>
      </div>
    </form>
  );
}