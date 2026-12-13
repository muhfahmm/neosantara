"use client";

import React, { useMemo, useState } from "react";
import {
  HandHelping,
  TrendingDown,
  DollarSign,
  Heart,
  CheckCircle,
  XCircle,
  Search,
} from "lucide-react";
import {
  INITIAL_SUBSIDY_ITEMS,
  SubsidyItem,
  calculateSubsidySummary,
  formatCurrencyCompact,
  clampSubsidyCost,
} from "../../../../../../../json/5_database_kebijakan_subsidi/index";
import { calculateSubsidySatisfaction } from "@/app/logic/kepuasanCalculator";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getSubsidyLocalizedValues } from "@/app/page/navigasi_menu/2_navigasi_bawah/4_ekonomi/6_daya_beli/2_kebijakan_subsidi/subsidyTranslations";

interface SubsidiSectionProps {
  countryDetail: Record<string, any> | null;
}

const formatNumber = (val: unknown, locale: string): string => {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? num.toLocaleString(locale, { maximumFractionDigits: 2 }) : "0";
};

export default function SubsidiSection({ countryDetail }: SubsidiSectionProps) {
  const { t, language } = useLanguage();
  const formatLocalizedNumber = (val: unknown) => formatNumber(val, language);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [dbSubsidyStates, setDbSubsidyStates] = useState<Record<string, boolean> | null>(null);

  // Fetch data subsidi negara dari /api/country-data jika belum ada di countryDetail
  React.useEffect(() => {
    if (countryDetail?.subsidy_states && Object.keys(countryDetail.subsidy_states).length > 0) {
      setDbSubsidyStates(null);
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
        if (!isMounted || !data || data.error || !data.subsidy_states) return;
        setDbSubsidyStates(data.subsidy_states);
      })
      .catch((err) => {
        console.error("Failed to fetch country subsidy data:", err);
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
    countryDetail?.subsidy_states,
  ]);

  // Resolusi status subsidi negara
  const subsidyItems = useMemo<SubsidyItem[]>(() => {
    const subsidyStates = (countryDetail?.subsidy_states || dbSubsidyStates) as Record<string, boolean> | undefined;

    return INITIAL_SUBSIDY_ITEMS.map((item) => ({
      ...item,
      budgetCost: clampSubsidyCost(item.budgetCost),
      isSubsidized: subsidyStates && subsidyStates[item.id] !== undefined
        ? Boolean(subsidyStates[item.id])
        : item.isSubsidized,
    }));
  }, [countryDetail, dbSubsidyStates]);

  const summary = useMemo(() => {
    return calculateSubsidySummary(subsidyItems);
  }, [subsidyItems]);

  const satisfactionBonus = useMemo(() => {
    return calculateSubsidySatisfaction(subsidyItems);
  }, [subsidyItems]);

  const localizedItems = useMemo(() => subsidyItems.map((item) => ({
    item,
    localized: getSubsidyLocalizedValues(item, t),
  })), [subsidyItems, t, language]);

  const categories = useMemo(() => {
    const setCats = new Set(subsidyItems.map((i) => i.category));
    return ["all", ...Array.from(setCats)];
  }, [subsidyItems]);

  const filteredItems = useMemo(() => {
    return localizedItems.filter(({ item, localized }) => {
      const matchCat = selectedCategory === "all" || item.category === selectedCategory;
      const matchQuery =
        localized.name.toLocaleLowerCase(language).includes(searchQuery.toLocaleLowerCase(language)) ||
        localized.description.toLocaleLowerCase(language).includes(searchQuery.toLocaleLowerCase(language));
      return matchCat && matchQuery;
    });
  }, [localizedItems, selectedCategory, searchQuery, language]);

  return (
    <div className="space-y-4">
      {/* HEADER SECTION SUBSIDI */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-root-canvas/80 border border-root-accent/20 p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-root-surface border border-root-accent/30">
            <HandHelping className="w-5 h-5 text-root-accent" />
          </div>
          <div>
            <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-root-accent flex items-center gap-2">
              {t("detail_negara_ai.building.subsidi.title")}
            </h4>
            <p className="text-[10px] sm:text-xs text-root-subtle font-semibold">
              {t("detail_negara_ai.building.subsidi.desc")}
            </p>
          </div>
        </div>

        {/* Quick Badges */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-root-surface border border-rose-500/30 rounded-xl">
            <DollarSign className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-[10px] font-bold text-root-subtle uppercase">
              {t("detail_negara_ai.building.subsidi.totalBudgetBurden")}
            </span>
            <span className="text-[11px] font-black text-rose-400">
              {formatCurrencyCompact(summary.totalCost, language)}
            </span>
          </div>
        </div>
      </div>

      {/* TOP SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.subsidi.activePrograms")}
            </span>
            <span className="text-xs font-bold text-root-accent">
              {summary.activeCount}/{summary.totalCount}
            </span>
          </div>
          <p className="text-2xl font-black text-root-accent">
            {summary.activeCount}{" "}
            <span className="text-sm font-bold text-root-subtle">
              {t("detail_negara_ai.building.subsidi.open")}
            </span>
          </p>
          <p className="text-[10px] text-[#8AB0A8] mt-1 font-medium">
            {t("detail_negara_ai.building.subsidi.subsidiesActive", { count: summary.activeCount })}
          </p>
        </div>

        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.subsidi.dailyBudgetCost")}
            </span>
            <TrendingDown className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-black text-rose-400">
            {formatLocalizedNumber(summary.totalCost)}{" "}
            <span className="text-sm font-bold text-rose-300">NEO</span>
          </p>
          <p className="text-[10px] text-[#8AB0A8] mt-1 font-medium">
            {t("detail_negara_ai.building.subsidi.dailyBudgetExpense")}
          </p>
        </div>

        <div className="bg-root-canvas border border-root-accent/20 p-4 rounded-2xl shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-root-subtle">
              {t("detail_negara_ai.building.subsidi.publicSatisfactionBonus")}
            </span>
            <Heart className="w-4 h-4 text-root-accent" />
          </div>
          <p className="text-2xl font-black text-root-accent">
            +{satisfactionBonus}{" "}
            <span className="text-sm font-bold text-root-subtle">
              {t("detail_negara_ai.building.subsidi.points")}
            </span>
          </p>
          <p className="text-[10px] text-[#8AB0A8] mt-1 font-medium">
            {t("detail_negara_ai.building.subsidi.positiveImpact")}
          </p>
        </div>
      </div>

      {/* FILTER KATEGORI & PENCARIAN */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-root-canvas/60 p-3 rounded-2xl border border-root-accent/15">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                selectedCategory === cat
                  ? "bg-root-accent text-root-canvas font-black shadow-sm"
                  : "bg-root-surface text-root-subtle hover:text-root-accent border border-root-accent/20"
              }`}
            >
              {cat === "all"
                ? t("detail_negara_ai.building.subsidi.all")
                : localizedItems.find(({ item }) => item.category === cat)?.localized.category ?? t("detail_negara_ai.unavailable")}
            </button>
          ))}
        </div>

        <div className="relative min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-root-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("detail_negara_ai.building.subsidi.searchPlaceholder")}
            className="w-full pl-8 pr-3 py-1 rounded-xl bg-root-surface border border-root-accent/30 text-xs text-root-text placeholder:text-root-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] focus:border-root-accent"
          />
        </div>
      </div>

      {/* GRID KARTU DAFTAR SUBSIDI */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {filteredItems.map(({ item, localized }) => {
          return (
            <div
              key={item.id}
              className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all shadow-sm ${
                item.isSubsidized
                  ? "bg-root-canvas border-root-accent/40"
                  : "bg-root-canvas/70 border-root-accent/15 opacity-70"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-root-surface border border-root-accent/20 text-[#8AB0A8]">
                    {localized.category}
                  </span>
                  <span
                    className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1 border ${
                      item.isSubsidized
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                        : "bg-rose-500/15 border-rose-500/30 text-rose-300"
                    }`}
                  >
                    {item.isSubsidized ? (
                      <>
                        <CheckCircle className="w-3 h-3" /> {t("detail_negara_ai.building.subsidi.active")}
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3 h-3" /> {t("detail_negara_ai.building.subsidi.inactive")}
                      </>
                    )}
                  </span>
                </div>

                <h5 className="text-xs font-black text-root-text uppercase tracking-wider mb-1">
                  {localized.name}
                </h5>
                <p className="text-[10px] text-root-subtle line-clamp-2 leading-relaxed">
                  {localized.description}
                </p>
              </div>

              <div className="mt-3 pt-2.5 border-t border-root-accent/10 flex items-center justify-between text-xs">
                <span className="text-[10px] font-bold text-root-subtle uppercase">
                  {t("detail_negara_ai.building.subsidi.costAllocation")}
                </span>
                <span
                  className={`font-black ${
                    item.isSubsidized ? "text-rose-400" : "text-root-subtle"
                  }`}
                >
                  {formatLocalizedNumber(item.budgetCost)} {t("detail_negara_ai.building.subsidi.perDay")}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
