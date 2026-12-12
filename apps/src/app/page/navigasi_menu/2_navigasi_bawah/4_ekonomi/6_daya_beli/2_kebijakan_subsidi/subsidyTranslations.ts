import type { SubsidyItem } from "../../../../../../../../../json/5_database_kebijakan_subsidi/index";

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

const SUBSIDY_RISK_KEYS: Record<SubsidyItem["demoRiskIfDisabled"], string> = {
  Rendah: "low",
  Sedang: "medium",
  Tinggi: "high",
  Kritis: "critical",
};

export const getSubsidyNameTranslationKey = (id: string): string | undefined => {
  const key = SUBSIDY_NAME_KEYS[id];
  return key ? `navigation_economy_income.subsidies.items.${key}` : undefined;
};

export const getSubsidyLocalizedValues = (
  item: SubsidyItem,
  t: (key: string) => string
) => {
  const nameKey = getSubsidyNameTranslationKey(item.id);
  const categoryKey = SUBSIDY_CATEGORY_KEYS[item.category];
  const riskKey = SUBSIDY_RISK_KEYS[item.demoRiskIfDisabled];

  return {
    name: nameKey ? t(nameKey) : item.name,
    category: categoryKey
      ? t(`navigation_economy_income.subsidies.categories.${categoryKey}`)
      : item.category,
    description: t(`navigation_economy_purchasing_power.subsidyDetail.items.${item.id}.description`),
    risk: t(`navigation_economy_purchasing_power.subsidyDetail.revocationRiskLevels.${riskKey}`),
  };
};
