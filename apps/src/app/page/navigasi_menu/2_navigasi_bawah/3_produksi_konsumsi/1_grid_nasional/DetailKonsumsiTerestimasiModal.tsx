"use client";

import React, { useState, useMemo } from "react";
import { Zap, Activity, Building2, Home, Factory, Search, Shield, TrendingUp, TrendingDown } from "lucide-react";
import { getCountryConsumptionBreakdown } from "./consumptionLogic";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import RootModalCloseButton from "@/app/page/root_modals_design_menu/RootModalCloseButton";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface DetailKonsumsiTerestimasiModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail: any;
  metadata?: Record<string, any>;
  estimatedConsumptionMW: number;
  onNavigateToMenu?: (category: string, itemKey: string) => void;
}

const BUILDING_KEY_ALIASES: Record<string, string> = {
  legal_aid: "pusat_bantuan_hukum",
  stadium_int: "stadion_internasional",
  gym_center: "gym",
  lapangan_golf: "golf",
  esports_arena: "esports",
  gokart_circuit: "gokart",
  pusat_belanja: "mall",
  gedung_teater: "teater",
  akademi_kepolisian: "akademi_polisi",
};

const GAME_FACILITY_KEYS = new Set([
  "rumah_subsidi", "apartemen", "mansion", "jalan_raya", "terminal_bus",
  "pelabuhan", "bandara", "prasekolah", "dasar", "menengah", "universitas",
  "laboratorium", "observatorium", "pusat_bantuan_hukum",
  "pengadilan", "kejaksaan", "pos_polisi", "armada_mobil_polisi", "akademi_polisi",
  "kolam_renang", "hotel", "barak", "gudang_senjata", "hangar_tank",
  "pangkalan_udara", "pangkalan_laut", "markas_komando", "pos_perbatasan",
  "sistem_radar", "kantor_polisi", "akademi_kepolisian",
]);

const ELECTRICITY_BUILDING_KEYS = new Set([
  "emas", "uranium", "batu_bara", "minyak_bumi", "gas_alam", "garam",
  "kejaksaan_court", "markas_besar_polri", "pusat_forensik", "network_cctv",
]);

export default function DetailKonsumsiTerestimasiModal({
  isOpen,
  onClose,
  countryDetail,
  metadata = {},
  estimatedConsumptionMW,
  onNavigateToMenu,
}: DetailKonsumsiTerestimasiModalProps) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<"semua" | "produksi" | "tempat_umum" | "hunian" | "pertahanan">("semua");
  const [searchQuery, setSearchQuery] = useState("");

  const breakdown = useMemo(() => {
    return getCountryConsumptionBreakdown(countryDetail, metadata);
  }, [countryDetail, metadata]);

  const {
    totalProductionMW,
    hunianBreakdown,
    tempatUmumBreakdown,
    pertahananBreakdown,
    produksiBreakdown,
    totalHunianConsumption,
    totalTempatUmumConsumption,
    totalPertahananConsumption,
    totalProduksiConsumption,
    totalAllBreakdownConsumption,
  } = breakdown;

  // Gabungkan semua item
  const allItems = useMemo(() => {
    return [
      ...produksiBreakdown.map((i) => ({ ...i, category: "produksi" })),
      ...tempatUmumBreakdown.map((i) => ({ ...i, category: "tempat_umum" })),
      ...hunianBreakdown.map((i) => ({ ...i, category: "hunian" })),
      ...pertahananBreakdown.map((i) => ({ ...i, category: "pertahanan" })),
    ];
  }, [produksiBreakdown, tempatUmumBreakdown, hunianBreakdown, pertahananBreakdown]);

  const localizedItems = useMemo(() => allItems.map((item) => {
    const key = BUILDING_KEY_ALIASES[item.key] ?? item.key;
    const buildingPath = ELECTRICITY_BUILDING_KEYS.has(key)
      ? `navigation_electricity_grid.detail.buildings.${key}`
      : item.category === "hunian"
        ? `navigation_construction_housing.buildings.${key}`
        : item.category === "pertahanan"
          ? `game.consumptionDetailModal.facilities.${key}`
          : item.category === "produksi"
            ? `detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.${key}.label`
            : GAME_FACILITY_KEYS.has(key)
              ? `game.consumptionDetailModal.facilities.${key}`
              : `navigation_construction_public_places.facilities.${key}`;
    const translatedLabel = t(buildingPath);
    const sectorPath = `navigation_electricity_grid.detail.sectors.${item.sector}`;
    const translatedSector = t(sectorPath);
    return {
      ...item,
      label: !translatedLabel || translatedLabel === buildingPath
        ? t("navigation_electricity_grid.unavailable")
        : translatedLabel,
      sector: !translatedSector || translatedSector === sectorPath
        ? t("navigation_electricity_grid.unavailable")
        : translatedSector,
    };
  }), [allItems, t]);

  const filteredItems = useMemo(() => {
    return localizedItems.filter((item) => {
      const matchTab = activeTab === "semua" || item.category === activeTab;
      const matchQuery =
        item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.sector.toLowerCase().includes(searchQuery.toLowerCase());
      return matchTab && matchQuery && (item.count > 0 || item.total > 0);
    });
  }, [localizedItems, activeTab, searchQuery]);

  const nettoMW = totalProductionMW - totalAllBreakdownConsumption;

  if (!isOpen) return null;

  return (
    <NotebookModalWrapper onClose={onClose}>
      <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">

        {/* HEADER */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-rose-500/20 flex items-center justify-between bg-root-canvas relative z-10 gap-2 shrink-0 rounded-t-2xl">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="p-1 sm:p-1.5 bg-root-surface rounded-lg border border-rose-500/40 text-rose-400 shrink-0">
              <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <h2 className="text-[length:var(--modal-font-title)] font-bold text-rose-400 tracking-tight leading-none uppercase">{t("navigation_electricity_grid.detail.title")}</h2>
            </div>
          </div>

          <RootModalCloseButton onClick={onClose} />
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 bg-root-canvas/90 relative z-10 custom-scrollbar space-y-4 sm:space-y-6">

          {/* CARD SUMMARY GRID: ROW 1 (3 KARTU UTAMA) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3.5">

            {/* Total Produksi Listrik */}
            <div className="bg-emerald-950/40 border border-emerald-500/40 p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-emerald-400">{t("navigation_electricity_grid.totalProduction")}</p>
                </div>
                <p className="text-sm sm:text-base lg:text-lg font-black font-mono tabular-nums game-stat-number text-emerald-400 mt-1 break-words">
                  {totalProductionMW.toLocaleString(language, { maximumFractionDigits: 2 })} <span className="text-xs font-bold font-sans text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-emerald-300/70 mt-1.5 font-medium">{t("navigation_electricity_grid.detail.activePlants")}</p>
            </div>

            {/* Total Konsumsi */}
            <div className="bg-rose-950/40 border border-rose-500/40 p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-rose-400">{t("navigation_electricity_grid.detail.estimatedConsumption")}</p>
                </div>
                <p className="text-sm sm:text-base lg:text-lg font-black font-mono tabular-nums game-stat-number text-rose-400 mt-1 break-words">
                  {totalAllBreakdownConsumption.toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span className="text-xs font-bold font-sans text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-rose-300/70 mt-1.5 font-medium">{t("navigation_electricity_grid.detail.nationalEnergyLoad")}</p>
            </div>

            {/* Total Netto Listrik */}
            <div className={`p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between ${nettoMW >= 0 ? 'bg-cyan-950/40 border border-cyan-500/40' : 'bg-amber-950/40 border border-amber-500/40'}`}>
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Activity className={`w-3.5 h-3.5 shrink-0 ${nettoMW >= 0 ? 'text-cyan-400' : 'text-amber-400'}`} />
                  <p className={`text-[9px] font-black uppercase tracking-wider ${nettoMW >= 0 ? 'text-cyan-400' : 'text-amber-400'}`}>{t("navigation_electricity_grid.detail.netElectricity")}</p>
                </div>
                <p className={`text-sm sm:text-base lg:text-lg font-black font-mono tabular-nums game-stat-number mt-1 break-words ${nettoMW >= 0 ? 'text-cyan-400' : 'text-rose-400'}`}>
                  {nettoMW >= 0 ? '+' : ''}{nettoMW.toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span className="text-xs font-bold font-sans text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className={`text-[9px] mt-1.5 font-medium ${nettoMW >= 0 ? 'text-cyan-300/70' : 'text-amber-300/70'}`}>
                {nettoMW >= 0 ? t("navigation_electricity_grid.detail.nationalSurplus") : t("navigation_electricity_grid.detail.nationalDeficit")}
              </p>
            </div>

          </div>

          {/* CARD SUMMARY GRID: ROW 2 (4 KARTU SEKTOR) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">

            {/* Sektor Produksi */}
            <div className="bg-root-canvas border border-root-accent/20 p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Factory className="w-3.5 h-3.5 text-root-accent shrink-0" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("navigation_electricity_grid.detail.productionAndMining")}</p>
                </div>
                <p className="text-sm sm:text-base lg:text-lg font-black font-mono tabular-nums game-stat-number text-root-accent">
                  {totalProduksiConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold font-sans text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("navigation_electricity_grid.detail.industryCount", { count: produksiBreakdown.filter(p => p.count > 0).length })}</p>
            </div>

            {/* Sektor Tempat Umum */}
            <div className="bg-root-canvas border border-root-accent/20 p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Building2 className="w-3.5 h-3.5 text-root-accent shrink-0" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("navigation_electricity_grid.detail.publicPlaces")}</p>
                </div>
                <p className="text-sm sm:text-base lg:text-lg font-black font-mono tabular-nums game-stat-number text-root-accent">
                  {totalTempatUmumConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold font-sans text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("navigation_electricity_grid.detail.publicFacilitiesCount", { count: tempatUmumBreakdown.filter(t => t.count > 0).length })}</p>
            </div>

            {/* Sektor Pertahanan & Keamanan */}
            <div className="bg-root-canvas border border-root-accent/20 p-2.5 sm:p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Shield className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("navigation_electricity_grid.detail.defenseSecurity")}</p>
                </div>
                <p className="text-sm sm:text-base lg:text-lg font-black text-root-accent">
                  {totalPertahananConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("navigation_electricity_grid.detail.basesInfrastructureCount", { count: pertahananBreakdown.filter(p => p.count > 0).length })}</p>
            </div>

            {/* Sektor Hunian */}
            <div className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Home className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("navigation_electricity_grid.detail.housingSettlements")}</p>
                </div>
                <p className="text-base sm:text-lg font-black text-root-accent">
                  {totalHunianConsumption.toLocaleString(language, { maximumFractionDigits: 2 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("navigation_electricity_grid.detail.householdLoad")}</p>
            </div>

          </div>

          {/* FILTER & SEARCH TABS */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-root-canvas p-2.5 rounded-xl border border-root-accent/20">
            {/* TAB BUTTONS */}
            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-1 sm:pb-0">
              <button
                onClick={() => setActiveTab("semua")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${activeTab === "semua"
                  ? "bg-root-accent text-root-canvas shadow-md"
                  : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                  }`}
              >
                {t("navigation_electricity_grid.detail.tabs.all")}
              </button>
              <button
                onClick={() => setActiveTab("produksi")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${activeTab === "produksi"
                  ? "bg-root-accent text-root-canvas shadow-md"
                  : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                  }`}
              >
                {t("navigation_electricity_grid.detail.tabs.production")}
              </button>
              <button
                onClick={() => setActiveTab("tempat_umum")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${activeTab === "tempat_umum"
                  ? "bg-root-accent text-root-canvas shadow-md"
                  : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                  }`}
              >
                {t("navigation_electricity_grid.detail.tabs.publicPlaces")}
              </button>
              <button
                onClick={() => setActiveTab("pertahanan")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${activeTab === "pertahanan"
                  ? "bg-root-accent text-root-canvas shadow-md"
                  : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                  }`}
              >
                {t("navigation_electricity_grid.detail.tabs.defenseSecurity")}
              </button>
              <button
                onClick={() => setActiveTab("hunian")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${activeTab === "hunian"
                  ? "bg-root-accent text-root-canvas shadow-md"
                  : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                  }`}
              >
                {t("navigation_electricity_grid.detail.tabs.housing")}
              </button>
            </div>

            {/* SEARCH BOX */}
            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-root-subtle" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("navigation_electricity_grid.detail.searchFacilities")}
                className="w-full bg-root-surface border border-root-accent/30 rounded-lg pl-8 pr-3 py-1.5 text-xs text-root-text placeholder-root-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] focus:border-root-accent"
              />
            </div>
          </div>

          {/* DAFTAR BREAKDOWN ITEM */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredItems.length > 0 ? (
              filteredItems.map((item) => (
                <div
                  key={`${item.category}-${item.key}`}
                  onClick={() => onNavigateToMenu?.(item.category, item.key)}
                  className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between hover:border-root-accent hover:bg-root-surface/80 transition-all cursor-pointer group shadow-sm hover:shadow-root-accent/10"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-black uppercase text-root-subtle tracking-wider leading-tight">
                        {item.sector}
                      </span>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-root-surface border border-root-accent/20 text-root-accent shrink-0">
                        {item.count.toLocaleString(language, { maximumFractionDigits: 2 })} {t("navigation_electricity_grid.detail.unit")}
                      </span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-black text-root-text uppercase tracking-wide leading-snug">
                      {item.label}
                    </h4>
                  </div>

                  <div className="border-t border-root-accent/10 mt-3 pt-2 flex items-center justify-between">
                    <div>
                      <p className="text-[9px] text-root-subtle">{t("navigation_electricity_grid.detail.consumptionPerUnit")}</p>
                      <p className="text-xs font-bold text-root-text">
                        {item.rate.toLocaleString(language, { maximumFractionDigits: 4 })} {t("navigation_electricity_grid.megawattUnit")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] text-rose-400 font-bold">{t("navigation_electricity_grid.detail.totalLoad")}</p>
                      <p className="text-sm font-black text-rose-400">
                        {item.total.toLocaleString(language, { maximumFractionDigits: 2 })} {t("navigation_electricity_grid.megawattUnit")}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full py-12 text-center bg-root-canvas border border-root-accent/10 rounded-xl">
                <p className="text-xs text-root-subtle font-bold uppercase tracking-wider">{t("navigation_electricity_grid.detail.noFacilities")}</p>
              </div>
            )}
          </div>

        </div>

      </div>
    </NotebookModalWrapper>
  );
}