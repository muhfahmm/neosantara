"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { HandHelping, Check, Info } from "lucide-react";
import NotebookModalWrapper from "../../../NotebookModalWrapper";
import MenuInfoModal from "@/app/page/navigasi_menu/2_navigasi_bawah/MenuInfoModal";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import RootModalSidebarLayout from "@/app/page/root_modals_design_menu/RootModalSidebarLayout";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";
import {
  INITIAL_SUBSIDY_ITEMS,
  SubsidyItem,
  calculateSubsidySummary,
  TotalSubsidySummary,
  formatCurrencyCompact,
  clampSubsidyCost
} from "../../../../../../../../../json/5_database_kebijakan_subsidi/index";

import SemuaSektorTab from "./tab_menu/1_semua_sektor/SemuaSektorTab";
import EnergiTab from "./tab_menu/2_energi/EnergiTab";
import PanganTab from "./tab_menu/3_pangan/PanganTab";
import PendidikanKesehatanTab from "./tab_menu/4_pendidikan_kesehatan/PendidikanKesehatanTab";
import TransportasiPerumahanTab from "./tab_menu/5_transportasi_perumahan/TransportasiPerumahanTab";
import UmkmEkonomiTab from "./tab_menu/6_umkm_ekonomi/UmkmEkonomiTab";
import PerlindunganSosialTab from "./tab_menu/7_perlindungan_sosial/PerlindunganSosialTab";
import DetailSubsidiItemModal from "./DetailSubsidiItemModal";

import { generateSubsidiChangeNotification } from "@/app/page/menus/inbox/logic/7_notifikasi_ekonomi/3_kebijakan_subsidi/subsidiChangeLogic";
import { generateDemonstrasiSubsidiNotification } from "@/app/page/menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/demonstrasiEkonomiLogic";
import { getCurrentGameDateString } from "@/app/logic/gameSessionState";
import { calculateSubsidySatisfaction } from "@/app/logic/kepuasanCalculator";
import { calculateEconomicPopulationImpact } from "@/app/logic/economic_logic/economicPopulationImpact";
import { markMissionAsClaimable } from "@/app/page/menus/mission/missionModals";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import {
  getSubsidyLocalizedValues,
  getSubsidyNameTranslationKey,
} from "./subsidyTranslations";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail?: any;
  setCountryDetail?: (detail: any | ((prev: any) => any)) => void;
  forumDialogMode?: boolean;
  onConfirmChanges?: (changes: string[]) => void;
  tabBar?: React.ReactNode;
}

const resolveSubsidyItemsForCountry = (countryDetail: any): SubsidyItem[] => {
  if (countryDetail?.subsidy_states) {
    return INITIAL_SUBSIDY_ITEMS.map((item) => ({
      ...item,
      budgetCost: clampSubsidyCost(item.budgetCost),
      isSubsidized: (countryDetail.subsidy_states as Record<string, boolean>)[item.id] ?? item.isSubsidized,
    }));
  }

  return INITIAL_SUBSIDY_ITEMS.map((item) => ({
    ...item,
    budgetCost: clampSubsidyCost(item.budgetCost),
  }));
};

export default function SubsidiModal({ isOpen, onClose, countryDetail, setCountryDetail, forumDialogMode = false, onConfirmChanges, tabBar }: ModalProps) {
  const { t, language } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const [subsidyItems, setSubsidyItems] = useState<SubsidyItem[]>(() => resolveSubsidyItemsForCountry(countryDetail));
  const [isSavedSuccess, setIsSavedSuccess] = useState<boolean>(false);
  const [selectedDetailItem, setSelectedDetailItem] = useState<SubsidyItem | null>(null);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  // Sinkronisasi instan tanpa network fetch (0ms)
  useEffect(() => {
    if (!isOpen) return;
    setSubsidyItems(resolveSubsidyItemsForCountry(countryDetail));
  }, [isOpen, countryDetail?.slug, countryDetail?.country_slug, countryDetail?.name, countryDetail?.name_id, countryDetail?.subsidy_states]);

  if (!isOpen) return null;

  const toggleSubsidy = (id: string) => {
    let toggledItemName = "";
    let toggledItemNameKey: string | undefined;
    let nextStatus = false;
    let toggledItemCategory = "";

    const nextItems = subsidyItems.map((item) => {
      if (item.id === id) {
        toggledItemName = getSubsidyLocalizedValues(item, t).name;
        toggledItemNameKey = getSubsidyNameTranslationKey(item.id);
        toggledItemCategory = item.category; // Simpan kategori
        nextStatus = !item.isSubsidized;
        return { ...item, isSubsidized: !item.isSubsidized };
      }
      return item;
    });

    setSubsidyItems(nextItems);

    if (forumDialogMode) return;

    if (setCountryDetail) {
      const dateStr = getCurrentGameDateString();
      const notif = toggledItemName
        ? generateSubsidiChangeNotification(toggledItemName, nextStatus, dateStr, toggledItemNameKey)
        : null;
      const subsidyStatesRecord: Record<string, boolean> = {};
      nextItems.forEach((item) => {
        subsidyStatesRecord[item.id] = item.isSubsidized;
      });
      const summary = calculateSubsidySummary(nextItems);
      const newNotifs: any[] = [];
      if (notif) newNotifs.push(notif);

      // --- LOGIKA BARU DIMULAI DI SINI ---

      // 1. Tentukan apakah ini subsidi "Krusial" / Paling Dibutuhkan
      const criticalCategories = ["Pangan", "Energi", "Pendidikan & Kesehatan"]; // Sesuaikan kategori dengan data Anda
      const isCriticalSubsidy = criticalCategories.includes(toggledItemCategory) || id.includes("beras") || id.includes("bbm");

      const countryPop = Number(countryDetail?.jumlah_penduduk || countryDetail?.populasi || 50000000);

      if (!nextStatus) { // Jika user MENCABUT subsidi
        if (isCriticalSubsidy) {
          // Peluang Demo Sangat Tinggi (90%) untuk kebutuhan pokok
          if (Math.random() < 0.90) {
            const demoNotif = generateDemonstrasiSubsidiNotification(toggledItemName, dateStr, countryPop, true, toggledItemNameKey);
            newNotifs.unshift(demoNotif);
          }
        } else if (summary.totalApprovalBonus <= 0) {
          // Logika lama: Jika bukan krusial, tapi total approval udah 0
          if (Math.random() < 0.70) {
            const demoNotif = generateDemonstrasiSubsidiNotification(toggledItemName, dateStr, countryPop, false, toggledItemNameKey);
            newNotifs.unshift(demoNotif);
          }
        }
      }
      // --- LOGIKA BARU SELESAI ---

      setCountryDetail((prev: any) => ({
        ...prev,
        subsidy_states: subsidyStatesRecord,
        total_subsidy_cost: summary.totalCost,
        subsidy_approval_bonus: summary.totalApprovalBonus,
        pending_notifications: [
          ...newNotifs,
          ...(prev?.pending_notifications || [])
        ],
      }));
      markMissionAsClaimable("subsidi");
    }
  };

  const handleSaveSubsidy = async () => {
    const subsidyStatesRecord: Record<string, boolean> = {};
    subsidyItems.forEach((item) => {
      subsidyStatesRecord[item.id] = item.isSubsidized;
    });

    const summary = calculateSubsidySummary(subsidyItems);

    if (setCountryDetail) {
      setCountryDetail((prev: any) => ({
        ...prev,
        subsidy_states: subsidyStatesRecord,
        total_subsidy_cost: summary.totalCost,
        subsidy_approval_bonus: summary.totalApprovalBonus,
      }));
    }

    setIsSavedSuccess(true);
    setTimeout(() => setIsSavedSuccess(false), 2500);
  };

  const confirmForumSubsidies = () => {
    if (setCountryDetail) {
      const initialItems = resolveSubsidyItemsForCountry(countryDetail);
      const changes = subsidyItems.filter(item =>
        initialItems.find(initial => initial.id === item.id)?.isSubsidized !== item.isSubsidized
      );
      if (changes.length > 0) {
        markMissionAsClaimable("subsidi");
      }
      const dateStr = getCurrentGameDateString();
      const countryPop = Number(countryDetail?.jumlah_penduduk || countryDetail?.populasi || 50000000);
      const newNotifs = changes.flatMap(item => {
        const notifications: (
          | ReturnType<typeof generateSubsidiChangeNotification>
          | ReturnType<typeof generateDemonstrasiSubsidiNotification>
        )[] = [generateSubsidiChangeNotification(
          getSubsidyLocalizedValues(item, t).name,
          item.isSubsidized,
          dateStr,
          getSubsidyNameTranslationKey(item.id),
        )];
        const isCriticalSubsidy = ["Pangan", "Energi", "Pendidikan & Kesehatan"].includes(item.category)
          || item.id.includes("beras") || item.id.includes("bbm");
        if (!item.isSubsidized && isCriticalSubsidy && Math.random() < 0.9) {
          notifications.unshift(generateDemonstrasiSubsidiNotification(
            getSubsidyLocalizedValues(item, t).name,
            dateStr,
            countryPop,
            true,
            getSubsidyNameTranslationKey(item.id),
          ));
        } else if (!item.isSubsidized && !isCriticalSubsidy && summary.totalApprovalBonus <= 0 && Math.random() < 0.7) {
          notifications.unshift(generateDemonstrasiSubsidiNotification(
            getSubsidyLocalizedValues(item, t).name,
            dateStr,
            countryPop,
            false,
            getSubsidyNameTranslationKey(item.id),
          ));
        }
        return notifications;
      });
      const subsidyStatesRecord = Object.fromEntries(subsidyItems.map(item => [item.id, item.isSubsidized]));
      setCountryDetail((prev: typeof countryDetail) => ({
        ...prev,
        subsidy_states: subsidyStatesRecord,
        total_subsidy_cost: summary.totalCost,
        subsidy_approval_bonus: summary.totalApprovalBonus,
        pending_notifications: [...newNotifs, ...(prev?.pending_notifications || [])],
      }));
    }

    setIsConfirmDialogOpen(false);
    const initialItems = resolveSubsidyItemsForCountry(countryDetail);
    const changes = subsidyItems
      .filter(item => initialItems.find(initial => initial.id === item.id)?.isSubsidized !== item.isSubsidized)
      .map((item) => t(
        item.isSubsidized
          ? "navigation_economy_purchasing_power.subsidy.changes.reinstated"
          : "navigation_economy_purchasing_power.subsidy.changes.revoked",
        { name: getSubsidyLocalizedValues(item, t).name },
      ));
    onConfirmChanges?.(changes);
    onClose();
  };

  const categoryLabels: Record<string, string> = {
    all: t("navigation_economy_purchasing_power.subsidy.categories.all"),
    Energi: t("navigation_economy_income.subsidies.categories.energy"),
    Pangan: t("navigation_economy_income.subsidies.categories.food"),
    "Pendidikan & Kesehatan": t("navigation_economy_income.subsidies.categories.educationHealth"),
    "Transportasi & Perumahan": t("navigation_economy_income.subsidies.categories.transportHousing"),
    "UMKM & Ekonomi": t("navigation_economy_income.subsidies.categories.smallBusiness"),
    "Perlindungan Sosial": t("navigation_economy_income.subsidies.categories.socialProtection"),
  };
  const categories = Object.entries(categoryLabels).map(([id, label]) => ({ id, label }));

  const summary: TotalSubsidySummary = calculateSubsidySummary(subsidyItems);
  const subsidySatisfaction = calculateSubsidySatisfaction({
    subsidy_states: Object.fromEntries(subsidyItems.map((item) => [item.id, item.isSubsidized])),
  });

  const subsidyStatesRecord = Object.fromEntries(subsidyItems.map((item) => [item.id, item.isSubsidized]));
  const subsidyPopulationImpact = calculateEconomicPopulationImpact({
    ...(countryDetail || {}),
    subsidy_states: subsidyStatesRecord,
  });
  const subsidyMonthlyPopModifier = subsidyPopulationImpact.subsidyMonthlyModifierPercent * 0.25;

  return (
    <>
      <NotebookModalWrapper onClose={onClose}>
        <div className="root-modal-util-b74379da23">

          <RootInfoModalHeader
            title={t("navigation_economy_purchasing_power.subsidy.title")}
            onClose={onClose}
            size="standard"
            icon={<HandHelping aria-hidden="true" />}
            actions={
              <>
              <button type="button" onClick={() => setIsInfoOpen(true)} title={t("navigation_economy_purchasing_power.subsidy.infoButton")} aria-label={t("navigation_economy_purchasing_power.subsidy.infoButton")} className="root-modal-info-button root-modal-util-1697100c43">
                <Info aria-hidden="true" />
              </button>
              {forumDialogMode && (
                <button
                  type="button"
                  onClick={() => setIsConfirmDialogOpen(true)}
                  className="rounded-xl border border-root-accent/40 bg-root-accent px-3 py-2 text-[10px] font-black uppercase tracking-wider text-root-accent-ink transition hover:bg-root-accent/85 sm:px-4"
                >
                  {t("navigation_economy_purchasing_power.subsidy.confirmation.confirm")}
                </button>
              )}
              </>
            }
          />

          {tabBar}

          {/* TOP STATS SUMMARY BANNER */}
          {!forumDialogMode && <div className="subsidy-summary-cards px-4 lg:px-6 py-2 lg:py-3 bg-root-canvas/80 border-b border-root-accent/15 grid grid-cols-2 md:grid-cols-4 gap-2 lg:gap-2.5 shrink-0">
            <div className={`subsidy-summary-card border border-root-accent/20 bg-root-surface p-2 lg:p-2.5 ${rootBorderRadius.card}`}>
              <p className="text-[9px] lg:text-[10px] font-black text-root-subtle uppercase tracking-wider">{t("navigation_economy_purchasing_power.subsidy.summary.totalBudget")}</p>
              <p className="text-xs lg:text-sm font-black text-root-accent mt-0.5">{formatCurrencyCompact(summary.totalCost, language)}</p>
            </div>

            <div className={`subsidy-summary-card border border-root-accent/20 bg-root-surface p-2 lg:p-2.5 ${rootBorderRadius.card}`}>
              <p className="text-[9px] lg:text-[10px] font-black text-root-subtle uppercase tracking-wider">{t("navigation_economy_purchasing_power.subsidy.summary.activeSectors")}</p>
              <p className="text-xs lg:text-sm font-black text-root-text mt-0.5">{t("navigation_economy_purchasing_power.subsidy.summary.sectorCount", { active: summary.activeCount, total: summary.totalCount })}</p>
            </div>

            <div className={`subsidy-summary-card border border-root-accent/20 bg-root-surface p-2 lg:p-2.5 ${rootBorderRadius.card}`}>
              <p className="text-[9px] lg:text-[10px] font-black text-root-subtle uppercase tracking-wider">{t("navigation_economy_purchasing_power.subsidy.summary.approvalSupport")}</p>
              <p className="text-xs lg:text-sm font-black text-emerald-400 mt-0.5">{t("navigation_economy_purchasing_power.subsidy.summary.approvalValue", { percent: summary.totalApprovalBonus })}</p>
            </div>

            <div className={`subsidy-summary-card border border-root-accent/20 bg-root-surface p-2 lg:p-2.5 ${rootBorderRadius.card}`}>
              <p className="text-[9px] lg:text-[10px] font-black text-root-subtle uppercase tracking-wider">{t("navigation_economy_purchasing_power.subsidy.summary.populationImpact")}</p>
              <p className={`text-xs lg:text-sm font-black mt-0.5 ${subsidyMonthlyPopModifier >= 0 ? "text-root-accent" : "text-rose-400"
                }`}>
                {subsidyMonthlyPopModifier >= 0 ? "+" : ""}{subsidyMonthlyPopModifier.toFixed(2)}% / {t("navigation_economy_purchasing_power.monthUnit")}
              </p>
            </div>
          </div>}

          {/* FEEDBACK SUCCESS TOAST */}
          {isSavedSuccess && (
            <div className={`absolute top-24 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 bg-emerald-500 px-6 py-2.5 text-xs font-black uppercase tracking-widest text-root-canvas shadow-2xl animate-in fade-in zoom-in-95 ${rootBorderRadius.card}`}>
              <Check className="w-4 h-4" /> {t("navigation_economy_purchasing_power.subsidy.summary.saved")}
            </div>
          )}

          <RootModalSidebarLayout
            ariaLabel={t("navigation_economy_purchasing_power.subsidy.sidebarLabel")}
            activeItemId={selectedCategory}
            contentClassName="p-4 lg:p-6 2xl:p-8"
            items={categories.map((cat) => ({
              id: cat.id,
              isActive: selectedCategory === cat.id,
              onSelect: () => setSelectedCategory(cat.id),
              label: cat.label,
            }))}
          >
              {selectedCategory === "all" && (
                <SemuaSektorTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "Energi" && (
                <EnergiTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "Pangan" && (
                <PanganTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "Pendidikan & Kesehatan" && (
                <PendidikanKesehatanTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "Transportasi & Perumahan" && (
                <TransportasiPerumahanTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "UMKM & Ekonomi" && (
                <UmkmEkonomiTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

              {selectedCategory === "Perlindungan Sosial" && (
                <PerlindunganSosialTab items={subsidyItems} toggleSubsidy={toggleSubsidy} onOpenDetail={(item) => setSelectedDetailItem(item)} />
              )}

          </RootModalSidebarLayout>
        </div>
      </NotebookModalWrapper>

      <MenuInfoModal
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
        title={t("navigation_economy_purchasing_power.subsidy.info.title")}
        description={t("navigation_economy_purchasing_power.subsidy.info.description")}
      >
        {!forumDialogMode && (
          <div className={`root-satisfaction-index mt-4 border border-root-accent/30 bg-root-surface p-5 ${rootBorderRadius.card}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="root-satisfaction-index-title font-black uppercase tracking-widest text-root-accent">
                {t("navigation_economy_purchasing_power.subsidy.info.satisfaction")}
              </span>
              <span className="root-satisfaction-index-value shrink-0 font-black text-amber-400">
                {subsidySatisfaction} / 100
              </span>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full border border-root-accent/20 bg-root-canvas">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-200"
                style={{ width: `${subsidySatisfaction}%` }}
              />
            </div>
          </div>
        )}
      </MenuInfoModal>
      {/* DETAIL ITEM SUBSIDI MODAL */}
      <DetailSubsidiItemModal
        isOpen={!!selectedDetailItem}
        onClose={() => setSelectedDetailItem(null)}
        item={selectedDetailItem ? subsidyItems.find(i => i.id === selectedDetailItem.id) || selectedDetailItem : null}
        toggleSubsidy={toggleSubsidy}
      />
      {isConfirmDialogOpen && createPortal(
        <div className="fixed inset-0 z-[2147483647] flex items-center justify-center p-4 ">
          <div role="dialog" aria-modal="true" aria-labelledby="subsidy-confirm-title" className={`w-full max-w-md border border-root-accent/30 bg-root-canvas p-6 shadow-2xl ${rootBorderRadius.card}`}>
            <h3 id="subsidy-confirm-title" className="text-lg font-bold text-white">{t("navigation_economy_purchasing_power.subsidy.confirmation.title")}</h3>
            <p className="mt-2 text-sm text-root-body">
              {t("navigation_economy_purchasing_power.subsidy.confirmation.description")}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setIsConfirmDialogOpen(false)} className="rounded-lg border border-root-accent/30 px-4 py-2 text-xs font-semibold text-root-muted transition hover:border-root-accent hover:text-root-accent">{t("navigation_economy_purchasing_power.subsidy.confirmation.back")}</button>
              <button type="button" onClick={confirmForumSubsidies} className="rounded-lg bg-root-accent px-4 py-2 text-xs font-bold text-root-accent-ink transition hover:bg-root-accent/85">{t("navigation_economy_purchasing_power.subsidy.confirmation.confirm")}</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}