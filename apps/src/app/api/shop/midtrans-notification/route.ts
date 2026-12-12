import { NextResponse } from 'next/server';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';
import {
  getMidtransConfig,
  getMidtransTransactionStatus,
  isGrossAmountEqual,
  resolveMidtransStatusDecision,
  verifyMidtransSignature,
} from '@/lib/midtransServer';
import {
  creditOrderAtomically,
  getOrderById,
  markOrderFailed,
  reverseOrderAtomically,
} from '@/lib/shopDb';

interface MidtransNotificationBody {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
}

/**
 * Webhook publik Midtrans Core API (tanpa auth Firebase, tanpa CORS lebar).
 * Memverifikasi SHA512 signature secara constant-time, mencocokkan gross_amount,
 * mengonfirmasi ke GET /v2/{order_id}/status, dan mengkredit secara atomik.
 */
export async function POST(request: Request) {
  try {
    const rawText = await request.text();
    let payload: MidtransNotificationBody;
    try {
      payload = JSON.parse(rawText) as MidtransNotificationBody;
    } catch {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransPayloadInvalid), { status: 400 });
    }

    const orderId = typeof payload.order_id === 'string' ? payload.order_id.trim() : '';
    const statusCode = typeof payload.status_code === 'string' ? payload.status_code.trim() : '';
    const grossAmount = typeof payload.gross_amount === 'string' ? payload.gross_amount.trim() : '';
    const signatureKey = typeof payload.signature_key === 'string' ? payload.signature_key.trim() : '';

    const { serverKey } = getMidtransConfig();
    if (!verifyMidtransSignature(orderId, statusCode, grossAmount, signatureKey, serverKey)) {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransSignatureInvalid), { status: 403 });
    }

    const order = getOrderById(orderId);
    if (!order) {
      return NextResponse.json({ ok: true, ignored: 'order_not_found' }, { status: 200 });
    }

    if (!isGrossAmountEqual(order.gross_amount, grossAmount)) {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransAmountMismatch), { status: 400 });
    }

    // Konfirmasi status transaksi langsung ke server Midtrans
    const verifiedStatus = await getMidtransTransactionStatus(orderId);
    if (verifiedStatus.order_id && verifiedStatus.order_id !== order.order_id) {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransOrderMismatch), { status: 400 });
    }
    if (verifiedStatus.currency && verifiedStatus.currency.toUpperCase() !== 'IDR') {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransCurrencyUnsupported), { status: 400 });
    }
    if (!isGrossAmountEqual(order.gross_amount, verifiedStatus.gross_amount)) {
      return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransAmountMismatch), { status: 400 });
    }

    const decision = resolveMidtransStatusDecision(
      verifiedStatus.transaction_status,
      verifiedStatus.fraud_status,
    );

    if (decision === 'credit') {
      creditOrderAtomically(orderId, verifiedStatus.transaction_status || 'settlement');
    } else if (decision === 'reverse') {
      reverseOrderAtomically(orderId, verifiedStatus.transaction_status || 'refund');
    } else if (decision === 'fail') {
      const failStatus =
        (verifiedStatus.transaction_status || '').toLowerCase() === 'capture' &&
        (verifiedStatus.fraud_status || '').toLowerCase() === 'deny'
          ? 'deny'
          : verifiedStatus.transaction_status || 'failed';
      markOrderFailed(orderId, failStatus);
    }

    // Selalu balas 200 setelah diproses agar Midtrans tidak retry tanpa henti
    return NextResponse.json({ ok: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.midtransNotificationFailed), { status: 500 });
  }
}
