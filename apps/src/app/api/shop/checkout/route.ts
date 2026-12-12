import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { getActiveShopPackage } from '@/lib/shopCatalog';
import {
  chargeMidtransCore,
  normalizeMidtransExpiryToIsoUtc,
  type SupportedBank,
  type SupportedPaymentType,
} from '@/lib/midtransServer';
import {
  countActivePendingOrders,
  createPendingOrder,
  hasActiveEntitlement,
  markOrderFailed,
  updateOrderPaymentPayload,
} from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

const MAX_PENDING_ORDERS = 3;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 5;

const checkoutRateBuckets = new Map<string, number[]>();

function isRateLimited(uid: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const recent = (checkoutRateBuckets.get(uid) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    checkoutRateBuckets.set(uid, recent);
    return true;
  }
  recent.push(now);
  checkoutRateBuckets.set(uid, recent);
  return false;
}

const CheckoutSchema = z
  .object({
    packageId: z.string().trim().min(1).max(64),
    paymentType: z.enum(['qris', 'gopay', 'shopeepay', 'bank_transfer']),
    bank: z.enum(['bca', 'bni', 'bri', 'permata', 'cimb']).optional(),
  })
  .strict()
  .refine((val) => val.paymentType !== 'bank_transfer' || Boolean(val.bank), {
    path: ['bank'],
  });

function generateOrderId(uid: string): string {
  const shortUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || 'USR';
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `NEO-${shortUid}-${ts}-${rand}`;
}

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);

    if (isRateLimited(uid)) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.checkoutRateLimited),
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = CheckoutSchema.safeParse(rawBody);
    if (!parsed.success) {
      const bankRequired = parsed.error.issues.some(
        (issue) => issue.code === 'custom' && issue.path.includes('bank'),
      );
      return NextResponse.json(
        createApiErrorPayload(
          bankRequired ? API_ERROR_CODES.checkoutBankRequired : API_ERROR_CODES.checkoutInvalid,
        ),
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const { packageId, paymentType, bank } = parsed.data;
    const pkg = getActiveShopPackage(packageId);
    if (!pkg) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.checkoutPackageUnavailable),
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (pkg.type === 'premium' && pkg.packageId.startsWith('premium_')) {
      const itemId = pkg.packageId.slice('premium_'.length);
      if (hasActiveEntitlement(uid, itemId)) {
        return NextResponse.json(
          createApiErrorPayload(API_ERROR_CODES.checkoutItemAlreadyOwned),
          { status: 409, headers: { 'Cache-Control': 'no-store' } },
        );
      }
    }

    const activePending = countActivePendingOrders(uid);
    if (activePending >= MAX_PENDING_ORDERS) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.checkoutPendingLimit, { max: MAX_PENDING_ORDERS }),
        { status: 429, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const orderId = generateOrderId(uid);
    const expiryDate = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    createPendingOrder({
      orderId,
      uid,
      packageId: pkg.packageId,
      itemType: pkg.type,
      amount: pkg.amount,
      bonus: pkg.bonus,
      grossAmount: pkg.idrPrice,
      paymentType: paymentType as SupportedPaymentType,
      bank: bank as SupportedBank | undefined,
      expiresAt: expiryDate,
    });

    try {
      const { clientPayload } = await chargeMidtransCore({
        orderId,
        pkg,
        paymentType: paymentType as SupportedPaymentType,
        bank: bank as SupportedBank | undefined,
        uid,
        expiryMinutes: 30,
      });

      const resolvedExpiry = normalizeMidtransExpiryToIsoUtc(clientPayload.expiryTime, expiryDate);
      updateOrderPaymentPayload(orderId, clientPayload, resolvedExpiry);

      return NextResponse.json(
        {
          orderId,
          packageId: pkg.packageId,
          itemType: pkg.type,
          amount: pkg.amount,
          bonus: pkg.bonus,
          grossAmount: pkg.idrPrice,
          status: 'pending',
          expiresAt: resolvedExpiry,
          payment: clientPayload,
        },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    } catch {
      markOrderFailed(orderId, 'charge_failed');
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.checkoutPaymentFailed),
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  } catch (error) {
    if (error instanceof FirebaseRequestAuthError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      createApiErrorPayload(API_ERROR_CODES.checkoutFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
