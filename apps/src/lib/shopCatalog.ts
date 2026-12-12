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
  { packageId: 'premium_fast_construction_50', type: 'premium', name: 'Percepatan Pembangunan (Bangunan, Produksi & Militer)', amount: 1, bonus: 0, idrPrice: 89_000, active: true },

  // Penawaran Khusus Load Game (Gems 10k, 15k, 20k & NEO 50jt, 75jt, 100jt)
  { packageId: 'offer_gem_10k', type: 'gems', name: 'Penawaran Spesial 10.000 Gems', amount: 10_000, bonus: 0, idrPrice: 599_000, active: true },
  { packageId: 'offer_gem_15k', type: 'gems', name: 'Penawaran Spesial 15.000 Gems', amount: 15_000, bonus: 0, idrPrice: 849_000, active: true },
  { packageId: 'offer_gem_20k', type: 'gems', name: 'Penawaran Spesial 20.000 Gems', amount: 20_000, bonus: 0, idrPrice: 1_099_000, active: true },
  { packageId: 'offer_neo_50m', type: 'neo', name: 'Penawaran Spesial 50 Juta NEO', amount: 50_000_000, bonus: 0, idrPrice: 1_499_000, active: true },
  { packageId: 'offer_neo_75m', type: 'neo', name: 'Penawaran Spesial 75 Juta NEO', amount: 75_000_000, bonus: 0, idrPrice: 1_999_000, active: true },
  { packageId: 'offer_neo_100m', type: 'neo', name: 'Penawaran Spesial 100 Juta NEO', amount: 100_000_000, bonus: 0, idrPrice: 2_499_000, active: true },

  // Paket Flash Sale / Item Diskon
  { packageId: 'discount_neo_starter', type: 'neo', name: 'Flash Sale 250.000 NEO', amount: 250_000, bonus: 0, idrPrice: 35_000, active: true },
  { packageId: 'discount_neo_mega', type: 'neo', name: 'Flash Sale 1.500.000 NEO', amount: 1_500_000, bonus: 0, idrPrice: 149_000, active: true },
  { packageId: 'discount_gem_starter', type: 'gems', name: 'Flash Sale 500 Gems', amount: 500, bonus: 0, idrPrice: 39_000, active: true },
  { packageId: 'discount_gem_mega', type: 'gems', name: 'Flash Sale 3.000 Gems', amount: 3_000, bonus: 0, idrPrice: 199_000, active: true },
] as const;

const CATALOG_BY_ID = new Map<string, ShopCatalogItem>(
  SHOP_CATALOG.map((item) => [item.packageId, item]),
);

export interface ActiveShopPromo {
  readonly isActive: boolean;
  readonly discountPercent: number;
  readonly kind: 'matchingDate' | 'megaSale' | 'payday' | null;
  readonly day: number;
  readonly month: number;
  readonly nextPromoMonth: number;
  readonly nextDiscountPercent: number;
}

/**
 * Mengambil tanggal & bulan saat ini dalam zona waktu WIB (UTC+7)
 * agar sinkron antara klien dan server.
 */
export function getWibDateParts(now: Date = new Date()): { day: number; month: number } {
  const wibMs = now.getTime() + 7 * 60 * 60 * 1000;
  const wibDate = new Date(wibMs);
  return {
    day: wibDate.getUTCDate(),
    month: wibDate.getUTCMonth() + 1,
  };
}

/**
 * Menghitung promo diskon otomatis berdasarkan tanggal & bulan (WIB):
 * - Tanggal Kembar 11.11 & 12.12: Diskon 30%
 * - Tanggal Kembar 1.1 – 10.10: Diskon 20%
 * - Promo Gajian (tanggal 25–28 tiap bulan): Diskon 10%
 */
export function getActiveShopPromo(now: Date = new Date()): ActiveShopPromo {
  const { day, month } = getWibDateParts(now);

  // Hitung tanggal kembar berikutnya untuk info di UI
  const nextMonth = day < month ? month : month === 12 ? 1 : month + 1;
  const nextDiscount = nextMonth === 11 || nextMonth === 12 ? 30 : 20;
  if (day === month) {
    const isMega = month === 11 || month === 12;
    const discountPercent = isMega ? 30 : 20;
    return {
      isActive: true,
      discountPercent,
      kind: isMega ? 'megaSale' : 'matchingDate',
      day,
      month,
      nextPromoMonth: nextMonth,
      nextDiscountPercent: nextDiscount,
    };
  }

  if (day >= 25 && day <= 28) {
    return {
      isActive: true,
      discountPercent: 10,
      kind: 'payday',
      day,
      month,
      nextPromoMonth: nextMonth,
      nextDiscountPercent: nextDiscount,
    };
  }

  return {
    isActive: false,
    discountPercent: 0,
    kind: null,
    day,
    month,
    nextPromoMonth: nextMonth,
    nextDiscountPercent: nextDiscount,
  };
}

/**
 * Menghitung harga IDR setelah diskon (dibulatkan ke kelipatan Rp 1.000, minimal Rp 1.000).
 */
export function getDiscountedIdrPrice(baseIdrPrice: number, discountPercent: number): number {
  if (discountPercent <= 0) return baseIdrPrice;
  const discounted = Math.round(((baseIdrPrice * (100 - discountPercent)) / 100) / 1000) * 1000;
  return Math.max(1_000, discounted);
}

export function getActiveShopPackage(packageId: string, now: Date = new Date()): ShopCatalogItem | null {
  const item = CATALOG_BY_ID.get(packageId.trim());
  if (!item || !item.active) return null;
  if (item.type === 'neo' || item.type === 'gems') {
    const promo = getActiveShopPromo(now);
    if (promo.isActive && promo.discountPercent > 0) {
      return {
        ...item,
        idrPrice: getDiscountedIdrPrice(item.idrPrice, promo.discountPercent),
      };
    }
  }
  return item;
}
