"use client";

import React from "react";
import { Coins, Sparkles, CalendarClock } from "lucide-react";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getActiveShopPromo, getDiscountedIdrPrice } from "@/lib/shopCatalog";
import { formatIdrCurrency } from "@/lib/formatLocale";

export interface CoinShopPackage {
  id: string;
  nameKey: "coin_pkg_1" | "coin_pkg_2" | "coin_pkg_3" | "coin_pkg_4" | "coin_pkg_5" | "coin_pkg_6";
  neoAmount: number;
  bonusNeo?: number;
  idrPrice: number;
  badge?: string;
  badgeKey?: "popular" | "bestValue";
  isPopular?: boolean;
  isBestValue?: boolean;
}

export const COIN_PACKAGES: CoinShopPackage[] = [
  {
    id: "coin_pkg_1",
    nameKey: "coin_pkg_1",
    neoAmount: 50_000,
    idrPrice: 15_000,
  },
  {
    id: "coin_pkg_2",
    nameKey: "coin_pkg_2",
    neoAmount: 150_000,
    bonusNeo: 15_000,
    idrPrice: 39_000,
    badge: "+10%",
  },
  {
    id: "coin_pkg_3",
    nameKey: "coin_pkg_3",
    neoAmount: 400_000,
    bonusNeo: 60_000,
    idrPrice: 89_000,
    badgeKey: "popular",
    isPopular: true,
  },
  {
    id: "coin_pkg_4",
    nameKey: "coin_pkg_4",
    neoAmount: 1_000_000,
    bonusNeo: 200_000,
    idrPrice: 199_000,
    badge: "+20%",
  },
  {
    id: "coin_pkg_5",
    nameKey: "coin_pkg_5",
    neoAmount: 2_500_000,
    bonusNeo: 625_000,
    idrPrice: 399_000,
    badge: "+25%",
  },
  {
    id: "coin_pkg_6",
    nameKey: "coin_pkg_6",
    neoAmount: 7_000_000,
    bonusNeo: 2_450_000,
    idrPrice: 899_000,
    badgeKey: "bestValue",
    isBestValue: true,
  },
];

interface ShopCoinsItemsProps {
  onBuy?: (pkg: CoinShopPackage) => void;
}

export default function ShopCoinsItems({ onBuy }: ShopCoinsItemsProps) {
  const { t, language } = useLanguage();
  const promo = getActiveShopPromo();
  const promoBadge = t("side_shop.promos.discount", { percent: promo.discountPercent });
  const promoLabel = promo.kind
    ? t(`side_shop.promos.${promo.kind}`, { day: promo.day, month: promo.month })
    : "";
  const nextPromoLabel = t("side_shop.promos.nextMatchingDate", {
    month: promo.nextPromoMonth,
    percent: promo.nextDiscountPercent,
  });

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      {/* Banner Info Promo Tanggal & Bulan */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold ${
          promo.isActive
            ? "bg-amber-500/15 border border-amber-400/40 text-amber-200"
            : "bg-slate-800/60 border border-slate-700/60 text-slate-300"
        }`}
      >
        <div className="flex items-center gap-2">
          {promo.isActive ? (
            <Sparkles size={14} className="text-amber-400 shrink-0" />
          ) : (
            <CalendarClock size={14} className="text-emerald-400 shrink-0" />
          )}
          <span>
            {promo.isActive
              ? t("side_shop.promos.activeLine", { label: promoLabel })
              : t("side_shop.promos.nextLine", { label: nextPromoLabel })}
          </span>
        </div>
        {promo.isActive && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950">
            {promoBadge}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 lg:gap-3.5 min-[1600px]:gap-4">
      {COIN_PACKAGES.map((pkg) => {
        const totalNeo = pkg.neoAmount + (pkg.bonusNeo || 0);
        const badgeText = pkg.badgeKey ? t(`side_shop.badges.${pkg.badgeKey}`) : pkg.badge;
        const effectivePrice = getDiscountedIdrPrice(pkg.idrPrice, promo.discountPercent);
        const hasDiscount = promo.isActive && effectivePrice < pkg.idrPrice;

        return (
          <div
            key={pkg.id}
            className="relative flex flex-col justify-between p-2.5 sm:p-3 lg:p-3.5 min-[1600px]:p-4 rounded-xl transition hover:brightness-110"
            style={{
              backgroundColor: "var(--root-color-surface)",
              border: pkg.isBestValue
                ? "1.5px solid #F59E0B"
                : pkg.isPopular
                ? "1.5px solid var(--root-color-accent)"
                : "1px solid color-mix(in srgb, var(--root-color-accent) 20%, transparent)",
              boxShadow: pkg.isBestValue
                ? "0 4px 14px rgba(245, 158, 11, 0.15)"
                : pkg.isPopular
                ? "0 4px 14px rgba(0, 255, 170, 0.12)"
                : "none",
            }}
          >
            {/* Badge */}
            {badgeText && (
              <div
                className="absolute -top-2 right-2.5 text-[10px] lg:text-[11px] min-[1600px]:text-xs font-black uppercase px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: pkg.isBestValue
                    ? "#F59E0B"
                    : pkg.isPopular
                    ? "var(--root-color-accent)"
                    : "#059669",
                  color: pkg.isBestValue || pkg.isPopular ? "#0F172A" : "#FFFFFF",
                }}
              >
                {badgeText}
              </div>
            )}

            {/* Konten Atas: Ikon, Nama, dan Nominal */}
            <div className="flex flex-col gap-2 lg:gap-2.5">
              <div className="flex items-center gap-2 lg:gap-2.5">
                <div
                  className="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 min-[1600px]:w-11 min-[1600px]:h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "color-mix(in srgb, var(--root-color-accent) 15%, transparent)",
                    border: "1px solid color-mix(in srgb, var(--root-color-accent) 30%, transparent)",
                    color: "var(--root-color-accent)",
                  }}
                >
                  <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    className="text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-extrabold truncate leading-tight m-0"
                    style={{ color: "var(--root-color-text)" }}
                    title={t(`side_shop.coinPackages.${pkg.nameKey}`)}
                  >
                    {t(`side_shop.coinPackages.${pkg.nameKey}`)}
                  </h3>
                  <span
                    className="text-[10px] sm:text-xs lg:text-xs min-[1600px]:text-sm font-semibold block leading-tight mt-0.5"
                    style={{ color: "var(--root-color-subtle)" }}
                  >
                    {t("side_shop.neoBalance")}
                  </span>
                </div>
              </div>

              {/* Nominal Angka Utama */}
              <div
                className="flex items-baseline justify-between px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-lg"
                style={{
                  backgroundColor: "var(--root-color-canvas)",
                  border: "1px solid color-mix(in srgb, var(--root-color-accent) 15%, transparent)",
                }}
              >
                <span
                  className="text-sm sm:text-base lg:text-lg min-[1600px]:text-xl font-extrabold tracking-tight"
                  style={{ color: "var(--root-color-accent)" }}
                >
                  +{totalNeo.toLocaleString(language)}
                </span>
                <span
                  className="text-[10px] sm:text-xs font-bold tracking-wide"
                  style={{ color: "var(--root-color-subtle)" }}
                >
                  NEO
                </span>
              </div>
            </div>

            {/* Tombol Pembelian */}
            <div
              className="mt-2.5 pt-2 lg:mt-3 lg:pt-2.5"
              style={{
                borderTop: "1px solid color-mix(in srgb, var(--root-color-accent) 12%, transparent)",
              }}
            >
              <button
                type="button"
                onClick={() => onBuy?.({ ...pkg, idrPrice: effectivePrice })}
                className="flex flex-col items-center justify-center w-full py-1.5 sm:py-2 lg:py-2 min-[1600px]:py-2.5 px-2.5 rounded-lg cursor-pointer transition hover:brightness-110"
                style={{
                  backgroundColor: "var(--root-color-accent)",
                  border: "1px solid var(--root-color-accent)",
                  color: "#0F172A",
                }}
              >
                {hasDiscount && (
                  <span className="text-[10px] font-bold line-through opacity-70 leading-none mb-0.5">
                    {formatIdrCurrency(pkg.idrPrice, language)} (-{promo.discountPercent}%)
                  </span>
                )}
                <span className="text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-black leading-tight">
                  {formatIdrCurrency(effectivePrice, language)}
                </span>
              </button>
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}
