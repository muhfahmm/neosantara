'use client';

import { fetchWithFirebaseAuth } from '@/lib/firebaseClient';
import { resolveApiUrl } from '@/lib/apiHelper';
import { gameStateStorage } from '@/app/logic/gameStateStorage';

export interface ServerWalletBalance {
  uid: string;
  neo: number;
  gems: number;
  updatedAt: string;
}

const WALLET_NEO_KEY = 'server_wallet_neo';
const WALLET_GEMS_KEY = 'server_wallet_gems';

export function getCachedServerWallet(): { neo: number; gems: number } {
  const neo = Number.parseInt(gameStateStorage.getItem(WALLET_NEO_KEY) || '0', 10) || 0;
  const gems = Number.parseInt(gameStateStorage.getItem(WALLET_GEMS_KEY) || '0', 10) || 0;
  return { neo, gems };
}

/**
 * Satu-satunya titik sinkronisasi saldo premium (NEO & Gems hasil top up) dari server ke state game.
 * Saldo premium selalu diambil dari server wallet per uid sehingga memuat save lama tidak menghapusnya.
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
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };

    const prevGems = Number.parseInt(gameStateStorage.getItem(WALLET_GEMS_KEY) || '0', 10) || 0;
    const prevNeo = Number.parseInt(gameStateStorage.getItem(WALLET_NEO_KEY) || '0', 10) || 0;

    gameStateStorage.setItem(WALLET_NEO_KEY, String(wallet.neo));
    gameStateStorage.setItem(WALLET_GEMS_KEY, String(wallet.gems));

    // Tambahkan selisih Gems baru ke tampilan player_diamonds agar tidak menimpa saldo lokal
    const addedGems = Math.max(0, wallet.gems - prevGems);
    if (addedGems > 0) {
      const currentLocal = Number.parseInt(gameStateStorage.getItem('player_diamonds') || '500', 10) || 0;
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
          detail: {
            wallet,
            addedNeo: Math.max(0, wallet.neo - prevNeo),
            addedGems,
          },
        }),
      );
    }

    return wallet;
  } catch {
    return null;
  }
}
