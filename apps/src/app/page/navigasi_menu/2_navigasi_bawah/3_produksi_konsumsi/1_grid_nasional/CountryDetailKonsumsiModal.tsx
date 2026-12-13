"use client";

import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useState, useMemo } from "react";
import { X, Zap, Building2, Home, Factory, Search, Shield } from "lucide-react";
import NotebookModalWrapper from "@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";

interface CountryDetailKonsumsiModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryData: any;
  metadata?: Record<string, any>;
}

export default function CountryDetailKonsumsiModal({
  isOpen,
  onClose,
  countryData,
  metadata = {},
}: CountryDetailKonsumsiModalProps) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<"semua" | "produksi" | "tempat_umum" | "hunian" | "pertahanan">("semua");
  const [searchQuery, setSearchQuery] = useState("");

  const countryName = countryData?.name_id || countryData?.name || countryData?.country || t("game.consumptionDetailModal.unknownCountry");
  const localizedCountryName = getLocalizedCountryName(countryName, language);

  // Utility findMeta
  const findMeta = (key: string) => {
    if (!metadata) return undefined;
    if (metadata[key]) return metadata[key];
    for (const k of Object.keys(metadata)) {
      const entry = metadata[k];
      if (!entry) continue;
      if (entry.dataKey === key) return entry;
      if (k.endsWith(`_${key}`) || k === `1_${key}`) return entry;
    }
    return undefined;
  };

  // 1. Kalkulasi Sektor Hunian
  const hunianKeys = [
    { key: "rumah_subsidi", defaultRate: 0.0009 },
    { key: "apartemen", defaultRate: 0.0022 },
    { key: "mansion", defaultRate: 0.0055 },
  ];

  const hunianBreakdown = hunianKeys.map((item) => {
    const count = Number(countryData?.[item.key]) || 0;
    const bMeta = findMeta(item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || item.defaultRate;
    const total = count * rate;
    return {
      key: item.key,
      label: t(`game.consumptionDetailModal.facilities.${item.key}`),
      sector: t("game.consumptionDetailModal.housingSettlement"),
      count,
      rate,
      total,
    };
  });

  const totalHunianConsumption = hunianBreakdown.reduce((sum, h) => sum + h.total, 0);

  // 2. Kalkulasi Sektor Tempat Umum
  const tempatUmumKeys = [
    { key: "jalan_raya", sectorKey: "infrastructure" },
    { key: "pelabuhan", sectorKey: "infrastructure" },
    { key: "bandara", sectorKey: "infrastructure" },
    { key: "stasiun_kereta", sectorKey: "infrastructure" },
    { key: "terminal_bus", sectorKey: "infrastructure" },
    { key: "jembatan_nasional", sectorKey: "infrastructure" },
    { key: "pembangkit_listrik", sectorKey: "infrastructure" },
    { key: "prasekolah", sectorKey: "education" },
    { key: "dasar", sectorKey: "education" },
    { key: "menengah", sectorKey: "education" },
    { key: "universitas", sectorKey: "education" },
    { key: "laboratorium", sectorKey: "education" },
    { key: "observatorium", sectorKey: "education" },
    { key: "rumah_sakit", sectorKey: "health" },
    { key: "puskesmas", sectorKey: "health" },
    { key: "klinik", sectorKey: "health" },
    { key: "kantor_polisi", sectorKey: "lawSecurity" },
    { key: "pos_polisi", sectorKey: "lawSecurity" },
    { key: "pengadilan", sectorKey: "lawSecurity" },
    { key: "pusat_bantuan_hukum", sectorKey: "lawSecurity" },
    { key: "kejaksaan", sectorKey: "lawSecurity" },
    { key: "armada_mobil_polisi", sectorKey: "lawSecurity" },
    { key: "akademi_polisi", sectorKey: "lawSecurity" },
    { key: "lapas", sectorKey: "lawSecurity" },
    { key: "stadion", sectorKey: "sportsEntertainment" },
    { key: "kolam_renang", sectorKey: "sportsEntertainment" },
    { key: "taman_kota", sectorKey: "sportsEntertainment" },
    { key: "pasar_tradisional", sectorKey: "commercial" },
    { key: "pusat_perbelanjaan", sectorKey: "commercial" },
    { key: "hotel", sectorKey: "commercial" },
  ];

  const tempatUmumBreakdown = tempatUmumKeys.map((item) => {
    const count = Number(countryData?.[item.key]) || 0;
    const bMeta = findMeta(item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || 0;
    const total = count * rate;
    return {
      key: item.key,
      label: t(`game.consumptionDetailModal.facilities.${item.key}`),
      sector: t(`game.consumptionDetailModal.sectors.${item.sectorKey}`),
      count,
      rate,
      total,
    };
  }).filter((item) => item.count > 0 || item.rate > 0);

  const totalTempatUmumConsumption = tempatUmumBreakdown.reduce((sum, t) => sum + t.total, 0);

  // 3. Kalkulasi Sektor Pertahanan & Keamanan
  const pertahananKeys = [
    { key: "barak", defaultRate: 0.5 },
    { key: "gudang_senjata", defaultRate: 0.5 },
    { key: "hangar_tank", defaultRate: 0.5 },
    { key: "pangkalan_udara", defaultRate: 0.5 },
    { key: "pangkalan_laut", defaultRate: 0.5 },
    { key: "markas_komando", defaultRate: 0.5 },
    { key: "pos_perbatasan", defaultRate: 0.2 },
    { key: "sistem_radar", defaultRate: 0.8 },
  ];

  const pertahananBreakdown = pertahananKeys.map((item) => {
    let count = Number(countryData?.[item.key]) || 0;
    if (count <= 0 && countryData?.pertahanan?.[item.key] !== undefined) {
      count = Number(countryData.pertahanan[item.key]) || 0;
    }
    const bMeta = findMeta(item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || item.defaultRate;
    const total = count * rate;
    return {
      key: item.key,
      label: t(`game.consumptionDetailModal.facilities.${item.key}`),
      sector: t("game.consumptionDetailModal.sectors.militaryDefense"),
      count,
      rate,
      total,
    };
  });

  const totalPertahananConsumption = pertahananBreakdown.reduce((sum, p) => sum + p.total, 0);

  // 4. Kalkulasi Sektor Produksi & Industri
  const produksiBreakdown = useMemo(() => {
    if (!metadata) return [];
    const list: Array<{ key: string; label: string; sector: string; count: number; rate: number; total: number }> = [];

    Object.keys(metadata).forEach((mKey) => {
      const bMeta = metadata[mKey];
      const rate = Number(bMeta?.konsumsi_listrik) || 0;
      if (rate <= 0) return;

      const dataKey = bMeta?.dataKey || mKey.replace(/^\d+_/, "");
      if (hunianKeys.some((h) => h.key === dataKey)) return;
      if (pertahananKeys.some((p) => p.key === dataKey)) return;

      const count = Number(countryData?.[dataKey]) || Number(countryData?.[mKey]) || 0;
      const label = bMeta?.nama_bangunan || bMeta?.label || dataKey.replace(/_/g, " ").toUpperCase();
      const total = count * rate;

      if (!list.some((l) => l.key === dataKey)) {
        list.push({
          key: dataKey,
          label,
          sector: t("game.consumptionDetailModal.sectors.productionManufacturing"),
          count,
          rate,
          total,
        });
      }
    });

    return list;
  }, [countryData, metadata, t]);

  const totalProduksiConsumption = produksiBreakdown.reduce((sum, p) => sum + p.total, 0);

  const allItems = useMemo(() => {
    return [
      ...produksiBreakdown.map((i) => ({ ...i, category: "produksi" })),
      ...tempatUmumBreakdown.map((i) => ({ ...i, category: "tempat_umum" })),
      ...hunianBreakdown.map((i) => ({ ...i, category: "hunian" })),
      ...pertahananBreakdown.map((i) => ({ ...i, category: "pertahanan" })),
    ];
  }, [produksiBreakdown, tempatUmumBreakdown, hunianBreakdown, pertahananBreakdown]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      const matchTab = activeTab === "semua" || item.category === activeTab;
      const matchQuery =
        item.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.sector.toLowerCase().includes(searchQuery.toLowerCase());
      return matchTab && matchQuery && (item.count > 0 || item.total > 0);
    });
  }, [allItems, activeTab, searchQuery]);

  const totalAllBreakdownConsumption = totalProduksiConsumption + totalTempatUmumConsumption + totalPertahananConsumption + totalHunianConsumption;

  if (!isOpen) return null;

  return (
    <NotebookModalWrapper zIndexClass="z-[70]">
      <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden font-sans pointer-events-auto">

        {/* HEADER */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-rose-500/20 flex items-center justify-between bg-root-canvas relative z-10 gap-2 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="p-1 sm:p-1.5 bg-root-surface rounded-lg border border-rose-500/40 text-rose-400 shrink-0">
              <Zap className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div>
              <h2 className="text-[length:var(--modal-font-title)] font-bold text-rose-400 tracking-tight leading-none uppercase">
                {t("game.consumptionDetailModal.title", { country: localizedCountryName })}
              </h2>
              <p className="text-[10px] text-root-subtle font-semibold mt-0.5">{t("game.consumptionDetailModal.subtitle")}</p>
            </div>
          </div>

          <SharedModalCloseButton
            onClick={onClose}
            className="p-1.5 lg:p-2 rounded-xl border border-rose-500/30 bg-root-surface text-root-subtle hover:text-rose-400 hover:border-rose-400 transition-all cursor-pointer font-bold text-xs uppercase flex items-center gap-1 shadow-sm"
           appearance="custom">
            <span className="text-[10px] lg:text-xs font-semibold uppercase tracking-widest pl-1">{t("common.close")}</span>
            <X className="h-4 w-4" />
          </SharedModalCloseButton>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-root-canvas/90 relative z-10 custom-scrollbar space-y-6">

          {/* CARD SUMMARY GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
            <div className="bg-rose-950/40 border border-rose-500/40 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-rose-400">{t("game.consumptionDetailModal.totalEstimated")}</p>
                <p className="text-lg sm:text-xl font-black text-rose-400 mt-1 break-words">
                  {totalAllBreakdownConsumption.toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-rose-300/70 mt-1.5 font-medium">{t("game.consumptionDetailModal.nationalEnergyLoad")}</p>
            </div>

            <div className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Factory className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("game.consumptionDetailModal.productionMining")}</p>
                </div>
                <p className="text-base sm:text-lg font-black text-root-accent">
                  {totalProduksiConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("game.consumptionDetailModal.industryTypes", { count: String(produksiBreakdown.filter(p => p.count > 0).length) })}</p>
            </div>

            <div className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Building2 className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("game.consumptionDetailModal.publicPlaces")}</p>
                </div>
                <p className="text-base sm:text-lg font-black text-root-accent">
                  {totalTempatUmumConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("game.consumptionDetailModal.publicFacilities", { count: String(tempatUmumBreakdown.filter(t => t.count > 0).length) })}</p>
            </div>

            <div className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Shield className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("game.consumptionDetailModal.defenseSecurity")}</p>
                </div>
                <p className="text-base sm:text-lg font-black text-root-accent">
                  {totalPertahananConsumption.toLocaleString(language, { maximumFractionDigits: 1 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("game.consumptionDetailModal.basesInfrastructure", { count: String(pertahananBreakdown.filter(p => p.count > 0).length) })}</p>
            </div>

            <div className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <Home className="w-3.5 h-3.5 text-root-accent" />
                  <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{t("game.consumptionDetailModal.housingSettlement")}</p>
                </div>
                <p className="text-base sm:text-lg font-black text-root-accent">
                  {totalHunianConsumption.toLocaleString(language, { maximumFractionDigits: 2 })} <span className="text-xs font-bold text-root-subtle">{t("navigation_electricity_grid.megawattUnit")}</span>
                </p>
              </div>
              <p className="text-[9px] text-root-subtle mt-1.5 font-medium">{t("game.consumptionDetailModal.householdLoad")}</p>
            </div>
          </div>

          {/* FILTER & SEARCH TABS */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-root-canvas p-2.5 rounded-xl border border-root-accent/20">
            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-1 sm:pb-0">
              <button
                onClick={() => setActiveTab("semua")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === "semua"
                    ? "bg-root-accent text-root-canvas shadow-md"
                    : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                }`}
              >
                {t("game.consumptionDetailModal.allSectors")}
              </button>
              <button
                onClick={() => setActiveTab("produksi")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === "produksi"
                    ? "bg-root-accent text-root-canvas shadow-md"
                    : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                }`}
              >
                {t("game.consumptionDetailModal.production")}
              </button>
              <button
                onClick={() => setActiveTab("tempat_umum")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === "tempat_umum"
                    ? "bg-root-accent text-root-canvas shadow-md"
                    : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                }`}
              >
                {t("game.consumptionDetailModal.publicPlaces")}
              </button>
              <button
                onClick={() => setActiveTab("pertahanan")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === "pertahanan"
                    ? "bg-root-accent text-root-canvas shadow-md"
                    : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                }`}
              >
                {t("game.consumptionDetailModal.defenseSecurity")}
              </button>
              <button
                onClick={() => setActiveTab("hunian")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === "hunian"
                    ? "bg-root-accent text-root-canvas shadow-md"
                    : "bg-root-surface text-root-subtle hover:text-root-accent hover:bg-root-surface/80"
                }`}
              >
                {t("game.consumptionDetailModal.housing")}
              </button>
            </div>

            <div className="relative min-w-[180px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-root-subtle" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("game.consumptionDetailModal.searchPlaceholder")}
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
                  className="bg-root-canvas border border-root-accent/20 p-3.5 rounded-xl flex flex-col justify-between shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <span className="text-[10px] font-black uppercase text-root-subtle tracking-wider leading-tight">
                        {item.sector}
                      </span>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-root-surface border border-root-accent/20 text-root-accent shrink-0">
                        {item.count.toLocaleString(language, { maximumFractionDigits: 2 })} {t("game.consumptionDetailModal.unit")}
                      </span>
                    </div>
                    <h4 className="text-xs sm:text-sm font-black text-root-text uppercase tracking-wide leading-snug">
                      {item.label}
                    </h4>
                  </div>

                  <div className="border-t border-root-accent/10 mt-3 pt-2 flex items-center justify-between">
                    <div>
                      <p className="text-[9px] text-root-subtle">{t("game.consumptionDetailModal.consumptionPerUnit")}</p>
                      <p className="text-xs font-bold text-root-text">
                        {item.rate.toLocaleString(language, { maximumFractionDigits: 4 })} {t("navigation_electricity_grid.megawattUnit")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] text-rose-400 font-bold">{t("game.consumptionDetailModal.totalLoad")}</p>
                      <p className="text-sm font-black text-rose-400">
                        {item.total.toLocaleString(language, { maximumFractionDigits: 2 })} {t("navigation_electricity_grid.megawattUnit")}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full py-12 text-center bg-root-canvas border border-root-accent/10 rounded-xl">
                <p className="text-xs text-root-subtle font-bold uppercase tracking-wider">{t("game.consumptionDetailModal.noMatchingFacilities")}</p>
              </div>
            )}
          </div>

        </div>

      </div>
    </NotebookModalWrapper>
  );
}