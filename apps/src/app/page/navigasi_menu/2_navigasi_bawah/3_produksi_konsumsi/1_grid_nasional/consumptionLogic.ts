import { getKelistrikanFuelRequirements } from "../../5_pembangunan/1_produksi/construction_support/1_produksi/1_kelistrikan/fuelLogic";
import { getProductionBonusMultiplier } from "../../../../bonus_logic";
import { getTravelOilConsumptionThisMonth } from "../fuelLogic/travelFuelLogic";

export const ELECTRICITY_PLANT_KEYS = [
  "pembangkit_listrik_tenaga_nuklir",
  "pembangkit_listrik_tenaga_air",
  "pembangkit_listrik_tenaga_surya",
  "pembangkit_listrik_tenaga_uap",
  "pembangkit_listrik_tenaga_gas",
  "pembangkit_listrik_tenaga_angin",
  "pembangkit_listrik_tenaga_panas_bumi",
  "pembangkit_listrik_tenaga_hidrogen",
  "pembangkit_listrik_tenaga_gelombang_laut",
  "pembangkit_listrik_tenaga_fusi_nuklir",
] as const;

export type ElectricityPlantKey = (typeof ELECTRICITY_PLANT_KEYS)[number];

export interface ElectricityPlantProduction {
  theoretical: number;
  actual: number;
  fuelShortage: boolean;
  bonusMultiplier: number;
}

export interface ElectricityProductionCalculation {
  perPlant: Record<ElectricityPlantKey, ElectricityPlantProduction>;
  theoreticalTotal: number;
  actualTotal: number;
  bonusMultiplier: Record<ElectricityPlantKey, number>;
  productionAdjustmentMW: number;
}

function findElectricityMetadata(
  metadata: Record<string, unknown>,
  key: ElectricityPlantKey,
): Record<string, unknown> | undefined {
  const exactMatch = metadata[key];
  if (exactMatch && typeof exactMatch === "object" && !Array.isArray(exactMatch)) {
    return exactMatch as Record<string, unknown>;
  }

  for (const [metadataKey, value] of Object.entries(metadata)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    if (
      metadataKey === key ||
      entry.dataKey === key ||
      metadataKey.endsWith(`_${key}`)
    ) return entry;
  }
  return undefined;
}

export function calculateActualElectricityProduction(
  countryDetail: Record<string, unknown> | null | undefined,
  metadata: Record<string, unknown> | null = {},
): ElectricityProductionCalculation {
  const perPlant = {} as Record<ElectricityPlantKey, ElectricityPlantProduction>;
  const bonusMultiplier = {} as Record<ElectricityPlantKey, number>;
  let theoreticalTotal = 0;
  let actualTotal = 0;

  for (const key of ELECTRICITY_PLANT_KEYS) {
    const count = Math.max(0, Number(countryDetail?.[key]) || 0);
    const plantMetadata = findElectricityMetadata(metadata ?? {}, key);
    const unitProduction = Math.max(0, Number(plantMetadata?.produksi) || 0);
    const multiplier = countryDetail ? getProductionBonusMultiplier(countryDetail, key) : 1;
    const theoretical = count * unitProduction * multiplier;
    const fuelRequirements = getKelistrikanFuelRequirements(key);
    const fuelShortage = count > 0 && fuelRequirements.some(requirement => {
      const stock = Number(countryDetail?.[`inventory_${requirement.resourceKey}`]) || 0;
      return stock < requirement.amount * count;
    });
    const actual = fuelShortage ? 0 : theoretical;

    perPlant[key] = { theoretical, actual, fuelShortage, bonusMultiplier: multiplier };
    bonusMultiplier[key] = multiplier;
    theoreticalTotal += theoretical;
    actualTotal += actual;
  }

  const productionAdjustmentMW = Number(countryDetail?.produksi_penyeimbang) || 0;
  return {
    perPlant,
    theoreticalTotal: theoreticalTotal + productionAdjustmentMW,
    actualTotal: actualTotal + productionAdjustmentMW,
    bonusMultiplier,
    productionAdjustmentMW,
  };
}

export function formatElectricityMW(value: number, locale: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: 2 });
}

export function logElectricityProductionCalculation(
  calculation: ElectricityProductionCalculation,
  caller: string,
): void {
  if (
    process.env.NODE_ENV !== "production" &&
    typeof window !== "undefined" &&
    window.innerWidth > 1024 &&
    !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) &&
    !window.location.origin.includes("tauri.localhost")
  ) {
    console.debug("[ElectricityProduction]", { caller, ...calculation });
  }
}

export function findMeta(metadata: Record<string, any> | undefined, key: string) {
  if (!metadata) return undefined;
  if (metadata[key]) return metadata[key];
  for (const k of Object.keys(metadata)) {
    const entry = metadata[k];
    if (!entry) continue;
    if (entry.dataKey === key) return entry;
    if (k.endsWith(`_${key}`) || k === `1_${key}`) return entry;
  }
  return undefined;
}

export function getCountryConsumptionBreakdown(
  countryData: any,
  metadata: Record<string, any> = {},
  currentDate: Date | string = new Date(),
) {
  if (!countryData) {
    return {
      totalProductionMW: 0,
      hunianBreakdown: [],
      tempatUmumBreakdown: [],
      pertahananBreakdown: [],
      produksiBreakdown: [],
      totalHunianConsumption: 0,
      totalTempatUmumConsumption: 0,
      totalPertahananConsumption: 0,
      totalProduksiConsumption: 0,
      totalAllBreakdownConsumption: 0,
      travelOilConsumptionThisMonth: 0,
      balanceMW: 0,
    };
  }

  const electricityProduction = calculateActualElectricityProduction(countryData, metadata);
  logElectricityProductionCalculation(electricityProduction, "consumption-breakdown");
  const totalProductionMW = electricityProduction.actualTotal;

  // 1. Sektor Hunian
  const hunianKeys = [
    { key: "rumah_subsidi", defaultRate: 0.0009 },
    { key: "apartemen", defaultRate: 0.0022 },
    { key: "mansion", defaultRate: 0.0055 },
  ];

  const hunianBreakdown = hunianKeys.map((item) => {
    const count = Number(countryData?.[item.key]) || 0;
    const bMeta = findMeta(metadata, item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || item.defaultRate;
    const total = count * rate;
    return {
      key: item.key,
      sector: "housing",
      count,
      rate,
      total,
    };
  });
  const totalHunianConsumption = hunianBreakdown.reduce((sum, h) => sum + h.total, 0);

  // 2. Sektor Tempat Umum — key disesuaikan dengan dataKey di metadata JSON dan kolom DB
  const tempatUmumKeys = [
    // Infrastruktur metadata
    { key: "jalur_sepeda", sector: "infrastructure" },
    { key: "jalan_raya", sector: "infrastructure" },
    { key: "terminal_bus", sector: "infrastructure" },
    { key: "stasiun_kereta_api", sector: "infrastructure" },
    { key: "kereta_bawah_tanah", sector: "infrastructure" },
    { key: "pelabuhan", sector: "infrastructure" },
    { key: "bandara", sector: "infrastructure" },
    { key: "helipad", sector: "infrastructure" },
    // Pendidikan metadata
    { key: "prasekolah", sector: "education" },
    { key: "dasar", sector: "education" },
    { key: "menengah", sector: "education" },
    { key: "lanjutan", sector: "education" },
    { key: "universitas", sector: "education" },
    { key: "lembaga_pendidikan", sector: "education" },
    { key: "laboratorium", sector: "education" },
    { key: "observatorium", sector: "education" },
    { key: "pusat_penelitian", sector: "education" },
    { key: "pusat_pengembangan", sector: "education" },
    // Kesehatan metadata
    { key: "rumah_sakit_besar", sector: "health" },
    { key: "rumah_sakit_kecil", sector: "health" },
    { key: "pusat_diagnostik", sector: "health" },
    // Hukum metadata
    { key: "kejaksaan_court", sector: "lawSecurity" },
    { key: "legal_aid", sector: "lawSecurity" },
    { key: "pusat_bantuan_hukum", sector: "lawSecurity" },
    { key: "pengadilan", sector: "lawSecurity" },
    { key: "kejaksaan", sector: "lawSecurity" },
    { key: "pos_polisi", sector: "lawSecurity" },
    { key: "armada_mobil_polisi", sector: "lawSecurity" },
    { key: "akademi_polisi", sector: "lawSecurity" },
    // Olahraga metadata
    { key: "kolam_renang", sector: "sportsEntertainment" },
    { key: "sirkuit_balap", sector: "sportsEntertainment" },
    { key: "stadium_int", sector: "sportsEntertainment" },
    { key: "gym_center", sector: "sportsEntertainment" },
    { key: "lapangan_golf", sector: "sportsEntertainment" },
    { key: "esports_arena", sector: "sportsEntertainment" },
    { key: "gokart_circuit", sector: "sportsEntertainment" },
    // Komersial metadata
    { key: "pusat_belanja", sector: "commercial" },
    { key: "hotel", sector: "commercial" },
    { key: "pusat_grosir_tekstil", sector: "commercial" },
    // Hiburan metadata
    { key: "bioskop", sector: "entertainment" },
    { key: "gedung_teater", sector: "entertainment" },
  ];

  const tempatUmumBreakdown = tempatUmumKeys.map((item) => {
    const count = Number(countryData?.[item.key]) || 0;
    const bMeta = findMeta(metadata, item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || 0;
    const total = count * rate;
    return {
      key: item.key,
      sector: item.sector,
      count,
      rate,
      total,
    };
  }).filter((item) => item.count > 0 || item.rate > 0);
  const totalTempatUmumConsumption = tempatUmumBreakdown.reduce((sum, t) => sum + t.total, 0);

  // 3. Sektor Pertahanan & Keamanan
  const pertahananKeys = [
    { key: "barak", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "gudang_senjata", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "hangar_tank", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "pangkalan_udara", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "pangkalan_laut", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "markas_komando", defaultRate: 0.5, sector: "militaryDefense" },
    { key: "pos_perbatasan", defaultRate: 0.2, sector: "militaryDefense" },
    { key: "sistem_radar", defaultRate: 0.8, sector: "militaryDefense" },
    // Kepolisian
    { key: "kantor_polisi", defaultRate: 0.5, sector: "police" },
    { key: "pos_polisi", defaultRate: 0.1, sector: "police" },
    { key: "markas_besar_polri", defaultRate: 1, sector: "police" },
    { key: "akademi_kepolisian", defaultRate: 0.8, sector: "police" },
    { key: "pusat_forensik", defaultRate: 0.5, sector: "police" },
    { key: "network_cctv", defaultRate: 0.1, sector: "police" },
  ];

  const pertahananBreakdown = pertahananKeys.map((item) => {
    let count = Number(countryData?.[item.key]) || 0;
    if (count <= 0 && countryData?.pertahanan?.[item.key] !== undefined) {
      count = Number(countryData.pertahanan[item.key]) || 0;
    }
    if (count <= 0 && countryData?.armada_polisi?.[item.key] !== undefined) {
      count = Number(countryData.armada_polisi[item.key]) || 0;
    }
    const bMeta = findMeta(metadata, item.key);
    const rate = Number(bMeta?.konsumsi_listrik) || item.defaultRate;
    const total = count * rate;
    return {
      key: item.key,
      sector: item.sector,
      count,
      rate,
      total,
    };
  });
  const totalPertahananConsumption = pertahananBreakdown.reduce((sum, p) => sum + p.total, 0);

  // 4. Sektor Produksi & Industri (dari metadata — exclude yang sudah dihitung di atas)
  const allExcludedKeys = new Set([
    ...hunianKeys.map(h => h.key),
    ...pertahananKeys.map(p => p.key),
    ...tempatUmumKeys.map(t => t.key),
    "pusat_bantuan_hukum",
    "pengadilan",
    "kejaksaan",
    "pos_polisi",
    "armada_mobil_polisi",
    "akademi_polisi",
    ...ELECTRICITY_PLANT_KEYS,
  ]);

  const produksiBreakdown: Array<{ key: string; sector: string; count: number; rate: number; total: number }> = [];
  if (metadata) {
    Object.keys(metadata).forEach((mKey) => {
      const bMeta = metadata[mKey];
      const rate = Number(bMeta?.konsumsi_listrik) || 0;
      if (rate <= 0) return;

      const dataKey = bMeta?.dataKey || mKey.replace(/^\d+_/, "");
      if (allExcludedKeys.has(dataKey)) return;

      const count = Number(countryData?.[dataKey]) || Number(countryData?.[mKey]) || 0;
      const total = count * rate;

      if (!produksiBreakdown.some((l) => l.key === dataKey)) {
        produksiBreakdown.push({
          key: dataKey,
          sector: "productionManufacturing",
          count,
          rate,
          total,
        });
      }
    });
  }
  const totalProduksiConsumption = produksiBreakdown.reduce((sum, p) => sum + p.total, 0);

  const totalAllBreakdownConsumption = totalProduksiConsumption + totalTempatUmumConsumption + totalPertahananConsumption + totalHunianConsumption;
  const balanceMW = totalProductionMW - totalAllBreakdownConsumption;

  return {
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
    travelOilConsumptionThisMonth: getTravelOilConsumptionThisMonth(countryData, currentDate),
    balanceMW,
  };
}
