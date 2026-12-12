import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { spendGemsFromWalletAtomically } from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

const SpendGemsSchema = z
  .object({
    amount: z.number().int().positive().max(10_000_000),
    spendId: z.string().trim().min(4).max(128),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = SpendGemsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.gemsRequestInvalid),
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = spendGemsFromWalletAtomically({
      uid,
      amount: parsed.data.amount,
      spendId: parsed.data.spendId,
    });

    if (result.insufficientBalance) {
      return NextResponse.json(
        {
          ...createApiErrorPayload(API_ERROR_CODES.gemsBalanceInsufficient),
          wallet: {
            uid: result.wallet.uid,
            neo: result.wallet.neo,
            gems: result.wallet.gems,
            updatedAt: result.wallet.updated_at,
          },
        },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (result.amountMismatch) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.gemsSpendConflict),
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (!result.ok) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.gemsSpendIdInvalid),
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      {
        spentNow: result.spentNow,
        alreadySpent: Boolean(result.alreadySpent),
        spentAmount: result.spentAmount,
        wallet: {
          uid: result.wallet.uid,
          neo: result.wallet.neo,
          gems: result.wallet.gems,
          updatedAt: result.wallet.updated_at,
        },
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
      createApiErrorPayload(API_ERROR_CODES.gemsSpendFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
