"use client"
import React, { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { 
  X, FileText, Plus, CheckCircle, ChevronDown, Users, ThumbsUp, ThumbsDown, 
  Clock, Package
} from "lucide-react";
import { COUNTRIES_DATA } from "../../../../../../map_system/map-data";
import { calculateResolusiVoting } from "../../voting_logic/resolusiPBB_logic";
import NotebookModalWrapper from "../../../../NotebookModalWrapper";
import RootModalCloseButton from "@/app/page/root_modals_design_menu/RootModalCloseButton";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";

// 🔥 PERBAIKAN: Hapus ekstensi .tsx di bagian import
import CountryTargetModal from "./2_negara_target";
import CountryListModal from "./3_jumlah_suara";
import ModalSetuju from "./4_modal_setuju";
import ModalMenolak from "./5_modal_menolak";
import ModalAbstain from "./6_modal_abstain";
import PilihProdukLarangan from "../1_pilihProdukLarangan";
import { ActiveResolutionItem, loadActiveResolutions, saveActiveResolutions, calculate206AIVotes, TOTAL_UN_MEMBERS, getSimulationDateString, getResolutionCountryBreakdown, getResolutionBribeCost, tickPBBResolutions } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic";
import { tickPBBSecurityCouncil } from "../../2_keamanan_PBB/logic/keamananPBBUILogic";
import { PBB_RESOLUTION_DURATION_OPTIONS } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic";
import {
  formatProductionProductName,
  PRODUCTION_BAN_CATEGORIES,
} from "../logic/productionBanCatalog";
import { clearAnnexedCountryVotes, isCountryAnnexed } from "../../pbbVotingEligibility";
import { getIsoForCountryName } from "../../pbbCountryIso";
import { useGeopoliticsMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useGeopoliticsMenuTranslation";

interface ResolusiPBBProps {
  selectedCountry: any;
  countryDetail: Record<string, unknown> | null;
  setCountryDetail?: (update: (previous: Record<string, unknown> | null) => Record<string, unknown> | null) => void;
}

interface CountryOption {
  id: number;
  name: string;
  iso: string;
  continent: string;
}

// Helper function yang diekspor agar bisa digunakan file lain
export const renderFlag = (iso: string | undefined, altName: string, size: "sm" | "md" = "md") => {
  const wClass = size === "sm" ? "w-5 h-3.5" : "w-6 h-4";
  const resolvedIso = getIsoForCountryName(altName);
  const suppliedIso = iso?.trim().toLowerCase().split("-").pop();
  const flagCode = resolvedIso !== "un"
    ? resolvedIso
    : suppliedIso && /^[a-z]{2}$/.test(suppliedIso) && suppliedIso !== "un"
      ? suppliedIso
      : "";
  if (!flagCode) {
    return (
      <span
        role="img"
        aria-label={`Bendera ${altName} tidak tersedia`}
        className={`${wClass} rounded-sm flex-shrink-0 flex items-center justify-center bg-root-canvas text-[10px]`}
      >
        🏳️
      </span>
    );
  }
  return (
    <div className={`${wClass} rounded-sm overflow-hidden border border-root-accent/20 flex-shrink-0 shadow-sm bg-root-canvas relative flex items-center justify-center`}>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[10px]">
        🏳️
      </span>
      <img
        src={`/images/flags/${flagCode}.png`}
        alt={altName}
        className="w-full h-full object-cover absolute inset-0"
        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
      />
    </div>
  );
};

export const formatCountryName = (name: string) => {
  return name
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

export default function ResolusiPBB({ selectedCountry, countryDetail, setCountryDetail }: ResolusiPBBProps) {
  const { language, pbb } = useGeopoliticsMenuTranslation();
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [selectedType, setSelectedType] = useState<string>("war_ban");
  const [selectedDuration, setSelectedDuration] = useState<string>("1 bulan");
  const [selectedTarget, setSelectedTarget] = useState<CountryOption | null>(null);
  const [selectedProductKey, setSelectedProductKey] = useState<string | null>(null);
  const [isProductionProductModalOpen, setIsProductionProductModalOpen] = useState(false);

  const [isCountryModalOpen, setIsCountryModalOpen] = useState(false);
  const [activeContinent, setActiveContinent] = useState<string>("");

  const [isDurationOpen, setIsDurationOpen] = useState(false);
  
  const [isSupportersModalOpen, setIsSupportersModalOpen] = useState(false);
  const [isOpponentsModalOpen, setIsOpponentsModalOpen] = useState(false);

  const [activeModalResolution, setActiveModalResolution] = useState<ActiveResolutionItem | null>(null);
  const [modalSetujuOpen, setModalSetujuOpen] = useState(false);
  const [modalMenolakOpen, setModalMenolakOpen] = useState(false);
  const [modalAbstainOpen, setModalAbstainOpen] = useState(false);

  const durationRef = useRef<HTMLDivElement>(null);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [allies, setAllies] = useState<CountryOption[]>([]);
  const [annexationRevision, setAnnexationRevision] = useState(0);
  
  const [voteStats, setVoteStats] = useState<{ supporters: CountryOption[], opponents: CountryOption[], hasDiplomaticRelation: boolean }>({
    supporters: [],
    opponents: [],
    hasDiplomaticRelation: false
  });

  const RESOLUTION_ACTIONS = [
    { id: 'war_ban', image: '/images/game/interface/sub-tabs/geopolitik/resolusi-pbb/larangan-perang.svg', label: 'Larangan Perang', desc: 'Dilarang melakukan peperangan antar negara di seluruh dunia selama periode yang dipilih.' },
    { id: 'arms_embargo', image: '/images/game/interface/sub-tabs/geopolitik/resolusi-pbb/embargo-penjualan-senjata.svg', label: 'Embargo Penjualan Senjata', desc: 'Perdagangan senjata dilarang selama periode yang dipilih.' },
    { id: 'economic_embargo', image: '/images/game/interface/sub-tabs/geopolitik/resolusi-pbb/embargo-ekonomi.svg', label: 'Embargo Ekonomi', desc: 'Produksi sektor industri dan tambang selain emas serta pendapatan non-emas turun 60% selama periode yang dipilih.' },
    { id: 'military_invasion', image: '/images/game/interface/sub-tabs/geopolitik/resolusi-pbb/resolusi-invasi.svg', label: 'Resolusi Invasi', desc: 'Resolusi memungkinkan negara diinvasi tanpa kecaman oleh negara lain.' },
    { id: 'production_ban', image: '/images/game/interface/sub-tabs/geopolitik/resolusi-pbb/larangan-produksi.svg', label: 'Larangan Produksi', desc: 'Produksi produk yang dipilih dihentikan selama periode yang dipilih.' },
  ];
  const actionTranslationKeys: Record<string, string> = {
    war_ban: "warBan",
    arms_embargo: "armsEmbargo",
    economic_embargo: "economicEmbargo",
    military_invasion: "invasion",
    production_ban: "productionBan",
  };
  const actionLabel = (type: string) => {
    const key = actionTranslationKeys[type];
    return key ? pbb(`resolution.${key}`) : pbb("common.resolutionTitle");
  };
  const actionDescription = (type: string) => {
    const key = actionTranslationKeys[type];
    return key ? pbb(`resolution.${key}Desc`) : "";
  };
  const durationLabel = (duration: string) => {
    const keys: Record<string, string> = {
      "1 bulan": "duration.month1",
      "3 bulan": "duration.month3",
      "6 bulan": "duration.month6",
      "9 bulan": "duration.month9",
      "1 tahun": "duration.year1",
      "30 Hari": "duration.days30",
    };
    return keys[duration] ? pbb(keys[duration]) : duration;
  };
  const resolutionLabel = (resolution: ActiveResolutionItem) => {
    const label = actionLabel(resolution.type);
    if (resolution.type !== "production_ban") return label;
    const storedProduct = resolution.label.split(":").slice(1).join(":").trim();
    const productKey = resolution.productKey || PRODUCTION_BAN_CATEGORIES
      .flatMap(category => category.products)
      .find(key => formatProductionProductName(key).toLowerCase() === storedProduct.toLowerCase()
        || key.replace(/_/g, " ").toLowerCase() === storedProduct.toLowerCase());
    const product = productKey ? pbb(`products.items.${productKey}`) : storedProduct;
    return product ? `${label}: ${product}` : label;
  };

  useEffect(() => {
    if (COUNTRIES_DATA && Array.isArray(COUNTRIES_DATA)) {
      const formatted = COUNTRIES_DATA
        .filter((c) => {
          if (!c.country || !c.iso) return false;
          return true;
        })
        .map((c) => ({
          id: c.id,
          name: formatCountryName(c.country),
          iso: c.iso.toLowerCase(),
          continent: c.continent || 'Lainnya'
        }));
      setCountries(formatted);
    } else {
      setCountries([{ id: 0, name: "Indonesia (Fallback)", iso: "id", continent: "Asia" }]);
    }
  }, [annexationRevision]);

  const votingCountries = useMemo(
    () => countries.filter(country => !isCountryAnnexed(country.name, country.iso)),
    [countries, annexationRevision]
  );

  const isSelectedCountryAnnexed = isCountryAnnexed(
    selectedCountry?.country || "",
    selectedCountry?.iso
  );

  useEffect(() => {
    const refreshAnnexedVotes = () => {
      setAnnexationRevision(revision => revision + 1);
      clearAnnexedCountryVotes(selectedCountry?.country || "", selectedCountry?.iso);
      const currentDate = getSimulationDateString();
      tickPBBResolutions(currentDate, undefined, selectedCountry?.country);
      tickPBBSecurityCouncil(currentDate, undefined, selectedCountry?.country);
    };
    window.addEventListener("map_territory_color_updated", refreshAnnexedVotes);
    return () => window.removeEventListener("map_territory_color_updated", refreshAnnexedVotes);
  }, [selectedCountry]);

  const groupedCountries = useMemo<Record<string, CountryOption[]>>(() => {
    return countries.reduce((acc, country) => {
      const continent = country.continent || 'Lainnya';
      if (!acc[continent]) acc[continent] = [];
      acc[continent].push(country);
      return acc;
    }, {} as Record<string, CountryOption[]>);
  }, [countries]);

  const activeCountryBreakdown = useMemo(() => {
    if (!activeModalResolution) return { supporters: [], opponents: [], abstain: [] };
    const userCountryName = selectedCountry?.country || 'Indonesia';
    return getResolutionCountryBreakdown(activeModalResolution, countries, userCountryName);
  }, [activeModalResolution, countries, selectedCountry]);

  useEffect(() => {
    const keys = Object.keys(groupedCountries);
    if (keys.length > 0 && !activeContinent) {
      setActiveContinent(keys[0]);
    }
  }, [groupedCountries, activeContinent]);

  useEffect(() => {
    const safeCountries = Array.isArray(votingCountries) ? votingCountries : [];
    if (safeCountries.length === 0) return;
    const userCountryId = selectedCountry?.id || 0;
    const seed = (userCountryId * 31 + 7) % safeCountries.length;
    const totalAllies = Math.floor(20 + (seed % 20));
    const alliesList: any[] = [];
    const usedIndices = new Set();
    usedIndices.add(userCountryId);
    let attempts = 0;
    while (alliesList.length < totalAllies && attempts < 1000) {
      const randomIndex = (seed + attempts * 13) % safeCountries.length;
      if (!usedIndices.has(randomIndex)) {
        usedIndices.add(randomIndex);
        alliesList.push(safeCountries[randomIndex]);
      }
      attempts++;
    }
    setAllies(alliesList);
  }, [votingCountries, selectedCountry]);

  useEffect(() => {
    if (selectedType === 'war_ban') {
      const safeCountries = Array.isArray(votingCountries) ? votingCountries : [];
      const supportersList = allies;
      const opponentsList = safeCountries.filter(c => !allies.some(ally => ally.id === c.id));
      setVoteStats({
        supporters: supportersList,
        opponents: opponentsList,
        hasDiplomaticRelation: true
      });
      return;
    }

    if (!selectedTarget || !selectedCountry || votingCountries.length === 0) {
      setVoteStats({ supporters: [], opponents: [], hasDiplomaticRelation: false });
      return;
    }

    (async () => {
      const result = await calculateResolusiVoting(
        selectedCountry.country,
        selectedTarget.name,
        votingCountries
      ) ?? { supporters: [], opponents: [], hasDiplomaticRelation: false };

      let supportersList: CountryOption[] = [];
      let opponentsList: CountryOption[] = [];
      
      const rawSupporters = result?.supporters ?? [];
      const rawOpponents = result?.opponents ?? [];

      if (typeof rawSupporters === 'number') {
        const isTargetAlly = allies.some(ally => ally.id === selectedTarget.id);
        if (isTargetAlly) {
          supportersList = votingCountries.filter(c => !allies.some(ally => ally.id === c.id) && c.id !== selectedTarget.id);
          opponentsList = allies.filter(c => c.id !== selectedTarget.id);
        } else {
          supportersList = allies;
          opponentsList = votingCountries.filter(c => !allies.some(ally => ally.id === c.id) && c.id !== selectedTarget.id);
        }
      } else if (Array.isArray(rawSupporters)) {
        supportersList = rawSupporters;
        opponentsList = Array.isArray(rawOpponents) ? rawOpponents : [];
      } else {
        supportersList = [];
        opponentsList = [];
      }

      setVoteStats({
        supporters: supportersList,
        opponents: opponentsList,
        hasDiplomaticRelation: result?.hasDiplomaticRelation || false
      });
    })();
  }, [selectedTarget, selectedCountry, votingCountries, allies]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (durationRef.current && !durationRef.current.contains(event.target as Node)) setIsDurationOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const isAnyModalOpen = showCreateModal || isCountryModalOpen || isSupportersModalOpen || isOpponentsModalOpen;
    if (isAnyModalOpen) {
      const scrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';
      document.body.style.overflowY = 'hidden';
    } else {
      const scrollY = document.body.style.top;
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      document.body.style.overflowY = '';
      if (scrollY) {
        window.scrollTo(0, parseInt(scrollY || '0', 10) * -1);
      }
    }
  }, [showCreateModal, isCountryModalOpen, isSupportersModalOpen, isOpponentsModalOpen]);

  const isWarBan = selectedType === 'war_ban';
  const isProductionBan = selectedType === 'production_ban';
  const selectedProductCategory = selectedProductKey
    ? PRODUCTION_BAN_CATEGORIES.find(category =>
        category.products.some(productKey => productKey === selectedProductKey)
      )
    : undefined;

  const [activeResolutions, setActiveResolutions] = useState<ActiveResolutionItem[]>([]);

  useEffect(() => {
    const syncData = () => {
      if (typeof loadActiveResolutions === 'function') {
        const loaded = loadActiveResolutions();
        setActiveResolutions(loaded);
      }
    };
    syncData();

    if (typeof window !== 'undefined') {
      window.addEventListener('pbb_active_resolutions_updated', syncData);
      const timer = setInterval(syncData, 1000);
      return () => {
        window.removeEventListener('pbb_active_resolutions_updated', syncData);
        clearInterval(timer);
      };
    }
  }, []);

  const handleVote = (resId: string, voteType: 'yes' | 'no' | 'abstain') => {
    if (isSelectedCountryAnnexed) return;
    const currentList = typeof loadActiveResolutions === 'function' ? loadActiveResolutions() : activeResolutions;
    const targetRes = currentList.find(r => r.id === resId);
    if (targetRes && targetRes.status !== 'voting') return;

    const updated = currentList.map(item => {
      if (item.id !== resId) return item;
      const prevVote = item.userVote;
      const newStats = { ...item.voteStats };
      if (prevVote === 'yes') newStats.supportersCount--;
      if (prevVote === 'no') newStats.opponentsCount--;
      if (prevVote === 'abstain') newStats.abstainCount--;

      if (voteType === 'yes') newStats.supportersCount++;
      if (voteType === 'no') newStats.opponentsCount++;
      if (voteType === 'abstain') newStats.abstainCount++;

      return {
        ...item,
        userVote: voteType,
        voteStats: newStats
      };
    });

    setActiveResolutions(updated);
    const updatedTarget = updated.find(r => r.id === resId);
    if (updatedTarget && activeModalResolution?.id === resId) {
      setActiveModalResolution(updatedTarget);
    }

    saveActiveResolutions(updated);
  };

  const handleBribeCountry = (resId: string, countryIso: string, toVote: 'yes' | 'no' | 'abstain') => {
    const currentList = typeof loadActiveResolutions === 'function' ? loadActiveResolutions() : activeResolutions;
    const targetRes = currentList.find(r => r.id === resId);
    if (!targetRes || targetRes.status !== 'voting') return;
    if (!targetRes.userVote || !setCountryDetail) {
      window.dispatchEvent(new CustomEvent('neosantara_system_notification', {
        detail: {
          title: pbb("notifications.bribeErrorTitle"),
          sender: pbb("notifications.bribeSender"),
          message: !targetRes.userVote
            ? pbb("notifications.bribeNeedVote")
            : pbb("notifications.bribeNoBudgetData"),
          type: 'peringkat',
        },
      }));
      return;
    }

    const country = countries.find(candidate => candidate.iso.toLowerCase() === countryIso.toLowerCase());
    if (!country) return;
    const bribeCost = getResolutionBribeCost(country.name);
    const availableBudget = Math.max(0, Number(countryDetail?.anggaran) || 0);
    if (availableBudget < bribeCost) {
      window.dispatchEvent(new CustomEvent('neosantara_system_notification', {
        detail: {
          title: pbb("notifications.insufficientFundsTitle"),
          sender: pbb("notifications.financeSender"),
          message: pbb("notifications.bribeInsufficientFunds", {
            country: country.name,
            required: bribeCost.toLocaleString(language),
            available: availableBudget.toLocaleString(language),
          }),
          type: 'peringkat',
        },
      }));
      return;
    }

    const currentBreakdown = getResolutionCountryBreakdown(
      targetRes,
      countries,
      selectedCountry?.country || 'Indonesia'
    );
    const normalizedIso = countryIso.toLowerCase();
    const currentVote = currentBreakdown.supporters.some(candidate => candidate.iso.toLowerCase() === normalizedIso)
      ? 'yes'
      : currentBreakdown.opponents.some(candidate => candidate.iso.toLowerCase() === normalizedIso)
        ? 'no'
        : currentBreakdown.abstain.some(candidate => candidate.iso.toLowerCase() === normalizedIso)
          ? 'abstain'
          : null;
    if (!currentVote || currentVote === toVote) return;

    const updated = currentList.map(item => {
      if (item.id !== resId) return item;

      const newStats = { ...item.voteStats };

      if (currentVote === 'yes') newStats.supportersCount = Math.max(0, newStats.supportersCount - 1);
      if (currentVote === 'no') newStats.opponentsCount = Math.max(0, newStats.opponentsCount - 1);
      if (currentVote === 'abstain') newStats.abstainCount = Math.max(0, newStats.abstainCount - 1);

      if (toVote === 'yes') newStats.supportersCount++;
      if (toVote === 'no') newStats.opponentsCount++;
      if (toVote === 'abstain') newStats.abstainCount++;

      const customBribes = { ...(item.bribedCountries || {}), [countryIso.toLowerCase()]: toVote };

      return {
        ...item,
        voteStats: newStats,
        bribedCountries: customBribes
      };
    });

    setActiveResolutions(updated);
    const updatedTarget = updated.find(r => r.id === resId);
    if (updatedTarget && activeModalResolution?.id === resId) {
      setActiveModalResolution(updatedTarget);
    }

    saveActiveResolutions(updated);
    setCountryDetail(previous => previous
      ? { ...previous, anggaran: Math.max(0, (Number(previous.anggaran) || 0) - bribeCost) }
      : previous
    );
    window.dispatchEvent(new CustomEvent('neosantara_system_notification', {
      detail: {
        title: pbb("notifications.bribeSuccessTitle"),
        sender: pbb("notifications.bribeSender"),
        message: pbb("notifications.bribeSuccess", {
          country: country.name,
          vote: pbb(toVote === "yes" ? "common.support" : toVote === "no" ? "common.reject" : "common.abstain"),
          resolution: resolutionLabel(targetRes),
          cost: bribeCost.toLocaleString(language),
        }),
        type: 'peringkat',
      },
    }));
  };

  const handleSubmitResolution = () => {
    if (!selectedTarget && !isProductionBan && !isWarBan) {
      return;
    }
    if (isProductionBan && !selectedProductKey) return;
    const selectedProductName = selectedProductKey
      ? formatProductionProductName(selectedProductKey)
      : null;
    const activeAction = RESOLUTION_ACTIONS.find(a => a.id === selectedType);
    const votes = typeof calculate206AIVotes === 'function'
      ? calculate206AIVotes(
          30,
          isSelectedCountryAnnexed ? null : 'yes',
          selectedCountry?.country || 'Indonesia',
          selectedTarget?.name || 'Seluruh Dunia (Global)',
          selectedType,
          selectedCountry?.country || 'Indonesia'
        )
      : { supportersCount: 1, opponentsCount: 0, abstainCount: 0 };

    const targetName = isWarBan
      ? 'Seluruh Dunia (Global)'
      : isProductionBan
        ? `Larangan Produksi Global: ${selectedProductName || 'Produk'}`
        : selectedTarget?.name || 'Target';

    const targetIso = isWarBan
      ? 'un'
      : isProductionBan
        ? 'un'
        : selectedTarget?.iso || 'id';

    const newRes: ActiveResolutionItem = {
      id: `res-user-${Date.now()}`,
      proposer: {
        name: selectedCountry?.country || 'Indonesia',
        iso: getIsoForCountryName(selectedCountry?.country || 'Indonesia')
      },
      target: {
        name: targetName,
        iso: targetIso
      },
      type: selectedType,
      label: isProductionBan && selectedProductName
        ? `${activeAction?.label || 'Larangan Produksi'}: ${selectedProductName}`
        : activeAction?.label || 'Resolusi PBB',
      desc: isProductionBan && selectedProductName
        ? `Produksi ${selectedProductName} dihentikan selama periode yang dipilih.`
        : activeAction?.desc || '',
      duration: selectedDuration,
      productKey: selectedProductKey || undefined,
      daysRemaining: 30,
      voteStats: {
        supportersCount: votes.supportersCount,
        opponentsCount: votes.opponentsCount,
        abstainCount: votes.abstainCount
      },
      userVote: isSelectedCountryAnnexed ? null : 'yes',
      status: 'voting',
      createdAt: getSimulationDateString(),
      notified10Days: false
    };

    setActiveResolutions(prev => {
      const newList = [newRes, ...prev];
      saveActiveResolutions(newList);
      return newList;
    });

    setShowCreateModal(false);
    setSelectedTarget(null);
    setSelectedProductKey(null);
  };

  // 🔥 Logika Toggle (Unselect jika klik negara yang sama)
  const handleSelectTarget = (country: CountryOption) => {
    if (selectedTarget?.id === country.id) {
      setSelectedTarget(null);
    } else {
      setSelectedTarget(country);
    }
    setIsCountryModalOpen(false);
  };

  return (
    <div className="space-y-4 relative">
      
      {/* UI Utama: Card Status */}
      <div className="bg-root-canvas border border-root-accent/20 p-8 rounded-xl shadow-lg flex flex-col items-center justify-center text-center space-y-4 min-h-[260px]">
        <div className="p-3 rounded-full bg-root-accent/10 border border-root-accent/30">
          <FileText className="h-8 w-8 text-root-accent" />
        </div>
        <div>
          <h3 className="text-lg font-black text-root-text uppercase tracking-wide">
            {activeResolutions.length > 0 ? pbb("resolution.activeTitle") : pbb("resolution.emptyTitle")}
          </h3>
          <p className="text-xs text-root-subtle mt-1 max-w-md">
            {pbb("resolution.createHint")}
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="mt-2 px-6 py-3 rounded-xl bg-root-accent text-root-canvas border border-root-accent shadow-lg shadow-root-accent/20 text-sm font-black uppercase tracking-wider flex items-center gap-2 hover:bg-root-accent/80 active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="h-5 w-5" />
          {pbb("council.createButton")}
        </button>
      </div>

      {/* 🔥 DAFTAR LOGIKA UI RESOLUSI AKTIF DIBALAS/DIBAHAS DI BAWAH BUTTON */}
      {activeResolutions.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-black text-root-accent uppercase tracking-widest flex items-center gap-2">
              <Clock className="w-4 h-4 text-root-accent" />
              {pbb("resolution.activeAgenda", { count: activeResolutions.length })}
            </h4>
            <span className="text-[10px] font-bold text-root-subtle uppercase tracking-wider">
              {pbb("root.tabResolution")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {activeResolutions.map((res) => (
              <div 
                key={res.id}
                className="bg-root-canvas border border-root-accent/30 p-5 rounded-xl shadow-lg relative space-y-4 hover:border-root-accent/50 transition-all"
              >
                {/* Header Card Resolusi */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-root-accent/15 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black text-root-accent bg-root-accent/10 px-3 py-1 rounded-lg border border-root-accent/30 uppercase">
                      {resolutionLabel(res)}
                    </span>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md border ${
                      res.daysRemaining === 0 
                        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20' 
                        : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                    }`}>
                      {pbb("common.daysLeft", { count: res.daysRemaining })}
                    </span>
                  </div>

                  <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-md border ${
                    res.daysRemaining === 0 || res.status !== 'voting'
                      ? res.status === 'passed'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                        : 'bg-rose-500/15 text-rose-400 border-rose-500/40'
                      : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                  }`}>
                    {res.daysRemaining === 0 || res.status !== 'voting'
                      ? res.status === 'passed' ? pbb("resolution.statusPassed") : pbb("resolution.statusRejected")
                      : pbb("resolution.statusVoting")}
                  </span>
                </div>

                {/* Info Pengusul & Target */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-root-canvas p-3.5 rounded-xl border border-root-accent/15">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-root-subtle uppercase">{pbb("common.proposer")}</span>
                    <div className="flex items-center gap-2">
                      {renderFlag(res.proposer.iso, res.proposer.name, "sm")}
                      <span className="text-xs font-bold text-root-text">{res.proposer.name}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-root-subtle uppercase">{pbb("common.target")}</span>
                    <div className="flex items-center gap-2">
                      {renderFlag(res.target.iso, res.target.name, "sm")}
                      <span className="text-xs font-bold text-root-text">{res.target.name}</span>
                    </div>
                  </div>
                </div>

                {/* Badge Kategori & Deskripsi */}
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-root-accent/10 border border-root-accent/30 text-root-accent text-[10px] font-black uppercase tracking-wider">
                    <span>{pbb("common.category")} {resolutionLabel(res)}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-300 leading-relaxed">
                    {actionDescription(res.type)}
                  </p>
                </div>

                {/* Info Durasi & Sisa Hari / Cooldown Penghapusan */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[11px] font-bold text-root-subtle bg-root-canvas px-3.5 py-2 rounded-lg border border-root-accent/10">
                  <span className="text-root-accent">{pbb("common.duration")} {durationLabel(res.duration || '30 Hari')}</span>
                  <span>•</span>
                  {res.status === 'voting' ? (
                    <span>{pbb("common.voteProgress", { remaining: res.daysRemaining, elapsed: 30 - res.daysRemaining })}</span>
                  ) : res.status === 'passed' ? (
                    <span>{pbb("common.activeRemaining", { count: res.daysRemaining })}</span>
                  ) : (
                    <span>{pbb("common.cooldown", { count: res.daysRemaining })}</span>
                  )}
                </div>

                {/* Perolehan Suara & Voting User */}
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-2 border-t border-root-accent/15">
                  <div className="flex items-center gap-2 sm:gap-4 text-xs font-bold w-full md:w-auto justify-around">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModalResolution(res);
                        setModalSetujuOpen(true);
                      }}
                      className="flex items-center gap-1.5 text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/30 hover:bg-emerald-500/20 active:scale-95 transition-all cursor-pointer"
                    >
                      <ThumbsUp className="w-4 h-4" />
                      <span>{Math.round(res.voteStats.supportersCount)} {pbb("common.support")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModalResolution(res);
                        setModalMenolakOpen(true);
                      }}
                      className="flex items-center gap-1.5 text-rose-400 bg-rose-500/10 px-3 py-1.5 rounded-lg border border-rose-500/30 hover:bg-rose-500/20 active:scale-95 transition-all cursor-pointer"
                    >
                      <ThumbsDown className="w-4 h-4" />
                      <span>{Math.round(res.voteStats.opponentsCount)} {pbb("common.reject")}</span>
                    </button>
                    {res.voteStats.abstainCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveModalResolution(res);
                          setModalAbstainOpen(true);
                        }}
                        className="flex items-center gap-1.5 text-slate-300 bg-slate-500/10 px-3 py-1.5 rounded-lg border border-slate-500/30 hover:bg-slate-500/20 active:scale-95 transition-all cursor-pointer"
                      >
                        <span>{Math.round(res.voteStats.abstainCount)} {pbb("common.abstain")}</span>
                      </button>
                    )}
                  </div>

                  {/* Tombol Aksi Vote Player */}
                  <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                    <span className="text-[10px] font-bold text-root-subtle uppercase mr-1">
                      {isSelectedCountryAnnexed
                        ? pbb("resolution.annexedVote")
                        : res.status !== 'voting' ? pbb("resolution.voteClosed") : pbb("resolution.yourVote")}
                    </span>
                    <button
                      disabled={res.status !== 'voting' || isSelectedCountryAnnexed}
                      onClick={() => handleVote(res.id, 'yes')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        res.status !== 'voting'
                          ? res.userVote === 'yes'
                            ? 'bg-emerald-500/50 text-slate-950 cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-emerald-400/40 border border-emerald-500/10 cursor-not-allowed opacity-40'
                          : res.userVote === 'yes'
                            ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30 cursor-pointer'
                            : 'bg-root-canvas text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer'
                      }`}
                    >
                      {pbb("common.support")}
                    </button>
                    <button
                      disabled={res.status !== 'voting' || isSelectedCountryAnnexed}
                      onClick={() => handleVote(res.id, 'no')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        res.status !== 'voting'
                          ? res.userVote === 'no'
                            ? 'bg-rose-500/50 text-white cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-rose-400/40 border border-rose-500/10 cursor-not-allowed opacity-40'
                          : res.userVote === 'no'
                            ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30 cursor-pointer'
                            : 'bg-root-canvas text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 cursor-pointer'
                      }`}
                    >
                      {pbb("common.reject")}
                    </button>
                    <button
                      disabled={res.status !== 'voting' || isSelectedCountryAnnexed}
                      onClick={() => handleVote(res.id, 'abstain')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        res.status !== 'voting'
                          ? res.userVote === 'abstain'
                            ? 'bg-slate-400/50 text-slate-950 cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-slate-400/40 border border-slate-500/10 cursor-not-allowed opacity-40'
                          : res.userVote === 'abstain'
                            ? 'bg-slate-400 text-slate-950 shadow-md cursor-pointer'
                            : 'bg-root-canvas text-slate-400 border border-slate-500/30 hover:bg-slate-500/20 cursor-pointer'
                      }`}
                    >
                      {pbb("common.abstain")}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL UTAMA AJUKAN RESOLUSI */}
      {showCreateModal && createPortal(
        <NotebookModalWrapper
          onClose={() => setShowCreateModal(false)}
          zIndexClass="z-[200]"
        >
          <div className="root-modal-util-b74379da23">
            
            <RootInfoModalHeader
              title={pbb("resolution.createTitle")}
              onClose={() => setShowCreateModal(false)}
              icon={<FileText />}
              size="standard"
            />

            <div className="flex-1 p-4 sm:p-6 bg-root-surface relative z-10 flex flex-col items-center overflow-y-auto custom-scrollbar">
              <div className="w-full max-w-4xl space-y-6 sm:space-y-8 py-2">
                
                <div>
                  <div className="flex flex-wrap justify-center items-center gap-4">
                    {RESOLUTION_ACTIONS.map((action) => {
                      const isActive = selectedType === action.id;
                      return (
                        <button
                          key={action.id}
                          onClick={() => setSelectedType(action.id)}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col items-center justify-center w-28 h-28 group ${
                            isActive
                              ? 'border-root-accent bg-root-accent/15 shadow-md text-root-accent'
                              : 'border-root-accent/20 bg-root-canvas text-root-subtle hover:border-root-accent/50 hover:text-root-text'
                          }`}
                          title={actionLabel(action.id)}
                        >
                          <Image loading="eager" decoding="sync" unoptimized src={action.image} alt="" aria-hidden="true" width={64} height={64} className="h-16 w-16 shrink-0 object-contain" />
                          <span className="text-[10px] font-bold mt-1.5 text-center leading-tight">{actionLabel(action.id)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedType && (
                  <div className="text-center">
                    <h3 className="text-2xl font-black text-root-text uppercase tracking-wide">
                      {actionLabel(selectedType)}
                    </h3>
                    <p className="text-sm text-root-subtle mt-2 leading-relaxed max-w-2xl mx-auto">
                      {actionDescription(selectedType)}
                    </p>
                  </div>
                )}

                <div className={`grid grid-cols-1 ${isWarBan ? '' : 'md:grid-cols-2'} gap-6`}>
                  <div className={isWarBan ? 'w-full' : ''}>
                    <p className="text-[10px] font-black text-root-accent uppercase tracking-wider mb-2">{pbb("common.durationSelect")}</p>
                    <div className="relative" ref={durationRef}>
                      <button type="button" onClick={() => setIsDurationOpen(!isDurationOpen)} className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-root-canvas text-root-text border border-root-accent/30 shadow-md hover:border-root-accent/60 transition-all cursor-pointer">
                        <span className="text-sm font-bold">{durationLabel(selectedDuration)}</span>
                        <div className="flex items-center gap-1"><Clock className="w-4 h-4 text-root-accent" /></div>
                      </button>
                      {isDurationOpen && (
                        <div className="absolute top-full left-0 right-0 mt-2 bg-root-canvas border border-root-accent/30 rounded-xl shadow-xl z-30 overflow-hidden">
                          {PBB_RESOLUTION_DURATION_OPTIONS.map((dur) => (
                            <button key={dur} onClick={() => { setSelectedDuration(dur); setIsDurationOpen(false); }} className={`w-full px-5 py-3 text-left text-sm font-bold transition-colors cursor-pointer hover:bg-root-accent/10 ${selectedDuration === dur ? 'bg-root-accent/20 text-root-accent' : 'text-root-text'}`}>{durationLabel(dur)}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {!isWarBan && (
                    <div>
                      <p className="text-[10px] font-black text-root-accent uppercase tracking-wider mb-2">
                        {isProductionBan ? pbb("resolution.productSelect") : pbb("common.countrySelect")}
                      </p>
                      
                      {isProductionBan ? (
                        <div>
                          <button
                            type="button"
                            onClick={() => setIsProductionProductModalOpen(true)}
                            className="w-full min-h-[52px] flex items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-root-canvas text-root-text border border-root-accent/30 shadow-md hover:border-root-accent/60 transition-all cursor-pointer"
                          >
                            <span className={`text-sm font-bold ${selectedProductKey ? 'text-root-accent' : 'text-root-subtle'}`}>
                              {selectedProductKey
                                ? `${pbb(`products.categories.${selectedProductCategory?.id}`)}: ${pbb(`products.items.${selectedProductKey}`)}`
                                : pbb("resolution.productSelect")}
                            </span>
                            <Package className="w-4 h-4 text-root-accent" />
                          </button>
                          <p className="text-[10px] text-root-subtle mt-2">{pbb("resolution.productHelp")}</p>
                        </div>
                      ) : (
                        <button 
                          type="button"
                          onClick={() => setIsCountryModalOpen(true)}
                          className="w-full flex items-center justify-between gap-3 px-5 py-3.5 rounded-xl bg-root-canvas text-root-text border border-root-accent/30 shadow-md hover:border-root-accent/60 transition-all cursor-pointer"
                        >
                          <div className="flex items-center gap-3 truncate">
                            {selectedTarget ? (
                              <>
                                {renderFlag(selectedTarget.iso, selectedTarget.name, "sm")}
                                <span className="text-sm font-bold truncate">{selectedTarget.name}</span>
                              </>
                            ) : (
                              <span className="text-sm font-bold text-root-subtle">{pbb("resolution.targetPlaceholder")}</span>
                            )}
                          </div>
                          <ChevronDown className="w-4 h-4 text-root-accent" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-4">
                  <span className="text-sm font-bold text-root-subtle">{pbb("common.voteDuration")}</span>
                  <div className="flex items-center gap-2"><span className="text-sm font-bold text-root-accent">30 h.</span><Clock className="w-4 h-4 text-root-accent" /></div>
                </div>

                <div className="p-6 rounded-2xl bg-root-canvas border border-root-accent/20 shadow-inner">
                  <p className="text-center text-[11px] font-black text-root-subtle uppercase tracking-wider mb-4">{pbb("common.estimatedVotes")}</p>
                  <div className="flex justify-between items-center px-4 max-w-sm mx-auto gap-3">
                    <button
                      onClick={() => { if (voteStats.supporters.length > 0) setIsSupportersModalOpen(true); }}
                      className={`flex flex-col items-center w-full px-4 py-3 rounded-xl border transition-all duration-200 shadow-sm ${
                        voteStats.supporters.length === 0
                          ? 'border-root-accent/10 bg-root-accent/5 opacity-50 cursor-not-allowed text-root-subtle'
                          : 'border-root-accent/30 bg-root-accent/10 hover:bg-root-accent/20 hover:border-root-accent text-root-accent cursor-pointer'
                      }`}
                      title={voteStats.supporters.length === 0 ? pbb("common.noSupporters") : pbb("common.viewSupporters")}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider">{pbb("common.support")}</span>
                      <span className="text-2xl font-black mt-0.5">
                        {voteStats.supporters.length}
                      </span>
                    </button>

                    <button
                      onClick={() => { if (voteStats.opponents.length > 0) setIsOpponentsModalOpen(true); }}
                      className={`flex flex-col items-center w-full px-4 py-3 rounded-xl border transition-all duration-200 shadow-sm ${
                        voteStats.opponents.length === 0
                          ? 'border-rose-500/10 bg-rose-500/5 opacity-50 cursor-not-allowed text-root-subtle'
                          : 'border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 hover:border-rose-500 text-rose-400 cursor-pointer'
                      }`}
                      title={voteStats.opponents.length === 0 ? pbb("common.noOpponents") : pbb("common.viewOpponents")}
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider">{pbb("common.oppose")}</span>
                      <span className="text-2xl font-black mt-0.5">
                        {voteStats.opponents.length}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-4 px-8 py-4 border-t border-root-accent/20 bg-root-canvas relative z-10 shrink-0">
              <button onClick={() => { setShowCreateModal(false); }} className="px-6 py-2.5 rounded-xl border border-root-accent/30 bg-root-accent/10 text-root-accent hover:bg-root-accent/20 transition-all font-bold text-xs uppercase tracking-wider cursor-pointer">{pbb("common.cancel")}</button>
              <button
                onClick={handleSubmitResolution}
                disabled={isProductionBan && !selectedProductKey}
                className="px-6 py-2.5 rounded-xl bg-root-accent text-root-canvas font-black text-xs uppercase tracking-wider shadow-md hover:bg-root-accent/80 active:scale-95 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {pbb("common.add")}
              </button>
            </div>

          </div>
        </NotebookModalWrapper>
      , document.body)}

      <PilihProdukLarangan
        isOpen={isProductionProductModalOpen}
        selectedProductKey={selectedProductKey}
        onClose={() => setIsProductionProductModalOpen(false)}
        onSelect={(productKey) => {
          setSelectedProductKey(productKey);
          setIsProductionProductModalOpen(false);
        }}
      />

      {/* 🔥 MODAL PILIH NEGARA TARGET */}
      <CountryTargetModal
        isOpen={isCountryModalOpen}
        onClose={() => setIsCountryModalOpen(false)}
        countries={countries}
        groupedCountries={groupedCountries}
        activeContinent={activeContinent}
        setActiveContinent={setActiveContinent}
        selectedCountry={selectedCountry}
        onSelectTarget={handleSelectTarget}
        renderFlag={renderFlag}
      />

      {/* 🔥 MODAL DAFTAR NEGARA SETUJU & MENENTANG */}
      <CountryListModal
        isOpen={isSupportersModalOpen}
        onClose={() => setIsSupportersModalOpen(false)}
        title={pbb("resolution.voteTitle")}
        countries={voteStats.supporters}
        renderFlag={renderFlag}
      />
      <CountryListModal
        isOpen={isOpponentsModalOpen}
        onClose={() => setIsOpponentsModalOpen(false)}
        title={pbb("resolution.oppositionTitle")}
        countries={voteStats.opponents}
        renderFlag={renderFlag}
      />

      {/* 🔥 MODAL DETIL PEROLEHAN SUARA: SETUJU, MENOLAK, ABSTAIN */}
      <ModalSetuju
        isOpen={modalSetujuOpen}
        onClose={() => setModalSetujuOpen(false)}
        resolutionTitle={activeModalResolution ? resolutionLabel(activeModalResolution) : undefined}
        countries={activeCountryBreakdown.supporters}
        userVote={activeModalResolution?.userVote || null}
        renderFlag={renderFlag}
        onBribeCountry={(iso, targetVote) => {
          if (activeModalResolution) {
            handleBribeCountry(activeModalResolution.id, iso, targetVote);
          }
        }}
      />
      <ModalMenolak
        isOpen={modalMenolakOpen}
        onClose={() => setModalMenolakOpen(false)}
        resolutionTitle={activeModalResolution ? resolutionLabel(activeModalResolution) : undefined}
        countries={activeCountryBreakdown.opponents}
        userVote={activeModalResolution?.userVote || null}
        renderFlag={renderFlag}
        onBribeCountry={(iso, targetVote) => {
          if (activeModalResolution) {
            handleBribeCountry(activeModalResolution.id, iso, targetVote);
          }
        }}
      />
      <ModalAbstain
        isOpen={modalAbstainOpen}
        onClose={() => setModalAbstainOpen(false)}
        resolutionTitle={activeModalResolution ? resolutionLabel(activeModalResolution) : undefined}
        countries={activeCountryBreakdown.abstain}
        userVote={activeModalResolution?.userVote || null}
        renderFlag={renderFlag}
        onBribeCountry={(iso, targetVote) => {
          if (activeModalResolution) {
            handleBribeCountry(activeModalResolution.id, iso, targetVote);
          }
        }}
      />

    </div>
  );
}