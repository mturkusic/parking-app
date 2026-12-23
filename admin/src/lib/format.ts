export function money(cents: number | null | undefined, currency = 'BAM'): string {
  const v = (cents ?? 0) / 100;
  // 'de-DE' daje isti zapis kao kod nas (9.700,00) u svakom pregledniku
  const s = v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${s} ${currency === 'BAM' ? 'KM' : currency}`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('de-DE', {
    timeZone: 'Europe/Sarajevo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Vrijednost za <input type="date"> (lokalni datum). */
export function toInputDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromInputDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const STATUS_LABEL: Record<string, string> = {
  succeeded: 'Plaćeno',
  refunded: 'Vraćeno',
  failed: 'Neuspjelo',
  pending: 'U obradi',
};

export const CHANNEL_LABEL: Record<string, string> = {
  app: 'Aplikacija',
  web: 'Web',
  cashier: 'Blagajna',
};

export const METHOD_LABEL: Record<string, string> = { card: 'Kartica', cash: 'Gotovina' };

export const FISCAL_LABEL: Record<string, string> = {
  not_fiscalized: 'Nije fiskalizirano',
  fiscalized: 'Fiskalizirano',
  failed: 'Greška fiskalizacije',
};

export const ROLE_LABEL: Record<string, string> = {
  user: 'Vozač',
  inspector: 'Kontrolor',
  cashier: 'Blagajnik',
  finance: 'Finansije',
  admin: 'Administrator',
};

/** CSV za Excel: separator ';', UTF-8 BOM, zaštita od formula ("=", "+", "-", "@"). */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
}

export function download(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** "12,50" ili "12.5" -> 1250 feninga; neispravan unos -> null. */
export function parseMoney(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}

export function centsToInput(c: number): string {
  return (c / 100).toFixed(2).replace('.', ',');
}

/** Ista pravila kao baza: samo velika slova i brojevi. */
export function normalizePlate(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function newKey(): string {
  return crypto.randomUUID();
}
