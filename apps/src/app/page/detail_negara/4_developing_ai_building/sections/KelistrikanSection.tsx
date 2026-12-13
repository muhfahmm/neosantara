"use client";

import React, { useMemo, useState } from "react";
import {
  Zap,
  TrendingUp,
  TrendingDown,
  BatteryCharging,
  Layers,
  ChevronRight,
  Info,
  Building2,
  Home,
  Shield,
  Factory,
} from "lucide-react";
import {
  calculateActualElectricityProduction,
  ELECTRICITY_PLANT_KEYS,
  findMeta,
  getCountryConsumptionBreakdown,
  logElectricityProductionCalculation,
} from "@/app/page/navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/1_grid_nasional/consumptionLogic";
import DetailKonsumsiTerestimasiModal from "@/app/page/navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/1_grid_nasional/DetailKonsumsiTerestimasiModal";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface KelistrikanSectionProps {
  countryDetail: Record<string, any> | null;
  metadata: Record<string, any>;
}

export default function KelistrikanSection({
  countryDetail,
  metadata,
}: KelistrikanSectionProps) {
  const { t, language } = useLanguage();
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const formatNumber = (val: unknown): string => {
    const num = Number(val ?? 0);
    return Number.isFinite(num) ? num.toLocaleString(language, { maximumFractionDigits: 2 }) : "0";
  };
  const production = useMemo(
    () => {
      const calculation = calculateActualElectricityProduction(countryDetail, metadata);
      logElectricityProductionCalculation(calculation, "country-section");
      return calculation;
    },
    [countryDetail, metadata]
  );

  const powerSources = useMemo(() => {
    return ELECTRICITY_PLANT_KEYS.map((key) => {
      const bMeta = findMeta(metadata, key);
      const count = Number(countryDetail?.[key]) || 0;
      const unitProd = Number(bMeta?.produksi) || 0;
      const plantProduction = production.perPlant[key];

      return {
        key,
        label: t(`navigation_electricity_grid.plantDescriptions.${key}`),
        count,
        unitProduction: unitProd * plantProduction.bonusMultiplier,
        totalProduction: plantProduction.actual,
        fuelShortage: plantProduction.fuelShortage,
      };
    });
  }, [countryDetail, metadata, production, t]);

  const activeSources = useMemo(
    () => powerSources.filter((s) => s.count > 0 || s.unitProduction > 0),
    [powerSources]
  );

  const totalProductionMW = useMemo(
    () => production.actualTotal,
    [production]
  );

  const totalActivePlantsCount = useMemo(
    () => powerSources.reduce((sum, s) => sum + s.count, 0),
    [powerSources]
  );

  // Breakdown konsumsi beban listrik
  const breakdown = useMemo(() => {
    return getCountryConsumptionBreakdown(countryDetail, metadata);
  }, [countryDetail, metadata]);

  const estimatedConsumptionMW = breakdown.totalAllBreakdownConsumption;
  const balanceMW = totalProductionMW - estimatedConsumptionMW;

  const electricitySatisfaction = useMemo(() => {
    if (estimatedConsumptionMW <= 0) return 100;
    const coverage = Math.min(1, Math.max(0, totalProductionMW / estimatedConsumptionMW));
    return Math.round(coverage * 100);
  }, [totalProductionMW, estimatedConsumptionMW]);

  const populationMillions = useMemo(() => {
    const pop = Number(countryDetail?.jumlah_penduduk) || 0;
    return (pop / 1_000_000).toLocaleString(language, { maximumFractionDigits: 2 });
  }, [countryDetail, language]);

  return (
    <div className="space-y-4">
      {/* HEADER SECTION GRID LISTRIK */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-root-canvas/80 border border-root-accent/20 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-root-surface border border-root-accent/30">
            <Zap className="w-5 h-5 text-root-accent" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-root-accent flex items-center gap-2">
              {t("detail_negara_ai.building.kelistrikan.title")}
            </h4>
            <p className="text-[10px] sm:text-xs text-root-subtle font-semibold">
              {t("detail_negara_ai.building.kelistrikan.desc")}
            </p>
          </div>
        </div>

        {/* Quick Badges */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-root-surface border border-root-accent/30 rounded-xl">
            <TrendingUp className="w-3.5 h-3.5 text-root-accent" />
            <span className="text-[10px] font-bold text-root-subtle uppercase">{t("detail_negara_ai.building.kelistrikan.production")}</span>
            <span className="text-[11px] font-black text-root-accent">
              {formatNumber(totalProductionMW)} MW
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-root-surface border border-rose-500/30 rounded-xl">
            <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-[10px] font-bold text-root-subtle uppercase">{t("detail_negara_ai.building.kelistrikan.load")}</span>
            <span className="text-[11px] font-black text-rose-400">
              {formatNumber(estimatedConsumptionMW)} MW
            </span>
          </div>
        </div>
      </div>

      {/* TOP SUMMARY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Total Produksi */}
        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" /> {t("detail_negara_ai.building.kelistrikan.totalSupply")}
            </span>
            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
              {t("detail_negara_ai.building.kelistrikan.activeUnits", { count: totalActivePlantsCount })}
            </span>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-black text-emerald-400 leading-none">
              {formatNumber(totalProductionMW)} <span className="text-sm font-bold text-emerald-300">MW</span>
            </p>
            <p className="text-[10px] text-[#8AB0A8] mt-2 font-medium">
              {t("detail_negara_ai.building.kelistrikan.plantVarietyCount", {
                count: powerSources.filter((s) => s.count > 0).length.toLocaleString(language),
              })}
            </p>
          </div>
        </div>

        {/* Beban Konsumsi */}
        <div
          onClick={() => setIsDetailModalOpen(true)}
          className="bg-rose-950/30 border border-rose-500/30 hover:border-rose-400 rounded-2xl p-4 flex flex-col justify-between shadow-sm cursor-pointer transition-all group"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-400 flex items-center gap-1.5">
              <TrendingDown className="w-3.5 h-3.5" /> {t("detail_negara_ai.building.kelistrikan.estimatedConsumption")}
            </span>
            <span className="text-[9px] font-bold text-rose-300 group-hover:underline flex items-center gap-0.5">
              {t("detail_negara_ai.building.kelistrikan.viewDetails")} <ChevronRight className="w-3 h-3" />
            </span>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-black text-rose-400 leading-none">
              {formatNumber(estimatedConsumptionMW)} <span className="text-sm font-bold text-rose-300">MW</span>
            </p>
            <p className="text-[10px] text-[#8AB0A8] mt-2 font-medium">
              {t("detail_negara_ai.building.kelistrikan.estimatedConsumptionDescription")}
            </p>
          </div>
        </div>

        {/* Neraca Daya */}
        <div
          className={`rounded-2xl p-4 flex flex-col justify-between shadow-sm border ${
            balanceMW > 0
              ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-400"
              : balanceMW < 0
              ? "bg-rose-950/30 border-rose-500/30 text-rose-400"
              : "bg-root-canvas border-root-accent/20 text-root-subtle"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
              <BatteryCharging className="w-3.5 h-3.5" /> {t("detail_negara_ai.building.kelistrikan.electricityBalance")}
            </span>
            <span
              className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                balanceMW >= 0
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-rose-500/20 text-rose-300 animate-pulse"
              }`}
            >
              {balanceMW >= 0
                ? t("detail_negara_ai.building.kelistrikan.surplusCapacity")
                : t("detail_negara_ai.building.kelistrikan.deficitRisk")}
            </span>
          </div>
          <div>
            <p className="text-2xl sm:text-3xl font-black leading-none">
              {balanceMW > 0 ? "+" : balanceMW < 0 ? "-" : ""}
              {formatNumber(Math.abs(balanceMW))}{" "}
              <span className="text-sm font-bold opacity-80">MW</span>
            </p>
            <p className="text-[10px] text-[#8AB0A8] mt-2 font-medium">
              {t("detail_negara_ai.building.kelistrikan.servedPopulation", { population: populationMillions })}
            </p>
          </div>
        </div>
      </div>

      {/* INDEKS KEPUASAN LISTRIK */}
      <div className="bg-root-canvas border border-root-accent/20 p-4 sm:p-5 rounded-2xl shadow-sm">
        <div className="flex justify-between items-center mb-2">
          <div>
            <span className="text-xs sm:text-sm font-black text-root-accent uppercase tracking-wider">
              {t("detail_negara_ai.building.kelistrikan.satisfactionTitle")}
            </span>
            <p className="text-[10px] text-root-subtle mt-0.5">
              {t("detail_negara_ai.building.kelistrikan.satisfactionDesc")}
            </p>
          </div>
          <span className="text-2xl sm:text-3xl font-black text-root-accent">
            {electricitySatisfaction} <span className="text-sm text-root-subtle">/ 100</span>
          </span>
        </div>
        <div className="w-full h-3 bg-root-surface rounded-full overflow-hidden border border-root-accent/20">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              electricitySatisfaction >= 80
                ? "bg-root-accent"
                : electricitySatisfaction >= 50
                ? "bg-amber-400"
                : "bg-rose-500"
            }`}
            style={{ width: `${Math.min(100, Math.max(0, electricitySatisfaction))}%` }}
          />
        </div>
      </div>

      {/* RINCIAN BEBAN LISTRIK PER SEKTOR & DAFTAR PEMBANGKIT */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Kolom 1: Beban Konsumsi per Sektor */}
        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl flex flex-col justify-between">
          <div>
            <h5 className="text-xs font-black uppercase tracking-wider text-root-accent flex items-center gap-2 mb-3">
              <Layers className="w-4 h-4" /> {t("detail_negara_ai.building.kelistrikan.consumptionBreakdown")}
            </h5>

            <div className="space-y-2.5">
              {/* Hunian */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-root-surface border border-root-accent/15">
                <div className="flex items-center gap-2">
                  <Home className="w-4 h-4 text-teal-400" />
                  <div>
                    <p className="text-xs font-bold text-root-text">{t("detail_negara_ai.building.kelistrikan.sectorHousing")}</p>
                    <p className="text-[10px] text-root-subtle">{t("detail_negara_ai.building.kelistrikan.sectorHousingDesc")}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-rose-400">
                    {formatNumber(breakdown.totalHunianConsumption)} MW
                  </span>
                </div>
              </div>

              {/* Tempat Umum */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-root-surface border border-root-accent/15">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-400" />
                  <div>
                    <p className="text-xs font-bold text-root-text">{t("detail_negara_ai.building.kelistrikan.sectorPublic")}</p>
                    <p className="text-[10px] text-root-subtle">{t("detail_negara_ai.building.kelistrikan.sectorPublicDesc")}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-rose-400">
                    {formatNumber(breakdown.totalTempatUmumConsumption)} MW
                  </span>
                </div>
              </div>

              {/* Produksi */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-root-surface border border-root-accent/15">
                <div className="flex items-center gap-2">
                  <Factory className="w-4 h-4 text-amber-400" />
                  <div>
                    <p className="text-xs font-bold text-root-text">{t("detail_negara_ai.building.kelistrikan.sectorProduction")}</p>
                    <p className="text-[10px] text-root-subtle">{t("detail_negara_ai.building.kelistrikan.sectorProductionDesc")}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-rose-400">
                    {formatNumber(breakdown.totalProduksiConsumption)} MW
                  </span>
                </div>
              </div>

              {/* Militer */}
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-root-surface border border-root-accent/15">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-rose-400" />
                  <div>
                    <p className="text-xs font-bold text-root-text">{t("detail_negara_ai.building.kelistrikan.sectorMilitary")}</p>
                    <p className="text-[10px] text-root-subtle">{t("detail_negara_ai.building.kelistrikan.sectorMilitaryDesc")}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-rose-400">
                    {formatNumber(breakdown.totalPertahananConsumption)} MW
                  </span>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => setIsDetailModalOpen(true)}
            className="w-full mt-4 py-2 rounded-xl bg-root-surface hover:bg-root-accent/15 border border-root-accent/30 text-xs font-black uppercase tracking-wider text-root-accent transition-all cursor-pointer flex items-center justify-center gap-1.5"
          >
            {t("detail_negara_ai.building.kelistrikan.detailLoadAnalysis")} <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Kolom 2: Inventaris Pembangkit Listrik */}
        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl flex flex-col justify-between">
          <div>
            <h5 className="text-xs font-black uppercase tracking-wider text-root-accent flex items-center gap-2 mb-3">
              <Zap className="w-4 h-4" /> {t("detail_negara_ai.building.kelistrikan.activePowerPlants", { count: activeSources.length })}
            </h5>

            <div className="space-y-2 max-h-[260px] overflow-y-auto no-scrollbar pr-1">
              {activeSources.map((plant) => (
                <div
                  key={plant.key}
                  className="flex items-center justify-between p-2 rounded-xl bg-root-surface/70 border border-root-accent/10 text-xs"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-bold text-root-text truncate">{plant.label}</p>
                    <p className="text-[9px] text-root-subtle">
                      {plant.fuelShortage
                        ? t("detail_negara_ai.building.kelistrikan.fuelShortageWarning")
                        : `${t("detail_negara_ai.building.kelistrikan.unitsActiveCount", {
                            count: plant.count.toLocaleString(language),
                          })} × ${formatNumber(plant.unitProduction)} MW`}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-black text-root-accent">
                      {formatNumber(plant.totalProduction)} MW
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* MODAL DETAIL KONSUMSI BEBAN LISTRIK */}
      {isDetailModalOpen && (
        <DetailKonsumsiTerestimasiModal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          countryDetail={countryDetail}
          metadata={metadata}
          estimatedConsumptionMW={estimatedConsumptionMW}
        />
      )}
    </div>
  );
}