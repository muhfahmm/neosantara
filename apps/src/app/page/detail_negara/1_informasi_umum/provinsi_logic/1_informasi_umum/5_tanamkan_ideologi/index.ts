import { BookOpen } from 'lucide-react';
import { getIdeologySuccessChancePercent } from '@/app/page/bonus_logic';
import type { ProvinceAction, ProvinceActionContext, ProvinceActionResult } from '../../provinceActionTypes';

type ProvinceIdeologyOverrides = Record<string, string>;

function getIdeologyOverrides(): ProvinceIdeologyOverrides {
  if (typeof window === 'undefined') return {};
  return (window as Window & {
    neosantara_province_ideology_overrides?: ProvinceIdeologyOverrides;
  }).neosantara_province_ideology_overrides || {};
}

export function getProvinceIdeologyOverride(countryName: string): string | undefined {
  const normalizedCountry = countryName.toLowerCase().trim();
  return Object.entries(getIdeologyOverrides()).find(
    ([name]) => name.toLowerCase().trim() === normalizedCountry
  )?.[1];
}

async function instillProvinceIdeology({
  targetCountry,
  playerIdeology,
  updateTargetIdeology,
  playerCountryDetail,
  provinceTension,
  adjustProvinceTension
}: ProvinceActionContext): Promise<ProvinceActionResult> {
  const ideology = String(playerIdeology || '').trim();
  if (!ideology || ideology === '-' || ideology.toLowerCase() === 'belum tersedia') {
    return {
      succeeded: false,
      messageKey: 'detail_negara_ai.province.validation.missingIdeology',
    };
  }
  if (!updateTargetIdeology) {
    return {
      succeeded: false,
      messageKey: 'detail_negara_ai.province.validation.ideologyUpdateUnavailable',
    };
  }

  const successChance = getIdeologySuccessChancePercent(playerCountryDetail);
  if (Math.random() * 100 >= successChance) {
    if (!Number.isFinite(provinceTension) || !adjustProvinceTension) {
      return {
        succeeded: false,
        successChance,
        messageKey: 'detail_negara_ai.province.validation.tensionUnavailable',
      };
    }
    const tensionIncrease = Math.min(100 - Number(provinceTension), 2 + Math.floor(Math.random() * 24));
    adjustProvinceTension(tensionIncrease);
    return {
      succeeded: false,
      successChance,
      messageKey: tensionIncrease > 0
        ? 'side_inbox.dynamicNotifications.provinceActions.ideologyFailed'
        : 'side_inbox.dynamicNotifications.provinceActions.ideologyFailedAtMaximum',
      messageParams: { target: targetCountry, increase: tensionIncrease, chance: successChance },
    };
  }

  await updateTargetIdeology(ideology);
  if (typeof window !== 'undefined') {
    const gameWindow = window as Window & {
      neosantara_province_ideology_overrides?: ProvinceIdeologyOverrides;
    };
    gameWindow.neosantara_province_ideology_overrides = {
      ...getIdeologyOverrides(),
      [targetCountry]: ideology
    };
  }

  return {
    succeeded: true,
    successChance,
    messageKey: 'side_inbox.dynamicNotifications.provinceActions.ideologySucceeded',
    messageParams: { target: targetCountry, ideology },
  };
}

const action: ProvinceAction = {
  id: 'tanamkan_ideologi',
  label: 'Tanamkan Ideologi',
  description: 'Menanamkan ideologi negara Anda ke provinsi ini. Penelitian Penyebaran Ideologi meningkatkan peluang keberhasilan.',
  icon: BookOpen,
  onConfirm: instillProvinceIdeology
};

export default action;
