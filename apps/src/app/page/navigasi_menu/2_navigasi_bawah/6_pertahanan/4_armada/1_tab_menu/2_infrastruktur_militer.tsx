"use client";
import React, { useState, useEffect } from "react";
import { MENU_INFO_MODAL_VISIBILITY_EVENT } from "../../../NotebookModalWrapper";
import { isMobilePhone, useViewportMode } from "@/app/hooks/useViewportMode";
import Image from "next/image";
import { Info } from "lucide-react";
import { getDefenseInfrastructureCardImage } from "../../../buildingCardImages";
import { convertBarakToSoldiers } from "../logic/1_barak_logic";
import { getArmadaUnitCount } from "../logic/infraCapacityHelper";
import KonfirmasiInfrastrukturModal from "../2_modals_konfirmasi_pembangunan/2_konfirmasi_infrastruktur_modal";
import InfoInfrastrukturModal from "../modals_info/2_info_infrastruktur_modal";
import { deductBuildingMaterials } from "@/app/page/navigasi_menu/2_navigasi_bawah/5_pembangunan/build_logic/build_logic";
import { REQUIREMENTS as INFANTERI_REQUIREMENTS } from "../construction_support/1_barak_militer/requirements";
import { REQUIREMENTS as HANGAR_REQUIREMENTS } from "../construction_support/2_hangar_tank/requirements";
import { REQUIREMENTS as GUDANG_REQUIREMENTS } from "../construction_support/3_gudang_senjata/requirements";
import { REQUIREMENTS as LAUT_REQUIREMENTS } from "../construction_support/4_pangkalan_laut/requirements";
import { REQUIREMENTS as UDARA_REQUIREMENTS } from "../construction_support/5_pangkalan_udara/requirements";

import {
  getWaktuPembangunanBarakMiliterBonusPercent,
  getWaktuPembangunanGudangSenjataBonusPercent,
  getWaktuPembangunanHangarTankBonusPercent,
  getWaktuPembangunanPangkalanUdaraBonusPercent,
  getWaktuPembangunanPangkalanLautBonusPercent,
  getKapasitasBarakMiliterBonusPercent
} from "@/app/page/bonus_logic";

import { getBuildingMetadata } from "@/lib/buildingMetadataRegistry";
import { BuildingCardGridRoot, BuildingCardRoot } from "@/app/page/root_modals_design_menu/card_building_root";
import { useMilitaryMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useMilitaryMenuTranslation";

interface TabProps {
  countryDetail: any;
  setCountryDetail: (detail: any) => void;
  onCapacityFull?: (infraKey: string) => void;
  highlightKey?: string | null;
  onGotoProduction?: (tab: string, key: string) => void;
  ongoingConstructions?: any[];
  currentDate?: string | Date;
}

const formatNumber = (value: unknown, locale: string) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric.toLocaleString(locale, { maximumFractionDigits: 2 }) : "0";
};

const getNestedValue = (obj: any, key: string): number => {
  if (key === "barak") {
    const barakCount = Number(obj?.[key] ?? 0) || Number(obj?.pertahanan?.[key] ?? 0) || 0;
    return barakCount;
  }
  if (obj?.[key] !== undefined && obj?.[key] !== null) return Number(obj[key]);
  if (obj?.pertahanan?.[key] !== undefined && obj?.pertahanan?.[key] !== null) return Number(obj.pertahanan[key]);
  return 0;
};

// 🟢 SATU-SATUNYA fungsi tanggal – dipakai untuk semua keperluan
const getSafeDateString = (currentDate?: string | Date, gameDate?: string): string => {
  if (currentDate) {
    const d = currentDate instanceof Date ? currentDate : new Date(currentDate);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  }
  if (gameDate) {
    return gameDate.split('T')[0];
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatBadgeDate = (dateString: string, locale: string) => {
  if (!dateString) return '';
  try {
    const [y, m, d] = dateString.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (isNaN(date.getTime())) return dateString;
    const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
    const parts = new Intl.DateTimeFormat(locale, options).formatToParts(date);
    const day = parts.find((p) => p.type === 'day')?.value || '';
    const month = parts.find((p) => p.type === 'month')?.value || '';
    const year = parts.find((p) => p.type === 'year')?.value || '';
    return `${day} ${month}, ${year}`;
  } catch {
    return dateString;
  }
};

const addDays = (dateString: string, days: number): string => {
  const [y, m, d] = dateString.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

export default function InfrastrukturMiliter({ 
  countryDetail, 
  setCountryDetail: _setCountryDetail, 
  highlightKey, 
  onGotoProduction, 
  ongoingConstructions = [], 
  currentDate 
}: TabProps) {
  const { language, translate: tr } = useMilitaryMenuTranslation();
  const viewportMode = useViewportMode();
  const [selectedForBuild, setSelectedForBuild] = useState<{ key: string; label: string } | null>(null);
  const [isConfirmBuildOpen, setIsConfirmBuildOpen] = useState(false);
  const [infrastrukturData] = useState<Record<string, any>>(
    Object.fromEntries(Object.entries(getBuildingMetadata()).filter(([key, metadata]) =>
      key === "barak" || metadata.groupId === "pertahanan")),
  );

  // 🟢 Proses konstruksi yang selesai (berdasarkan tanggal simulasi)
  useEffect(() => {
    if (!countryDetail || !_setCountryDetail) return;

    const todayGameDateStr = getSafeDateString(currentDate, countryDetail?.game_date);
    const todayGameDate = new Date(todayGameDateStr);
    const ongoing = countryDetail?.ongoingConstructions || [];

    let hasChanged = false;
    let updatedDetail = { ...countryDetail };
    let updatedConstructions = [...ongoing];

    for (let i = updatedConstructions.length - 1; i >= 0; i--) {
      const construction = updatedConstructions[i];

      const isInfraKey = ["barak", "hangar_tank", "gudang_senjata", "pangkalan_laut", "pangkalan_udara"].includes(construction.buildingKey);
      const isInfraType = construction.type === "infra_construction" || !construction.type;

      if (!(isInfraKey && isInfraType)) continue;

      const endDate = new Date(construction.endDate);
      if (isNaN(endDate.getTime())) continue;

      if (endDate.getTime() <= todayGameDate.getTime()) {
        hasChanged = true;
        const targetKey = construction.buildingKey;
        const qty = construction.quantity || 1;

        if (updatedDetail[targetKey] !== undefined) {
          updatedDetail[targetKey] = (Number(updatedDetail[targetKey]) || 0) + qty;
        } else if (updatedDetail.pertahanan?.[targetKey] !== undefined) {
          updatedDetail.pertahanan[targetKey] = (Number(updatedDetail.pertahanan[targetKey]) || 0) + qty;
        } else {
          updatedDetail[targetKey] = (Number(updatedDetail[targetKey]) || 0) + qty;
        }

        updatedConstructions.splice(i, 1);
      }
    }

    if (hasChanged) {
      updatedDetail.ongoingConstructions = updatedConstructions;
      _setCountryDetail(updatedDetail);
    }
  }, [countryDetail?.game_date, countryDetail?.ongoingConstructions, currentDate, _setCountryDetail]);

  // 🟢 Helper untuk stok material
  const calculateMaterialStocks = (countryDetailData: any) => {
    const stocks: Record<string, number> = {};
    const materialKeys = ['emas', 'uranium', 'batu_bara', 'minyak_bumi', 'gas_alam', 'garam', 'litium', 'logam_tanah_jarang', 'bijih_besi', 'pabrik_semikonduktor', 'pabrik_mesin', 'pabrik_besi', 'semen_beton', 'kayu'];
    materialKeys.forEach(key => {
      stocks[key] = Number(countryDetailData?.[`inventory_${key}`]) || 0;
    });
    return stocks;
  };

  const calculateMissingMaterials = (
    requirements: any[],
    stocks: Record<string, number>,
    quantity: number = 1
  ) => {
    return requirements.filter(req => {
      const stock = stocks[req.resourceKey] ?? 0;
      return stock < (Number(req.amount) || 0) * quantity;
    });
  };

  const getTabForResource = (resourceKey: string): { tab: string; buildingKey: string } => {
    const resourceToTabAndBuilding: Record<string, { tab: string; buildingKey: string }> = {
      emas: { tab: 'mineral', buildingKey: 'emas' },
      uranium: { tab: 'mineral', buildingKey: 'uranium' },
      batu_bara: { tab: 'mineral', buildingKey: 'batu_bara' },
      minyak_bumi: { tab: 'mineral', buildingKey: 'minyak_bumi' },
      gas_alam: { tab: 'mineral', buildingKey: 'gas_alam' },
      batu_gunung: { tab: 'mineral', buildingKey: 'garam' },
      litium: { tab: 'mineral', buildingKey: 'litium' },
      logam_tanah_jarang: { tab: 'mineral', buildingKey: 'logam_tanah_jarang' },
      bijih_besi: { tab: 'mineral', buildingKey: 'bijih_besi' },
      pabrik_semikonduktor: { tab: 'manufaktur', buildingKey: 'pabrik_semikonduktor' },
      pabrik_mesin: { tab: 'manufaktur', buildingKey: 'pabrik_mesin' },
      pabrik_besi: { tab: 'manufaktur', buildingKey: 'pabrik_besi' },
      semen_beton: { tab: 'manufaktur', buildingKey: 'semen_beton' },
      kayu: { tab: 'manufaktur', buildingKey: 'kayu' },
    };
    return resourceToTabAndBuilding[resourceKey] || { tab: 'kelistrikan', buildingKey: '' };
  };

  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  const handleInfoClick = (key: string) => {
    const item = infrastrukturData[key];
    if (!item) {
      alert(tr("alerts.infraNotLoaded"));
      return;
    }
    if (isMobilePhone(viewportMode)) {
      window.dispatchEvent(new CustomEvent(MENU_INFO_MODAL_VISIBILITY_EVENT, {
        detail: { isOpen: true },
      }));
    }
    setInfoKey(key);
    setIsInfoOpen(true);
  };

  // 🟢 Fungsi konfirmasi pembangunan (sudah termasuk cek kas & material)
  const handleConfirmBuild = (quantity: number = 1) => {
    if (!selectedForBuild?.key || !infrastrukturData[selectedForBuild.key]) return;

    const key = selectedForBuild.key;
    const buildingData = infrastrukturData[key];
    const qty = Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;
    const waktu = Number(buildingData.waktu_pembangunan) || 0;
    const costPerUnit = Number(buildingData.biaya_pembangunan) || 0;
    const totalCost = costPerUnit * qty;
    const currentAnggaran = Number(countryDetail?.anggaran) || 0;

    // 1. Cek kas negara
    if (currentAnggaran < totalCost) {
      alert(tr("alerts.budgetShortage", {
        required: formatNumber(totalCost, language),
        available: formatNumber(currentAnggaran, language),
      }));
      return;
    }

    // 2. Ambil requirements material
    let requirementsForDeduction: any[] = [];
    if (key === "barak") {
      const barakReqs = INFANTERI_REQUIREMENTS.find((r) => r.buildingKey === "barak");
      requirementsForDeduction = barakReqs?.requirements || [];
    } else if (key === "hangar_tank") {
      const hangarReqs = HANGAR_REQUIREMENTS.find((r) => r.buildingKey === "hangar_tank");
      requirementsForDeduction = hangarReqs?.requirements || [];
    } else if (key === "gudang_senjata") {
      const gudangReqs = GUDANG_REQUIREMENTS.find((r) => r.buildingKey === "gudang_senjata");
      requirementsForDeduction = gudangReqs?.requirements || [];
    } else if (key === "pangkalan_laut") {
      const lautReqs = LAUT_REQUIREMENTS.find((r) => r.buildingKey === "pangkalan_laut");
      requirementsForDeduction = lautReqs?.requirements || [];
    } else if (key === "pangkalan_udara") {
      const udaraReqs = UDARA_REQUIREMENTS.find((r) => r.buildingKey === "pangkalan_udara");
      requirementsForDeduction = udaraReqs?.requirements || [];
    }

    // 3. Cek material (gunakan stok saat ini)
    const materialStocks = calculateMaterialStocks(countryDetail);
    const missing = calculateMissingMaterials(requirementsForDeduction, materialStocks, qty);
    if (missing.length > 0) {
      alert(tr("alerts.materialsShortage", {
        materials: missing.map(m => `${tr(`materials.${m.resourceKey}`)}: ${formatNumber((Number(m.amount) || 0) * qty, language)}`).join("\n"),
      }));
      return;
    }

    // 4. Deduct kas dan material (per unit)
    const updatedDetailWithMaterials = deductBuildingMaterials(
      { ...countryDetail, anggaran: currentAnggaran - totalCost },
      requirementsForDeduction,
      qty
    );

    // Calculate discounted build time with research bonuses (Tier 1 military research)
    let effectiveWaktu = waktu;
    const completedResearch = countryDetail?.completed_research || {};
    let discountPct = 0;

    if (key === "barak") {
      discountPct = getWaktuPembangunanBarakMiliterBonusPercent(countryDetail);
    } else if (key === "gudang_senjata") {
      discountPct = getWaktuPembangunanGudangSenjataBonusPercent(countryDetail);
    } else if (key === "hangar_tank") {
      discountPct = getWaktuPembangunanHangarTankBonusPercent(countryDetail);
    } else if (key === "pangkalan_udara") {
      discountPct = getWaktuPembangunanPangkalanUdaraBonusPercent(countryDetail);
    } else if (key === "pangkalan_laut") {
      discountPct = getWaktuPembangunanPangkalanLautBonusPercent(countryDetail);
    }

    if (discountPct > 0) {
      effectiveWaktu = Math.max(1, Math.floor(waktu * (1 - discountPct / 100)));
    }

    // 5. Jika waktu 0 (instan), tambahkan langsung
    if (effectiveWaktu <= 0) {
      updatedDetailWithMaterials[key] = (Number(countryDetail?.[key]) || 0) + qty;
      _setCountryDetail(updatedDetailWithMaterials);
      setIsConfirmBuildOpen(false);
      setSelectedForBuild(null);
      return;
    }

    // 6. Buat antrean konstruksi
    const safeDateString = getSafeDateString(currentDate, countryDetail?.game_date);
    let startDateStr = safeDateString;
    const ongoing = countryDetail.ongoingConstructions || [];
    const existingForThisKey = ongoing.filter((c: any) => c.buildingKey === key);

    if (existingForThisKey.length > 0) {
      const lastEndDateStr = existingForThisKey[existingForThisKey.length - 1].endDate;
      startDateStr = lastEndDateStr;
    }

    const newOngoing = [...ongoing];
    for (let i = 0; i < qty; i++) {
      const nextStart = i === 0 ? startDateStr : addDays(newOngoing[newOngoing.length - 1].endDate, 0);
      const nextEnd = addDays(nextStart, effectiveWaktu);
      newOngoing.push({
        id: Date.now() + Math.random() + i,
        buildingKey: key,
        startDate: nextStart,
        endDate: nextEnd,
        type: "infra_construction",
        quantity: 1
      });
    }

    const finalUpdate = { ...updatedDetailWithMaterials, ongoingConstructions: newOngoing };
    _setCountryDetail(finalUpdate);
    setIsConfirmBuildOpen(false);
    setSelectedForBuild(null);
  };

  // 🟢 Helper untuk mendapatkan modal props
  const getModalProps = () => {
    if (!selectedForBuild?.key) return null;
    const buildingData = infrastrukturData[selectedForBuild.key];
    if (!buildingData) return null;

    const materialStocks = calculateMaterialStocks(countryDetail);

    const modalPropsBase = {
      isOpen: isConfirmBuildOpen,
      onClose: () => {
        setIsConfirmBuildOpen(false);
        setSelectedForBuild(null);
      },
      buildingLabel: selectedForBuild.label,
      buildingDescription: selectedForBuild.label,
      cost: buildingData.biaya_pembangunan || 0,
      waktuPembangunan: buildingData.waktu_pembangunan || 0,
      konsumsiListrik: buildingData.konsumsi_listrik,
      requirements: [] as any[],
      materialStocks: materialStocks,
      anggaran: Number(countryDetail?.anggaran) || 0,
      missingMaterials: [] as any[],
      onConfirm: handleConfirmBuild,
      onMaterialClick: (resourceKey: string, label: string) => {
        const { tab, buildingKey } = getTabForResource(resourceKey);
        onGotoProduction?.(tab, buildingKey || resourceKey);
      },
      loadingMetadata: false,
      isDisabled: false,
      countryDetail: countryDetail,
      selectedBuildingKey: selectedForBuild.key,
    };

    const findRequirementsForBuilding = (buildingKey: string, requirementsArray: any[]) => {
      const found = requirementsArray.find((r) => r.buildingKey === buildingKey);
      return found?.requirements || [];
    };

    const key = selectedForBuild.key;
    const currentBarak = Number(getNestedValue(countryDetail, "barak")) || 0;
    const ongoingBarak = (ongoingConstructions || []).filter((c: any) => c.buildingKey === "barak").length || 0;
    const storedInfantry = getArmadaUnitCount(countryDetail, "pasukan_infanteri", "darat");

    if (key === "barak") {
      const barakRequirements = findRequirementsForBuilding("barak", INFANTERI_REQUIREMENTS);
      const capBonusPct = getKapasitasBarakMiliterBonusPercent(countryDetail);
      const capPerUnit = Math.round(10000 * (1 + capBonusPct / 100));
      const maxCap = (currentBarak + ongoingBarak) * capPerUnit;
      return (
        <KonfirmasiInfrastrukturModal
          {...modalPropsBase}
          requirements={barakRequirements}
          missingMaterials={calculateMissingMaterials(barakRequirements, materialStocks)}
          capacityType="infanteri"
          currentCapacity={storedInfantry}
          maxCapacity={maxCap}
          currentBarakCount={currentBarak}
        />
      );
    }

    if (key === "hangar_tank") {
      const hangarRequirements = findRequirementsForBuilding("hangar_tank", HANGAR_REQUIREMENTS);
      return (
        <KonfirmasiInfrastrukturModal
          {...modalPropsBase}
          requirements={hangarRequirements}
          missingMaterials={calculateMissingMaterials(hangarRequirements, materialStocks)}
          capacityType="hangar_tank"
          currentTankCount={getArmadaUnitCount(countryDetail, "tank_tempur_utama", "darat")}
          currentApcCount={getArmadaUnitCount(countryDetail, "apc_ifv", "darat")}
          currentHangarCount={Number(getNestedValue(countryDetail, "hangar_tank"))}
        />
      );
    }

    if (key === "gudang_senjata") {
      const gudangRequirements = findRequirementsForBuilding("gudang_senjata", GUDANG_REQUIREMENTS);
      return (
        <KonfirmasiInfrastrukturModal
          {...modalPropsBase}
          requirements={gudangRequirements}
          missingMaterials={calculateMissingMaterials(gudangRequirements, materialStocks)}
          capacityType="gudang_senjata"
          currentArtileriCount={getArmadaUnitCount(countryDetail, "artileri_berat", "darat")}
          currentRoketCount={getArmadaUnitCount(countryDetail, "sistem_peluncur_roket", "darat")}
          currentPertahanUdaraCount={getArmadaUnitCount(countryDetail, "pertahanan_udara_mobile", "darat")}
          currentKendaraanTaktisCount={getArmadaUnitCount(countryDetail, "kendaraan_taktis", "darat")}
          currentGudangCount={Number(getNestedValue(countryDetail, "gudang_senjata"))}
        />
      );
    }

    if (key === "pangkalan_laut") {
      const lautRequirements = findRequirementsForBuilding("pangkalan_laut", LAUT_REQUIREMENTS);
      return (
        <KonfirmasiInfrastrukturModal
          {...modalPropsBase}
          requirements={lautRequirements}
          missingMaterials={calculateMissingMaterials(lautRequirements, materialStocks)}
          capacityType="pangkalan_laut"
          kapalIndukCount={getArmadaUnitCount(countryDetail, "kapal_induk", "laut")}
          kapalIndukNuklirCount={getArmadaUnitCount(countryDetail, "kapal_induk_nuklir", "laut")}
          kapalDestroyerCount={getArmadaUnitCount(countryDetail, "kapal_destroyer", "laut")}
          kapalKorvetCount={getArmadaUnitCount(countryDetail, "kapal_korvet", "laut")}
          kapalSelamNuklirCount={getArmadaUnitCount(countryDetail, "kapal_selam_nuklir", "laut")}
          kapalSelamRegulerCount={getArmadaUnitCount(countryDetail, "kapal_selam_regular", "laut")}
          kapalRanjauCount={getArmadaUnitCount(countryDetail, "kapal_ranjau", "laut")}
          kapalLogistikCount={getArmadaUnitCount(countryDetail, "kapal_logistik", "laut")}
          currentPangkalanLautCount={Number(getNestedValue(countryDetail, "pangkalan_laut"))}
        />
      );
    }

    if (key === "pangkalan_udara") {
      const udaraRequirements = findRequirementsForBuilding("pangkalan_udara", UDARA_REQUIREMENTS);
      return (
        <KonfirmasiInfrastrukturModal
          {...modalPropsBase}
          requirements={udaraRequirements}
          missingMaterials={calculateMissingMaterials(udaraRequirements, materialStocks)}
          capacityType="pangkalan_udara"
          jetTemturSilamanCount={getArmadaUnitCount(countryDetail, "jet_tempur_siluman", "udara")}
          jetTemturInterceptorCount={getArmadaUnitCount(countryDetail, "jet_tempur_interceptor", "udara")}
          pesawatPengebomCount={getArmadaUnitCount(countryDetail, "pesawat_pengebom", "udara")}
          helikopterSerangCount={getArmadaUnitCount(countryDetail, "helikopter_serang", "udara")}
          pesawatPengintaiCount={getArmadaUnitCount(countryDetail, "pesawat_pengintai", "udara")}
          droneIntaiUavCount={getArmadaUnitCount(countryDetail, "drone_intai_uav", "udara")}
          droneKamikazeCount={getArmadaUnitCount(countryDetail, "drone_kamikaze", "udara")}
          pesawatAngkutCount={getArmadaUnitCount(countryDetail, "pesawat_angkut", "udara")}
          currentPangkalanUdaraCount={Number(getNestedValue(countryDetail, "pangkalan_udara"))}
        />
      );
    }

    return null;
  };

  // 🟢 Render UI
  return (
    <div className="defense-infrastructure-content space-y-6">
      <BuildingCardGridRoot className="defense-card-grid four-column-building-grid">
        {Object.keys(infrastrukturData).map((key) => {
          const item = infrastrukturData[key];
          if (!item) return null;
          const value = getNestedValue(countryDetail, key);
          
          const buildingConstructions = ongoingConstructions.filter(
            (c: any) => c.buildingKey === key
          );
          const queueCount = buildingConstructions.length;
          const isBuilding = queueCount > 0;
          const lastEndDate = isBuilding ? buildingConstructions[buildingConstructions.length - 1].endDate : null;

          return (
            <BuildingCardRoot
              key={key}
              onClick={() => {
                setSelectedForBuild({ key, label: tr(`infrastructure.${key}.title`) });
                setIsConfirmBuildOpen(true);
              }}
              highlighted={highlightKey === key}
              className="defense-infrastructure-card fleet-infrastructure-building-card p-2 sm:p-2.5 min-h-[88px] sm:min-h-[96px] cursor-pointer"
            >
              {isBuilding && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-root-accent text-[9px] sm:text-[10px] font-bold px-2 py-0.5 border border-root-accent/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">
                  {formatBadgeDate(lastEndDate, language)}
                </div>
              )}
              
              <div className="building-card-header flex items-start justify-between mb-1.5 sm:mb-2">
                <p className="building-card-label text-[9px] sm:text-[10px] font-black uppercase text-root-subtle tracking-wider flex-1 pr-1.5 leading-snug">
                  {tr(`infrastructure.${key}.title`)}
                </p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleInfoClick(key);
                  }}
                  className="building-card-info-button flex-shrink-0 flex items-center justify-center rounded-full bg-root-surface border border-root-accent/30 text-root-subtle hover:text-root-accent hover:border-root-accent transition-colors cursor-pointer"
                  title={tr("menu.infoButton")}
                  aria-label={tr("menu.infoButton")}
                >
                  <Info />
                </button>
              </div>

              <div className="building-card-image-quantity-row flex flex-col items-center justify-center gap-1">
                <Image loading="eager" decoding="sync" unoptimized
                  src={getDefenseInfrastructureCardImage(key)!}
                  alt=""
                  width={88}
                  height={88}
                  className="building-card-image h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
                />
                <div className="building-card-quantity min-w-0 w-full flex flex-col items-center justify-center">
                  <div>
                    <div className="min-w-0 flex items-center justify-center gap-1 flex-wrap">
                      <span className="building-card-count text-xs sm:text-sm lg:text-base font-black text-root-text leading-tight break-words">{formatNumber(value, language)}</span>
                      {isBuilding && (
                        <span className="text-[10px] sm:text-xs font-bold text-root-accent leading-none">
                          +{queueCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </BuildingCardRoot>
          );
        })}
      </BuildingCardGridRoot>

      {/* Render modal konfirmasi jika dipilih */}
      {selectedForBuild && isConfirmBuildOpen && getModalProps()}

      {/* Render modal info jika dipilih */}
      {isInfoOpen && infoKey && (
        <InfoInfrastrukturModal
          isOpen={isInfoOpen}
          onClose={() => {
            if (isMobilePhone(viewportMode)) {
              window.dispatchEvent(new CustomEvent(MENU_INFO_MODAL_VISIBILITY_EVENT, {
                detail: { isOpen: false },
              }));
            }
            setIsInfoOpen(false);
            setInfoKey(null);
          }}
          selectedItem={{ ...infrastrukturData[infoKey], label: tr(`infrastructure.${infoKey}.title`), deskripsi: tr(`infrastructure.${infoKey}.description`) }}
          formatNumber={(value) => formatNumber(value, language)}
          getNestedValue={getNestedValue}
          countryDetail={countryDetail}
        />
      )}
    </div>
  );
}