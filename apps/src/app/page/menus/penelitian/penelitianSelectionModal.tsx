'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FlaskConical, X, Banknote, Shield, Globe2, Info } from 'lucide-react';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import RootModalCloseButton from '@/app/page/root_modals_design_menu/RootModalCloseButton';
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import { formatLocaleDate, useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { ATHEISM_RESEARCH_SPEED_BONUS } from '@/app/page/bonus_logic/agama_bonus_logic/ateisme';
import {
  calculateEducationPoints,
  getEducationResearchModifier,
  getResearchContractDurationReduction,
} from '@/app/page/downgrade_logic';
import { isMemberOfUNESCO, isMemberOfITU } from '@/app/page/bonus_logic';
import { getSainsPenelitianResearchSpeedBonusPercent } from '@/app/page/bonus_logic/kementerian_bonus_logic/3_Sains_Penelitian';

export type SelectionCategoryKey = 'ekonomi' | 'militer' | 'diplomasi';

interface PenelitianSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCategory: (category: SelectionCategoryKey) => void;
  religion?: unknown;
  countryDetail?: any;
}

export default function PenelitianSelectionModal({
  isOpen,
  onClose,
  onSelectCategory,
  religion,
  countryDetail,
}: PenelitianSelectionModalProps) {
  const { language, t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const hasAtheismResearchBonus = String(religion || '').trim().toLowerCase() === 'ateisme';
  const countryName = countryDetail?.country || '';
  const isUNESCOMember = isMemberOfUNESCO(countryName);
  const isITUMember = isMemberOfITU(countryName);
  const sainsPenelitianBonus = getSainsPenelitianResearchSpeedBonusPercent(countryDetail);

  const educationPoints = calculateEducationPoints(countryDetail);
  const educationModifier = getEducationResearchModifier(educationPoints);
  const researchContracts = Array.isArray(countryDetail?.researchContracts) ? countryDetail.researchContracts : [];
  const contractBonus = getResearchContractDurationReduction(researchContracts);
  const contractBonusLabel = t('side_penelitian.bonusInfo.contractLabel', {
    count: contractBonus.count,
    percentage: contractBonus.percentage.toFixed(1),
  });
  const educationModifierLabel = educationModifier.percentageChange > 0
    ? t('side_penelitian.bonusInfo.educationPenalty', { percentage: educationModifier.percentageChange })
    : educationModifier.percentageChange < 0
      ? t('side_penelitian.bonusInfo.educationBonus', { percentage: Math.abs(educationModifier.percentageChange) })
      : t('side_penelitian.bonusInfo.educationNeutral');
  const renderResearchContractBonus = () => (
    <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30 mb-1.5">
      {contractBonusLabel}
    </span>
  );

  const [showBonusModal, setShowBonusModal] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!isOpen || !mounted) return null;

  return createPortal(
    <NotebookModalWrapper onClose={onClose} zIndexClass="z-[10000]">
      <div className="root-modal-util-52b6b298fe research-selection-typography">
        {/* Header Identik Root Kepuasan Rakyat */}
        <div className={"satisfaction-modal-header root-modal-util-4450f1d9ee"}>
          <div className={"satisfaction-modal-header-main root-modal-util-935108d13c no-scrollbar"}>
            <div className={"root-modal-util-c7c918256f"}>
              <div className={"root-modal-util-acd42b9a36"}>
                <FlaskConical className={"root-modal-util-ea2c28151c"} />
              </div>
              <div>
                <h2 id="research-selection-title" className={`root-modal-util-6b4648c53a root-modal-util-c2385a463d`}>
                  {t('side_penelitian.title')}
                </h2>
              </div>
            </div>
          </div>

          <div className={"root-modal-util-6cfc7e6ab3"}>
            <button
              type="button"
              onClick={() => setShowBonusModal(true)}
              title={t('side_penelitian.bonusInfo.title')}
              aria-label={t('side_penelitian.bonusInfo.ariaLabel')}
              className={"root-modal-info-button root-modal-util-1697100c43"}
            >
              <Info aria-hidden="true" />
            </button>
            <RootModalCloseButton onClick={onClose} />
          </div>
        </div>

        {/* MODAL / POPOVER BONUS & MODIFIER RISET */}
        {showBonusModal && (
          <div className="absolute inset-0 bg-root-canvas/95 z-50 p-4 sm:p-8 flex flex-col items-center justify-center text-left animate-in fade-in zoom-in duration-200 overflow-y-auto">
            <div className="w-full max-w-md bg-root-surface border border-root-accent/40 rounded-2xl p-4 sm:p-6 shadow-2xl relative">
              <SharedModalCloseButton
                onClick={() => setShowBonusModal(false)}
                className="absolute top-3.5 right-3.5 p-1 rounded-xl border border-root-accent/30 bg-root-canvas text-root-subtle hover:text-root-accent hover:border-root-accent transition-all cursor-pointer"
                appearance="custom"
              >
                <X className="h-4 w-4" />
              </SharedModalCloseButton>

              <div className="flex items-center gap-2 mb-3 pb-2.5 border-b border-root-accent/20 pr-8">
                <div className="p-1.5 rounded-lg bg-root-accent/10 border border-root-accent/30 text-root-accent shrink-0">
                  <Info className="w-4 h-4 text-root-accent" />
                </div>
                <h3 className="text-sm sm:text-base font-black text-root-accent uppercase tracking-wider">
                  {t('side_penelitian.bonusInfo.title')}
                </h3>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">{t('side_penelitian.bonusInfo.unescoMembership')}</span>
                  <span className={`font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] shrink-0 ${isUNESCOMember ? 'bg-root-success/10 text-root-success border border-root-success/30' : 'bg-root-surface text-root-muted border border-root-border'
                    }`}>
                    {isUNESCOMember
                      ? t('side_penelitian.bonusInfo.activeBonus', { effect: t('side_penelitian.bonusInfo.unescoBonus') })
                      : t('side_penelitian.bonusInfo.inactive')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">{t('side_penelitian.bonusInfo.ituMembership')}</span>
                  <span className={`font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] shrink-0 ${isITUMember ? 'bg-root-success/10 text-root-success border border-root-success/30' : 'bg-root-surface text-root-muted border border-root-border'
                    }`}>
                    {isITUMember
                      ? t('side_penelitian.bonusInfo.activeBonus', { effect: t('side_penelitian.bonusInfo.ituBonus') })
                      : t('side_penelitian.bonusInfo.inactive')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">
                    {t('side_penelitian.bonusInfo.educationEffect', { points: educationPoints })}
                  </span>
                  <span className={`font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] shrink-0 ${educationModifier.isPenalty
                    ? 'bg-root-danger/10 text-root-danger border border-root-danger/30'
                    : 'bg-root-success/10 text-root-success border border-root-success/30'
                    }`}>
                    {educationModifierLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">{t('side_penelitian.bonusInfo.atheismReligion')}</span>
                  <span className={`font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] shrink-0 ${hasAtheismResearchBonus ? 'bg-root-danger/10 text-root-danger border border-root-danger/30' : 'bg-root-surface text-root-muted border border-root-border'
                    }`}>
                    {hasAtheismResearchBonus
                      ? t('side_penelitian.bonusInfo.activeBonus', { effect: t('side_penelitian.bonusInfo.atheismBonus') })
                      : t('side_penelitian.bonusInfo.inactive')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">{t('side_penelitian.bonusInfo.researchContracts')}</span>
                  <span className="font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] bg-root-accent/10 text-root-accent border border-root-accent/30 shrink-0">
                    {t('side_penelitian.bonusInfo.contractCount', {
                      count: contractBonus.count,
                      percentage: contractBonus.percentage.toFixed(1),
                    })}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 p-2 sm:p-2.5 rounded-xl bg-root-canvas border border-root-accent/20">
                  <span className="font-semibold text-root-body text-[11px] sm:text-xs">{t('side_penelitian.bonusInfo.scienceResearch')}</span>
                  <span className={`font-bold uppercase px-2 py-0.5 rounded text-[9px] sm:text-[10px] shrink-0 ${sainsPenelitianBonus > 0
                    ? 'bg-root-success/10 text-root-success border border-root-success/30'
                    : 'bg-root-surface text-root-muted border border-root-border'
                    }`}>
                    {sainsPenelitianBonus > 0
                      ? t('side_penelitian.bonusInfo.scienceBonus', { percentage: sainsPenelitianBonus.toFixed(1) })
                      : t('side_penelitian.bonusInfo.inactive')}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setShowBonusModal(false)}
                className="w-full mt-4 py-2 sm:py-2.5 rounded-xl bg-root-accent text-root-canvas font-black text-xs uppercase tracking-wider hover:bg-root-accent/80 transition-all cursor-pointer shadow-md"
              >
                {t('common.understand')}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-1 flex-col items-center justify-center p-2 text-center overflow-hidden">
        {/* 3 CARD HORIZONTAL (GRID 3 SEJAJAR) */}
        <div className="w-full research-selection-grid grid grid-cols-3 gap-2 sm:gap-4 md:gap-6 pt-0 items-stretch">
          {/* CARD 1: EKONOMI */}
          {(() => {
            const slot = countryDetail?.active_research_by_category?.ekonomi || (
              countryDetail?.active_research && String(countryDetail.active_research).includes('otomasi') || String(countryDetail.active_research).includes('manufaktur') || String(countryDetail.active_research).includes('peternakan') || String(countryDetail.active_research).includes('agrikultur') || String(countryDetail.active_research).includes('perikanan') || String(countryDetail.active_research).includes('pangan')
                ? { endDate: countryDetail.active_research_end_date }
                : null
            );
            const endDateStr = slot?.endDate;
            const formattedDate = (() => {
              if (!endDateStr) return '';
              const [y, m, d] = String(endDateStr).split('-').map(Number);
              const date = new Date(y, m - 1, d);
              if (isNaN(date.getTime())) return endDateStr;
              return formatLocaleDate(date, language, { day: 'numeric', month: 'short', year: 'numeric' });
            })();

            return (
              <div className="relative group h-full flex flex-col">
                <button
                  onClick={() => onSelectCategory('ekonomi')}
                  className="w-full group flex flex-col items-center justify-between text-center p-3 sm:p-4 md:p-5 rounded-xl sm:rounded-2xl bg-root-canvas border border-root-accent/30 hover:border-root-accent hover:bg-root-accent/10 active:scale-[0.98] transition-all cursor-pointer shadow-md flex-1 min-h-[160px] lg:min-h-[180px]"
                >
                  <div className="flex flex-col items-center w-full">
                    {formattedDate && (
                      <div className="mb-2 bg-root-surface text-root-accent text-[8px] sm:text-[9px] font-bold px-2 py-0.5 border border-root-accent/30 rounded shadow-sm tracking-wider whitespace-nowrap">
                        {t('side_penelitian.bonusInfo.completed', { date: formattedDate })}
                      </div>
                    )}
                    <div className="p-2 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl bg-root-surface border border-root-accent/40 text-root-accent group-hover:bg-root-accent group-hover:text-root-canvas transition-all shrink-0 mb-2 sm:mb-2.5 shadow-sm">
                      <Banknote className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
                    </div>

                    <span className="text-[8px] sm:text-[9px] md:text-[10px] font-black uppercase px-1.5 sm:px-2 md:px-2.5 py-0.5 sm:py-1 rounded-md bg-root-accent/15 text-root-accent border border-root-accent/30 mb-2 tracking-wider whitespace-nowrap">
                      {t('side_penelitian.categories.ekonomi.tag')}
                    </span>

                    <h3 className="text-[10px] sm:text-xs md:text-sm font-black text-root-text uppercase tracking-wider group-hover:text-root-accent transition-colors leading-tight">
                      {t('side_penelitian.categories.ekonomi.title')}
                    </h3>
                  </div>
                </button>
              </div>
            );
          })()}

          {/* CARD 2: MILITER */}
          {(() => {
            const slot = countryDetail?.active_research_by_category?.militer;
            const endDateStr = slot?.endDate;
            const formattedDate = (() => {
              if (!endDateStr) return '';
              const [y, m, d] = String(endDateStr).split('-').map(Number);
              const date = new Date(y, m - 1, d);
              if (isNaN(date.getTime())) return endDateStr;
              return formatLocaleDate(date, language, { day: 'numeric', month: 'short', year: 'numeric' });
            })();

            return (
              <div className="relative group h-full flex flex-col">
                <button
                  onClick={() => onSelectCategory('militer')}
                  className="w-full group flex flex-col items-center justify-between text-center p-3 sm:p-4 md:p-5 rounded-xl sm:rounded-2xl bg-root-canvas border border-root-accent/30 hover:border-root-accent hover:bg-root-accent/10 active:scale-[0.98] transition-all cursor-pointer shadow-md flex-1 min-h-[160px] lg:min-h-[180px]"
                >
                  <div className="flex flex-col items-center w-full">
                    {formattedDate && (
                      <div className="mb-2 bg-root-surface text-root-accent text-[8px] sm:text-[9px] font-bold px-2 py-0.5 border border-root-accent/30 rounded shadow-sm tracking-wider whitespace-nowrap">
                        {t('side_penelitian.bonusInfo.completed', { date: formattedDate })}
                      </div>
                    )}
                    <div className="p-2 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl bg-root-surface border border-root-accent/40 text-root-accent group-hover:bg-root-accent group-hover:text-root-canvas transition-all shrink-0 mb-2 sm:mb-2.5 shadow-sm">
                      <Shield className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
                    </div>

                    <span className="text-[8px] sm:text-[9px] md:text-[10px] font-black uppercase px-1.5 sm:px-2 md:px-2.5 py-0.5 sm:py-1 rounded-md bg-root-accent/15 text-root-accent border border-root-accent/30 mb-2 tracking-wider whitespace-nowrap">
                      {t('side_penelitian.categories.militer.tag')}
                    </span>

                    <h3 className="text-[10px] sm:text-xs md:text-sm font-black text-root-text uppercase tracking-wider group-hover:text-root-accent transition-colors leading-tight">
                      {t('side_penelitian.categories.militer.title')}
                    </h3>
                  </div>
                </button>
              </div>
            );
          })()}

          {/* CARD 3: DIPLOMASI */}
          {(() => {
            const slot = countryDetail?.active_research_by_category?.diplomasi;
            const endDateStr = slot?.endDate;
            const formattedDate = (() => {
              if (!endDateStr) return '';
              const [y, m, d] = String(endDateStr).split('-').map(Number);
              const date = new Date(y, m - 1, d);
              if (isNaN(date.getTime())) return endDateStr;
              return formatLocaleDate(date, language, { day: 'numeric', month: 'short', year: 'numeric' });
            })();

            return (
              <div className="relative group h-full flex flex-col">
                <button
                  onClick={() => onSelectCategory('diplomasi')}
                  className="w-full group flex flex-col items-center justify-between text-center p-3 sm:p-4 md:p-5 rounded-xl sm:rounded-2xl bg-root-canvas border border-root-accent/30 hover:border-root-accent hover:bg-root-accent/10 active:scale-[0.98] transition-all cursor-pointer shadow-md flex-1 min-h-[160px] lg:min-h-[180px]"
                >
                  <div className="flex flex-col items-center w-full">
                    {formattedDate && (
                      <div className="mb-2 bg-root-surface text-root-accent text-[8px] sm:text-[9px] font-bold px-2 py-0.5 border border-root-accent/30 rounded shadow-sm tracking-wider whitespace-nowrap">
                        {t('side_penelitian.bonusInfo.completed', { date: formattedDate })}
                      </div>
                    )}
                    <div className="p-2 sm:p-2.5 md:p-3 rounded-lg sm:rounded-xl bg-root-surface border border-root-accent/40 text-root-accent group-hover:bg-root-accent group-hover:text-root-canvas transition-all shrink-0 mb-2 sm:mb-2.5 shadow-sm">
                      <Globe2 className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7" />
                    </div>

                    <span className="text-[8px] sm:text-[9px] md:text-[10px] font-black uppercase px-1.5 sm:px-2 md:px-2.5 py-0.5 sm:py-1 rounded-md bg-root-accent/15 text-root-accent border border-root-accent/30 mb-2 tracking-wider whitespace-nowrap">
                      {t('side_penelitian.categories.diplomasi.tag')}
                    </span>

                    <h3 className="text-[10px] sm:text-xs md:text-sm font-black text-root-text uppercase tracking-wider group-hover:text-root-accent transition-colors leading-tight">
                      {t('side_penelitian.categories.diplomasi.title')}
                    </h3>
                  </div>
                </button>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  </NotebookModalWrapper>,
  document.body
);
}