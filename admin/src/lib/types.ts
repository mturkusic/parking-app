export type PaymentRow = {
  id: string;
  created_at: string;
  kind: string;
  plate: string | null;
  description: string | null;
  amount_cents: number;
  currency: string;
  method: string | null;
  channel: string;
  status: string;
  receipt_number: string | null;
  fiscal_status: string | null;
  buyer_email: string | null;
  cashier_id: string | null;
};

export type SummaryRow = {
  revenue_cents: number;
  payments_count: number;
  cash_cents: number;
  card_cents: number;
  active_sessions: number;
  active_permits: number;
};
