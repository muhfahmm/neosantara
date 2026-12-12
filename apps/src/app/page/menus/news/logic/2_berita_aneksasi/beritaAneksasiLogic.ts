export interface AnnexationNewsData {
  id: string;
  type: 'aneksasi';
  category: 'operasi_militer';
  countryName?: string;
  attackerCountry: string;
  attackerIso: string;
  attackerColor: string;
  targetCountry: string;
  targetIso: string;
  targetCityName?: string;
  headline: string;
  content: string;
  timestamp: string;
  dateStr: string;
}

export interface MapStateUpdatePayload {
  targetCountry: string;
  newColor: string;
  attackerCountry: string;
}

/**
 * Memproses hasil perang berupa aneksasi wilayah penuh.
 * Menghasilkan teks berita dan payload untuk memperbarui warna wilayah target pada peta.
 */
export function generateAnnexationNews(
  attackerCountry: string,
  attackerIso: string,
  attackerColor: string,
  targetCountry: string,
  targetIso: string,
  dateStr: string,
  targetCityName?: string
): { news: AnnexationNewsData; mapPayload: MapStateUpdatePayload } {
  const timestamp = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const news: AnnexationNewsData = {
    id: `news-aneksasi-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    type: 'aneksasi',
    category: 'operasi_militer',
    attackerCountry,
    attackerIso,
    attackerColor,
    targetCountry,
    targetIso,
    targetCityName,
    headline: targetCityName ? 'side_news.headlines.aneksasiCity' : 'side_news.headlines.aneksasi',
    content: targetCityName ? 'side_news.contents.aneksasiCity' : 'side_news.contents.aneksasi',
    timestamp,
    dateStr
  };

  const mapPayload: MapStateUpdatePayload = {
    targetCountry,
    newColor: attackerColor,
    attackerCountry
  };

  return { news, mapPayload };
}

/**
 * Logika pembaruan state pada sistem peta (map).
 * Mengubah warna wilayah negara target secara otomatis agar sama persis dengan warna negara penyerang.
 */
export function updateMapTerritoryColor(
  currentMapState: Record<string, string>,
  payload: MapStateUpdatePayload
): Record<string, string> {
  const updatedMapState = { ...currentMapState };
  updatedMapState[payload.targetCountry] = payload.newColor;

  if (typeof window !== 'undefined') {
    const existing = (window as any).neosantara_country_color_overrides || {};
    const updated = {
      ...existing,
      [payload.targetCountry]: payload.newColor,
      [payload.targetCountry.toLowerCase()]: payload.newColor
    };
    (window as any).neosantara_country_color_overrides = updated;
    const existingAnnexed = (window as any).neosantara_annexed_countries || {};
    const updatedAnnexed = {
      ...existingAnnexed,
      [payload.targetCountry]: { attackerCountry: payload.attackerCountry },
      [payload.targetCountry.toLowerCase()]: { attackerCountry: payload.attackerCountry }
    };
    (window as any).neosantara_annexed_countries = updatedAnnexed;

    window.dispatchEvent(
      new CustomEvent('map_territory_color_updated', {
        detail: payload
      })
    );
  }

  return updatedMapState;
}
