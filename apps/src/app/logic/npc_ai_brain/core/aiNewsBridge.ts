/**
 * aiNewsBridge.ts
 *
 * Mengonversi setiap aksi, pembangunan, dan perubahan kebijakan yang dilakukan AI
 * menjadi berita resmi yang masuk ke sistem "Berita & Update Geopolitik".
 */

export interface AiNewsItem {
  id: string;
  type:
    | "pembangunan_sipil"
    | "ekspansi_militer"
    | "pengadaan_armada"
    | "kebijakan_negara"
    | "update_geopolitik";
  category: "diplomasi" | "ekonomi_keuangan" | "pencapaian_militer" | "operasi_militer";
  headline: string;
  headlineKey?: string;
  headlineParams?: Record<string, string | number>;
  content: string;
  contentKey?: string;
  contentParams?: Record<string, string | number>;
  timestamp: string;
  dateStr: string;
  countryName?: string;
  countrySlug?: string;
  buildingKey?: string;
  indicatorKey?: string;
  targetTab?: string;
  countFrom?: number;
  countTo?: number;
  completionDate?: string;
  constructionSection?: "sipil" | "militer";
  operationName?: string;
  casualties?: number;
  eventCategoryKey?: string;
  eventActionKey?: string;
  targetLocation?: string;
}

export const AI_NEWS_UPDATED_EVENT = "neosantara:ai-news-updated";

const AI_NEWS_STORAGE_KEY = "neosantara_world_news_list";
const pendingAiNews: AiNewsItem[] = [];
const pendingAiNewsIds = new Set<string>();

const LABEL_MENU_INDIKATOR: Record<string, string> = {
  pajak: "Pajak",
  harga: "Harga Barang Pokok",
  pangan: "Produksi Pangan",
  listrik: "Statistik Kelistrikan",
  hunian: "Hunian Permukiman",
  layananPublik: "Fasilitas & Militer",
  keterbukaan: "Doktrin & Keterbukaan",
  sistemEkonomi: "Kebijakan & Sistem Ekonomi",
  subsidi: "Subsidi",
};

/**
 * Menerbitkan berita ke antrian global / window event agar otomatis muncul di menu Berita.
 * Perubahan kebijakan dan pembangunan AI tetap dieksekusi, tetapi tidak dipublikasikan sebagai berita.
 * Tidak menerbitkan notifikasi bila game sedang di-pause.
 */
export function terbitkanBeritaAI(news: AiNewsItem): void {
  // Jangan terbitkan berita kebijakan & pembangunan biasa
  if (
    news.type === "kebijakan_negara" ||
    news.type === "pembangunan_sipil" ||
    news.type === "ekspansi_militer" ||
    news.type === "pengadaan_armada"
  ) {
    return;
  }

  // JANGAN terbitkan berita bila game sedang di-pause oleh user
  if (typeof window !== "undefined") {
    const isPaused = Boolean((window as any).neosantara_is_paused);
    if (isPaused) {
      return;
    }
    if (pendingAiNewsIds.has(news.id)) return;

    pendingAiNews.unshift(news);
    pendingAiNewsIds.add(news.id);

    // Broadcast custom event.
    window.dispatchEvent(
      new CustomEvent(AI_NEWS_UPDATED_EVENT, {
        detail: news,
      }),
    );
  }
}

export function takePendingAiNews(): AiNewsItem[] {
  const pending = pendingAiNews.splice(0, pendingAiNews.length);
  pendingAiNewsIds.clear();
  return pending;
}

export function acknowledgeAiNews(newsId: string): void {
  const pendingIndex = pendingAiNews.findIndex((news) => news.id === newsId);
  if (pendingIndex !== -1) {
    pendingAiNews.splice(pendingIndex, 1);
  }
  pendingAiNewsIds.delete(newsId);
}

export function clearPendingAiNews(): void {
  pendingAiNews.length = 0;
  pendingAiNewsIds.clear();
}

export function exportPendingAiNewsSnapshot(): AiNewsItem[] {
  return pendingAiNews.map((item) => ({ ...item }));
}

export function restorePendingAiNewsSnapshot(items: unknown): void {
  pendingAiNews.length = 0;
  pendingAiNewsIds.clear();
  if (!Array.isArray(items)) return;
  for (const item of items) {
    if (typeof item === "object" && item !== null && typeof (item as { id?: unknown }).id === "string") {
      const newsItem = item as AiNewsItem;
      pendingAiNews.push(newsItem);
      pendingAiNewsIds.add(newsItem.id);
    }
  }
}

export function clearStoredAiNews(): void {
  if (typeof window === "undefined") return;

  try {
    sessionStorage.removeItem(AI_NEWS_STORAGE_KEY);
  } catch (err) {
    console.warn("[AI News] Failed to remove the saved news list:", err);
  }
}

/**
 * Generator berita untuk pembangunan fasilitas sipil AI.
 */
export function buatBeritaPembangunanSipil(
  negaraNama: string,
  buildingKey: string,
  sektorId: string,
  jumlah: number,
  dateStr: string,
  countFrom = 0,
  completionDate = dateStr,
  countrySlug?: string,
): AiNewsItem {
  const formatName = buildingKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const formatSektor = sektorId
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    id: `news-build-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    type: "pembangunan_sipil",
    category: "ekonomi_keuangan",
    headline: `Pembangunan Fasilitas Baru di ${negaraNama}`,
    headlineKey: "side_news.aiConstruction.headline",
    headlineParams: { country: negaraNama },
    content: `Pemerintah ${negaraNama} memulai pembangunan ${formatName} di sektor ${formatSektor}, dari ${countFrom.toLocaleString()} menjadi ${(countFrom + jumlah).toLocaleString()} unit. Pembangunan diperkirakan selesai pada ${completionDate}.`,
    contentKey: "side_news.aiConstruction.civilian",
    contentParams: {
      country: negaraNama,
      name: formatName,
      sector: formatSektor,
      from: countFrom,
      to: countFrom + jumlah,
      date: completionDate,
    },
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    buildingKey,
    countFrom,
    countTo: countFrom + jumlah,
    completionDate,
    constructionSection: "sipil",
  };
}

/**
 * Generator berita untuk ekspansi infrastruktur militer AI.
 */
export function buatBeritaEkspansiMiliter(
  negaraNama: string,
  infraKey: string,
  jumlah: number,
  dateStr: string,
  countFrom = 0,
  completionDate = dateStr,
  countrySlug?: string,
): AiNewsItem {
  const formatName = infraKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    id: `news-mil-infra-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    type: "ekspansi_militer",
    category: "pencapaian_militer",
    headline: `Penguatan Pertahanan Nasional ${negaraNama}`,
    content: `Kementerian Pertahanan ${negaraNama} memulai pembangunan ${formatName}, dari ${countFrom.toLocaleString()} menjadi ${(countFrom + jumlah).toLocaleString()} unit. Pembangunan diperkirakan selesai pada ${completionDate}.`,
    contentKey: "side_news.aiConstruction.defense",
    contentParams: {
      country: negaraNama,
      name: formatName,
      from: countFrom,
      to: countFrom + jumlah,
      date: completionDate,
    },
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    buildingKey: infraKey,
    countFrom,
    countTo: countFrom + jumlah,
    completionDate,
    constructionSection: "militer",
  };
}

/**
 * Generator berita untuk pengadaan/produksi unit militer AI.
 */
export function buatBeritaRekrutmenMiliter(
  negaraNama: string,
  unitKey: string,
  jumlah: number,
  category: "darat" | "laut" | "udara",
  dateStr: string,
  countFrom = 0,
  completionDate = dateStr,
  countrySlug?: string,
): AiNewsItem {
  const formatUnit = unitKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  const formatMatra = category.toUpperCase();

  return {
    id: `news-mil-unit-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    type: "pengadaan_armada",
    category: "pencapaian_militer",
    headline: `Peningkatan Kekuatan Armada ${formatMatra} ${negaraNama}`,
    content: `Angkatan Bersenjata ${negaraNama} memulai pembuatan ${formatUnit} matra ${formatMatra}, dari ${countFrom.toLocaleString()} menjadi ${(countFrom + jumlah).toLocaleString()} unit. Pembuatan diperkirakan selesai pada ${completionDate}.`,
    contentKey: "side_news.aiConstruction.militaryUnit",
    contentParams: {
      country: negaraNama,
      unit: formatUnit,
      branch: formatMatra,
      from: countFrom,
      to: countFrom + jumlah,
      date: completionDate,
    },
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    buildingKey: unitKey,
    countFrom,
    countTo: countFrom + jumlah,
    completionDate,
    constructionSection: "militer",
  };
}

export function buatBeritaPembangunanIndikatorAI(
  negaraNama: string,
  buildingKey: string,
  jumlah: number,
  dateStr: string,
  completionDate: string,
  countFrom: number,
  countrySlug?: string,
): AiNewsItem {
  const formatName = buildingKey
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    id: `news-ai-build-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
    type: "pembangunan_sipil",
    category: "ekonomi_keuangan",
    headline: `Pembangunan Fasilitas Baru di ${negaraNama}`,
    headlineKey: "side_news.aiConstruction.headline",
    headlineParams: { country: negaraNama },
    content: `Pemerintah ${negaraNama} memulai pembangunan ${formatName}, dari ${countFrom.toLocaleString()} menjadi ${(countFrom + jumlah).toLocaleString()} unit. Pembangunan diperkirakan selesai pada ${completionDate}.`,
    contentKey: "side_news.aiConstruction.general",
    contentParams: {
      country: negaraNama,
      name: formatName,
      from: countFrom,
      to: countFrom + jumlah,
      date: completionDate,
    },
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    buildingKey,
    countFrom,
    countTo: countFrom + jumlah,
    completionDate,
    constructionSection: "sipil",
  };
}

/**
 * Generator berita untuk perubahan kebijakan ekonomi / indikator AI (pajak, subsidi, harga).
 */
export function buatBeritaPerubahanKebijakan(
  negaraNama: string,
  indikator: string,
  deskripsi: string,
  dateStr: string,
  countrySlug?: string,
): AiNewsItem {
  const formatIndikator = LABEL_MENU_INDIKATOR[indikator] ?? indikator
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase());

  return {
    id: `news-policy-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    type: "kebijakan_negara",
    category: "ekonomi_keuangan",
    headline: `Kebijakan Baru Pemerintah ${negaraNama}`,
    content: `Menanggapi kondisi pada menu ${formatIndikator}, otoritas ${negaraNama} menetapkan langkah penyesuaian: ${deskripsi}.`,
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    indicatorKey: indikator,
    targetTab: indikator,
  };
}

/**
 * Generator berita untuk aksi geopolitik / event AI (bencana, operasi darurat, diplomasi).
 */
export function buatBeritaEventAI(
  negaraNama: string,
  eventCategory: string,
  actionTaken: string,
  kategori: AiNewsItem["category"],
  dateStr: string,
  countrySlug?: string,
): AiNewsItem {
  return {
    id: `news-event-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    type: "update_geopolitik",
    category: kategori,
    headline: "side_news.headlines.aiStrategicEvent",
    content: "side_news.contents.aiStrategicEvent",
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    eventCategoryKey: `side_news.aiEventCategories.${eventCategory}`,
    eventActionKey: `side_news.aiEventActions.${actionTaken}`,
  };
}

/**
 * Generator berita untuk pencapaian & riset Program Nuklir negara (Player / NPC AI).
 */
export function buatBeritaProgramNuklirAI(
  negaraNama: string,
  tahap: "dimulai" | "selesai",
  dateStr: string,
  completionDate?: string,
  countrySlug?: string,
): AiNewsItem {
  const isDimulai = tahap === "dimulai";
  return {
    id: `news-nuclear-${tahap}-${negaraNama.replace(/\s+/g, "_").toLowerCase()}-${dateStr}-${Date.now().toString(36)}`,
    type: "update_geopolitik",
    category: "pencapaian_militer",
    headline: isDimulai
      ? "side_news.headlines.nuclearProgramStarted"
      : "side_news.headlines.nuclearProgramCompleted",
    content: isDimulai
      ? "side_news.contents.nuclearProgramStarted"
      : "side_news.contents.nuclearProgramCompleted",
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    completionDate,
    constructionSection: "militer",
  };
}

/**
 * Generator berita untuk perakitan & pencapaian Rudal Balistik Antar-Benua (ICBM) negara.
 */
export function buatBeritaIcbmAI(
  negaraNama: string,
  tahap: "dimulai" | "selesai",
  jumlah: number,
  dateStr: string,
  completionDate?: string,
  countrySlug?: string,
): AiNewsItem {
  const isDimulai = tahap === "dimulai";
  return {
    id: `news-icbm-${tahap}-${negaraNama.replace(/\s+/g, "_").toLowerCase()}-${dateStr}-${Date.now().toString(36)}`,
    type: "update_geopolitik",
    category: "pencapaian_militer",
    headline: isDimulai
      ? "side_news.headlines.icbmProductionStarted"
      : "side_news.headlines.icbmProductionCompleted",
    content: isDimulai
      ? "side_news.contents.icbmProductionStarted"
      : "side_news.contents.icbmProductionCompleted",
    timestamp: dateStr,
    dateStr,
    countryName: negaraNama,
    countrySlug,
    completionDate,
    countFrom: 0,
    countTo: jumlah,
    constructionSection: "militer",
  };
}
