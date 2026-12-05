"use client";
import { gameStateStorage } from '@/app/logic/gameStateStorage';
import RootTable from "@/app/page/root_modals_design_menu/RootTable";
import React, { useId, useMemo, useRef, useState } from "react";
import { Shield, Swords, ChevronUp, ChevronDown, Search } from "lucide-react";
import NotebookModalWrapper from "../../NotebookModalWrapper";
import RootModalCloseButton from "@/app/page/root_modals_design_menu/RootModalCloseButton";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import MenuInfoButton from "../../MenuInfoButton";
import { getArmadaPowerSummary } from "../4_armada/logic/armadaLogic";
// 🔥 Import modal serang baru yang akan kita buat
import SerangModals from "./modals_menu/KonfirmasiSerangModals";
// 🔥 Import COUNTRIES_DATA untuk meng-enrich ISO
import { COUNTRIES_DATA } from "@/app/page/map_system/map-data";
import {
  applyNpcCountrySimulationState,
  NPC_COUNTRY_SIMULATION_UPDATED_EVENT,
} from "@/app/logic/npc_country_simulation/npcCountrySimulation";
import KonfirmasiPeluncuranSerangan from "@/app/page/detail_negara/3_operasi_militer/1_serang_negara/konfirmasi_peluncuran_serangan";
import HasilPertempuran from "@/app/page/detail_negara/3_operasi_militer/1_serang_negara/hasil_pertempuran";
import { applyWarLossesToUserArmada } from "@/app/page/detail_negara/3_operasi_militer/1_serang_negara/war_algoritm/battleEngine";
import SerangBelumSelesaiModals from "./modals_menu/SerangBelumSelesaiModals";
import { getActivePlayerAttack, type PlayerAttackStatus } from "./modals_menu/playerAttackStatus";
import { useTravelFuelQuote } from "../../3_produksi_konsumsi/fuelLogic/useTravelFuelQuote";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import {
  checkTravelFuel,
  consumeTravelFuel,
  getTravelFuelStatus,
} from "../../3_produksi_konsumsi/fuelLogic/travelFuelLogic";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  countryDetail: any;
  setCountryDetail: (detail: any) => void;
  prefetchedAllCountries?: any[];
  militaryAidContext?: {
    allyCountry: string;
    attackerCountry: string;
    allyIso?: string;
    attackerIso?: string;
  } | null;
}

type RankingRow = {
  countryName: string;
  displayCountryName: string;
  totalPower: number;
  totalHealth: number;
  darat: number;
  laut: number;
  udara: number;
  payload: any;
  iso?: string; // 🔥 Tambahkan field ISO untuk bendera
};

const formatNumber = (value: unknown, locale: string) => {
  const numeric = Number(value ?? 0);
  return Number.isFinite(numeric) ? numeric.toLocaleString(locale, { maximumFractionDigits: 0 }) : "0";
};

export default function SerangNegaraModal({ 
  isOpen, 
  onClose, 
  countryDetail, 
  setCountryDetail, 
  prefetchedAllCountries,
  militaryAidContext,
}: ModalProps) {
  const { t, language } = useLanguage();
  const tr = (key: string, params?: Record<string, string | number>) =>
    t(`navigation_defense_attack.${key}`, params);
  // 🔥 State untuk menampung target yang dipilih dan membuka modal serang
  const [selectedTarget, setSelectedTarget] = useState<RankingRow | null>(null);
  const [isSerangModalOpen, setIsSerangModalOpen] = useState(false);
  const [isLaunchConfirmationOpen, setIsLaunchConfirmationOpen] = useState(false);
  const [battleOutcome, setBattleOutcome] = useState<boolean | null>(null);
  const [internalCountries, setInternalCountries] = useState<any[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [blockedPlayerAttack, setBlockedPlayerAttack] = useState<{
    status: PlayerAttackStatus;
    requestedTarget: string;
  } | null>(null);
  const attackFuelTripIdRef = useRef<string | null>(null);
  const launchedAttackFuelIdsRef = useRef(new Set<string>());
  const attackFuelTripCounterRef = useRef(0);
  const attackFuelInstanceId = useId();
  const attackFuelQuote = useTravelFuelQuote(
    String(countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || ""),
    selectedTarget?.countryName ?? "",
    "military-attack",
    isOpen && isSerangModalOpen && Boolean(selectedTarget),
  );
  const attackFuelStatus = getTravelFuelStatus(
    countryDetail,
    attackFuelQuote.cost,
    attackFuelQuote.loading,
    attackFuelQuote.fallback,
  );

  const [sortConfig, setSortConfig] = useState<{ key: keyof RankingRow; direction: 'asc' | 'desc' } | null>({
    key: 'totalPower',
    direction: 'desc'
  });

  React.useEffect(() => {
    if (!isOpen) return;
    if (Array.isArray(prefetchedAllCountries) && prefetchedAllCountries.length > 0) return;

    let isMounted = true;
    setIsLoading(true);

    fetch('/api/country-data?all=true')
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setInternalCountries(data.map((country: any) => applyNpcCountrySimulationState(country)));
        }
      })
      .catch((err) => console.warn('[SerangNegaraModal] Failed to fetch all countries:', err))
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, prefetchedAllCountries]);

  React.useEffect(() => {
    const refreshNpcCountries = () => {
      setInternalCountries(current =>
        current ? current.map(country => applyNpcCountrySimulationState(country)) : current,
      );
    };
    window.addEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, refreshNpcCountries);
    return () => window.removeEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, refreshNpcCountries);
  }, []);

  const rawRankings = React.useMemo(() => {
    let source: any[] = [];
    if (Array.isArray(prefetchedAllCountries) && prefetchedAllCountries.length > 0) {
      source = prefetchedAllCountries.map(country => applyNpcCountrySimulationState(country));
    } else if (Array.isArray(internalCountries) && internalCountries.length > 0) {
      source = internalCountries.map(country => applyNpcCountrySimulationState(country));
    } else if (Array.isArray(COUNTRIES_DATA) && COUNTRIES_DATA.length > 0) {
      source = COUNTRIES_DATA;
    }
    const playerName = String(
      countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || "",
    ).toLowerCase().trim();
    if (playerName) {
      source = source.map(country => {
        const name = String(
          country?.nama_negara || country?.country || country?.name_id || country?.name_en || "",
        ).toLowerCase().trim();
        return name === playerName ? { ...country, ...countryDetail } : country;
      });
    }

    const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};

    // 1. Petakan data negara dasar
    const countryMap = new Map<string, any>();
    source.forEach((c: any) => {
      const cName = c?.nama_negara || c?.country || c?.name_id || c?.name_en || t("navigation_defense_attack.fallback.country");
      countryMap.set(cName.toLowerCase().trim(), JSON.parse(JSON.stringify(c)));
    });

    // 2. Gabungkan unit militer & infrastruktur dari negara yang dianeksasi ke penyerangnya
    const annexedTargets = new Set<string>();

    Object.entries(annexedStore).forEach(([targetKey, data]: [string, any]) => {
      if (!data || !data.attackerCountry) return;
      
      const targetNorm = targetKey.toLowerCase().trim();
      const attackerNorm = data.attackerCountry.toLowerCase().trim();

      const targetObj = countryMap.get(targetNorm);
      const attackerObj = countryMap.get(attackerNorm);

      if (targetObj && attackerObj && targetNorm !== attackerNorm) {
        annexedTargets.add(targetNorm);

        // Jumlahkan unit armada & infrastruktur
        const keysToSum = [
          'barak', 'gudang_senjata', 'hangar_tank', 'pangkalan_udara', 'pangkalan_laut',
          'pasukan_infanteri', 'tank_tempur_utama', 'apc_ifv', 'artileri_berat', 'sistem_peluncur_roket', 'pertahanan_udara_mobile', 'kendaraan_taktis',
          'kapal_induk', 'kapal_induk_nuklir', 'kapal_destroyer', 'kapal_korvet', 'kapal_selam_nuklir', 'kapal_selam_regular', 'kapal_ranjau', 'kapal_logistik',
          'jet_tempur_siluman', 'jet_tempur_interceptor', 'pesawat_pengebom', 'helikopter_serang', 'pesawat_pengintai', 'drone_intai_uav', 'drone_kamikaze', 'pesawat_angkut'
        ];

        keysToSum.forEach(key => {
          const tVal = Number(targetObj[key] ?? targetObj?.armada?.[key] ?? 0);
          if (tVal > 0) {
            const currentAttackerVal = Number(attackerObj[key] ?? attackerObj?.armada?.[key] ?? 0);
            attackerObj[key] = currentAttackerVal + tVal;
            if (attackerObj.armada && typeof attackerObj.armada === 'object') {
              attackerObj.armada[key] = (Number(attackerObj.armada[key] ?? 0)) + tVal;
            }
          }
        });
      }
    });

    return Array.from(countryMap.values())
      .filter((country: any) => {
        const cName = (country?.nama_negara || country?.country || country?.name_id || country?.name_en || t("navigation_defense_attack.fallback.country")).toLowerCase().trim();
        return !annexedTargets.has(cName);
      })
      .map((country: any) => {
        const summary = getArmadaPowerSummary(country);
        const groupTotals = summary?.totals?.groups;
        const countryName = country?.nama_negara || country?.country || country?.name_id || country?.name_en || t("navigation_defense_attack.fallback.country");
        
        let iso = "";
        if (COUNTRIES_DATA && Array.isArray(COUNTRIES_DATA)) {
          const mapData = COUNTRIES_DATA.find((c: any) => 
            c.country && c.country.toLowerCase().trim() === countryName.toLowerCase().trim()
          );
          if (mapData?.iso) {
            iso = mapData.iso;
          }
        }
        
        if (!iso) {
          iso = country?.iso || 
                country?.iso2 || 
                country?.country_code || 
                country?.kode_negara || 
                country?.alpha2Code || 
                country?.cca2 || 
                "";
        }

        return {
          countryName,
          displayCountryName: getLocalizedCountryName(countryName, language),
          totalPower: summary?.totals?.totalPower ?? 0,
          totalHealth: summary?.totals?.totalHealth ?? 0,
          darat: groupTotals?.darat?.power ?? 0,
          laut: groupTotals?.laut?.power ?? 0,
          udara: groupTotals?.udara?.power ?? 0,
          payload: country,
          iso: iso,
        };
      });
  }, [prefetchedAllCountries, internalCountries, countryDetail, t, language]);

  const rankings = useMemo(() => {
    let sortableItems = [...rawRankings];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      sortableItems = sortableItems.filter(item => 
        item.displayCountryName.toLowerCase().includes(q) ||
        item.countryName.toLowerCase().includes(q)
      );
    }
    if (sortConfig !== null) {
      const countryCollator = new Intl.Collator(language, { sensitivity: "base" });
      sortableItems.sort((a, b) => {
        if (typeof a[sortConfig.key] === 'string') {
          const aVal = sortConfig.key === "countryName" ? a.displayCountryName : a[sortConfig.key] as string;
          const bVal = sortConfig.key === "countryName" ? b.displayCountryName : b[sortConfig.key] as string;
          const comparison = countryCollator.compare(aVal, bVal);
          return sortConfig.direction === 'asc' ? comparison : -comparison;
        } else {
          const aVal = a[sortConfig.key] as number;
          const bVal = b[sortConfig.key] as number;
          if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
          if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
          return 0;
        }
      });
    }
    return sortableItems;
  }, [rawRankings, sortConfig, searchQuery, language]);

  const handleSort = (key: keyof RankingRow) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortArrow = (key: keyof RankingRow) => {
    if (sortConfig?.key !== key) return <span className="text-root-subtle/60 ml-1 text-xs font-normal">⇅</span>;
    if (sortConfig.direction === 'asc') return <ChevronUp className="h-3 w-3 ml-1 inline text-root-accent" />;
    return <ChevronDown className="h-3 w-3 ml-1 inline text-root-accent" />;
  };

  // 🔥 Fungsi ketika tombol pedang diklik: Buka modal serang
  const handleOpenAttackModal = (target: RankingRow) => {
    setSelectedTarget(target);
    attackFuelTripCounterRef.current += 1;
    attackFuelTripIdRef.current = `military-attack-${attackFuelInstanceId}-${attackFuelTripCounterRef.current}`;
    setIsSerangModalOpen(true);
  };

  // Jika dibuka dari konteks bantuan sekutu, otomatis pilih target agresor dan buka modal konfirmasi bantuan militer
  React.useEffect(() => {
    if (!isOpen || !militaryAidContext?.attackerCountry || rankings.length === 0) return;
    const normAttacker = militaryAidContext.attackerCountry.toLowerCase().trim();
    const targetMatch = rankings.find(
      r => r.countryName.toLowerCase().trim() === normAttacker
    );
    if (targetMatch) {
      setSelectedTarget(targetMatch);
      attackFuelTripCounterRef.current += 1;
      attackFuelTripIdRef.current = `military-attack-${attackFuelInstanceId}-${attackFuelTripCounterRef.current}`;
      setIsSerangModalOpen(true);
    }
  }, [isOpen, militaryAidContext, rankings, attackFuelInstanceId]);

  const handleConfirmAttack = (deploymentConfig: Record<string, number>) => {
    handleLaunchAttack(deploymentConfig);
  };

  const handleLaunchAttack = (deploymentConfig?: Record<string, number>) => {
    if (!selectedTarget) return;
    const isMilitaryAid = Boolean(militaryAidContext);
    const fuelTripId = attackFuelTripIdRef.current || `military-attack-${attackFuelInstanceId}-${Date.now()}`;
    const fuelCost = attackFuelQuote.cost ?? 0;
    const isFuelOk = isMilitaryAid || (
      fuelCost !== null &&
      getTravelFuelStatus(
        countryDetail,
        fuelCost,
        attackFuelQuote.loading,
        attackFuelQuote.fallback,
      ).ok &&
      checkTravelFuel(countryDetail, fuelCost).ok
    );

    if (
      !fuelTripId ||
      launchedAttackFuelIdsRef.current.has(fuelTripId) ||
      !isFuelOk
    ) return;

    const activeAttack = getActivePlayerAttack();
    if (activeAttack) {
      setIsLaunchConfirmationOpen(false);
      setIsSerangModalOpen(false);
      setBlockedPlayerAttack({ status: activeAttack, requestedTarget: selectedTarget.countryName });
      return;
    }

    let committedDeploymentConfig = deploymentConfig;
    if (!committedDeploymentConfig && typeof window !== "undefined") {
      try {
        const saved = gameStateStorage.getItem("deployed_units_config");
        const parsed: unknown = saved ? JSON.parse(saved) : null;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          committedDeploymentConfig = Object.fromEntries(
            Object.entries(parsed).filter(
              (entry): entry is [string, number] => typeof entry[1] === "number",
            ),
          );
        }
      } catch (error) {
        console.error("Gagal membaca konfigurasi pengerahan sebelum serangan.", error);
        return;
      }
    }
    if (!committedDeploymentConfig) {
      console.error("Serangan dibatalkan karena tidak ada pasukan yang dikerahkan.");
      return;
    }
    committedDeploymentConfig = Object.fromEntries(
      Object.entries(committedDeploymentConfig)
        .filter((entry): entry is [string, number] => Number.isFinite(entry[1]))
        .map(([key, percentage]) => [key, Math.min(100, Math.max(0, percentage))]),
    );
    if (Object.values(committedDeploymentConfig).every(value => value <= 0)) {
      console.error("Serangan dibatalkan karena tidak ada pasukan yang dikerahkan.");
      return;
    }

    const attackerDetailBeforeDeployment = countryDetail;
    // Hold deployed units out of the available army until battle resolution.
    const { updatedDetail, losses } = applyWarLossesToUserArmada(
      attackerDetailBeforeDeployment,
      1,
      false,
      committedDeploymentConfig,
    );
    if (losses.length === 0) {
      console.error("Serangan dibatalkan karena stok pasukan yang dipilih sudah habis.");
      return;
    }
    let fuelUpdatedDetail = updatedDetail;
    if (fuelCost > 0) {
      fuelUpdatedDetail = consumeTravelFuel(updatedDetail, fuelCost, {
        id: fuelTripId,
        date: String(countryDetail?.currentDate || countryDetail?.gameDate || new Date().toISOString()).slice(0, 10),
        targetCountry: selectedTarget.countryName,
        travelType: "military-attack",
        amount: fuelCost,
      });
    }
    launchedAttackFuelIdsRef.current.add(fuelTripId);
    setCountryDetail(fuelUpdatedDetail);

    const attackerPower = getArmadaPowerSummary(countryDetail).totals.totalPower;
    const targetPower = selectedTarget.totalPower;

    closeAttackFlow();

    if (typeof window !== 'undefined') {
      const isAid = Boolean(militaryAidContext);
      window.dispatchEvent(
        new CustomEvent('start_war_animation', {
          detail: {
            attacker: selectedCountryName,
            target: isAid && militaryAidContext?.allyCountry ? militaryAidContext.allyCountry : selectedTarget.countryName,
            playerPower: attackerPower,
            targetPower,
            attackerCountryDetail: attackerDetailBeforeDeployment,
            committedArmySnapshot: attackerDetailBeforeDeployment,
            committedArmyDetail: updatedDetail,
            troopsCommitted: true,
            deployedUnitsConfig: committedDeploymentConfig,
            isMilitaryAid: isAid,
            allyCountry: militaryAidContext?.allyCountry,
            allyIso: militaryAidContext?.allyIso,
            aggressorCountry: selectedTarget.countryName,
          },
        })
      );
    }
  };

  const closeAttackFlow = () => {
    setIsSerangModalOpen(false);
    setIsLaunchConfirmationOpen(false);
    setBattleOutcome(null);
    onClose();
  };

  const handleSelectBattleAction = (actionType: 'aneksasi' | 'jarah' | 'mundur') => {
    if (!selectedTarget || typeof window === 'undefined') return;

    window.dispatchEvent(new CustomEvent('trigger_player_attack', {
      detail: {
        actionType,
        targetCountry: selectedTarget.countryName
      }
    }));
    closeAttackFlow();
  };

  const selectedCountryName =
    countryDetail?.country ||
    countryDetail?.nama_negara ||
    countryDetail?.name_id ||
    countryDetail?.name_en ||
    t("navigation_defense_attack.fallback.country");

  if (!isOpen) return null;

  return (
    <>
      <NotebookModalWrapper onClose={onClose}>
        <div className="root-modal-util-b74379da23 attack-country-modal">
          
          <div className="satisfaction-modal-header root-modal-util-9462ce2345">
            <div className="satisfaction-modal-header-main root-modal-util-020752a5a2 no-scrollbar">
              <div className="root-modal-util-08dfbca033">
                <div className="root-modal-util-739d92b232">
                  <Shield aria-hidden="true" className="root-modal-util-d252947d10 text-rose-500 animate-pulse" />
                </div>
                <h2 className="root-modal-util-6b4648c53a root-modal-util-c2385a463d">
                  {tr("title")}
                </h2>
              </div>
            </div>
            <div className="root-modal-util-08dfbca033">
              <MenuInfoButton
                title={tr("info.title")}
                description={tr("info.description")}
              />
              <RootModalCloseButton onClick={onClose} />
            </div>
          </div>

          <div className="attack-country-toolbar relative z-10 flex shrink-0 items-center justify-end border-b border-root-accent/20 bg-root-canvas px-4 py-2 sm:px-6">
            <div className={`attack-country-search relative w-full sm:max-w-64 ${rootBorderRadius.card}`}>
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-root-accent/60" />
              <input
                type="search"
                aria-label={tr("search.ariaLabel")}
                placeholder={tr("search.placeholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`attack-country-search-input h-9 w-full border border-root-accent/30 bg-[#051111] py-1 pl-8 pr-3 text-xs text-root-text placeholder-root-subtle transition-colors focus:border-root-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] ${rootBorderRadius.card}`}
              />
            </div>
          </div>

          <div className="attack-country-content flex-1 min-h-0 overflow-y-auto p-6 bg-root-surface relative z-10 neon-scrollbar flex flex-col items-center md:overflow-hidden">
            <div className="w-full space-y-4 md:flex md:min-h-0 md:flex-1 md:flex-col md:space-y-0">
              <div className="w-full overflow-hidden border border-root-accent/20 rounded-xl bg-root-canvas shadow-sm md:flex md:min-h-0 md:flex-1 md:flex-col">
                <div className="attack-country-table-viewport max-h-[52vh] overflow-auto md:max-h-none md:min-h-0 md:flex-1">
                  <RootTable className="attack-country-table w-full text-xs md:h-full">
                    <thead className="bg-root-canvas border-b border-root-accent/20 sticky top-0 z-10 text-[9px] sm:text-[10px] lg:text-xs whitespace-nowrap">
                      <tr>
                        <th className="px-2 py-1.5 text-left font-black text-root-accent uppercase tracking-normal sm:tracking-wider w-10 bg-root-canvas">{tr("table.rank")}</th>
                        <th className="px-2 py-1.5 text-left font-black text-root-accent uppercase tracking-normal sm:tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors bg-root-canvas" onClick={() => handleSort('countryName')}>
                          {tr("table.country")}{getSortArrow('countryName')}
                        </th>
                        <th className="px-2 py-1.5 text-right font-black text-root-accent uppercase tracking-normal sm:tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors bg-root-canvas" onClick={() => handleSort('darat')}>
                          {tr("table.land")}{getSortArrow('darat')}
                        </th>
                        <th className="px-2 py-1.5 text-right font-black text-root-accent uppercase tracking-normal sm:tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors bg-root-canvas" onClick={() => handleSort('laut')}>
                          {tr("table.sea")}{getSortArrow('laut')}
                        </th>
                        <th className="px-2 py-1.5 text-right font-black text-root-accent uppercase tracking-normal sm:tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors bg-root-canvas" onClick={() => handleSort('udara')}>
                          {tr("table.air")}{getSortArrow('udara')}
                        </th>
                        <th className="px-2 py-1.5 text-right font-black text-root-accent uppercase tracking-normal sm:tracking-wider cursor-pointer hover:bg-root-accent/10 transition-colors bg-root-canvas" onClick={() => handleSort('totalPower')}>
                          {tr("table.totalPower")}{getSortArrow('totalPower')}
                        </th>
                        <th className="px-2 py-1.5 text-center font-black text-root-accent uppercase tracking-normal sm:tracking-wider bg-root-canvas">{tr("table.actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-root-accent/10">
                      {isLoading && rankings.length === 0 ? (
                        <tr><td colSpan={7} className="px-4 py-8 text-center text-sm font-bold text-root-subtle">{tr("table.loading")}</td></tr>
                      ) : rankings.length === 0 ? (
                        <tr><td colSpan={7} className="px-4 py-8 text-center text-sm font-bold text-root-subtle">{tr("table.empty")}</td></tr>
                      ) : (
                        rankings.map((row, index) => {
                          const isUser = row.countryName.toLowerCase().trim() === selectedCountryName.toLowerCase().trim();
                          return (
                            <tr 
                              key={`${row.countryName}-${index}`} 
                              className={`transition-colors ${
                                isUser
                                  ? 'bg-root-accent/10 hover:bg-root-accent/20 border-l-4 border-l-root-accent'
                                  : 'hover:bg-root-accent/5'
                              }`}
                            >
                              <td className={`px-3 py-2.5 font-black ${isUser ? 'text-root-accent' : 'text-root-text'}`}>{index + 1}</td>
                              
                              <td className={`px-3 py-2.5 font-bold ${isUser ? 'text-root-accent' : 'text-root-text'}`}>
                                <div className="flex items-center gap-2">
                                  {row.iso ? (
                                    <img
                                      src={`/images/flags/${row.iso.toLowerCase()}.png`}
                                      alt={row.countryName}
                                      className="w-5 h-4 object-cover rounded-sm border border-root-accent/20 shadow-sm flex-shrink-0"
                                      onError={(e) => (e.target as HTMLImageElement).style.display = "none"}
                                    />
                                  ) : (
                                    <div className="w-5 h-4 rounded-sm bg-root-surface border border-root-accent/20 flex-shrink-0" />
                                  )}
                                  <span>{row.displayCountryName}</span>
                                </div>
                              </td>
                              
                              <td className="px-3 py-2.5 text-root-text">{formatNumber(row.darat, language)}</td>
                              <td className="px-3 py-2.5 text-root-text">{formatNumber(row.laut, language)}</td>
                              <td className="px-3 py-2.5 text-root-text">{formatNumber(row.udara, language)}</td>
                              <td className={`px-3 py-2.5 font-black ${isUser ? 'text-root-accent' : 'text-rose-400'}`}>{formatNumber(row.totalPower, language)}</td>
                              <td className="px-3 py-2.5 text-center">
                                {!isUser && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenAttackModal(row)}
                                    className="p-1.5 rounded-lg border transition-all bg-root-modal-negative-bg text-root-modal-negative hover:border-root-modal-negative border-root-modal-negative/30 cursor-pointer"
                                    title={tr("table.attackTitle")}
                                    aria-label={tr("table.attackAria", { country: row.displayCountryName })}
                                  >
                                    <Swords className="w-4 h-4" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </RootTable>
                </div>
              </div>
            </div>
          </div>
        </div>
      </NotebookModalWrapper>

      {/* 🔥 RENDER MODAL SERANG BARU */}
      {selectedTarget && (
        <SerangModals
          isOpen={isSerangModalOpen}
          onClose={() => setIsSerangModalOpen(false)}
          targetCountry={selectedTarget}
          countryDetail={countryDetail}
          onConfirm={handleConfirmAttack}
          onAttackBlocked={(status, requestedTarget) => setBlockedPlayerAttack({ status, requestedTarget })}
          travelFuelStatus={attackFuelStatus}
          mode={militaryAidContext ? "bantuan_militer" : "serang"}
        />
      )}
      {selectedTarget && isLaunchConfirmationOpen && (
        <KonfirmasiPeluncuranSerangan
          playerName={selectedCountryName}
          playerIso={String(countryDetail?.iso || 'cn').toLowerCase()}
          playerPower={getArmadaPowerSummary(countryDetail).totals.totalPower}
          targetName={selectedTarget.countryName}
          targetIso={String(selectedTarget.iso || 'un').toLowerCase()}
          targetPower={selectedTarget.totalPower}
          onBack={() => {
            setIsLaunchConfirmationOpen(false);
            setIsSerangModalOpen(true);
          }}
          onConfirm={handleLaunchAttack}
        />
      )}
      {selectedTarget && battleOutcome !== null && (
        <HasilPertempuran
          isVictory={battleOutcome}
          playerName={selectedCountryName}
          countryName={selectedTarget.countryName}
          onClose={closeAttackFlow}
          onSelectAction={handleSelectBattleAction}
        />
      )}
      <SerangBelumSelesaiModals
        isOpen={blockedPlayerAttack !== null}
        onClose={() => setBlockedPlayerAttack(null)}
        ongoingTarget={blockedPlayerAttack?.status.targetCountry ?? ''}
        ongoingCity={blockedPlayerAttack?.status.targetCityName}
        requestedTarget={blockedPlayerAttack?.requestedTarget}
      />
    </>
  );
}