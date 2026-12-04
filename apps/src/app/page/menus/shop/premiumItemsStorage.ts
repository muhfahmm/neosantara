import { gameStateStorage } from '@/app/logic/gameStateStorage';

export type PremiumItemId =
  | 'un_permanent_seat'
  | 'un_vote_boost_50'
  | 'disable_event_disaster'
  | 'disable_event_pandemic'
  | 'disable_event_rebellion'
  | 'unlock_speed_3x';

export type PremiumCategoryId = 'pbb' | 'event_removal' | 'other';

export interface PremiumItemDefinition {
  id: PremiumItemId;
  category: PremiumCategoryId;
  title: string;
  subtitle: string;
  description: string;
  gemPrice: number;
  badge?: string;
  accentHex: string;
}

export const PREMIUM_ITEMS_STORAGE_KEY = 'premium_items_owned';

export const PREMIUM_ITEM_CATALOG: PremiumItemDefinition[] = [
  // 1. PBB & Diplomasi (2 card, 2 harga)
  {
    id: 'un_permanent_seat',
    category: 'pbb',
    title: 'Duduki Dewan Keamanan Tetap PBB',
    subtitle: 'Hak Veto & Kursi Permanen',
    description:
      'Menjadikan negara Anda Anggota Tetap Dewan Keamanan PBB secara instan beserta hak veto pada resolusi strategis.',
    gemPrice: 1200,
    badge: 'EKSKLUSIF',
    accentHex: '#F59E0B',
  },
  {
    id: 'un_vote_boost_50',
    category: 'pbb',
    title: '+50% Tambahan Suara di PBB',
    subtitle: 'Pengaruh Majelis Umum',
    description:
      'Meningkatkan total bobot suara negara Anda di Majelis Umum PBB sebesar +50% secara permanen.',
    gemPrice: 750,
    badge: 'POPULER',
    accentHex: '#38BDF8',
  },

  // 2. Penghapusan Event (3 card, 3 harga)
  {
    id: 'disable_event_disaster',
    category: 'event_removal',
    title: 'Hapus Event Bencana Alam',
    subtitle: 'Perlindungan Geografis Total',
    description:
      'Menghapus seluruh kemunculan event acak bencana alam (gempa, banjir, badai, gunung meletus) di negara Anda.',
    gemPrice: 500,
    accentHex: '#10B981',
  },
  {
    id: 'disable_event_pandemic',
    category: 'event_removal',
    title: 'Hapus Event Pandemi & Epidemi',
    subtitle: 'Imunitas Kesehatan Nasional',
    description:
      'Menonaktifkan sepenuhnya pemicu event wabah epidemi lokal maupun pandemi global terhadap populasi Anda.',
    gemPrice: 600,
    accentHex: '#06B6D4',
  },
  {
    id: 'disable_event_rebellion',
    category: 'event_removal',
    title: 'Hapus Event Pemberontakan',
    subtitle: 'Stabilitas Domestik Mutlak',
    description:
      'Menghapus risiko event separatisme dan pemberontakan bersenjata di seluruh wilayah negara Anda.',
    gemPrice: 550,
    accentHex: '#A855F7',
  },

  // 3. Lainnya (Other)
  {
    id: 'unlock_speed_3x',
    category: 'other',
    title: 'Buka Tombol Kecepatan 3x',
    subtitle: 'Akselerasi Simulasi Maksimal',
    description:
      'Membuka opsi kecepatan simulasi 3x pada kontrol waktu kalender agar progres pembangunan dan diplomasi jauh lebih cepat.',
    gemPrice: 350,
    badge: 'REKOMENDASI',
    accentHex: '#EC4899',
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
