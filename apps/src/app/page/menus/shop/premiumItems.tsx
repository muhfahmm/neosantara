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
  Gem,
  CheckCircle2,
  Sparkles,
  Loader2,
} from "lucide-react";
import {
  PREMIUM_ITEM_CATALOG,
  getOwnedPremiumItems,
  markPremiumItemOwned,
  type PremiumItemDefinition,
  type PremiumItemId,
} from "./premiumItemsStorage";
import { spendGemsFromServer } from "./shopWalletSync";

interface PremiumItemsProps {
  gemsBalance: number;
  onWalletUpdated?: (wallet: { neo: number; gems: number }) => void;
  onGoToGemsTab?: () => void;
}

const ITEM_ICONS: Record<PremiumItemId, React.ReactNode> = {
  un_permanent_seat: <Landmark size={18} />,
  un_vote_boost_50: <Vote size={18} />,
  disable_event_disaster: <CloudLightning size={18} />,
  disable_event_pandemic: <Biohazard size={18} />,
  disable_event_rebellion: <ShieldAlert size={18} />,
  unlock_speed_3x: <FastForward size={18} />,
};

export default function PremiumItems({
  gemsBalance,
  onWalletUpdated,
  onGoToGemsTab,
}: PremiumItemsProps) {
  const [ownedItems, setOwnedItems] = useState<PremiumItemId[]>([]);
  const [confirmItemId, setConfirmItemId] = useState<PremiumItemId | null>(null);
  const [purchasingId, setPurchasingId] = useState<PremiumItemId | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setOwnedItems(getOwnedPremiumItems());
    const handleUpdate = () => setOwnedItems(getOwnedPremiumItems());
    window.addEventListener("premium_items_updated", handleUpdate);
    return () => window.removeEventListener("premium_items_updated", handleUpdate);
  }, []);

  const pbbItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "pbb");
  const eventRemovalItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "event_removal");
  const otherItems = PREMIUM_ITEM_CATALOG.filter((item) => item.category === "other");

  const handlePurchase = async (item: PremiumItemDefinition) => {
    if (purchasingId) return;
    if (ownedItems.includes(item.id)) return;

    if (gemsBalance < item.gemPrice) {
      setFeedback({
        type: "err",
        text: `Saldo Gems tidak mencukupi. Anda butuh ${item.gemPrice.toLocaleString("id-ID")} Gems (saldo saat ini: ${gemsBalance.toLocaleString("id-ID")} Gems).`,
      });
      setConfirmItemId(null);
      return;
    }

    setPurchasingId(item.id);
    setFeedback(null);
    try {
      const res = await spendGemsFromServer(item.gemPrice, `premium-${item.id}`);
      const nextOwned = markPremiumItemOwned(item.id);
      setOwnedItems(nextOwned);
      setConfirmItemId(null);
      onWalletUpdated?.({ neo: res.wallet.neo, gems: res.wallet.gems });
      setFeedback({
        type: "ok",
        text: `Berhasil mengaktifkan "${item.title}"! Efek langsung berlaku di sesi permainan Anda.`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal memproses pembelian item premium.",
      });
    } finally {
      setPurchasingId(null);
    }
  };

  const renderCard = (item: PremiumItemDefinition) => {
    const isOwned = ownedItems.includes(item.id);
    const isConfirming = confirmItemId === item.id;
    const isBuying = purchasingId === item.id;
    const canAfford = gemsBalance >= item.gemPrice;

    return (
      <div
        key={item.id}
        className="relative flex flex-col justify-between rounded-xl p-3 sm:p-3.5 transition-all duration-150"
        style={{
          backgroundColor: "var(--root-color-surface)",
          border: isOwned
            ? "1px solid rgba(16, 185, 129, 0.5)"
            : `1px solid color-mix(in srgb, ${item.accentHex} 32%, transparent)`,
          boxShadow: isOwned
            ? "0 0 0 1px rgba(16, 185, 129, 0.15) inset"
            : `0 6px 20px -12px color-mix(in srgb, ${item.accentHex} 35%, transparent)`,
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
                  {item.title}
                </h4>
                <p
                  className="text-[10px] sm:text-[11px] font-bold mt-0.5 truncate"
                  style={{ color: isOwned ? "#34D399" : item.accentHex }}
                >
                  {item.subtitle}
                </p>
              </div>
            </div>

            {isOwned ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 shrink-0">
                <CheckCircle2 size={11} />
                AKTIF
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
                {item.badge}
              </span>
            ) : null}
          </div>

          {/* Description */}
          <p
            className="text-[11px] sm:text-xs leading-relaxed font-medium"
            style={{ color: "var(--root-color-subtle)" }}
          >
            {item.description}
          </p>
        </div>

        {/* Bottom Row: Price & Action */}
        <div
          className="mt-3 pt-2.5 flex items-center justify-between gap-2"
          style={{ borderTop: "1px solid color-mix(in srgb, var(--root-color-muted) 20%, transparent)" }}
        >
          <div className="flex items-center gap-1.5">
            <Gem size={14} className="text-sky-400 shrink-0" />
            <span className="text-xs sm:text-sm font-black text-sky-300">
              {item.gemPrice.toLocaleString("id-ID")} Gems
            </span>
          </div>

          {isOwned ? (
            <span className="text-[11px] font-extrabold text-emerald-400">
              Sudah Dimiliki
            </span>
          ) : isConfirming ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isBuying}
                onClick={() => setConfirmItemId(null)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600/60 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBuying}
                onClick={() => void handlePurchase(item)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50"
              >
                {isBuying ? <Loader2 size={12} className="animate-spin" /> : null}
                {isBuying ? "Memproses..." : "Konfirmasi"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                if (!canAfford) {
                  setFeedback({
                    type: "err",
                    text: `Gems tidak cukup untuk "${item.title}". Butuh ${item.gemPrice.toLocaleString("id-ID")} Gems.`,
                  });
                  return;
                }
                setConfirmItemId(item.id);
              }}
              className="px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-black transition-all active:scale-95"
              style={{
                backgroundColor: canAfford
                  ? item.accentHex
                  : "color-mix(in srgb, var(--root-color-muted) 22%, transparent)",
                color: canAfford ? "#020617" : "var(--root-color-subtle)",
                border: canAfford
                  ? "none"
                  : "1px solid color-mix(in srgb, var(--root-color-muted) 35%, transparent)",
              }}
            >
              {canAfford ? "Beli Item" : "Gems Kurang"}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
              : "bg-rose-500/15 text-rose-200 border border-rose-500/35"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.type === "err" && onGoToGemsTab && (
            <button
              type="button"
              onClick={onGoToGemsTab}
              className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[11px]"
            >
              Top Up Gems
            </button>
          )}
        </div>
      )}

      {/* Section 1: PBB & Diplomasi (2 Card, 2 Harga) */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown size={15} className="text-amber-400" />
            <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-300">
              Keistimewaan PBB &amp; Diplomasi
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
            2 Paket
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
              Penghapusan Event Acak
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
            3 Paket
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
              Fitur Lainnya
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pink-500/10 text-pink-300 border border-pink-500/30">
            1 Paket
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
          {otherItems.map(renderCard)}
        </div>
      </section>
    </div>
  );
}
