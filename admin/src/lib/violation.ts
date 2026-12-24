export type ViolationRow = {
  id: string; number: string; plate: string; zone_code: string; type_name: string;
  amount_cents: number; currency: string; status: string; issued_at: string; note: string | null;
};

export const VIOLATION_STATUS: Record<string, string> = { issued: 'Izdat', paid: 'Plaćen', cancelled: 'Poništen' };
export function violationBadge(status: string): string {
  return status === 'paid' ? '' : status === 'issued' ? ' warn' : ' bad';
}
