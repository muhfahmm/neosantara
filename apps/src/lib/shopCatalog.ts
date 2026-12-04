export type ShopItemType = 'neo' | 'gems' | 'premium';

export interface ShopCatalogItem {
  readonly packageId: string;
  readonly type: ShopItemType;
  readonly name: string;
  readonly amount: number;
  readonly bonus: number;
  readonly idrPrice: number;
  readonly active: boolean;
}

/**
 * Satu-satunya sumber kebenaran harga dan nominal paket top up di server.
 * Klien hanya menampilkan; server tidak pernah mempercayai harga dari request klien.
 */
export const SHOP_CATALOG: readonly ShopCatalogItem[] = [
  // Paket NEO
  { packageId: 'coin_pkg_1', type: 'neo', name: 'Paket NEO Pemula', amount: 50_000, bonus: 0, idrPrice: 15_000, active: true },
  { packageId: 'coin_pkg_2', type: 'neo', name: 'Paket NEO Standar', amount: 150_000, bonus: 15_000, idrPrice: 39_000, active: true },
  { packageId: 'coin_pkg_3', type: 'neo', name: 'Paket NEO Populer', amount: 400_000, bonus: 60_000, idrPrice: 89_000, active: true },
  { packageId: 'coin_pkg_4', type: 'neo', name: 'Paket NEO Besar', amount: 1_000_000, bonus: 200_000, idrPrice: 199_000, active: true },
  { packageId: 'coin_pkg_5', type: 'neo', name: 'Paket NEO Sultan', amount: 2_500_000, bonus: 625_000, idrPrice: 399_000, active: true },
  { packageId: 'coin_pkg_6', type: 'neo', name: 'Paket NEO Nasional', amount: 7_000_000, bonus: 2_450_000, idrPrice: 899_000, active: true },

  // Paket Gems
  { packageId: 'gem_pkg_1', type: 'gems', name: 'Paket Gems Pemula', amount: 100, bonus: 0, idrPrice: 15_000, active: true },
  { packageId: 'gem_pkg_2', type: 'gems', name: 'Paket Gems Standar', amount: 300, bonus: 30, idrPrice: 45_000, active: true },
  { packageId: 'gem_pkg_3', type: 'gems', name: 'Paket Gems Populer', amount: 750, bonus: 150, idrPrice: 99_000, active: true },
  { packageId: 'gem_pkg_4', type: 'gems', name: 'Paket Gems Besar', amount: 1_800, bonus: 450, idrPrice: 219_000, active: true },
  { packageId: 'gem_pkg_5', type: 'gems', name: 'Paket Gems Sultan', amount: 4_000, bonus: 1_200, idrPrice: 449_000, active: true },
  { packageId: 'gem_pkg_6', type: 'gems', name: 'Paket Gems Nasional', amount: 10_000, bonus: 4_000, idrPrice: 999_000, active: true },

  // Paket Item Premium (Payment Gateway Midtrans)
  { packageId: 'premium_un_permanent_seat', type: 'premium', name: 'Duduki Dewan Keamanan Tetap PBB', amount: 1, bonus: 0, idrPrice: 149_000, active: true },
  { packageId: 'premium_un_vote_boost_50', type: 'premium', name: '+50% Tambahan Suara di PBB', amount: 1, bonus: 0, idrPrice: 99_000, active: true },
  { packageId: 'premium_disable_event_disaster', type: 'premium', name: 'Hapus Event Bencana Alam', amount: 1, bonus: 0, idrPrice: 59_000, active: true },
  { packageId: 'premium_disable_event_pandemic', type: 'premium', name: 'Hapus Event Pandemi & Epidemi', amount: 1, bonus: 0, idrPrice: 79_000, active: true },
  { packageId: 'premium_disable_event_rebellion', type: 'premium', name: 'Hapus Event Pemberontakan', amount: 1, bonus: 0, idrPrice: 69_000, active: true },
  { packageId: 'premium_unlock_speed_3x', type: 'premium', name: 'Buka Tombol Kecepatan 3x', amount: 1, bonus: 0, idrPrice: 39_000, active: true },
] as const;

const CATALOG_BY_ID = new Map<string, ShopCatalogItem>(
  SHOP_CATALOG.map((item) => [item.packageId, item]),
);

export function getActiveShopPackage(packageId: string): ShopCatalogItem | null {
  const item = CATALOG_BY_ID.get(packageId.trim());
  if (!item || !item.active) return null;
  return item;
}
