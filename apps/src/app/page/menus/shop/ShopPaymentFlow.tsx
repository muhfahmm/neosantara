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
import { syncServerWalletToGame } from './shopWalletSync';

export type PaymentTypeOption = 'qris' | 'gopay' | 'shopeepay' | 'bank_transfer';
export type BankOption = 'bca' | 'bni' | 'bri' | 'permata' | 'cimb';

export interface SelectedShopPackage {
  packageId: string;
  itemType: 'neo' | 'gems';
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
  itemType: 'neo' | 'gems';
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

const BANKS: ReadonlyArray<{ id: BankOption; label: string; short: string }> = [
  { id: 'bca', label: 'BCA Virtual Account', short: 'BCA' },
  { id: 'bni', label: 'BNI Virtual Account', short: 'BNI' },
  { id: 'bri', label: 'BRI Virtual Account', short: 'BRI' },
  { id: 'permata', label: 'Permata Virtual Account', short: 'Permata' },
  { id: 'cimb', label: 'CIMB Niaga Virtual Account', short: 'CIMB' },
];

const PAYMENT_METHODS: ReadonlyArray<{
  id: PaymentTypeOption;
  label: string;
  subtitle: string;
  icon: typeof QrCode;
}> = [
  { id: 'qris', label: 'QRIS', subtitle: 'Semua E-Wallet & M-Banking', icon: QrCode },
  { id: 'gopay', label: 'GoPay', subtitle: 'Bayar lewat aplikasi GoPay', icon: Smartphone },
  { id: 'shopeepay', label: 'ShopeePay', subtitle: 'Bayar lewat ShopeePay', icon: Smartphone },
  { id: 'bank_transfer', label: 'Virtual Account', subtitle: 'BCA, BNI, BRI, Permata, CIMB', icon: Building2 },
];

const TERMINAL_SUCCESS = new Set(['settlement', 'capture']);
const TERMINAL_FAILED = new Set(['expire', 'cancel', 'deny', 'failure']);
const POLL_INTERVAL_MS = 4000;

function formatIdr(value: number): string {
  return `Rp ${value.toLocaleString('id-ID')}`;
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
      setErrorMessage('Gagal menyalin ke clipboard.');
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

      const body = (await response.json().catch(() => ({}))) as OrderStateResponse & { error?: string };
      if (!response.ok) {
        setErrorMessage(body.error || 'Gagal membuat transaksi pembayaran.');
        return;
      }

      setOrder(body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Silakan login Google terlebih dahulu untuk melakukan top up.';
      setErrorMessage(msg);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isPlayStoreBuild) {
    return (
      <div className="max-w-xl mx-auto w-full p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex flex-col gap-3">
        <p className="text-sm font-semibold text-amber-200">
          Pembelian di aplikasi Google Play menggunakan Google Play Billing.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="self-start px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 text-slate-100"
        >
          Kembali ke Toko
        </button>
      </div>
    );
  }

  const isNeo = selectedPackage.itemType === 'neo';
  const totalUnits = selectedPackage.amount + selectedPackage.bonus;
  const unitLabel = isNeo ? 'NEO' : 'Gems';
  const ItemIcon = isNeo ? Coins : Gem;
  const accentTextClass = isNeo ? 'text-amber-300' : 'text-sky-300';
  const accentBgClass = isNeo ? 'bg-amber-500/15 border-amber-400/30' : 'bg-sky-500/15 border-sky-400/30';

  // Layar hasil akhir (Sukses / Gagal / Kedaluwarsa)
  if (order && (TERMINAL_SUCCESS.has(order.status) || TERMINAL_FAILED.has(order.status))) {
    const isSuccess = TERMINAL_SUCCESS.has(order.status);
    return (
      <div className="max-w-lg mx-auto w-full flex flex-col items-center text-center gap-3 p-5 sm:p-6 rounded-2xl border border-slate-700/70 bg-slate-900/80 shadow-xl">
        <div
          className={`w-14 h-14 rounded-full flex items-center justify-center ${
            isSuccess ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
          }`}
        >
          {isSuccess ? <CheckCircle2 className="w-8 h-8" /> : <XCircle className="w-8 h-8" />}
        </div>
        <h3 className="text-base sm:text-lg font-extrabold text-slate-100">
          {isSuccess
            ? 'Pembayaran Berhasil!'
            : order.status === 'expire'
              ? 'Pembayaran Kedaluwarsa'
              : 'Pembayaran Gagal / Dibatalkan'}
        </h3>
        <p className="text-xs sm:text-sm text-slate-300 max-w-sm leading-relaxed">
          {isSuccess
            ? `Saldo ${totalUnits.toLocaleString('id-ID')} ${unitLabel} telah masuk ke dompet akun Anda.`
            : 'Transaksi tidak selesai. Anda dapat membuat pesanan pembayaran baru kapan saja.'}
        </p>
        <div className="px-3 py-1 rounded-md bg-slate-800/80 text-[11px] text-slate-400 font-mono">
          {order.orderId}
        </div>
        <div className="flex flex-wrap justify-center gap-2 mt-2 w-full">
          {!isSuccess && (
            <button
              type="button"
              onClick={() => {
                setOrder(null);
                setErrorMessage(null);
              }}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Buat Pesanan Baru
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 transition"
          >
            Kembali ke Toko
          </button>
        </div>
      </div>
    );
  }

  // Layar Pembayaran Aktif (QRIS / VA / E-Wallet)
  if (order) {
    const pay = order.payment;
    return (
      <div className="max-w-2xl mx-auto w-full flex flex-col gap-3 p-3.5 sm:p-5 rounded-2xl border border-slate-700/70 bg-slate-900/80 shadow-xl">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali
          </button>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] font-bold text-amber-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Sisa waktu {countdown}
            </span>
          </div>
        </div>

        {/* 2-Column Content */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch">
          {/* Kolom Kiri: Visual Pembayaran */}
          <div className="flex flex-col items-center justify-center gap-3 p-4 rounded-xl bg-slate-950/60 border border-slate-800">
            {pay?.paymentType === 'qris' && (
              <>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Scan Kode QRIS
                </div>
                {pay.qrImageUrl && !qrLoadFailed ? (
                  <div className="p-2.5 rounded-2xl bg-white shadow-lg">
                    <img
                      src={pay.qrImageUrl}
                      alt="Kode QRIS Pembayaran"
                      onError={() => setQrLoadFailed(true)}
                      className="w-44 h-44 sm:w-48 sm:h-48 object-contain block"
                    />
                  </div>
                ) : (
                  <div className="w-44 h-44 rounded-2xl bg-slate-800/80 border border-slate-700 flex flex-col items-center justify-center text-center p-3 gap-2">
                    <QrCode className="w-8 h-8 text-slate-400" />
                    <span className="text-[11px] text-slate-300">
                      Pratinjau QR diblokir atau belum termuat. Klik tombol Buka QR di bawah.
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2 w-full">
                  {pay.qrString && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(pay.qrString || '', 'qr')}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center gap-1.5 transition"
                    >
                      {copiedLabel === 'qr' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLabel === 'qr' ? 'Tersalin!' : 'Salin QR'}
                    </button>
                  )}
                  {pay.qrImageUrl && (
                    <a
                      href={pay.qrImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Buka / Simpan QR
                    </a>
                  )}
                </div>
              </>
            )}

            {pay?.paymentType === 'bank_transfer' && (
              <div className="w-full flex flex-col gap-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Virtual Account {(pay.vaBank || bank).toUpperCase()}
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-between gap-2">
                  <span className="text-base sm:text-lg font-mono font-black tracking-wider text-white break-all">
                    {pay.vaNumber || '-'}
                  </span>
                  {pay.vaNumber && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(pay.vaNumber || '', 'va')}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center gap-1 transition"
                    >
                      {copiedLabel === 'va' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedLabel === 'va' ? 'Tersalin' : 'Salin'}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Transfer tepat sebesar <strong className="text-slate-200">{formatIdr(order.grossAmount)}</strong> melalui Mobile Banking atau ATM {(pay.vaBank || bank).toUpperCase()}.
                </p>
              </div>
            )}

            {(pay?.paymentType === 'gopay' || pay?.paymentType === 'shopeepay') && (
              <div className="flex flex-col items-center gap-3 w-full">
                {pay.qrImageUrl && !qrLoadFailed && (
                  <div className="p-2.5 rounded-2xl bg-white shadow-lg">
                    <img
                      src={pay.qrImageUrl}
                      alt="QR E-Wallet"
                      onError={() => setQrLoadFailed(true)}
                      className="w-40 h-40 object-contain block"
                    />
                  </div>
                )}
                {pay.deeplinkUrl && (
                  <a
                    href={pay.deeplinkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full justify-center px-4 py-2.5 rounded-xl text-xs font-black bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka Aplikasi {pay.paymentType === 'gopay' ? 'GoPay' : 'ShopeePay'}
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Kolom Kanan: Detail & Aksi */}
          <div className="flex flex-col justify-between gap-3 p-4 rounded-xl bg-slate-950/40 border border-slate-800">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${accentBgClass} ${accentTextClass}`}>
                  <ItemIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-100">{selectedPackage.name}</div>
                  <div className="text-[11px] text-slate-400">
                    Total {totalUnits.toLocaleString('id-ID')} {unitLabel}
                  </div>
                </div>
              </div>

              <div className="h-px bg-slate-800" />

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Total Pembayaran</span>
                <span className="text-base font-black text-emerald-400">{formatIdr(order.grossAmount)}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Order ID</span>
                <button
                  type="button"
                  onClick={() => void handleCopy(order.orderId, 'order')}
                  className="font-mono text-[11px] text-slate-200 hover:text-sky-300 flex items-center gap-1"
                  title="Salin Order ID"
                >
                  <span className="truncate max-w-[140px]">{order.orderId}</span>
                  {copiedLabel === 'order' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>

              <div className="mt-1 p-2.5 rounded-lg bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
                <div className="font-bold text-slate-200 mb-1">Cara Bayar:</div>
                <ol className="list-decimal list-inside space-y-0.5 text-slate-400">
                  <li>Selesaikan pembayaran sesuai nominal di atas.</li>
                  <li>Saldo otomatis masuk setelah Midtrans mengonfirmasi.</li>
                  <li>Klik <strong>Cek Status</strong> jika sudah membayar.</li>
                </ol>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={isCheckingStatus}
                onClick={() => void checkOrderStatus(order.orderId, true)}
                className="w-full py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 flex items-center justify-center gap-1.5 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                {isCheckingStatus ? 'Memeriksa Status...' : 'Cek Status Pembayaran'}
              </button>
              <div className="text-[10px] text-center text-slate-500">
                Status diperbarui otomatis setiap 4 detik
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Langkah 1: Pilih Metode Pembayaran
  return (
    <div className="max-w-2xl mx-auto w-full flex flex-col gap-3.5 p-3.5 sm:p-5 rounded-2xl border border-slate-700/70 bg-slate-900/80 shadow-xl">
      {/* Header Step */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Pilih Paket Lain
        </button>
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-400">Langkah 1 / 2</span>
          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300">
            SANDBOX
          </span>
        </div>
      </div>

      {/* Ringkasan Paket */}
      <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${accentBgClass} ${accentTextClass}`}>
            <ItemIcon className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm sm:text-base font-extrabold text-slate-100">{selectedPackage.name}</div>
            <div className="text-xs text-slate-400">
              {selectedPackage.amount.toLocaleString('id-ID')} {unitLabel}
              {selectedPackage.bonus > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold text-[10px]">
                  +{selectedPackage.bonus.toLocaleString('id-ID')} Bonus
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Total</div>
          <div className="text-base sm:text-lg font-black text-emerald-400">{formatIdr(selectedPackage.idrPrice)}</div>
        </div>
      </div>

      {/* Pilihan Metode Pembayaran */}
      <div className="flex flex-col gap-2">
        <div className="text-xs font-bold text-slate-300">Pilih Metode Pembayaran</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {PAYMENT_METHODS.map((item) => {
            const Icon = item.icon;
            const active = paymentType === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPaymentType(item.id)}
                className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/15 shadow-sm'
                    : 'border-slate-800 bg-slate-950/40 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      active ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800/80 text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className={`text-xs font-extrabold ${active ? 'text-white' : 'text-slate-200'}`}>
                      {item.label}
                    </div>
                    <div className="text-[10px] text-slate-400">{item.subtitle}</div>
                  </div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                    active ? 'border-sky-400 bg-sky-400 text-slate-950' : 'border-slate-600'
                  }`}
                >
                  {active && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pilihan Bank untuk Virtual Account */}
      {paymentType === 'bank_transfer' && (
        <div className="flex flex-col gap-1.5">
          <div className="text-xs font-bold text-slate-300">Pilih Bank Virtual Account</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {BANKS.map((b) => {
              const active = bank === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBank(b.id)}
                  className={`py-2 px-2 rounded-lg border text-xs font-extrabold text-center transition ${
                    active
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-600'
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
        <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
          {errorMessage}
        </div>
      )}

      {/* CTA Bayar */}
      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void handleCreateCheckout()}
          className="w-full py-3 rounded-xl text-xs sm:text-sm font-black bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 shadow-lg shadow-emerald-500/15 transition"
        >
          {isSubmitting ? 'Memproses Pembayaran...' : `Bayar Sekarang • ${formatIdr(selectedPackage.idrPrice)}`}
        </button>
        <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Diproses aman melalui Midtrans Core API</span>
        </div>
      </div>
    </div>
  );
}
