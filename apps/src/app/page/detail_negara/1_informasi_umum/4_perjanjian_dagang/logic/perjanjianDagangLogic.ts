// Logic helper for Perjanjian Dagang card in Detail Negara
import getTradeAgreementsForCountry from '../../../../../../../../json/9_database_mitra_perdagangan/tradeAgreementRegistry';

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

export const playerHasTradeWith = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  removedTradePartners?: string[],
  addedTradePartners?: string[]
): boolean => {
  if (!viewedCountryName || !playerCountryName) return false;
  const normViewed = normalizeName(viewedCountryName);
  if (Array.isArray(removedTradePartners) && removedTradePartners.some(r => normalizeName(r) === normViewed)) {
    return false;
  }
  if (Array.isArray(addedTradePartners) && addedTradePartners.some(a => normalizeName(a) === normViewed)) {
    return true;
  }
  try {
    const playerAgreements: TradeAgreement[] = getTradeAgreementsForCountry(playerCountryName);
    if (!Array.isArray(playerAgreements) || playerAgreements.length === 0) return false;
    return playerAgreements.some(a => normalizeName(a.mitra) === normViewed);
  } catch (e) {
    console.error('perjanjianDagangLogic: failed to check trade partners', e);
    return false;
  }
};

export const getTradeButtonClass = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  removedTradePartners?: string[],
  addedTradePartners?: string[]
): string => {
  if (playerHasTradeWith(viewedCountryName, playerCountryName, removedTradePartners, addedTradePartners)) {
    return 'border-2 border-root-accent bg-root-accent/20 text-root-accent hover:bg-root-accent/30';
  }
  return 'bg-root-canvas border border-root-accent/20 text-root-accent';
};

export const getTradeButtonLabel = (
  viewedCountryName?: string | null,
  playerCountryName?: string | null,
  removedTradePartners?: string[],
  addedTradePartners?: string[]
): string => {
  return playerHasTradeWith(viewedCountryName, playerCountryName, removedTradePartners, addedTradePartners) ? 'detail_negara_ai.actions.endTrade' : 'detail_negara_ai.actions.trade';
};

export default {
  playerHasTradeWith,
  getTradeButtonClass,
  getTradeButtonLabel,
};