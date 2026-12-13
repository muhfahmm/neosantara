"use client";

import React from "react";
import { HandHelping, Info, ShieldAlert, TrendingUp, TrendingDown, DollarSign, Check } from "lucide-react";
import NotebookModalWrapper from "../../../NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";
import { SubsidyItem, formatCurrencyCompact } from "../../../../../../../../../json/5_database_kebijakan_subsidi/index";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getSubsidyLocalizedValues } from "./subsidyTranslations";

interface DetailSubsidiItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: SubsidyItem | null;
  toggleSubsidy?: (id: string) => void;
}

export default function DetailSubsidiItemModal({
  isOpen,
  onClose,
  item,
  toggleSubsidy,
}: DetailSubsidiItemModalProps) {
  const { t, language } = useLanguage();
  if (!isOpen || !item) return null;

  const { name: localizedName, category: localizedCategory, description: localizedDescription, risk: localizedRisk } =
    getSubsidyLocalizedValues(item, t);

  return (
    <NotebookModalWrapper
      onClose={onClose}
      zIndexClass="z-[70]"
      contentSized
      frameClassName="subsidy-detail-modal-frame content-sized-info-frame"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <RootInfoModalHeader
          title={t("navigation_economy_purchasing_power.subsidyDetail.title")}
          onClose={onClose}
          size="standard"
          icon={<HandHelping aria-hidden="true" />}
        />

        {/* Content Body */}
        <div className="subsidy-detail-modal-body flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-root-surface p-3 sm:p-4 custom-scrollbar">

          {/* Badge & Title */}
          <div>
            <span className={`subsidy-detail-category-badge ${rootModalTypography.label} mb-2 inline-block rounded-full border border-root-accent/30 bg-root-accent/10 px-2.5 py-0.5 !text-root-accent`}>
              {t("navigation_economy_purchasing_power.subsidyDetail.sectorBadge", { category: localizedCategory })}
            </span>
            <h3 className={`${rootModalTypography.sectionTitle} !text-root-text leading-tight`}>
              {localizedName}
            </h3>
          </div>

          {/* Card Description */}
          <div className={`bg-root-surface border border-root-accent/20 p-3 ${rootBorderRadius.card} space-y-2`}>
            <div className={`${rootModalTypography.sectionTitle} flex items-center gap-2 !text-root-accent`}>
              <Info className="h-4 w-4 shrink-0" />
              <span>{t("navigation_economy_purchasing_power.subsidyDetail.policyDescription")}</span>
            </div>
            <p className={`${rootModalTypography.body} pl-6`}>
              {localizedDescription}
            </p>
          </div>

          {/* Metric Stats Grid */}
          <div className="grid grid-cols-2 gap-2">

            {/* Biaya Anggaran */}
            <div className={`bg-root-surface p-2.5 ${rootBorderRadius.card} border border-root-accent/20`}>
              <div className={`${rootModalTypography.label} mb-1 flex items-center gap-1.5`}>
                <DollarSign className="h-3.5 w-3.5 text-root-accent" />
                <span>{t("navigation_economy_purchasing_power.subsidyDetail.budgetCost")}</span>
              </div>
              <span className="text-[length:var(--modal-font-value)] font-black text-root-accent">
                {formatCurrencyCompact(item.budgetCost, language)}
              </span>
            </div>

            {/* Approval Impact */}
            <div className={`bg-root-surface p-2.5 ${rootBorderRadius.card} border border-root-accent/20`}>
              <div className={`${rootModalTypography.label} mb-1 flex items-center gap-1.5`}>
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t("navigation_economy_purchasing_power.subsidyDetail.approvalBonus")}</span>
              </div>
              <span className="text-[length:var(--modal-font-value)] font-black text-emerald-400">
                +{item.approvalImpact}% {t("navigation_economy_purchasing_power.subsidyDetail.approvalUnit")}
              </span>
            </div>

            {/* Inflasi */}
            <div className={`bg-root-surface p-2.5 ${rootBorderRadius.card} border border-root-accent/20`}>
              <div className={`${rootModalTypography.label} mb-1 flex items-center gap-1.5`}>
                <TrendingDown className="h-3.5 w-3.5 text-blue-400" />
                <span>{t("navigation_economy_purchasing_power.subsidyDetail.inflationReduction")}</span>
              </div>
              <span className="text-[length:var(--modal-font-value)] font-black text-blue-400">
                -{item.inflationReduction}% {t("navigation_economy_purchasing_power.subsidyDetail.inflationUnit")}
              </span>
            </div>

            {/* Risiko Demo */}
            <div className={`bg-root-surface p-2.5 ${rootBorderRadius.card} border border-root-accent/20`}>
              <div className={`${rootModalTypography.label} mb-1 flex items-center gap-1.5`}>
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                <span>{t("navigation_economy_purchasing_power.subsidyDetail.revocationRisk")}</span>
              </div>
              <span className={`text-[length:var(--modal-font-value)] font-black ${item.demoRiskIfDisabled === 'Kritis' ? 'text-rose-500' :
                  item.demoRiskIfDisabled === 'Tinggi' ? 'text-amber-400' : 'text-emerald-400'
                }`}>
                {localizedRisk}
              </span>
            </div>

          </div>

          {/* Status & Action Footer */}
          <div className={`bg-root-surface border border-root-accent/20 p-3 ${rootBorderRadius.card} flex items-center justify-between gap-3`}>
            <div>
              <p className={rootModalTypography.label}>{t("navigation_economy_purchasing_power.subsidyDetail.currentAllocationStatus")}</p>
              <p className={`text-[length:var(--modal-font-value)] font-black uppercase mt-0.5 ${item.isSubsidized ? 'text-emerald-400' : 'text-root-subtle'}`}>
                {item.isSubsidized ? t("navigation_economy_purchasing_power.subsidyDetail.statusActive") : t("navigation_economy_purchasing_power.subsidyDetail.statusInactive")}
              </p>
            </div>

            {toggleSubsidy && (
              <button
                onClick={() => toggleSubsidy(item.id)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-1.5 ${item.isSubsidized
                    ? "bg-root-modal-negative-bg text-root-modal-negative border border-root-modal-negative/40 hover:border-root-modal-negative"
                    : "bg-root-modal-positive-bg text-root-modal-positive border border-root-modal-positive-border hover:border-root-modal-positive"
                  }`}
              >
                {item.isSubsidized ? (
                  <>{t("navigation_economy_purchasing_power.subsidyDetail.revokeSubsidy")}</>
                ) : (
                  <><Check className="h-3.5 w-3.5" /> {t("navigation_economy_purchasing_power.subsidyDetail.activateSubsidy")}</>
                )}
              </button>
            )}
          </div>

        </div>
      </div>
    </NotebookModalWrapper>
  );
}