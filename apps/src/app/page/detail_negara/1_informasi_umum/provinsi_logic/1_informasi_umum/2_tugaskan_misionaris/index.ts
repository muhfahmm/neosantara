import { Church } from 'lucide-react';
import { getMissionarySuccessChancePercent } from '@/app/page/bonus_logic';
import type { ProvinceAction, ProvinceActionContext, ProvinceActionResult } from '../../provinceActionTypes';

type ProvinceReligionOverrides = Record<string, string>;

function getReligionOverrides(): ProvinceReligionOverrides {
  if (typeof window === 'undefined') return {};
  return (window as Window & {
    neosantara_province_religion_overrides?: ProvinceReligionOverrides;
  }).neosantara_province_religion_overrides || {};
}

export function getProvinceReligionOverride(countryName: string): string | undefined {
  const normalizedCountry = countryName.toLowerCase().trim();
  return Object.entries(getReligionOverrides()).find(
    ([name]) => name.toLowerCase().trim() === normalizedCountry
  )?.[1];
}

async function assignMissionaries({
  targetCountry,
  playerReligion,
  updateTargetReligion,
  playerCountryDetail,
  provinceTension,
  adjustProvinceTension
}: ProvinceActionContext): Promise<ProvinceActionResult> {
  const religion = String(playerReligion || '').trim();
  if (!religion || religion === '-' || religion.toLowerCase() === 'belum tersedia') {
    return {
      succeeded: false,
      messageKey: 'detail_negara_ai.province.validation.missingReligion',
    };
  }
  if (!updateTargetReligion) {
    return {
      succeeded: false,
      messageKey: 'detail_negara_ai.province.validation.religionUpdateUnavailable',
    };
  }

  const successChance = getMissionarySuccessChancePercent(playerCountryDetail);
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
        ? 'side_inbox.dynamicNotifications.provinceActions.missionaryFailed'
        : 'side_inbox.dynamicNotifications.provinceActions.missionaryFailedAtMaximum',
      messageParams: { target: targetCountry, increase: tensionIncrease, chance: successChance },
    };
  }

  await updateTargetReligion(religion);
  if (typeof window !== 'undefined') {
    const gameWindow = window as Window & {
      neosantara_province_religion_overrides?: ProvinceReligionOverrides;
    };
    gameWindow.neosantara_province_religion_overrides = {
      ...getReligionOverrides(),
      [targetCountry]: religion
    };
  }

  return {
    succeeded: true,
    successChance,
    messageKey: 'side_inbox.dynamicNotifications.provinceActions.missionarySucceeded',
    messageParams: { target: targetCountry, religion },
  };
}

const action: ProvinceAction = {
  id: 'tugaskan_misionaris',
  label: 'Tugaskan Misionaris',
  description: 'Mengubah agama mayoritas wilayah ini agar sama dengan agama negara Anda. Penelitian Misi Keagamaan Internasional meningkatkan peluang keberhasilan.',
  icon: Church,
  onConfirm: assignMissionaries
};

export default action;
