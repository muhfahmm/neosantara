"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { ShoppingBag, Coins, Gem, Crown, Tag, PlaySquare, CreditCard } from "lucide-react";
import NotebookModalWrapper from "@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { localizeApiError } from "@/lib/apiErrors";
import ShopCoinsItems, { type CoinShopPackage } from "./shopCoinsItems";
import ShopGemsItems, { type GemShopPackage } from "./shopGemsItems";
import PremiumItems from "./premiumItems";
import type { PremiumItemDefinition } from "./premiumItemsStorage";
import DiscountItems, { type DiscountShopPackage } from "./discountItems";
import AdMenu from "./adMenu";
import ShopPaymentFlow, { type SelectedShopPackage } from "./ShopPaymentFlow";
import { getCachedServerWallet, syncServerWalletToGame, claimNeoToTreasury } from "./shopWalletSync";

type ShopTabType = "neo" | "gems" | "premium" | "discount" | "ads";

interface ShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClick?: () => void;
  isMenuButtonHidden?: boolean;
  playerDiamonds?: number;
  countryDetail?: any;
  initialTab?: ShopTabType;
}

export default function ShopModal({
  isOpen,
  onClose,
  onClick,
  isMenuButtonHidden = false,
  countryDetail,
  initialTab = "neo",
}: ShopModalProps) {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState<ShopTabType>(initialTab);
  const [mounted, setMounted] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<SelectedShopPackage | null>(null);
  const [walletBalance, setWalletBalance] = useState<{ neo: number; gems: number }>({ neo: 0, gems: 0 });
  const [isClaimPanelOpen, setIsClaimPanelOpen] = useState(false);
  const [claimAmountInput, setClaimAmountInput] = useState("");
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setSelectedPackage(null);
      setIsClaimPanelOpen(false);
      setClaimFeedback(null);
      setWalletBalance(getCachedServerWallet());
      void syncServerWalletToGame().then((w) => {
        if (w) setWalletBalance({ neo: w.neo, gems: w.gems });
      });
    }
  }, [isOpen, initialTab]);

  const handleClaimNeo = async () => {
    if (isClaiming) return;
    const parsed = Number.parseInt(claimAmountInput.replace(/[^0-9]/g, ""), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setClaimFeedback({ type: "err", text: t("side_shop.walletClaim.invalidAmount") });
      return;
    }
    if (parsed > walletBalance.neo) {
      setClaimFeedback({ type: "err", text: t("side_shop.walletClaim.exceedsBalance") });
      return;
    }
    setIsClaiming(true);
    setClaimFeedback(null);
    try {
      const res = await claimNeoToTreasury(parsed);
      setWalletBalance({ neo: res.wallet.neo, gems: res.wallet.gems });
      setClaimAmountInput("");
      setIsClaimPanelOpen(false);
      setClaimFeedback({
        type: "ok",
        text: t("side_shop.walletClaim.success", {
          amount: res.claimedAmount.toLocaleString(language),
        }),
      });
    } catch (err) {
      console.error("Failed to claim NEO from account wallet:", err);
      setClaimFeedback({
        type: "err",
        text:
          (err instanceof Error ? localizeApiError(err.message, undefined, t) : null) ||
          t("side_shop.walletClaim.failed"),
      });
    } finally {
      setIsClaiming(false);
    }
  };

  const handleSelectCoinPackage = (pkg: CoinShopPackage) => {
    setSelectedPackage({
      packageId: pkg.id,
      itemType: "neo",
      name: `${(pkg.neoAmount + (pkg.bonusNeo || 0)).toLocaleString("id-ID")} NEO`,
      amount: pkg.neoAmount,
      bonus: pkg.bonusNeo || 0,
      idrPrice: pkg.idrPrice,
    });
  };

  const handleSelectGemPackage = (pkg: GemShopPackage) => {
    setSelectedPackage({
      packageId: pkg.id,
      itemType: "gems",
      name: `${(pkg.gemAmount + (pkg.bonusGems || 0)).toLocaleString(language)} ${t("side_shop.gemUnit")}`,
      amount: pkg.gemAmount,
      bonus: pkg.bonusGems || 0,
      idrPrice: pkg.idrPrice,
    });
  };

  const handleSelectPremiumPackage = (item: PremiumItemDefinition) => {
    setSelectedPackage({
      packageId: item.packageId,
      itemType: "premium",
      name: t(`side_shop.premiumCatalog.${item.id}.title`),
      amount: 1,
      bonus: 0,
      idrPrice: item.idrPrice,
    });
  };

  const handleSelectDiscountPackage = (pkg: DiscountShopPackage & { idrPrice: number }) => {
    setSelectedPackage({
      packageId: pkg.packageId,
      itemType: pkg.itemType,
      name: t(`side_shop.discountCatalog.${pkg.packageId}.title`),
      amount: pkg.amount,
      bonus: 0,
      idrPrice: pkg.idrPrice,
    });
  };

  return (
    <>
      {/* Tombol Menu Samping Shop */}
      {mounted && !isMenuButtonHidden && typeof document !== "undefined" && createPortal(
        <button
          type="button"
          onClick={onClick}
          aria-label={t('side_shop.title')}
          className="side-floating-btn side-btn-shop"
        >
          <Image loading="eager" decoding="sync" unoptimized
            src="/images/game/interface/menu/shop.svg"
            alt={t("side_shop.title")}
            aria-hidden="true"
            onError={(event) => {
              // Fallback jika aset svg lokal gagal render
              event.currentTarget.style.display = "none";
            }}
            width={72}
            height={72}
          />
        </button>,
        document.body
      )}

      {/* Modal Halaman Shop (sembunyikan otomatis saat modal konfirmasi top up terbuka) */}
      {isOpen && !selectedPackage && mounted && typeof document !== "undefined" && createPortal(
        <NotebookModalWrapper onClose={onClose} zIndexClass="z-[100000]">
          <div className="root-modal-util-b74379da23 font-sans w-full h-full flex flex-col min-h-0 pointer-events-auto">
            {/* Header Modal */}
            <RootInfoModalHeader
              title={t('side_shop.title')}
              onClose={onClose}
              icon={<ShoppingBag />}
              size="standard"
            />

            {/* Container Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 sm:p-4 flex flex-col gap-2.5 sm:gap-3"
              style={{
                backgroundColor: "var(--root-color-canvas)",
              }}
            >
              {/* Tab Navigasi Atas: Kategori Toko */}
              <div className="shop-tabs-bar">
                {/* 1. Item NEO (Koin) */}
                <button
                  type="button"
                  onClick={() => setActiveTab("neo")}
                  className="shop-tab-btn"
                  title={t('side_shop.coins')}
                  style={{
                    borderBottom: activeTab === "neo"
                      ? "3px solid var(--root-color-accent)"
                      : "3px solid transparent",
                    backgroundColor: activeTab === "neo"
                      ? "color-mix(in srgb, var(--root-color-accent) 15%, transparent)"
                      : "transparent",
                    color: activeTab === "neo"
                      ? "var(--root-color-accent)"
                      : "var(--root-color-subtle)",
                  }}
                >
                  <Coins />
                  <span>{t('side_shop.coins')}</span>
                </button>

                {/* 2. Item GEMS */}
                <button
                  type="button"
                  onClick={() => setActiveTab("gems")}
                  className="shop-tab-btn"
                  title={t('side_shop.gems')}
                  style={{
                    borderBottom: activeTab === "gems"
                      ? "3px solid #06B6D4"
                      : "3px solid transparent",
                    backgroundColor: activeTab === "gems"
                      ? "color-mix(in srgb, #06B6D4 15%, transparent)"
                      : "transparent",
                    color: activeTab === "gems"
                      ? "#38BDF8"
                      : "var(--root-color-subtle)",
                  }}
                >
                  <Gem />
                  <span>{t('side_shop.gems')}</span>
                </button>

                {/* 3. Item Premium */}
                <button
                  type="button"
                  onClick={() => setActiveTab("premium")}
                  className="shop-tab-btn"
                  title={t('side_shop.premiumItems.title')}
                  style={{
                    borderBottom: activeTab === "premium"
                      ? "3px solid #F59E0B"
                      : "3px solid transparent",
                    backgroundColor: activeTab === "premium"
                      ? "color-mix(in srgb, #F59E0B 15%, transparent)"
                      : "transparent",
                    color: activeTab === "premium"
                      ? "#FBBF24"
                      : "var(--root-color-subtle)",
                  }}
                >
                  <Crown />
                  <span>{t('side_shop.premiumItems.title')}</span>
                </button>

                {/* 4. Item Diskon */}
                <button
                  type="button"
                  onClick={() => setActiveTab("discount")}
                  className="shop-tab-btn"
                  title={t('side_shop.discountItems.title')}
                  style={{
                    borderBottom: activeTab === "discount"
                      ? "3px solid var(--root-color-danger, #EF4444)"
                      : "3px solid transparent",
                    backgroundColor: activeTab === "discount"
                      ? "color-mix(in srgb, var(--root-color-danger, #EF4444) 15%, transparent)"
                      : "transparent",
                    color: activeTab === "discount"
                      ? "var(--root-color-danger, #EF4444)"
                      : "var(--root-color-subtle)",
                  }}
                >
                  <Tag />
                  <span>{t('side_shop.discountItems.title')}</span>
                </button>

                {/* 5. Iklan Berhadiah */}
                <button
                  type="button"
                  onClick={() => setActiveTab("ads")}
                  className="shop-tab-btn"
                  title={t('side_shop.adItems.title')}
                  style={{
                    borderBottom: activeTab === "ads"
                      ? "3px solid #10B981"
                      : "3px solid transparent",
                    backgroundColor: activeTab === "ads"
                      ? "color-mix(in srgb, #10B981 15%, transparent)"
                      : "transparent",
                    color: activeTab === "ads"
                      ? "#34D399"
                      : "var(--root-color-subtle)",
                  }}
                >
                  <PlaySquare />
                  <span>{t('side_shop.adItems.title')}</span>
                </button>
              </div>

              {/* Area Konten Tab Aktif */}
              <div className="w-full">
                {/* Bar Dompet Akun vs Kas Negara (Model Opsi A) */}
                <div className="mb-3 p-2.5 sm:p-3 rounded-xl bg-slate-900/70 border border-slate-700/60 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs lg:text-sm">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-bold text-slate-400">{t("side_shop.ui.accountWallet")}:</span>
                      <span className="font-extrabold text-amber-300">{walletBalance.neo.toLocaleString(language)} NEO</span>
                      <span className="font-extrabold text-sky-300">{walletBalance.gems.toLocaleString(language)} {t("side_shop.gemUnit")}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-slate-400">
                        {t("side_shop.ui.stateTreasury")}:{" "}
                        <strong className="text-emerald-300">
                          {Math.floor(Number(countryDetail?.anggaran ?? 0)).toLocaleString("id-ID")} NEO
                        </strong>
                      </span>
                      {walletBalance.neo > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsClaimPanelOpen((prev) => !prev);
                            setClaimFeedback(null);
                            if (!claimAmountInput) setClaimAmountInput(String(walletBalance.neo));
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] lg:text-xs font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950 transition"
                        >
                          {isClaimPanelOpen
                            ? t("side_shop.walletClaim.cancel")
                            : t("side_shop.walletClaim.open")}
                        </button>
                      )}
                    </div>
                  </div>

                  {isClaimPanelOpen && walletBalance.neo > 0 && (
                    <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
                      <div className="text-[11px] lg:text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2.5 py-1.5">
                        {t("side_shop.walletClaim.warning")}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={walletBalance.neo}
                          value={claimAmountInput}
                          onChange={(e) => setClaimAmountInput(e.target.value)}
                          placeholder={t("side_shop.walletClaim.amountPlaceholder")}
                          className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs lg:text-sm text-white font-mono"
                        />
                        <div className="flex items-center gap-1">
                          {[
                            { label: "25%", val: Math.max(1, Math.floor(walletBalance.neo * 0.25)) },
                            { label: "50%", val: Math.max(1, Math.floor(walletBalance.neo * 0.5)) },
                            { label: t("side_shop.walletClaim.all"), val: walletBalance.neo },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setClaimAmountInput(String(preset.val))}
                              className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={isClaiming}
                          onClick={() => void handleClaimNeo()}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-xs lg:text-sm font-black text-slate-950"
                        >
                          {isClaiming
                            ? t("side_shop.walletClaim.processing")
                            : t("side_shop.walletClaim.confirm")}
                        </button>
                      </div>
                    </div>
                  )}

                  {claimFeedback && (
                    <div
                      className={`text-xs px-2.5 py-1.5 rounded-lg ${
                        claimFeedback.type === "ok"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : "bg-rose-500/15 text-rose-200 border border-rose-500/30"
                      }`}
                    >
                      {claimFeedback.text}
                    </div>
                  )}
                </div>
                {activeTab === "neo" && <ShopCoinsItems onBuy={handleSelectCoinPackage} />}
                {activeTab === "gems" && <ShopGemsItems onBuy={handleSelectGemPackage} />}
                {activeTab === "premium" && (
                  <PremiumItems onBuy={handleSelectPremiumPackage} />
                )}
                {activeTab === "discount" && (
                  <DiscountItems onBuy={handleSelectDiscountPackage} />
                )}
                {activeTab === "ads" && <AdMenu />}
              </div>
            </div>
          </div>
        </NotebookModalWrapper>,
        document.body
      )}

      {/* Modal Konfirmasi Top Up dengan NotebookModalWrapper sendiri */}
      {isOpen && selectedPackage && mounted && typeof document !== "undefined" && createPortal(
        <NotebookModalWrapper onClose={() => setSelectedPackage(null)} zIndexClass="z-[100000]">
          <div className="root-modal-util-b74379da23 font-sans w-full h-full flex flex-col min-h-0 pointer-events-auto">
            <RootInfoModalHeader
              title={t("side_shop.paymentFlow.confirmTopUp")}
              onClose={() => setSelectedPackage(null)}
              icon={<CreditCard />}
              size="standard"
            />
            <div
              className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 sm:p-3 lg:p-4 min-[1600px]:p-5 flex flex-col"
              style={{
                backgroundColor: "var(--root-color-canvas)",
              }}
            >
              <ShopPaymentFlow
                selectedPackage={selectedPackage}
                onBack={() => setSelectedPackage(null)}
                onWalletSynced={() => setWalletBalance(getCachedServerWallet())}
              />
            </div>
          </div>
        </NotebookModalWrapper>,
        document.body
      )}
    </>
  );
}
