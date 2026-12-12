import type { CountryData } from '../../../map_system/map-data';
import type { DiplomacyNewsData, DiplomacyNewsType } from './4_diplomasi/diplomasiNewsLogic';
import type { EconomyNewsData, EconomyNewsType } from './5_ekonomi_keuangan/ekonomiKeuanganNewsLogic';
import type { MilitaryAchievementNewsData } from './6_pencapaian_militer/pencapaianMiliterNewsLogic';

export type WorldNewsItemData =
  | DiplomacyNewsData
  | EconomyNewsData
  | MilitaryAchievementNewsData;

const worldEventTypes: Array<DiplomacyNewsType | EconomyNewsType | 'program_nuklir'> = [
  'pakta_non_agresi',
  'aliansi_pertahanan',
  'perjanjian_dagang',
  'kontrak_penelitian',
  'sanksi_ekonomi',
  'krisis_ekonomi',
  'pajak_baru',
  'program_nuklir',
];

function createWorldNews(
  id: string,
  type: WorldNewsItemData['type'],
  dateStr: string,
  countryName: string,
  targetCountry?: string
): WorldNewsItemData {
  const common = {
    id,
    headline: `side_news.headlines.${type}`,
    content: `side_news.contents.${type}`,
    timestamp: dateStr,
    dateStr,
    countryName,
    targetCountry,
  };
  if (type === 'krisis_ekonomi' || type === 'pajak_baru') {
    return { ...common, type, category: 'ekonomi_keuangan' };
  }
  if (type === 'program_nuklir') {
    return { ...common, type, category: 'pencapaian_militer' };
  }
  return { ...common, type, category: 'diplomasi' };
}

export function generateWorldNewsEvents(
  countries: CountryData[],
  userCountryName: string,
  currentCursor: number,
  dateStr: string,
  eventCount = 3
): { news: WorldNewsItemData[]; nextCursor: number } {
  const normalizedUserCountry = userCountryName.trim().toLocaleLowerCase();
  const npcCountries = countries.filter(
    country => country.country.trim().toLocaleLowerCase() !== normalizedUserCountry
  );
  if (npcCountries.length === 0 || eventCount <= 0) {
    return { news: [], nextCursor: 0 };
  }

  const start = ((Math.floor(currentCursor) % npcCountries.length) + npcCountries.length) % npcCountries.length;
  const count = Math.min(Math.floor(eventCount), npcCountries.length);
  const news: WorldNewsItemData[] = [];

  for (let offset = 0; offset < count; offset += 1) {
    const countryIndex = (start + offset) % npcCountries.length;
    const actor = npcCountries[countryIndex];
    const partner = npcCountries[(countryIndex + 1) % npcCountries.length];
    const type = worldEventTypes[(start + offset) % worldEventTypes.length];
    const id = `world-news-${dateStr}-${actor.id}-${type}`;
    news.push(createWorldNews(id, type, dateStr, actor.country, partner.country));
  }

  return {
    news,
    nextCursor: (start + count) % npcCountries.length,
  };
}
