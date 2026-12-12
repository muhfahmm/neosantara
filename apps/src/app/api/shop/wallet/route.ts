import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { getActiveEntitlementsForUser, getOrCreateWallet, getPendingNeoCreditsForUser } from '@/lib/shopDb';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

export async function GET(request: Request) {
  try {
    const { uid } = await requireUser(request);
    const wallet = getOrCreateWallet(uid);
    const entitlements = getActiveEntitlementsForUser(uid);
    const pendingNeoCredits = getPendingNeoCreditsForUser(uid);
    return NextResponse.json(
      {
        uid: wallet.uid,
        neo: wallet.neo,
        gems: wallet.gems,
        entitlements,
        pendingNeoCredits,
        updatedAt: wallet.updated_at,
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
      createApiErrorPayload(API_ERROR_CODES.walletLoadFailed),
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
