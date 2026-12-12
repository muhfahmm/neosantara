import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { creditOrderAtomically, getOrderByIdForOwner, markOrderFailed } from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';
import {
  getMidtransTransactionStatus,
  isGrossAmountEqual,
  resolveMidtransStatusDecision,
  type ClientPaymentPayload,
} from '@/lib/midtransServer';

const MIDTRANS_STATUS_COOLDOWN_MS = 3_000;
const statusSyncCooldown = new Map<string, number>();

export async function GET(
  request: Request,
  context: { params: Promise<{ orderId: string }> },
) {
  try {
    const { uid } = await requireUser(request);
    const { orderId } = await context.params;
    const cleanId = (orderId || '').trim();
    if (!cleanId) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.orderNotFound),
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    let order = getOrderByIdForOwner(cleanId, uid);
    if (!order) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.orderNotFound),
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    // Jika masih pending, sinkronkan langsung ke Midtrans /v2/{order_id}/status
    // sehingga pembayaran tetap terdeteksi meski webhook belum masuk (mis. di localhost sandbox).
    // SEC-003: Cooldown 3 detik per order_id sebelum memanggil Midtrans /v2/{order_id}/status
    const nowMs = Date.now();
    const lastSyncMs = statusSyncCooldown.get(order.order_id) ?? 0;
    if (order.status === 'pending' && order.credited === 0 && nowMs - lastSyncMs >= MIDTRANS_STATUS_COOLDOWN_MS) {
      statusSyncCooldown.set(order.order_id, nowMs);
      try {
        const verified = await getMidtransTransactionStatus(order.order_id);
        const orderIdOk = !verified.order_id || verified.order_id === order.order_id;
        const currencyOk = !verified.currency || verified.currency.toUpperCase() === 'IDR';
        if (orderIdOk && currencyOk && isGrossAmountEqual(order.gross_amount, verified.gross_amount)) {
          const decision = resolveMidtransStatusDecision(
            verified.transaction_status,
            verified.fraud_status,
          );
          if (decision === 'credit') {
            creditOrderAtomically(order.order_id, verified.transaction_status || 'settlement');
            order = getOrderByIdForOwner(cleanId, uid) ?? order;
          } else if (decision === 'fail') {
            const failStatus =
              (verified.transaction_status || '').toLowerCase() === 'capture' &&
              (verified.fraud_status || '').toLowerCase() === 'deny'
                ? 'deny'
                : verified.transaction_status || 'failed';
            markOrderFailed(order.order_id, failStatus);
            order = getOrderByIdForOwner(cleanId, uid) ?? order;
          }
        }
      } catch {
        // Jika Midtrans sedang tidak terjangkau, kembalikan status DB saat ini
      }
    }

    let payment: ClientPaymentPayload | null = null;
    if (order.payment_payload) {
      try {
        payment = JSON.parse(order.payment_payload) as ClientPaymentPayload;
      } catch {
        payment = null;
      }
    }

    return NextResponse.json(
      {
        orderId: order.order_id,
        packageId: order.package_id,
        itemType: order.item_type,
        amount: order.amount,
        bonus: order.bonus,
        grossAmount: order.gross_amount,
        status: order.status,
        credited: order.credited === 1,
        expiresAt: order.expires_at,
        payment,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      createApiErrorPayload(API_ERROR_CODES.orderStatusLoadFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
