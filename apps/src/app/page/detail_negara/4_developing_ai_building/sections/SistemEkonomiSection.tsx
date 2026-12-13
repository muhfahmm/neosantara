"use client";

import React, { useMemo } from "react";
import {
  Scale,
  Sliders,
  TrendingUp,
  TrendingDown,
  Building2,
  Users,
  Briefcase,
  Layers,
  CheckCircle2,
} from "lucide-react";
import {
  getEconomicSystemDetails,
  ECONOMIC_POLICIES,
} from "@/app/page/navigasi_menu/2_navigasi_bawah/4_ekonomi/7_sistem_ekonomi/logic/logikaSistemEkonomi";
import {
  NATIONALIZATION_SECTORS,
  NATIONALIZATION_LEVELS,
  getNationalizationLevel,
} from "@/app/page/navigasi_menu/2_navigasi_bawah/4_ekonomi/7_sistem_ekonomi/logic/nationalizationLogic";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface SistemEkonomiSectionProps {
  countryDetail: Record<string, any> | null;
}

const NATIONALIZATION_SECTOR_TRANSLATION_KEYS: Record<string, string> = {
  kelistrikan: "electricity",
  mineral_energi: "mineralsEnergy",
  manufaktur: "manufacturing",
  peternakan: "livestock",
  agrikultur: "agriculture",
  perikanan: "fisheries",
  olahan_pangan: "foodProcessing",
};

const NATIONALIZATION_LEVEL_TRANSLATION_KEYS: Record<number, string> = {
  0: "marketFree",
  25: "strictRegulation",
  50: "mixed",
  75: "stateDominance",
  100: "fullNationalization",
};

export default function SistemEkonomiSection({
  countryDetail,
}: SistemEkonomiSectionProps) {
  const { t } = useLanguage();
  const [dbData, setDbData] = React.useState<Record<string, any> | null>(null);

  React.useEffect(() => {
    // Jika countryDetail sudah lengkap memiliki kebijakan ekonomi dan spektrum, tidak perlu fetch ulang
    if (
      countryDetail?.sistem_ekonomi_val !== undefined &&
      countryDetail?.policy_price_control !== undefined &&
      countryDetail?.policy_trade_policy !== undefined
    ) {
      setDbData(null);
      return;
    }

    const slug = countryDetail?.country_slug || countryDetail?.slug;
    const countryName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en;
    if (!slug && !countryName) return;

    let isMounted = true;
    const pathQuery = slug ? `${encodeURIComponent(slug)}.ts` : `${encodeURIComponent(countryName)}.ts`;
    fetch(`/api/country-data?path=${pathQuery}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data || data.error) return;
        setDbData(data);
      })
      .catch((err) => {
        console.error("Failed to fetch country economic system data:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [
    countryDetail?.country_slug,
    countryDetail?.slug,
    countryDetail?.country,
    countryDetail?.nama_negara,
    countryDetail?.name_id,
    countryDetail?.sistem_ekonomi_val,
    countryDetail?.policy_price_control,
    countryDetail?.policy_trade_policy,
  ]);

  const activeData = dbData ? { ...dbData, ...countryDetail } : countryDetail;

  // Slider spektrum ekonomi negara (0 = Komando, 100 = Pasar Bebas Murni)
  const sliderValue = Number(activeData?.sistem_ekonomi_val ?? 50);

  // Detail dampak spektrum sistem ekonomi
  const systemDetails = useMemo(() => {
    return getEconomicSystemDetails(sliderValue);
  }, [sliderValue]);

  // Status kartu pilihan 7 kebijakan ekonomi
  const policyChoices = useMemo<Record<string, "A" | "B">>(() => {
    return {
      price_control: activeData?.policy_price_control || "A",
      strategic_ownership: activeData?.policy_strategic_ownership || "A",
      trade_policy: activeData?.policy_trade_policy || "A",
      labor_regulation: activeData?.policy_labor_regulation || "A",
      land_property_rights: activeData?.policy_land_property_rights || "A",
      labor_unions_rights: activeData?.policy_labor_unions_rights || "A",
      monetary_banking: activeData?.policy_monetary_banking || "A",
    };
  }, [activeData]);

  // Status nasionalisasi per sektor
  const sectorLevels = useMemo(() => {
    return (activeData?.sector_nationalization as Record<string, any>) || {};
  }, [activeData]);

  return (
    <div className="space-y-4">
      {/* HEADER SECTION SISTEM EKONOMI */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-root-canvas/80 border border-root-accent/20 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-root-surface border border-root-accent/30">
            <Scale className="w-5 h-5 text-root-accent" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-root-accent flex items-center gap-2">
              {t("detail_negara_ai.building.sistemEkonomi.title")}
            </h4>
            <p className="text-[10px] sm:text-xs text-root-subtle font-semibold">
              {t("detail_negara_ai.building.sistemEkonomi.desc")}
            </p>
          </div>
        </div>

        {/* Badge Kategori Sistem */}
        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-black uppercase tracking-widest px-3 py-1 rounded-xl border ${
              systemDetails.category === "Terpusat"
                ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                : systemDetails.category === "Pasar Bebas"
                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                : "bg-cyan-500/15 border-cyan-500/30 text-cyan-300"
            }`}
          >
            {systemDetails.category === "Terpusat"
              ? t("navigation_economy_system.spectrum.categories.centralized")
              : systemDetails.category === "Pasar Bebas"
              ? t("navigation_economy_system.spectrum.categories.freeMarket")
              : t("navigation_economy_system.spectrum.categories.mixed")}
          </span>
        </div>
      </div>

      {/* TOP SUMMARY: SPEKTRUM SISTEM AKTIF */}
      <div className="bg-root-canvas border border-root-accent/20 p-4 sm:p-5 rounded-2xl shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.sistemEkonomi.spectrumPosition")}
            </p>
            <h5 className="text-base sm:text-lg font-black text-root-accent uppercase">
              {t(`navigation_economy_system.spectrum.systems.${systemDetails.id}.title`)}
            </h5>
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold text-root-subtle uppercase">{t("detail_negara_ai.building.sistemEkonomi.spectrumPosition")}</span>
            <span className="text-base font-black text-root-accent ml-1.5">{sliderValue} / 100</span>
          </div>
        </div>

        {/* Progress Slider visual */}
        <div className="space-y-1.5">
          <div className="w-full h-3 bg-root-surface rounded-full overflow-hidden border border-root-accent/25 relative">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-root-accent transition-all"
              style={{ width: `${Math.min(100, Math.max(0, sliderValue))}%` }}
            />
          </div>
          <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-root-subtle">
            <span>0 ({t("detail_negara_ai.building.sistemEkonomi.labelCommand")})</span>
            <span>50 ({t("detail_negara_ai.building.sistemEkonomi.labelMixed")})</span>
            <span>100 ({t("detail_negara_ai.building.sistemEkonomi.labelFreeMarket")})</span>
          </div>
        </div>

        <p className="text-xs text-root-text bg-root-surface p-3 rounded-xl border border-root-accent/15 font-medium leading-relaxed">
          {t(`navigation_economy_system.spectrum.systems.${systemDetails.id}.description`)}
        </p>

        {/* Parameter Dampak Makro Ekonomi */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="bg-root-surface border border-root-accent/15 p-2.5 rounded-xl">
            <span className="text-[9px] font-bold uppercase tracking-wider text-root-subtle">
              {t("detail_negara_ai.building.sistemEkonomi.economicGrowth")}
            </span>
            <p className="text-sm font-black text-emerald-400 mt-0.5">
              +{systemDetails.gdpGrowthBonus}%
            </p>
          </div>
          <div className="bg-root-surface border border-root-accent/15 p-2.5 rounded-xl">
            <span className="text-[9px] font-bold uppercase tracking-wider text-root-subtle">
              {t("detail_negara_ai.building.sistemEkonomi.inflation")}
            </span>
            <p className="text-sm font-black text-rose-400 mt-0.5">
              {systemDetails.inflationImpact > 0 ? "+" : ""}
              {systemDetails.inflationImpact}%
            </p>
          </div>
          <div className="bg-root-surface border border-root-accent/15 p-2.5 rounded-xl">
            <span className="text-[9px] font-bold uppercase tracking-wider text-root-subtle">
              {t("detail_negara_ai.building.sistemEkonomi.workerSatisfaction")}
            </span>
            <p
              className={`text-sm font-black mt-0.5 ${
                systemDetails.workerSatisfactionBonus >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {systemDetails.workerSatisfactionBonus >= 0 ? "+" : ""}
              {systemDetails.workerSatisfactionBonus}
            </p>
          </div>
          <div className="bg-root-surface border border-root-accent/15 p-2.5 rounded-xl">
            <span className="text-[9px] font-bold uppercase tracking-wider text-root-subtle">
              {t("detail_negara_ai.building.sistemEkonomi.investorSatisfaction")}
            </span>
            <p
              className={`text-sm font-black mt-0.5 ${
                systemDetails.capitalistSatisfactionBonus >= 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {systemDetails.capitalistSatisfactionBonus >= 0 ? "+" : ""}
              {systemDetails.capitalistSatisfactionBonus}
            </p>
          </div>
        </div>
      </div>

      {/* 7 KARTU KEBIJAKAN EKONOMI */}
      <div>
        <h5 className="text-xs font-black uppercase tracking-wider text-root-accent flex items-center gap-2 mb-3">
          <Layers className="w-4 h-4" /> {t("detail_negara_ai.building.sistemEkonomi.structuralPoliciesTitle")}
        </h5>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ECONOMIC_POLICIES.map((policy) => {
            const currentChoice = policyChoices[policy.id] || "A";
            const isOpsiA = currentChoice === "A";
            const policyKey = `navigation_economy_system.policies.${policy.id}`;
            const chosenOptionKey = `${policyKey}.option${currentChoice}`;

            return (
              <div
                key={policy.id}
                className="bg-root-canvas border border-root-accent/20 rounded-2xl p-3.5 flex flex-col justify-between shadow-sm hover:border-root-accent/40 transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <h6 className="text-xs font-black text-root-text uppercase tracking-wider">
                      {t(`${policyKey}.name`)}
                    </h6>
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                        isOpsiA
                          ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      }`}
                    >
                      {t(isOpsiA
                        ? "navigation_economy_system.spectrum.categories.centralized"
                        : "navigation_economy_system.spectrum.categories.freeMarket")}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-root-surface border border-root-accent/15 mt-2">
                    <div className="flex items-center gap-1.5 text-root-accent text-xs font-bold mb-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t(`${chosenOptionKey}.label`)}</span>
                    </div>
                    <p className="text-[10px] text-root-subtle font-semibold leading-relaxed">
                      {t(`${chosenOptionKey}.effect`)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TINGKAT NASIONALISASI SEKTOR STRATEGIS */}
      <div>
        <h5 className="text-xs font-black uppercase tracking-wider text-root-accent flex items-center gap-2 mb-3">
          <Building2 className="w-4 h-4" /> {t("detail_negara_ai.building.sistemEkonomi.nationalizationTitle")}
        </h5>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {NATIONALIZATION_SECTORS.map((sector) => {
            const levelVal = getNationalizationLevel(sectorLevels, sector.id);
            const levelObj =
              NATIONALIZATION_LEVELS.find((l) => l.value === levelVal) || NATIONALIZATION_LEVELS[0];
            const levelKey = NATIONALIZATION_LEVEL_TRANSLATION_KEYS[levelVal] ?? "marketFree";
            return (
              <div
                key={sector.id}
                className="bg-root-canvas border border-root-accent/20 rounded-2xl p-3 flex flex-col justify-between shadow-sm"
              >
                <p className="text-[10px] font-black uppercase tracking-wider text-[#8AB0A8] truncate">
                  {t(`navigation_economy_system.ownership.sectors.${NATIONALIZATION_SECTOR_TRANSLATION_KEYS[sector.id] ?? sector.id}`)}
                </p>
                <div className="mt-2">
                  <span className="text-[9px] font-bold text-root-accent block leading-tight">
                    {t(`navigation_economy_system.ownership.levels.${levelKey}.name`)}
                  </span>
                  <span className="text-[8px] text-root-subtle block mt-0.5">
                    {t("detail_negara_ai.building.sistemEkonomi.stateShare", { percent: levelObj.stateProfitSharePercent })}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}