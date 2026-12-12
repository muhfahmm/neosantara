'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Gem,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { fetchWithFirebaseAuth } from '@/lib/firebaseClient';
import { resolveApiUrl } from '@/lib/apiHelper';
import { localizeApiError, type ApiErrorResponse } from '@/lib/apiErrors';
import { syncServerWalletToGame } from './shopWalletSync';
import { markPremiumItemOwned, type PremiumItemId } from './premiumItemsStorage';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';

export type PaymentTypeOption = 'qris' | 'gopay' | 'shopeepay' | 'bank_transfer';
export type BankOption = 'bca' | 'bni' | 'bri' | 'permata' | 'cimb';

export interface SelectedShopPackage {
  packageId: string;
  itemType: 'neo' | 'gems' | 'premium';
  name: string;
  amount: number;
  bonus: number;
  idrPrice: number;
}

interface ClientPaymentPayload {
  paymentType: PaymentTypeOption;
  bank?: BankOption;
  qrString?: string;
  qrImageUrl?: string;
  vaNumber?: string;
  vaBank?: string;
  deeplinkUrl?: string;
  expiryTime?: string;
}

interface OrderStateResponse {
  orderId: string;
  packageId: string;
  itemType: 'neo' | 'gems' | 'premium';
  amount: number;
  bonus: number;
  grossAmount: number;
  status: string;
  credited?: boolean;
  expiresAt?: string | null;
  payment: ClientPaymentPayload | null;
}

interface ShopPaymentFlowProps {
  selectedPackage: SelectedShopPackage;
  onBack: () => void;
  onWalletSynced?: () => void;
}

const BANKS: ReadonlyArray<{ id: BankOption; short: string }> = [
  { id: 'bca', short: 'BCA' },
  { id: 'bni', short: 'BNI' },
  { id: 'bri', short: 'BRI' },
  { id: 'permata', short: 'Permata' },
  { id: 'cimb', short: 'CIMB' },
];

const PAYMENT_METHODS: ReadonlyArray<{
  id: PaymentTypeOption;
  translationKey: string;
  icon: typeof QrCode;
}> = [
  { id: 'qris', translationKey: 'qris', icon: QrCode },
  { id: 'gopay', translationKey: 'gopay', icon: Smartphone },
  { id: 'shopeepay', translationKey: 'shopeepay', icon: Smartphone },
  { id: 'bank_transfer', translationKey: 'bankTransfer', icon: Building2 },
];

const TERMINAL_SUCCESS = new Set(['settlement', 'capture']);
const TERMINAL_FAILED = new Set(['expire', 'cancel', 'deny', 'failure']);
const POLL_INTERVAL_MS = 4000;

function formatIdr(value: number, language: string): string {
  return `Rp ${value.toLocaleString(language)}`;
}

function formatCountdown(targetIso?: string | null): string {
  if (!targetIso) return '--:--';
  const diffMs = new Date(targetIso).getTime() - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return '00:00';
  const totalSec = Math.floor(diffMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ShopPaymentFlow({
  selectedPackage,
  onBack,
  onWalletSynced,
}: ShopPaymentFlowProps) {
  const { t, language } = useLanguage();
  const isPlayStoreBuild = process.env.NEXT_PUBLIC_PLAY_STORE_BUILD === '1';

  const [paymentType, setPaymentType] = useState<PaymentTypeOption>('qris');
  const [bank, setBank] = useState<BankOption>('bca');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [qrLoadFailed, setQrLoadFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderStateResponse | null>(null);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<string>('--:--');

  const submitLockRef = useRef(false);

  const checkOrderStatus = useCallback(
    async (orderId: string, manual = false) => {
      if (manual) setIsCheckingStatus(true);
      try {
        const res = await fetchWithFirebaseAuth(
          resolveApiUrl(`/api/shop/order/${encodeURIComponent(orderId)}`),
          { method: 'GET', cache: 'no-store' },
        );
        if (!res.ok) return;
        const latest = (await res.json()) as OrderStateResponse;
        setOrder(latest);
        if (TERMINAL_SUCCESS.has(latest.status)) {
          if (latest.itemType === 'premium' && latest.packageId.startsWith('premium_')) {
            const premiumId = latest.packageId.slice('premium_'.length) as PremiumItemId;
            markPremiumItemOwned(premiumId);
          }
          await syncServerWalletToGame();
          onWalletSynced?.();
        }
      } catch {
        // Polling berikutnya akan mencoba lagi
      } finally {
        if (manual) setIsCheckingStatus(false);
      }
    },
    [onWalletSynced],
  );

  // Hitung mundur masa berlaku pembayaran
  useEffect(() => {
    if (!order?.expiresAt || TERMINAL_SUCCESS.has(order.status) || TERMINAL_FAILED.has(order.status)) {
      return;
    }
    const update = () => setCountdown(formatCountdown(order.expiresAt));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [order?.expiresAt, order?.status]);

  // Polling status pesanan tiap 4 detik; berhenti otomatis saat selesai/expired/unmount
  useEffect(() => {
    if (!order?.orderId) return;
    if (TERMINAL_SUCCESS.has(order.status) || TERMINAL_FAILED.has(order.status)) {
      return;
    }

    let cancelled = false;
    const intervalId = window.setInterval(() => {
      if (!cancelled) {
        void checkOrderStatus(order.orderId, false);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [order?.orderId, order?.status, checkOrderStatus]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 2000);
    } catch {
      setErrorMessage(t('side_shop.paymentFlow.errors.clipboardFailed'));
    }
  };

  const handleCreateCheckout = async () => {
    if (submitLockRef.current || isSubmitting) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);
    setQrLoadFailed(false);

    try {
      const payload =
        paymentType === 'bank_transfer'
          ? { packageId: selectedPackage.packageId, paymentType, bank }
          : { packageId: selectedPackage.packageId, paymentType };

      const response = await fetchWithFirebaseAuth(resolveApiUrl('/api/shop/checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
      });

      const body = (await response.json().catch(() => ({}))) as OrderStateResponse & ApiErrorResponse;
      if (!response.ok) {
        setErrorMessage(
          localizeApiError(body.errorCode, body.errorParams, t) ||
            (body.error !== 'Request failed' ? body.error : null) ||
            t('side_shop.paymentFlow.errors.checkoutFailed'),
        );
        return;
      }

      setOrder(body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('side_shop.paymentFlow.errors.loginRequired');
      setErrorMessage(msg);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isPlayStoreBuild) {
    return (
      <div className="w-full flex-1 flex flex-col justify-center items-center gap-4 p-4 text-center">
        <p className="text-sm sm:text-base lg:text-lg xl:text-xl font-semibold text-amber-200">
          {t('side_shop.paymentFlow.playStoreMessage')}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2.5 rounded-xl text-xs sm:text-sm lg:text-base font-bold bg-slate-800 text-slate-100"
        >
          {t('side_shop.paymentFlow.backToShop')}
        </button>
      </div>
    );
  }

  const isNeo = selectedPackage.itemType === 'neo';
  const totalUnits = selectedPackage.amount + selectedPackage.bonus;
  const unitLabel = isNeo ? 'NEO' : t('side_shop.gemUnit');
  const ItemIcon = isNeo ? Coins : Gem;
  const accentTextClass = isNeo ? 'text-amber-300' : 'text-sky-300';
  const accentBgClass = isNeo ? 'bg-amber-500/15 border-amber-400/30' : 'bg-sky-500/15 border-sky-400/30';

  // Layar hasil akhir (Sukses / Gagal / Kedaluwarsa) — satu frame penuh tanpa border ganda
  if (order && (TERMINAL_SUCCESS.has(order.status) || TERMINAL_FAILED.has(order.status))) {
    const isSuccess = TERMINAL_SUCCESS.has(order.status);
    return (
      <div className="w-full flex-1 flex flex-col items-center justify-center text-center gap-4 sm:gap-5 py-6">
        <div
          className={`w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-full flex items-center justify-center ${
            isSuccess ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
          }`}
        >
          {isSuccess ? (
            <CheckCircle2 className="w-9 h-9 sm:w-11 sm:h-11 lg:w-13 lg:h-13" />
          ) : (
            <XCircle className="w-9 h-9 sm:w-11 sm:h-11 lg:w-13 lg:h-13" />
          )}
        </div>
        <h3 className="text-lg sm:text-xl md:text-2xl lg:text-3xl xl:text-4xl font-extrabold text-slate-100">
          {isSuccess
            ? t('side_shop.paymentFlow.successTitle')
            : order.status === 'expire'
              ? t('side_shop.paymentFlow.expiredTitle')
              : t('side_shop.paymentFlow.failedTitle')}
        </h3>
        <p className="text-sm sm:text-base md:text-lg lg:text-xl text-slate-300 max-w-xl leading-relaxed">
          {isSuccess
            ? t('side_shop.paymentFlow.successMessage', {
                amount: totalUnits.toLocaleString(language),
                unit: unitLabel,
              })
            : t('side_shop.paymentFlow.failedMessage')}
        </p>
        <div className="px-4 py-1.5 rounded-lg bg-slate-800/80 text-xs sm:text-sm lg:text-base text-slate-400 font-mono">
          {order.orderId}
        </div>
        <div className="flex flex-wrap justify-center gap-3 mt-2 w-full">
          {!isSuccess && (
            <button
              type="button"
              onClick={() => {
                setOrder(null);
                setErrorMessage(null);
              }}
              className="px-5 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base lg:text-lg font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-2 transition"
            >
              <RefreshCw className="w-4 h-4 sm:w-5 sm:h-5" />
              {t('side_shop.paymentFlow.createNewOrder')}
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 sm:py-3 rounded-xl text-sm sm:text-base lg:text-lg font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 transition"
          >
            {t('side_shop.paymentFlow.backToShop')}
          </button>
        </div>
      </div>
    );
  }

  // Layar Pembayaran Aktif (QRIS / VA / E-Wallet) — satu frame penuh sesuai breakpoint root CSS
  if (order) {
    const pay = order.payment;
    return (
      <div className="w-full flex-1 flex flex-col gap-3 lg:gap-3.5 min-[1600px]:gap-4">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1.5 lg:px-3 lg:py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-xs lg:text-sm min-[1600px]:text-base font-semibold text-slate-200 flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
            {t('side_shop.paymentFlow.back')}
          </button>
          <span className="px-2.5 py-1 lg:px-3 lg:py-1.5 rounded-full bg-amber-500/15 text-xs lg:text-sm min-[1600px]:text-base font-bold text-amber-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
            {t('side_shop.paymentFlow.timeRemaining', { countdown })}
          </span>
        </div>

        {/* 2-Column Full Frame Content */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 lg:gap-4 min-[1600px]:gap-5 items-stretch">
          {/* Kolom Kiri: Visual Pembayaran */}
          <div className="flex flex-col items-center justify-center gap-3 p-3.5 lg:p-5 min-[1600px]:p-6 rounded-xl bg-slate-900/60">
            {pay?.paymentType === 'qris' && (
              <>
                <div className="text-xs lg:text-sm min-[1600px]:text-base font-bold uppercase tracking-wider text-slate-300">
                  {t('side_shop.paymentFlow.scanQris')}
                </div>
                {pay.qrImageUrl && !qrLoadFailed ? (
                  <div className="p-2.5 rounded-xl bg-white shadow-lg">
                    <img
                      src={pay.qrImageUrl}
                      alt={t('side_shop.paymentFlow.qrisAlt')}
                      onError={() => setQrLoadFailed(true)}
                      className="w-40 h-40 sm:w-44 sm:h-44 lg:w-48 lg:h-48 min-[1600px]:w-56 min-[1600px]:h-56 object-contain block"
                    />
                  </div>
                ) : (
                  <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-xl bg-slate-800/80 flex flex-col items-center justify-center text-center p-3 gap-2">
                    <QrCode className="w-8 h-8 text-slate-400" />
                    <span className="text-xs text-slate-300">
                      {t('side_shop.paymentFlow.qrPreviewUnavailable')}
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2 w-full">
                  {pay.qrString && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(pay.qrString || '', 'qr')}
                      className="px-3 py-1.5 lg:px-3.5 lg:py-2 rounded-lg text-xs lg:text-sm min-[1600px]:text-base font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center gap-1.5 transition"
                    >
                      {copiedLabel === 'qr' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLabel === 'qr'
                        ? t('side_shop.paymentFlow.copied')
                        : t('side_shop.paymentFlow.copyQr')}
                    </button>
                  )}
                  {pay.qrImageUrl && (
                    <a
                      href={pay.qrImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 lg:px-3.5 lg:py-2 rounded-lg text-xs lg:text-sm min-[1600px]:text-base font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {t('side_shop.paymentFlow.openOrSaveQr')}
                    </a>
                  )}
                </div>
              </>
            )}

            {pay?.paymentType === 'bank_transfer' && (
              <div className="w-full flex flex-col gap-3">
                <div className="text-xs lg:text-sm min-[1600px]:text-base font-bold uppercase tracking-wider text-sky-300">
                  {t('side_shop.paymentFlow.virtualAccount', {
                    bank: (pay.vaBank || bank).toUpperCase(),
                  })}
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 flex items-center justify-between gap-2.5">
                  <span className="text-sm sm:text-base lg:text-lg min-[1600px]:text-2xl font-mono font-black tracking-wider text-white break-all">
                    {pay.vaNumber || '-'}
                  </span>
                  {pay.vaNumber && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(pay.vaNumber || '', 'va')}
                      className="shrink-0 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1 transition"
                    >
                      {copiedLabel === 'va' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLabel === 'va'
                        ? t('side_shop.paymentFlow.copied')
                        : t('side_shop.paymentFlow.copy')}
                    </button>
                  )}
                </div>
                <p className="text-xs lg:text-sm min-[1600px]:text-base text-slate-300 leading-relaxed">
                  {t('side_shop.paymentFlow.transferInstructions', {
                    amount: formatIdr(order.grossAmount, language),
                    bank: (pay.vaBank || bank).toUpperCase(),
                  })}
                </p>
              </div>
            )}

            {(pay?.paymentType === 'gopay' || pay?.paymentType === 'shopeepay') && (
              <div className="flex flex-col items-center gap-3 w-full">
                {pay.qrImageUrl && !qrLoadFailed && (
                  <div className="p-2.5 rounded-xl bg-white shadow-lg">
                    <img
                      src={pay.qrImageUrl}
                      alt={t('side_shop.paymentFlow.ewalletQrAlt')}
                      onError={() => setQrLoadFailed(true)}
                      className="w-36 h-36 sm:w-44 sm:h-44 lg:w-48 lg:h-48 min-[1600px]:w-56 min-[1600px]:h-56 object-contain block"
                    />
                  </div>
                )}
                {pay.deeplinkUrl && (
                  <a
                    href={pay.deeplinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full justify-center px-4 py-2.5 rounded-xl text-xs sm:text-sm lg:text-base font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t('side_shop.paymentFlow.openPaymentApp', {
                      app: t(`side_shop.paymentFlow.methods.${pay.paymentType}.label`),
                    })}
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Detail & Aksi */}
          <div className="flex flex-col justify-between gap-3 p-3.5 lg:p-5 min-[1600px]:p-6 rounded-xl bg-slate-900/40">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <div className={`w-9 h-9 lg:w-11 lg:h-11 rounded-xl border flex items-center justify-center ${accentBgClass} ${accentTextClass}`}>
                  <ItemIcon className="w-5 h-5 lg:w-6 lg:h-6" />
                </div>
                <div>
                  <div className="text-sm sm:text-base lg:text-lg min-[1600px]:text-xl font-extrabold text-slate-100">
                    {selectedPackage.name}
                  </div>
                  <div className="text-xs lg:text-sm text-slate-400">
                    {t('side_shop.paymentFlow.totalUnits', {
                      amount: totalUnits.toLocaleString(language),
                      unit: unitLabel,
                    })}
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-800" />

              <div className="flex items-center justify-between text-xs sm:text-sm lg:text-base">
                <span className="text-slate-400">{t('side_shop.paymentFlow.totalPayment')}</span>
                <span className="text-base sm:text-lg lg:text-xl min-[1600px]:text-2xl font-black text-emerald-400">
                  {formatIdr(order.grossAmount, language)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs lg:text-sm">
                <span className="text-slate-400">{t('side_shop.paymentFlow.orderId')}</span>
                <button
                  type="button"
                  onClick={() => void handleCopy(order.orderId, 'order')}
                  className="font-mono text-xs lg:text-sm text-slate-200 hover:text-sky-300 flex items-center gap-1.5"
                  title={t('side_shop.paymentFlow.copyOrderId')}
                >
                  <span className="truncate max-w-[160px] lg:max-w-[210px]">{order.orderId}</span>
                  {copiedLabel === 'order' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="mt-1 p-3 rounded-xl bg-slate-950/60 text-xs lg:text-sm text-slate-300 leading-relaxed">
                <div className="font-bold text-slate-100 mb-1">
                  {t('side_shop.paymentFlow.paymentInstructionsTitle')}
                </div>
                <ol className="list-decimal list-inside space-y-0.5 text-slate-400">
                  <li>{t('side_shop.paymentFlow.paymentInstructionSteps.amount')}</li>
                  <li>{t('side_shop.paymentFlow.paymentInstructionSteps.confirmation')}</li>
                  <li>{t('side_shop.paymentFlow.paymentInstructionSteps.checkStatus', {
                    action: t('side_shop.paymentFlow.checkPaymentStatus'),
                  })}</li>
                </ol>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled={isCheckingStatus}
                onClick={() => void checkOrderStatus(order.orderId, true)}
                className="w-full py-2.5 rounded-xl text-xs sm:text-sm lg:text-base font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 flex items-center justify-center gap-1.5 transition"
              >
                <RefreshCw className={`w-4 h-4 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                {isCheckingStatus
                  ? t('side_shop.paymentFlow.checkingStatus')
                  : t('side_shop.paymentFlow.checkPaymentStatus')}
              </button>
              <div className="text-[11px] lg:text-xs text-center text-slate-500">
                {t('side_shop.paymentFlow.statusAutoRefresh', {
                  seconds: POLL_INTERVAL_MS / 1000,
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Langkah 1: Pilih Metode Pembayaran — satu frame penuh sesuai breakpoint root CSS
  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-3 lg:gap-4 min-[1600px]:gap-5">
      <div className="flex flex-col gap-3 lg:gap-3.5 min-[1600px]:gap-4">
        {/* Header Step */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1.5 lg:px-3 lg:py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-xs lg:text-sm min-[1600px]:text-base font-semibold text-slate-200 flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
            {t('side_shop.paymentFlow.chooseAnotherPackage')}
          </button>
          <div className="flex items-center gap-2">
            <span className="text-xs lg:text-sm min-[1600px]:text-base font-semibold text-slate-400">
              {t('side_shop.paymentFlow.step', { current: 1, total: 2 })}
            </span>
            {process.env.NEXT_PUBLIC_MIDTRANS_SANDBOX === '1' && (
              <span className="text-[10px] lg:text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                SANDBOX
              </span>
            )}
          </div>
        </div>

        {/* Ringkasan Paket */}
        <div className="flex items-center justify-between gap-3 p-3 sm:p-3.5 lg:p-4 min-[1600px]:p-5 rounded-xl bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 lg:w-11 lg:h-11 min-[1600px]:w-13 min-[1600px]:h-13 rounded-xl border flex items-center justify-center ${accentBgClass} ${accentTextClass}`}>
              <ItemIcon className="w-5 h-5 lg:w-6 lg:h-6" />
            </div>
            <div>
              <div className="text-sm sm:text-base lg:text-lg min-[1600px]:text-2xl font-extrabold text-slate-100">
                {selectedPackage.name}
              </div>
              <div className="text-xs lg:text-sm min-[1600px]:text-base text-slate-400">
                {selectedPackage.amount.toLocaleString(language)} {unitLabel}
                {selectedPackage.bonus > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[11px] lg:text-xs">
                    {t('side_shop.paymentFlow.bonusAmount', {
                      amount: selectedPackage.bonus.toLocaleString(language),
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] lg:text-xs uppercase tracking-wider text-slate-400 font-semibold">
              {t('side_shop.paymentFlow.total')}
            </div>
            <div className="text-base sm:text-lg lg:text-xl min-[1600px]:text-3xl font-black text-emerald-400">
              {formatIdr(selectedPackage.idrPrice, language)}
            </div>
          </div>
        </div>

        {/* Pilihan Metode Pembayaran */}
        <div className="flex flex-col gap-2">
          <div className="text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-bold text-slate-200">
            {t('side_shop.paymentFlow.choosePaymentMethod')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:gap-2.5 min-[1600px]:gap-3.5">
            {PAYMENT_METHODS.map((item) => {
              const Icon = item.icon;
              const active = paymentType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPaymentType(item.id)}
                  className={`p-2.5 sm:p-3 lg:p-3.5 min-[1600px]:p-4 rounded-xl border text-left flex items-center justify-between gap-2.5 transition ${
                    active
                      ? 'border-sky-400 bg-sky-500/15 shadow-sm'
                      : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2.5 lg:gap-3">
                    <div
                      className={`w-8 h-8 lg:w-9 lg:h-9 min-[1600px]:w-11 min-[1600px]:h-11 rounded-lg flex items-center justify-center ${
                        active ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800/80 text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4 lg:w-5 lg:h-5" />
                    </div>
                    <div>
                      <div className={`text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-extrabold ${active ? 'text-white' : 'text-slate-200'}`}>
                        {t(`side_shop.paymentFlow.methods.${item.translationKey}.label`)}
                      </div>
                      <div className="text-[11px] lg:text-xs min-[1600px]:text-sm text-slate-400">
                        {t(`side_shop.paymentFlow.methods.${item.translationKey}.subtitle`)}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`w-4 h-4 lg:w-5 lg:h-5 rounded-full border flex items-center justify-center shrink-0 ${
                      active ? 'border-sky-400 bg-sky-400 text-slate-950' : 'border-slate-600'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 lg:w-3.5 lg:h-3.5 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pilihan Bank untuk Virtual Account */}
        {paymentType === 'bank_transfer' && (
          <div className="flex flex-col gap-1.5">
            <div className="text-xs sm:text-sm lg:text-base font-bold text-slate-200">
              {t('side_shop.paymentFlow.chooseVirtualAccountBank')}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 lg:gap-2">
              {BANKS.map((b) => {
                const active = bank === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBank(b.id)}
                    className={`py-2 lg:py-2.5 px-2.5 rounded-lg border text-xs lg:text-sm min-[1600px]:text-base font-extrabold text-center transition ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                        : 'border-slate-800/80 bg-slate-900/50 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {b.short}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {errorMessage && (
          <div className="p-2.5 lg:p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs lg:text-sm text-rose-200">
            {errorMessage}
          </div>
        )}
      </div>

      {/* CTA Bayar */}
      <div className="flex flex-col gap-1.5 pt-1">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleCreateCheckout()}
          className="w-full py-2.5 sm:py-3 lg:py-3 min-[1600px]:py-3.5 rounded-xl text-xs sm:text-sm lg:text-base min-[1600px]:text-lg font-black bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 shadow-lg shadow-emerald-500/15 transition"
        >
          {isSubmitting
            ? t('side_shop.paymentFlow.processingPayment')
            : t('side_shop.paymentFlow.payNow', {
                amount: formatIdr(selectedPackage.idrPrice, language),
              })}
        </button>
        <div className="flex items-center justify-center gap-1.5 text-[11px] lg:text-xs min-[1600px]:text-sm text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-emerald-400" />
          <span>{t('side_shop.paymentFlow.secureProcessing')}</span>
        </div>
      </div>
    </div>
  );
}
