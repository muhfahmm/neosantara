"use client";
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { fetchBuildingMetadata } from '../../../../../../lib/buildingMetadata';
import { getBuildingCardImage } from "../../buildingCardImages";
// 🔥 FIX 1: Tambahkan MapPin, DollarSign, BarChart3, Sparkles, Users
import { X, Landmark, AlertTriangle, TrendingUp, TrendingDown, Hammer, Info, MapPin, DollarSign, BarChart3, Users } from "lucide-react";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import RootModalSidebarLayout from "@/app/page/root_modals_design_menu/RootModalSidebarLayout";
import MenuInfoModal from "@/app/page/navigasi_menu/2_navigasi_bawah/MenuInfoModal";
import { RootAISuggestionsButton } from "@/app/page/root_modals_design_menu/RootAISuggestionsModal";
import ServiceAISuggestionsModal from "../ai_suggestions/ServiceAISuggestionsModal";
import { generateTempatUmumAIAnalysis } from "../ai_suggestions/serviceAISuggestionsLogic";
import { BuildingCardGridRoot, BuildingCardRoot } from "@/app/page/root_modals_design_menu/card_building_root";

// --- IMPOR MODUL REQUIREMENTS MATERIAL ---
import * as infrastrukturRequirements from "./construction_support/1_infrastruktur/requirements";
import * as pendidikanRequirements from "./construction_support/2_pendidikan/requirements";
import * as kesehatanRequirements from "./construction_support/3_kesehatan/requirements";
import * as penegakanHukumRequirements from "./construction_support/4_penegakan_hukum/requirements";
import * as olahragaHiburanRequirements from "./construction_support/5_olahraga_hiburan/requirements";
import * as komersialRequirements from "./construction_support/6_komersial/requirements";

// --- IMPOR KOMPONEN MODAL ---
import InfoBangunanModal from "./1_modals_info_bangunan/info_bangunan_modals";
import KonfirmasiPembangunanModal from "./2_modals_konfirmasi_pembangunan/modalsKonfirmasiPembangunan";
import {
  useMaterialProduction,
  getMaterialStock as getMaterialStockFromBuildLogic,
  deductBuildingMaterials,
  calculateMaxBuildQuantity,
  getBulkBuildQuantityTarget,
} from "../build_logic/build_logic";
import { getCountryConsumptionBreakdown } from "../../3_produksi_konsumsi/1_grid_nasional/consumptionLogic";
import { getEffectiveBuildTime } from "@/app/page/bonus_logic";
import { recordFacilityMissionProgress } from "@/app/page/menus/mission/missionModals";
import {
  calculateLayananPublikScore,
  calculatePublicServiceCategoryScores,
  PUBLIC_SERVICE_CATEGORIES,
  PENEGAKAN_HUKUM_KEYS,
} from "@/app/logic/kepuasanCalculator";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { roundNeo } from "@/app/logic/economic_logic/neoCurrency";



interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail: any;
  setCountryDetail: (detail: any) => void;
  onGotoProduction?: (tab: string, key: string) => void;
  currentDate?: string | Date;
  initialTab?: string; // 🔥 Tab awal yang akan ditampilkan
}

interface MaterialRequirement {
  resourceKey: string;
  label: string;
  group: string;
  amount?: number; 
}

interface BuildingRequirements {
  requirements: MaterialRequirement[];
}

const SERVICE_GROUPS = [
  { id: "infrastruktur", label: "Infrastruktur", description: "Jaringan transportasi dan fasilitas publik dasar.", keys: ["jalur_sepeda", "jalan_raya", "terminal_bus", "stasiun_kereta_api", "kereta_bawah_tanah", "pelabuhan", "bandara", "helipad"] },
  { id: "pendidikan", label: "Pendidikan", description: "Fasilitas pembelajaran dari prasekolah hingga pusat penelitian.", keys: ["prasekolah", "dasar", "menengah", "lanjutan", "universitas", "lembaga_pendidikan", "laboratorium", "observatorium", "pusat_penelitian", "pusat_pengembangan"] },
  { id: "kesehatan", label: "Kesehatan", description: "Sarana medis dan indeks kesehatan masyarakat.", keys: ["rumah_sakit_besar", "rumah_sakit_kecil", "pusat_diagnostik"] },
  { id: "penegakan_hukum", label: "Penegakan Hukum", description: "Fasilitas keadilan dan keamanan.", keys: ["pusat_bantuan_hukum", "pengadilan", "kejaksaan", "pos_polisi", "armada_mobil_polisi", "akademi_polisi"] },
  { id: "olahraga_hiburan", label: "Olahraga & Hiburan", description: "Fasilitas rekreasi dan olahraga publik.", keys: ["kolam_renang", "sirkuit_balap", "stadion", "stadion_internasional", "gym", "golf", "esports", "gokart", "bioskop", "teater"] },
  { id: "komersial", label: "Komersial", description: "Tempat usaha dan perhotelan.", keys: ["mall", "hotel", "pusat_grosir_tekstil"] },
];

const REQUIREMENTS_MODULES: Record<string, any> = {
  infrastruktur: infrastrukturRequirements,
  pendidikan: pendidikanRequirements,
  kesehatan: kesehatanRequirements,
  penegakan_hukum: penegakanHukumRequirements,
  olahraga_hiburan: olahragaHiburanRequirements,
  komersial: komersialRequirements,
};

const RESOURCE_KEY_ALIASES: Record<string, string> = {};
const normalizeResourceKey = (key: string) => RESOURCE_KEY_ALIASES[key] || key;
const formatNumber = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 });

const CARD_TAB_MAP: Record<string, string> = {
  kayu: 'manufaktur', semen_beton: 'manufaktur', bijih_besi: 'mineral', gas_alam: 'mineral', emas: 'mineral',
  uranium: 'mineral', batu_bara: 'mineral', minyak_bumi: 'mineral', garam: 'mineral', litium: 'mineral',
  logam_tanah_jarang: 'mineral', pabrik_semikonduktor: 'manufaktur', pabrik_mesin: 'manufaktur', pabrik_besi: 'manufaktur',
};

export default function TempatUmumModal({
  isOpen,
  onClose,
  countryDetail,
  setCountryDetail,
  onGotoProduction,
  currentDate,
  initialTab = "infrastruktur", // 🔥 Default ke infrastruktur, bisa di-override
}: ModalProps) {
  const { t, language } = useLanguage();
  const tr = (key: string, params?: Record<string, string | number>) =>
    t(`navigation_construction_public_places.${key}`, params);
  const translateConfirmation = (key: string, params?: Record<string, string | number>) => {
    if (key.startsWith("materials.")) {
      const resourceKey = key.slice("materials.".length);
      const rewardKey = `side_reward.items.${resourceKey}`;
      const translated = t(rewardKey);
      return translated === rewardKey ? key : translated;
    }
    return tr(`confirmation.${key}`, params);
  };
  const localizedMaterialLabel = (resourceKey: string, fallback: string) => {
    const key = `side_reward.items.${resourceKey}`;
    const translated = t(key);
    return translated === key ? fallback : translated;
  };
  // 🔥 FIX 3: Pastikan nama state adalah activeTabId dan setActiveTabId
  const [activeTabId, setActiveTabId] = useState<string>(initialTab);
  const [selectedGroupInfo, setSelectedGroupInfo] = useState<{ title: string; description: string; capacity: string } | null>(null);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTabId(initialTab);
    }
  }, [isOpen, initialTab]);

  const [selectedBuilding, setSelectedBuilding] = useState<{ key: string; label: string } | null>(null);
  const [initialBuildQty, setInitialBuildQty] = useState<number>(1);
  const [metadata, setMetadata] = useState<any>(null);
  const [loadingMetadata, setLoadingMetadata] = useState<boolean>(false);
  const [showMaterialWarningModal, setShowMaterialWarningModal] = useState<boolean>(false);
  const [insufficientMaterials, setInsufficientMaterials] = useState<MaterialRequirement[]>([]);
  const [hoveredBuildingKey, setHoveredBuildingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingMetadata(true);
    fetchBuildingMetadata()
      .then((data) => {
        setMetadata(data || {});
      })
      .catch((err) => console.error('TempatUmumModal metadata fetch error', err))
      .finally(() => setLoadingMetadata(false));
  }, [isOpen]);

  // 🤖 AI Suggestions State
  const [isAIModalOpen, setIsAIModalOpen] = useState<boolean>(false);

  const handleOpenAIModal = () => {
    setIsAIModalOpen(true);
  };

  const handleAIBuildClick = (buildingKey: string, label: string, qty?: number) => {
    const bMeta = findMeta(buildingKey);
    const buildLabel = label || bMeta?.label || buildingKey.replace(/_/g, " ").toUpperCase();
    setInitialBuildQty(qty || 1);
    setSelectedBuilding({ key: buildingKey, label: buildLabel });
    setIsAIModalOpen(false);
  };

  const { safeDateString } = useMaterialProduction(
    countryDetail,
    setCountryDetail,
    metadata,
    currentDate
  );

  const findMeta = (key: string) => {
    if (!metadata) return undefined;
    if (metadata[key]) return metadata[key];
    for (const k of Object.keys(metadata)) {
      const entry = metadata[k];
      if (!entry) continue;
      if (entry.dataKey === key || entry.key === key) return entry;
      if (k.endsWith(`_${key}`) || k === `1_${key}`) return entry;
    }
    if (key === 'mall' && metadata['pusat_belanja']) return metadata['pusat_belanja'];
    if (key === 'pusat_belanja' && metadata['mall']) return metadata['mall'];
    return undefined;
  };

  const getSelectedBuildingRequirements = (): BuildingRequirements | undefined => {
    if (!selectedBuilding) return undefined;
    const module = REQUIREMENTS_MODULES[activeTabId];
    return module?.findRequirements?.(selectedBuilding.key);
  };

  const getMaterialStock = (resourceKey: string): number => {
    return getMaterialStockFromBuildLogic(countryDetail, resourceKey);
  };

  const handleMaterialClick = (resourceKey: string, label: string) => {
    const normalizedKey = normalizeResourceKey(resourceKey);
    const tabId = CARD_TAB_MAP[normalizedKey];
    if (!tabId) {
      setToast(tr("warning.materialTabMissing", { material: label }));
      setTimeout(() => setToast(null), 2000);
      return;
    }
    setSelectedBuilding(null);
    onGotoProduction?.(tabId, normalizedKey);
  };

  const handleBuild = (key: string, label: string) => {
    setShowMaterialWarningModal(false);
    setInsufficientMaterials([]);
    setSelectedBuilding({ key, label });
  };

  const addDays = (dateString: string, days: number) => {
    const [y, m, d] = dateString.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + days);
    const yy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };

  const confirmBuild = (buildQuantity: number = 1) => {
    if (!selectedBuilding) return;
    const { key, label } = selectedBuilding;
    const bMeta = metadata[key] || {};

    const buildingReq = getSelectedBuildingRequirements();
    const requirements = buildingReq?.requirements || [];
    const quantity = Number.isFinite(buildQuantity) ? Math.max(1, Math.floor(buildQuantity)) : 1;
    const missingMaterials = requirements.filter(
      (material) => getMaterialStock(material.resourceKey) < (Number(material.amount) || 0) * quantity
    );

    if (missingMaterials.length > 0) {
      setInsufficientMaterials(missingMaterials);
      setShowMaterialWarningModal(true);
      return;
    }

    const originalCost = Number(bMeta.biaya_pembangunan) || 0;
    const cost = originalCost;
    const anggaran = Number(countryDetail?.anggaran) || 0;
    const materialStocks = requirements.reduce<Record<string, number>>((stocks, material) => {
      stocks[material.resourceKey] = getMaterialStock(material.resourceKey);
      return stocks;
    }, {});
    const maxQuantity = calculateMaxBuildQuantity(
      cost,
      anggaran,
      requirements,
      materialStocks,
      getBulkBuildQuantityTarget(originalCost)
    );
    if (quantity > maxQuantity) {
      setToast(tr("warning.budgetOrMaterials", { max: maxQuantity }));
      setTimeout(() => setToast(null), 2500);
      return;
    }

    const totalCost = roundNeo(cost * quantity);
    if (anggaran < totalCost) {
      setToast(tr("warning.insufficientFunds", { count: quantity, building: label }));
      setTimeout(() => setToast(null), 2500);
      return;
    }

    const updatedDetail = deductBuildingMaterials(
      { ...countryDetail, anggaran: anggaran - totalCost },
      requirements,
      quantity
    );

    const waktu = getEffectiveBuildTime(
      Number(bMeta.waktu_pembangunan) || 0,
      String(countryDetail?.country || countryDetail?.nama || ""),
      countryDetail
    );

    if (waktu <= 0) {
      updatedDetail[key] = (Number(countryDetail?.[key]) || 0) + quantity;
      updatedDetail.kepuasan = Math.min(100, (Number(countryDetail?.kepuasan) || 65.0) + (1.0 * quantity));
      setCountryDetail(updatedDetail);
      setSelectedBuilding(null);
      recordFacilityMissionProgress(key, quantity);
      return;
    }

    const ongoing = updatedDetail.ongoingConstructions || [];
    const existingForThisKey = ongoing.filter((c: any) => c.buildingKey === key);

    let startDateStr = safeDateString;
    if (existingForThisKey.length > 0) {
      startDateStr = existingForThisKey[existingForThisKey.length - 1].endDate;
    }

    // Jika buildQuantity > 1, kita perlu membuat multiple construction entries
    const newConstructions = [];
    let currentStartDate = startDateStr;
    
    for (let i = 0; i < quantity; i++) {
      const endDateStr = addDays(currentStartDate, waktu);
      newConstructions.push({
        id: Date.now() + Math.random() + i,
        buildingKey: key,
        startDate: currentStartDate,
        endDate: endDateStr
      });
      currentStartDate = endDateStr;
    }

    const newOngoing = [
      ...ongoing,
      ...newConstructions
    ];
    updatedDetail.ongoingConstructions = newOngoing;

    setCountryDetail(updatedDetail);
    setSelectedBuilding(null);
    recordFacilityMissionProgress(key, quantity);
  };

  useEffect(() => {
    if (!isOpen || !safeDateString || !countryDetail || !metadata) return;

    let now: Date;
    try {
      now = new Date(safeDateString + 'T00:00:00');
      if (isNaN(now.getTime())) throw new Error('Invalid date');
    } catch {
      now = new Date();
    }

    const ongoing = countryDetail.ongoingConstructions || [];
    let updated = false;
    let newConstructions = [...ongoing];
    let newDetail = { ...countryDetail };

    const completed = newConstructions.filter((c) => {
      let endDate: Date;
      try {
        endDate = new Date(c.endDate + 'T00:00:00');
        if (isNaN(endDate.getTime())) throw new Error('Invalid endDate');
      } catch {
        return false;
      }
      return endDate <= now;
    });

    if (completed.length > 0) {
      completed.forEach((c) => {
        const key = c.buildingKey;
        newDetail[key] = (Number(newDetail[key]) || 0) + 1;
        newDetail.kepuasan = Math.min(100, (Number(newDetail?.kepuasan) || 65.0) + 1.0);
      });

      const completedIds = completed.map((c) => c.id);
      newConstructions = newConstructions.filter((c) => !completedIds.includes(c.id));
      newDetail.ongoingConstructions = newConstructions;
      updated = true;
    }

    if (updated) {
      setCountryDetail(newDetail);
    }
  }, [safeDateString, isOpen, countryDetail, setCountryDetail, metadata]);

  useEffect(() => {
    if (!isOpen) return;
    setLoadingMetadata(true);
    fetchBuildingMetadata().then((data) => {
      setMetadata(data || {});
    }).catch((err) => console.error('failed load metadata tempat umum', err))
      .finally(() => setLoadingMetadata(false));
  }, [isOpen]);

  const data = countryDetail || {};

  const groups = useMemo(() => {
    return SERVICE_GROUPS.map((group) => {
      const items = group.keys
        .map((key) => ({
          key,
          label: tr(`facilities.${key}`),
          value: data[key] !== undefined ? Number(data[key]) : null,
        }))
        .filter((item) => item.value !== null);

      return {
        ...group,
        label: tr(`groups.${group.id}.label`),
        description: tr(`groups.${group.id}.description`),
        items,
      };
    }).filter((group) => group.items.length > 0);
  }, [data, t]);

  const activeGroup = useMemo(() => {
    return groups.find((g) => g.id === activeTabId) || groups[0];
  }, [groups, activeTabId]);

  const aiAnalysisResult = useMemo(() => {
    if (!activeGroup) return null;
    return generateTempatUmumAIAnalysis(
      activeGroup.id,
      activeGroup.label,
      activeGroup.keys,
      countryDetail,
      metadata
    );
  }, [activeGroup, countryDetail, metadata]);

  if (!isOpen) return null;

  const { totalProductionMW, totalAllBreakdownConsumption } = useMemo(() => {
    return getCountryConsumptionBreakdown(countryDetail, metadata);
  }, [countryDetail, metadata]);

  const estimatedConsumption = Math.round(totalAllBreakdownConsumption);


  const ongoingConstructions = countryDetail?.ongoingConstructions || [];

  const categoriesList = [
    { id: "infrastruktur", label: tr("groups.infrastruktur.label"), keys: PUBLIC_SERVICE_CATEGORIES.infrastruktur.keys },
    { id: "pendidikan", label: tr("groups.pendidikan.label"), keys: PUBLIC_SERVICE_CATEGORIES.pendidikan.keys },
    { id: "kesehatan", label: tr("groups.kesehatan.label"), keys: PUBLIC_SERVICE_CATEGORIES.kesehatan.keys },
    { id: "penegakan_hukum", label: tr("groups.penegakan_hukum.label"), keys: PENEGAKAN_HUKUM_KEYS },
    { id: "olahraga_hiburan", label: tr("groups.olahraga_hiburan.label"), keys: PUBLIC_SERVICE_CATEGORIES.olahraga_hiburan.keys },
    { id: "komersial", label: tr("groups.komersial.label"), keys: PUBLIC_SERVICE_CATEGORIES.komersial.keys },
  ] as const;

  const totalPenduduk = Number(data.jumlah_penduduk) || 1;

  const calculatedCategories = categoriesList.map((cat) => {
    const totalVal = cat.keys.reduce((sum, key) => sum + (Number(data[key]) || 0), 0);
    const indexVal = totalVal / totalPenduduk;
    const bonusVal = Math.round(indexVal * 100000);
    return {
      ...cat,
      total: totalVal,
      index: indexVal,
      bonus: bonusVal,
    };
  });

  const publicServiceCategoryScores = calculatePublicServiceCategoryScores(data);
  const averageServiceSatisfaction = calculateLayananPublikScore(data);

  return (
    <>
      <NotebookModalWrapper onClose={onClose}>
        <div className="root-modal-util-b74379da23 building-modal-layout">
          <div className="satisfaction-modal-header root-modal-util-9462ce2345">
            <div className="satisfaction-modal-header-main root-modal-util-020752a5a2 no-scrollbar">
              <div className="root-modal-util-08dfbca033">
                <div className="root-modal-util-739d92b232">
                  <Landmark aria-hidden="true" className="root-modal-util-d252947d10" />
                </div>
                <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d">
                  {tr("title")}
                </h2>
              </div>
            </div>
            <div className="root-modal-util-08dfbca033">
              <button
                type="button"
                onClick={() => activeGroup && setSelectedGroupInfo({
                  title: tr("actions.groupInfo", { group: activeGroup.label }),
                  description: activeGroup.description,
                  capacity: `${
                    activeGroup.id === "infrastruktur" ? "20.000" :
                    activeGroup.id === "pendidikan" ? "10.000" :
                    activeGroup.id === "kesehatan" ? "25.000" :
                    activeGroup.id === "penegakan_hukum" ? "7.000" :
                    activeGroup.id === "olahraga_hiburan" ? "12.500" : "50.000"
                  } ${tr("info.people")}`,
                })}
                aria-label={tr("actions.groupInfo", { group: activeGroup?.label ?? "" })}
                title={tr("actions.groupInfo", { group: activeGroup?.label ?? "" })}
                className="root-modal-info-button root-modal-util-1697100c43"
              >
                <Info aria-hidden="true" />
              </button>
              <SharedModalCloseButton onClick={onClose} />
            </div>
          </div>

          <RootModalSidebarLayout
            ariaLabel={tr("ariaLabel")}
            className="building-modal-body"
            sidebarClassName="building-modal-tabs"
            contentClassName="building-modal-content flex flex-col justify-between p-4 sm:p-5 lg:p-6"
            items={groups.map((group) => {
              const hasConstruction = group.keys.some((key) =>
                ongoingConstructions.some((c: any) => c.buildingKey === key)
              );
              return {
                id: group.id,
                isActive: activeTabId === group.id,
                onSelect: () => setActiveTabId(group.id),
                label: group.label,
                trailing: hasConstruction
                  ? <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-400" />
                  : undefined,
              };
            })}
          >
              <div>
                {activeGroup && (
                  <>
                    <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 bg-root-canvas/60 p-3 sm:p-4 rounded-2xl border border-root-accent/20">
                      <div className="flex-1 min-w-[180px]">
                        <h3 className="text-base sm:text-lg lg:text-xl font-black text-root-accent uppercase tracking-wider flex items-center gap-2">
                          {activeGroup.label}
                        </h3>
                        <p className="text-[10px] sm:text-xs text-root-subtle mt-0.5">{activeGroup.description}</p>
                      </div>

                      <RootAISuggestionsButton
                        onClick={handleOpenAIModal}
                        title={tr("actions.aiSuggestions")}
                      />
                    </div>

                    <BuildingCardGridRoot className="four-column-building-grid">
                      {activeGroup.items.map((it) => {
                        const bMeta = findMeta(it.key) || {};
                        const perCount = it.value || 0;
                        const biaya = Number(bMeta?.biaya_pembangunan) || 0;
                        const waktu = bMeta?.waktu_pembangunan;
                        
                        const buildingConstruction = ongoingConstructions.filter(
                          (c: any) => c.buildingKey === it.key
                        );
                        const queueCount = buildingConstruction.length;
                        const isBuilding = queueCount > 0;

                        return (
                          <BuildingCardRoot
                            key={it.key}
                            role="button"
                            tabIndex={0}
                            aria-label={tr("actions.build", { building: it.label })}
                            onClick={() => handleBuild(it.key, it.label)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                handleBuild(it.key, it.label);
                              }
                            }}
                            className="public-building-card cursor-pointer"
                          >
                            
                            {isBuilding && (() => {
                               const lastEndDate = buildingConstruction[buildingConstruction.length - 1].endDate;
                               const [y, m, d] = lastEndDate.split('-').map(Number);
                               const date = new Date(y, m - 1, d);
                               const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
                               const parts = new Intl.DateTimeFormat('id-ID', options).formatToParts(date);
                               const day = parts.find((p) => p.type === 'day')?.value || '';
                               const month = parts.find((p) => p.type === 'month')?.value || '';
                               const year = parts.find((p) => p.type === 'year')?.value || '';
                               return (
                                 <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-root-accent text-[9px] font-bold px-2 py-0.5 border border-root-accent/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">
                                   {`${day} ${month}, ${year}`}
                                 </div>
                               );
                            })()}
                            
                            {hoveredBuildingKey === it.key && (
                              <InfoBangunanModal
                                label={it.label}
                                perCount={perCount}
                                konsumsiUnit={Number(bMeta?.konsumsi_listrik) || 0}
                                biaya={biaya}
                                waktu={waktu}
                                pendapatanUnit={Number(bMeta?.pendapatan || (bMeta?.satuan === 'NEO' ? bMeta?.produksi : 0)) || 0}
                                produksiUnit={Number(bMeta?.produksi) || 0}
                                satuan={bMeta?.satuan}
                                onClose={() => setHoveredBuildingKey(null)}
                              />
                            )}

                            <div className="production-building-card-body public-building-card-body flex flex-1 flex-col justify-between p-2 sm:p-2.5">
                              <div>
                                <div className="building-card-header flex items-start justify-between mb-1.5 sm:mb-2">
                                  <p className="building-card-label production-building-label min-w-0 flex-1 pr-1.5 text-[9px] sm:text-[10px] font-black uppercase text-root-subtle tracking-wider leading-snug">{it.label}</p>
                                  <button
                                    className="building-card-info-button flex-shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer bg-root-surface border border-root-accent/30 hover:border-root-accent text-root-subtle hover:text-root-accent"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setHoveredBuildingKey(hoveredBuildingKey === it.key ? null : it.key);
                                    }}
                                    title={tr("actions.buildingInfo")}
                                  >
                                    <Info />
                                  </button>
                                </div>
                                <div className="building-card-image-quantity-row flex flex-col items-center justify-center gap-1">
                                  {getBuildingCardImage(it.key) && (
                                    <Image loading="eager" decoding="sync" unoptimized
                                      src={getBuildingCardImage(it.key)!}
                                      alt=""
                                      width={88}
                                      height={88}
                                      className="building-card-image production-building-image h-12 w-12 sm:h-14 sm:w-14 object-contain shrink-0"
                                    />
                                  )}
                                </div>
                              </div>
                              <div className="building-card-footer public-building-footer flex min-w-0 shrink-0 items-center justify-center gap-1 border-t border-root-accent/10 pt-1 text-center mt-1">
                                <span className="building-card-count production-output-count text-[10px] sm:text-xs font-black text-root-accent leading-tight">
                                  {formatNumber(perCount)}
                                </span>
                                {isBuilding && (
                                  <span className="text-[8px] sm:text-[9px] font-bold text-emerald-400 leading-tight">+{queueCount}</span>
                                )}
                              </div>
                            </div>
                          </BuildingCardRoot>
                        );
                      })}
                    </BuildingCardGridRoot>
                  </>
                )}
              </div>

            </RootModalSidebarLayout>
        </div>
      </NotebookModalWrapper>

      <MenuInfoModal
        isOpen={selectedGroupInfo !== null}
        onClose={() => setSelectedGroupInfo(null)}
        title={selectedGroupInfo?.title ?? ""}
        description={selectedGroupInfo?.description}
      >
        {selectedGroupInfo && (
          <div className="mt-3 space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-root-accent/30 bg-root-canvas px-3 py-2">
              <Users aria-hidden="true" className="h-4 w-4 shrink-0 text-root-accent" />
              <div>
                <p className="text-[9px] font-black uppercase tracking-wider text-root-subtle">{tr("info.capacityStandard")}</p>
                <p className="text-xs font-black text-root-accent">{tr("info.oneBuildingCapacity", { capacity: selectedGroupInfo.capacity })}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="root-satisfaction-index flex flex-col justify-between rounded-2xl border border-root-accent/30 bg-root-canvas p-4 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <span className="root-satisfaction-index-title font-black uppercase tracking-wider text-root-subtle">
                    {tr("info.averageSatisfaction")}
                  </span>
                  <span className="root-satisfaction-index-value font-black text-root-accent">
                    {averageServiceSatisfaction} / 100
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-root-accent/20 bg-root-surface">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      averageServiceSatisfaction <= 40
                        ? "bg-rose-500"
                        : averageServiceSatisfaction <= 75
                          ? "bg-amber-400"
                          : "bg-root-accent"
                    }`}
                    style={{ width: `${averageServiceSatisfaction}%` }}
                  />
                </div>
              </div>

              {(() => {
                const activeCategory = calculatedCategories.find((category) => category.id === activeTabId);
                if (!activeCategory) return null;

                const satisfactionScore = publicServiceCategoryScores[activeCategory.id];
                return (
                  <div className="root-satisfaction-index flex flex-col justify-between rounded-2xl border border-root-accent/30 bg-root-canvas p-4 shadow-md">
                    <div className="flex items-center justify-between gap-2">
                      <span className="root-satisfaction-index-title font-black uppercase tracking-wider text-root-subtle">
                        {activeCategory.id === "kesehatan" || activeCategory.id === "penegakan_hukum"
                          ? tr("info.publicSatisfaction", { group: activeCategory.label })
                          : tr("info.satisfactionIndex", { group: activeCategory.label })}
                      </span>
                      <span className="root-satisfaction-index-value font-black text-root-accent">
                        {satisfactionScore} / 100
                      </span>
                    </div>
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full border border-root-accent/20 bg-root-surface">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          satisfactionScore <= 40
                            ? "bg-rose-500"
                            : satisfactionScore <= 75
                              ? "bg-amber-400"
                              : "bg-root-accent"
                        }`}
                        style={{ width: `${satisfactionScore}%` }}
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </MenuInfoModal>

      {toast && <div className="fixed bottom-6 right-6 z-[80] bg-root-accent text-root-canvas font-black px-4 py-2 rounded-lg shadow-lg border border-root-accent">{toast}</div>}

      {selectedBuilding && (() => {
        const bMeta = findMeta(selectedBuilding.key) || metadata[selectedBuilding.key] || {};
        const originalCost = Number(bMeta.biaya_pembangunan) || 0;
        const cost = originalCost;
        const pendapatan = Number(bMeta?.pendapatan || (bMeta?.satuan === 'NEO' ? bMeta?.produksi : 0)) || 0;
        const buildingReq = getSelectedBuildingRequirements();
        const requirements = buildingReq?.requirements || [];
        
        const missingMaterials = requirements.filter(
          (mat) => getMaterialStock(mat.resourceKey) < (Number(mat.amount) || 0)
        );

        const materialStocks: Record<string, number> = {};
        requirements.forEach((mat) => {
          materialStocks[mat.resourceKey] = getMaterialStock(mat.resourceKey);
        });

        return (
          <KonfirmasiPembangunanModal
            isOpen={true}
            onClose={() => { setSelectedBuilding(null); setInitialBuildQty(1); }}
            buildingLabel={selectedBuilding.label}
            buildingDescription={bMeta?.deskripsi || bMeta?.desc}
            cost={cost}
            waktuPembangunan={getEffectiveBuildTime(
              Number(bMeta?.waktu_pembangunan) || 0,
              String(countryDetail?.country || countryDetail?.nama || ""),
              countryDetail
            )}
            dampakKepuasan={1.0}
            pendapatanPerHari={pendapatan > 0 ? pendapatan : undefined}
            pendapatanLabel="NEO"
            konsumsiListrik={bMeta?.konsumsi_listrik}
            requirements={requirements}
            materialStocks={materialStocks}
            anggaran={Number(countryDetail?.anggaran) || 0}
            missingMaterials={missingMaterials}
            onConfirm={confirmBuild}
            onMaterialClick={handleMaterialClick}
            loadingMetadata={loadingMetadata}
            initialQuantity={initialBuildQty}
            quantityTarget={getBulkBuildQuantityTarget(originalCost)}
            translate={translateConfirmation}
          />
        );
      })()}

      {showMaterialWarningModal && insufficientMaterials.length > 0 && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-transparent pointer-events-none">
          <div className="modal-responsive-shell bg-root-surface border border-root-accent/30 rounded-2xl overflow-hidden shadow-2xl flex flex-col relative font-sans animate-in fade-in zoom-in-95 duration-150 pointer-events-auto">
            <div className="px-6 py-5 border-b border-root-accent/30 flex items-center justify-between bg-root-canvas relative z-10">
              <div className="flex items-center gap-2 text-rose-400">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="text-base font-black uppercase tracking-wider">⚠️ {tr("actions.emptyMaterials")}</h3>
              </div>
              <SharedModalCloseButton onClick={() => setShowMaterialWarningModal(false)} className="text-root-subtle hover:text-root-accent" appearance="custom">
                <X className="h-5 w-5" />
              </SharedModalCloseButton>
            </div>
            <div className="p-6 relative z-10 flex-1 space-y-4">
              <p className="text-sm text-root-text">
                {tr("actions.cannotContinue", { building: selectedBuilding?.label || "" })}
              </p>
              <div className="bg-root-canvas border border-rose-500/30 rounded-xl p-4 flex flex-col gap-2 text-xs font-bold text-root-text">
                {insufficientMaterials.map((mat, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <span className="text-root-text">{localizedMaterialLabel(mat.resourceKey, mat.label)}</span>
                    <span className="text-rose-400 font-black">0</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-root-subtle italic">
                {tr("actions.clickMaterial")}
              </p>
            </div>
            <div className="p-4 bg-root-canvas border-t border-root-accent/20 flex justify-end relative z-10">
              <SharedModalCloseButton onClick={() => setShowMaterialWarningModal(false)} className="py-2.5 px-6 rounded-xl text-xs font-black uppercase transition-all text-center cursor-pointer bg-root-accent text-root-canvas hover:bg-root-accent/80 shadow-md" appearance="custom">{tr("actions.closeAndRestock")}</SharedModalCloseButton>
            </div>
          </div>
        </div>
      )}

      {/* Modal Rekomendasi AI Tempat Umum */}
      {isAIModalOpen && (
        <ServiceAISuggestionsModal
          isOpen={isAIModalOpen}
          onClose={() => setIsAIModalOpen(false)}
          tempatUmumAnalysis={aiAnalysisResult}
          onBuildClick={handleAIBuildClick}
        />
      )}
    </>
  );
}