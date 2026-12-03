import crypto from 'node:crypto';
import type { ShopCatalogItem } from './shopCatalog';

export type SupportedPaymentType = 'qris' | 'gopay' | 'shopeepay' | 'bank_transfer';
export type SupportedBank = 'bca' | 'bni' | 'bri' | 'permata' | 'cimb';

export interface ClientPaymentPayload {
  paymentType: SupportedPaymentType;
  bank?: SupportedBank;
  qrString?: string;
  qrImageUrl?: string;
  vaNumber?: string;
  vaBank?: string;
  deeplinkUrl?: string;
  expiryTime?: string;
}

export interface MidtransChargeInput {
  orderId: string;
  pkg: ShopCatalogItem;
  paymentType: SupportedPaymentType;
  bank?: SupportedBank;
  uid: string;
  expiryMinutes?: number;
}

export interface MidtransStatusResponse {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  payment_type?: string;
  expiry_time?: string;
  qr_string?: string;
  permata_va_number?: string;
  va_numbers?: Array<{ bank?: string; va_number?: string }>;
  actions?: Array<{ name?: string; url?: string }>;
}

export function getMidtransConfig(): { serverKey: string; apiBase: string; isProduction: boolean } {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
  const isProduction = (process.env.MIDTRANS_IS_PRODUCTION || 'false').trim().toLowerCase() === 'true';
  const defaultBase = isProduction ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
  const apiBase = (process.env.MIDTRANS_API_BASE || defaultBase).trim().replace(/\/+$/, '');

  if (!serverKey) {
    throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi di server.');
  }
  return { serverKey, apiBase, isProduction };
}

function buildBasicAuthHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`, 'utf8').toString('base64')}`;
}

export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): string {
  return crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`, 'utf8')
    .digest('hex');
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  signatureKey: string,
  serverKey: string,
): boolean {
  if (!orderId || !statusCode || !grossAmount || !signatureKey || !serverKey) {
    return false;
  }
  const expected = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(signatureKey.trim().toLowerCase(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function isGrossAmountEqual(expectedInt: number, received: string | number | undefined): boolean {
  if (received === undefined || received === null) return false;
  const parsed = typeof received === 'number' ? received : Number.parseFloat(String(received).trim());
  if (!Number.isFinite(parsed)) return false;
  return Math.round(parsed) === expectedInt && Math.abs(parsed - expectedInt) < 0.001;
}

export function extractSafeClientPayload(
  raw: MidtransStatusResponse,
  paymentType: SupportedPaymentType,
  bank?: SupportedBank,
): ClientPaymentPayload {
  const actions = Array.isArray(raw.actions) ? raw.actions : [];
  const qrAction = actions.find((a) => a.name === 'generate-qr-code' || a.name === 'generate-qr-code-v2');
  const deeplinkAction = actions.find((a) => a.name === 'deeplink-redirect');

  const firstVa = Array.isArray(raw.va_numbers) && raw.va_numbers.length > 0 ? raw.va_numbers[0] : undefined;
  const vaNumber = raw.permata_va_number || firstVa?.va_number;
  const vaBank = raw.permata_va_number ? 'permata' : firstVa?.bank || bank;

  return {
    paymentType,
    ...(bank ? { bank } : {}),
    ...(raw.qr_string ? { qrString: raw.qr_string } : {}),
    ...(qrAction?.url ? { qrImageUrl: qrAction.url } : {}),
    ...(vaNumber ? { vaNumber } : {}),
    ...(vaBank ? { vaBank } : {}),
    ...(deeplinkAction?.url ? { deeplinkUrl: deeplinkAction.url } : {}),
    ...(raw.expiry_time ? { expiryTime: raw.expiry_time } : {}),
  };
}

export async function chargeMidtransCore(input: MidtransChargeInput): Promise<{
  raw: MidtransStatusResponse;
  clientPayload: ClientPaymentPayload;
}> {
  const { serverKey, apiBase } = getMidtransConfig();
  const expiryMinutes = input.expiryMinutes ?? 30;
  const shortUid = input.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'player';

  const body: Record<string, unknown> = {
    payment_type: input.paymentType === 'bank_transfer' && input.bank === 'permata' ? 'permata' : input.paymentType,
    transaction_details: {
      order_id: input.orderId,
      gross_amount: Math.round(input.pkg.idrPrice),
    },
    item_details: [
      {
        id: input.pkg.packageId,
        price: Math.round(input.pkg.idrPrice),
        quantity: 1,
        name: input.pkg.name.slice(0, 50),
      },
    ],
    customer_details: {
      first_name: `Pemain ${shortUid}`,
      email: `${shortUid}@neosantara.local`,
    },
    custom_expiry: {
      expiry_duration: expiryMinutes,
      unit: 'minute',
    },
  };

  if (input.paymentType === 'bank_transfer' && input.bank && input.bank !== 'permata') {
    body.bank_transfer = { bank: input.bank };
  } else if (input.paymentType === 'qris') {
    body.qris = { acquirer: 'gopay' };
  } else if (input.paymentType === 'gopay') {
    body.gopay = { enable_callback: false };
  } else if (input.paymentType === 'shopeepay') {
    const callbackUrl =
      (process.env.MIDTRANS_CALLBACK_URL || '').trim() || 'https://simulator.sandbox.midtrans.com';
    body.shopeepay = { callback_url: callbackUrl };
  }

  const response = await fetch(`${apiBase}/v2/charge`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: buildBasicAuthHeader(serverKey),
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => ({}))) as MidtransStatusResponse & { status_message?: string };
  if (!response.ok || (data.status_code && !data.status_code.startsWith('2'))) {
    throw new Error(data.status_message || `Midtrans charge gagal (HTTP ${response.status}).`);
  }

  return {
    raw: data,
    clientPayload: extractSafeClientPayload(data, input.paymentType, input.bank),
  };
}

export async function getMidtransTransactionStatus(orderId: string): Promise<MidtransStatusResponse> {
  const { serverKey, apiBase } = getMidtransConfig();
  const response = await fetch(`${apiBase}/v2/${encodeURIComponent(orderId)}/status`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: buildBasicAuthHeader(serverKey),
    },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Midtrans status check gagal (HTTP ${response.status}).`);
  }
  return (await response.json()) as MidtransStatusResponse;
}

export type OrderFinalDecision = 'credit' | 'fail' | 'pending';

export function resolveMidtransStatusDecision(
  transactionStatus?: string,
  fraudStatus?: string,
): OrderFinalDecision {
  const tx = (transactionStatus || '').toLowerCase();
  const fraud = (fraudStatus || '').toLowerCase();
  if (tx === 'settlement') return 'credit';
  if (tx === 'capture') {
    if (!fraud || fraud === 'accept') return 'credit';
    if (fraud === 'deny') return 'fail';
    return 'pending';
  }
  if (tx === 'expire' || tx === 'cancel' || tx === 'deny' || tx === 'failure') {
    return 'fail';
  }
  return 'pending';
}
