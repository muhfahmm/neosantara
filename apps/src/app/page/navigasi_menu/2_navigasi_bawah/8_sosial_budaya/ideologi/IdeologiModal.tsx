"use client"
import RootTable from "@/app/page/root_modals_design_menu/RootTable";
import RootModalCloseButton from '@/app/page/root_modals_design_menu/RootModalCloseButton';
import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { Info, Shield, Globe, Vote, Crown, DollarSign, Handshake, Hammer, Flag, Feather, Sword, Check } from "lucide-react";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import RootModalTabs from "@/app/page/root_modals_design_menu/RootModalTabs";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import { COUNTRIES_DATA } from "../../../../map_system/map-data";
import { fetchAllCountryProfilesFromDb, type CountryProfile } from "@/../../json/semua_fitur_negara/0_profiles/index";

import IdeologiConfirmModal from "./KonfirmasiPerubahanIdeologiModal";
import IdeologiGagalModal from "./DanaTidakCukupIdeologiModal";
import IdeologiInfoModal from "./IdeologiInfoModal";
import MenuInfoButton from "../../MenuInfoButton";
import { attemptChangeIdeology, IDEOLOGY_CHANGE_COST } from "./logic/logikaPergantian";
import {
  generateIdeologyChangeNotification,
  type IdeologyChangeNotification,
} from "@/app/page/menus/inbox/logic/10_sosial_budaya/2_notifikasi_ideologi/ideologyChangeLogic";
import { markMissionAsClaimable } from "@/app/page/menus/mission/missionModals";
import {
  createPendingSocialCulturalChange,
  formatSocialCulturalChangeDate,
  isPendingSocialCulturalChange,
  SOCIAL_CULTURAL_CHANGE_DELAY_DAYS,
  type PendingSocialCulturalChange,
} from "@/app/page/menus/inbox/logic/10_sosial_budaya/socialCulturalChangeLogic";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenDebt?: () => void;
  countryDetail: any;
  setCountryDetail?: (detail: any | ((prev: any) => any)) => void;
  onNotification?: (notification: IdeologyChangeNotification) => void;
}

const IDEOLOGY_OPTIONS = [
  'Demokrasi', 'Monarki', 'Kapitalisme', 'Sosialisme', 'Komunisme', 'Nasionalisme', 'Konservatisme', 'Liberalisme', 'Otoritarianisme',
];

const getIdeologyImage = (ideologyName: string) => {
  const index = IDEOLOGY_OPTIONS.indexOf(ideologyName);
  return index >= 0
    ? `/images/game/interface/sub-tabs/sosial-budaya/ideologi/ideologi-asset-${String(index + 1).padStart(2, '0')}.svg`
    : null;
};

const IDEOLOGY_BONUSES: Record<string, string> = {
  'Demokrasi': 'Penerimaan Pajak: +10%',
  'Monarki': 'Kekuatan Militer: 15%',
  'Kapitalisme': 'Penerimaan Pajak: +50%',
  'Sosialisme': 'Bonus ke Tingkat kelahiran: +10%',
  'Komunisme': 'Produksi Semua Lini: +10%',
  'Nasionalisme': 'Produksi Pangan: +10%',
  'Konservatisme': 'Penerimaan Pajak: +5%',
  'Liberalisme': 'Penerimaan Pajak: +25%',
  'Otoritarianisme': 'Kekuatan Militer: +25%',
};

const IDEOLOGY_ICONS: Record<string, React.ReactNode> = {
  'Demokrasi': <Vote className="w-5 h-5" />,
  'Monarki': <Crown className="w-5 h-5" />,
  'Kapitalisme': <DollarSign className="w-5 h-5" />,
  'Sosialisme': <Handshake className="w-5 h-5" />,
  'Komunisme': <Hammer className="w-5 h-5" />,
  'Nasionalisme': <Flag className="w-5 h-5" />,
  'Konservatisme': <Shield className="w-5 h-5" />,
  'Liberalisme': <Feather className="w-5 h-5" />,
  'Otoritarianisme': <Sword className="w-5 h-5" />,
};

export default function IdeologiModal({ isOpen, onClose, onOpenDebt, countryDetail, setCountryDetail, onNotification }: ModalProps) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<"ideologi" | "dunia">("ideologi");
  const [selectedIdeology, setSelectedIdeology] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // 🔥 STATE BARU UNTUK MODAL KONFIRMASI & INFO
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [infoTarget, setInfoTarget] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showErrorModal, setShowErrorModal] = useState(false);

  const [worldIdeologies, setWorldIdeologies] = useState<{ country: string; ideology: string }[]>([]);
  const [countryProfiles, setCountryProfiles] = useState<CountryProfile[]>([]);
  const [sortMode, setSortMode] = useState<"default" | "unavailable-last" | "az" | "za">("default");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    fetchAllCountryProfilesFromDb().then((profiles) => {
      if (isCurrent) setCountryProfiles(profiles);
    });
    return () => {
      isCurrent = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const profileLookup = new Map<string, string>();
    for (const p of countryProfiles) {
      profileLookup.set(p.name_id.toLowerCase().trim(), p.ideology);
    }

    const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};

    const data = COUNTRIES_DATA
      .filter((c) => {
        const raw = String(c.country || '').trim();
        const norm = raw.toLowerCase();
        const clean = norm.replace(/[^a-z0-9]/g, '');
        const iso = String(c.iso || '').toLowerCase().trim();

        if (annexedStore[raw] || annexedStore[norm] || (clean && annexedStore[clean])) return false;
        if (iso && (annexedStore[iso] || annexedStore[`iso_${iso}`])) return false;
        return true;
      })
      .map((c) => {
        const countryNameLower = c.country.toLowerCase().trim();
        if (
          countryDetail?.country &&
          c.country.toLowerCase().trim() === countryDetail.country.toLowerCase().trim() &&
          countryDetail?.ideology
        ) {
          return { country: c.country, ideology: countryDetail.ideology };
        }
        const profileIdeology = profileLookup.get(countryNameLower);
        return { country: c.country, ideology: profileIdeology || 'Belum tersedia' };
      });
    setWorldIdeologies(data);
  }, [isOpen, countryDetail, countryProfiles]);

  const sortedWorldIdeologies = useMemo(() => {
    if (sortMode === "default") return worldIdeologies;
    return [...worldIdeologies].sort((a, b) => {
      const aUnav = a.ideology === 'Belum tersedia';
      const bUnav = b.ideology === 'Belum tersedia';

      if (sortMode === "unavailable-last") {
        if (aUnav && !bUnav) return 1;
        if (!aUnav && bUnav) return -1;
        return a.ideology.localeCompare(b.ideology);
      }
      const compare = a.ideology.localeCompare(b.ideology);
      return sortMode === "az" ? compare : -compare;
    });
  }, [worldIdeologies, sortMode]);

  const cycleSortMode = () => {
    setSortMode((prev) => {
      if (prev === "default") return "unavailable-last";
      if (prev === "unavailable-last") return "az";
      if (prev === "az") return "za";
      return "default";
    });
  };

  if (!isOpen || !mounted) return null;
  const userCountry = worldIdeologies.find((item) =>
    item.country.toLowerCase().trim() === countryDetail?.country?.toLowerCase().trim()
  );
  const userIdeology = userCountry?.ideology || countryDetail?.ideology;
  const sameIdeologyCount = userIdeology && userIdeology !== "Belum tersedia" && worldIdeologies.length > 0
    ? worldIdeologies.filter((item) =>
      item.ideology.toLowerCase().trim() === userIdeology.toLowerCase().trim()
    ).length
    : null;
  const ideology = countryDetail?.ideology || "Demokratis Pancasila";
  const anggaran = Number(countryDetail?.anggaran) || 0;
  const pendingSocialChanges: PendingSocialCulturalChange[] = Array.isArray(countryDetail?.pending_social_cultural_changes)
    ? countryDetail.pending_social_cultural_changes.filter(isPendingSocialCulturalChange)
    : [];
  const pendingIdeologyChange = pendingSocialChanges.find(change => change.type === 'ideology');

  const handleSelectIdeology = (option: string) => {
    setSelectedIdeology(option);
    setIsConfirmOpen(true); // 🔥 Buka modal konfirmasi baru
  };

  const handleChange = (isInstant: boolean) => {
    if (!selectedIdeology || isSaving) return;
    const pendingChanges: PendingSocialCulturalChange[] = Array.isArray(countryDetail?.pending_social_cultural_changes)
      ? countryDetail.pending_social_cultural_changes
      : [];
    const canceledPendingChange = isInstant && pendingChanges.some((change) => change.type === 'ideology');
    if (!isInstant && pendingChanges.some((change) => change.type === 'ideology')) {
      setFeedback("Perubahan ideologi lain masih menunggu penyelesaian. Tunggu hingga selesai sebelum menjadwalkan perubahan baru.");
      setIsConfirmOpen(false);
      return;
    }

    const result = attemptChangeIdeology(anggaran);
    if (!result.success) {
      setIsConfirmOpen(false);
      setShowErrorModal(true);
      return;
    }

    setIsSaving(true);
    const oldIdeology = countryDetail?.ideology || "Demokrasi";
    const dateStr = countryDetail?.current_date || new Date().toISOString().split('T')[0];
    let scheduledChange: PendingSocialCulturalChange | null = null;
    if (!isInstant) {
      try {
        scheduledChange = createPendingSocialCulturalChange('ideology', oldIdeology, selectedIdeology, dateStr);
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : "Tanggal perubahan ideologi tidak valid.");
        setIsConfirmOpen(false);
        setIsSaving(false);
        return;
      }
    }
    const notification = isInstant
      ? generateIdeologyChangeNotification(oldIdeology, selectedIdeology, dateStr)
      : scheduledChange
        ? generateIdeologyChangeNotification(oldIdeology, selectedIdeology, dateStr, scheduledChange.endDate)
        : null;

    if (notification) onNotification?.(notification);
    setCountryDetail?.((prev: Record<string, unknown> | null) => {
      const currentPendingChanges: PendingSocialCulturalChange[] = Array.isArray(prev?.pending_social_cultural_changes)
        ? prev.pending_social_cultural_changes
        : [];
      const nextPendingChanges = scheduledChange
        ? [...currentPendingChanges, scheduledChange]
        : isInstant
          ? currentPendingChanges.filter((change) => change.type !== 'ideology')
          : currentPendingChanges;
      const currentNotifications = Array.isArray(prev?.pending_notifications) ? prev.pending_notifications : [];
      return {
        ...(prev || {}),
        ...(isInstant ? { ideology: selectedIdeology } : {}),
        anggaran: result.newAnggaran,
        ...(notification ? { pending_notifications: [notification, ...currentNotifications] } : {}),
        ...(scheduledChange || isInstant ? { pending_social_cultural_changes: nextPendingChanges } : {}),
        message: isInstant
          ? `Ideologi negara langsung diubah ke ${selectedIdeology}.${canceledPendingChange ? ' Jadwal perubahan sebelumnya dibatalkan.' : ''} Biaya perubahan ${IDEOLOGY_CHANGE_COST.toLocaleString('id-ID', { maximumFractionDigits: 2 })} NEO.`
          : `Perubahan ideologi ke ${selectedIdeology} dijadwalkan dalam ${SOCIAL_CULTURAL_CHANGE_DELAY_DAYS} hari. Biaya ${IDEOLOGY_CHANGE_COST.toLocaleString('id-ID', { maximumFractionDigits: 2 })} NEO telah dipotong.`,
      };
    });
    if (setCountryDetail && isInstant) {
      markMissionAsClaimable('ganti_ideologi');
      markMissionAsClaimable('ideologi_negara');
    }
    setIsConfirmOpen(false);
    setIsSaving(false);
  };

  const noBonusFallback = t('nav_sosial_budaya_ideologi.noSpecificBonus' as any) || 'Tidak ada bonus spesifik';

  const selectedIdeoKey = selectedIdeology ? selectedIdeology.toLowerCase().replace(/\s+/g, '_') : '';
  const selectedBonusText = selectedIdeology
    ? (t(`nav_sosial_budaya_ideologi.bonuses.${selectedIdeoKey}` as any) || IDEOLOGY_BONUSES[selectedIdeology] || noBonusFallback)
    : '';

  const infoTargetKey = infoTarget ? infoTarget.toLowerCase().replace(/\s+/g, '_') : '';
  const infoTargetBonusText = infoTarget
    ? (t(`nav_sosial_budaya_ideologi.bonuses.${infoTargetKey}` as any) || IDEOLOGY_BONUSES[infoTarget] || noBonusFallback)
    : '';

  return createPortal(
    <>
      {/* 🔥 RENDER KONFIRMASI MODAL BARU */}
      <IdeologiConfirmModal
        isOpen={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onInstantChange={() => handleChange(true)}
        onConfirm={() => handleChange(false)}
        title={selectedIdeology ? (t(`nav_sosial_budaya_ideologi.ideologies.${selectedIdeoKey}` as any) || selectedIdeology) : ''}
        icon={selectedIdeology ? IDEOLOGY_ICONS[selectedIdeology] : <Shield className="w-5 h-5" />}
        bonusText={selectedBonusText}
        cost={IDEOLOGY_CHANGE_COST}
      />
      <IdeologiGagalModal
        isOpen={showErrorModal}
        onClose={() => setShowErrorModal(false)}
        onBorrow={onOpenDebt}
        cost={IDEOLOGY_CHANGE_COST}
        currentMoney={anggaran}
      />
      <IdeologiInfoModal
        isOpen={Boolean(infoTarget)}
        onClose={() => setInfoTarget(null)}
        title={infoTarget || ''}
        icon={infoTarget ? IDEOLOGY_ICONS[infoTarget] : <Shield className="w-5 h-5" />}
        bonusText={infoTargetBonusText}
      />

      <NotebookModalWrapper onClose={onClose}>
        <div className="root-modal-util-52b6b298fe">
          <div className="satisfaction-modal-header root-modal-util-4450f1d9ee">
            <div className="satisfaction-modal-header-main root-modal-util-935108d13c no-scrollbar">
              <div className="root-modal-util-c7c918256f">
                <div className="root-modal-util-acd42b9a36">
                  <Shield aria-hidden="true" className="root-modal-util-ea2c28151c" />
                </div>
                <div>
                  <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d">
                    {t('nav_sosial_budaya_ideologi.title') || 'Ideologi Dasar Kedaulatan'}
                  </h2>
                </div>
              </div>
            </div>
            <div className="root-modal-util-6cfc7e6ab3">
              <MenuInfoButton
                title={t('nav_sosial_budaya_ideologi.title') || 'Ideologi Negara'}
                description={t('nav_sosial_budaya_ideologi.confirmModal.warningText') || 'Tentukan ideologi yang menjadi dasar kebijakan dan kedaulatan negara. Tiap ideologi memberikan efek berbeda; tinjau bonusnya sebelum melakukan perubahan yang membutuhkan anggaran dan konfirmasi.'}
              />
              <RootModalCloseButton onClick={onClose} />
            </div>
          </div>

          <div className="satisfaction-modal-summary root-modal-util-6614545ce3">
            <div className="satisfaction-modal-summary-controls">
              <RootModalTabs
                className="satisfaction-modal-tabs"
                items={[
                  {
                    label: t('nav_sosial_budaya_ideologi.tabCountry') || 'Ideologi & Kedaulatan',
                    isActive: activeTab === 'ideologi',
                    onClick: () => setActiveTab('ideologi'),
                    onPointerDown: () => setActiveTab('ideologi'),
                  },
                  {
                    label: t('nav_sosial_budaya_ideologi.tabWorld') || 'Ideologi Dunia',
                    isActive: activeTab === 'dunia',
                    onClick: () => setActiveTab('dunia'),
                    onPointerDown: () => setActiveTab('dunia'),
                  },
                ]}
              />
            </div>
          </div>

          <div className="satisfaction-modal-content satisfaction-modal-content-body root-modal-enter root-modal-fade-in root-modal-util-9c12d57a09 root-modal-util-90f9f3a7db flex min-h-0 flex-col">
            {activeTab === 'ideologi' && (
              <div className="space-y-6">
                <div className="root-modal-util-8230f2ccb3">
                  <div className="root-modal-util-7ccf491d2f">
                    <Shield aria-hidden="true" className="root-modal-util-79b40bc7fa" />
                  </div>
                  <h3 className="root-modal-util-9361ef65fc root-modal-util-cdb3e20c19">
                    {t('nav_sosial_budaya_ideologi.tabCountry') || 'Pilih Ideologi Negara'}
                  </h3>
                  <div className="root-modal-util-d43b1ea5a7" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {IDEOLOGY_OPTIONS.map((option) => {
                    const isActive = String(countryDetail?.ideology || '').toLowerCase() === String(option).toLowerCase();
                    const isSelected = String(selectedIdeology || '').toLowerCase() === String(option).toLowerCase();
                    const isScheduled = pendingIdeologyChange?.toValue.toLowerCase() === option.toLowerCase();
                    const ideoKey = option.toLowerCase().replace(/\s+/g, '_');
                    const localizedIdeo = t(`nav_sosial_budaya_ideologi.ideologies.${ideoKey}` as any) || option;
                    const localizedBonus = t(`nav_sosial_budaya_ideologi.bonuses.${ideoKey}` as any) || IDEOLOGY_BONUSES[option] || noBonusFallback;

                    return (
                      <div key={option} className="relative">
                        {isScheduled && pendingIdeologyChange && (
                          <div className="absolute -top-5 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-root-accent text-[10px] font-bold px-2 py-1 border border-root-accent/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">
                            {formatSocialCulturalChangeDate(pendingIdeologyChange.endDate)}
                          </div>
                        )}
                        <div
                          onClick={() => handleSelectIdeology(option)}
                          className={`group relative flex items-center gap-4 p-4 rounded-xl border transition-all cursor-pointer text-left ${isActive
                              ? 'border-root-accent bg-root-accent/15 shadow-md'
                              : 'border-root-accent/20 bg-root-canvas hover:border-root-accent/50 hover:bg-root-accent/5'
                            }`}
                        >
                        {/* TOMBOL (i) INFORMASI */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInfoTarget(option);
                          }}
                          className="absolute top-2.5 right-2.5 p-1 rounded-lg border border-root-accent/20 bg-[#051111] text-root-subtle hover:text-root-accent hover:border-root-accent hover:bg-root-accent/10 transition-all cursor-pointer z-10"
                          title={`Informasi ${localizedIdeo}`}
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        <div className={`relative w-14 h-16 flex-shrink-0 rounded-md flex items-center justify-center shadow-lg border-b-[4px] bg-[#051111] border-root-accent/40`}>
                          {getIdeologyImage(option) ? (
                            <Image loading="eager" decoding="sync" unoptimized src={getIdeologyImage(option)!} alt="" aria-hidden="true" width={56} height={64} className="h-full w-full object-contain p-1" />
                          ) : (
                            <div className="text-root-accent">{IDEOLOGY_ICONS[option] || <Shield className="w-5 h-5" />}</div>
                          )}
                        </div>

                        <div className="flex-1 flex flex-col min-w-0 pr-6">
                          <div className="flex items-center gap-2">
                            {isActive && <Check className="w-4 h-4 text-root-accent font-bold" />}
                            <span className={`text-sm font-bold ${isActive ? 'text-root-accent' : 'text-root-text'}`}>
                              {localizedIdeo}
                            </span>
                          </div>
                          <p className="text-xs text-root-subtle mt-1 leading-tight">
                            {localizedBonus}
                          </p>
                          <span className="text-[10px] font-semibold text-root-accent mt-1">
                            {t('nav_sosial_budaya_ideologi.scheduledFinishNotice', { days: SOCIAL_CULTURAL_CHANGE_DELAY_DAYS, date: '' }) || `Waktu perubahan: ${SOCIAL_CULTURAL_CHANGE_DELAY_DAYS} hari (pilihan Ubah)`}
                          </span>
                        </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {feedback && (
                  <div role="alert" className="mt-6 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-300">
                    {feedback}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'dunia' && (
              <div className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="root-modal-util-8230f2ccb3">
                  <div className="root-modal-util-7ccf491d2f">
                    <Globe aria-hidden="true" className="root-modal-util-79b40bc7fa" />
                  </div>
                  <h4 className="root-modal-util-9361ef65fc">
                    {t('nav_sosial_budaya_ideologi.tabWorld') || 'Daftar Ideologi Seluruh Negara'} ({worldIdeologies.length} {t('nav_sosial_budaya_ideologi.colCountry') || 'Negara'})
                  </h4>
                  <div className="root-modal-util-d43b1ea5a7" />
                  {sameIdeologyCount !== null && (
                    <span className="text-xs font-bold text-root-accent bg-root-accent/10 rounded-full px-2.5 py-1 whitespace-nowrap">
                      {sameIdeologyCount}/212 {t('nav_sosial_budaya_ideologi.currentIdeologyBadge') || 'seideologi'}
                    </span>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-auto border border-root-accent/20 rounded-xl bg-root-canvas shadow-sm custom-scrollbar">
                  <RootTable className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#051111] border-b border-root-accent/20 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 font-bold text-root-accent uppercase tracking-wider w-12 text-center">No</th>
                        <th className="px-4 py-3 font-bold text-root-accent uppercase tracking-wider">{t('nav_sosial_budaya_ideologi.colCountry') || 'Negara'}</th>
                        <th onClick={cycleSortMode} className="px-4 py-3 font-bold text-root-accent uppercase tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors">
                          {t('nav_sosial_budaya_ideologi.colIdeology') || 'Ideologi'}
                          <span className="ml-2 text-[10px] text-root-subtle">
                            {sortMode === "default" && "↕"}
                            {sortMode === "unavailable-last" && "↑↓"}
                            {sortMode === "az" && "↑"}
                            {sortMode === "za" && "↓"}
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-root-accent/10">
                      {sortedWorldIdeologies.map((item, idx) => {
                        const isUserCountry = countryDetail?.country &&
                          item.country.toLowerCase().trim() === countryDetail.country.toLowerCase().trim();
                        const localizedCountry = getLocalizedCountryName(item.country);
                        const ideoKey = item.ideology.toLowerCase().replace(/\s+/g, '_');
                        const localizedIdeo = t(`nav_sosial_budaya_ideologi.ideologies.${ideoKey}` as any) || item.ideology;
                        return (
                          <tr key={idx} className={`transition-colors ${isUserCountry ? 'bg-root-accent/15 hover:bg-root-accent/25 border-l-4 border-l-root-accent' : 'hover:bg-root-accent/5'}`}>
                            <td className={`px-4 py-2.5 text-center font-bold ${isUserCountry ? 'text-root-accent' : 'text-root-subtle'}`}>{idx + 1}</td>
                            <td className={`px-4 py-2.5 font-bold ${isUserCountry ? 'text-root-accent' : 'text-root-text'}`}>
                              {localizedCountry}
                            </td>
                            <td className={`px-4 py-2.5 ${isUserCountry ? 'text-root-accent' : 'text-root-text'}`}>
                              {item.ideology === 'Belum tersedia' ? (
                                <span className="text-root-subtle italic font-medium">{t('nav_sosial_budaya_ideologi.noData') || 'Belum tersedia'}</span>
                              ) : (
                                <div className="flex items-center gap-2 font-bold">
                                  {getIdeologyImage(item.ideology) ? (
                                    <Image loading="eager" decoding="sync" unoptimized src={getIdeologyImage(item.ideology)!} alt="" aria-hidden="true" width={24} height={24} className="h-6 w-6 object-contain" />
                                  ) : (
                                    IDEOLOGY_ICONS[item.ideology] || <Shield className="w-4 h-4 text-root-accent" />
                                  )}
                                  {localizedIdeo}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </RootTable>
                </div>
              </div>
            )}
          </div>
        </div>
      </NotebookModalWrapper>
    </>,
    document.body
  );
}