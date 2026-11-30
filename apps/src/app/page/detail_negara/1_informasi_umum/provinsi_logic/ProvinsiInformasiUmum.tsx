'use client';

import ProvinsiActionGrid from './ProvinsiActionGrid';
import liberateProvince from './1_informasi_umum/1_beri_kemerdekaan';
import assignMissionaries from './1_informasi_umum/2_tugaskan_misionaris';
import requireTaxes from './1_informasi_umum/3_wajibkan_pajak';
import sendAid from './1_informasi_umum/4_kirim_bantuan';
import instillIdeology from './1_informasi_umum/5_tanamkan_ideologi';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';

interface ProvinsiInformasiUmumProps {
  countryName: string;
  occupyingCountry: string;
  isPbbOccupied?: boolean;
  canLiberatePbbOccupation?: boolean;
  playerReligion?: string;
  targetReligion?: string;
  updateTargetReligion?: (religion: string) => void | Promise<void>;
  playerIdeology?: string;
  targetIdeology?: string;
  updateTargetIdeology?: (ideology: string) => void | Promise<void>;
  provinceBudget?: number;
  provinceNetBalance?: number;
  provinceTension?: number;
  currentDate?: Date;
  provinceData?: Record<string, unknown> | null;
  playerCountryDetail?: Record<string, unknown> | null;
  taxedProvinces?: string[];
  updatePlayerCountryDetail?: (updater: (previous: Record<string, unknown> | null) => Record<string, unknown> | null) => void;
  adjustPlayerNetBalance?: (delta: number) => void;
  onModalVisibilityChange?: (isOpen: boolean) => void;
}

export default function ProvinsiInformasiUmum({
  countryName,
  occupyingCountry,
  isPbbOccupied = false,
  canLiberatePbbOccupation = false,
  playerReligion,
  targetReligion,
  updateTargetReligion,
  playerIdeology,
  targetIdeology,
  updateTargetIdeology,
  provinceBudget,
  provinceNetBalance,
  provinceTension,
  currentDate,
  provinceData,
  playerCountryDetail,
  taxedProvinces,
  updatePlayerCountryDetail,
  adjustPlayerNetBalance,
  onModalVisibilityChange
}: ProvinsiInformasiUmumProps) {
  const { t } = useLanguage();
  return (
    <ProvinsiActionGrid
      targetCountry={countryName}
      occupyingCountry={occupyingCountry}
      playerReligion={playerReligion}
      targetReligion={targetReligion}
      updateTargetReligion={updateTargetReligion}
      playerIdeology={playerIdeology}
      targetIdeology={targetIdeology}
      updateTargetIdeology={updateTargetIdeology}
      provinceBudget={provinceBudget}
      provinceNetBalance={provinceNetBalance}
      provinceTension={provinceTension}
      currentDate={currentDate}
      provinceData={provinceData}
      playerCountryDetail={playerCountryDetail}
      taxedProvinces={taxedProvinces}
      updatePlayerCountryDetail={updatePlayerCountryDetail}
      adjustPlayerNetBalance={adjustPlayerNetBalance}
      onModalVisibilityChange={onModalVisibilityChange}
      actions={canLiberatePbbOccupation
        ? [{
            ...liberateProvince,
            label: t('detail_negara_ai.province.liberateLabel'),
            description: t('detail_negara_ai.province.liberateDescription'),
          }]
        : isPbbOccupied
          ? []
          : [liberateProvince, assignMissionaries, requireTaxes, sendAid, instillIdeology]}
    />
  );
}
