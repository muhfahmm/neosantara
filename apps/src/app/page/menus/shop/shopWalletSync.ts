'use client';

import { fetchWithFirebaseAuth } from '@/lib/firebaseClient';
import { resolveApiUrl } from '@/lib/apiHelper';
import { gameStateStorage } from '@/app/logic/gameStateStorage';
import { syncPremiumItemsFromServer } from './premiumItemsStorage';

export interface ServerWalletBalance {
  uid: string;
  neo: number;
  gems: number;
  entitlements?: string[];
  updatedAt: string;
}

export interface ClaimNeoResponse {
  creditedNow: boolean;
  alreadyClaimed: boolean;
  claimedAmount: number;
  wallet: ServerWalletBalance;
  error?: string;
}

export interface SpendGemsResponse {
  spentNow: boolean;
  alreadySpent: boolean;
  spentAmount: number;
  wallet: ServerWalletBalance;
  error?: string;
}

const WALLET_NEO_KEY = 'server_wallet_neo';
const WALLET_GEMS_KEY = 'server_wallet_gems';

export function getCachedServerWallet(): { neo: number; gems: number } {
  const neo = Number.parseInt(gameStateStorage.getItem(WALLET_NEO_KEY) || '0', 10) || 0;
  const gems = Number.parseInt(gameStateStorage.getItem(WALLET_GEMS_KEY) || '0', 10) || 0;
  return { neo, gems };
}

function persistWalletSnapshot(wallet: ServerWalletBalance): void {
  gameStateStorage.setItem(WALLET_NEO_KEY, String(Math.max(0, Math.floor(wallet.neo))));
  gameStateStorage.setItem(WALLET_GEMS_KEY, String(Math.max(0, Math.floor(wallet.gems))));
}

function createClientIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Sinkronisasi saldo Dompet Akun (wallets.neo & wallets.gems) dari server.
 * Model Opsi A: NEO top up tetap berada di Dompet Akun sampai pemain mencairkannya ke Kas Negara.
 * Gems bersifat permanen per akun Google (uid).
 */
export async function syncServerWalletToGame(): Promise<ServerWalletBalance | null> {
  try {
    const response = await fetchWithFirebaseAuth(resolveApiUrl('/api/shop/wallet'), {
      method: 'GET',
      cache: 'no-store',
    });
    if (!response.ok) return null;

    const data = (await response.json()) as Partial<ServerWalletBalance>;
    if (typeof data.uid !== 'string' || typeof data.neo !== 'number' || typeof data.gems !== 'number') {
      return null;
    }

    const wallet: ServerWalletBalance = {
      uid: data.uid,
      neo: Math.max(0, Math.floor(data.neo)),
      gems: Math.max(0, Math.floor(data.gems)),
      entitlements: Array.isArray(data.entitlements)
        ? data.entitlements.filter((v): v is string => typeof v === 'string')
        : undefined,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };

    if (wallet.entitlements) {
      syncPremiumItemsFromServer(wallet.entitlements);
    }

    const prevGems = Number.parseInt(gameStateStorage.getItem(WALLET_GEMS_KEY) || '0', 10) || 0;
    persistWalletSnapshot(wallet);

    const addedGems = Math.max(0, wallet.gems - prevGems);
    if (addedGems > 0) {
      const currentLocal = Number.parseInt(gameStateStorage.getItem('player_diamonds') || '0', 10) || 0;
      const nextDiamonds = currentLocal + addedGems;
      gameStateStorage.setItem('player_diamonds', String(nextDiamonds));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('player_diamonds_updated', {
            detail: { diamonds: nextDiamonds, added: addedGems },
          }),
        );
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('server_wallet_updated', {
          detail: { wallet },
        }),
      );
    }

    return wallet;
  } catch {
    return null;
  }
}

/**
 * Mencairkan NEO dari Dompet Akun (wallets.neo) ke Kas Negara sesi aktif secara atomik & idempoten.
 */
export async function claimNeoToTreasury(
  amount: number,
  options?: { claimId?: string; saveId?: string },
): Promise<ClaimNeoResponse> {
  const cleanAmount = Math.floor(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Jumlah NEO yang dicairkan harus lebih dari 0.');
  }

  const claimId = options?.claimId || createClientIdempotencyKey('claim');
  const payload = options?.saveId
    ? { amount: cleanAmount, claimId, saveId: options.saveId }
    : { amount: cleanAmount, claimId };

  const response = await fetchWithFirebaseAuth(resolveApiUrl('/api/shop/wallet/claim-neo'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => ({}))) as Partial<ClaimNeoResponse>;
  if (data.wallet) {
    persistWalletSnapshot(data.wallet);
  }
  if (!response.ok || !data.wallet) {
    throw new Error(data.error || 'Gagal mencairkan NEO ke Kas Negara.');
  }

  const result: ClaimNeoResponse = {
    creditedNow: Boolean(data.creditedNow),
    alreadyClaimed: Boolean(data.alreadyClaimed),
    claimedAmount: Number(data.claimedAmount ?? 0),
    wallet: data.wallet,
  };

  if (result.creditedNow && result.claimedAmount > 0 && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('wallet_neo_claimed', {
        detail: { amount: result.claimedAmount, claimId, wallet: result.wallet },
      }),
    );
  }

  return result;
}

/**
 * Memotong Gems dari Dompet Akun (wallets.gems) secara atomik & idempoten di server.
 */
export async function spendGemsFromServer(
  amount: number,
  spendId?: string,
): Promise<SpendGemsResponse> {
  const cleanAmount = Math.floor(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Jumlah Gems harus lebih dari 0.');
  }

  const id = spendId || createClientIdempotencyKey('spend');
  const response = await fetchWithFirebaseAuth(resolveApiUrl('/api/shop/wallet/spend-gems'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: cleanAmount, spendId: id }),
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => ({}))) as Partial<SpendGemsResponse>;
  if (data.wallet) {
    persistWalletSnapshot(data.wallet);
  }
  if (!response.ok || !data.wallet) {
    throw new Error(data.error || 'Gagal memotong saldo Gems.');
  }

  return {
    spentNow: Boolean(data.spentNow),
    alreadySpent: Boolean(data.alreadySpent),
    spentAmount: Number(data.spentAmount ?? 0),
    wallet: data.wallet,
  };
}
