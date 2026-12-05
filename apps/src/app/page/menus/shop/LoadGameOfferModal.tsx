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
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 sm:p-6 flex flex-col justify-between gap-5"
          style={{ backgroundColor: "var(--root-color-canvas)" }}
        >
          {/* Top Row: Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider"
              style={{
                backgroundColor: `color-mix(in srgb, ${accentColor} 18%, transparent)`,
                color: accentColor,
                border: `1px solid color-mix(in srgb, ${accentColor} 40%, transparent)`,
              }}
            >
              <Sparkles size={14} />
              {isGems ? "Penawaran Khusus Gems" : "Penawaran Khusus Koin NEO"}
            </span>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                <Tag size={12} />
                {offer.badge}
              </span>
              {promo.isActive && (
                <span className="px-3 py-1 rounded-full text-xs font-black uppercase bg-amber-400 text-slate-950">
                  +{promo.badgeText}
                </span>
              )}
            </div>
          </div>

          {/* Center Hero Content (full-width, no nested card box) */}
          <div
            className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-4 px-2 rounded-2xl"
            style={{
              background: `radial-gradient(circle at center, color-mix(in srgb, ${accentColor} 16%, transparent), transparent 68%)`,
            }}
          >
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center"
              style={{
                backgroundColor: `color-mix(in srgb, ${accentColor} 18%, transparent)`,
                color: accentColor,
                border: `1.5px solid color-mix(in srgb, ${accentColor} 40%, transparent)`,
              }}
            >
              {isGems ? <Gem size={40} /> : <Coins size={40} />}
            </div>

            <div className="text-4xl sm:text-5xl font-black tracking-tight" style={{ color: accentColor }}>
              +{offer.amount.toLocaleString("id-ID")} {isGems ? "Gems" : "NEO"}
            </div>
            <h3 className="text-lg sm:text-xl font-black" style={{ color: "var(--root-color-text)" }}>
              {offer.title}
            </h3>
            <p className="text-sm sm:text-base font-medium max-w-lg" style={{ color: "var(--root-color-subtle)" }}>
              {offer.subtitle}. Tawaran eksklusif ini hanya muncul sesekali saat Anda melanjutkan sesi permainan.
            </p>
          </div>

          {/* Bottom Footer: Harga & Aksi */}
          <div
            className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4"
            style={{ borderTop: "1px solid var(--root-color-border)" }}
          >
            <div className="flex flex-col items-center sm:items-start">
              <span className="text-sm font-bold line-through" style={{ color: "var(--root-color-muted)" }}>
                Rp {offer.normalAnchorPrice.toLocaleString("id-ID")}
              </span>
              <span className="text-2xl sm:text-3xl font-black" style={{ color: "var(--root-color-success)" }}>
                Rp {finalPrice.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial px-5 py-3 rounded-xl text-sm font-bold transition hover:brightness-110"
                style={{
                  backgroundColor: "var(--root-color-surface)",
                  color: "var(--root-color-body)",
                  border: "1px solid var(--root-color-border)",
                }}
              >
                Nanti Saja
              </button>
              <button
                type="button"
                onClick={handleAcceptOffer}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl text-sm sm:text-base font-black transition hover:brightness-110 active:scale-95"
                style={{
                  backgroundColor: accentColor,
                  color: "#020617",
                }}
              >
                <CreditCard size={17} />
                <span>Ambil Tawaran</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </NotebookModalWrapper>,
    document.body,
  );
}
