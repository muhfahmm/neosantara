import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { claimNeoFromWalletAtomically } from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

const ClaimNeoSchema = z
  .object({
    amount: z.number().int().positive().max(1_000_000_000),
    claimId: z.string().trim().min(4).max(128),
    saveId: z.string().trim().max(128).optional(),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = ClaimNeoSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.neoClaimRequestInvalid),
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = claimNeoFromWalletAtomically({
      uid,
      amount: parsed.data.amount,
      claimId: parsed.data.claimId,
      saveId: parsed.data.saveId ?? null,
    });

    if (result.insufficientBalance) {
      return NextResponse.json(
        {
          ...createApiErrorPayload(API_ERROR_CODES.neoBalanceInsufficient),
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
        createApiErrorPayload(API_ERROR_CODES.neoClaimConflict),
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (!result.ok) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.neoClaimIdInvalid),
        { status: 403, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      {
        creditedNow: result.creditedNow,
        alreadyClaimed: Boolean(result.alreadyClaimed),
        claimedAmount: result.claimedAmount,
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
      createApiErrorPayload(API_ERROR_CODES.neoClaimFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
