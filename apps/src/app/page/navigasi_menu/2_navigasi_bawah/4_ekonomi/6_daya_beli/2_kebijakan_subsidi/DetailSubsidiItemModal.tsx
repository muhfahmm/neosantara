"use client";

import React from "react";
import { HandHelping, Info, ShieldAlert, TrendingUp, TrendingDown, DollarSign, Check } from "lucide-react";
import NotebookModalWrapper from "../../../NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";
import { SubsidyItem, formatCurrencyCompact } from "../../../../../../../../../json/5_database_kebijakan_subsidi/index";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface DetailSubsidiItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: SubsidyItem | null;
  toggleSubsidy?: (id: string) => void;
}

const SUBSIDY_NAME_KEYS: Record<string, string> = {
  sub_bbm: "fuel",
  sub_listrik: "electricity",
  sub_lpg: "cookingGas",
  sub_pdam: "water",
  sub_pupuk: "fertilizer",
  sub_sembako: "staplePrice",
  sub_bantuan_pangan: "emergencyFood",
  sub_pendidikan: "education",
  sub_bpjs: "healthcare",
  sub_vaksin: "vaccination",
  sub_transport_publik: "publicTransport",
  sub_perumahan: "housing",
  sub_ev: "greenTransport",
  sub_kur: "microcredit",
  sub_pajak_umkm: "microTax",
  sub_blt: "cashAid",
  sub_pensiun: "pension",
  sub_bencana: "disaster",
};

const SUBSIDY_CATEGORY_KEYS: Record<string, string> = {
  Energi: "energy",
  Pangan: "food",
  "Pendidikan & Kesehatan": "educationHealth",
  "Transportasi & Perumahan": "transportHousing",
  "UMKM & Ekonomi": "smallBusiness",
  "Perlindungan Sosial": "socialProtection",
};

const SUBSIDY_DESC_ZH: Record<string, string> = {
  sub_bbm: "保持公共交通车队、物流配送及民众的燃油价格处于可负担水平。",
  sub_listrik: "补贴居民与中小微企业电价，保障家庭日常用电与生产稳定。",
  sub_lpg: "稳定家用液化气价格，减轻低收入家庭的日常能源支出。",
  sub_pdam: "补贴清洁自来水供应，确保所有居民都能以低价获得安全饮用水。",
  sub_pupuk: "降低农民化肥采购成本，提升全国农业产量与粮食自给率。",
  sub_sembako: "稳定大米、食用油、糖等基本生活物资的市场零售价格。",
  sub_bantuan_pangan: "向受灾与贫困地区发放紧急粮食援助，防止饥荒与营养不良。",
  sub_pendidikan: "提供学费补贴与学生奖学金，提升国民受教育水平与人力素质。",
  sub_bpjs: "资助全民医疗保险，确保民众在公立医院获得免费或低价诊疗。",
  sub_vaksin: "提供免费公共免疫与疫苗接种计划，降低流行病爆发风险。",
  sub_transport_publik: "补贴公交、地铁与铁路票价，降低城市通勤成本与交通拥堵。",
  sub_perumahan: "为低收入家庭提供经济适用房与房贷利息补贴，减少住房赤字。",
  sub_ev: "为电动与绿色交通工具提供购置补贴，加速清洁能源转型。",
  sub_kur: "为中小微企业提供低息小额信贷，激发地方创业与就业活力。",
  sub_pajak_umkm: "减免中小微企业税负，帮助小型商户在经济波动中稳健经营。",
  sub_blt: "向贫困与弱势家庭直接发放现金补贴，维持基本消费购买力。",
  sub_pensiun: "为退休老人与退伍人员提供养老金保障，维护社会晚年福利。",
  sub_bencana: "设立灾后重建与应急救助基金，加快受灾地区恢复生产生活。",
};

function localizeRiskLevel(risk: string, language: string): string {
  const r = (risk || "").toLowerCase();
  const table: Record<string, Record<string, string>> = {
    "zh-CN": { kritis: "极高", tinggi: "高", sedang: "中", rendah: "低" },
    en: { kritis: "Critical", tinggi: "High", sedang: "Medium", rendah: "Low" },
    es: { kritis: "Crítico", tinggi: "Alto", sedang: "Medio", rendah: "Bajo" },
    de: { kritis: "Kritisch", tinggi: "Hoch", sedang: "Mittel", rendah: "Niedrig" },
    ar: { kritis: "حرج", tinggi: "مرتفع", sedang: "متوسط", rendah: "منخفض" },
    ja: { kritis: "極高", tinggi: "高", sedang: "中", rendah: "低" },
    ko: { kritis: "매우 높음", tinggi: "높음", sedang: "보통", rendah: "낮음" },
  };
  return table[language]?.[r] ?? risk;
}

export default function DetailSubsidiItemModal({
  isOpen,
  onClose,
  item,
  toggleSubsidy,
}: DetailSubsidiItemModalProps) {
  const { t, language } = useLanguage();
  if (!isOpen || !item) return null;

  const itemNameKey = SUBSIDY_NAME_KEYS[item.id];
  const categoryKey = SUBSIDY_CATEGORY_KEYS[item.category];
  const localizedName = itemNameKey
    ? t(`navigation_economy_income.subsidies.items.${itemNameKey}`)
    : item.name;
  const localizedCategory = categoryKey
    ? t(`navigation_economy_income.subsidies.categories.${categoryKey}`)
    : item.category;
  const localizedDescription =
    language === "zh-CN" && SUBSIDY_DESC_ZH[item.id]
      ? SUBSIDY_DESC_ZH[item.id]
      : item.description;
  const localizedRisk = localizeRiskLevel(item.demoRiskIfDisabled, language);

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
                {formatCurrencyCompact(item.budgetCost)}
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