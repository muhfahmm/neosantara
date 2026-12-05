import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/serverAuth';
import { FirebaseRequestAuthError } from '@/lib/firebaseAdmin';
import { spendGemsFromWalletAtomically } from '@/lib/shopDb';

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
        { error: parsed.error.issues[0]?.message || 'Permintaan pemakaian Gems tidak valid.' },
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
          error: 'Saldo Gems di Dompet Akun tidak mencukupi.',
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
        { error: 'Spend ID sudah digunakan untuk nominal berbeda.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (!result.ok) {
      return NextResponse.json(
        { error: 'Spend ID tidak valid.' },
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
      { error: 'Gagal memotong saldo Gems.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
