"use client";

import React, { useEffect, useState } from "react";
import {
  Crown,
  Landmark,
  Vote,
  CloudLightning,
  Biohazard,
  ShieldAlert,
  FastForward,
  Zap,
  CheckCircle2,
  Sparkles,
  CreditCard,
} from "lucide-react";
import {
  PREMIUM_ITEM_CATALOG,
  getOwnedPremiumItems,
  type PremiumItemDefinition,
  type PremiumItemId,
} from "./premiumItemsStorage";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { formatIdrCurrency } from "@/lib/formatLocale";

interface PremiumItemsProps {
  onBuy?: (item: PremiumItemDefinition) => void;
}

const ITEM_ICONS: Record<PremiumItemId, React.ReactNode> = {
  un_permanent_seat: <Landmark size={18} />,
  un_vote_boost_50: <Vote size={18} />,
  disable_event_disaster: <CloudLightning size={18} />,
  disable_event_pandemic: <Biohazard size={18} />,
  disable_event_rebellion: <ShieldAlert size={18} />,
  unlock_speed_3x: <FastForward size={18} />,
  fast_construction_50: <Zap size={18} />,
};

function formatIdr(price: number): string {
  return `Rp ${price.toLocaleString("id-ID")}`;
}

export default function PremiumItems({ onBuy }: PremiumItemsProps) {
  const { t, language } = useLanguage();
  const [ownedItems, setOwnedItems] = useState<PremiumItemId[]>([]);

  useEffect(() => {
    setOwnedItems(getOwnedPremiumItems());
    const handleUpdate = () => setOwnedItems(getOwnedPremiumItems());
    window.addEventListener("premium_items_updated", handleUpdate);
    return () => window.removeEventListener("premium_items_updated", handleUpdate);
  }, []);

  const pbbItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "pbb");
  const eventRemovalItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "event_removal");
  const otherItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "other");

  const renderCard = (item: PremiumItemDefinition) => {
    const isOwned = ownedItems.includes(item.id);

    return (
      <div
        key={item.id}
        className="relative flex flex-col justify-between rounded-xl p-3 sm:p-3.5 transition-all duration-150"
        style={{
          backgroundColor: "var(--root-color-surface)",
          border: isOwned
            ? "1px solid color-mix(in srgb, var(--root-color-success) 55%, transparent)"
            : `1px solid color-mix(in srgb, ${item.accentHex} 32%, transparent)`,
          boxShadow: "var(--ds-shadow-1)",
        }}
      >
        {/* Top Row: Icon + Title + Badge */}
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: isOwned
                    ? "rgba(16, 185, 129, 0.15)"
                    : `color-mix(in srgb, ${item.accentHex} 16%, transparent)`,
                  color: isOwned ? "#34D399" : item.accentHex,
                  border: isOwned
                    ? "1px solid rgba(16, 185, 129, 0.35)"
                    : `1px solid color-mix(in srgb, ${item.accentHex} 30%, transparent)`,
                }}
              >
                {ITEM_ICONS[item.id]}
              </div>
              <div className="min-w-0">
                <h4
                  className="text-xs sm:text-sm font-black leading-tight"
                  style={{ color: "var(--root-color-text)" }}
                >
                  {t(`side_shop.premiumCatalog.${item.id}.title`) || item.title}
                </h4>
                <p
                  className="text-[10px] sm:text-[11px] font-bold mt-0.5 truncate"
                  style={{ color: isOwned ? "#34D399" : item.accentHex }}
                >
                  {t(`side_shop.premiumCatalog.${item.id}.subtitle`) || item.subtitle}
                </p>
              </div>
            </div>

            {isOwned ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
                <CheckCircle2 size={11} />
                {t("side_shop.ui.activeBadge")}
              </span>
            ) : item.badge ? (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0"
                style={{
                  backgroundColor: `color-mix(in srgb, ${item.accentHex} 16%, transparent)`,
                  color: item.accentHex,
                  border: `1px solid color-mix(in srgb, ${item.accentHex} 35%, transparent)`,
                }}
              >
                <Sparkles size={10} />
                {t(`side_shop.premiumCatalog.${item.id}.badge`) || item.badge}
              </span>
            ) : null}
          </div>

          {/* Description */}
          <p
            className="text-[11px] sm:text-xs leading-relaxed font-medium"
            style={{ color: "var(--root-color-subtle)" }}
          >
            {t(`side_shop.premiumCatalog.${item.id}.description`) || item.description}
          </p>
        </div>

        {/* Bottom Row: IDR Price & Payment Gateway Action */}
        <div
          className="mt-3 pt-2.5 flex items-center justify-between gap-2"
          style={{ borderTop: "1px solid color-mix(in srgb, var(--root-color-muted) 20%, transparent)" }}
        >
          <div className="flex flex-col">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "var(--root-color-muted)" }}>
              {t("side_shop.ui.oneTimePayment")}
            </span>
            <span className="text-xs sm:text-sm font-black text-emerald-300">
              {formatIdrCurrency(item.idrPrice, language)}
            </span>
          </div>

          {isOwned ? (
            <span className="text-[11px] font-extrabold text-emerald-400">
              {t("side_shop.ui.alreadyOwned")}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onBuy?.(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all active:scale-95 hover:brightness-110"
              style={{
                backgroundColor: item.accentHex,
                color: "#020617",
              }}
            >
              <CreditCard size={13} />
              <span>{t("side_shop.ui.buyNow")}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {/* Section 1: PBB & Diplomasi (2 Card, 2 Harga) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown size={15} className="text-amber-400" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
              {t("side_shop.ui.pbbSectionTitle")}
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
            {t("side_shop.ui.packagesCount", { count: pbbItems.length })}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
          {pbbItems.map(renderCard)}
        </div>
      </section>

      {/* Section 2: Penghapusan Event (3 Card, 3 Harga) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert size={15} className="text-emerald-400" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-emerald-300">
              {t("side_shop.ui.eventRemovalSectionTitle")}
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
            {t("side_shop.ui.packagesCount", { count: eventRemovalItems.length })}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
          {eventRemovalItems.map(renderCard)}
        </div>
      </section>

      {/* Section 3: Lainnya (Other) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FastForward size={15} className="text-pink-400" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-pink-300">
              {t("side_shop.ui.otherSectionTitle")}
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-300 border border-pink-500/30">
            {t("side_shop.ui.packagesCount", { count: otherItems.length })}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
          {otherItems.map(renderCard)}
        </div>
      </section>
    </div>
  );
}
