import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { confirmPendingNeoCredit } from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

const ConfirmNeoSchema = z
  .object({
    claimId: z.string().trim().min(4).max(128),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = ConfirmNeoSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.neoConfirmRequestInvalid),
        { status: 400, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    const result = confirmPendingNeoCredit(uid, parsed.data.claimId);
    if (!result.confirmed) {
      return NextResponse.json(
        createApiErrorPayload(API_ERROR_CODES.neoClaimNotFound),
        { status: 404, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    return NextResponse.json(
      { ok: true, alreadyApplied: result.alreadyApplied },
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
      createApiErrorPayload(API_ERROR_CODES.neoConfirmFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
