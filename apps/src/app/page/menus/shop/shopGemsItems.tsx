"use client";

import React from "react";
import { Gem } from "lucide-react";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

export interface GemShopPackage {
  id: string;
  nameKey: "gem_pkg_1" | "gem_pkg_2" | "gem_pkg_3" | "gem_pkg_4" | "gem_pkg_5" | "gem_pkg_6";
  gemAmount: number;
  bonusGems?: number;
  idrPrice: number;
  badge?: string;
  badgeKey?: "popular" | "bestValue";
  isPopular?: boolean;
  isBestValue?: boolean;
}

export const GEM_PACKAGES: GemShopPackage[] = [
  {
    id: "gem_pkg_1",
    nameKey: "gem_pkg_1",
    gemAmount: 100,
    idrPrice: 15_000,
  },
  {
    id: "gem_pkg_2",
    nameKey: "gem_pkg_2",
    gemAmount: 300,
    bonusGems: 30,
    idrPrice: 45_000,
    badge: "+10%",
  },
  {
    id: "gem_pkg_3",
    nameKey: "gem_pkg_3",
    gemAmount: 750,
    bonusGems: 150,
    idrPrice: 99_000,
    badgeKey: "popular",
    isPopular: true,
  },
  {
    id: "gem_pkg_4",
    nameKey: "gem_pkg_4",
    gemAmount: 1_800,
    bonusGems: 450,
    idrPrice: 219_000,
    badge: "+25%",
  },
  {
    id: "gem_pkg_5",
    nameKey: "gem_pkg_5",
    gemAmount: 4_000,
    bonusGems: 1_200,
    idrPrice: 449_000,
    badge: "+30%",
  },
  {
    id: "gem_pkg_6",
    nameKey: "gem_pkg_6",
    gemAmount: 10_000,
    bonusGems: 4_000,
    idrPrice: 999_000,
    badgeKey: "bestValue",
    isBestValue: true,
  },
];

interface ShopGemsItemsProps {
  onBuy?: (pkg: GemShopPackage) => void;
}

export default function ShopGemsItems({ onBuy }: ShopGemsItemsProps) {
  const { t, language } = useLanguage();

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 lg:gap-3.5 min-[1600px]:gap-4">
      {GEM_PACKAGES.map((pkg) => {
        const totalGems = pkg.gemAmount + (pkg.bonusGems || 0);
        const badgeText = pkg.badgeKey ? t(`side_shop.badges.${pkg.badgeKey}`) : pkg.badge;

        return (
          <div
            key={pkg.id}
            className="relative flex flex-col justify-between p-2.5 sm:p-3 lg:p-3.5 min-[1600px]:p-4 rounded-xl transition hover:brightness-110"
            style={{
              backgroundColor: "var(--root-color-surface)",
              border: pkg.isBestValue
                ? "1.5px solid #F59E0B"
                : pkg.isPopular
                ? "1.5px solid #06B6D4"
                : "1px solid color-mix(in srgb, #06B6D4 20%, transparent)",
              boxShadow: pkg.isBestValue
                ? "0 4px 14px rgba(245, 158, 11, 0.15)"
                : pkg.isPopular
                ? "0 4px 14px rgba(6, 182, 212, 0.15)"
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
                    ? "#06B6D4"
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
                    backgroundColor: "color-mix(in srgb, #06B6D4 15%, transparent)",
                    border: "1px solid color-mix(in srgb, #06B6D4 30%, transparent)",
                    color: "#38BDF8",
                  }}
                >
                  <Gem className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    className="text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-extrabold truncate leading-tight m-0"
                    style={{ color: "var(--root-color-text)" }}
                    title={t(`side_shop.gemPackages.${pkg.nameKey}`)}
                  >
                    {t(`side_shop.gemPackages.${pkg.nameKey}`)}
                  </h3>
                  <span
                    className="text-[10px] sm:text-xs lg:text-xs min-[1600px]:text-sm font-semibold block leading-tight mt-0.5"
                    style={{ color: "var(--root-color-subtle)" }}
                  >
                    {t("side_shop.gemBalance")}
                  </span>
                </div>
              </div>

              {/* Nominal Angka Utama */}
              <div
                className="flex items-baseline justify-between px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-lg"
                style={{
                  backgroundColor: "var(--root-color-canvas)",
                  border: "1px solid color-mix(in srgb, #06B6D4 15%, transparent)",
                }}
              >
                <span
                  className="text-sm sm:text-base lg:text-lg min-[1600px]:text-xl font-extrabold tracking-tight"
                  style={{ color: "#38BDF8" }}
                >
                  +{totalGems.toLocaleString(language)}
                </span>
                <span
                  className="text-[10px] sm:text-xs font-bold tracking-wide"
                  style={{ color: "var(--root-color-subtle)" }}
                >
                  {t("side_shop.gemUnit")}
                </span>
              </div>
            </div>

            {/* Tombol Pembelian */}
            <div
              className="mt-2.5 pt-2 lg:mt-3 lg:pt-2.5"
              style={{
                borderTop: "1px solid color-mix(in srgb, #06B6D4 12%, transparent)",
              }}
            >
              <button
                type="button"
                onClick={() => onBuy?.(pkg)}
                className="flex items-center justify-center w-full py-1.5 sm:py-2 lg:py-2 min-[1600px]:py-2.5 px-2.5 rounded-lg text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-black cursor-pointer transition hover:brightness-110"
                style={{
                  backgroundColor: "#0EA5E9",
                  border: "1px solid #38BDF8",
                  color: "#FFFFFF",
                }}
              >
                Rp {pkg.idrPrice.toLocaleString("id-ID")}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
