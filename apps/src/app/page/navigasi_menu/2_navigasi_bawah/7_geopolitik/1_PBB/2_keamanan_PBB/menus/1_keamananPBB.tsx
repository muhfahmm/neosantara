"use client"
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useState, useEffect, useRef, useMemo } from "react";
import { 
  X, Shield, ShieldAlert,
  ChevronDown, Clock, FileText, Plus, Users
} from "lucide-react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { COUNTRIES_DATA } from "../../../../../../map_system/map-data";
import { calculateKeamananVoting } from "../../voting_logic/keamananPBB_logic";
import ModalSetuju from "./4_modal_setuju";
import ModalMenolak from "./5_modal_menolak";
import ModalAbstain from "./6_modal_abstain";
import ModalVeto from "./7_modal_veto";
import { ActiveSecurityCouncilItem, loadActiveSecurityCouncilItems, saveActiveSecurityCouncilItems, calculate15SecurityCouncilVotes, TOTAL_SECURITY_MEMBERS, getSimulationDateString, getSecurityCouncilCountryBreakdown, isPermanentSecurityCouncilMember, canUseSecurityCouncilVeto, tickPBBSecurityCouncil } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/keamananPBBUILogic";
import { tickPBBResolutions } from "../../1_resolusi_PBB/logic/resolusiPBBUILogic";
import { PBB_RESOLUTION_DURATION_OPTIONS } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic";
import { useGeopoliticsMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useGeopoliticsMenuTranslation";
import { clearAnnexedCountryVotes, isCountryAnnexed } from "../../pbbVotingEligibility";
import NotebookModalWrapper from "../../../../NotebookModalWrapper";
import RootModalCloseButton from "@/app/page/root_modals_design_menu/RootModalCloseButton";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import {
  getStoredCouncilMembers,
  markLimitedVetoUsed,
  type SecurityCouncilMember,
} from "../logika_anggota_tidak_tetap/securityCouncilElection";
import { hasPermanentSecurityCouncilSeatResearch } from "@/app/page/bonus_logic";
import { hasActiveGlobalWarBan } from "../../1_resolusi_PBB/logic/1_warBanLogic";
import { getIsoForCountryName } from "../../pbbCountryIso";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import { COUNCIL_REGION_TRANSLATION_KEYS } from "../logika_anggota_tidak_tetap/securityCouncilElection";

interface KeamananPBBProps {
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

const RESOLUTION_ACTIONS = [
  { id: 'military', image: '/images/game/interface/sub-tabs/geopolitik/dewan-keamanan-pbb/invasi-militer.svg', label: 'Invasi Militer', desc: 'Semua tentara bersatu dari semua negara menyerang negara yang dipilih.' },
  { id: 'economic', image: '/images/game/interface/sub-tabs/geopolitik/dewan-keamanan-pbb/blokade-ekonomi.svg', label: 'Blokade Ekonomi', desc: 'Selama resolusi aktif, produksi manufaktur, peternakan, agrikultur, perikanan, olahan pangan, serta tambang selain emas berkurang 50%.' },
  { id: 'naval', image: '/images/game/interface/sub-tabs/geopolitik/dewan-keamanan-pbb/blokade-laut.svg', label: 'Blokade Laut', desc: 'Selama resolusi aktif, produksi manufaktur, peternakan, agrikultur, perikanan, olahan pangan, serta tambang selain emas berkurang 25%.' },
  { id: 'full', image: '/images/game/interface/sub-tabs/geopolitik/dewan-keamanan-pbb/blokade-penuh.svg', label: 'Blokade Penuh', desc: 'Selama periode yang dipilih, negara ini tidak dapat menandatangani kontrak apa pun atau berdagang.' },
  { id: 'treasure', image: '/images/game/interface/sub-tabs/geopolitik/dewan-keamanan-pbb/bantuan-logistik.svg', label: 'Bantuan Logistik', desc: 'Memberikan bantuan sumber daya dan logistik ke negara yang dipilih.' },
];

const PERMANENT_MEMBERS = [
  { iso: 'us', name: 'Amerika Serikat' },
  { iso: 'gb', name: 'Inggris' },
  { iso: 'fr', name: 'Perancis' },
  { iso: 'ru', name: 'Rusia' },
  { iso: 'cn', name: 'China' },
];

const formatCountryName = (name: string) => {
  return name
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const renderFlag = (iso: string | undefined, altName: string, size: "sm" | "md" = "md") => {
  const resolvedIso = getIsoForCountryName(altName);
  const suppliedIso = iso?.trim().toLowerCase().split("-").pop();
  const flagCode = resolvedIso !== "un"
    ? resolvedIso
    : suppliedIso && /^[a-z]{2}$/.test(suppliedIso) && suppliedIso !== "un"
      ? suppliedIso
      : "";
  if (!flagCode) return null;
  const wClass = size === "sm" ? "w-5 h-3.5" : "w-6 h-4";
  return (
    <div className={`${wClass} rounded-sm overflow-hidden border border-root-accent/20 flex-shrink-0 shadow-sm bg-root-canvas relative flex items-center justify-center`}>
      <img
        src={`/images/flags/${flagCode}.png`}
        alt={altName}
        className="w-full h-full object-cover absolute inset-0"
        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
      />
    </div>
  );
};

export default function KeamananPBB({ selectedCountry, countryDetail, setCountryDetail }: KeamananPBBProps) {
  const { language, pbb } = useGeopoliticsMenuTranslation();
  const isGlobalWarBanActive = hasActiveGlobalWarBan();
  const [isResolusiModalOpen, setIsResolusiModalOpen] = useState(false);
  const [isMembershipOpen, setIsMembershipOpen] = useState(false);

  const [selectedType, setSelectedType] = useState<string>("military");
  const [selectedDuration, setSelectedDuration] = useState<string>("1 bulan");
  const [selectedTarget, setSelectedTarget] = useState<CountryOption | null>(null);
  
  const [isDurationOpen, setIsDurationOpen] = useState(false);
  const durationRef = useRef<HTMLDivElement>(null);

  const [isCountryModalOpen, setIsCountryModalOpen] = useState(false);
  const [activeContinent, setActiveContinent] = useState<string>("");

  // 🔥 State untuk modal daftar pendukung / penentang
  const [isSupportersModalOpen, setIsSupportersModalOpen] = useState(false);
  const [isOpponentsModalOpen, setIsOpponentsModalOpen] = useState(false);

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const actionTranslationKeys: Record<string, string> = {
    military: "actionMilitary",
    economic: "actionEconomic",
    naval: "actionNaval",
    full: "actionFull",
    treasure: "actionAid",
  };
  const actionLabel = (type: string) => {
    const key = actionTranslationKeys[type];
    return key ? pbb(`council.${key}`) : pbb("common.councilResolutionTitle");
  };
  const actionDescription = (type: string) => {
    const key = actionTranslationKeys[type];
    return key ? pbb(`council.${key}Desc`) : "";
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
  const [allies, setAllies] = useState<CountryOption[]>([]);
  const [annexationRevision, setAnnexationRevision] = useState(0);
  const [nonPermanentMembers, setNonPermanentMembers] = useState<SecurityCouncilMember[]>(() => getStoredCouncilMembers());

  useEffect(() => {
    const syncCouncilRoster = () => {
      const nextMembers = getStoredCouncilMembers();
      setNonPermanentMembers(previous => {
        const unchanged = previous.length === nextMembers.length &&
          previous.every((member, index) =>
            member.iso === nextMembers[index].iso &&
            member.vetoUsed === nextMembers[index].vetoUsed &&
            member.vetoUsedOn === nextMembers[index].vetoUsedOn &&
            member.termStartYear === nextMembers[index].termStartYear &&
            member.termEndYear === nextMembers[index].termEndYear
          );
        return unchanged ? previous : nextMembers;
      });
    };
    window.addEventListener("pbb_security_council_roster_updated", syncCouncilRoster);
    window.addEventListener("pbb_security_council_election_roster_updated", syncCouncilRoster);
    return () => {
      window.removeEventListener("pbb_security_council_roster_updated", syncCouncilRoster);
      window.removeEventListener("pbb_security_council_election_roster_updated", syncCouncilRoster);
    };
  }, []);

  // 🔥 Ubah voteStats menjadi array negara
  const [voteStats, setVoteStats] = useState<{ supporters: CountryOption[], opponents: CountryOption[], hasDiplomaticRelation: boolean }>({
    supporters: [],
    opponents: [],
    hasDiplomaticRelation: false
  });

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
      setCountries([]);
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

  // 🔥 Logika voting dengan konversi angka ke array negara
  useEffect(() => {
    if (!selectedTarget || !selectedCountry || votingCountries.length === 0) {
      setVoteStats({ supporters: [], opponents: [], hasDiplomaticRelation: false });
      return;
    }

    (async () => {
      const result = await calculateKeamananVoting(
        selectedCountry.country,
        selectedTarget.name,
        votingCountries
      ) ?? { supporters: 0, opponents: 0, hasDiplomaticRelation: false };

      let supportersList: CountryOption[] = [];
      let opponentsList: CountryOption[] = [];

      // Jika result.supporters berupa angka, gunakan logika aliansi
      if (typeof result.supporters === 'number') {
        const isTargetAlly = allies.some(ally => ally.id === selectedTarget.id);
        if (isTargetAlly) {
          // Target adalah teman: negara lain (bukan teman) mendukung, teman menolak
          supportersList = votingCountries.filter(c => !allies.some(ally => ally.id === c.id) && c.id !== selectedTarget.id);
          opponentsList = allies.filter(c => c.id !== selectedTarget.id);
        } else {
          // Target bukan teman: teman mendukung, negara lain menolak
          supportersList = allies;
          opponentsList = votingCountries.filter(c => !allies.some(ally => ally.id === c.id) && c.id !== selectedTarget.id);
        }
      } else {
        // Jika sudah berupa array (fallback)
        supportersList = Array.isArray(result.supporters) ? result.supporters : [];
        opponentsList = Array.isArray(result.opponents) ? result.opponents : [];
      }

      setVoteStats({
        supporters: supportersList,
        opponents: opponentsList,
        hasDiplomaticRelation: result.hasDiplomaticRelation || false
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

  // 🔥 Scroll Lock (termasuk modal baru)
  useEffect(() => {
    const isAnyModalOpen = isResolusiModalOpen || isCountryModalOpen || isSupportersModalOpen || isOpponentsModalOpen;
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
  }, [isResolusiModalOpen, isCountryModalOpen, isSupportersModalOpen, isOpponentsModalOpen]);

  const [activeSecurityCouncilItems, setActiveSecurityCouncilItems] = useState<ActiveSecurityCouncilItem[]>([]);
  const [activeModalItem, setActiveModalItem] = useState<ActiveSecurityCouncilItem | null>(null);
  const [activeModalType, setActiveModalType] = useState<'yes' | 'no' | 'abstain' | 'veto' | null>(null);

  const handleBribeCountry = (countryIso: string, targetVote: 'yes' | 'no' | 'abstain' | 'veto') => {
    if (!activeModalItem) return;
    if (targetVote === 'veto' && !isPermanentSecurityCouncilMember(countryIso)) {
      console.warn(`Country ${countryIso} is not a permanent Security Council member and cannot veto.`);
      return;
    }
    const countryKey = countryIso.toLowerCase();
    const currentItems = loadActiveSecurityCouncilItems();
    let updatedModalItem: ActiveSecurityCouncilItem | null = null;
    const updated = currentItems.map(item => {
      if (item.id !== activeModalItem.id) return item;
      const previousForcedVote = item.bribedCountries?.[countryKey];
      const sourceVote = previousForcedVote || (
        activeBreakdown.supporters.some(country => country.iso.toLowerCase() === countryKey)
          ? 'yes'
          : activeBreakdown.opponents.some(country => country.iso.toLowerCase() === countryKey)
            ? 'no'
            : activeBreakdown.abstain.some(country => country.iso.toLowerCase() === countryKey)
              ? 'abstain'
              : null
      );
      const voteBucket = (vote: 'yes' | 'no' | 'abstain' | 'veto') =>
        vote === 'yes' ? 'supportersCount' : vote === 'abstain' ? 'abstainCount' : 'opponentsCount';
      const voteStats = { ...item.voteStats };
      if (sourceVote && sourceVote !== targetVote) {
        const sourceCount = voteBucket(sourceVote);
        const targetCount = voteBucket(targetVote);
        voteStats[sourceCount] = Math.max(0, voteStats[sourceCount] - 1);
        voteStats[targetCount] += 1;
      }
      const bribed = { ...(item.bribedCountries || {}), [countryKey]: targetVote };
      const currentVetoedBy = Array.isArray(item.vetoedBy)
        ? item.vetoedBy
        : activeBreakdown.veto.map(country => country.iso.toLowerCase());
      const vetoedBy = targetVote === 'veto'
        ? [...new Set([...currentVetoedBy, countryKey])]
        : currentVetoedBy.filter(iso => iso.toLowerCase() !== countryKey);
      updatedModalItem = {
        ...item,
        bribedCountries: bribed,
        vetoedBy,
        voteStats: {
          ...voteStats,
          vetoCount: vetoedBy.length
        }
      };
      return updatedModalItem;
    });
    setActiveSecurityCouncilItems(updated);
    saveActiveSecurityCouncilItems(updated);
    if (updatedModalItem) setActiveModalItem(updatedModalItem);
  };

  const activeBreakdown = useMemo(() => {
    if (!activeModalItem) return { supporters: [], opponents: [], abstain: [], veto: [] };
    const userCountryName = selectedCountry?.country || '';
    return getSecurityCouncilCountryBreakdown(activeModalItem, countries, userCountryName);
  }, [activeModalItem, activeSecurityCouncilItems, countries, selectedCountry]);

  useEffect(() => {
    const syncData = () => {
      if (typeof loadActiveSecurityCouncilItems === 'function') {
        const loaded = loadActiveSecurityCouncilItems();
        setActiveSecurityCouncilItems(loaded);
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

  const handleSecurityVote = (itemId: string, voteType: 'yes' | 'no' | 'abstain', useVeto = false) => {
    if (isSelectedCountryAnnexed) return;
    const currentList = typeof loadActiveSecurityCouncilItems === 'function' ? loadActiveSecurityCouncilItems() : activeSecurityCouncilItems;
    const targetItem = currentList.find(item => item.id === itemId);
    if (!targetItem || targetItem.status !== 'voting' || targetItem.userVeto) return;
    const userIso = selectedCountry?.iso?.toLowerCase() || '';
    if (useVeto && (!userIso || !canUseSecurityCouncilVeto(userIso, itemId))) return;
    if (useVeto && !isPermanentSecurityCouncilMember(userIso)) {
      const updatedElection = markLimitedVetoUsed(userIso, itemId);
      if (!updatedElection) return;
      setCountryDetail?.(previous => previous
        ? { ...previous, pbbSecurityCouncilElection: updatedElection }
        : previous
      );
      setNonPermanentMembers(updatedElection.members);
    }
    const updated = currentList.map(item => {
      if (item.id !== itemId) return item;
      const prevVote = item.userVote;
      const newStats = { ...item.voteStats };
      if (prevVote === 'yes') newStats.supportersCount--;
      if (prevVote === 'no' && !item.userVeto) newStats.opponentsCount--;
      if (prevVote === 'abstain') newStats.abstainCount--;

      if (voteType === 'yes') newStats.supportersCount++;
      if (voteType === 'no' && !useVeto) newStats.opponentsCount++;
      if (voteType === 'abstain') newStats.abstainCount++;
      if (useVeto) newStats.vetoCount++;

      return {
        ...item,
        userVote: voteType,
        userVeto: useVeto,
        userVetoIso: useVeto ? userIso : undefined,
        vetoedBy: useVeto
          ? [...new Set([...(item.vetoedBy || []), userIso])]
          : item.vetoedBy,
        voteStats: newStats
      };
    });

    setActiveSecurityCouncilItems(updated);
    saveActiveSecurityCouncilItems(updated);
  };

  const handleSecurityVeto = (itemId: string) => {
    if (!selectedCountry?.iso || isSelectedCountryAnnexed) return;
    handleSecurityVote(itemId, 'no', true);
  };

  useEffect(() => {
    if (!setCountryDetail || !selectedCountry?.country || isSelectedCountryAnnexed) return;
    const playerIso = selectedCountry.iso?.toLowerCase() || "";
    const temporaryMember = nonPermanentMembers.find(member => member.iso === playerIso);
    const isPermanentMember = PERMANENT_MEMBERS.some(member => member.iso === playerIso);
    if (!isPermanentMember && !temporaryMember) return;

    const missedItems = activeSecurityCouncilItems.filter(item => {
      if (item.status === "voting" || item.userVote) return false;
      const resolutionYear = Number(item.createdAt.slice(0, 4));
      if (!Number.isFinite(resolutionYear)) return false;
      if (isPermanentMember) return true;
      return Boolean(
        temporaryMember &&
        resolutionYear >= temporaryMember.termStartYear &&
        resolutionYear <= temporaryMember.termEndYear
      );
    });
    if (missedItems.length === 0) return;

    setCountryDetail(previous => {
      if (!previous) return previous;
      const previousIds = Array.isArray(previous.pbbSecurityCouncilMissedVotes)
        ? previous.pbbSecurityCouncilMissedVotes.filter((id): id is string => typeof id === "string")
        : [];
      const newIds = missedItems
        .map(item => item.id)
        .filter(id => !previousIds.includes(id));
      if (newIds.length === 0) return previous;
      return {
        ...previous,
        pbbSecurityCouncilMissedVotes: [...previousIds, ...newIds],
        reputasi_diplomatik_poin: Math.max(
          0,
          Number(previous.reputasi_diplomatik_poin ?? 100) - newIds.length
        ),
      };
    });
  }, [activeSecurityCouncilItems, isSelectedCountryAnnexed, nonPermanentMembers, selectedCountry, setCountryDetail]);

  const handleSubmit = () => {
    if (!selectedTarget || (selectedType === 'military' && hasActiveGlobalWarBan())) {
      return;
    }
    const activeAction = RESOLUTION_ACTIONS.find(a => a.id === selectedType);
    const votes = typeof calculate15SecurityCouncilVotes === 'function'
      ? calculate15SecurityCouncilVotes(
          30,
          isSelectedCountryAnnexed ? null : 'yes',
          selectedCountry?.country || '',
          selectedTarget.name,
          selectedType,
          selectedCountry?.country || ''
        )
      : { supportersCount: 1, opponentsCount: 0, abstainCount: 0, vetoCount: 0 };

    const newItem: ActiveSecurityCouncilItem = {
      id: `sec-user-${Date.now()}`,
      proposer: {
        name: selectedCountry?.country || '',
        iso: getIsoForCountryName(selectedCountry?.country || '')
      },
      target: {
        name: selectedTarget.name,
        iso: selectedTarget.iso
      },
      type: selectedType,
      label: activeAction?.label || 'Resolusi Dewan Keamanan PBB',
      desc: activeAction?.desc || '',
      duration: selectedDuration,
      daysRemaining: 30,
      voteStats: {
        supportersCount: votes.supportersCount,
        opponentsCount: votes.opponentsCount,
        abstainCount: votes.abstainCount,
        vetoCount: votes.vetoCount
      },
      userVote: isSelectedCountryAnnexed ? null : 'yes',
      status: 'voting',
      createdAt: getSimulationDateString(),
      notified10Days: false
    };

    setActiveSecurityCouncilItems(prev => {
      const newList = [newItem, ...prev];
      saveActiveSecurityCouncilItems(newList);
      return newList;
    });
    
    setIsResolusiModalOpen(false);
    setSelectedTarget(null);
  };

  // 🔥 Komponen modal daftar negara (DIUBAH MENJADI FULL WIDTH & 2 KOLOM)
  const CountryListModal = ({ 
    isOpen, 
    onClose, 
    title, 
    countries: countryList 
  }: { 
    isOpen: boolean; 
    onClose: () => void; 
    title: string; 
    countries: CountryOption[] 
  }) => {
    if (!isOpen) return null;
    return createPortal(
      <div className="fixed inset-0 z-[200] flex items-center justify-center pt-[100px] sm:pt-[110px] lg:pt-[115px] pb-[16px] sm:pb-[20px] lg:pb-[20px] px-4 sm:px-8 pointer-events-none">
        <div className="modal-responsive-shell bg-root-surface border border-root-accent/30 rounded-2xl overflow-hidden flex flex-col relative font-sans pointer-events-auto shadow-2xl">
          <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-root-accent/30 flex items-center justify-between bg-root-canvas relative z-10 shrink-0">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 bg-root-surface rounded-xl border border-root-accent/30">
                <Users className="h-4 w-4 sm:h-5 sm:w-5 text-root-accent" />
              </div>
              <div>
                <h3 className="text-base sm:text-xl font-bold text-root-accent tracking-tight leading-none uppercase">{title}</h3>
                <p className="text-[10px] font-bold uppercase tracking-widest text-root-subtle mt-1">
                  {pbb("common.registeredCountries", { count: countryList.length })}
                </p>
              </div>
            </div>
            <SharedModalCloseButton
              onClick={onClose} 
              className="p-1.5 lg:p-2 rounded-xl border border-root-accent/30 bg-root-surface text-root-subtle hover:text-root-accent hover:border-root-accent transition-all cursor-pointer font-bold text-xs uppercase flex items-center gap-1 shadow-sm"
              appearance="custom">
              <span className="text-[10px] lg:text-xs font-semibold uppercase tracking-widest pl-1">{pbb("common.close")}</span>
              <X className="h-4 w-4" />
            </SharedModalCloseButton>
          </div>
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-root-surface relative z-10 custom-scrollbar flex flex-col items-center">
            <div className="w-full">
              {countryList.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-root-subtle font-medium text-lg">{pbb("common.noCountries")}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 w-full">
                  {countryList.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-4 p-3 rounded-xl border border-root-accent/20 bg-root-canvas hover:border-root-accent/50 transition-all w-full"
                    >
                      {renderFlag(c.iso, c.name)}
                      <span className="text-sm font-semibold text-root-text">
                        {c.name}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div className="space-y-6 w-full">
      {/* Keanggotaan Dewan Keamanan */}
      <div className="bg-root-canvas border border-root-accent/20 rounded-xl shadow-lg overflow-hidden">
        <button onClick={() => setIsMembershipOpen(!isMembershipOpen)} className="w-full flex items-center justify-between px-6 py-4 bg-root-canvas border-b border-root-accent/20 cursor-pointer hover:bg-root-accent/5 transition-colors">
          <div className="flex items-center gap-3"><Shield className="h-5 w-5 text-root-accent" />          <h4 className="text-sm font-black text-root-text uppercase tracking-wide">{pbb("council.membership")}</h4><div className="flex gap-2 ml-2"><span className="text-[10px] font-bold bg-amber-500/15 text-amber-400 px-2 py-1 rounded-lg border border-amber-500/30">{pbb("council.permanentCount")}</span><span className="text-[10px] font-bold bg-cyan-500/15 text-cyan-400 px-2 py-1 rounded-lg border border-cyan-500/30">{pbb("council.nonPermanentCount")}</span></div></div>
          <ChevronDown className={`h-5 w-5 text-root-accent transition-transform duration-500 ease-in-out ${isMembershipOpen ? 'rotate-180' : 'rotate-0'}`} />
        </button>
        <div className={`transition-all duration-500 ease-in-out overflow-hidden ${isMembershipOpen ? 'max-h-[1500px] opacity-100' : 'max-h-0 opacity-0'}`}>
          <div className="p-6 bg-root-canvas border-t border-root-accent/15">
            {(() => {
              const userCountryName = selectedCountry?.country || (countryDetail as any)?.country || (countryDetail as any)?.nama_negara || "";
              const userIso = (selectedCountry?.iso || (countryDetail as any)?.iso || "id").toLowerCase();
              const userHasPermanentSeat = hasPermanentSecurityCouncilSeatResearch(countryDetail);

              let dynamicPermanentMembers = [...PERMANENT_MEMBERS];
              if (userHasPermanentSeat) {
                const isAlreadyPermanent = PERMANENT_MEMBERS.some(
                  (m) => m.name.toLowerCase().trim() === userCountryName.toLowerCase().trim() || m.iso.toLowerCase() === userIso
                );
                if (!isAlreadyPermanent) {
                  dynamicPermanentMembers.push({
                    iso: userIso,
                    name: userCountryName,
                  });
                }
              }

              let dynamicNonPermanentMembers = nonPermanentMembers;
              if (userHasPermanentSeat) {
                dynamicNonPermanentMembers = nonPermanentMembers.filter(
                  (m) => m.name.toLowerCase().trim() !== userCountryName.toLowerCase().trim() && m.iso.toLowerCase() !== userIso
                );
              }

              return (
                <div className="flex flex-col md:flex-row gap-6">
                  {/* Anggota Tetap */}
                  <div className="flex-1 bg-root-canvas border border-root-accent/20 rounded-xl p-4 shadow-sm">
                    <div className="flex justify-between items-center border-b border-root-accent/15 pb-2 mb-3">
                      <span className="text-[10px] font-black text-amber-400 uppercase tracking-wider">{pbb("council.permanent")}</span>
                      <span className="text-[8px] font-black text-rose-400 bg-rose-500/15 px-2 py-0.5 rounded border border-rose-500/30">{pbb("council.vetoRight")}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {dynamicPermanentMembers.map((m) => {
                        const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};
                        const raw = m.name.trim();
                        const norm = raw.toLowerCase();
                        const clean = norm.replace(/[^a-z0-9]/g, '');
                        const isAnnexed = Boolean(annexedStore[raw] || annexedStore[norm] || (clean && annexedStore[clean]) || annexedStore[m.iso]);
                        const isUserCountry = norm === userCountryName.toLowerCase().trim() || m.iso.toLowerCase() === userIso;
                        const localizedName = getLocalizedCountryName(m.iso, language);

                        if (isAnnexed) {
                          return (
                            <div key={m.iso} className="bg-root-surface/40 border border-dashed border-rose-500/40 p-3 rounded-lg flex flex-col items-center justify-center text-center relative shadow-sm opacity-60">
                              <span className="text-[9px] font-black text-rose-400 uppercase tracking-widest">{pbb("council.emptySlot")}</span>
                              <span className="text-[10px] font-bold text-root-subtle mt-1 line-through">{localizedName}</span>
                              <span className="text-[8px] font-bold text-rose-500/80 uppercase mt-0.5">{pbb("council.annexed")}</span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={m.iso}
                            className={`p-3 rounded-lg flex flex-col items-center text-center relative shadow-sm transition-all ${
                              isUserCountry
                                ? 'bg-root-accent/15 border-2 border-root-accent shadow-[0_0_15px_rgba(0,255,170,0.3)]'
                                : 'bg-root-canvas border border-amber-500/30'
                            }`}
                          >
                            <div className="absolute -top-2 -right-2 bg-amber-500 text-root-canvas text-[8px] font-black px-1.5 py-0.5 rounded-lg uppercase tracking-wider shadow-sm">{pbb("council.veto")}</div>
                            {renderFlag(m.iso, localizedName)}
                            <span className={`text-[10px] font-black mt-1 leading-tight ${isUserCountry ? 'text-root-accent' : 'text-root-text'}`}>{localizedName}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Anggota Tidak Tetap */}
                  <div className="flex-1 bg-root-canvas border border-root-accent/20 rounded-xl p-4 shadow-sm">
                    <div className="border-b border-root-accent/15 pb-2 mb-3">
                      <span className="text-[10px] font-black text-cyan-400 uppercase tracking-wider">{pbb("council.nonPermanent")}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {dynamicNonPermanentMembers.map((m) => {
                        const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};
                        const raw = m.name.trim();
                        const norm = raw.toLowerCase();
                        const clean = norm.replace(/[^a-z0-9]/g, '');
                        const isAnnexed = Boolean(annexedStore[raw] || annexedStore[norm] || (clean && annexedStore[clean]) || annexedStore[m.iso]);
                        const isUserCountry = norm === userCountryName.toLowerCase().trim() || m.iso.toLowerCase() === userIso;
                        const localizedName = getLocalizedCountryName(m.iso, language);

                        if (isAnnexed) {
                          return (
                            <div key={m.iso} className="bg-root-surface/40 border border-dashed border-cyan-500/40 p-3 rounded-lg flex flex-col items-center justify-center text-center relative shadow-sm opacity-60">
                              <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest">{pbb("council.emptySlot")}</span>
                              <span className="text-[10px] font-bold text-root-subtle mt-1 line-through">{localizedName}</span>
                              <span className="text-[8px] font-bold text-cyan-500/80 uppercase mt-0.5">{pbb("council.annexed")}</span>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={m.iso}
                            className={`p-3 rounded-lg flex flex-col items-center text-center shadow-sm transition-colors ${
                              isUserCountry
                                ? 'bg-root-accent/15 border-2 border-root-accent shadow-[0_0_15px_rgba(0,255,170,0.3)]'
                                : 'bg-root-canvas border border-root-accent/20 hover:border-root-accent/40'
                            }`}
                          >
                            {renderFlag(m.iso, localizedName)}
                            <span className={`text-[10px] font-bold mt-1 leading-tight ${isUserCountry ? 'text-root-accent' : 'text-root-text'}`}>{localizedName}</span>
                            <span className="mt-1 text-[8px] text-root-muted">{pbb(COUNCIL_REGION_TRANSLATION_KEYS[m.region])} · {pbb("council.memberUntil", { year: m.termEndYear })}</span>
                            <span className={`mt-1 text-[8px] font-bold ${m.vetoUsed ? 'text-rose-300' : 'text-amber-300'}`}>
                              {m.vetoUsed ? pbb("council.vetoUsed") : pbb("council.vetoAvailable")}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* UI Utama: Card Status */}
      <div className="bg-root-canvas border border-root-accent/20 p-8 rounded-xl shadow-lg flex flex-col items-center justify-center text-center space-y-4 min-h-[260px] mt-4">
        <div className="p-3 rounded-full bg-root-accent/10 border border-root-accent/30">
          <FileText className="h-8 w-8 text-root-accent" />
        </div>
        <div>
          <h3 className="text-lg font-black text-root-text uppercase tracking-wide">
            {activeSecurityCouncilItems.length > 0 ? pbb("council.activeTitle") : pbb("council.emptyTitle")}
          </h3>
          <p className="text-xs text-root-subtle mt-1 max-w-md">
            {pbb("council.createHint")}
          </p>
        </div>
        <button
          onClick={() => setIsResolusiModalOpen(true)}
          className="mt-2 px-6 py-3 rounded-xl bg-root-accent text-root-canvas border border-root-accent shadow-lg shadow-root-accent/20 text-sm font-black uppercase tracking-wider flex items-center gap-2 hover:bg-root-accent/80 active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="h-5 w-5" />
          {pbb("council.createButton")}
        </button>
      </div>

      {/* 🔥 DAFTAR LOGIKA UI DEWAN KEAMANAN PBB AKTIF DIBAHAS DI BAWAH BUTTON */}
      {activeSecurityCouncilItems.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center justify-between px-1">
            <h4 className="text-xs font-black text-root-accent uppercase tracking-widest flex items-center gap-2">
              <Clock className="w-4 h-4 text-root-accent" />
              {pbb("council.agenda", { count: activeSecurityCouncilItems.length })}
            </h4>
            <span className="text-[10px] font-bold text-root-subtle uppercase tracking-wider">
              {pbb("root.tabCouncil")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {activeSecurityCouncilItems.map((item) => (
              <div 
                key={item.id}
                className="bg-root-canvas border border-root-accent/30 p-5 rounded-xl shadow-lg relative space-y-4 hover:border-root-accent/50 transition-all"
              >
                {/* Header Card Dewan Keamanan */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-root-accent/15 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-black text-root-accent bg-root-accent/10 px-3 py-1 rounded-lg border border-root-accent/30 uppercase">
                      {actionLabel(item.type)}
                    </span>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-md border ${
                      item.daysRemaining === 0 
                        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20' 
                        : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
                    }`}>
                      {pbb("council.remainingDays", { count: item.daysRemaining })}
                    </span>
                  </div>

                  <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-md border ${
                    item.daysRemaining === 0 || item.status !== 'voting'
                      ? item.status === 'passed'
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                        : 'bg-rose-500/15 text-rose-400 border-rose-500/40'
                      : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  }`}>
                    {item.daysRemaining === 0 || item.status !== 'voting'
                      ? item.status === 'passed' ? pbb("council.statusPassed") : (item.status === 'vetoed' ? pbb("council.statusVetoed") : pbb("council.statusRejected"))
                      : pbb("council.statusVoting")}
                  </span>
                </div>

                {/* Info Pengusul & Target */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-root-canvas p-3.5 rounded-xl border border-root-accent/15">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-root-subtle uppercase">{pbb("common.proposer")}</span>
                    <div className="flex items-center gap-2">
                      {renderFlag(item.proposer.iso, item.proposer.name, "sm")}
                      <span className="text-xs font-bold text-root-text">{item.proposer.name}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-bold text-root-subtle uppercase">{pbb("common.target")}</span>
                    <div className="flex items-center gap-2">
                      {renderFlag(item.target.iso, item.target.name, "sm")}
                      <span className="text-xs font-bold text-root-text">{item.target.name}</span>
                    </div>
                  </div>
                </div>

                {/* Badge Kategori & Deskripsi */}
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-root-accent/10 border border-root-accent/30 text-root-accent text-[10px] font-black uppercase tracking-wider">
                    <span>{pbb("common.category")} {actionLabel(item.type)}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-300 leading-relaxed">
                    {actionDescription(item.type)}
                  </p>
                </div>

                {/* Info Durasi & Sisa Hari / Cooldown Penghapusan */}
                <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[11px] font-bold text-root-subtle bg-root-canvas px-3.5 py-2 rounded-lg border border-root-accent/10">
                  <span className="text-root-accent">{pbb("common.duration")} {durationLabel(item.duration || '30 Hari')}</span>
                  <span>•</span>
                  {item.status === 'voting' ? (
                    <span>{pbb("common.voteProgress", { remaining: item.daysRemaining, elapsed: 30 - item.daysRemaining })}</span>
                  ) : item.status === 'passed' ? (
                    <span>{pbb("common.activeRemaining", { count: item.daysRemaining })}</span>
                  ) : (
                    <span>{pbb("common.cooldown", { count: item.daysRemaining })}</span>
                  )}
                </div>

                {/* Perolehan Suara & Voting User */}
                <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-2 border-t border-root-accent/15">
                  <div className="flex items-center gap-2 sm:gap-3 text-xs font-bold w-full md:w-auto justify-around flex-wrap">
                    <button
                      onClick={() => { setActiveModalItem(item); setActiveModalType('yes'); }}
                      className="flex items-center gap-1.5 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg border border-emerald-500/20 transition-all cursor-pointer"
                    >
                      <Shield className="w-4 h-4" />
                      <span>{item.voteStats.supportersCount.toLocaleString(language, { maximumFractionDigits: 2 })} {pbb("common.support")}</span>
                    </button>
                    <button
                      onClick={() => { setActiveModalItem(item); setActiveModalType('no'); }}
                      className="flex items-center gap-1.5 text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 px-3 py-1.5 rounded-lg border border-rose-500/20 transition-all cursor-pointer"
                    >
                      <span>{item.voteStats.opponentsCount.toLocaleString(language, { maximumFractionDigits: 2 })} {pbb("common.reject")}</span>
                    </button>
                    <button
                      onClick={() => { setActiveModalItem(item); setActiveModalType('veto'); }}
                      className="flex items-center gap-1.5 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg border border-amber-500/20 transition-all cursor-pointer"
                    >
                      <span>{item.voteStats.vetoCount.toLocaleString(language, { maximumFractionDigits: 2 })} {pbb("council.veto")}</span>
                    </button>
                    {(item.voteStats.abstainCount || 0) > 0 && (
                      <button
                        onClick={() => { setActiveModalItem(item); setActiveModalType('abstain'); }}
                        className="flex items-center gap-1.5 text-slate-300 bg-slate-500/10 hover:bg-slate-500/20 px-3 py-1.5 rounded-lg border border-slate-500/20 transition-all cursor-pointer"
                      >
                        <span>{item.voteStats.abstainCount.toLocaleString(language, { maximumFractionDigits: 2 })} {pbb("common.abstain")}</span>
                      </button>
                    )}
                  </div>

                  {/* Tombol Aksi Vote Player */}
                  <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                    <span className="text-[10px] font-bold text-root-subtle uppercase mr-1">
                      {isSelectedCountryAnnexed
                        ? pbb("council.annexedVote")
                        : item.status !== 'voting' ? pbb("resolution.voteClosed") : pbb("resolution.yourVote")}
                    </span>
                    <button
                      disabled={item.status !== 'voting' || isSelectedCountryAnnexed || Boolean(item.userVeto)}
                      onClick={() => handleSecurityVote(item.id, 'yes')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        item.status !== 'voting'
                          ? item.userVote === 'yes'
                            ? 'bg-emerald-500/50 text-slate-950 cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-emerald-400/40 border border-emerald-500/10 cursor-not-allowed opacity-40'
                          : item.userVote === 'yes'
                            ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30 cursor-pointer'
                            : 'bg-root-canvas text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 cursor-pointer'
                      }`}
                    >
                      {pbb("common.support")}
                    </button>
                    <button
                      disabled={item.status !== 'voting' || isSelectedCountryAnnexed || Boolean(item.userVeto)}
                      onClick={() => handleSecurityVote(item.id, 'no')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        item.status !== 'voting'
                          ? item.userVote === 'no'
                            ? 'bg-rose-500/50 text-white cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-rose-400/40 border border-rose-500/10 cursor-not-allowed opacity-40'
                          : item.userVote === 'no' && !item.userVeto
                            ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30 cursor-pointer'
                            : 'bg-root-canvas text-rose-400 border border-rose-500/30 hover:bg-rose-500/20 cursor-pointer'
                      }`}
                    >
                      {pbb("common.reject")}
                    </button>
                    {selectedCountry?.iso && canUseSecurityCouncilVeto(selectedCountry.iso, item.id) && (
                      <button
                        disabled={item.status !== 'voting' || isSelectedCountryAnnexed || Boolean(item.userVeto)}
                        onClick={() => handleSecurityVeto(item.id)}
                        title={isPermanentSecurityCouncilMember(selectedCountry.iso)
                          ? pbb("council.vetoPermanent")
                          : pbb("council.vetoLimited")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                          item.userVeto
                            ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/30 cursor-not-allowed'
                            : item.status !== 'voting' || isSelectedCountryAnnexed
                              ? 'bg-root-canvas/50 text-amber-400/40 border border-amber-500/10 cursor-not-allowed opacity-40'
                              : 'bg-root-canvas text-amber-400 border border-amber-500/40 hover:bg-amber-500/20 cursor-pointer'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1"><ShieldAlert className="h-3.5 w-3.5" /> {pbb("council.veto")}</span>
                      </button>
                    )}
                    <button
                      disabled={item.status !== 'voting' || isSelectedCountryAnnexed || Boolean(item.userVeto)}
                      onClick={() => handleSecurityVote(item.id, 'abstain')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase transition-all ${
                        item.status !== 'voting'
                          ? item.userVote === 'abstain'
                            ? 'bg-slate-400/50 text-slate-950 cursor-not-allowed opacity-70'
                            : 'bg-root-canvas/50 text-slate-400/40 border border-slate-500/10 cursor-not-allowed opacity-40'
                          : item.userVote === 'abstain'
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

      {/* Modal Buat Resolusi (Besar) */}
      {isResolusiModalOpen && createPortal(
        <NotebookModalWrapper
          onClose={() => setIsResolusiModalOpen(false)}
          zIndexClass="z-[200]"
        >
          <div className="root-modal-util-b74379da23">
            <RootInfoModalHeader
              title={pbb("common.councilResolutionTitle")}
              onClose={() => setIsResolusiModalOpen(false)}
              icon={<Shield />}
              size="standard"
            />

            <div className="flex-1 p-4 sm:p-6 bg-root-surface relative z-10 flex flex-col items-center overflow-y-auto custom-scrollbar">
              <div className="w-full max-w-4xl space-y-6 sm:space-y-8 py-2">
                <div>
                  <div className="flex flex-wrap justify-center items-center gap-4">
                    {RESOLUTION_ACTIONS.map((action) => {
                      const isActive = selectedType === action.id;
                      const isDisabled = action.id === 'military' && isGlobalWarBanActive;
                      return (
                        <button
                          key={action.id}
                          onClick={() => setSelectedType(action.id)}
                          disabled={isDisabled}
                          className={`p-3 rounded-xl border transition-all flex flex-col items-center justify-center w-28 h-28 group ${
                            isDisabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                          } ${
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
                    {selectedType === 'military' && isGlobalWarBanActive && (
                      <p className="text-sm font-bold text-rose-400 mt-3">
                        {pbb("council.militaryBanMessage")}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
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

                  <div>
                    <p className="text-[10px] font-black text-root-accent uppercase tracking-wider mb-2">{pbb("common.countrySelect")}</p>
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
                  </div>
                </div>

                <div className="flex items-center justify-center gap-4">
                  <span className="text-sm font-bold text-root-subtle">{pbb("common.voteDuration")}</span>
                  <div className="flex items-center gap-2"><span className="text-sm font-bold text-root-accent">30 h.</span><Clock className="w-4 h-4 text-root-accent" /></div>
                </div>

                {/* Kotak Perkiraan Suara */}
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
              <button onClick={() => setIsResolusiModalOpen(false)} className="px-6 py-2.5 rounded-xl border border-root-accent/30 bg-root-accent/10 text-root-accent hover:bg-root-accent/20 transition-all font-bold text-xs uppercase tracking-wider cursor-pointer">{pbb("common.cancel")}</button>
              <button
                onClick={handleSubmit}
                disabled={selectedType === 'military' && isGlobalWarBanActive}
                className={`px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md transition-all ${
                  selectedType === 'military' && isGlobalWarBanActive
                    ? 'bg-root-subtle text-root-canvas cursor-not-allowed opacity-50'
                    : 'bg-root-accent text-root-canvas hover:bg-root-accent/80 active:scale-95 cursor-pointer'
                }`}
              >
                {pbb("common.add")}
              </button>
            </div>
          </div>
        </NotebookModalWrapper>
      , document.body)}

      {/* Modal Pilih Negara (Besar) */}
      {isCountryModalOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center pt-[100px] sm:pt-[110px] lg:pt-[115px] pb-[16px] sm:pb-[20px] lg:pb-[20px] px-4 sm:px-8 pointer-events-none">
          <div className="modal-responsive-shell bg-root-surface border border-root-accent/30 rounded-2xl overflow-hidden flex flex-col relative font-sans pointer-events-auto shadow-2xl">
            <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-root-accent/30 flex items-center justify-between bg-root-canvas relative z-10 shrink-0">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="p-1.5 sm:p-2 bg-root-surface rounded-xl border border-root-accent/30">
                  <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-root-accent" />
                </div>
                <div>
                  <h3 className="text-base sm:text-xl font-bold text-root-accent tracking-tight leading-none uppercase">{pbb("common.chooseCountry")}</h3>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-root-subtle mt-1">{pbb("common.targetHint")}</p>
                </div>
              </div>
              <SharedModalCloseButton
                onClick={() => setIsCountryModalOpen(false)}
                className="p-1.5 lg:p-2 rounded-xl border border-root-accent/30 bg-root-surface text-root-subtle hover:text-root-accent hover:border-root-accent transition-all cursor-pointer font-bold text-xs uppercase flex items-center gap-1 shadow-sm"
               appearance="custom">
                <span className="text-[10px] lg:text-xs font-semibold uppercase tracking-widest pl-1">{pbb("common.close")}</span>
                <X className="h-4 w-4" />
              </SharedModalCloseButton>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-root-surface relative z-10 custom-scrollbar flex flex-col items-center">
              <div className="w-full max-w-4xl">
                <div className="flex flex-wrap justify-center gap-2.5 mb-8">
                  {Object.keys(groupedCountries).map((continent) => (
                    <button
                      key={continent}
                      onClick={() => setActiveContinent(continent)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        activeContinent === continent
                          ? 'bg-root-accent text-root-canvas shadow-lg shadow-root-accent/20'
                          : 'bg-root-canvas border border-root-accent/20 text-root-subtle hover:text-root-text hover:border-root-accent/40'
                      }`}
                    >
                      {pbb(`continents.${continent.toLowerCase().replace(/[^a-z]+/g, "")}`)} ({groupedCountries[continent].length})
                    </button>
                  ))}
                </div>
                {activeContinent && groupedCountries[activeContinent] && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {groupedCountries[activeContinent]
                      .filter(c => c.id !== selectedCountry?.id)
                      .map((c) => {
                        const isSelected = selectedTarget?.id === c.id;
                        return (
                          <button
                            key={c.id}
                            onClick={() => { setSelectedTarget(prev => prev?.id === c.id ? null : c); setIsCountryModalOpen(false); }}
                            className={`flex flex-col items-center p-3 rounded-xl border transition-all cursor-pointer ${isSelected ? 'bg-root-accent/20 border-root-accent text-root-accent shadow-md' : 'bg-root-canvas border-root-accent/20 hover:border-root-accent hover:bg-root-accent/10 text-root-text'}`}
                          >
                            {renderFlag(c.iso, c.name)}
                            <span className={`text-[11px] font-semibold mt-2 text-center leading-tight ${isSelected ? 'text-root-accent' : 'text-root-text'}`}>{c.name}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 🔥 Modal Breakdown Perolehan Suara DK PBB (Setuju, Menolak, Abstain, Veto) */}
      <ModalSetuju
        isOpen={activeModalType === 'yes'}
        onClose={() => { setActiveModalType(null); setActiveModalItem(null); }}
        resolutionTitle={activeModalItem ? `${actionLabel(activeModalItem.type)} (${activeModalItem.target.name})` : undefined}
        countries={activeBreakdown.supporters}
        userVote={activeModalItem?.userVote}
        renderFlag={renderFlag}
        onBribeCountry={handleBribeCountry}
      />

      <ModalMenolak
        isOpen={activeModalType === 'no'}
        onClose={() => { setActiveModalType(null); setActiveModalItem(null); }}
        resolutionTitle={activeModalItem ? `${actionLabel(activeModalItem.type)} (${activeModalItem.target.name})` : undefined}
        countries={activeBreakdown.opponents}
        userVote={activeModalItem?.userVote}
        renderFlag={renderFlag}
        onBribeCountry={handleBribeCountry}
      />

      <ModalAbstain
        isOpen={activeModalType === 'abstain'}
        onClose={() => { setActiveModalType(null); setActiveModalItem(null); }}
        resolutionTitle={activeModalItem ? `${actionLabel(activeModalItem.type)} (${activeModalItem.target.name})` : undefined}
        countries={activeBreakdown.abstain}
        userVote={activeModalItem?.userVote}
        renderFlag={renderFlag}
        onBribeCountry={handleBribeCountry}
      />

      <ModalVeto
        isOpen={activeModalType === 'veto'}
        onClose={() => { setActiveModalType(null); setActiveModalItem(null); }}
        resolutionTitle={activeModalItem ? `${actionLabel(activeModalItem.type)} (${activeModalItem.target.name})` : undefined}
        countries={activeBreakdown.veto}
        renderFlag={renderFlag}
        onBribeCountry={handleBribeCountry}
      />

    </div>
  );
}