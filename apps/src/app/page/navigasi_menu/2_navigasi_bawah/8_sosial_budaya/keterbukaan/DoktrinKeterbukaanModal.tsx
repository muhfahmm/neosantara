import RootModalCloseButton from '@/app/page/root_modals_design_menu/RootModalCloseButton';
import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import {
  Globe,
  Lock,
  Unlock,
} from "lucide-react";

import { fetchDoktrinKeterbukaanFromDb } from "../../../../../../../../json/2_database_doktrin_keterbukaan/index";
import { generateDoctrineChangeNotification } from "@/app/page/menus/inbox/logic/10_sosial_budaya/3_keterbukaan/doctrineChangeLogic";
import { getRelationColor } from "@/app/logic/relationTiers";
import { markMissionAsClaimable } from "@/app/page/menus/mission/missionModals";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import RootModalSidebarLayout from "@/app/page/root_modals_design_menu/RootModalSidebarLayout";
import MenuInfoButton from "../../MenuInfoButton";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface DoktrinKeterbukaanModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail?: any;
  setCountryDetail?: (detail: any) => void;
  selectedCountry?: any;
}

const DOCTRINE_TABS = [
  { id: "civil", label: "Kebebasan Sipil & HAM" },
  { id: "media", label: "Media & Informasi" },
  { id: "global", label: "Perbatasan & Geopolitik" },
] as const;

export default function DoktrinKeterbukaanModal({
  isOpen,
  onClose,
  countryDetail,
  setCountryDetail,
  selectedCountry,
}: DoktrinKeterbukaanModalProps) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const countryName = selectedCountry?.country || countryDetail?.nama_negara || countryDetail?.country || "Negara";

  // --- 1. KEBEBASAN SIPIL & HAM ---
  const [speechScore, setSpeechScore] = useState<number>(countryDetail?.speechScore ?? 50);
  const [religionScore, setReligionScore] = useState<number>(countryDetail?.religionScore ?? 60);
  const [demoScore, setDemoScore] = useState<number>(countryDetail?.demoScore ?? 45);
  const [transparencyScore, setTransparencyScore] = useState<number>(countryDetail?.transparencyScore ?? 55);

  // --- 2. MEDIA & INFORMASI ---
  const [mediaScore, setMediaScore] = useState<number>(countryDetail?.mediaScore ?? 50);
  const [internetScore, setInternetScore] = useState<number>(countryDetail?.internetScore ?? 60);

  // --- 3. PERBATASAN & GEOPOLITIK ---
  const [borderScore, setBorderScore] = useState<number>(countryDetail?.borderScore ?? 40);
  const [tradeScore, setTradeScore] = useState<number>(countryDetail?.tradeScore ?? 60);
  const [diplomacyScore, setDiplomacyScore] = useState<number>(countryDetail?.diplomacyScore ?? 55);

  const [activeTab, setActiveTab] = useState<"civil" | "media" | "global">("civil");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchDoktrinKeterbukaanFromDb(countryName).then((dbData: any) => {
      if (!dbData) return;
      setSpeechScore(countryDetail?.speechScore ?? dbData.speechScore ?? dbData.speech_score ?? 50);
      setReligionScore(countryDetail?.religionScore ?? dbData.religionScore ?? dbData.religion_score ?? 60);
      setDemoScore(countryDetail?.demoScore ?? dbData.demoScore ?? dbData.demo_score ?? 45);
      setTransparencyScore(countryDetail?.transparencyScore ?? dbData.transparencyScore ?? dbData.transparency_score ?? 55);
      setMediaScore(countryDetail?.mediaScore ?? dbData.mediaScore ?? dbData.media_score ?? 50);
      setInternetScore(countryDetail?.internetScore ?? dbData.internetScore ?? dbData.internet_score ?? 60);
      setBorderScore(countryDetail?.borderScore ?? dbData.borderScore ?? dbData.border_score ?? 40);
      setTradeScore(countryDetail?.tradeScore ?? dbData.tradeScore ?? dbData.trade_score ?? 60);
      setDiplomacyScore(countryDetail?.diplomacyScore ?? dbData.diplomacyScore ?? dbData.diplomacy_score ?? 55);
    });
  }, [isOpen, countryName, countryDetail]);

  if (!isOpen || !mounted) return null;

  // Rata-rata skor dari 9 indikator
  const overallScore = Math.round(
    (speechScore +
      religionScore +
      demoScore +
      transparencyScore +
      mediaScore +
      internetScore +
      borderScore +
      tradeScore +
      diplomacyScore) /
    9
  );

  // Status Rezim berdasarkan skor
  const getRegimeStatus = (score: number) => {
    if (score <= 20) {
      return {
        label: t('nav_sosial_budaya_doktrin.regimes.autarki.label'),
        color: "bg-rose-950/80 text-rose-300 border-rose-500/50",
        badge: t('nav_sosial_budaya_doktrin.regimes.autarki.badge'),
        desc: t('nav_sosial_budaya_doktrin.regimes.autarki.desc'),
      };
    } else if (score <= 40) {
      return {
        label: t('nav_sosial_budaya_doktrin.regimes.proteksionis.label'),
        color: "bg-amber-950/80 text-amber-300 border-amber-500/50",
        badge: t('nav_sosial_budaya_doktrin.regimes.proteksionis.badge'),
        desc: t('nav_sosial_budaya_doktrin.regimes.proteksionis.desc'),
      };
    } else if (score <= 60) {
      return {
        label: t('nav_sosial_budaya_doktrin.regimes.moderat.label'),
        color: "bg-cyan-950/80 text-cyan-300 border-cyan-500/50",
        badge: t('nav_sosial_budaya_doktrin.regimes.moderat.badge'),
        desc: t('nav_sosial_budaya_doktrin.regimes.moderat.desc'),
      };
    } else if (score <= 80) {
      return {
        label: t('nav_sosial_budaya_doktrin.regimes.demokratis.label'),
        color: "bg-emerald-950/80 text-emerald-300 border-emerald-500/50",
        badge: t('nav_sosial_budaya_doktrin.regimes.demokratis.badge'),
        desc: t('nav_sosial_budaya_doktrin.regimes.demokratis.desc'),
      };
    } else {
      return {
        label: t('nav_sosial_budaya_doktrin.regimes.globalis.label'),
        color: "bg-teal-950/80 text-root-accent border-root-accent/50",
        badge: t('nav_sosial_budaya_doktrin.regimes.globalis.badge'),
        desc: t('nav_sosial_budaya_doktrin.regimes.globalis.desc'),
      };
    }
  };

  const regime = getRegimeStatus(overallScore);

  const updateCountryDetailWithScores = (updatedScores: {
    speechScore?: number;
    religionScore?: number;
    demoScore?: number;
    transparencyScore?: number;
    mediaScore?: number;
    internetScore?: number;
    borderScore?: number;
    tradeScore?: number;
    diplomacyScore?: number;
  }) => {
    const nextSpeech = updatedScores.speechScore ?? speechScore;
    const nextReligion = updatedScores.religionScore ?? religionScore;
    const nextDemo = updatedScores.demoScore ?? demoScore;
    const nextTransparency = updatedScores.transparencyScore ?? transparencyScore;
    const nextMedia = updatedScores.mediaScore ?? mediaScore;
    const nextInternet = updatedScores.internetScore ?? internetScore;
    const nextBorder = updatedScores.borderScore ?? borderScore;
    const nextTrade = updatedScores.tradeScore ?? tradeScore;
    const nextDiplomacy = updatedScores.diplomacyScore ?? diplomacyScore;

    const nextOverall = Math.round(
      (nextSpeech + nextReligion + nextDemo + nextTransparency + nextMedia + nextInternet + nextBorder + nextTrade + nextDiplomacy) / 9
    );

    const dateStr = countryDetail?.current_date || new Date().toISOString().split('T')[0];
    let newPending = Array.isArray(countryDetail?.pending_notifications) ? [...countryDetail.pending_notifications] : [];

    const sliderMap: Array<{ key: string; oldVal: number; newVal: number }> = [
      { key: 'speechScore', oldVal: speechScore, newVal: nextSpeech },
      { key: 'religionScore', oldVal: religionScore, newVal: nextReligion },
      { key: 'demoScore', oldVal: demoScore, newVal: nextDemo },
      { key: 'transparencyScore', oldVal: transparencyScore, newVal: nextTransparency },
      { key: 'mediaScore', oldVal: mediaScore, newVal: nextMedia },
      { key: 'internetScore', oldVal: internetScore, newVal: nextInternet },
      { key: 'borderScore', oldVal: borderScore, newVal: nextBorder },
      { key: 'tradeScore', oldVal: tradeScore, newVal: nextTrade },
      { key: 'diplomacyScore', oldVal: diplomacyScore, newVal: nextDiplomacy },
    ];

    sliderMap.forEach(({ key, oldVal, newVal }) => {
      if (oldVal !== newVal) {
        const notif = generateDoctrineChangeNotification(key, oldVal, newVal, dateStr);
        if (notif) {
          newPending = [notif, ...newPending];
        }
      }
    });

    if (setCountryDetail) {
      setCountryDetail((prev: any) => ({
        ...prev,
        speechScore: nextSpeech,
        religionScore: nextReligion,
        demoScore: nextDemo,
        transparencyScore: nextTransparency,
        mediaScore: nextMedia,
        internetScore: nextInternet,
        borderScore: nextBorder,
        tradeScore: nextTrade,
        diplomacyScore: nextDiplomacy,
        opennessIndex: nextOverall,
        pending_notifications: newPending,
      }));
      if (sliderMap.some(({ oldVal, newVal }) => oldVal !== newVal)) {
        markMissionAsClaimable('doktrin_keterbukaan');
      }
      if (religionScore !== nextReligion) {
        markMissionAsClaimable('toleransi_agama');
      }
    }
  };

  const handleSpeechChange = (val: number) => {
    setSpeechScore(val);
    updateCountryDetailWithScores({ speechScore: val });
  };

  const handleReligionChange = (val: number) => {
    setReligionScore(val);
    updateCountryDetailWithScores({ religionScore: val });
  };

  const handleDemoChange = (val: number) => {
    setDemoScore(val);
    updateCountryDetailWithScores({ demoScore: val });
  };

  const handleTransparencyChange = (val: number) => {
    setTransparencyScore(val);
    updateCountryDetailWithScores({ transparencyScore: val });
  };

  const handleMediaChange = (val: number) => {
    setMediaScore(val);
    updateCountryDetailWithScores({ mediaScore: val });
  };

  const handleInternetChange = (val: number) => {
    setInternetScore(val);
    updateCountryDetailWithScores({ internetScore: val });
  };

  const handleBorderChange = (val: number) => {
    setBorderScore(val);
    updateCountryDetailWithScores({ borderScore: val });
  };

  const handleTradeChange = (val: number) => {
    setTradeScore(val);
    updateCountryDetailWithScores({ tradeScore: val });
  };

  const handleDiplomacyChange = (val: number) => {
    setDiplomacyScore(val);
    updateCountryDetailWithScores({ diplomacyScore: val });
  };

  return createPortal(
    <NotebookModalWrapper onClose={onClose}>
      <div className="root-modal-util-52b6b298fe">
        <div className="satisfaction-modal-header root-modal-util-4450f1d9ee">
          <div className="satisfaction-modal-header-main root-modal-util-935108d13c no-scrollbar">
            <div className="root-modal-util-c7c918256f">
              <div className="root-modal-util-acd42b9a36">
                <Globe aria-hidden="true" className="root-modal-util-ea2c28151c" />
              </div>
              <div>
                <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d">
                  {t('nav_sosial_budaya_doktrin.title')}
                </h2>
              </div>
            </div>
          </div>
          <div className="root-modal-util-6cfc7e6ab3">
            <MenuInfoButton
              title={t('nav_sosial_budaya_doktrin.title')}
              description={t('nav_sosial_budaya_doktrin.subtitle')}
            >
              <div className="mt-4 space-y-3 rounded-2xl border border-root-accent/20 bg-root-canvas p-4 shadow-md sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-root-subtle">
                      {t('nav_sosial_budaya_doktrin.scoreLabel')}
                    </span>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-root-text sm:text-lg">{regime.label}</h3>
                      <span className={`rounded border px-2 py-0.5 text-[11px] font-bold ${regime.color}`}>
                        {regime.badge}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block text-xs font-bold uppercase text-root-subtle">{t('nav_sosial_budaya_doktrin.scoreLabel')}</span>
                    <span className="text-xl font-black text-root-accent sm:text-2xl">{overallScore} / 100</span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-root-subtle">{regime.desc}</p>
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[10px] font-bold uppercase">
                    <span className="flex items-center gap-1 text-rose-400">
                      <Lock className="h-3 w-3" /> {t('nav_sosial_budaya_doktrin.thresholdLowLabel')}
                    </span>
                    <span className="flex items-center gap-1 text-root-accent">
                      {t('nav_sosial_budaya_doktrin.thresholdHighLabel')} <Unlock className="h-3 w-3" />
                    </span>
                  </div>
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full border border-root-accent/20 bg-root-surface sm:h-3">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${overallScore}%`,
                        backgroundColor: getRelationColor(overallScore),
                      }}
                    />
                  </div>
                </div>
              </div>
            </MenuInfoButton>
            <RootModalCloseButton onClick={onClose} />
          </div>
        </div>

        <RootModalSidebarLayout
          ariaLabel={t('nav_sosial_budaya_doktrin.ariaLabel')}
          activeItemId={activeTab}
          contentClassName="root-modal-util-9c12d57a09 space-y-4"
          items={DOCTRINE_TABS.map((tab) => ({
            id: tab.id,
            isActive: activeTab === tab.id,
            onSelect: () => setActiveTab(tab.id),
            label:
              tab.id === "civil"
                ? t('nav_sosial_budaya_doktrin.tabCivil') || tab.label
                : tab.id === "media"
                ? t('nav_sosial_budaya_doktrin.tabMedia') || tab.label
                : t('nav_sosial_budaya_doktrin.tabGlobal') || tab.label,
          }))}
        >
            {/* TAB 1: KEBEBASAN SIPIL & HAM */}
            {activeTab === "civil" && (
              <div className="space-y-4">
                {/* 1. Kebebasan Berbicara */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/kebebasan-sipil-ham/kebebasan-sipil-ham-asset-01.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.speechScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.speechScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {speechScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={speechScore}
                    onChange={(e) => handleSpeechChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.speechScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">🗣️ (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.speechScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* 2. Kebebasan Beragama */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/kebebasan-sipil-ham/kebebasan-sipil-ham-asset-02.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.religionScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.religionScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {religionScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={religionScore}
                    onChange={(e) => handleReligionChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.religionScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">🕊️ (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.religionScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* 3. Hak Demonstrasi & Unjuk Rasa */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/kebebasan-sipil-ham/kebebasan-sipil-ham-asset-03.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.demoScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.demoScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {demoScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={demoScore}
                    onChange={(e) => handleDemoChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🚫 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.demoScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">📢 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.demoScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* 4. Transparansi Pemerintah */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/kebebasan-sipil-ham/kebebasan-sipil-ham-asset-04.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.transparencyScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.transparencyScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {transparencyScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={transparencyScore}
                    onChange={(e) => handleTransparencyChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.transparencyScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">🔍 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.transparencyScore.highNotice')}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: MEDIA & INFORMASI */}
            {activeTab === "media" && (
              <div className="space-y-4">
                {/* Media Konvensional & Sosmed */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/media-informasi/media-informasi-asset-01.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.mediaScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.mediaScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {mediaScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={mediaScore}
                    onChange={(e) => handleMediaChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">📺 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.mediaScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">📱 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.mediaScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* Internet Freedom */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/media-informasi/media-informasi-asset-02.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.internetScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.internetScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {internetScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={internetScore}
                    onChange={(e) => handleInternetChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.internetScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">🌐 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.internetScore.highNotice')}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PERBATASAN & GEOPOLITIK */}
            {activeTab === "global" && (
              <div className="space-y-4">
                {/* Akses Perbatasan */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/perbatasan-geopolitik/perbatasan-geopolitik-asset-01.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.borderScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.borderScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {borderScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={borderScore}
                    onChange={(e) => handleBorderChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.borderScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">✈️ (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.borderScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* Perdagangan & Modal Asing */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/perbatasan-geopolitik/perbatasan-geopolitik-asset-02.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.tradeScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.tradeScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {tradeScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={tradeScore}
                    onChange={(e) => handleTradeChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🔒 (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.tradeScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">📈 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.tradeScore.highNotice')}</span>
                    </div>
                  </div>
                </div>

                {/* Multilateralisme & Aliansi */}
                <div className="p-4 bg-root-canvas rounded-xl border border-root-accent/20 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                        <Image loading="eager" decoding="sync" unoptimized src="/images/game/interface/sub-tabs/sosial-budaya/doktrin-keterbukaan/perbatasan-geopolitik/perbatasan-geopolitik-asset-03.svg" alt="" aria-hidden="true" width={56} height={56} className="h-14 w-14 object-contain" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-root-text">
                          {t('nav_sosial_budaya_doktrin.indicators.diplomacyScore.title')}
                        </h4>
                        <p className="text-xs text-root-subtle">
                          {t('nav_sosial_budaya_doktrin.indicators.diplomacyScore.desc')}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-root-accent bg-root-surface px-3 py-1 rounded-lg border border-root-accent/30">
                      {diplomacyScore}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={diplomacyScore}
                    onChange={(e) => handleDiplomacyChange(Number(e.target.value))}
                    className="w-full accent-root-accent cursor-pointer"
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pt-1">
                    <div className="p-2 rounded bg-rose-950/40 border border-rose-500/30 text-rose-300">
                      <span className="font-bold block">🛡️ (&lt;30%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.diplomacyScore.lowNotice')}</span>
                    </div>
                    <div className="p-2 rounded bg-emerald-950/40 border border-emerald-500/30 text-emerald-300">
                      <span className="font-bold block">🤝 (&gt;70%):</span>
                      <span>{t('nav_sosial_budaya_doktrin.indicators.diplomacyScore.highNotice')}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

        </RootModalSidebarLayout>
      </div>
    </NotebookModalWrapper>,
    document.body
  );
}