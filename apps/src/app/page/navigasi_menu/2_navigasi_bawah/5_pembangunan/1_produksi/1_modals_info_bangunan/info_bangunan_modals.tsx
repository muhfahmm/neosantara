import { getLocalizedCountUnit, getLocalizedDayUnit } from "@/lib/formatLocale";
// info_bangunan_modals.tsx
"use client";
import React from "react";
import { createPortal } from "react-dom";
import { Utensils } from "lucide-react";
import NotebookModalWrapper from "../../../NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";
import { getCommunismProductionMultiplier, COMMUNISM_PRODUCTION_BONUS } from "../../../../../bonus_logic/ideologi_bonus_logic/komunisme";
import { isMemberOfFAO, FAO_BONUS_RESOURCES } from "../../../../../bonus_logic/organisasi_bonus_logic/organisasi_pbb/fao";
import { isMemberOfILO, ILO_MANUFAKTUR_RESOURCES } from "../../../../../bonus_logic/organisasi_bonus_logic/organisasi_pbb/ilo";
import { getOtomasiIndustriBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/1_Otomasi Fabrikasi Elektronik & Mesin";
import { getEksplorasiMineralEnergiBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/3_Eksplorasi Mineral & Energi";
import { getPeternakanPresisiBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/5_Peternakan Presisi";
import { getAgrikulturCerdasBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/7_Agrikultur Cerdas Multi-Komoditas";
import { getBudidayaPerikananTerpaduBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/9_Budidaya Perikanan Terpadu";
import { getPengolahanPanganDasarBonusPercent } from "../../../../../bonus_logic/penelitian_bonus_logic/1_riset_ekonomi_industri/11_Pengolahan Pangan Dasar";
import { getKelistrikanFuelRequirements } from "../construction_support/1_produksi/1_kelistrikan/fuelLogic";
import {
  getIndustrialMaterialConsumers,
  getIndustrialMaterialRequirements,
  getTotalIndustrialMaterialConsumption,
} from "../construction_support/1_produksi/industrialMaterialLogic";
import { getProductionBonusMultiplier } from "../../../../../bonus_logic";

import {
  FOOD_CONSUMPTION_PER_CAPITA,
  calculateProduction,
  calculateConsumption,
  isFoodRawMaterialDeficit,
  getFoodIngredientsRequirements,
} from "../../../3_produksi_konsumsi/2_industri_pangan/logic/produksiKonsumsiLogic";
import { SHINTO_ELECTRICITY_PRODUCTION_BONUS } from "../../../../../bonus_logic/agama_bonus_logic/shinto";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

const ELECTRICITY_FUEL_RESOURCE_KEYS = [
  "gas_alam",
  "uranium",
  "batu_bara",
  "minyak_bumi",
];

const electricityFuelBuildings = [
  "pembangkit_listrik_tenaga_gas",
  "pembangkit_listrik_tenaga_nuklir",
  "pembangkit_listrik_tenaga_uap",
];

const calculateTotalFuelConsumption = (countryDetail: any) => {
  const totals: Record<string, number> = {
    gas_alam: 0,
    uranium: 0,
    batu_bara: 0,
    minyak_bumi: 0,
  };

  electricityFuelBuildings.forEach((buildingKey) => {
    const count = Number(countryDetail?.[buildingKey]) || 0;
    if (count === 0) return;
    switch (buildingKey) {
      case "pembangkit_listrik_tenaga_gas":
        totals.gas_alam += 2 * count;
        break;
      case "pembangkit_listrik_tenaga_nuklir":
        totals.uranium += 1 * count;
        break;
      case "pembangkit_listrik_tenaga_uap":
        totals.batu_bara += 50 * count;
        totals.minyak_bumi += 5 * count;
        break;
    }
  });

  return totals;
};

// 🔥 BARU: helper angka yang IDENTIK dengan IndustriPanganModal.tsx
// supaya tampilan desimal (koma) & warnanya selalu sama persis
const safeNumber = (value: any): number => {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const normalized = value.replace(/\s+/g, '').replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
    if (normalized === '' || normalized === '-' || normalized === '.') return 0;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatColoredNumber = (value: any, isPositive: boolean = true) => {
  const parsed = safeNumber(value);
  if (parsed === 0) return <span className="font-black text-root-muted">0</span>;
  const absVal = Math.abs(parsed);
  const formatted = absVal.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 3 });
  const parts = formatted.split(',');
  const mainColor = isPositive ? 'text-emerald-400' : 'text-rose-400';
  const sign = isPositive ? '+' : '-';
  if (parts.length === 1) return <span className={`font-black ${mainColor}`}>{sign}{parts[0]}</span>;
  return (<span className={`font-black ${mainColor}`}>{sign}{parts[0]}<span className="text-amber-500 font-bold">,{parts[1]}</span></span>);
};

interface InfoBangunanProps {
  buildingKey: string;
  label: string;
  perCount: number;
  bMeta: any;
  countryDetail: any;
  metadata: any; // 🔥 BARU — wajib dikirim dari parent tab (lihat catatan di bawah)
  findMeta: (key: string) => any;
  isElectricityTab: boolean;
  isProductionZero: boolean;
  rawProduction: number;
  productionMultiplier: number;
  religionProductionMultiplier?: number;
  onClose: () => void;
  onNavigateToTab?: (tabId: string, itemKey?: string) => void;
}

export default function InfoBangunan({
  buildingKey,
  label,
  perCount,
  bMeta,
  countryDetail,
  metadata,
  findMeta,
  isElectricityTab,
  isProductionZero,
  rawProduction,
  productionMultiplier,
  religionProductionMultiplier = 1,
  onClose,
  onNavigateToTab,
}: InfoBangunanProps) {
  const { t, language } = useLanguage();
  const tr = (key: string, params?: Record<string, string | number>) =>
    t(`navigation_construction_production.info.${key}`, params);
  const localizedSector = (sectorId: string) => {
    const tabKey = sectorId === "olahan pangan" ? "olahanPangan" : sectorId;
    const translationKey = `navigation_construction_production.tabs.${tabKey}`;
    const translated = t(translationKey);
    return translated === translationKey ? sectorId.toUpperCase() : translated;
  };
  const localizedItem = (key: string, fallback: string) => {
    const rewardKey = `side_reward.items.${key}`;
    const translated = t(rewardKey);
    return translated === rewardKey ? fallback : translated;
  };
  const fuelRequirements = isElectricityTab ? getKelistrikanFuelRequirements(buildingKey) : [];
  const hasFuelConsumption = fuelRequirements.length > 0;
  const industrialMaterialRequirements = getIndustrialMaterialRequirements(buildingKey);
  const hasIndustrialMaterialConsumption = industrialMaterialRequirements.length > 0;
  const isFuelResource = ELECTRICITY_FUEL_RESOURCE_KEYS.includes(buildingKey);
  const hasIndustrialResourceConsumption = getIndustrialMaterialConsumers(countryDetail, buildingKey)
    .length > 0;
  const hasShintoElectricityBonus =
    isElectricityTab &&
    String(countryDetail?.religion || "").trim().toLowerCase() === "shinto" &&
    religionProductionMultiplier > 1;
  const hasIslamProductionBonus =
    String(countryDetail?.religion || "").trim().toLowerCase() === "islam" &&
    religionProductionMultiplier > 1;
  const hasCommunismProductionBonus =
    getCommunismProductionMultiplier(buildingKey, countryDetail?.ideology) > 1;
  const baseElectricityProduction = hasShintoElectricityBonus
    ? rawProduction / religionProductionMultiplier
    : rawProduction;

  const normalizeFoodKey = (k: string) => (k || '').replace(/^\d+_/, '').replace(/^pabrik_pengolahan_/, '').replace(/^pabrik_/, '').replace(/^kebun_/, '').replace(/^peternakan_/, '');
  const candidateKeys = [
    buildingKey,
    bMeta?.dataKey,
    metadata?.[buildingKey]?.dataKey,
    normalizeFoodKey(buildingKey),
    normalizeFoodKey(bMeta?.dataKey || ''),
    normalizeFoodKey(metadata?.[buildingKey]?.dataKey || ''),
  ].filter(Boolean);

  const activeFoodKey = candidateKeys.find(k => FOOD_CONSUMPTION_PER_CAPITA[k!] !== undefined) || candidateKeys[0] || buildingKey;
  const isFoodCommodity = FOOD_CONSUMPTION_PER_CAPITA[activeFoodKey] !== undefined;
  const consumptionPerCapita = isFoodCommodity ? FOOD_CONSUMPTION_PER_CAPITA[activeFoodKey] : 0;
  const pop = Number(countryDetail?.jumlah_penduduk) || 0;

  const RAW_MATERIAL_CONSUMER_MAP: Record<string, Array<{ consumerKey: string; amountPerUnit: number }>> = {
    tebu: [{ consumerKey: 'gula', amountPerUnit: 10 }],
    gandum: [
      { consumerKey: 'roti', amountPerUnit: 15 },
      { consumerKey: 'mie_instan', amountPerUnit: 20 },
    ],
    kelapa_sawit: [{ consumerKey: 'minyak_goreng', amountPerUnit: 12 }],
    sapi_perah: [{ consumerKey: 'susu', amountPerUnit: 8 }],
    ayam_unggas: [{ consumerKey: 'pengolahan_daging', amountPerUnit: 5 }],
    sapi_potong: [{ consumerKey: 'pengolahan_daging', amountPerUnit: 2 }],
    domba_kambing: [{ consumerKey: 'pengolahan_daging', amountPerUnit: 3 }],
  };

  const getRawMaterialConsumption = (rawKey: string, detail: any) => {
    const consumers = RAW_MATERIAL_CONSUMER_MAP[rawKey];
    if (!consumers) return null;
    let total = 0;
    consumers.forEach(({ consumerKey, amountPerUnit }) => {
      const factoryCount = Number(detail?.[consumerKey]) || 0;
      total += factoryCount * amountPerUnit;
    });
    return total;
  };

  const rawMaterialCons = getRawMaterialConsumption(activeFoodKey, countryDetail);

  const totalProductionMultiplier = productionMultiplier * religionProductionMultiplier;
  const totalFoodProduction = isFoodCommodity && metadata
    ? calculateProduction(activeFoodKey, countryDetail, metadata) * productionMultiplier
    : (bMeta?.produksi || 0) * perCount * totalProductionMultiplier;

  const totalFoodConsumption = isFoodCommodity
    ? calculateConsumption(pop, consumptionPerCapita)
    : 0;

  const foodNettoRaw = totalFoodProduction - totalFoodConsumption;
  const foodNetto = Math.max(0, foodNettoRaw);

  if (typeof document === "undefined") return null;

  return createPortal(
    <NotebookModalWrapper onClose={onClose}>
      <div className="root-modal-util-b74379da23">
        <RootInfoModalHeader
          title={tr("title", { building: label })}
          icon={<Utensils aria-hidden="true" />}
          onClose={onClose}
          size="standard"
        />

        <div className={`root-info-modal-content p-4 sm:p-5 relative z-10 flex-1 overflow-y-auto space-y-4 custom-scrollbar ${rootModalTypography.body}`}>
          <div className={`root-info-modal-summary flex flex-col gap-1 border border-root-accent/20 bg-root-canvas p-3 sm:p-4 ${rootBorderRadius.card}`}>
            {productionMultiplier < 1 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-300">
                {tr("productionReduction", { percent: Math.round((1 - productionMultiplier) * 100) })}
              </div>
            )}
            {(() => {
              const countryName = countryDetail?.country || countryDetail?.nama || "";
              const normalizedKey = (buildingKey || "").trim().toLowerCase().replace(/^\d+_/, "");
              const hasFAOBonus = isMemberOfFAO(countryName) && FAO_BONUS_RESOURCES.has(normalizedKey);
              const hasILOBonus = isMemberOfILO(countryName) && ILO_MANUFAKTUR_RESOURCES.has(normalizedKey);
              const otomasiIndustriBonusPercent = getOtomasiIndustriBonusPercent(countryDetail, buildingKey);
              const eksplorasiMineralEnergiBonusPercent = getEksplorasiMineralEnergiBonusPercent(countryDetail, buildingKey);
              const peternakanPresisiBonusPercent = getPeternakanPresisiBonusPercent(countryDetail, buildingKey);
              const agrikulturCerdasBonusPercent = getAgrikulturCerdasBonusPercent(countryDetail, buildingKey);
              const perikananTerpaduBonusPercent = getBudidayaPerikananTerpaduBonusPercent(countryDetail, buildingKey);
              const pengolahanPanganBonusPercent = getPengolahanPanganDasarBonusPercent(countryDetail, buildingKey);

              const bonusParts: string[] = [];
              if (hasCommunismProductionBonus) bonusParts.push(`${COMMUNISM_PRODUCTION_BONUS * 100}% oleh bonus ideologi Komunisme`);
              if (hasShintoElectricityBonus) bonusParts.push(`${SHINTO_ELECTRICITY_PRODUCTION_BONUS * 100}% oleh bonus agama Shinto`);
              if (hasIslamProductionBonus) bonusParts.push(`10% oleh bonus agama Islam`);
              if (hasFAOBonus) bonusParts.push(`10% oleh bonus keanggotaan FAO`);
              if (hasILOBonus) bonusParts.push(`10% oleh bonus keanggotaan ILO`);
              if (otomasiIndustriBonusPercent > 0) bonusParts.push(`${otomasiIndustriBonusPercent}% oleh bonus penelitian Otomasi Fabrikasi Elektronik & Mesin`);
              if (eksplorasiMineralEnergiBonusPercent > 0) bonusParts.push(`${eksplorasiMineralEnergiBonusPercent}% oleh bonus penelitian Eksplorasi Mineral & Energi`);
              if (peternakanPresisiBonusPercent > 0) bonusParts.push(`${peternakanPresisiBonusPercent}% oleh bonus penelitian Peternakan Presisi`);
              if (agrikulturCerdasBonusPercent > 0) bonusParts.push(`${agrikulturCerdasBonusPercent}% oleh bonus penelitian Agrikultur Cerdas Multi-Komoditas`);
              if (perikananTerpaduBonusPercent > 0) bonusParts.push(`${perikananTerpaduBonusPercent}% oleh bonus penelitian Budidaya Perikanan Terpadu`);
              if (pengolahanPanganBonusPercent > 0) bonusParts.push(`${pengolahanPanganBonusPercent}% oleh bonus penelitian Pengolahan Pangan Dasar`);

              if (bonusParts.length === 0) return null;

              return (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[10px] font-bold text-emerald-300">
                  {tr("productionBonus", { bonuses: bonusParts.join(", ") })}
                </div>
              );
            })()}
            {isElectricityTab ? (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-root-muted">{tr("productionElectricityTotal")}</span>
                  <span className="flex items-center gap-2 text-xs font-black">
                    {hasShintoElectricityBonus && (
                      <span className="text-rose-400 line-through">
                        {baseElectricityProduction.toLocaleString(language, { maximumFractionDigits: 2 })} MW
                      </span>
                    )}
                    <span className={isProductionZero ? "text-rose-400" : "text-emerald-400"}>
                      {rawProduction.toLocaleString(language, { maximumFractionDigits: 2 })} MW
                    </span>
                    {isProductionZero && ` ${tr("deficitFuel")}`}
                  </span>
                </div>
                <div className="flex justify-between items-center pl-4 text-root-muted">
                  <span>{tr("perUnit")}</span>
                  <span className="text-root-text">{(bMeta?.produksi || 0).toLocaleString(language, { maximumFractionDigits: 2 })} MW</span>
                </div>

              </>
            ) : (
              <>
                {(() => {
                  const isRawDeficit = isFoodCommodity && isFoodRawMaterialDeficit(activeFoodKey, countryDetail, metadata);
                  return (
                    <div className="flex justify-between items-center">
                      <span className="text-root-muted">{tr("productionTotalPerDay", { building: label })}</span>
                      <span className={`text-xs font-black ${isRawDeficit ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {totalFoodProduction.toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                        {isRawDeficit && ` ${tr("deficitRawMaterial")}`}
                      </span>
                    </div>
                  );
                })()}
                <div className="flex justify-between items-center pl-4 text-root-muted">
                  <span>{tr("productionPerUnit")}</span>
                  <span className="text-root-text">{((bMeta?.produksi || 0) * totalProductionMultiplier).toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</span>
                </div>
                {isFoodCommodity && (
                  <div className="flex justify-between items-center">
                    <span className="text-root-muted">{tr("consumptionTotalPerDay", { building: label })}</span>
                    <span className="text-xs font-black text-rose-400">
                      {totalFoodConsumption.toLocaleString(language, { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                    </span>
                  </div>
                )}


              </>
            )}

            <div className="flex justify-between items-center border-t border-root-accent/10 pt-1 mt-1">
              <span className="text-root-muted">{tr("cost")}</span>
              <span className="text-root-accent font-black">{(Number(bMeta?.biaya_pembangunan) || 0).toLocaleString(language, { maximumFractionDigits: 2 })} NEO</span>
            </div>
            {bMeta?.waktu_pembangunan !== undefined && (
              <div className="flex justify-between items-center">
                <span className="text-root-muted">{tr("buildTime")}</span>
                <span className="text-root-text font-bold">{bMeta.waktu_pembangunan} {getLocalizedDayUnit(language)}</span>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-root-muted">{tr("buildingCount")}</span>
              <span className="text-root-accent font-black">{perCount} {getLocalizedCountUnit(language)}</span>
            </div>
          </div>

          {isFoodCommodity && (() => {
            const rawClean = label.replace(/^Pabrik\s+(Pengolahan\s+)?/i, '').replace(/^Pabrik\s+/i, '').trim();
            const displayFoodLabel = rawClean.length > 0 ? rawClean : label;
            const fuelName = displayFoodLabel.toLowerCase();

            const reqIngredients = getFoodIngredientsRequirements(activeFoodKey, metadata);
            const ingredients = reqIngredients.map(ing => ({
              key: ing.key,
              label: ing.label,
              consPerBuildingUnit: ing.amount,
            }));

            // Helper untuk memetakan item key ke ID tab produksi
            const getItemTabId = (itemKey: string): string => {
              const AGRIKULTUR_KEYS = ["padi", "padi_beras", "beras", "gandum", "jagung", "sayur", "umbi", "kedelai", "kelapa_sawit", "kopi", "teh", "kakao", "tebu", "karet"];
              const PETERNAKAN_KEYS = ["sapi_potong", "sapi_perah", "ayam_unggas", "domba_kambing"];
              const PERIKANAN_KEYS = ["ikan_tangkap", "ikan_budidaya", "udang"];
              const OLAHAN_PANGAN_KEYS = ["minyak_goreng", "gula", "roti", "mie_instan", "susu", "pengolahan_daging"];

              const cleanKey = itemKey.replace(/^\d+_/, '').replace(/^pabrik_pengolahan_/, '').replace(/^pabrik_/, '').replace(/^kebun_/, '').replace(/^peternakan_/, '');

              if (AGRIKULTUR_KEYS.includes(cleanKey)) return "agrikultur";
              if (PETERNAKAN_KEYS.includes(cleanKey)) return "peternakan";
              if (PERIKANAN_KEYS.includes(cleanKey)) return "perikanan";
              if (OLAHAN_PANGAN_KEYS.includes(cleanKey)) return "olahan pangan";
              return "olahan pangan";
            };

            const card1TabId = getItemTabId(activeFoodKey);

            return (
              <>
                <div className="rounded-xl bg-root-canvas border border-amber-500/30 p-4 space-y-2 mt-3">
                  <div className="flex items-center justify-between border-b border-amber-500/20 pb-2 mb-1">
                    <div className="font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5 text-xs">
                      🍽️ {tr("totalConsumption", { item: displayFoodLabel.toUpperCase() })}
                    </div>
                    {onNavigateToTab && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                          onNavigateToTab(card1TabId, activeFoodKey);
                        }}
                        className="px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider bg-root-modal-warning-bg text-root-modal-warning border border-root-modal-warning/40 hover:bg-root-modal-warning-bg hover:border-root-modal-warning transition-all cursor-pointer shadow-sm"
                      >
                        {tr("sector", { sector: localizedSector(card1TabId) })}
                      </button>
                    )}
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-root-text font-bold">{tr("productionForItem", { item: displayFoodLabel })}</span>
                    {formatColoredNumber(totalFoodProduction, true)}
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-root-text font-bold">{tr("consumptionForItem", { item: displayFoodLabel })}</span>
                    {formatColoredNumber(totalFoodConsumption, false)}
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-amber-500/20 mt-1 text-xs">
                    <span className="text-amber-400 font-black uppercase">{tr("totalBalance")}</span>
                    {formatColoredNumber(foodNettoRaw, foodNettoRaw >= 0)}
                  </div>
                </div>

                {(() => {
                  if (ingredients && ingredients.length > 0) {
                    const card2IngKey = ingredients[0].key;
                    const card2TabId = getItemTabId(card2IngKey);

                    return (
                      <div className="rounded-xl bg-root-canvas border border-rose-500/30 p-4 space-y-3 mt-3">
                        <div className="flex items-center justify-between border-b border-rose-500/20 pb-2 mb-1">
                          <div className="font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5 text-xs">
                            ⚡ {ingredients.length === 1
                              ? tr("totalConsumption", { item: localizedItem(ingredients[0].key, ingredients[0].label).toUpperCase() })
                              : tr("rawMaterialConsumption")}
                          </div>
                          {onNavigateToTab && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onClose();
                                onNavigateToTab(card2TabId, card2IngKey);
                              }}
                              className="px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider bg-root-modal-negative-bg text-root-modal-negative border border-root-modal-negative/40 hover:bg-root-modal-negative-bg hover:border-root-modal-negative transition-all cursor-pointer shadow-sm"
                            >
                              {tr("sector", { sector: localizedSector(card2TabId) })}
                            </button>
                          )}
                        </div>
                        {ingredients.map((ing, idx) => {
                          const ingGrossProd = calculateProduction(ing.key, countryDetail, metadata);
                          const ingPopCons = FOOD_CONSUMPTION_PER_CAPITA[ing.key] !== undefined
                            ? calculateConsumption(pop, FOOD_CONSUMPTION_PER_CAPITA[ing.key])
                            : 0;
                          const ingCons = perCount * ing.consPerBuildingUnit;
                          const ingSaldo = (ingGrossProd - ingPopCons) - ingCons;

                          return (
                            <div key={idx} className={`flex flex-col gap-1 ${idx > 0 ? 'pt-2 border-t border-rose-500/20' : ''}`}>
                              {ingredients.length > 1 && (
                                <div className="font-bold text-rose-300 text-[11px] uppercase tracking-tight">
                                  {localizedItem(ing.key, ing.label)}
                                </div>
                              )}
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-root-text font-bold">{tr("productionForItem", { item: localizedItem(ing.key, ing.label) })}</span>
                                {formatColoredNumber(ingGrossProd, true)}
                              </div>
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-root-text font-bold">{tr("consumptionForBuilding", { item: displayFoodLabel, count: perCount })}</span>
                                {formatColoredNumber(-ingCons, false)}
                              </div>
                              {ingPopCons > 0 && (
                                <div className="flex justify-between items-center text-xs pl-2 text-root-muted">
                                  <span className="font-semibold">{tr("publicInternalConsumption")}</span>
                                  {formatColoredNumber(-ingPopCons, false)}
                                </div>
                              )}
                              <div className="flex justify-between items-center pt-2 border-t border-rose-500/20 mt-1 text-xs">
                                <span className="text-rose-400 font-black uppercase">{tr("netBalance")}</span>
                                {formatColoredNumber(ingSaldo, ingSaldo >= 0)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }

                  const foodKeys = ['gula', 'roti', 'pengolahan_daging', 'mie_instan', 'minyak_goreng', 'susu', 'beras'];
                  const matchedConsumers: Array<{ consumerKey: string; amountPerUnit: number; label: string; count: number }> = [];
                  let factoryCons = 0;

                  for (const fk of foodKeys) {
                    const reqs = getFoodIngredientsRequirements(fk, metadata);
                    const matched = reqs.find(item => item.key === activeFoodKey);
                    if (matched) {
                      const count = Number(countryDetail?.[fk]) || 0;
                      const cMeta = findMeta ? findMeta(fk) : undefined;
                      const cLabel = cMeta?.label || fk.replace(/_/g, ' ');
                      matchedConsumers.push({
                        consumerKey: fk,
                        amountPerUnit: matched.amount,
                        label: cLabel,
                        count,
                      });
                      factoryCons += count * matched.amount;
                    }
                  }

                  if (matchedConsumers.length === 0) {
                    return null;
                  }

                  const popCons = totalFoodConsumption;
                  const saldoVal = (totalFoodProduction - popCons) - factoryCons;

                  const consumerLabelStr = matchedConsumers.map(c => `${c.label} (${c.count} ${getLocalizedCountUnit(language)})`).join(', ');
                  const firstConsumerKey = matchedConsumers[0].consumerKey;
                  const card2ConsumerTabId = getItemTabId(firstConsumerKey);

                  return (
                    <div className="rounded-xl bg-root-canvas border border-rose-500/30 p-4 space-y-3 mt-3">
                      <div className="flex items-center justify-between border-b border-rose-500/20 pb-2 mb-1">
                        <div className="font-black uppercase tracking-wider text-rose-400 flex items-center gap-1.5 text-xs">
                          ⚡ {tr("rawMaterialConsumption")}
                        </div>
                        {onNavigateToTab && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose();
                              onNavigateToTab(card2ConsumerTabId, firstConsumerKey);
                            }}
                            className="px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wider bg-root-modal-negative-bg text-root-modal-negative border border-root-modal-negative/40 hover:bg-root-modal-negative-bg hover:border-root-modal-negative transition-all cursor-pointer shadow-sm"
                          >
                            {tr("sector", { sector: localizedSector(card2ConsumerTabId) })}
                          </button>
                        )}
                      </div>
                      <div className="flex justify-between items-center text-xs">
                        <span className="text-root-text font-bold">{tr("productionForItem", { item: fuelName })}</span>
                        {formatColoredNumber(totalFoodProduction, true)}
                      </div>
                      {factoryCons > 0 && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-root-text font-bold">{tr("consumptionForItem", { item: consumerLabelStr })}</span>
                          {formatColoredNumber(-factoryCons, false)}
                        </div>
                      )}
                      {popCons > 0 && (
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-root-text font-bold">{tr("publicInternalConsumption")}</span>
                          {formatColoredNumber(-popCons, false)}
                        </div>
                      )}
                      <div className="flex justify-between items-center pt-2 border-t border-rose-500/20 mt-1 text-xs">
                        <span className="text-rose-400 font-black uppercase">{tr("netBalance")}</span>
                        {formatColoredNumber(saldoVal, saldoVal >= 0)}
                      </div>
                    </div>
                  );
                })()}
              </>
            );
          })()}

          {hasFuelConsumption &&
            (() => {
              return (
                <div className="rounded-xl bg-root-canvas border border-rose-500/30 p-4 space-y-3 mt-3">
                  <div className="font-black uppercase tracking-wider text-rose-400 border-b border-rose-500/20 pb-2 mb-2 flex items-center gap-1.5 text-xs">
                    ⚡ {tr("fuelConsumption")}
                  </div>
                  {fuelRequirements.map((req, idx) => {
                    const fCount = Number(countryDetail?.[req.resourceKey]) || 0;
                    const fMeta = findMeta(req.resourceKey);
                    const fProd = Number(fMeta?.produksi) || 0;
                    const totalFuelProd = fCount * fProd;
                    const totalFuelCons = req.amount * perCount;
                    const saldo = totalFuelProd - totalFuelCons;

                    return (
                      <div key={idx} className={`flex flex-col gap-1 ${idx > 0 ? 'pt-2 border-t border-rose-500/20' : ''}`}>
                        <div className="font-bold text-rose-300 text-[11px] uppercase tracking-tight">
                          {localizedItem(req.resourceKey, req.label)}
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-root-text">{tr("production")}</span>
                          <span className="font-black text-emerald-400">+{totalFuelProd.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs">
                          <span className="text-root-text">{tr("consumption")}</span>
                          <span className="font-black text-rose-400">-{totalFuelCons.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                        </div>
                        <div className="flex justify-between items-center text-xs pt-1 border-t border-rose-500/20 mt-0.5">
                          <span className="text-rose-400 font-black uppercase">{tr("balance")}</span>
                          <span className={`font-black ${saldo < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {saldo >= 0 ? `+${saldo.toLocaleString(language, { maximumFractionDigits: 2 })}` : saldo.toLocaleString(language, { maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          {hasIndustrialMaterialConsumption && (
            <div className="rounded-xl bg-root-canvas border border-rose-500/30 p-4 space-y-3 mt-3">
              <div className="font-black uppercase tracking-wider text-rose-400 border-b border-rose-500/20 pb-2 mb-2 flex items-center gap-1.5 text-xs">
                ⚙️ {tr("rawMaterialConsumption")}
              </div>
              {industrialMaterialRequirements.map((requirement) => {
                const resourceCount = Math.max(0, Number(countryDetail?.[requirement.resourceKey]) || 0);
                const resourceMeta = findMeta(requirement.resourceKey);
                const production = resourceCount
                  * (Number(resourceMeta?.produksi) || 0)
                  * getProductionBonusMultiplier(countryDetail, requirement.resourceKey);
                const consumption = getTotalIndustrialMaterialConsumption(
                  countryDetail,
                  requirement.resourceKey,
                  production,
                );
                const balance = production - consumption;

                return (
                  <div key={requirement.resourceKey} className="flex flex-col gap-1">
                    <div className="font-bold text-rose-300 text-[11px] uppercase tracking-tight">
                      {localizedItem(requirement.resourceKey, requirement.label)}
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-root-text">{tr("miningProductionPerDay")}</span>
                      <span className="font-black text-emerald-400">+{production.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-root-text">{tr("factoryConsumptionPerDay")}</span>
                      <span className="font-black text-rose-400">-{consumption.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs pt-1 border-t border-rose-500/20 mt-0.5">
                      <span className="text-rose-400 font-black uppercase">{tr("balance")}</span>
                      <span className={`font-black ${balance < 0 ? "text-rose-400" : "text-emerald-400"}`}>
                        {balance >= 0 ? `+${balance.toLocaleString(language, { maximumFractionDigits: 2 })}` : balance.toLocaleString(language, { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(isFuelResource || hasIndustrialResourceConsumption) &&
            (() => {
              const fuelName = label.toLowerCase();
              const prodVal = perCount
                * (Number(bMeta?.produksi) || 0)
                * getProductionBonusMultiplier(countryDetail, buildingKey);
              const consVal = (calculateTotalFuelConsumption(countryDetail)[buildingKey] || 0)
                + getTotalIndustrialMaterialConsumption(countryDetail, buildingKey, prodVal);
              const saldoVal = prodVal - consVal;
              return (
                <div className="rounded-xl bg-root-canvas border border-rose-500/30 p-4 space-y-2 mt-3">
                  <div className="font-black uppercase tracking-wider text-rose-400 border-b border-rose-500/20 pb-2 mb-1 flex items-center gap-1.5 text-xs">
                    ⚡ {hasIndustrialResourceConsumption ? tr("rawMaterialConsumption") : tr("fuelConsumption")}
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-root-text font-bold">{tr("productionTotalPerDay", { building: fuelName })}</span>
                    <span className="font-black text-emerald-400">+{prodVal.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-root-text font-bold">{tr("consumptionTotalPerDay", { building: fuelName })}</span>
                    <span className="font-black text-rose-400">-{consVal.toLocaleString(language, { maximumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-rose-500/20 mt-1 text-xs">
                    <span className="text-rose-400 font-black uppercase">{tr("netBalance")}</span>
                    <span className={`font-black ${saldoVal < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {saldoVal >= 0 ? `+${saldoVal.toLocaleString(language, { maximumFractionDigits: 2 })}` : saldoVal.toLocaleString(language, { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })()}
        </div>

      </div>
    </NotebookModalWrapper>,
    document.body
  );
}