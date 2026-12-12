"use client";

import React from "react";
import {
  CalendarClock,
  Coins,
  CreditCard,
  Flame,
  Gem,
  Sparkles,
  Tag,
} from "lucide-react";
import { getActiveShopPromo, getDiscountedIdrPrice } from "@/lib/shopCatalog";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { formatIdrCurrency, formatLocalizedNumber } from "@/lib/formatLocale";

export interface DiscountShopPackage {
  packageId: string;
  itemType: "neo" | "gems";
  amount: number;
  baseIdrPrice: number;
  normalAnchorPrice: number;
  accentHex: string;
}

export const DISCOUNT_PACKAGES: readonly DiscountShopPackage[] = [
  {
    packageId: "discount_neo_starter",
    itemType: "neo",
    amount: 250_000,
    baseIdrPrice: 35_000,
    normalAnchorPrice: 65_000,
    accentHex: "#F59E0B",
  },
  {
    packageId: "discount_neo_mega",
    itemType: "neo",
    amount: 1_500_000,
    baseIdrPrice: 149_000,
    normalAnchorPrice: 299_000,
    accentHex: "#EF4444",
  },
  {
    packageId: "discount_gem_starter",
    itemType: "gems",
    amount: 500,
    baseIdrPrice: 39_000,
    normalAnchorPrice: 75_000,
    accentHex: "#38BDF8",
  },
  {
    packageId: "discount_gem_mega",
    itemType: "gems",
    amount: 3_000,
    baseIdrPrice: 199_000,
    normalAnchorPrice: 399_000,
    accentHex: "#06B6D4",
  },
];

interface DiscountItemsProps {
  onBuy?: (pkg: DiscountShopPackage & { idrPrice: number }) => void;
}

export default function DiscountItems({ onBuy }: DiscountItemsProps) {
  const { t, language } = useLanguage();
  const promo = getActiveShopPromo();
  const promoBadge = t("side_shop.promos.discount", { percent: promo.discountPercent });
  const promoLabel = promo.kind
    ? t(`side_shop.promos.${promo.kind}`, { day: promo.day, month: promo.month })
    : "";

  return (
    <div className="flex flex-col gap-3.5 pb-2">
      {/* Banner Status Promo Kalender WIB */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold ${
          promo.isActive
            ? "bg-rose-500/15 border border-rose-400/45 text-rose-200"
            : "bg-slate-800/70 border border-slate-700/70 text-slate-200"
        }`}
      >
        <div className="flex items-center gap-2">
          {promo.isActive ? (
            <Flame size={15} className="text-rose-400 shrink-0" />
          ) : (
            <CalendarClock size={15} className="text-amber-400 shrink-0" />
          )}
          <span>
            {promo.isActive
              ? t("side_shop.promos.activeLineWithBadge", {
                  label: promoLabel,
                  badge: promoBadge,
                })
              : t("side_shop.discountCatalog.bannerDefault")}
          </span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
            promo.isActive
              ? "bg-rose-500 text-white"
              : "bg-amber-500/20 text-amber-300 border border-amber-500/35"
          }`}
        >
          {promo.isActive
            ? t("side_shop.promos.extra", { badge: promoBadge })
            : t("side_shop.promos.flashSale")}
        </span>
      </div>

      {/* Grid 4 Paket Flash Sale */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {DISCOUNT_PACKAGES.map((pkg) => {
          const isGems = pkg.itemType === "gems";
          const effectivePrice = getDiscountedIdrPrice(pkg.baseIdrPrice, promo.discountPercent);

          return (
            <div
              key={pkg.packageId}
              className="relative flex flex-col justify-between rounded-xl p-3.5 transition-all hover:brightness-110"
              style={{
                backgroundColor: "var(--root-color-surface)",
                border: `1px solid color-mix(in srgb, ${pkg.accentHex} 38%, transparent)`,
                boxShadow: "var(--ds-shadow-1)",
              }}
            >
              <div className="flex flex-col gap-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${pkg.accentHex} 16%, transparent)`,
                        color: pkg.accentHex,
                        border: `1px solid color-mix(in srgb, ${pkg.accentHex} 32%, transparent)`,
                      }}
                    >
                      {isGems ? <Gem size={20} /> : <Coins size={20} />}
                    </div>
                    <div className="min-w-0">
                      <h4
                        className="text-xs sm:text-sm font-black leading-tight"
                        style={{ color: "var(--root-color-text)" }}
                      >
                        {t(`side_shop.discountCatalog.${pkg.packageId}.title`)}
                      </h4>
                      <p
                        className="text-[11px] font-bold mt-0.5 truncate"
                        style={{ color: pkg.accentHex }}
                      >
                        {t(`side_shop.discountCatalog.${pkg.packageId}.subtitle`)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/40">
                      <Tag size={10} />
                      {t(`side_shop.discountCatalog.${pkg.packageId}.saveBadge`)}
                    </span>
                    {promo.isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-400 text-slate-950">
                        <Sparkles size={9} />+{promoBadge}
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="text-lg sm:text-xl font-black tracking-tight"
                  style={{ color: pkg.accentHex }}
                >
                  +{formatLocalizedNumber(pkg.amount, language)} {isGems ? t("side_shop.gemUnit") : "NEO"}
                </div>
              </div>

              <div
                className="mt-3 pt-2.5 flex items-center justify-between gap-2"
                style={{
                  borderTop: "1px solid color-mix(in srgb, var(--root-color-muted) 20%, transparent)",
                }}
              >
                <div className="flex flex-col">
                  <span className="text-xs font-bold line-through" style={{ color: "var(--root-color-muted)" }}>
                    {formatIdrCurrency(pkg.normalAnchorPrice, language)}
                  </span>
                  <span className="text-sm sm:text-base font-black text-emerald-300">
                    {formatIdrCurrency(effectivePrice, language)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onBuy?.({ ...pkg, idrPrice: effectivePrice })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black transition-all active:scale-95 hover:brightness-110"
                  style={{
                    backgroundColor: pkg.accentHex,
                    color: "#020617",
                  }}
                >
                  <CreditCard size={14} />
                  <span>{t("side_shop.ui.buyNow")}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Info Jadwal Promo Kalender */}
      <div
        className="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold"
        style={{
          backgroundColor: "var(--root-color-surface)",
          border: "1px solid color-mix(in srgb, var(--root-color-muted) 22%, transparent)",
          color: "var(--root-color-subtle)",
        }}
      >
        <span>{t("side_shop.discountCatalog.scheduleLine")}</span>
      </div>
    </div>
  );
}
