import { gameStateStorage } from '@/app/logic/gameStateStorage';

export type PremiumItemId =
  | 'un_permanent_seat'
  | 'un_vote_boost_50'
  | 'disable_event_disaster'
  | 'disable_event_pandemic'
  | 'disable_event_rebellion'
  | 'unlock_speed_3x'
  | 'fast_construction_50';

export type PremiumCategoryId = 'pbb' | 'event_removal' | 'other';

export interface PremiumItemDefinition {
  id: PremiumItemId;
  packageId: string;
  category: PremiumCategoryId;
  idrPrice: number;
  hasBadge?: boolean;
  accentHex: string;
}

export const PREMIUM_ITEMS_STORAGE_KEY = 'premium_items_owned';

export const PREMIUM_ITEM_CATALOG: PremiumItemDefinition[] = [
  // 1. PBB & Diplomasi (2 card, 2 harga)
  {
    id: 'un_permanent_seat',
    packageId: 'premium_un_permanent_seat',
    category: 'pbb',
    idrPrice: 149_000,
    hasBadge: true,
    accentHex: '#F59E0B',
  },
  {
    id: 'un_vote_boost_50',
    packageId: 'premium_un_vote_boost_50',
    category: 'pbb',
    idrPrice: 99_000,
    hasBadge: true,
    accentHex: '#38BDF8',
  },

  // 2. Penghapusan Event (3 card, 3 harga)
  {
    id: 'disable_event_disaster',
    packageId: 'premium_disable_event_disaster',
    category: 'event_removal',
    idrPrice: 59_000,
    accentHex: '#10B981',
  },
  {
    id: 'disable_event_pandemic',
    packageId: 'premium_disable_event_pandemic',
    category: 'event_removal',
    idrPrice: 79_000,
    accentHex: '#06B6D4',
  },
  {
    id: 'disable_event_rebellion',
    packageId: 'premium_disable_event_rebellion',
    category: 'event_removal',
    idrPrice: 69_000,
    accentHex: '#A855F7',
  },

  // 3. Lainnya (Other)
  {
    id: 'unlock_speed_3x',
    packageId: 'premium_unlock_speed_3x',
    category: 'other',
    idrPrice: 39_000,
    hasBadge: true,
    accentHex: '#EC4899',
  },
  {
    id: 'fast_construction_50',
    packageId: 'premium_fast_construction_50',
    category: 'other',
    idrPrice: 89_000,
    hasBadge: true,
    accentHex: '#F97316',
  },
];

export function getOwnedPremiumItems(): PremiumItemId[] {
  try {
    const raw = gameStateStorage.getItem(PREMIUM_ITEMS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is PremiumItemId => typeof item === 'string');
  } catch {
    return [];
  }
}

export function isPremiumItemOwned(id: PremiumItemId): boolean {
  return getOwnedPremiumItems().includes(id);
}

export function markPremiumItemOwned(id: PremiumItemId): PremiumItemId[] {
  const current = getOwnedPremiumItems();
  if (current.includes(id)) return current;
  const next = [...current, id];
  gameStateStorage.setItem(PREMIUM_ITEMS_STORAGE_KEY, JSON.stringify(next));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('premium_items_updated', {
        detail: { owned: next, added: id },
      }),
    );
  }
  return next;
}

/**
 * Menyinkronkan daftar entitlement premium dari server ke cache lokal (server-authoritative).
 */
export function syncPremiumItemsFromServer(serverItems: string[]): PremiumItemId[] {
  const validIds = new Set<string>(PREMIUM_ITEM_CATALOG.map((item) => item.id));
  const clean = serverItems.filter((id): id is PremiumItemId => validIds.has(id));
  gameStateStorage.setItem(PREMIUM_ITEMS_STORAGE_KEY, JSON.stringify(clean));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('premium_items_updated', {
        detail: { owned: clean, syncedFromServer: true },
      }),
    );
  }
  return clean;
}
