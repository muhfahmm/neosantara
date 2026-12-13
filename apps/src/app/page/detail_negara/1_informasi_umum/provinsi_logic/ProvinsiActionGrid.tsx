'use client';

import { useEffect, useState } from 'react';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import type { ProvinceAction, ProvinceActionEventDetail } from './provinceActionTypes';
import { PROVINCE_ACTION_EVENT } from './provinceActionTypes';
import MissionaryResultModal from './1_informasi_umum/2_tugaskan_misionaris/MissionaryResultModal';
import IdeologyResultModal from './1_informasi_umum/5_tanamkan_ideologi/IdeologyResultModal';
import ProvinceAidModal from './1_informasi_umum/4_kirim_bantuan/ProvinceAidModal';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import { applyProvinceTensionChange } from './ketegangan_provinsi';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

interface MissionaryResult {
  actionId: string;
  targetCountry: string;
  actionLabel: string;
  succeeded: boolean;
  successChance: number;
  message: string;
}

interface ProvinsiActionGridProps {
  actions: ProvinceAction[];
  targetCountry: string;
  occupyingCountry: string;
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

export default function ProvinsiActionGrid({
  actions,
  targetCountry,
  occupyingCountry,
  playerReligion,
  targetReligion,
  updateTargetReligion,
  playerIdeology,
  targetIdeology,
  updateTargetIdeology,
  provinceBudget,
  provinceNetBalance,
  playerCountryDetail,
  taxedProvinces,
  updatePlayerCountryDetail,
  adjustPlayerNetBalance,
  onModalVisibilityChange,
  provinceTension = 25,
  currentDate,
  provinceData
}: ProvinsiActionGridProps) {
  const { t, language } = useLanguage();
  const localizedTargetCountry = getLocalizedCountryName(targetCountry, language);
  const [selectedAction, setSelectedAction] = useState<ProvinceAction | null>(null);
  const [missionaryResult, setMissionaryResult] = useState<MissionaryResult | null>(null);
  const isProvinceModalOpen = Boolean(selectedAction || missionaryResult);

  useEffect(() => {
    onModalVisibilityChange?.(isProvinceModalOpen);
  }, [isProvinceModalOpen, onModalVisibilityChange]);
  const missionaryCompleted = Boolean(
    playerReligion?.trim() &&
    targetReligion?.trim() &&
    playerReligion.trim().toLocaleLowerCase() === targetReligion.trim().toLocaleLowerCase()
  );
  const taxAlreadyEnforced = Boolean(
    taxedProvinces?.some(country => country.toLowerCase().trim() === targetCountry.toLowerCase().trim())
  );
  const ideologyCompleted = Boolean(
    playerIdeology?.trim() &&
    targetIdeology?.trim() &&
    playerIdeology.trim().toLocaleLowerCase() === targetIdeology.trim().toLocaleLowerCase()
  );
  const adjustProvinceTension = (delta: number) => {
    if (!updatePlayerCountryDetail) return;
    applyProvinceTensionChange({
      targetCountry,
      occupyingCountry,
      currentTension: provinceTension,
      delta,
      currentDate: currentDate ?? new Date(),
      updatePlayerCountryDetail
    });
  };
  const provinceNameInDescription = language === 'id' &&
    (selectedAction?.id === 'intimidasi' || selectedAction?.id === 'jarah_provinsi');

  const confirmAction = async (aidCategory?: string, aidItemLabel?: string) => {
    if (!selectedAction) return;
    let actionSucceeded = true;
    let actionMessage: string | undefined;
    let actionMessageKey: string | undefined;
    let actionMessageParams: Record<string, string | number> | undefined;
    let actionMessageParamKeys: Record<string, string> | undefined;
    let successChance: number | undefined;
    try {
      const result = await selectedAction.onConfirm?.({
        targetCountry,
        occupyingCountry,
        language,
        playerCountry: String(playerCountryDetail?.country || playerCountryDetail?.nama_negara || playerCountryDetail?.country_name || ''),
        playerReligion,
        updateTargetReligion,
        playerIdeology,
        targetIdeology,
        updateTargetIdeology,
        provinceBudget,
        provinceNetBalance,
        playerCountryDetail,
        taxedProvinces,
        updatePlayerCountryDetail,
        adjustPlayerNetBalance,
        provinceTension,
        adjustProvinceTension,
        provinceData,
        aidCategory,
        aidItemLabel
      });
      if (typeof result === 'string' || result === undefined) {
        actionMessage = result;
      } else {
        actionSucceeded = result.succeeded;
        actionMessageKey = result.messageKey;
        actionMessageParams = result.messageParams;
        actionMessageParamKeys = result.messageParamKeys;
        actionMessage = actionMessageKey
          ? t(actionMessageKey, {
              ...actionMessageParams,
              ...Object.fromEntries(
                Object.entries(actionMessageParamKeys ?? {}).map(([name, key]) => [name, t(key)])
              ),
            })
          : result.message;
        successChance = result.successChance;
      }
    } catch (error) {
      console.error('[ProvinceAction] Action failed.', error);
      actionSucceeded = false;
      actionMessage = t('detail_negara_ai.province.actionFailedProcess');
    }
    if (selectedAction.id === 'tugaskan_misionaris' || selectedAction.id === 'tanamkan_ideologi') {
      setMissionaryResult({
        actionId: selectedAction.id,
        targetCountry,
        actionLabel: selectedAction.id === 'tanamkan_ideologi' ? t('detail_negara_ai.province.ideologyLabel') : t('detail_negara_ai.province.missionaryLabel'),
        succeeded: actionSucceeded,
        successChance: successChance ?? 75,
        message: actionMessage || t('detail_negara_ai.province.actionCompletionMessage', {
          action: t(`detail_negara_ai.province.actionOptions.${selectedAction.id}.label`),
          status: actionSucceeded ? t('detail_negara_ai.province.succeededLower') : t('detail_negara_ai.province.failedLower'),
        })
      });
    }
    const detail: ProvinceActionEventDetail = {
      actionId: selectedAction.id,
      actionLabel: selectedAction.label,
      targetCountry,
      occupyingCountry,
      playerCountry: String(playerCountryDetail?.country || playerCountryDetail?.nama_negara || playerCountryDetail?.country_name || ''),
      actionSucceeded,
      actionMessage,
      actionMessageKey,
      actionMessageParams,
      actionMessageParamKeys,
      successChance
    };
    window.dispatchEvent(new CustomEvent(PROVINCE_ACTION_EVENT, { detail }));
    setSelectedAction(null);
  };

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 items-stretch gap-4 pt-6">
        {actions.map(({ id, icon: Icon }) => {
          const missionaryActive = id === 'tugaskan_misionaris' && missionaryCompleted;
          const ideologyActive = id === 'tanamkan_ideologi' && ideologyCompleted;
          const taxActive = id === 'wajibkan_pajak' && taxAlreadyEnforced;
          const isActive = missionaryActive || ideologyActive || taxActive;
          const displayLabel = missionaryActive
            ? t('detail_negara_ai.province.sameReligion')
            : ideologyActive
              ? t('detail_negara_ai.province.sameIdeology')
              : taxActive
                ? t('detail_negara_ai.province.taxEnforced')
                : t(`detail_negara_ai.province.actionOptions.${id}.label`);
          return (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (!isActive) setSelectedAction(actions.find(action => action.id === id) || null);
            }}
            disabled={isActive}
            className={`w-full min-w-0 h-32 rounded-xl p-5 flex flex-col items-center justify-center gap-3 text-root-accent transition-all cursor-pointer group ${
              isActive
                ? 'border-2 border-root-accent bg-root-accent/20 hover:bg-root-accent/30'
                : 'bg-root-canvas border border-root-accent/20 hover:shadow-md hover:border-root-accent/50 hover:bg-root-accent/10'
            }`}
            aria-pressed={isActive}
            title={missionaryActive
              ? t('detail_negara_ai.province.sameReligionTitle')
              : ideologyActive
                ? t('detail_negara_ai.province.sameIdeologyTitle')
                : taxActive
                  ? t('detail_negara_ai.province.taxEnforcedTitle')
                  : undefined}
          >
            <Icon className="h-8 w-8 text-root-accent group-hover:scale-110 transition-transform" />
            <span className="text-xs font-black uppercase tracking-wider text-center leading-tight">{displayLabel}</span>
          </button>
          );
        })}
      </div>

      {selectedAction?.id === 'kirim_bantuan' && (
        <ProvinceAidModal
          targetCountry={targetCountry}
          provinceData={provinceData}
          provinceTension={provinceTension}
          onClose={() => setSelectedAction(null)}
          onConfirm={(category, itemLabel) => confirmAction(category, itemLabel)}
        />
      )}

      {selectedAction && selectedAction.id !== 'kirim_bantuan' && (
        <NotebookModalWrapper
          compact
          zIndexClass="z-[200000]"
          portalToRoot
          frameClassName="root-confirm-modal-frame province-action-modal-frame"
          hideWhenInfoModalOpen={false}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="province-action-title"
            className="w-full flex flex-col p-4 sm:p-5 font-sans text-white"
          >
            <RootInfoModalHeader
              title={`${t('detail_negara_ai.province.confirmPrefix')} ${t(`detail_negara_ai.province.actionOptions.${selectedAction.id}.label`)}`}
              titleId="province-action-title"
              onClose={() => setSelectedAction(null)}
              size="compact"
            />
            <p className="text-sm text-[#B7D5CD] mb-6 leading-relaxed">
              {t(`detail_negara_ai.province.actionOptions.${selectedAction.id}.description`, { province: localizedTargetCountry })}
              {!provinceNameInDescription && <> {t('detail_negara_ai.province.targetLabel')}: <strong>{localizedTargetCountry}</strong>.</>}
            </p>
            <div className="mt-2 flex flex-col sm:flex-row gap-3 justify-end pt-4 border-t border-root-accent/20">
              <button
                type="button"
                onClick={() => setSelectedAction(null)}
                className="w-full sm:w-auto rounded-lg border border-root-accent/30 px-6 py-2 text-xs font-black uppercase tracking-widest text-root-accent hover:bg-root-accent/10"
              >
                {t('detail_negara_ai.common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => confirmAction()}
                className="w-full sm:w-auto rounded-lg bg-root-accent px-6 py-2 text-xs font-black uppercase tracking-widest text-root-canvas hover:bg-[#00D991]"
              >
                {t('detail_negara_ai.common.confirm')}
              </button>
            </div>
          </div>
        </NotebookModalWrapper>
      )}

      {missionaryResult && (missionaryResult.actionId === 'tanamkan_ideologi'
        ? (
          <IdeologyResultModal
            targetCountry={missionaryResult.targetCountry}
            succeeded={missionaryResult.succeeded}
            successChance={missionaryResult.successChance}
            message={missionaryResult.message}
            onClose={() => setMissionaryResult(null)}
          />
        )
        : (
          <MissionaryResultModal
            targetCountry={missionaryResult.targetCountry}
            succeeded={missionaryResult.succeeded}
            successChance={missionaryResult.successChance}
            message={missionaryResult.message}
            actionLabel={missionaryResult.actionLabel}
            onClose={() => setMissionaryResult(null)}
          />
        ))}
    </>
  );
}