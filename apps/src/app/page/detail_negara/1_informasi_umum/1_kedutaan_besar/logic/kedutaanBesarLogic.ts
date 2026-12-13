// Logic helper for Kedutaan Besar actions
import getTradeAgreementsForCountry from '../../../../../../../../json/9_database_mitra_perdagangan/tradeAgreementRegistry';
import { getEmbassiesForCountry } from '../../../../../../../../json/6_database_kedutaan_besar/embassyRegistry';
import { COUNTRIES_DATA } from '../../../../map_system/map-data';

export type TradeAgreement = {
  no: number;
  mitra: string;
  type: string;
  status: string;
};

const normalizeName = (value?: string | null): string => {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
};

const isAnnexedCountry = (countryName?: string | null): boolean => {
  if (!countryName || typeof window === 'undefined') return false;
  const annexedCountries = (window as Window & {
    neosantara_annexed_countries?: Record<string, unknown>;
  }).neosantara_annexed_countries || {};
  const country = COUNTRIES_DATA.find(item => normalizeName(item.country) === normalizeName(countryName));
  const aliases = new Set([
    normalizeName(countryName),
    normalizeName(country?.iso),
    normalizeName(country?.iso ? `iso_${country.iso}` : undefined)
  ].filter(Boolean));
  return Object.keys(annexedCountries).some(key => aliases.has(normalizeName(key)));
};

/**
 * Check whether playerCountry has a trade agreement with viewedCountry.
 * If playerCountryName is not provided, falls back to checking whether viewedCountry
 * has any agreements at all (legacy behavior).
 */
export const countryHasTradePartners = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  removedTradePartners?: string[]
): boolean => {
  if (!viewedCountryName) return false;

  const normViewed = normalizeName(viewedCountryName);
  if (Array.isArray(removedTradePartners) && removedTradePartners.some(r => normalizeName(r) === normViewed)) {
    return false;
  }

  try {
    // If player country provided, check player's agreements for a matching mitra
    if (playerCountryName) {
      const playerAgreements: TradeAgreement[] = getTradeAgreementsForCountry(playerCountryName);
      if (!Array.isArray(playerAgreements) || playerAgreements.length === 0) return false;

      return playerAgreements.some(a => normalizeName(a.mitra) === normViewed);
    }

    // Fallback: check whether the viewed country has any agreements at all
    const agreements: TradeAgreement[] = getTradeAgreementsForCountry(viewedCountryName);
    return Array.isArray(agreements) && agreements.length > 0;
  } catch (e) {
    console.error('kedutaanBesarLogic: failed to check trade partners', e);
    return false;
  }
};

export const playerHasEmbassyWith = (
  viewedCountryName?: string | null,
  playerEmbassies?: any[],
  playerCountryName?: string | null,
  removedEmbassies?: string[]
): boolean => {
  if (!viewedCountryName) return false;
  if (isAnnexedCountry(viewedCountryName)) return false;
  const normViewed = normalizeName(viewedCountryName);
  if (Array.isArray(removedEmbassies) &&
      removedEmbassies.some(country => normalizeName(country) === normViewed)) return false;
  const hasCustomEmbassy = Array.isArray(playerEmbassies) &&
    playerEmbassies.some((embassy) => normalizeName(embassy?.mitra) === normViewed);
  if (hasCustomEmbassy) return true;
  if (!playerCountryName) return false;

  const normPlayer = normalizeName(playerCountryName);
  return (
    getEmbassiesForCountry(playerCountryName).some(country => normalizeName(country) === normViewed) ||
    getEmbassiesForCountry(viewedCountryName).some(country => normalizeName(country) === normPlayer)
  );
};

export const playerHasEmbassyOrTradePartners = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  playerEmbassies?: any[],
  removedEmbassies?: string[],
  removedTradePartners?: string[]
): boolean => {
  if (!viewedCountryName) return false;
  if (isAnnexedCountry(viewedCountryName)) return false;
  const normViewed = normalizeName(viewedCountryName);
  if (Array.isArray(removedEmbassies) && removedEmbassies.some(r => normalizeName(r) === normViewed)) {
    return false;
  }

  return (
    playerHasEmbassyWith(viewedCountryName, playerEmbassies, playerCountryName) ||
    countryHasTradePartners(viewedCountryName, playerCountryName, removedTradePartners)
  );
};

export const getEmbassyButtonLabel = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  playerEmbassies?: any[],
  removedEmbassies?: string[],
  removedTradePartners?: string[]
): string => {
  return playerHasEmbassyOrTradePartners(viewedCountryName, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners)
    ? 'detail_negara_ai.actions.destroyEmbassy'
    : 'detail_negara_ai.actions.buildEmbassy';
};

export const getEmbassyButtonClass = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  playerEmbassies?: any[],
  removedEmbassies?: string[],
  removedTradePartners?: string[]
): string => {
  if (playerHasEmbassyOrTradePartners(viewedCountryName, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners)) {
    return 'border-2 border-root-accent bg-root-accent/20 text-root-accent hover:bg-root-accent/30';
  }
  return 'bg-root-canvas border border-root-accent/20 text-root-accent';
};

export default {
  countryHasTradePartners,
  getEmbassyButtonLabel,
  getEmbassyButtonClass,
};