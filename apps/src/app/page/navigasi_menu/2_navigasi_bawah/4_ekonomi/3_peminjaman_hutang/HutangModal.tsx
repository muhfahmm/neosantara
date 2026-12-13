"use client"
import { gameStateStorage } from '@/app/logic/gameStateStorage';
import React, { useState, useEffect, useRef } from "react";
import { CreditCard, ArrowRight, AlertCircle, Info } from "lucide-react";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import { COUNTRIES_DATA } from "../../../../map_system/map-data";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import RootModalSearchToolbar from "@/app/page/root_modals_design_menu/RootModalSearchToolbar";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";

// 🔥 IMPOR TAB TERPISAH
import NegaraLain from "./tab_menu/1_negara_lain";
import LembagaDunia from "./tab_menu/2_lembaga_dunia";
import { isCommunistMultilateralLoanRestricted } from "../7_sistem_ekonomi/logic/nationalizationLogic";
import { markMissionAsClaimable } from "@/app/page/menus/mission/missionModals";
import Riwayat from "./tab_menu/3_riwayat";

// 🔥 IMPOR UTILITAS TAB
import { LoanRecord, renderFlag } from "./tab_menu/utils";
import { processDueLoans } from "./tab_menu/logic/loanRepaymentLogic";
import { calculateCountryGDP } from "@/app/logic/economic_logic/treasuryUpdater";
import {
  getBankSentralLoanSafeLimitBonusPercent,
  getSafeDebtLimitRatio,
} from "@/app/page/bonus_logic";
import { roundNeo } from "@/app/logic/economic_logic/neoCurrency";

// 🔥 IMPOR MODAL KONFIRMASI PINJAMAN
import KonfirmasiPinjamanModalNegaraLain from "./tab_menu/1_negara_lain/konfirmasiPinjamanModals";
import KonfirmasiPinjamanModalLembagaDunia from "./tab_menu/2_lembaga_dunia/konfirmasiPinjamanModals";
import KonfirmasiPinjamanModalRiwayat from "./tab_menu/3_riwayat/modals_menu/konfirmasiPinjamanModals";

// 🔥 IMPOR MODAL BAYAR HUTANG
import BayarHutangModal from "./tab_menu/3_riwayat/modals_menu/BayarHutangModal";
import PenaltyInfoModal from "./tab_menu/3_riwayat/modals_menu/PenaltyInfoModal";
import GeneralPenaltyModal from "./tab_menu/3_riwayat/modals_menu/GeneralPenaltyModal";
import LoanInfoModal from "./LoanInfoModal";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail: any;
  setCountryDetail: (detail: any) => void;
  currentDate?: Date;
  resetTrigger?: number;
}

const LOAN_STORAGE_KEY = "hutangModalLoanSources";
const LOAN_STORAGE_REFRESH_KEY = "hutangModalLoanSourcesLastRefresh";
const LOAN_TERMS = [90, 120, 180, 240, 360];
const MIN_INTEREST = 2.0;
const MAX_INTEREST = 7.5;
const MIN_LOAN = 10_000;
const MAX_LOAN = 100_000;
const LOAN_STEP = 5_000;
const RANDOM_LOAN_COUNT = 10;

const getFlagEmoji = (iso: string) => {
  const cleaned = String(iso || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (cleaned.length !== 2) return null;
  const codePoints = cleaned.split("").map((char) => 127397 + char.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};

const formatCountryName = (name: string) => {
  return name
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const randomInterest = () => Number((MIN_INTEREST + Math.random() * (MAX_INTEREST - MIN_INTEREST)).toFixed(1));
const randomLoan = () => Math.floor(Math.random() * ((MAX_LOAN - MIN_LOAN) / LOAN_STEP + 1)) * LOAN_STEP + MIN_LOAN;
const randomTerm = () => LOAN_TERMS[Math.floor(Math.random() * LOAN_TERMS.length)];

const shuffleArray = (array: any[]) => {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const generateLoanSources = () => {
  const validCountries = COUNTRIES_DATA.filter((country) => country.country && country.iso && country.iso.length === 2);

  const loanSources = validCountries.map((country, index) => ({
    id: country.id ?? index,
    name: formatCountryName(country.country),
    iso: country.iso.toLowerCase(),
    flag: getFlagEmoji(country.iso || country.iso?.toString()),
    interest: randomInterest(),
    maxLoan: randomLoan(),
    term: randomTerm(),
  }));

  return shuffleArray(loanSources).slice(0, RANDOM_LOAN_COUNT);
};

// Lembaga Multilateral
// 🔥 DEFINISIKAN TIPE DATA PINJAMAN

export default function HutangModal({ isOpen, onClose, countryDetail, setCountryDetail, currentDate, resetTrigger }: ModalProps) {
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<"bilateral" | "multilateral" | "history">("bilateral");
  const [countrySearchQuery, setCountrySearchQuery] = useState("");
  const [loanSources, setLoanSources] = useState<any[]>([]);
  const initialLoanLoadRef = useRef(true);

  // State untuk menampung data pinjaman yang diklik sebelum konfirmasi
  const [pendingLoan, setPendingLoan] = useState<any>(null);

  // 🔥 STATE BARU: Untuk modal pembayaran manual
  const [pendingPaymentLoan, setPendingPaymentLoan] = useState<LoanRecord | null>(null);
  // STATE: untuk menampilkan detail denda
  const [penaltyInfoLoan, setPenaltyInfoLoan] = useState<LoanRecord | null>(null);
  // STATE: general penalty modal open from header
  const [isGeneralPenaltyOpen, setIsGeneralPenaltyOpen] = useState(false);
  const [isLoanInfoOpen, setIsLoanInfoOpen] = useState(false);

  const parseIdDate = (dateString: string) => {
    const parts = String(dateString).split("/").map((part) => Number(part));
    if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
      return new Date(dateString);
    }
    const [day, month, year] = parts;
    return new Date(year, month - 1, day, 0, 0, 0, 0);
  };

  const formatIdDate = (date: Date) => {
    return date.toLocaleDateString(language);
  };

  const addDays = (date: Date, days: number) => {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  };

  useEffect(() => {
    if (!isOpen || !currentDate || !countryDetail) return;

    const riwayatPinjaman: LoanRecord[] = Array.isArray(countryDetail?.pinjamanList) ? countryDetail.pinjamanList : [];
    if (riwayatPinjaman.length === 0) return;

    const initialCash = Number(countryDetail.anggaran) || 0;

    // Urutkan hutang berdasarkan tanggal jatuh tempo paling dekat
    const sortedLoans = [...riwayatPinjaman].sort((a, b) => {
      const dateA = parseIdDate(a.returnDate);
      const dateB = parseIdDate(b.returnDate);
      return dateA.getTime() - dateB.getTime();
    });

    const { nextLoanList, availableCash, updatedTotalHutang, updated } = processDueLoans(
      sortedLoans,
      currentDate instanceof Date ? new Date(currentDate) : new Date(currentDate),
      initialCash
    );

    if (!updated) return;

    setCountryDetail({
      ...countryDetail,
      anggaran: Math.max(0, availableCash),
      totalHutang: Math.max(0, updatedTotalHutang),
      pinjamanList: nextLoanList,
    });
    if (updatedTotalHutang <= 0) {
      markMissionAsClaimable("hutang_lunas");
    }
  }, [isOpen, currentDate, countryDetail, setCountryDetail]);

  // 🔥 FUNGSI BAYAR MANUAL SEBELUM JATUH TEMPO
  const handleManualPaymentConfirm = () => {
    if (!pendingPaymentLoan) return;

    const loan = pendingPaymentLoan;
    const paymentAmount = Math.min(kasNegara, loan.totalRepayment);

    // Hitung data baru
    const newPaidAmount = (loan.paidAmount || 0) + paymentAmount;
    const newTotalRepayment = loan.totalRepayment - paymentAmount;
    const newAnggaran = kasNegara - paymentAmount;

    let newPinjamanList = [...riwayatPinjaman];
    
    if (newTotalRepayment <= 0) {
      // 🔥 Jika lunas, jangan hapus. Ubah status jadi "Lunas" & set totalRepayment 0
      const index = newPinjamanList.findIndex((l: LoanRecord) => l.id === loan.id);
      if (index !== -1) {
        newPinjamanList[index] = {
          ...loan,
          status: "Lunas",
          paidAmount: newPaidAmount,
          totalRepayment: 0,
        };
      }
    } else {
      // 🔥 Jika bayar sebagian, update datanya
      const index = newPinjamanList.findIndex((l: LoanRecord) => l.id === loan.id);
      if (index !== -1) {
        newPinjamanList[index] = {
          ...loan,
          paidAmount: newPaidAmount,
          totalRepayment: newTotalRepayment,
        };
      }
    }

    // Total hutang baru (hanya dari pinjaman Aktif)
    const newTotalHutang = newPinjamanList
      .filter((l: LoanRecord) => l.status !== "Lunas")
      .reduce((sum, l) => sum + (l.totalRepayment || 0), 0);

    setCountryDetail({
      ...countryDetail,
      anggaran: Math.max(0, newAnggaran),
      totalHutang: Math.max(0, newTotalHutang),
      pinjamanList: newPinjamanList,
    });
    if (newTotalHutang <= 0) {
      markMissionAsClaimable("hutang_lunas");
    }

    // Tutup modal
    setPendingPaymentLoan(null);
  };

  useEffect(() => {
    const loadLoanSources = () => {
      if (typeof window === "undefined") return;

      const isLoanSourceValid = (item: any) => {
        return (
          item &&
          typeof item.iso === "string" &&
          item.iso.length === 2 &&
          typeof item.flag === "string" &&
          item.flag.length > 0 &&
          typeof item.name === "string" &&
          typeof item.interest === "number" &&
          typeof item.maxLoan === "number" &&
          typeof item.term === "number"
        );
      };

      const enrichItemIso = (item: any) => {
        if (item && item.iso) return item;
        const matched = COUNTRIES_DATA.find(
          (c) => c.country && c.country.toLowerCase() === (item.name || "").toLowerCase()
        );
        return {
          ...item,
          iso: matched?.iso ? matched.iso.toLowerCase() : ""
        };
      };

      try {
        const storedSources = gameStateStorage.getItem(LOAN_STORAGE_KEY);
        const storedRefresh = gameStateStorage.getItem(LOAN_STORAGE_REFRESH_KEY);
        const now = currentDate instanceof Date ? currentDate : new Date();

        if (storedSources && storedRefresh) {
          const lastRefresh = new Date(storedRefresh);
          if (
            !Number.isNaN(lastRefresh.getTime()) &&
            lastRefresh.getFullYear() === now.getFullYear() &&
            lastRefresh.getMonth() === now.getMonth()
          ) {
            const parsedSources = JSON.parse(storedSources);
            if (Array.isArray(parsedSources) && parsedSources.length === RANDOM_LOAN_COUNT) {
              const enrichedSources = parsedSources.map(enrichItemIso);
              if (enrichedSources.every(isLoanSourceValid)) {
                setLoanSources(enrichedSources);
                gameStateStorage.setItem(LOAN_STORAGE_KEY, JSON.stringify(enrichedSources));
                return;
              }
            }
          }
        }
      } catch (err) {
        console.warn("Failed to load sumber pinjaman from gameStateStorage:", err);
      }

      const generatedSources = generateLoanSources();
      setLoanSources(generatedSources);
      if (typeof window !== "undefined") {
        gameStateStorage.setItem(LOAN_STORAGE_KEY, JSON.stringify(generatedSources));
        gameStateStorage.setItem(LOAN_STORAGE_REFRESH_KEY, (currentDate instanceof Date ? currentDate : new Date()).toISOString());
      }
    };

    loadLoanSources();
    initialLoanLoadRef.current = false;
  }, [resetTrigger, currentDate]);

  if (!isOpen) return null;

  const kasNegara = countryDetail?.anggaran || 0;
  const totalHutang = countryDetail?.totalHutang || 0;
  const riwayatPinjaman: LoanRecord[] = Array.isArray(countryDetail?.pinjamanList) ? countryDetail.pinjamanList : [];
  const isMultilateralLoanRestricted = isCommunistMultilateralLoanRestricted(
    countryDetail?.ideology,
    countryDetail?.sector_nationalization
  );

  const realGDP = calculateCountryGDP(countryDetail) || Number(countryDetail?.pdb) || 500_000;
  const debtRatio = realGDP > 0 ? Math.min(100, Math.round((totalHutang / realGDP) * 100)) : 0;

  // Logika Peminjaman
  const confirmBorrow = () => {
    if (!pendingLoan) return;
    const source = pendingLoan;
    if (
      source.type === "multilateral" &&
      isCommunistMultilateralLoanRestricted(countryDetail?.ideology, countryDetail?.sector_nationalization)
    ) {
      setPendingLoan(null);
      return;
    }
    const now = currentDate instanceof Date ? new Date(currentDate) : new Date();
    const isMultilateral = source.type === "multilateral";

    const borrowAmount = roundNeo(isMultilateral ? Number(source.requestedAmount || source.maxLoan) : source.maxLoan);
    const borrowTerm = isMultilateral ? Number(source.requestedTerm || source.term) : source.term;
    const totalYangHarusDibayar = roundNeo(borrowAmount + borrowAmount * (source.interest / 100));
    const returnDate = formatIdDate(addDays(now, borrowTerm));

    const newLoanRecord: LoanRecord = {
      id: Date.now(),
      source: source.name,
      iso: source.iso || null,
      amount: borrowAmount,
      interest: source.interest,
      term: borrowTerm,
      type: isMultilateral ? "multilateral" : "bilateral",
      status: "Aktif",
      totalRepayment: totalYangHarusDibayar,
      paidAmount: 0,
      accumulatedPenalty: 0,
      missedMonths: 0,
      date: formatIdDate(now),
      returnDate: returnDate,
    };

    const nextCooldowns = {
      ...(countryDetail?.loanCooldowns || {}),
      ...(isMultilateral ? { [source.id]: now.toISOString() } : {}),
    };

    setCountryDetail({
      ...countryDetail,
      anggaran: kasNegara + borrowAmount,
      totalHutang: totalHutang + totalYangHarusDibayar,
      pinjamanList: [newLoanRecord, ...riwayatPinjaman],
      loanCooldowns: nextCooldowns,
    });
    markMissionAsClaimable(isMultilateral ? "pinjam_bank" : "pinjam_negara");

    setPendingLoan(null);
  };

  const cancelBorrow = () => setPendingLoan(null);

  return (
    <>
      {!isLoanInfoOpen && (
      <NotebookModalWrapper onClose={onClose} frameClassName="loan-modal-frame">
        <div className="root-modal-util-b74379da23">

          <RootInfoModalHeader
            title={t("navigation_economy_loans.title")}
            onClose={onClose}
            size="standard"
            icon={<CreditCard aria-hidden="true" />}
            actions={
            <button
              type="button"
              onClick={() => setIsLoanInfoOpen(true)}
              title={t("navigation_economy_loans.infoButton")}
              aria-label={t("navigation_economy_loans.infoButton")}
              className="root-modal-info-button root-modal-util-1697100c43"
            >
              <Info aria-hidden="true" />
            </button>
            }
          />

        {/* Body Content */}
        <div className="loan-modal-content min-h-0 flex-1 overflow-y-auto px-3.5 pb-3.5 lg:px-5 lg:pb-5 2xl:px-8 2xl:pb-8 bg-root-canvas/80 relative z-10 custom-scrollbar">
          
          <div className="loan-modal-summary mb-3.5 space-y-3 lg:mb-5 lg:space-y-4 2xl:mb-6">
            <RootModalSearchToolbar
              layout="inline"
              className="loan-modal-controls xl:!justify-between"
              tabsClassName="loan-modal-tabs xl:!w-fit xl:!flex-none"
              searchContainerClassName="loan-modal-search xl:!w-[35%] xl:!flex-none"
              showSearch={activeTab === "bilateral"}
              items={[
                { label: t("navigation_economy_loans.tabs.bilateral"), isActive: activeTab === "bilateral", onClick: () => setActiveTab("bilateral") },
                { label: t("navigation_economy_loans.tabs.multilateral"), isActive: activeTab === "multilateral", onClick: () => setActiveTab("multilateral") },
                { label: t("navigation_economy_loans.tabs.history"), isActive: activeTab === "history", onClick: () => setActiveTab("history") },
              ]}
              searchValue={countrySearchQuery}
              onSearchChange={setCountrySearchQuery}
              searchPlaceholder={t("navigation_economy_loans.search.placeholder")}
              searchAriaLabel={t("navigation_economy_loans.search.ariaLabel")}
            />

            <div className="loan-modal-stat-grid grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-2.5">
              <div className={`loan-modal-stat-card flex min-w-0 flex-col justify-center border border-root-accent/30 bg-root-surface p-2.5 lg:p-3 ${rootBorderRadius.card}`}>
                <h4 className={`${rootModalTypography.label} loan-modal-stat-label mb-1 text-[11px] lg:text-xs`}>{t("navigation_economy_loans.summary.debtRatio")}</h4>
                <div className="loan-modal-debt-ratio flex justify-between items-end gap-2 mb-1.5">
                  <span className="text-lg lg:text-xl font-black text-root-accent">{debtRatio}%</span>
                  <div className="text-[9px] lg:text-[11px] font-bold text-right flex items-center gap-1">
                    <span className="text-root-subtle">{t("navigation_economy_loans.summary.safeLimit")}</span>
                    {getBankSentralLoanSafeLimitBonusPercent(countryDetail) > 0 ? (
                      <span className="flex items-center gap-1">
                        <span className="line-through text-rose-400 opacity-80">60%</span>
                        <span className="text-root-accent font-black">
                          {getSafeDebtLimitRatio(countryDetail)}%
                        </span>
                      </span>
                    ) : (
                      <span className="text-root-subtle">60%</span>
                    )}
                  </div>
                </div>
                <div className="h-2 bg-root-canvas border border-root-accent/20 rounded-full overflow-hidden">
                  {(() => {
                    const safeLimit = getSafeDebtLimitRatio(countryDetail);
                    const dangerLimit = safeLimit + 20;
                    return (
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          debtRatio > dangerLimit ? "bg-rose-500" : debtRatio > safeLimit ? "bg-amber-500" : "bg-emerald-500"
                        }`}
                        style={{ width: `${debtRatio}%` }}
                      />
                    );
                  })()}
                </div>
              </div>

              <div className={`loan-modal-stat-card loan-modal-total-card flex min-w-0 flex-col justify-center border border-root-accent/30 bg-root-surface p-2.5 lg:p-3 ${rootBorderRadius.card}`}>
                <span className={`${rootModalTypography.sectionTitle} text-xs lg:text-sm`}>{t("navigation_economy_loans.summary.totalDebt")}</span>
                <span className="text-sm lg:text-base font-black text-rose-400 mt-0.5 break-words">{totalHutang.toLocaleString(language, { maximumFractionDigits: 0 })} NEO</span>
              </div>
            </div>
          </div>

          {/* Section 3: Content based on Tab */}
          {activeTab === "bilateral" && (
            <NegaraLain
              loanSources={loanSources}
              renderFlag={renderFlag}
              setPendingLoan={setPendingLoan}
              searchQuery={countrySearchQuery}
            />
          )}

          {activeTab === "multilateral" && (
            <LembagaDunia
              setPendingLoan={setPendingLoan}
              loanCooldowns={countryDetail?.loanCooldowns}
              currentDate={currentDate}
              isLoanRestricted={isMultilateralLoanRestricted}
            />
          )}
          {activeTab === "history" && (
            <Riwayat
              loanHistory={riwayatPinjaman}
              setPendingPaymentLoan={setPendingPaymentLoan}
              // supply setter so Riwayat can open penalty info modal
              setPenaltyInfoLoan={setPenaltyInfoLoan}
              setGeneralPenaltyOpen={setIsGeneralPenaltyOpen}
            />
          )}
        </div>
        </div>
      </NotebookModalWrapper>
      )}
      <LoanInfoModal
        isOpen={isLoanInfoOpen}
        onClose={() => setIsLoanInfoOpen(false)}
      />

      {/* 🔥 RENDER MODAL BAYAR HUTANG */}
      {pendingPaymentLoan && (
        <BayarHutangModal
          isOpen={!!pendingPaymentLoan}
          onClose={() => setPendingPaymentLoan(null)}
          onConfirm={handleManualPaymentConfirm}
          loanSource={pendingPaymentLoan.source}
          paymentAmount={Math.min(kasNegara, pendingPaymentLoan.totalRepayment)}
          currentMoney={kasNegara}
          iso={pendingPaymentLoan.iso ?? (pendingPaymentLoan.type === "multilateral" ? "un" : null)}
        />
      )}

      {/* Penalty info modal */}
      <PenaltyInfoModal
        isOpen={!!penaltyInfoLoan}
        onClose={() => setPenaltyInfoLoan(null)}
        loan={penaltyInfoLoan}
      />

      {/* General penalty explanation modal (header info) */}
      <GeneralPenaltyModal
        isOpen={isGeneralPenaltyOpen}
        onClose={() => setIsGeneralPenaltyOpen(false)}
      />

      {/* Modal Konfirmasi Peminjaman Baru */}
      {pendingLoan && activeTab === "bilateral" && (
        <KonfirmasiPinjamanModalNegaraLain
          isOpen={!!pendingLoan}
          onClose={cancelBorrow}
          onConfirm={confirmBorrow}
          loanSource={pendingLoan.name}
          iso={pendingLoan.iso}
          maxLoan={pendingLoan.maxLoan}
          interest={pendingLoan.interest}
          term={pendingLoan.term}
          totalPayment={pendingLoan.maxLoan + (pendingLoan.maxLoan * (pendingLoan.interest / 100))}
          currentMoney={kasNegara}
        />
      )}

      {pendingLoan && activeTab === "multilateral" && (
        <KonfirmasiPinjamanModalLembagaDunia
          isOpen={!!pendingLoan}
          onClose={cancelBorrow}
          onConfirm={confirmBorrow}
          loanSource={pendingLoan.name}
          iso={pendingLoan.iso}
          maxLoan={pendingLoan.maxLoan}
          interest={pendingLoan.interest}
          term={pendingLoan.term}
          totalPayment={pendingLoan.maxLoan + (pendingLoan.maxLoan * (pendingLoan.interest / 100))}
          currentMoney={kasNegara}
        />
      )}

      {pendingLoan && activeTab === "history" && (
        <KonfirmasiPinjamanModalRiwayat
          isOpen={!!pendingLoan}
          onClose={cancelBorrow}
          onConfirm={confirmBorrow}
          loanSource={pendingLoan.name}
          iso={pendingLoan.iso}
          maxLoan={pendingLoan.maxLoan}
          interest={pendingLoan.interest}
          term={pendingLoan.term}
          totalPayment={pendingLoan.maxLoan + (pendingLoan.maxLoan * (pendingLoan.interest / 100))}
          currentMoney={kasNegara}
        />
      )}
    </>
  );
}