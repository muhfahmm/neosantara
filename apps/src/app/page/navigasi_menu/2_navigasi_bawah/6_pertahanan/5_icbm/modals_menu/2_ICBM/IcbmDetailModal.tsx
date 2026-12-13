"use client"
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useEffect, useState } from "react";
import { Rocket, ArrowUp, Plus, Clock } from "lucide-react";
import NotebookModalWrapper from "../../../../NotebookModalWrapper";
import { fetchBuildingMetadata } from "@/lib/buildingMetadata";
import { calculateProductionIncrement, formatDate, getDaysElapsed } from "@/app/logic/production_logic";
import ConfirmBuildIcbmModal from "./ConfirmBuildIcbmModal";
import IcbmInsufficientFundsModal from "./IcbmInsufficientFundsModal";
import { formatIcbmDate, useIcbmMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useIcbmMenuTranslation";

interface IcbmDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail: any;
  currentDate?: string | Date;
  onGotoProduction?: (tab: string, key: string) => void;
  onIcbmBuild?: (task: { quantity: number; startDate: string; endDate: string }) => void;
  // handler to open Pinjaman & Hutang
  onOpenDebt?: () => void;
  // allow child to update country detail directly for immediate UI updates
  setCountryDetail?: (updater: any) => void;
}

export default function IcbmDetailModal({ isOpen, onClose, countryDetail, currentDate, onGotoProduction, onIcbmBuild, onOpenDebt, setCountryDetail }: IcbmDetailModalProps) {
  const { language, translate } = useIcbmMenuTranslation();
  const [metadata, setMetadata] = useState<Record<string, any>>({});
  
  // 🔥 State untuk Kuantitas (Gambar ke-2)
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
      if (!isOpen) return;
      fetchBuildingMetadata()
        .then((data) => setMetadata(data || {}))
        .catch(() => setMetadata({}));
    }, [isOpen]);

    const currentCash = Number(countryDetail?.anggaran) || 0;
    const uraniumBuildingCount = Number(countryDetail?.uranium) || 0;
    const uraniumStock = Number(countryDetail?.inventory_uranium) || 0;
    const uraniumProductionPerUnit = Number(metadata?.uranium?.produksi) || 0;

    // compute production total consistent with ProduksiModal.calculateProductionAmount
    const safeDateString = (() => {
      if (!currentDate) return formatDate(new Date());
      if (typeof currentDate === 'string') return currentDate;
      if (currentDate instanceof Date && !isNaN(currentDate.getTime())) return formatDate(currentDate);
      return formatDate(new Date());
    })();
    const buildDateKey = `build_date_uranium`;
    const buildDate = countryDetail?.[buildDateKey] || safeDateString;
    const totalProd = calculateProductionIncrement(uraniumProductionPerUnit, uraniumBuildingCount, buildDate, safeDateString);
    const daysElapsed = getDaysElapsed(buildDate, safeDateString);
    const consumptionPerPlant = 1; // uranium consumption per plant per day
    const totalCons = (Number(countryDetail?.pembangkit_listrik_tenaga_nuklir) || 0) * consumptionPerPlant * daysElapsed;
    const uraniumNet = Math.max(0, uraniumStock + totalProd - totalCons);

    const cashCostPerUnit = 25000;
    const uraniumCostPerUnit = 1;
    const buildDurationPerUnitDays = 30;
    const totalCashCost = cashCostPerUnit * quantity;
    const totalUraniumCost = uraniumCostPerUnit * quantity;
    const totalBuildDays = buildDurationPerUnitDays * quantity;

    const completionDate = (() => {
      const baseDate = new Date(`${safeDateString}T00:00:00`);
      baseDate.setDate(baseDate.getDate() + totalBuildDays);
      return formatIcbmDate(baseDate, language);
    })();

    const completionIso = (() => {
      const baseDate = new Date(`${safeDateString}T00:00:00`);
      baseDate.setDate(baseDate.getDate() + totalBuildDays);
      return baseDate.toISOString().slice(0, 10);
    })();

  const [isConfirmBuildOpen, setIsConfirmBuildOpen] = useState(false);
  const [isInsufficientFundsOpen, setIsInsufficientFundsOpen] = useState(false);

  if (!isOpen) return null;

  // 🔥 Fungsi pembantu untuk tombol kuantitas
  const handleSetQuantity = (val: number) => {
    setQuantity(Math.max(1, val));
  };

  const handleBuildClick = () => {
    if (currentCash < totalCashCost) {
      setIsInsufficientFundsOpen(true);
      return;
    }
    setIsConfirmBuildOpen(true);
  };

  const handleConfirmBuild = () => {
    const task = {
      quantity,
      startDate: safeDateString,
      endDate: completionIso,
    };

    // Deduct resources immediately if parent provided setter (ensures UI updates)
    if (setCountryDetail) {
      const cashCostPerUnit = 25000;
      const uraniumCostPerUnit = 1;
      const totalCashCost = cashCostPerUnit * quantity;
      const totalUraniumCost = uraniumCostPerUnit * quantity;

      setCountryDetail((prev: any) => {
        const prevAnggaran = Number(prev?.anggaran) || 0;
        const prevUraniumStock = Number(prev?.inventory_uranium) || 0;
        const userCountryName = prev?.country || prev?.nama || "";
        const existingPending = Array.isArray(prev?.pending_notifications) ? prev.pending_notifications : [];
        const titleKey = "navigation_icbm_menu.build.notificationTitle";
        const senderKey = "navigation_icbm_menu.build.notificationSender";
        const messageKey = "navigation_icbm_menu.build.notificationMessage";
        const effectTextKey = "navigation_icbm_menu.build.notificationEffect";
        const titleParams = { count: quantity };
        const messageParams = {
          count: quantity,
          country: userCountryName,
          startDate: formatIcbmDate(safeDateString, language),
          endDate: completionDate,
        };
        const effectTextParams = { date: completionDate };

        const icbmNotif = {
          id: `icbm-build-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          title: translate("build.notificationTitle", titleParams),
          titleKey,
          titleParams,
          sender: translate("build.notificationSender"),
          senderKey,
          message: translate("build.notificationMessage", messageParams),
          messageKey,
          messageParams,
          timestamp: safeDateString,
          type: 'peringkat',
          value: 0,
          isRead: false,
          tradeType: 'icbm_dimulai',
          endDateStr: completionIso,
          effectText: translate("build.notificationEffect", effectTextParams),
          effectTextKey,
          effectTextParams,
          isHandled: false,
        };

        return {
          ...(prev || {}),
          anggaran: Math.max(0, prevAnggaran - totalCashCost),
          inventory_uranium: Math.max(0, prevUraniumStock - totalUraniumCost),
          icbmBuildTask: task,
          pending_notifications: [icbmNotif, ...existingPending],
        };
      });
    }

    if (onIcbmBuild) onIcbmBuild(task);
    setIsConfirmBuildOpen(false);
    onClose();
  };


  return (
    <>
      {/* Modal Utama ICBM Strategis (disembunyikan saat modal konfirmasi / dana tidak cukup muncul) */}
      {!(isConfirmBuildOpen || isInsufficientFundsOpen) && (
        <NotebookModalWrapper onClose={onClose}>
          <div className="root-modal-util-b74379da23">
            
            <div className="satisfaction-modal-header root-modal-util-9462ce2345">
              <div className="satisfaction-modal-header-main root-modal-util-020752a5a2 no-scrollbar">
                <div className="root-modal-util-08dfbca033">
                  <div className="root-modal-util-739d92b232">
                    <Rocket aria-hidden="true" className="root-modal-util-d252947d10 text-rose-500 animate-pulse" />
                  </div>
                  <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d">
                    {translate("build.title")}
                  </h2>
                </div>
              </div>
              <div className="root-modal-util-08dfbca033">
                <SharedModalCloseButton onClick={onClose} />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-root-surface relative z-10 custom-scrollbar">
              <div className="w-full max-w-3xl mx-auto space-y-4 sm:space-y-5">
                <div className="text-center space-y-3">
                  <div className="p-4 sm:p-5 rounded-full bg-root-canvas border border-root-accent/30 inline-flex items-center justify-center mx-auto shadow-md">
                    <Rocket className="w-12 h-12 sm:w-14 sm:h-14 text-rose-500" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-root-text">{translate("build.budgetAndUranium")}</p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-root-accent/20 bg-root-canvas p-4 sm:p-5">
                    <h3 className="text-[10px] sm:text-xs font-black text-root-subtle uppercase tracking-wider mb-2">{translate("build.uraniumStock")}</h3>
                    <div className="text-lg sm:text-xl font-black leading-tight text-amber-400 break-words">{uraniumStock.toLocaleString(language, { maximumFractionDigits: 0 })}</div>
                  </div>
                  <div className="rounded-2xl border border-root-accent/20 bg-root-canvas p-4 sm:p-5">
                    <h3 className="text-[10px] sm:text-xs font-black text-root-subtle uppercase tracking-wider mb-2">{translate("build.completionDate")}</h3>
                    <div className="text-lg sm:text-xl font-black leading-tight text-emerald-400 break-words">{completionDate}</div>
                  </div>
                </div>

                {/* KUANTITAS & BANGUN */}
                <div className="bg-root-canvas border border-root-accent/20 rounded-2xl p-4 sm:p-5 mt-2">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
                    
                    {/* Kuantitas */}
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
                      <span className="whitespace-nowrap text-[11px] sm:text-xs font-bold text-root-text">{translate("build.quantity")}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={quantity}
                          onChange={(e) => handleSetQuantity(parseInt(e.target.value) || 1)}
                          className="w-20 sm:w-24 rounded-xl border border-root-accent/30 bg-root-surface px-2 sm:px-3 py-2 text-center font-bold text-root-accent shadow-sm focus:border-root-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] text-xs sm:text-sm"
                        />
                        <button
                          onClick={() => handleSetQuantity(quantity + 1)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-root-surface border border-root-accent/30 text-root-accent hover:bg-root-accent hover:text-root-canvas transition-colors cursor-pointer"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleSetQuantity(quantity + 10)}
                          className="flex h-9 items-center justify-center rounded-xl bg-root-surface border border-root-accent/30 px-2 sm:px-3 text-[10px] sm:text-xs font-bold text-root-accent hover:bg-root-accent hover:text-root-canvas transition-colors cursor-pointer"
                        >
                          +10
                        </button>
                      </div>
                    </div>

                    <div className="flex w-full min-w-0 flex-col gap-3 lg:w-auto lg:flex-1 lg:flex-row lg:items-center lg:gap-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center lg:gap-3">
                        <div className="flex shrink-0 flex-col gap-1 text-[10px] font-bold text-rose-400">
                          <span className="whitespace-nowrap">-{totalCashCost.toLocaleString(language, { maximumFractionDigits: 0 })} NEO</span>
                          <span className="whitespace-nowrap">-{totalUraniumCost} {translate("common.uranium")}</span>
                        </div>
                        <div className="flex min-w-0 flex-1 items-center">
                          <button
                            onClick={handleBuildClick}
                            className="flex w-full min-w-0 items-center justify-center gap-1.5 rounded-xl bg-root-accent px-3 py-2.5 text-[10px] font-black uppercase text-root-canvas shadow-md transition-all hover:bg-root-accent/80 active:scale-95 sm:gap-2 sm:px-4 sm:text-xs cursor-pointer"
                          >
                            <Clock className="h-4 w-4 text-root-canvas" />
                            <span className="whitespace-nowrap">{translate("build.build")}</span>
                            <span className="whitespace-nowrap rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-black text-root-canvas">{translate("build.days", { count: totalBuildDays.toLocaleString(language) })}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {/* END BAGIAN */}

              </div>
            </div>
          </div>
        </NotebookModalWrapper>
      )}

      {/* Render child modal di root level agar z-index & event click tidak terhalang */}
      <IcbmInsufficientFundsModal
        isOpen={isInsufficientFundsOpen}
        onClose={() => setIsInsufficientFundsOpen(false)}
        currentBudget={currentCash}
        requiredBudget={totalCashCost}
        onOpenDebt={onOpenDebt}
      />
      <ConfirmBuildIcbmModal
        isOpen={isConfirmBuildOpen}
        onClose={() => setIsConfirmBuildOpen(false)}
        onConfirm={handleConfirmBuild}
        quantity={quantity}
        totalCashCost={totalCashCost}
        totalUraniumCost={totalUraniumCost}
        totalBuildDays={totalBuildDays}
        completionDate={completionDate}
      />
    </>
  );
}