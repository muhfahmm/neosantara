"use client";

import React, { useCallback, useMemo } from "react";
import {
  Zap,
  Gem,
  Factory,
  Wheat,
  Fish,
  ShoppingBag,
  Building2,
  GraduationCap,
  HeartPulse,
  Scale,
  Smile,
  Home,
  Shield,
  Swords,
  Ship,
  Plane,
  Warehouse,
  Search,
} from "lucide-react";
import { getInfraCapacityDetails } from "@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/infraCapacityHelper";
import { convertBarakToSoldiers } from "@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/1_barak_logic";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";


interface PembangunanSipilMiliterSectionProps {
  countryDetail: Record<string, any> | null;
  metadata: Record<string, any>;
  initialBuildingKey?: string;
  categoryOnly?: "mineral_energi" | "manufaktur";
}

// ----------------------------------------------------
// DEFINISI KATEGORI & KARTU PEMBANGUNAN SIPIL / PRODUKSI
// ----------------------------------------------------

interface CivilCardItem {
  key: string;
}

interface CivilCategory {
  id: string;
  icon: React.ElementType;
  badgeCount?: number;
  items: CivilCardItem[];
}

const CIVIL_CATEGORIES: CivilCategory[] = [
  {
    id: "kelistrikan_infra",
    icon: Zap,
    items: [
      { key: "pembangkit_listrik_tenaga_nuklir",},
      { key: "pembangkit_listrik_tenaga_air",},
      { key: "pembangkit_listrik_tenaga_surya",},
      { key: "pembangkit_listrik_tenaga_uap",},
      { key: "pembangkit_listrik_tenaga_gas",},
      { key: "pembangkit_listrik_tenaga_angin",},
      { key: "pembangkit_listrik_tenaga_panas_bumi",},
      { key: "pembangkit_listrik_tenaga_hidrogen",},
      { key: "pembangkit_listrik_tenaga_gelombang_laut",},
      { key: "pembangkit_listrik_tenaga_fusi_nuklir",},
    ],
  },
  {
    id: "mineral_energi",
    icon: Gem,
    items: [
      { key: "emas",},
      { key: "uranium",},
      { key: "batu_bara",},
      { key: "minyak_bumi",},
      { key: "gas_alam",},
      { key: "garam",},
      { key: "litium",},
      { key: "logam_tanah_jarang",},
      { key: "bijih_besi",},
    ],
  },
  {
    id: "manufaktur",
    icon: Factory,
    items: [
      { key: "pabrik_semikonduktor",},
      { key: "pabrik_mesin",},
      { key: "pabrik_besi",},
      { key: "semen_beton",},
      { key: "kayu",},
    ],
  },
  {
    id: "peternakan",
    icon: ShoppingBag,
    items: [
      { key: "ayam_unggas",},
      { key: "sapi_perah",},
      { key: "sapi_potong",},
      { key: "domba_kambing",},
    ],
  },
  {
    id: "agrikultur",
    icon: Wheat,
    items: [
      { key: "padi",},
      { key: "gandum",},
      { key: "jagung",},
      { key: "sayur",},
      { key: "umbi",},
      { key: "kedelai",},
      { key: "kelapa_sawit",},
      { key: "kopi",},
      { key: "teh",},
      { key: "kakao",},
      { key: "tebu",},
      { key: "karet",},
    ],
  },
  {
    id: "perikanan",
    icon: Fish,
    items: [
      { key: "ikan",},
      { key: "udang",},
      { key: "mutiara",},
    ],
  },
  {
    id: "olahan_pangan",
    icon: ShoppingBag,
    items: [
      { key: "beras",},
      { key: "gula",},
      { key: "roti",},
      { key: "mie_instan",},
      { key: "minyak_goreng",},
      { key: "susu",},
      { key: "pengolahan_daging",},
      { key: "air_mineral",},
    ],
  },
  {
    id: "infrastruktur",
    icon: Building2,
    badgeCount: 8,
    items: [
      { key: "jalur_sepeda",},
      { key: "jalan_raya",},
      { key: "terminal_bus",},
      { key: "stasiun_kereta_api",},
      { key: "kereta_bawah_tanah",},
      { key: "pelabuhan",},
      { key: "bandara",},
      { key: "helipad",},
    ],
  },
  {
    id: "pendidikan",
    icon: GraduationCap,
    badgeCount: 10,
    items: [
      { key: "prasekolah",},
      { key: "dasar",},
      { key: "menengah",},
      { key: "lanjutan",},
      { key: "universitas",},
      { key: "lembaga_pendidikan",},
      { key: "laboratorium",},
      { key: "observatorium",},
      { key: "pusat_penelitian",},
      { key: "pusat_pengembangan",},
    ],
  },
  {
    id: "kesehatan",
    icon: HeartPulse,
    badgeCount: 3,
    items: [
      { key: "rumah_sakit_besar",},
      { key: "rumah_sakit_kecil",},
      { key: "pusat_diagnostik",},
    ],
  },
  {
    id: "penegakan_hukum",
    icon: Scale,
    badgeCount: 5,
    items: [
      { key: "pusat_bantuan_hukum",},
      { key: "pengadilan",},
      { key: "kejaksaan",},
      { key: "pos_polisi",},
      { key: "akademi_polisi",},
    ],
  },
  {
    id: "olahraga_hiburan",
    icon: Smile,
    badgeCount: 10,
    items: [
      { key: "kolam_renang",},
      { key: "sirkuit_balap",},
      { key: "stadion",},
      { key: "stadion_internasional",},
      { key: "gym",},
      { key: "golf",},
      { key: "esports",},
      { key: "gokart",},
      { key: "bioskop",},
      { key: "teater",},
    ],
  },
  {
    id: "komersial",
    icon: ShoppingBag,
    badgeCount: 3,
    items: [
      { key: "mall",},
      { key: "hotel",},
      { key: "pusat_grosir_tekstil",},
    ],
  },
  {
    id: "perumahan",
    icon: Home,
    items: [
      { key: "rumah_subsidi",},
      { key: "apartemen",},
      { key: "mansion",},
    ],
  },
];

const PUBLIC_PLACE_CATEGORY_IDS = new Set([
  "infrastruktur",
  "pendidikan",
  "kesehatan",
  "penegakan_hukum",
  "olahraga_hiburan",
  "komersial",
]);

// ----------------------------------------------------
// DEFINISI KARTU MILITER: ARMADA AKTIF & INFRASTRUKTUR
// ----------------------------------------------------

interface MilitaryUnitItem {
  key: string;
  group: "darat" | "laut" | "udara";
  isInfantry?: boolean;
}

const MILITARY_UNITS: MilitaryUnitItem[] = [
  // Pasukan Darat
  { key: "barak", group: "darat", isInfantry: true,},
  { key: "tank_tempur_utama", group: "darat",},
  { key: "apc_ifv", group: "darat",},
  { key: "artileri_berat", group: "darat",},
  { key: "sistem_peluncur_roket", group: "darat",},
  { key: "pertahanan_udara_mobile", group: "darat",},
  { key: "kendaraan_taktis", group: "darat",},

  // Armada Laut
  { key: "kapal_induk", group: "laut",},
  { key: "kapal_induk_nuklir", group: "laut",},
  { key: "kapal_destroyer", group: "laut",},
  { key: "kapal_korvet", group: "laut",},
  { key: "kapal_selam_nuklir", group: "laut",},
  { key: "kapal_selam_regular", group: "laut",},
  { key: "kapal_ranjau", group: "laut",},
  { key: "kapal_logistik", group: "laut",},

  // Armada Udara
  { key: "jet_tempur_siluman", group: "udara",},
  { key: "jet_tempur_interceptor", group: "udara",},
  { key: "pesawat_pengebom", group: "udara",},
  { key: "helikopter_serang", group: "udara",},
  { key: "pesawat_pengintai", group: "udara",},
  { key: "drone_intai_uav", group: "udara",},
  { key: "drone_kamikaze", group: "udara",},
  { key: "pesawat_angkut", group: "udara",},
];

interface MilitaryInfraItem {
  key: string;
}

const MILITARY_INFRASTRUCTURES: MilitaryInfraItem[] = [
  { key: "barak",},
  { key: "gudang_senjata",},
  { key: "hangar_tank",},
  { key: "pangkalan_udara",},
  { key: "pangkalan_laut",},
];

const formatNumber = (val: unknown, locale: string): string => {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? num.toLocaleString(locale, { maximumFractionDigits: 2 }) : "0";
};

const formatCompletionDate = (value: unknown, locale: string): string => {
  if (typeof value !== "string" || !value) return "";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
};

const DISPLAYED_BUILDING_KEYS = Array.from(new Set([
  ...CIVIL_CATEGORIES.flatMap(category => category.items.map(item => item.key)),
  ...MILITARY_UNITS.map(unit => unit.key),
  ...MILITARY_INFRASTRUCTURES.map(infra => infra.key),
]));

function areDisplayedBuildingPropsEqual(
  previous: PembangunanSipilMiliterSectionProps,
  next: PembangunanSipilMiliterSectionProps,
): boolean {
  if (
    previous.initialBuildingKey !== next.initialBuildingKey ||
    previous.categoryOnly !== next.categoryOnly
  ) {
    return false;
  }

  const previousDetail = previous.countryDetail;
  const nextDetail = next.countryDetail;
  if (previousDetail === nextDetail) return true;
  if (!previousDetail || !nextDetail) return false;

  for (const key of DISPLAYED_BUILDING_KEYS) {
    if (
      !Object.is(previousDetail[key], nextDetail[key]) ||
      !Object.is(previousDetail.pertahanan?.[key], nextDetail.pertahanan?.[key]) ||
      !Object.is(previousDetail.armada?.[key], nextDetail.armada?.[key])
    ) {
      return false;
    }
  }

  for (const unit of MILITARY_UNITS) {
    if (
      !Object.is(previousDetail.armada?.[unit.group]?.[unit.key], nextDetail.armada?.[unit.group]?.[unit.key]) ||
      !Object.is(previousDetail[unit.group]?.[unit.key], nextDetail[unit.group]?.[unit.key])
    ) {
      return false;
    }
  }

  return previousDetail.ai_civilian_construction_queue === nextDetail.ai_civilian_construction_queue &&
    previousDetail.ai_military_infra_queue === nextDetail.ai_military_infra_queue &&
    previousDetail.ai_military_unit_queue === nextDetail.ai_military_unit_queue &&
    previousDetail.completed_research === nextDetail.completed_research &&
    previousDetail.research_levels?.kapal_stealth === nextDetail.research_levels?.kapal_stealth;
}

function PembangunanSipilMiliterSectionView({
  countryDetail,
  initialBuildingKey,
  categoryOnly,
}: PembangunanSipilMiliterSectionProps) {
  const { t, language } = useLanguage();
  const formatLocalizedNumber = (val: unknown) => formatNumber(val, language);
  const formatLocalizedDate = (val: unknown) => formatCompletionDate(val, language);
  const catalogKey = "detail_negara_ai.building.pembangunanSipilMiliter.catalog";
  const getCivilItemLabel = (key: string) => t(`${catalogKey}.civilItems.${key}.label`);
  const getMilitaryUnitLabel = (key: string) => t(`${catalogKey}.militaryUnits.${key}.label`);
  const initialCivilCategory = CIVIL_CATEGORIES.find((category) =>
    category.items.some((item) => item.key === initialBuildingKey),
  );
  const initialMilitaryItem = [...MILITARY_UNITS, ...MILITARY_INFRASTRUCTURES].find(
    (item) => item.key === initialBuildingKey,
  );
  const [subTab, setSubTab] = React.useState<"sipil" | "militer">(
    categoryOnly || initialCivilCategory ? "sipil" : initialMilitaryItem ? "militer" : "sipil",
  );
  const [activeCivilCategory, setActiveCivilCategory] = React.useState<string>(
    categoryOnly || initialCivilCategory?.id || "kelistrikan_infra",
  );
  const [searchQuery, setSearchQuery] = React.useState<string>("");

  const pendingCivilianByBuilding = useMemo(() => {
    const grouped = new Map<string, Array<{
      buildingKey: string;
      jumlah: number;
      completionDate?: string;
      daysRemaining?: number;
    }>>();
    const constructions = countryDetail?.ai_civilian_construction_queue;
    if (Array.isArray(constructions)) {
      for (const entry of constructions as Array<{
        buildingKey: string;
        jumlah: number;
        completionDate?: string;
        daysRemaining?: number;
      }>) {
        const entries = grouped.get(entry.buildingKey) ?? [];
        entries.push(entry);
        grouped.set(entry.buildingKey, entries);
      }
    }
    return grouped;
  }, [countryDetail?.ai_civilian_construction_queue]);
  const pendingMilitaryInfraByKey = useMemo(() => {
    const grouped = new Map<string, Array<{
      infraKey: string;
      jumlah: number;
      completionDate?: string;
      daysRemaining?: number;
    }>>();
    const constructions = countryDetail?.ai_military_infra_queue;
    if (Array.isArray(constructions)) {
      for (const entry of constructions as Array<{
        infraKey: string;
        jumlah: number;
        completionDate?: string;
        daysRemaining?: number;
      }>) {
        const entries = grouped.get(entry.infraKey) ?? [];
        entries.push(entry);
        grouped.set(entry.infraKey, entries);
      }
    }
    return grouped;
  }, [countryDetail?.ai_military_infra_queue]);
  const pendingMilitaryUnitsByKey = useMemo(() => {
    const grouped = new Map<string, Array<{
      unitKey: string;
      jumlah: number;
      completionDate?: string;
      daysRemaining?: number;
    }>>();
    const constructions = countryDetail?.ai_military_unit_queue;
    if (Array.isArray(constructions)) {
      for (const entry of constructions as Array<{
        unitKey: string;
        jumlah: number;
        completionDate?: string;
        daysRemaining?: number;
      }>) {
        const entries = grouped.get(entry.unitKey) ?? [];
        entries.push(entry);
        grouped.set(entry.unitKey, entries);
      }
    }
    return grouped;
  }, [countryDetail?.ai_military_unit_queue]);

  const getBuildingValue = useCallback((key: string): number => {
    if (!countryDetail) return 0;
    if (countryDetail[key] !== undefined && countryDetail[key] !== null) {
      const v = Number(countryDetail[key]);
      if (!Number.isNaN(v)) return v;
    }
    if (countryDetail.pertahanan?.[key] !== undefined && countryDetail.pertahanan?.[key] !== null) {
      const v = Number(countryDetail.pertahanan[key]);
      if (!Number.isNaN(v)) return v;
    }
    if (countryDetail.armada?.[key] !== undefined && countryDetail.armada?.[key] !== null) {
      const v = Number(countryDetail.armada[key]);
      if (!Number.isNaN(v)) return v;
    }
    return 0;
  }, [countryDetail]);

  const getMilitaryUnitValue = useCallback((key: string, group: "darat" | "laut" | "udara"): number => {
    if (!countryDetail) return 0;
    const values = [
      countryDetail.armada?.[group]?.[key],
      countryDetail[key],
      countryDetail.pertahanan?.[key],
      countryDetail.armada?.[key],
      countryDetail[group]?.[key],
    ];
    const counts = values.map(Number).filter((v) => Number.isFinite(v) && v >= 0);
    return counts.find((v) => v > 0) ?? counts[0] ?? 0;
  }, [countryDetail]);

  const categoryStats = useMemo(() => {
    const stats: Record<string, number> = {};
    CIVIL_CATEGORIES.forEach((cat) => {
      stats[cat.id] = cat.items.reduce((sum, it) => sum + getBuildingValue(it.key), 0);
    });
    return stats;
  }, [getBuildingValue]);

  const infantryData = useMemo(() => {
    const currentBarak = getBuildingValue("barak");
    const infantryCount = getMilitaryUnitValue("pasukan_infanteri", "darat");
    const capDetail = getInfraCapacityDetails("barak", countryDetail);
    const maxCapacity = capDetail?.totalCapacity ?? convertBarakToSoldiers(currentBarak);
    return {
      count: infantryCount,
      capacity: maxCapacity,
      barak: currentBarak,
    };
  }, [countryDetail, getBuildingValue, getMilitaryUnitValue]);

  const activeCategoryObj = useMemo(
    () => CIVIL_CATEGORIES.find((c) => c.id === activeCivilCategory) || CIVIL_CATEGORIES[0],
    [activeCivilCategory]
  );
  const CategoryIcon = activeCategoryObj.icon;

  const filteredCivilItems = useMemo(() => {
    if (!searchQuery.trim()) return activeCategoryObj.items;
    const q = searchQuery.toLowerCase();
    return activeCategoryObj.items.filter((item) => getCivilItemLabel(item.key).toLowerCase().includes(q));
  }, [activeCategoryObj, searchQuery, t]);

  const filteredMilitaryUnits = useMemo(() => {
    if (!searchQuery.trim()) return MILITARY_UNITS;
    const q = searchQuery.toLowerCase();
    return MILITARY_UNITS.filter((item) => getMilitaryUnitLabel(item.key).toLowerCase().includes(q));
  }, [searchQuery, t]);

  const filteredMilitaryInfra = useMemo(() => {
    if (!searchQuery.trim()) return MILITARY_INFRASTRUCTURES;
    const q = searchQuery.toLowerCase();
    return MILITARY_INFRASTRUCTURES.filter((item) =>
      t(`${catalogKey}.militaryInfrastructures.${item.key}.label`).toLowerCase().includes(q)
    );
  }, [searchQuery, t]);

  return (
    <div className="flex flex-col h-full w-full bg-root-surface text-root-text rounded-2xl overflow-hidden border border-root-accent/20 shadow-sm">
      {/* HEADER SUB SWITCHER */}
      <div className="bg-root-canvas border-b border-root-accent/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {!categoryOnly && <div className="flex items-center gap-1.5 bg-root-surface p-1 rounded-xl border border-root-accent/30">
          <button
            onClick={() => {
              setSubTab("sipil");
              setSearchQuery("");
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
              subTab === "sipil"
                ? "bg-root-accent text-root-canvas shadow-md shadow-root-accent/20"
                : "text-root-subtle hover:text-root-accent"
            }`}
          >
            <Factory className="w-3.5 h-3.5" />
            <span>{t("detail_negara_ai.building.pembangunanSipilMiliter.tabCivil")}</span>
          </button>
          <button
            onClick={() => {
              setSubTab("militer");
              setSearchQuery("");
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
              subTab === "militer"
                ? "bg-root-accent text-root-canvas shadow-md shadow-root-accent/20"
                : "text-root-subtle hover:text-root-accent"
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{t("detail_negara_ai.building.pembangunanSipilMiliter.tabMilitary")}</span>
          </button>
        </div>}

        <div className="relative min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-root-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("detail_negara_ai.building.pembangunanSipilMiliter.searchPlaceholder")}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-root-surface border border-root-accent/30 text-xs text-root-text placeholder:text-root-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] focus:border-root-accent"
          />
        </div>
      </div>

      {/* CONTENT */}
      <div className="flex-1 flex min-h-[480px] relative">
        {subTab === "sipil" && (
          <>
            {/* Sidebar Kategori */}
            {!categoryOnly && <div className="w-48 sm:w-56 border-r border-root-accent/20 bg-root-canvas p-2.5 flex flex-col gap-1 overflow-y-auto no-scrollbar shrink-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-root-subtle px-2 py-1 mb-1">
                {t("detail_negara_ai.building.pembangunanSipilMiliter.categoryTitle")}
              </p>
              {CIVIL_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isActive = activeCivilCategory === cat.id;
                const totalCount = categoryStats[cat.id] ?? 0;
                const showCounts = !PUBLIC_PLACE_CATEGORY_IDS.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      setActiveCivilCategory(cat.id);
                      setSearchQuery("");
                    }}
                    className={`flex items-center justify-between w-full px-2.5 py-2 rounded-xl text-left border transition-all cursor-pointer group ${
                      isActive
                        ? "bg-root-accent text-root-canvas border-root-accent font-black shadow-md shadow-root-accent/20"
                        : "bg-root-surface/60 border-root-accent/15 text-root-text hover:border-root-accent/50 hover:bg-root-accent/10 hover:text-root-accent"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-root-canvas" : "text-root-accent group-hover:scale-110"
                        } transition-transform`}
                      />
                      <span className="text-[11px] font-bold uppercase tracking-wider truncate">
                        {t(`${catalogKey}.civilCategories.${cat.id}.title`)}
                      </span>
                    </div>

                    {showCounts && (
                      <div className="flex items-center gap-1 shrink-0 ml-1">
                        {cat.badgeCount !== undefined && (
                          <span
                            className={`text-[9px] font-black px-1.5 py-0.2 rounded ${
                              isActive ? "bg-root-canvas/30 text-root-canvas" : "bg-root-canvas text-amber-400 border border-amber-400/30"
                            }`}
                          >
                            {cat.badgeCount}
                          </span>
                        )}
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                            isActive ? "bg-root-canvas text-root-accent" : "bg-root-canvas text-root-subtle"
                          }`}
                        >
                          {formatLocalizedNumber(totalCount)}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>}

            {/* Grid Kartu Sipil */}
            <div className="flex-1 flex flex-col min-w-0 bg-root-surface overflow-y-auto p-4 custom-scrollbar">
              <div className="mb-3">
                <h4 className="text-sm font-black uppercase tracking-wider text-root-accent flex items-center gap-2">
                  <CategoryIcon className="w-4 h-4 text-root-accent" />
                  {t(`${catalogKey}.civilCategories.${activeCategoryObj.id}.title`)}
                </h4>
                <p className="text-[10px] text-root-subtle font-semibold">
                  {t(`${catalogKey}.civilCategories.${activeCategoryObj.id}.description`)}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredCivilItems.map((item) => {
                  const count = getBuildingValue(item.key);
                  const isZero = count === 0;
                  const pending = pendingCivilianByBuilding.get(item.key) ?? [];
                  const pendingCount = pending.reduce((total, entry) => total + (Number(entry.jumlah) || 0), 0);
                  const unitSuffixKey = `${catalogKey}.civilItems.${item.key}.unitSuffix`;
                  const unitSuffix = t(unitSuffixKey);
                  const defaultUnitKey = `${catalogKey}.civilItems.${item.key}.defaultUnit`;
                  const defaultUnit = t(defaultUnitKey);
                  const completionDate = pending
                    .map((entry) => entry.completionDate)
                    .filter((date): date is string => Boolean(date))
                    .sort()
                    .at(-1);
                  const remainingDays = pending.length > 0
                    ? Math.min(...pending.map((entry) => Math.max(0, Number(entry.daysRemaining) || 0)))
                    : 0;
                  return (
                    <div
                      key={item.key}
                      className="relative overflow-visible bg-root-canvas border border-root-accent/20 rounded-2xl p-3 flex flex-col justify-between hover:border-root-accent/50 transition-all shadow-sm min-h-[95px]"
                    >
                      {pendingCount > 0 && completionDate && (
                        <div className="absolute -top-3 left-2 z-10 bg-root-canvas text-amber-300 text-[9px] font-bold px-2 py-0.5 border border-amber-400/40 rounded whitespace-nowrap">
                          {t("detail_negara_ai.building.pembangunanSipilMiliter.underConstruction", { date: formatLocalizedDate(completionDate) })}
                          {remainingDays > 0 ? t("detail_negara_ai.building.pembangunanSipilMiliter.underConstructionDays", { days: remainingDays }) : ""}
                        </div>
                      )}
                      <p className="text-[10px] font-black uppercase tracking-wider text-[#8AB0A8] leading-tight line-clamp-2">
                        {getCivilItemLabel(item.key)}
                      </p>
                      <div className="mt-2">
                        <div className="flex items-baseline gap-1">
                          <span
                            className={`text-lg font-black tracking-tight leading-none ${
                              isZero ? "text-root-subtle" : "text-root-text"
                            }`}
                          >
                            {formatLocalizedNumber(count)}
                          </span>
                          <span className="text-[9px] font-bold text-root-subtle uppercase">
                            {unitSuffix === unitSuffixKey ? t(`${catalogKey}.unit`) : unitSuffix}
                          </span>
                        </div>
                        {pendingCount > 0 && (
                          <p className="text-[9px] font-bold text-amber-300 mt-1">
                            {t("detail_negara_ai.building.pembangunanSipilMiliter.inConstructionCount", { count: formatLocalizedNumber(pendingCount) })}
                          </p>
                        )}
                        {defaultUnit !== defaultUnitKey && (
                          <p className="text-[8px] text-root-subtle font-semibold mt-0.5 truncate">
                            {defaultUnit}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {subTab === "militer" && (
          <div className="flex-1 flex flex-col min-w-0 bg-root-surface overflow-y-auto p-4 custom-scrollbar space-y-5">
            {/* Unit Armada */}
            <div>
              <div className="flex items-center gap-2 mb-2.5 border-b border-root-accent/15 pb-1.5">
                <Swords className="w-3.5 h-3.5 text-root-accent" />
                <h5 className="text-xs font-black uppercase tracking-wider text-root-accent">
                  {t("detail_negara_ai.building.pembangunanSipilMiliter.activeFleetUnits", { count: filteredMilitaryUnits.length })}
                </h5>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {filteredMilitaryUnits.map((unit) => {
                  let displayText = "";
                  let subText = t(`${catalogKey}.militaryUnits.${unit.key}.unitLabel`);
                  let isHighlighted = false;

                  if (unit.isInfantry) {
                    displayText = `${formatLocalizedNumber(infantryData.count)} / ${formatLocalizedNumber(infantryData.capacity)}`;
                    subText = t("detail_negara_ai.building.pembangunanSipilMiliter.infantryCapacity");
                    isHighlighted = true;
                  } else {
                    const count = getMilitaryUnitValue(unit.key, unit.group);
                    displayText = formatLocalizedNumber(count);
                  }

                  const GroupIcon =
                    unit.group === "darat" ? Swords : unit.group === "laut" ? Ship : Plane;
                  const pending = pendingMilitaryUnitsByKey.get(unit.key) ?? [];
                  const pendingCount = pending.reduce((total, entry) => total + (Number(entry.jumlah) || 0), 0);
                  const completionDate = pending
                    .map((entry) => entry.completionDate)
                    .filter((date): date is string => Boolean(date))
                    .sort()
                    .at(-1);
                  const remainingDays = pending.length > 0
                    ? Math.min(...pending.map((entry) => Math.max(0, Number(entry.daysRemaining) || 0)))
                    : 0;

                  return (
                    <div
                      key={unit.key}
                      className={`relative overflow-visible bg-root-canvas border rounded-2xl p-3 flex flex-col justify-between transition-all shadow-sm min-h-[95px] ${
                        isHighlighted
                          ? "border-root-accent/40 bg-root-canvas/90 hover:border-root-accent"
                          : "border-root-accent/20 hover:border-root-accent/50"
                      }`}
                    >
                      {pendingCount > 0 && completionDate && (
                        <div className="absolute -top-3 left-2 z-10 bg-root-canvas text-amber-300 text-[9px] font-bold px-2 py-0.5 border border-amber-400/40 rounded whitespace-nowrap">
                          {t("detail_negara_ai.building.pembangunanSipilMiliter.inProduction", { date: formatLocalizedDate(completionDate) })}
                          {remainingDays > 0 ? t("detail_negara_ai.building.pembangunanSipilMiliter.underConstructionDays", { days: remainingDays }) : ""}
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-1 mb-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-[#8AB0A8] leading-tight line-clamp-2">
                          {getMilitaryUnitLabel(unit.key)}
                        </p>
                        <span className="p-1 rounded-md bg-root-surface text-root-accent/70 shrink-0">
                          <GroupIcon className="w-2.5 h-2.5" />
                        </span>
                      </div>

                      <div className="mt-auto">
                        <span
                          className={`font-black tracking-tight leading-none ${
                            unit.isInfantry ? "text-sm text-root-accent" : "text-lg text-root-text"
                          }`}
                        >
                          {displayText}
                        </span>
                        <p className="text-[9px] font-bold text-root-subtle mt-0.5 uppercase tracking-wider">
                          {subText}
                        </p>
                        {pendingCount > 0 && (
                          <p className="text-[9px] font-bold text-amber-300 mt-1">
                            {t("detail_negara_ai.building.pembangunanSipilMiliter.inProductionCount", { count: formatLocalizedNumber(pendingCount) })}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Infrastruktur Militer */}
            <div>
              <div className="flex items-center gap-2 mb-2.5 border-b border-root-accent/15 pb-1.5">
                <Warehouse className="w-3.5 h-3.5 text-amber-400" />
                <h5 className="text-xs font-black uppercase tracking-wider text-root-accent">
                  {t("detail_negara_ai.building.pembangunanSipilMiliter.militaryInfraBases", { count: filteredMilitaryInfra.length })}
                </h5>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {filteredMilitaryInfra.map((infra) => {
                  const count = getBuildingValue(infra.key);
                  const isZero = count === 0;
                  const pending = pendingMilitaryInfraByKey.get(infra.key) ?? [];
                  const pendingCount = pending.reduce((total, entry) => total + (Number(entry.jumlah) || 0), 0);
                  const completionDate = pending
                    .map((entry) => entry.completionDate)
                    .filter((date): date is string => Boolean(date))
                    .sort()
                    .at(-1);
                  const remainingDays = pending.length > 0
                    ? Math.min(...pending.map((entry) => Math.max(0, Number(entry.daysRemaining) || 0)))
                    : 0;
                  const infraLabel = t(`${catalogKey}.militaryInfrastructures.${infra.key}.label`);
                  const supportedUnitsLabel = t(`${catalogKey}.militaryInfrastructures.${infra.key}.supportedUnitsLabel`);
                  return (
                    <div
                      key={infra.key}
                      className="relative overflow-visible bg-root-canvas border border-root-accent/25 rounded-2xl p-3 flex flex-col justify-between hover:border-root-accent transition-all shadow-sm min-h-[95px]"
                    >
                      {pendingCount > 0 && completionDate && (
                        <div className="absolute -top-3 left-2 z-10 bg-root-canvas text-amber-300 text-[9px] font-bold px-2 py-0.5 border border-amber-400/40 rounded whitespace-nowrap">
                          {t("detail_negara_ai.building.pembangunanSipilMiliter.underConstruction", { date: formatLocalizedDate(completionDate) })}
                          {remainingDays > 0 ? t("detail_negara_ai.building.pembangunanSipilMiliter.underConstructionDays", { days: remainingDays }) : ""}
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <p className="text-[10px] font-black uppercase tracking-wider text-[#8AB0A8] leading-tight line-clamp-2">
                          {infraLabel}
                        </p>
                        <span className="p-1 rounded-md bg-root-surface text-amber-400 shrink-0">
                          <Warehouse className="w-2.5 h-2.5" />
                        </span>
                      </div>

                      <div className="mt-auto">
                        <div className="flex items-baseline gap-1">
                          <span
                            className={`text-lg font-black tracking-tight leading-none ${
                              isZero ? "text-root-subtle" : "text-root-accent"
                            }`}
                          >
                            {formatLocalizedNumber(count)}
                          </span>
                          <span className="text-[9px] font-bold text-root-subtle uppercase">
                            {t("detail_negara_ai.building.pembangunanSipilMiliter.basesSuffix")}
                          </span>
                        </div>
                        {pendingCount > 0 && (
                          <p className="text-[9px] font-bold text-amber-300 mt-1">
                            {t("detail_negara_ai.building.pembangunanSipilMiliter.inConstructionCount", { count: formatLocalizedNumber(pendingCount) })}
                          </p>
                        )}
                        <p className="text-[8px] font-semibold text-root-subtle mt-0.5 leading-tight truncate">
                          {supportedUnitsLabel}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default React.memo(PembangunanSipilMiliterSectionView, areDisplayedBuildingPropsEqual);