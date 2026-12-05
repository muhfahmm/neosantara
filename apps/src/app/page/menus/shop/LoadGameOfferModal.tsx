"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Coins, CreditCard, Gem, Sparkles, Tag } from "lucide-react";
import NotebookModalWrapper from "@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { getActiveShopPromo, getDiscountedIdrPrice } from "@/lib/shopCatalog";
import ShopPaymentFlow, { type SelectedShopPackage } from "./ShopPaymentFlow";

export type LoadGameOfferType = "gems" | "neo";

export interface LoadGameOfferItem {
  packageId: string;
  itemType: LoadGameOfferType;
  title: string;
  subtitle: string;
  amount: number;
  baseIdrPrice: number;
  normalAnchorPrice: number;
  badge: string;
}

const LAST_OFFER_TYPE_STORAGE_KEY = "neosantara_last_load_offer_type";
export const LOAD_GAME_OFFER_CHANCE = 0.4; // 40% peluang muncul saat melanjutkan load game

// Urutan bertingkat Gems: 10.000, 15.000, 20.000
export const GEM_OFFER_TIERS: readonly LoadGameOfferItem[] = [
  {
    packageId: "offer_gem_10k",
    itemType: "gems",
    title: "Penawaran Spesial 10.000 Gems",
    subtitle: "Paket Kilat Eksklusif Load Game",
    amount: 10_000,
    baseIdrPrice: 599_000,
    normalAnchorPrice: 899_000,
    badge: "HEMAT 33%",
  },
  {
    packageId: "offer_gem_15k",
    itemType: "gems",
    title: "Penawaran Spesial 15.000 Gems",
    subtitle: "Paket Strategis Eksklusif Load Game",
    amount: 15_000,
    baseIdrPrice: 849_000,
    normalAnchorPrice: 1_299_000,
    badge: "HEMAT 35%",
  },
  {
    packageId: "offer_gem_20k",
    itemType: "gems",
    title: "Penawaran Spesial 20.000 Gems",
    subtitle: "Paket Sultan Eksklusif Load Game",
    amount: 20_000,
    baseIdrPrice: 1_099_000,
    normalAnchorPrice: 1_749_000,
    badge: "HEMAT 37%",
  },
];

// Urutan bertingkat Koin (NEO): 50 Juta, 75 Juta, 100 Juta
export const NEO_OFFER_TIERS: readonly LoadGameOfferItem[] = [
  {
    packageId: "offer_neo_50m",
    itemType: "neo",
    title: "Penawaran Spesial 50 Juta NEO",
    subtitle: "Suntikan Dana Darurat Kas Negara",
    amount: 50_000_000,
    baseIdrPrice: 1_499_000,
    normalAnchorPrice: 2_399_000,
    badge: "HEMAT 38%",
  },
  {
    packageId: "offer_neo_75m",
    itemType: "neo",
    title: "Penawaran Spesial 75 Juta NEO",
    subtitle: "Ekspansi Ekonomi & Infrastruktur Besar",
    amount: 75_000_000,
    baseIdrPrice: 1_999_000,
    normalAnchorPrice: 3_299_000,
    badge: "HEMAT 39%",
  },
  {
    packageId: "offer_neo_100m",
    itemType: "neo",
    title: "Penawaran Spesial 100 Juta NEO",
    subtitle: "Cadangan Devisa Superpower Nasional",
    amount: 100_000_000,
    baseIdrPrice: 2_499_000,
    normalAnchorPrice: 4_299_000,
    badge: "HEMAT 42%",
  },
];

/**
 * Mengundi apakah popup penawaran load game muncul (peluang 40%).
 * Jika muncul, tipe penawaran (Gems / NEO) selalu bergantian dari kemunculan sebelumnya,
 * dan nominalnya dipilih acak dari daftar bertingkat (10k/15k/20k Gems atau 50jt/75jt/100jt NEO).
 */
export function rollLoadGameOffer(): LoadGameOfferItem | null {
  if (Math.random() >= LOAD_GAME_OFFER_CHANCE) {
    return null;
  }

  let nextType: LoadGameOfferType = "gems";
  try {
    if (typeof window !== "undefined") {
      const lastType = window.localStorage.getItem(LAST_OFFER_TYPE_STORAGE_KEY);
      nextType = lastType === "gems" ? "neo" : "gems";
      window.localStorage.setItem(LAST_OFFER_TYPE_STORAGE_KEY, nextType);
    }
  } catch {
    nextType = Math.random() < 0.5 ? "gems" : "neo";
  }

  const tiers = nextType === "gems" ? GEM_OFFER_TIERS : NEO_OFFER_TIERS;
  const randomIndex = Math.floor(Math.random() * tiers.length);
  return tiers[randomIndex] ?? tiers[0];
}

interface LoadGameOfferModalProps {
  offer: LoadGameOfferItem | null;
  onClose: () => void;
}

export default function LoadGameOfferModal({ offer, onClose }: LoadGameOfferModalProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<SelectedShopPackage | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setSelectedPackage(null);
  }, [offer?.packageId]);

  if (!mounted || !offer || typeof document === "undefined") {
    return null;
  }

  const promo = getActiveShopPromo();
  const finalPrice = getDiscountedIdrPrice(offer.baseIdrPrice, promo.discountPercent);
  const isGems = offer.itemType === "gems";
  const accentColor = isGems ? "#38BDF8" : "#F59E0B";

  const handleAcceptOffer = () => {
    setSelectedPackage({
      packageId: offer.packageId,
      itemType: offer.itemType,
      name: offer.title,
      amount: offer.amount,
      bonus: 0,
      idrPrice: finalPrice,
    });
  };

  if (selectedPackage) {
    return createPortal(
      <NotebookModalWrapper onClose={() => setSelectedPackage(null)} zIndexClass="z-[100020]">
        <div className="root-modal-util-b74379da23 font-sans w-full h-full flex flex-col min-h-0 pointer-events-auto">
          <RootInfoModalHeader
            title="KONFIRMASI PENAWARAN SPESIAL"
            onClose={() => setSelectedPackage(null)}
            icon={<CreditCard />}
            size="standard"
          />
          <div
            className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 sm:p-3 lg:p-4 flex flex-col"
            style={{ backgroundColor: "var(--root-color-canvas)" }}
          >
            <ShopPaymentFlow
              selectedPackage={selectedPackage}
              onBack={() => setSelectedPackage(null)}
              onWalletSynced={onClose}
            />
          </div>
        </div>
      </NotebookModalWrapper>,
      document.body,
    );
  }

  return createPortal(
    <NotebookModalWrapper onClose={onClose} zIndexClass="z-[100020]">
      <div className="root-modal-util-b74379da23 font-sans w-full h-full flex flex-col min-h-0 pointer-events-auto">
        <RootInfoModalHeader
          title="PENAWARAN SPESIAL TERBATAS"
          onClose={onClose}
          icon={isGems ? <Gem /> : <Coins />}
          size="standard"
        />

        <div
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 sm:p-5 flex flex-col justify-center items-center"
          style={{ backgroundColor: "var(--root-color-canvas)" }}
        >
          <div
            className="w-full max-w-xl rounded-2xl p-4 sm:p-6 flex flex-col gap-4"
            style={{
              backgroundColor: "var(--root-color-surface)",
              border: `1.5px solid color-mix(in srgb, ${accentColor} 45%, transparent)`,
              boxShadow: `0 16px 40px -16px color-mix(in srgb, ${accentColor} 40%, transparent)`,
            }}
          >
            {/* Header Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider"
                style={{
                  backgroundColor: `color-mix(in srgb, ${accentColor} 18%, transparent)`,
                  color: accentColor,
                  border: `1px solid color-mix(in srgb, ${accentColor} 40%, transparent)`,
                }}
              >
                <Sparkles size={13} />
                {isGems ? "Penawaran Khusus Gems" : "Penawaran Khusus Koin NEO"}
              </span>

              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <Tag size={11} />
                  {offer.badge}
                </span>
                {promo.isActive && (
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-400 text-slate-950">
                    +{promo.badgeText}
                  </span>
                )}
              </div>
            </div>

            {/* Hero Nominal */}
            <div
              className="rounded-xl p-4 sm:p-5 flex flex-col items-center text-center gap-2"
              style={{
                background: `radial-gradient(circle at top, color-mix(in srgb, ${accentColor} 18%, transparent), transparent 72%)`,
                border: `1px solid color-mix(in srgb, ${accentColor} 24%, transparent)`,
              }}
            >
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center"
                style={{
                  backgroundColor: `color-mix(in srgb, ${accentColor} 18%, transparent)`,
                  color: accentColor,
                  border: `1px solid color-mix(in srgb, ${accentColor} 38%, transparent)`,
                }}
              >
                {isGems ? <Gem size={28} /> : <Coins size={28} />}
              </div>

              <div className="text-2xl sm:text-3xl font-black tracking-tight" style={{ color: accentColor }}>
                +{offer.amount.toLocaleString("id-ID")} {isGems ? "Gems" : "NEO"}
              </div>
              <h3 className="text-sm sm:text-base font-black" style={{ color: "var(--root-color-text)" }}>
                {offer.title}
              </h3>
              <p className="text-xs sm:text-sm font-medium max-w-md" style={{ color: "var(--root-color-subtle)" }}>
                {offer.subtitle}. Tawaran eksklusif ini hanya muncul sesekali saat Anda melanjutkan sesi permainan.
              </p>
            </div>

            {/* Harga & Aksi */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-700/60">
              <div className="flex flex-col items-center sm:items-start">
                <span className="text-xs font-bold line-through text-slate-400">
                  Rp {offer.normalAnchorPrice.toLocaleString("id-ID")}
                </span>
                <span className="text-xl sm:text-2xl font-black text-emerald-300">
                  Rp {finalPrice.toLocaleString("id-ID")}
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600/60 transition"
                >
                  Nanti Saja
                </button>
                <button
                  type="button"
                  onClick={handleAcceptOffer}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition hover:brightness-110 active:scale-95"
                  style={{
                    backgroundColor: accentColor,
                    color: "#020617",
                  }}
                >
                  <CreditCard size={15} />
                  <span>Ambil Tawaran</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </NotebookModalWrapper>,
    document.body,
  );
}
