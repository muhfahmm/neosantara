"use client";

import React, { useMemo } from "react";
import {
  FileText,
  DollarSign,
  TrendingUp,
  Percent,
  CheckCircle,
  Building,
  UserCheck,
  ShoppingBag,
  Sparkles,
  TreePine,
} from "lucide-react";
import {
  TAX_CONFIGS,
  calculateIncomeAtRate,
} from "@/app/logic/economic_logic/2_tax_logic/taxLogic";
import {
  applyDemocracyTaxRevenueBonus,
} from "@/app/page/bonus_logic/ideologi_bonus_logic/demokrasi";
import {
  applyCapitalismTaxRevenueBonus,
} from "@/app/page/bonus_logic/ideologi_bonus_logic/kapitalisme";
import {
  applyLiberalismTaxRevenueBonus,
} from "@/app/page/bonus_logic/ideologi_bonus_logic/liberalisme";
import {
  applyConservatismTaxRevenueBonus,
} from "@/app/page/bonus_logic/ideologi_bonus_logic/konservatisme";
import {
  applyOrthodoxPersonalIncomeTaxRevenueBonus,
} from "@/app/page/bonus_logic/agama_bonus_logic/kristen";
import {
  applyBuddhaEnvironmentalTaxRevenueBonus,
} from "@/app/page/bonus_logic/agama_bonus_logic/buddha";
import { calculateTaxSatisfaction } from "@/app/logic/kepuasanCalculator";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface PajakSectionProps {
  countryDetail: Record<string, any> | null;
}

const applyIdeologyTaxBonus = (revenue: number, ideology: unknown) =>
  applyLiberalismTaxRevenueBonus(
    applyCapitalismTaxRevenueBonus(
      applyConservatismTaxRevenueBonus(
        applyDemocracyTaxRevenueBonus(revenue, ideology),
        ideology
      ),
      ideology
    ),
    ideology
  );

const formatNumber = (val: unknown, locale: string): string => {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? num.toLocaleString(locale, { maximumFractionDigits: 2 }) : "0";
};

export default function PajakSection({ countryDetail }: PajakSectionProps) {
  const { t, language } = useLanguage();
  const formatLocalizedNumber = (val: unknown) => formatNumber(val, language);
  const [dbTaxRates, setDbTaxRates] = React.useState<Record<string, number> | null>(null);

  // Jika countryDetail belum memiliki data pajak (atau bernilai 0), fetch dari /api/pajak-negara
  React.useEffect(() => {
    const slug = countryDetail?.country_slug || countryDetail?.slug;
    const countryName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en;

    const currentPajak = countryDetail?.pajak;
    const hasExistingPajak =
      (currentPajak?.ppn?.tarif || 0) > 0 ||
      (currentPajak?.korporasi?.tarif || 0) > 0 ||
      (currentPajak?.penghasilan?.tarif || 0) > 0 ||
      (countryDetail?.ppn || 0) > 0 ||
      (countryDetail?.corporate || 0) > 0 ||
      (countryDetail?.income_tax || 0) > 0;

    if (hasExistingPajak) {
      setDbTaxRates(null);
      return;
    }

    if (!slug && !countryName) return;

    let isMounted = true;
    const queryParam = slug ? `slug=${encodeURIComponent(slug)}` : `country=${encodeURIComponent(countryName)}`;

    fetch(`/api/pajak-negara?${queryParam}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data || data.error) return;
        setDbTaxRates({
          income_tax: Number(data.tarif_penghasilan ?? 0),
          corporate_tax: Number(data.tarif_korporasi ?? 0),
          vat: Number(data.tarif_ppn ?? 0),
          cigarette_tax: Number(data.tarif_bea_cukai ?? 0),
          environment_tax: Number(data.tarif_lingkungan ?? 0),
        });
      })
      .catch((err) => {
        console.error("Failed to fetch country tax data:", err);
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
    countryDetail?.pajak,
    countryDetail?.ppn,
    countryDetail?.corporate,
    countryDetail?.income_tax,
  ]);

  // Ambil tarif pajak dari countryDetail atau fallback ke dbTaxRates
  const taxRates = useMemo(() => {
    const hasPajakObj = countryDetail?.pajak && typeof countryDetail.pajak === "object";
    const penghasilanVal = hasPajakObj ? countryDetail.pajak.penghasilan?.tarif : undefined;
    const korporasiVal = hasPajakObj ? countryDetail.pajak.korporasi?.tarif : undefined;
    const ppnVal = hasPajakObj ? countryDetail.pajak.ppn?.tarif : undefined;
    const beaCukaiVal = hasPajakObj ? countryDetail.pajak.bea_cukai?.tarif : undefined;
    const lingkunganVal = hasPajakObj ? countryDetail.pajak.lingkungan?.tarif : undefined;

    return {
      income_tax: Number(
        countryDetail?.income_tax ??
        penghasilanVal ??
        dbTaxRates?.income_tax ??
        TAX_CONFIGS[0].baseRate
      ),
      corporate_tax: Number(
        countryDetail?.corporate ??
        korporasiVal ??
        dbTaxRates?.corporate_tax ??
        TAX_CONFIGS[1].baseRate
      ),
      vat: Number(
        countryDetail?.ppn ??
        ppnVal ??
        dbTaxRates?.vat ??
        TAX_CONFIGS[2].baseRate
      ),
      cigarette_tax: Number(
        countryDetail?.cigarette_tax ??
        beaCukaiVal ??
        dbTaxRates?.cigarette_tax ??
        TAX_CONFIGS[3].baseRate
      ),
      environment_tax: Number(
        countryDetail?.environment_tax ??
        lingkunganVal ??
        dbTaxRates?.environment_tax ??
        TAX_CONFIGS[4].baseRate
      ),
    };
  }, [countryDetail, dbTaxRates]);

  // Hitung estimasi penerimaan kas masing-masing jenis pajak
  const taxCalculations = useMemo(() => {
    const ideology = countryDetail?.ideology;
    const religion = countryDetail?.religion;

    return TAX_CONFIGS.map((config) => {
      const rate = taxRates[config.id as keyof typeof taxRates] ?? config.baseRate;
      let income = calculateIncomeAtRate(rate, config.maxIncome);

      // Bonus agama
      if (config.id === "income_tax") {
        income = applyOrthodoxPersonalIncomeTaxRevenueBonus(income, religion);
      } else if (config.id === "environment_tax") {
        income = applyBuddhaEnvironmentalTaxRevenueBonus(income, religion);
      }

      // Bonus ideologi
      income = applyIdeologyTaxBonus(income, ideology);

      return {
        ...config,
        name: t(`detail_negara_ai.building.pajak.taxes.${config.id}` as any),
        currentRate: rate,
        estimatedRevenue: income,
      };
    });
  }, [countryDetail, taxRates]);

  const totalEstimatedRevenue = useMemo(
    () => taxCalculations.reduce((sum, item) => sum + item.estimatedRevenue, 0),
    [taxCalculations]
  );

  // Indeks kepuasan rakyat terhadap beban pajak (Rumus resmi kepuasanCalculator)
  const taxSatisfactionScore = useMemo(() => {
    return calculateTaxSatisfaction(countryDetail, taxRates);
  }, [countryDetail, taxRates]);

  const averageTaxRate = useMemo(() => {
    const sum = Object.values(taxRates).reduce((acc, rate) => acc + rate, 0);
    return (sum / Object.keys(taxRates).length).toFixed(1);
  }, [taxRates]);

  return (
    <div className="space-y-4">
      {/* HEADER SECTION PAJAK */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-root-canvas/80 border border-root-accent/20 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-root-surface border border-root-accent/30">
            <FileText className="w-5 h-5 text-root-accent" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-root-accent flex items-center gap-2">
              {t("detail_negara_ai.building.pajak.title")}
            </h4>
            <p className="text-[10px] sm:text-xs text-root-subtle font-semibold">
              {t("detail_negara_ai.building.pajak.desc")}
            </p>
          </div>
        </div>

        {/* Quick Summary Badges */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-root-surface border border-root-accent/30 rounded-xl">
            <TrendingUp className="w-3.5 h-3.5 text-root-accent" />
            <span className="text-[10px] font-bold text-root-subtle uppercase">{t("detail_negara_ai.building.pajak.totalRevenue")}</span>
            <span className="text-[11px] font-black text-root-accent">
              +{formatLocalizedNumber(totalEstimatedRevenue)} {t("detail_negara_ai.building.pajak.perDaySuffix")}
            </span>
          </div>
        </div>
      </div>

      {/* TOP SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.pajak.avgTaxRate")}
            </span>
            <Percent className="w-4 h-4 text-root-accent" />
          </div>
          <p className="text-2xl font-black text-root-text">{averageTaxRate}%</p>
          <p className="text-[10px] text-[#8AB0A8] mt-1 font-medium">{t("detail_negara_ai.building.pajak.fiscalBurden5Sectors")}</p>
        </div>

        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.pajak.estDailyCash")}
            </span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-400">
            +{formatLocalizedNumber(totalEstimatedRevenue)}{" "}
            <span className="text-sm font-bold text-emerald-300">NEO</span>
          </p>
          <p className="text-[10px] text-[#8AB0A8] mt-1 font-medium">{t("detail_negara_ai.building.pajak.nationalBudgetIncome")}</p>
        </div>

        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.pajak.taxSatisfactionIndex")}
            </span>
            <span className="text-xs font-bold text-root-accent">{taxSatisfactionScore}/100</span>
          </div>
          <p className="text-2xl font-black text-root-accent">{taxSatisfactionScore}%</p>
          <div className="w-full h-2 bg-root-surface rounded-full overflow-hidden mt-2 border border-root-accent/20">
            <div
              className="h-full rounded-full bg-root-accent"
              style={{ width: `${taxSatisfactionScore}%` }}
            />
          </div>
        </div>
      </div>

      {/* 5 KARTU PAJAK DETAIL */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {taxCalculations.map((tax) => {
          let IconComponent = FileText;
          if (tax.id === "income_tax") IconComponent = UserCheck;
          if (tax.id === "corporate_tax") IconComponent = Building;
          if (tax.id === "vat") IconComponent = ShoppingBag;
          if (tax.id === "cigarette_tax") IconComponent = Sparkles;
          if (tax.id === "environment_tax") IconComponent = TreePine;

          return (
            <div
              key={tax.id}
              className="bg-root-canvas border border-root-accent/20 rounded-2xl p-4 flex flex-col justify-between hover:border-root-accent/50 transition-all shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="p-2 rounded-xl bg-root-surface text-root-accent border border-root-accent/20">
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <span className="text-sm sm:text-base font-black text-root-accent px-2.5 py-0.5 rounded-lg bg-root-surface border border-root-accent/30">
                    {tax.currentRate}%
                  </span>
                </div>
                <h5 className="text-xs font-black uppercase tracking-wider text-root-text mb-1">
                  {tax.name}
                </h5>
                <p className="text-[10px] text-root-subtle">
                  {t("detail_negara_ai.building.pajak.rateRangeLimit", { min: tax.minRate, max: tax.maxRate, base: tax.baseRate })}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-root-accent/15 flex items-center justify-between">
                <span className="text-[10px] font-bold text-root-subtle uppercase tracking-wider">
                  {t("detail_negara_ai.building.pajak.estimatedRevenue")}
                </span>
                <span className="text-xs font-black text-emerald-400">
                  +{formatLocalizedNumber(tax.estimatedRevenue)} NEO
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}