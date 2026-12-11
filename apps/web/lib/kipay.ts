import { HttpError } from '@/lib/response';

/**
 * Klien gateway QRIS sisi server. Hanya dipakai di route handler, tidak pernah di klien:
 * API key bersifat rahasia walau prefiks `pub`.
 */
const BASE = 'https://api.kipay.biz.id';

export interface KipayTxn {
  trx_id: string;
  amount: number;
  status: string; // pending | paid | expired | cancelled | failed (dari gateway QRIS)
  qr_url: string;
  qr_payload: string;
  expires_at: string;
  matched_at: string | null;
  cancel_token?: string;
}

function apiKey(): string {
  const key = process.env.KIPAY_API_KEY?.trim();
  if (!key) throw new HttpError('Layanan pembayaran QRIS belum dikonfigurasi di server.', 503);
  return key;
}

async function kipayFetch(path: string, init?: RequestInit): Promise<KipayTxn> {
  const res = await fetch(`${BASE}/api/pay/${apiKey()}${path}`, {
    ...init,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    cache: 'no-store'
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Gateway QRIS ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as KipayTxn;
}

export function createKipayTransaction(amount: number, note: string): Promise<KipayTxn> {
  return kipayFetch('/transactions', { method: 'POST', body: JSON.stringify({ amount, note }) });
}

export function getKipayTransaction(trxId: string): Promise<KipayTxn> {
  return kipayFetch(`/transactions/${trxId}`, { method: 'GET' });
}

/** Status gateway QRIS → status pembayaran internal (pending | paid | failed). */
export function mapKipayStatus(txn: KipayTxn): 'pending' | 'paid' | 'failed' {
  if (txn.status === 'paid' || txn.matched_at) return 'paid';
  if (['expired', 'cancelled', 'canceled', 'failed'].includes(txn.status)) return 'failed';
  return 'pending';
}
