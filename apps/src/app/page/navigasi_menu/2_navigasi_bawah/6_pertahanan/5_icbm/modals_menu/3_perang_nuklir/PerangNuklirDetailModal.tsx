"use client"
import RootTable from "@/app/page/root_modals_design_menu/RootTable";
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import RootModalSidebarLayout from '@/app/page/root_modals_design_menu/RootModalSidebarLayout';
import React, { useMemo, useState, useEffect, useCallback } from "react";
import { Radiation, Search, Rocket, ShieldAlert } from "lucide-react";
import NotebookModalWrapper from "../../../../NotebookModalWrapper";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { getArmadaPowerSummary } from "../../../4_armada/logic/armadaLogic";
import {
  getNpcCountrySimulationSnapshot,
  NPC_COUNTRY_SIMULATION_UPDATED_EVENT,
} from "@/app/logic/npc_country_simulation/npcCountrySimulation";
import { useIcbmMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useIcbmMenuTranslation";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";

export interface DatabaseIcbmRow {
  country_id: number;
  country_slug: string;
  country_name: string;
  iso: string;
  icbm_status: boolean;
  icbm_jumlah: number;
  in_progress_icbm?: number;
  has_nuclear_program?: boolean;
  nuclear_program_status?: 'AKTIF' | 'RISET' | 'BELUM AKTIF';
}

interface PerangNuklirDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail?: any; // 🔥 Tambahkan prop untuk negara user
  currentDate?: string | Date;
  prefetchedAllCountries?: any[];
  onAction?: (targetCountry: any) => void;
  initialTab?: 'ranking' | 'icbm_owners';
}

type RankingRow = {
  countryName: string;
  iso: string;
  totalPower: number;
  darat: number;
  laut: number;
  udara: number;
};

const formatNumber = (value: unknown, language: string) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric.toLocaleString(language, { maximumFractionDigits: 0 }) : "0";
};

export default function PerangNuklirDetailModal({ isOpen, onClose, countryDetail, currentDate, prefetchedAllCountries, onAction, initialTab = 'ranking' }: PerangNuklirDetailModalProps) {
  const { language, translate } = useIcbmMenuTranslation();
  const localizedCountryName = useCallback(
    (name: string, iso?: string) => getLocalizedCountryName(iso || name, language),
    [language]
  );
  const [activeTab, setActiveTab] = useState<'ranking' | 'icbm_owners'>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [icbmList, setIcbmList] = useState<DatabaseIcbmRow[]>([]);
  const [isLoadingIcbm, setIsLoadingIcbm] = useState(false);
  const [simulationVersion, setSimulationVersion] = useState(0);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleSimulationUpdate = () => {
      setSimulationVersion((v) => v + 1);
    };
    window.addEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, handleSimulationUpdate);
    return () => {
      window.removeEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, handleSimulationUpdate);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setIsLoadingIcbm(true);
    fetch('/api/icbm-data')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setIcbmList(data);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch data ICBM:', err);
      })
      .finally(() => {
        setIsLoadingIcbm(false);
      });
  }, [isOpen]);

  const rawRankings = useMemo(() => {
    const source = Array.isArray(prefetchedAllCountries) ? prefetchedAllCountries : [];
    const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};

    return source
      .filter((country: any) => {
        const countryName = country?.nama_negara || country?.country || country?.name_id || country?.name_en || "";
        const raw = String(countryName).trim();
        const norm = raw.toLowerCase();
        const clean = norm.replace(/[^a-z0-9]/g, '');
        const iso = String(country?.iso || country?.iso_code || '').toLowerCase().trim();

        if (annexedStore[raw] || annexedStore[norm] || (clean && annexedStore[clean])) return false;
        if (iso && (annexedStore[iso] || annexedStore[`iso_${iso}`])) return false;
        return true;
      })
      .map((country: any) => {
        const summary = getArmadaPowerSummary(country);
        const groupTotals = summary.totals.groups;
        const countryName = country?.nama_negara || country?.country || country?.name_id || country?.name_en || translate("common.unknownCountry");

        return {
          countryName,
          iso: String(country?.iso || country?.iso_code || ""),
          totalPower: summary.totals.totalPower,
          darat: groupTotals?.darat?.power ?? 0,
          laut: groupTotals?.laut?.power ?? 0,
          udara: groupTotals?.udara?.power ?? 0,
        };
      });
  }, [prefetchedAllCountries, translate]);

  const rankings = useMemo(() => {
    let sortableItems = [...rawRankings];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      sortableItems = sortableItems.filter((item) =>
        item.countryName.toLowerCase().includes(query) ||
        localizedCountryName(item.countryName, item.iso).toLowerCase().includes(query)
      );
    }

    sortableItems.sort((a, b) => {
      if (a.totalPower !== b.totalPower) {
        return b.totalPower - a.totalPower;
      }
      return localizedCountryName(a.countryName, a.iso).localeCompare(
        localizedCountryName(b.countryName, b.iso),
        language,
        { sensitivity: "base" }
      );
    });
    return sortableItems;
  }, [rawRankings, searchQuery, language, localizedCountryName]);

  // 🔥 Helper parser tanggal lokal untuk menghitung ICBM yang sudah selesai dirakit
  const parseDateLocal = (dateValue: string | Date | null | undefined) => {
    if (!dateValue) return null;
    const dateObj = typeof dateValue === 'string' ? new Date(`${dateValue}T00:00:00`) : dateValue;
    return dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : null;
  };
  const getDurationDaysLocal = (start: string | Date | null | undefined, end: string | Date | null | undefined) => {
    const startDate = parseDateLocal(start);
    const endDate = parseDateLocal(end);
    if (!startDate || !endDate) return 0;
    const diff = Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    return diff > 0 ? diff : 0;
  };
  const addDaysLocal = (date: Date, days: number) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  };

  // 🔥 Hitung total ICBM user yang telah siap (sama persis dengan yang ditampilkan di Card Komando Strategis Nuklir)
  const calculatePlayerReadyIcbm = () => {
    const baseExisting = Math.max(
      Number(countryDetail?.icbm_jumlah || 0),
      Number(countryDetail?.icbm || 0)
    );

    const task = countryDetail?.icbmBuildTask;
    if (!task) return baseExisting;

    const quantity = Math.max(0, Number(task.quantity) || 0);
    if (task.completed) {
      return Math.max(baseExisting, quantity);
    }

    const startDate = parseDateLocal(task.startDate);
    const endDate = parseDateLocal(task.endDate);
    const totalDurationDays = getDurationDaysLocal(startDate, endDate);

    let currDateObj: Date | null = null;
    if (currentDate) {
      currDateObj = parseDateLocal(currentDate);
    } else if (typeof window !== 'undefined' && (window as any).neosantara_current_date) {
      currDateObj = parseDateLocal((window as any).neosantara_current_date);
    }

    if (!currDateObj) {
      currDateObj = new Date();
    }

    let completedCount = 0;
    if (startDate && quantity > 0) {
      const unitDurationDays = quantity > 0 ? Math.max(1, Math.round(totalDurationDays / quantity)) : 0;
      for (let i = 0; i < quantity; i++) {
        const entryEndDate = addDaysLocal(startDate, unitDurationDays * (i + 1));
        if (entryEndDate && currDateObj && entryEndDate <= currDateObj) {
          completedCount++;
        }
      }
    }

    const deliveredFromTask = Number(task.deliveredUnits || 0);
    const activeCompleted = Math.max(deliveredFromTask, completedCount);
    const effectiveReady = Math.max(baseExisting, activeCompleted);
    const consumed = Math.max(0, Number(countryDetail?.icbm_consumed || 0));
    return Math.max(0, effectiveReady - consumed);
  };

  // 🔥 Gabungkan data default database_icbm dengan perkembangan dinamis negara AI / Player
  const mergedIcbmOwners = useMemo(() => {
    const mapBySlug = new Map<string, DatabaseIcbmRow>();

    // 0. Ambil identitas negara user / pemain saat ini
    const selectedCountryName = String(countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || "").toLowerCase().trim();
    const playerSlug = String(countryDetail?.country_slug || "").toLowerCase().trim();
    const playerIso = String(countryDetail?.iso || countryDetail?.iso_code || "").toLowerCase().trim();

    const checkIsPlayer = (slug: string, name: string, iso: string) => {
      const s = String(slug || '').toLowerCase().trim();
      const n = String(name || '').toLowerCase().trim();
      const i = String(iso || '').toLowerCase().trim();

      if (playerSlug && s && playerSlug === s) return true;
      if (selectedCountryName && n && selectedCountryName === n) return true;
      if (playerIso && i && playerIso === i) return true;
      return false;
    };

    const calculatedPlayerTotal = calculatePlayerReadyIcbm();
    const hasPlayerActiveProgram = Boolean(countryDetail?.programNuklirActive);
    const isPlayerResearching = Boolean(
      !hasPlayerActiveProgram &&
      Array.isArray(countryDetail?.ongoingConstructions) &&
      countryDetail.ongoingConstructions.some((c: any) => c.buildingKey === "program_nuklir")
    );

    // 1. Masukkan data default dari DB (pemilik ICBM default dunia)
    // ⚠️ ATURAN KHUSUS: Jika negara tersebut sedang digunakan oleh USER,
    // maka nilai ICBM default di database TIDAK dipakai langsung (diubah default ke 0 / pencapaian aktual user),
    // tanpa mengubah data yang ada di database MySQL fisik.
    let userFoundInDefault = false;
    for (const item of icbmList) {
      if (item.icbm_status) {
        const itemSlug = item.country_slug.toLowerCase().trim();
        const isUser = checkIsPlayer(itemSlug, item.country_name, item.iso);

        if (isUser) {
          userFoundInDefault = true;
          // Negara player: gunakan jumlah ICBM yang telah siap dirakit (0 secara default, atau bertambah saat selesai)
          const playerHasNuclear = hasPlayerActiveProgram || calculatedPlayerTotal > 0 || isPlayerResearching;
          mapBySlug.set(itemSlug, {
            ...item,
            icbm_jumlah: calculatedPlayerTotal,
            icbm_status: calculatedPlayerTotal > 0,
            has_nuclear_program: playerHasNuclear,
            nuclear_program_status: (hasPlayerActiveProgram || calculatedPlayerTotal > 0) ? 'AKTIF' : isPlayerResearching ? 'RISET' : 'BELUM AKTIF',
          });
        } else {
          // Negara AI / NPC: tetap menggunakan data bawaan database
          mapBySlug.set(itemSlug, {
            ...item,
            has_nuclear_program: true,
            nuclear_program_status: 'AKTIF',
          });
        }
      }
    }

    // 2. Cek jika negara player belum ada di list default
    if (!userFoundInDefault && playerSlug) {
      const playerHasNuclear = hasPlayerActiveProgram || calculatedPlayerTotal > 0 || isPlayerResearching;
      mapBySlug.set(playerSlug, {
        country_id: Number(countryDetail?.id) || 999,
        country_slug: playerSlug,
        country_name: countryDetail?.country || countryDetail?.nama_negara || translate("common.playerCountry"),
        iso: countryDetail?.iso || "ID",
        icbm_status: calculatedPlayerTotal > 0,
        icbm_jumlah: calculatedPlayerTotal,
        has_nuclear_program: playerHasNuclear,
        nuclear_program_status: (hasPlayerActiveProgram || calculatedPlayerTotal > 0) ? 'AKTIF' : isPlayerResearching ? 'RISET' : 'BELUM AKTIF',
      });
    }

    // 3. Masukkan negara AI yang berhasil mengembangkan Program Nuklir, sedang riset, atau punya ICBM lewat simulasi
    const simSnapshot = getNpcCountrySimulationSnapshot();
    const simCountriesMap = simSnapshot?.countries || {};

    const currDateObj = currentDate
      ? parseDateLocal(currentDate)
      : (typeof window !== 'undefined' && (window as any).neosantara_current_date)
        ? parseDateLocal((window as any).neosantara_current_date)
        : new Date();

    // Gabungkan slug dari prefetchedAllCountries dan simCountriesMap
    const processedSlugs = new Set<string>();

    const evaluateNpcNuclear = (npcSlug: string, fallbackMeta?: any) => {
      if (!npcSlug || processedSlugs.has(npcSlug)) return;
      if (checkIsPlayer(npcSlug, fallbackMeta?.name_id || fallbackMeta?.nama_negara || fallbackMeta?.country || "", fallbackMeta?.iso || "")) {
        return;
      }
      processedSlugs.add(npcSlug);

      const liveState = (simCountriesMap[npcSlug] || {}) as Record<string, any>;
      const npcIcbmStatus = Boolean(liveState.icbm_status);
      const npcIcbmCount = Number(liveState.icbm_jumlah ?? 0);
      let npcNuclearActive = Boolean(liveState.programNuklirActive);

      // Cek apakah ada antrean riset/pembangunan program nuklir
      const npcNuclearQueue = Array.isArray(liveState.ai_nuclear_queue) ? liveState.ai_nuclear_queue : [];
      const ongoingList = Array.isArray(liveState.ongoingConstructions) ? liveState.ongoingConstructions : [];

      // Evaluasi apakah riset program nuklir sebenarnya sudah selesai berdasarkan tanggal
      let isNpcResearchingNuclear = false;

      if (!npcNuclearActive) {
        // Cek ongoing constructions
        const programOngoing = ongoingList.find((c: any) => c.buildingKey === "program_nuklir");
        const programQueue = npcNuclearQueue.find((q: any) => q.type === "program_nuklir");

        const targetDateStr = programOngoing?.endDate || programQueue?.completionDate;
        if (targetDateStr && currDateObj) {
          const targetDateObj = parseDateLocal(targetDateStr);
          if (targetDateObj && targetDateObj <= currDateObj) {
            // Tanggal target sudah lewat / selesai!
            npcNuclearActive = true;
          } else {
            isNpcResearchingNuclear = true;
          }
        } else if (programOngoing || programQueue) {
          isNpcResearchingNuclear = true;
        }
      }

      // Masukkan negara AI jika mereka memiliki program nuklir aktif, sedang riset nuklir, ATAU memiliki rudal ICBM
      const existing = mapBySlug.get(npcSlug);
      const isDefaultNuclear = Boolean(existing && existing.icbm_jumlah > 0);
      if (isDefaultNuclear) {
        npcNuclearActive = true;
        isNpcResearchingNuclear = false;
      }

      // Hitung unit ICBM dari antrean NPC yang sedang dibangun atau sudah selesai bertahap
      let npcQueueDelivered = 0;
      let npcQueueInProgress = 0;
      const icbmTask = liveState.icbmBuildTask;
      const icbmQueue = npcNuclearQueue.filter((q: any) => q.type === "icbm");

      if (icbmTask && icbmTask.startDate) {
        const qty = Math.max(0, Number(icbmTask.quantity) || 0);
        const sDate = parseDateLocal(icbmTask.startDate);
        const eDate = parseDateLocal(icbmTask.endDate);
        const totalDur = getDurationDaysLocal(sDate, eDate);
        if (icbmTask.completed) {
          npcQueueDelivered = qty;
        } else if (sDate && qty > 0) {
          const unitDur = Math.max(1, Math.round(totalDur / qty));
          let finished = 0;
          for (let i = 0; i < qty; i++) {
            const dueDate = addDaysLocal(sDate, unitDur * (i + 1));
            if (dueDate && currDateObj && dueDate <= currDateObj) {
              finished++;
            }
          }
          const deliveredSaved = Number(icbmTask.deliveredUnits || 0);
          npcQueueDelivered = Math.max(deliveredSaved, finished);
          npcQueueInProgress = Math.max(0, qty - npcQueueDelivered);
        }
      } else if (icbmQueue.length > 0) {
        for (const q of icbmQueue) {
          const qty = Math.max(0, Number(q.quantity) || 0);
          const sDate = parseDateLocal(q.startDate);
          const eDate = parseDateLocal(q.completionDate);
          const totalDur = getDurationDaysLocal(sDate, eDate);
          if (eDate && currDateObj && eDate <= currDateObj) {
            npcQueueDelivered += qty;
          } else if (sDate && qty > 0) {
            const unitDur = Math.max(1, Math.round(totalDur / qty));
            let finished = 0;
            for (let i = 0; i < qty; i++) {
              const dueDate = addDaysLocal(sDate, unitDur * (i + 1));
              if (dueDate && currDateObj && dueDate <= currDateObj) {
                finished++;
              }
            }
            npcQueueDelivered += finished;
            npcQueueInProgress += Math.max(0, qty - finished);
          } else {
            npcQueueInProgress += qty;
          }
        }
      }

      const baseDefaultCount = Number(existing?.icbm_jumlah || 0);
      const totalIcbmCurrent = Math.max(
        npcIcbmCount,
        baseDefaultCount + npcQueueDelivered
      );

      if (npcNuclearActive || isNpcResearchingNuclear || (npcIcbmStatus && totalIcbmCurrent > 0) || isDefaultNuclear || npcQueueInProgress > 0) {
        const hasNuclear = npcNuclearActive || isNpcResearchingNuclear || Boolean(existing?.has_nuclear_program);
        const progStatus: 'AKTIF' | 'RISET' | 'BELUM AKTIF' =
          (npcNuclearActive || isDefaultNuclear || existing?.nuclear_program_status === 'AKTIF')
            ? 'AKTIF'
            : isNpcResearchingNuclear
              ? 'RISET'
              : 'BELUM AKTIF';

        mapBySlug.set(npcSlug, {
          country_id: Number(liveState.id || fallbackMeta?.id || existing?.country_id || 0),
          country_slug: npcSlug,
          country_name: String(fallbackMeta?.name_id || fallbackMeta?.nama_negara || fallbackMeta?.country || liveState.name_id || liveState.nama_negara || liveState.country || existing?.country_name || npcSlug),
          iso: String(fallbackMeta?.iso || liveState.iso || existing?.iso || ""),
          icbm_status: totalIcbmCurrent > 0 || Boolean(existing?.icbm_status),
          icbm_jumlah: totalIcbmCurrent,
          in_progress_icbm: npcQueueInProgress,
          has_nuclear_program: hasNuclear,
          nuclear_program_status: progStatus,
        });
      }
    };

    if (Array.isArray(prefetchedAllCountries)) {
      for (const npc of prefetchedAllCountries) {
        const npcSlug = String(npc.country_slug || npc.slug || "").toLowerCase().trim();
        if (npcSlug) {
          evaluateNpcNuclear(npcSlug, npc);
        }
      }
    }

    // Periksa juga jika ada negara di simSnapshot yang belum ada di prefetchedAllCountries
    for (const slug of Object.keys(simCountriesMap)) {
      evaluateNpcNuclear(slug.toLowerCase().trim());
    }

    return Array.from(mapBySlug.values());
  }, [icbmList, countryDetail, prefetchedAllCountries, currentDate, simulationVersion, translate]);

  // 🔥 Filter data negara pemilik ICBM + pencarian
  const filteredIcbmOwners = useMemo(() => {
    // Tampilkan negara yang memiliki ICBM (> 0) ATAU memiliki Program Nuklir aktif
    let list = mergedIcbmOwners.filter(
      (item) => (item.icbm_status && item.icbm_jumlah > 0) || item.has_nuclear_program
    );

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      list = list.filter((item) =>
        item.country_name.toLowerCase().includes(query) ||
        localizedCountryName(item.country_name, item.iso).toLowerCase().includes(query) ||
        item.country_slug.toLowerCase().includes(query) ||
        item.iso.toLowerCase().includes(query)
      );
    }

    // Urutkan berdasarkan jumlah ICBM terbanyak, lalu yang memiliki program nuklir aktif
    return list.sort((a, b) => {
      if (b.icbm_jumlah !== a.icbm_jumlah) {
        return b.icbm_jumlah - a.icbm_jumlah;
      }
      if (a.has_nuclear_program !== b.has_nuclear_program) {
        return a.has_nuclear_program ? -1 : 1;
      }
      return localizedCountryName(a.country_name, a.iso).localeCompare(
        localizedCountryName(b.country_name, b.iso),
        language,
        { sensitivity: "base" }
      );
    });
  }, [mergedIcbmOwners, searchQuery, countryDetail, language, localizedCountryName]);

  if (!isOpen) return null;

  return (
    <NotebookModalWrapper onClose={onClose}>
      <div className="root-modal-util-b74379da23">
        
        <div className="satisfaction-modal-header root-modal-util-9462ce2345">
          <div className="satisfaction-modal-header-main root-modal-util-020752a5a2 no-scrollbar">
            <div className="root-modal-util-08dfbca033 min-w-0">
              <div className="root-modal-util-739d92b232">
                <Radiation aria-hidden="true" className="root-modal-util-d252947d10 text-rose-500 animate-pulse" />
              </div>
              <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d min-w-0">
                {translate("war.title")}
              </h2>
            </div>
          </div>
          <div className="root-modal-util-08dfbca033">
            <SharedModalCloseButton onClick={onClose} />
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center justify-end border-b border-root-accent/20 bg-root-canvas px-4 py-2 sm:px-6">
          <div className={`relative w-full sm:max-w-64 ${rootBorderRadius.card}`}>
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-root-accent/60" />
              <input
                type="text"
                placeholder={activeTab === 'ranking' ? translate("war.searchRanking") : translate("war.searchOwners")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`h-9 w-full border border-root-accent/30 bg-[#051111] py-1 pl-8 pr-3 text-xs text-root-text placeholder-root-subtle transition-colors focus:border-root-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] ${rootBorderRadius.card}`}
              />
          </div>
        </div>

        <RootModalSidebarLayout
          ariaLabel={translate("war.ariaLabel")}
          activeItemId={activeTab}
          contentClassName="flex flex-col gap-4 p-4 sm:p-6"
          items={[
            {
              id: 'ranking',
              label: translate("war.rankingTab"),
              icon: <Radiation className="h-4 w-4 shrink-0" />,
              isActive: activeTab === 'ranking',
              onSelect: () => setActiveTab('ranking'),
            },
            {
              id: 'icbm_owners',
              label: translate("war.ownersTab"),
              icon: <Rocket className="h-4 w-4 shrink-0 text-rose-500" />,
              isActive: activeTab === 'icbm_owners',
              onSelect: () => setActiveTab('icbm_owners'),
              trailing: (
                <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                  activeTab === 'icbm_owners'
                    ? 'bg-root-canvas text-root-accent'
                    : 'bg-root-accent/20 text-root-accent'
                }`}>
                  {filteredIcbmOwners.length}
                </span>
              ),
            },
          ]}
        >
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-root-accent/20 bg-root-canvas shadow-inner">
            <div className="h-full min-h-0 overflow-y-auto custom-scrollbar">
              {activeTab === 'ranking' ? (
                /* TAB 1: RANKING KEKUATAN MILITER */
                <RootTable className="w-full text-xs">
                  <thead className="bg-root-canvas text-root-accent border-b border-root-accent/20 sticky top-0 z-10">
                    <tr>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-left text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.rank")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-left text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.country")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-right text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.land")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-right text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.sea")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-right text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.air")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-right text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.totalPower")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.action")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-root-accent/10 text-xs font-bold text-root-text">
                    {rankings.length > 0 ? (
                      rankings.map((row, index) => {
                        const selectedCountryName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || translate("common.unknownCountry");
                        const isUserCountry = row.countryName.toLowerCase().trim() === selectedCountryName.toLowerCase().trim();
                        
                        return (
                          <tr 
                            key={`${row.countryName}-${index}`} 
                            className={`transition-colors ${
                              isUserCountry
                                ? 'bg-root-accent/10 border-l-4 border-l-root-accent'
                                : 'hover:bg-root-surface'
                            }`}
                          >
                            <td className="px-3 py-2 text-root-subtle">#{index + 1}</td>
                            <td className="px-3 py-2 font-black text-root-text">
                              {localizedCountryName(row.countryName, row.iso)} {isUserCountry && <span className="text-[10px] text-root-accent ml-1">{translate("war.you")}</span>}
                            </td>
                            <td className="px-3 py-2 text-right text-root-subtle">{formatNumber(row.darat, language)}</td>
                            <td className="px-3 py-2 text-right text-root-subtle">{formatNumber(row.laut, language)}</td>
                            <td className="px-3 py-2 text-right text-root-subtle">{formatNumber(row.udara, language)}</td>
                            <td className="px-3 py-2 text-right text-root-accent font-black">{formatNumber(row.totalPower, language)}</td>
                            <td className="px-3 py-2 text-center">
                              <button
                                onClick={() => onAction?.(row)}
                                disabled={isUserCountry}
                                className={`p-1.5 rounded-lg transition-all ${
                                  isUserCountry 
                                    ? 'bg-root-subtle/20 text-root-subtle cursor-not-allowed'
                                    : 'bg-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white border border-rose-500/30 cursor-pointer'
                                }`}
                                title={translate("war.attack")}
                              >
                                <Radiation className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-root-subtle">
                          {translate("war.rankingEmpty")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </RootTable>
              ) : (
                /* TAB 2: NEGARA PEMILIK NUKLIR & ICBM */
                <RootTable className="w-full text-xs">
                  <thead className="bg-root-canvas text-root-accent border-b border-root-accent/20 sticky top-0 z-10">
                    <tr>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-left text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("buildStatus.no")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-left text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.country")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.iso")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.nuclearProgram")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.icbmStatus")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-right text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.icbmCount")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.threatLevel")}</th>
                      <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2.5 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wider whitespace-nowrap">{translate("war.attackAction")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-root-accent/10 text-xs font-bold text-root-text">
                    {isLoadingIcbm ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-root-accent">
                          {translate("war.ownersLoading")}
                        </td>
                      </tr>
                    ) : filteredIcbmOwners.length > 0 ? (
                      filteredIcbmOwners.map((row, idx) => {
                        const selectedCountryName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || translate("common.unknownCountry");
                        const isUserCountry = row.country_name.toLowerCase().trim() === selectedCountryName.toLowerCase().trim() ||
                                              row.country_slug.toLowerCase().trim() === (countryDetail?.country_slug || "").toLowerCase().trim();

                        return (
                          <tr 
                            key={row.country_id || row.country_slug}
                            className={`transition-colors ${
                              isUserCountry
                                ? 'bg-root-accent/10 border-l-4 border-l-root-accent'
                                : 'hover:bg-root-surface'
                            }`}
                          >
                            <td className="px-3 py-2.5 text-root-subtle">#{idx + 1}</td>
                            <td className="px-3 py-2.5 font-black text-root-text flex items-center gap-2">
                              <Rocket className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span>{localizedCountryName(row.country_name, row.iso)}</span>
                              {isUserCountry && <span className="text-[10px] text-root-accent ml-1 font-bold">{translate("war.you")}</span>}
                            </td>
                            <td className="px-3 py-2.5 text-center uppercase tracking-widest text-root-subtle font-mono">
                              {row.iso}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {row.nuclear_program_status === 'AKTIF' || (!row.nuclear_program_status && row.has_nuclear_program) ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-root-accent/20 text-root-accent border border-root-accent/40">
                                  {translate("war.active")}
                                </span>
                              ) : row.nuclear_program_status === 'RISET' ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400/20 text-amber-300 border border-amber-400/40 animate-pulse">
                                  {translate("war.research")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-root-subtle/10 text-root-subtle border border-root-subtle/20">
                                  {translate("war.notActive")}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              {row.icbm_status && row.icbm_jumlah > 0 ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                  <ShieldAlert className="w-3 h-3" />
                                  {translate("war.active")}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-root-subtle/10 text-root-subtle border border-root-subtle/20">
                                  {translate("war.none")}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-black text-root-accent text-sm whitespace-nowrap">
                              {formatNumber(row.icbm_jumlah, language)}{" "}
                              {Boolean(row.in_progress_icbm && row.in_progress_icbm > 0) && (
                                <span className="text-[11px] font-bold text-amber-400 bg-amber-400/10 border border-amber-400/30 px-1.5 py-0.5 rounded-full ml-1" title={translate("war.assembling")}>
                                  +{row.in_progress_icbm}
                                </span>
                              )}
                              <span className="text-[10px] font-normal text-root-subtle ml-1">{translate("war.unit")}</span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span className="px-2 py-0.5 rounded text-[10px] font-black bg-root-canvas border border-root-accent/30 text-root-accent">
                                {row.icbm_jumlah >= 300 ? translate("war.threatSuperpower") : row.icbm_jumlah >= 10 ? translate("war.threatRegional") : row.icbm_jumlah > 0 ? translate("war.threatConfirmed") : translate("war.threatResearch")}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <button
                                onClick={() => onAction?.({ countryName: row.country_name, iso: row.iso, slug: row.country_slug })}
                                disabled={isUserCountry}
                                className={`p-1.5 rounded-lg transition-all ${
                                  isUserCountry 
                                    ? 'bg-root-subtle/20 text-root-subtle cursor-not-allowed'
                                    : 'bg-rose-500/20 text-rose-400 hover:bg-rose-500 hover:text-white border border-rose-500/30 cursor-pointer shadow-sm'
                                }`}
                                title={translate("war.attackAction")}
                              >
                                <Radiation className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-root-subtle">
                          {translate("war.ownersEmpty")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </RootTable>
              )}
            </div>
          </div>
        </RootModalSidebarLayout>

      </div>
    </NotebookModalWrapper>
  );
}