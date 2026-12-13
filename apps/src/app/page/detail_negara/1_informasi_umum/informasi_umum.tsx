"use client";
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Building2,
  ShieldOff,
  ShieldCheck,
  Handshake,
  FlaskConical,
  Sword,
  Phone,
  Ban
} from 'lucide-react';
// (useState moved into React import above)
import { getEmbassyButtonLabel, getEmbassyButtonClass } from './1_kedutaan_besar/logic/kedutaanBesarLogic';
import DestroyEmbassyModal from './1_kedutaan_besar/DestroyEmbassyModal';
import BuildEmbassyModal from './1_kedutaan_besar/BuildEmbassyModal';
import EmbassyRelationRequirementModal from './1_kedutaan_besar/EmbassyRelationRequirementModal';
import DestroyPaktaModal from './2_pakta_non_agresi/DestroyPaktaModal';
import DestroyAliansiModal from './3_aliansi_pertahanan/DestroyAliansiModal';
import DestroyKontrakModal from './5_kontrak_penelitian/DestroyKontrakModal';
import { getTradeButtonLabel, getTradeButtonClass } from './4_perjanjian_dagang/logic/perjanjianDagangLogic';
import DestroyTradeModal from './4_perjanjian_dagang/DestroyTradeModal';
import BuildTradeModal from './4_perjanjian_dagang/BuildTradeModal';
import PaktaNonAgresiModal from './2_pakta_non_agresi/paktaNonAgresiModals';
import AliansiPertahananModal from './3_aliansi_pertahanan/aliansiPertahananModals';
import KontrakPenelitianModal from './5_kontrak_penelitian/kontrakPenelitianModals';
import KirimPasukanModal from './6_kirim_pasukan/kirimPasukanModals';
import { applyWarLossesToUserArmada } from '@/app/page/detail_negara/3_operasi_militer/1_serang_negara/war_algoritm/battleEngine';
import { getArmadaPowerSummary } from '@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/armadaLogic';
import PanggilSekutuModal from './7_panggil_sekutu/panggilSekutuModals';
import BerikanSanksiModal from './8_berikan_sanksi/berikanSanksiModals';
import ProvinsiInformasiUmum from './provinsi_logic/ProvinsiInformasiUmum';
import type { NonAggressionPactPeriod } from '../../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import { addRelationSanctionModifier, getRelationValue, setRelationModifier } from '../../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import {
  DIPLOMATIC_OFFER_CONFIG,
  getPlayerCountryIdentity,
  isEmbassyBuildRelationAllowed,
  isDiplomaticInteractionBlocked,
} from '@/app/page/map_system/diplomaticOfferLogic';
import {
  addEconomicSanction,
  removeEconomicSanctions,
  isCountryUnderEconomicEmbargo,
  ECONOMIC_SANCTION_REDUCTION_PER_ACTION,
} from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/3_economicEmbargoLogic';

import {
  getEffectiveEmbassyBuildTime,
  getEffectiveEmbassyCost,
  calculateSanctionReductionPercent,
  getTradeAgreementAcceptanceChancePercent,
  getNonAggressionPactAcceptanceChancePercent,
} from "@/app/page/bonus_logic";
import {
  estimateEmbassyConstructionDays,
  estimateTravelTime,
  MIN_EMBASSY_CONSTRUCTION_DAYS,
} from '../../path_logic/time_logic';
import TravelFuelCostPanel from "../../navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/fuelLogic/TravelFuelCostPanel";
import {
  consumeTravelFuel,
  getTravelFuelStatus,
  type TravelFuelType,
} from "../../navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/fuelLogic/travelFuelLogic";
import { useTravelFuelQuote } from "../../navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/fuelLogic/useTravelFuelQuote";
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getDefaultInboxText } from '@/app/page/menus/inbox/logic/notificationMessage';
import TarikPasukanModal from '../../path_logic/peacekeeper/TarikPasukanModal';
import {
  getStationedPeacekeeper,
  getStationedPeacekeeperUnitQuantities,
  PEACEKEEPER_UPDATED_EVENT,
  registerPeacekeeperInTransit,
  removeStationedPeacekeeper,
  restoreStationedPeacekeeperUnits,
  type StationedPeacekeeper,
} from '../../path_logic/peacekeeper/peacekeeperLogic';

interface InformasiUmumProps {
  countryName: string;
  playerCountryDetail?: any; // data negara pemain (dipassing dari MapPage)
  setPlayerCountryDetail?: (detail: any | ((prev: any) => any)) => void;
  currentNetBalance?: number;
  targetNetBalance?: number;
  adjustNetBalance?: (delta: number) => void;

  currentDate?: Date;
  autoBuildEmbassy?: boolean;
  isBilateralWar?: boolean;
  onDiplomacyBlocked?: () => void;
  isOccupiedProvince?: boolean;
  isAnnexedTerritory?: boolean;
  occupyingCountry?: string;
  isPbbOccupied?: boolean;
  canLiberatePbbOccupation?: boolean;
  playerReligion?: string;
  targetReligion?: string;
  updateTargetReligion?: (religion: string) => void | Promise<void>;
  playerIdeology?: string;
  targetIdeology?: string;
  updateTargetIdeology?: (ideology: string) => void | Promise<void>;
  provinceBudget?: number;
  provinceNetBalance?: number;
  provinceTension?: number;
  provinceData?: Record<string, unknown> | null;
  onCloseDetailModal?: () => void;
  onActionModalStateChange?: (isOpen: boolean) => void;
}

// Komponen tombol aksi
const ActionButton = ({ icon: Icon, label, onClick, className, iconClass, labelClass, disabled, keepOpacity, title }: { icon: any, label: string, onClick?: () => void, className?: string, iconClass?: string, labelClass?: string, disabled?: boolean, keepOpacity?: boolean, title?: string }) => {
  const base = `${className ?? 'bg-root-canvas border border-root-accent/20'} w-full min-w-0 rounded-xl p-5 lg:p-3 xl:p-5 flex flex-col items-center justify-center gap-3 lg:gap-2 xl:gap-3 transition-all group h-32 lg:h-24 xl:h-32`;
  const interactive = disabled
    ? (keepOpacity ? 'cursor-not-allowed' : 'opacity-40 cursor-not-allowed pointer-events-none')
    : 'hover:shadow-md hover:border-root-accent/50 hover:bg-root-accent/10 cursor-pointer';
  return (
    <button
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled}
      title={title}
      className={`country-detail-action-card ${base} ${interactive}`}
    >
      <Icon className={`h-8 w-8 lg:h-6 lg:w-6 xl:h-8 xl:w-8 ${iconClass ?? 'text-root-accent'} ${disabled && !keepOpacity ? '' : 'group-hover:scale-110'} transition-transform`} />
      <span className={`text-xs lg:text-[10px] xl:text-xs font-black ${labelClass ?? 'text-root-accent'} uppercase tracking-wider text-center leading-tight`}>
        {label}
      </span>
    </button>
  );
};

export default function InformasiUmum({ countryName, playerCountryDetail, setPlayerCountryDetail, currentNetBalance: currentNetBalanceProp, targetNetBalance, adjustNetBalance, currentDate, autoBuildEmbassy, isBilateralWar = false, onDiplomacyBlocked, isOccupiedProvince, isAnnexedTerritory, occupyingCountry, isPbbOccupied, canLiberatePbbOccupation, playerReligion, targetReligion, updateTargetReligion, playerIdeology, targetIdeology, updateTargetIdeology, provinceBudget, provinceNetBalance, provinceTension, provinceData, onCloseDetailModal, onActionModalStateChange }: InformasiUmumProps) {
  const { t, language } = useLanguage();
  const playerCountryName = getPlayerCountryIdentity(playerCountryDetail, '');
  const [isDestroyModalOpen, setIsDestroyModalOpen] = useState(false);
  const [isProvinceActionModalOpen, setIsProvinceActionModalOpen] = useState(false);
  const [isBuildEmbassyModalOpen, setIsBuildEmbassyModalOpen] = useState(false);
  const [isEmbassyRelationRequirementModalOpen, setIsEmbassyRelationRequirementModalOpen] = useState(false);
  const autoBuildRequestRef = useRef<string | null>(null);
  const [embassyActive, setEmbassyActive] = useState<boolean>(false);
  const [isDestroyTradeModalOpen, setIsDestroyTradeModalOpen] = useState(false);
  const [isBuildTradeModalOpen, setIsBuildTradeModalOpen] = useState(false);
  const [tradeActive, setTradeActive] = useState<boolean>(() => getTradeButtonLabel(countryName, playerCountryName) === 'detail_negara_ai.actions.endTrade');
  const [isPaktaModalOpen, setIsPaktaModalOpen] = useState(false);
  const [isAliansiModalOpen, setIsAliansiModalOpen] = useState(false);
  const [isKontrakModalOpen, setIsKontrakModalOpen] = useState(false);
  const [paktaActive, setPaktaActive] = useState<boolean>(false);
  const [aliansiActive, setAliansiActive] = useState<boolean>(false);
  const [kontrakActive, setKontrakActive] = useState<boolean>(false);
  const [isDestroyPaktaOpen, setIsDestroyPaktaOpen] = useState(false);
  const [isDestroyAliansiOpen, setIsDestroyAliansiOpen] = useState(false);
  const [isDestroyKontrakOpen, setIsDestroyKontrakOpen] = useState(false);
  const [isKirimPasukanModalOpen, setIsKirimPasukanModalOpen] = useState(false);
  const [isWithdrawPeacekeeperModalOpen, setIsWithdrawPeacekeeperModalOpen] = useState(false);
  const [stationedPeacekeeper, setStationedPeacekeeper] = useState<StationedPeacekeeper | null>(null);
  const [isPanggilSekutuModalOpen, setIsPanggilSekutuModalOpen] = useState(false);
  const [isBerikanSanksiModalOpen, setIsBerikanSanksiModalOpen] = useState(false);
  const travelFuelModalOpen = isPaktaModalOpen || isAliansiModalOpen || isKontrakModalOpen || isBuildTradeModalOpen;
  const travelFuelType: TravelFuelType = isPaktaModalOpen
    ? "non-aggression-pact"
    : isAliansiModalOpen
      ? "defense-alliance"
      : isKontrakModalOpen
        ? "research-contract"
        : "trade-agreement";
  const travelFuelQuote = useTravelFuelQuote(
    playerCountryName,
    countryName,
    travelFuelType,
    travelFuelModalOpen,
  );
  const travelFuelStatus = getTravelFuelStatus(
    playerCountryDetail,
    travelFuelQuote.cost,
    travelFuelQuote.loading,
    travelFuelQuote.fallback,
  );
  const travelFuelTripIdRef = useRef<string | null>(null);
  const consumedTravelFuelIdsRef = useRef(new Set<string>());
  const wasTravelFuelModalOpenRef = useRef(false);

  useEffect(() => {
    const refreshStationedPeacekeeper = () => {
      setStationedPeacekeeper(getStationedPeacekeeper(countryName));
    };
    refreshStationedPeacekeeper();
    window.addEventListener(PEACEKEEPER_UPDATED_EVENT, refreshStationedPeacekeeper);
    return () => window.removeEventListener(PEACEKEEPER_UPDATED_EVENT, refreshStationedPeacekeeper);
  }, [countryName]);

  useEffect(() => {
    if (travelFuelModalOpen && !wasTravelFuelModalOpenRef.current) {
      travelFuelTripIdRef.current = `travel-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    } else if (!travelFuelModalOpen) {
      travelFuelTripIdRef.current = null;
    }
    wasTravelFuelModalOpenRef.current = travelFuelModalOpen;
  }, [travelFuelModalOpen]);

  const isAnyModalActive = isProvinceActionModalOpen || isDestroyModalOpen || isBuildEmbassyModalOpen || isEmbassyRelationRequirementModalOpen ||
    isDestroyTradeModalOpen || isBuildTradeModalOpen || isPaktaModalOpen || isAliansiModalOpen || isKontrakModalOpen ||
    isDestroyPaktaOpen || isDestroyAliansiOpen || isDestroyKontrakOpen || isKirimPasukanModalOpen ||
    isWithdrawPeacekeeperModalOpen || isPanggilSekutuModalOpen || isBerikanSanksiModalOpen;

  useLayoutEffect(() => {
    if (onActionModalStateChange) {
      onActionModalStateChange(isAnyModalActive);
    }
  }, [isAnyModalActive, onActionModalStateChange]);

  const openActionModal = (setter: React.Dispatch<React.SetStateAction<boolean>>) => {
    onActionModalStateChange?.(true);
    setter(true);
  };

  const handleAction = (action: string) => {
    // Fallback handler if needed; most actions open dedicated modals now.
    console.log(`Aksi dipilih: ${action} untuk negara ${countryName}`);
  };

  const getCurrentDateString = () => {
    const date = currentDate || new Date();
    return [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
  };

  const withDiplomacyNotification = (
    detail: Record<string, any>,
    translation: {
      titleKey: string;
      titleParams?: Record<string, string | number>;
      titleParamKeys?: Record<string, string>;
      senderKey: string;
      senderParams?: Record<string, string | number>;
      messageKey: string;
      messageParams?: Record<string, string | number>;
      messageParamKeys?: Record<string, string>;
    },
    value = 0,
    arrival?: { date: string; days: number }
  ) => {
    const titleParams = { ...translation.titleParams };
    for (const [name, key] of Object.entries(translation.titleParamKeys ?? {})) {
      titleParams[name] = getDefaultInboxText(key);
    }
    const messageParams = { ...translation.messageParams };
    for (const [name, key] of Object.entries(translation.messageParamKeys ?? {})) {
      messageParams[name] = getDefaultInboxText(key);
    }
    const senderParams = translation.senderParams ?? {
      country: playerCountryName,
    };
    return {
      ...detail,
      pending_notifications: [{
        id: `diplomacy-action-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: getDefaultInboxText(translation.titleKey, titleParams),
        titleKey: translation.titleKey,
        titleParams: translation.titleParams,
        titleParamKeys: translation.titleParamKeys,
        sender: getDefaultInboxText(translation.senderKey, senderParams),
        senderKey: translation.senderKey,
        senderParams,
        message: getDefaultInboxText(translation.messageKey, messageParams),
        messageKey: translation.messageKey,
        messageParams: translation.messageParams,
        messageParamKeys: translation.messageParamKeys,
        timestamp: getCurrentDateString(),
        ...(arrival ? {
          diplomacyArrivalDate: arrival.date,
          diplomacyArrivalDays: arrival.days,
        } : {}),
        type: 'peringkat' as const,
        value,
        isRead: false,
      }, ...(Array.isArray(detail.pending_notifications) ? detail.pending_notifications : [])],
    };
  };
  const startDiplomacyPath = (
    kind: 'non-aggression-pact' | 'defense-alliance' | 'trade-agreement' | 'research-contract',
    pathId = `diplomacy-path-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  ) => {
    window.dispatchEvent(new CustomEvent('neosantara_diplomacy_path', {
      detail: {
        pathId,
        kind,
        senderCountry: playerCountryName,
        targetCountry: countryName,
      },
    }));
  };
  const consumeDiplomacyTravelFuel = (kind: TravelFuelType): string | null => {
    const cost = travelFuelQuote.cost;
    const tripId = travelFuelTripIdRef.current;
    if (!setPlayerCountryDetail || !playerCountryDetail || cost === null || !tripId) return null;
    if (consumedTravelFuelIdsRef.current.has(tripId)) return null;

    const status = getTravelFuelStatus(playerCountryDetail, cost);
    if (!status.ok) return null;
    const nextDetail = consumeTravelFuel(playerCountryDetail, cost, {
      id: tripId,
      date: getCurrentDateString(),
      targetCountry: countryName,
      travelType: kind,
      amount: cost,
    });
    if (nextDetail === playerCountryDetail) return null;

    consumedTravelFuelIdsRef.current.add(tripId);
    setPlayerCountryDetail(nextDetail);
    return tripId;
  };
  const getDiplomacyTravelArrival = (
    kind?: 'defense-alliance' | 'trade-agreement' | 'research-contract' | 'non-aggression-pact' | 'serang-negara',
  ) => {
    const senderCountry = playerCountryName;
    const travelEstimate = estimateTravelTime(senderCountry, countryName, {
      diplomacyKind: kind || 'non-aggression-pact',
    });
    if (!travelEstimate) {
      console.error('[Diplomacy] Unable to estimate route arrival date', { senderCountry, targetCountry: countryName });
      return null;
    }

    const arrivalDate = currentDate ? new Date(currentDate) : new Date();
    if (!Number.isFinite(arrivalDate.getTime())) {
      console.error('[Diplomacy] Invalid simulation date while estimating route arrival', { currentDate });
      return null;
    }
    arrivalDate.setHours(0, 0, 0, 0);
    arrivalDate.setDate(arrivalDate.getDate() + travelEstimate.days);

    return {
      date: [
        arrivalDate.getFullYear(),
        String(arrivalDate.getMonth() + 1).padStart(2, '0'),
        String(arrivalDate.getDate()).padStart(2, '0'),
      ].join('-'),
      days: travelEstimate.days,
    };
  };
  const startDiplomacyRatification = (
    kind: 'defense-alliance' | 'trade-agreement' | 'research-contract'
  ): boolean => {
    const arrival = getDiplomacyTravelArrival(kind);
    if (!arrival) return false;
    const pathId = consumeDiplomacyTravelFuel(kind);
    if (!pathId) return false;
    setPlayerCountryDetail?.((prev: Record<string, unknown> | null) => {
      if (!prev) return prev;
      const ongoing = Array.isArray(prev.ongoingDiplomacyRatifications)
        ? prev.ongoingDiplomacyRatifications as Array<{ kind: string; targetCountry: string }>
        : [];
      const filtered = ongoing.filter(ratification =>
        !(ratification.kind === kind && normalizeDiplomaticPartner(ratification.targetCountry) === normCountryName)
      );
      return withDiplomacyNotification({
        ...prev,
        ongoingDiplomacyRatifications: [
          ...filtered,
          {
            id: `ratification-${kind}-${Date.now()}`,
            kind,
            targetCountry: countryName,
            startDate: getCurrentDateString(),
            endDate: arrival.date,
            durationDays: arrival.days,
          },
        ],
      }, {
        titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.ratificationStartedTitle',
        titleParams: { agreement: '' },
        titleParamKeys: {
          agreement: `side_inbox.dynamicNotifications.diplomacyActions.agreements.${kind === 'defense-alliance' ? 'defenseAlliance' : kind === 'trade-agreement' ? 'tradeAgreement' : 'researchContract'}`,
        },
        senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
        senderParams: { country: playerCountryName },
        messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.ratificationStartedMessage',
        messageParams: { country: countryName, arrivalDate: arrival.date, agreement: '' },
        messageParamKeys: {
          agreement: `side_inbox.dynamicNotifications.diplomacyActions.agreements.${kind === 'defense-alliance' ? 'defenseAlliance' : kind === 'trade-agreement' ? 'tradeAgreement' : 'researchContract'}`,
        },
      });
    });
    startDiplomacyPath(kind, pathId);
    return true;
  };

  const currentNetBalance = Number(currentNetBalanceProp ?? 0);
  const targetNetBalanceValue = Number(targetNetBalance ?? 0);
  const savedEconomicSanctions = playerCountryDetail?.economicSanctions;
  const targetSanctionEntry = savedEconomicSanctions &&
    typeof savedEconomicSanctions === 'object' &&
    !Array.isArray(savedEconomicSanctions)
    ? Object.entries(savedEconomicSanctions).find(
      ([name]) => name.trim().toLowerCase() === countryName.trim().toLowerCase()
    )
    : undefined;
  const isSanctionActive = Number(targetSanctionEntry?.[1]) > 0;
  const playerBudget = Number(playerCountryDetail?.anggaran) || currentNetBalance;
  const continentLabel = String(playerCountryDetail?.continent || playerCountryDetail?.region || playerCountryDetail?.benua || 'Lainnya');
  const playerEmbassies = Array.isArray(playerCountryDetail?.embassies) ? playerCountryDetail.embassies : [];
  const removedEmbassies = Array.isArray(playerCountryDetail?.removedEmbassies) ? playerCountryDetail.removedEmbassies : [];
  const removedTradePartners = Array.isArray(playerCountryDetail?.removedTradePartners) ? playerCountryDetail.removedTradePartners : [];
  const addedTradePartners = Array.isArray(playerCountryDetail?.addedTradePartners) ? playerCountryDetail.addedTradePartners : [];

  const embassyCost = getEffectiveEmbassyCost(10, playerCountryDetail);
  const estimatedEmbassyBuildTimeDays =
    estimateEmbassyConstructionDays(playerCountryName, countryName);
  const embassyBuildTimeDays =
    estimatedEmbassyBuildTimeDays ?? MIN_EMBASSY_CONSTRUCTION_DAYS;
  const embassyBuildInitiator: 'AI' | 'USER' = autoBuildEmbassy ? 'AI' : 'USER';
  const minimumEmbassyRelation = embassyBuildInitiator === 'AI'
    ? DIPLOMATIC_OFFER_CONFIG.embassy.aiOfferBuildMinimumRelation
    : DIPLOMATIC_OFFER_CONFIG.embassy.userBuildMinimumRelation;
  const embassyRelation = getRelationValue(
    playerCountryName,
    countryName,
    currentDate || undefined
  );
  const isDiplomacyBlockedNow = () => isDiplomaticInteractionBlocked({
    playerUnderEmbargo: isCountryUnderEconomicEmbargo(playerCountryName),
    partnerUnderEmbargo: isCountryUnderEconomicEmbargo(countryName),
    bilateralWar: isBilateralWar,
  });
  const isDiplomacyBlocked = isDiplomacyBlockedNow();
  const blockDiplomaticAction = () => {
    if (!isDiplomacyBlockedNow()) return false;
    onDiplomacyBlocked?.();
    return true;
  };
  const tradeAcceptanceChance = getTradeAgreementAcceptanceChancePercent(
    embassyRelation,
    playerCountryDetail
  );
  const normalizedPlayerIdeology = String(
    playerIdeology || playerCountryDetail?.ideology || playerCountryDetail?.ideologi || ''
  ).trim().toLocaleLowerCase('id-ID');
  const isTradeIdeologyRestricted = normalizedPlayerIdeology === 'komunisme' ||
    normalizedPlayerIdeology === 'sosialisme';
  const nonAggressionPactAcceptanceChance = getNonAggressionPactAcceptanceChancePercent(
    embassyRelation,
    playerCountryDetail
  );
  const embassyResultBudget = playerBudget - embassyCost;

  const embassyLabel = getEmbassyButtonLabel(countryName, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
  const hasUsableEmbassy = embassyActive && !isAnnexedTerritory;
  const embassyClass = getEmbassyButtonClass(countryName, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
  const embassyIconClass = embassyLabel === 'detail_negara_ai.actions.destroyEmbassy' ? 'text-root-accent' : undefined;
  const embassyLabelClass = embassyLabel === 'detail_negara_ai.actions.destroyEmbassy' ? 'text-root-accent' : undefined;

  // Extract active treaties from playerCountryDetail
  const nonAggressionPacts = Array.isArray(playerCountryDetail?.nonAggressionPacts) ? playerCountryDetail.nonAggressionPacts : [];
  const defenseAlliances = Array.isArray(playerCountryDetail?.defenseAlliances) ? playerCountryDetail.defenseAlliances : [];
  const researchContracts = Array.isArray(playerCountryDetail?.researchContracts) ? playerCountryDetail.researchContracts : [];

  const normalizeDiplomaticPartner = (name: unknown) => String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
  const normCountryName = normalizeDiplomaticPartner(countryName);
  const hasPaktaInDetail = nonAggressionPacts.some((p: string) => normalizeDiplomaticPartner(p) === normCountryName);
  const hasAliansiInDetail = defenseAlliances.some((p: string) => normalizeDiplomaticPartner(p) === normCountryName);
  const hasKontrakInDetail = researchContracts.some((p: string) => normalizeDiplomaticPartner(p) === normCountryName);

  const ongoingDiplomacyRatifications = Array.isArray(playerCountryDetail?.ongoingDiplomacyRatifications)
    ? playerCountryDetail.ongoingDiplomacyRatifications
    : [];
  const currentDiplomacyRatification = (kind: string) => ongoingDiplomacyRatifications.find(
    (ratification: any) =>
      ratification.kind === kind && normalizeDiplomaticPartner(ratification.targetCountry) === normCountryName
  );
  const allianceRatification = currentDiplomacyRatification('defense-alliance');
  const tradeRatification = currentDiplomacyRatification('trade-agreement');
  const researchRatification = currentDiplomacyRatification('research-contract');
  const isAllianceRatifying = hasUsableEmbassy && !!allianceRatification;
  const isTradeRatifying = hasUsableEmbassy && !!tradeRatification;
  const isResearchRatifying = hasUsableEmbassy && !!researchRatification;
  const hasTrade = getTradeButtonLabel(countryName, playerCountryName, removedTradePartners, addedTradePartners) === 'detail_negara_ai.actions.endTrade';
  const tradeIsActive = hasUsableEmbassy && !isTradeRatifying && (hasTrade || tradeActive);
  const tradeLabel = tradeIsActive ? t('detail_negara_ai.actions.endTrade') : t('detail_negara_ai.actions.trade');
  const tradeClass = getTradeButtonClass(countryName, playerCountryName, removedTradePartners, addedTradePartners);
  const tradeIconClass = tradeIsActive ? 'text-root-accent' : undefined;
  const tradeLabelClass = tradeIsActive ? 'text-root-accent' : undefined;

  const paktaIsActive = hasUsableEmbassy && (hasPaktaInDetail || paktaActive);
  const aliansiIsActive = hasUsableEmbassy && (hasAliansiInDetail || aliansiActive);
  const kontrakIsActive = hasUsableEmbassy && (hasKontrakInDetail || kontrakActive);

  // Local active states: sync initial values when country/player changes
  // Sync initial active states from logic at mount / when country changes
  // (we keep local state so user actions toggle UI immediately)
  useEffect(() => {
    if (isAnnexedTerritory) {
      setEmbassyActive(false);
      setIsBuildEmbassyModalOpen(false);
      setIsDestroyModalOpen(false);
      return;
    }
    const embassyLabelNow = getEmbassyButtonLabel(countryName, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
    const tradeLabelNow = getTradeButtonLabel(countryName, playerCountryName, removedTradePartners, addedTradePartners);
    setEmbassyActive(embassyLabelNow === 'detail_negara_ai.actions.destroyEmbassy');
    // Mark trade as active if registry indicates an existing trade agreement.
    setTradeActive(tradeLabelNow === 'detail_negara_ai.actions.endTrade');
    setPaktaActive(hasPaktaInDetail);
    setAliansiActive(hasAliansiInDetail);
    setKontrakActive(hasKontrakInDetail);
    setIsDestroyPaktaOpen(false);
    setIsDestroyAliansiOpen(false);
    setIsDestroyKontrakOpen(false);
    if (autoBuildEmbassy && !isAnnexedTerritory) {
      const requestKey = `${playerCountryName || ''}:${countryName}`;
      if (autoBuildRequestRef.current !== requestKey) {
        autoBuildRequestRef.current = requestKey;
        if (isEmbassyBuildRelationAllowed(embassyBuildInitiator, embassyRelation)) {
          if (onCloseDetailModal) onCloseDetailModal();
          openActionModal(setIsBuildEmbassyModalOpen);
        } else {
          if (onCloseDetailModal) onCloseDetailModal();
          openActionModal(setIsEmbassyRelationRequirementModalOpen);
        }
      }
    } else if (!autoBuildEmbassy) {
      autoBuildRequestRef.current = null;
    }
  }, [countryName, playerCountryName, playerEmbassies.length, removedEmbassies.length, removedTradePartners.length, addedTradePartners.length, nonAggressionPacts.length, defenseAlliances.length, researchContracts.length, autoBuildEmbassy, isAnnexedTerritory, embassyRelation]);

  // PERBAIKAN: Style tombol aktif dalam tema dark mode sci-fi
  const modernGreenBorderClass = 'border-2 border-root-accent bg-root-accent/20 text-root-accent hover:bg-root-accent/30';
  const inProgressBorderClass = 'border border-amber-400/50 bg-amber-400/5 text-amber-300';

  const handleEmbassyClick = () => {
    if (isAnnexedTerritory) return;
    if (blockDiplomaticAction()) return;
    if (embassyActive) {
      openActionModal(setIsDestroyModalOpen);
    } else if (!isEmbassyBuildRelationAllowed(embassyBuildInitiator, embassyRelation)) {
      openActionModal(setIsEmbassyRelationRequirementModalOpen);
    } else {
      openActionModal(setIsBuildEmbassyModalOpen);
    }
  };

  useEffect(() => {
    if (!embassyActive) {
      setTradeActive(false);
      setPaktaActive(false);
      setAliansiActive(false);
      setKontrakActive(false);
    }
  }, [embassyActive]);

  // Hitung status konstruksi kedutaan besar.
  const normTargetCountry = normCountryName;
  const ongoingEmbassyConstructions = Array.isArray(playerCountryDetail?.ongoingEmbassyConstructions)
    ? playerCountryDetail.ongoingEmbassyConstructions
    : [];
  const currentEmbassyConstruction = ongoingEmbassyConstructions.find(
    (c: any) => normalizeDiplomaticPartner(c.targetCountry) === normTargetCountry
  );
  const isEmbassyBuilding = !!currentEmbassyConstruction;
  const embassyEndDate = currentEmbassyConstruction?.endDate || null;
  const ongoingPactRatifications = Array.isArray(playerCountryDetail?.ongoingNonAggressionPactRatifications)
    ? playerCountryDetail.ongoingNonAggressionPactRatifications
    : [];
  const currentPactRatification = ongoingPactRatifications.find(
    (p: any) => normalizeDiplomaticPartner(p.targetCountry) === normTargetCountry
  );
  const isPactRatifying = hasUsableEmbassy && !!currentPactRatification;
  const pactEndDate = currentPactRatification?.endDate || null;
  const ratificationDate = (ratification: any) => ratification?.endDate
    ? formatBadgeDate(ratification.endDate)
    : null;

  // Format badge tanggal selesai (DD MMM, YYYY)
  const formatBadgeDate = (dateString: string | null) => {
    if (!dateString) return '';
    try {
      const [y, m, d] = dateString.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      if (isNaN(date.getTime())) return dateString;
      const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
      const parts = new Intl.DateTimeFormat(language, options).formatToParts(date);
      const day = parts.find((p) => p.type === 'day')?.value || '';
      const month = parts.find((p) => p.type === 'month')?.value || '';
      const year = parts.find((p) => p.type === 'year')?.value || '';
      return `${day} ${month}, ${year}`;
    } catch {
      return dateString;
    }
  };

  return (
    <div className="space-y-6">
      {/* Grid Layout 4-4 */}
      {isOccupiedProvince || canLiberatePbbOccupation ? (
        <ProvinsiInformasiUmum
          countryName={countryName}
          occupyingCountry={occupyingCountry || playerCountryName || ''}
          isPbbOccupied={isPbbOccupied}
          canLiberatePbbOccupation={canLiberatePbbOccupation}
          playerReligion={playerReligion}
          targetReligion={targetReligion}
          updateTargetReligion={updateTargetReligion}
          playerIdeology={playerIdeology}
          targetIdeology={targetIdeology}
          updateTargetIdeology={updateTargetIdeology}
          provinceBudget={provinceBudget}
          provinceNetBalance={provinceNetBalance}
          provinceTension={provinceTension}
          currentDate={currentDate}
          provinceData={provinceData}
          playerCountryDetail={playerCountryDetail || null}
          taxedProvinces={Array.isArray(playerCountryDetail?.taxedProvinces) ? playerCountryDetail.taxedProvinces : []}
          updatePlayerCountryDetail={setPlayerCountryDetail}
          adjustPlayerNetBalance={adjustNetBalance}
          onModalVisibilityChange={setIsProvinceActionModalOpen}
        />

      ) : <div className="country-detail-action-grid grid grid-cols-2 md:grid-cols-4 items-stretch gap-4 lg:gap-3 xl:gap-4 pt-6 lg:pt-4 xl:pt-6">

        {/* Tombol Kedutaan dengan Badge Tanggal Selesai */}
        {!isAnnexedTerritory && <div className="relative min-w-0">
          {isEmbassyBuilding && embassyEndDate && (
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-amber-300 text-[10px] font-bold px-2 py-1 border border-amber-400/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">
              {formatBadgeDate(embassyEndDate)}
            </div>
          )}
          <ActionButton
            icon={Building2}
            label={
              isEmbassyBuilding
                ? t('detail_negara_ai.actions.embassyBuilding')
                : embassyActive
                  ? t('detail_negara_ai.actions.destroyEmbassy')
                  : t('detail_negara_ai.actions.buildEmbassy')
            }
            onClick={handleEmbassyClick}
            disabled={isEmbassyBuilding || isDiplomacyBlocked}
            title={isDiplomacyBlocked ? t('detail_negara_ai.tooltips.diplomacyBlocked') : undefined}
            keepOpacity={isEmbassyBuilding}
            className={
              isEmbassyBuilding
                ? inProgressBorderClass
                : embassyActive
                  ? modernGreenBorderClass
                  : embassyClass
            }
            iconClass={isEmbassyBuilding ? 'text-amber-300' : embassyActive ? 'text-root-accent' : embassyIconClass}
            labelClass={isEmbassyBuilding ? 'text-amber-300' : embassyActive ? 'text-root-accent' : embassyLabelClass}
          />
        </div>}

        <div className="relative min-w-0">
          {isPactRatifying && pactEndDate && <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-amber-300 text-[10px] font-bold px-2 py-1 border border-amber-400/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">{formatBadgeDate(pactEndDate)}</div>}
          <ActionButton icon={ShieldOff} label={isPactRatifying ? t('detail_negara_ai.actions.ratifying') : paktaIsActive ? t('detail_negara_ai.actions.endNonAggressionPact') : t('detail_negara_ai.actions.nonAggressionPact')} onClick={() => { paktaIsActive ? openActionModal(setIsDestroyPaktaOpen) : openActionModal(setIsPaktaModalOpen); }} disabled={!hasUsableEmbassy || isPactRatifying || isDiplomacyBlocked} keepOpacity={isPactRatifying} title={isDiplomacyBlocked ? t('detail_negara_ai.tooltips.diplomacyBlocked') : undefined} className={isPactRatifying ? inProgressBorderClass : paktaIsActive ? modernGreenBorderClass : undefined} iconClass={isPactRatifying ? 'text-amber-300' : paktaIsActive ? 'text-root-accent' : undefined} labelClass={isPactRatifying ? 'text-amber-300' : paktaIsActive ? 'text-root-accent' : undefined} />
        </div>
        <div className="relative min-w-0">
          {isAllianceRatifying && ratificationDate(allianceRatification) && <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-amber-300 text-[10px] font-bold px-2 py-1 border border-amber-400/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">{ratificationDate(allianceRatification)}</div>}
          <ActionButton icon={ShieldCheck} label={isAllianceRatifying ? t('detail_negara_ai.actions.ratifying') : aliansiIsActive ? t('detail_negara_ai.actions.endDefenseAlliance') : t('detail_negara_ai.actions.defenseAlliance')} onClick={() => { aliansiIsActive ? openActionModal(setIsDestroyAliansiOpen) : openActionModal(setIsAliansiModalOpen); }} disabled={!hasUsableEmbassy || isAllianceRatifying || isDiplomacyBlocked} keepOpacity={isAllianceRatifying} title={isDiplomacyBlocked ? t('detail_negara_ai.tooltips.diplomacyBlocked') : undefined} className={isAllianceRatifying ? inProgressBorderClass : aliansiIsActive ? modernGreenBorderClass : undefined} iconClass={isAllianceRatifying ? 'text-amber-300' : aliansiIsActive ? 'text-root-accent' : undefined} labelClass={isAllianceRatifying ? 'text-amber-300' : aliansiIsActive ? 'text-root-accent' : undefined} />
        </div>

        {/* PERBAIKAN: Tombol Perjanjian Dagang diubah menggunakan modernGreenBorderClass yang sama */}
        <div className="relative min-w-0">
          {isTradeRatifying && ratificationDate(tradeRatification) && <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-amber-300 text-[10px] font-bold px-2 py-1 border border-amber-400/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">{ratificationDate(tradeRatification)}</div>}
          <ActionButton
            icon={Handshake}
            label={isTradeRatifying ? t('detail_negara_ai.actions.ratifying') : tradeLabel}
            onClick={() => {
              if (tradeIsActive) {
                openActionModal(setIsDestroyTradeModalOpen);
              } else {
                openActionModal(setIsBuildTradeModalOpen);
              }
            }}
            className={isTradeRatifying ? inProgressBorderClass : tradeIsActive ? modernGreenBorderClass : tradeClass}
            disabled={!hasUsableEmbassy || isTradeRatifying || isTradeIdeologyRestricted || isDiplomacyBlocked}
            keepOpacity={isTradeRatifying}
            title={isDiplomacyBlocked
              ? t('detail_negara_ai.tooltips.diplomacyBlocked')
              : isTradeIdeologyRestricted
                ? t('detail_negara_ai.tooltips.tradeIdeologyRestricted')
                : undefined}
            iconClass={isTradeRatifying ? 'text-amber-300' : tradeIsActive ? 'text-root-accent' : tradeIconClass}
            labelClass={isTradeRatifying ? 'text-amber-300' : tradeIsActive ? 'text-root-accent' : tradeLabelClass}
          />
        </div>

        <div className="relative min-w-0">
          {isResearchRatifying && ratificationDate(researchRatification) && <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 bg-root-canvas text-amber-300 text-[10px] font-bold px-2 py-1 border border-amber-400/30 rounded-sm shadow-md tracking-wider whitespace-nowrap">{ratificationDate(researchRatification)}</div>}
          <ActionButton icon={FlaskConical} label={isResearchRatifying ? t('detail_negara_ai.actions.ratifying') : kontrakIsActive ? t('detail_negara_ai.actions.endResearchContract') : t('detail_negara_ai.actions.researchContract')} onClick={() => { kontrakIsActive ? openActionModal(setIsDestroyKontrakOpen) : openActionModal(setIsKontrakModalOpen); }} disabled={!hasUsableEmbassy || isResearchRatifying || isDiplomacyBlocked} keepOpacity={isResearchRatifying} title={isDiplomacyBlocked ? t('detail_negara_ai.tooltips.diplomacyBlocked') : undefined} className={isResearchRatifying ? inProgressBorderClass : kontrakIsActive ? modernGreenBorderClass : undefined} iconClass={isResearchRatifying ? 'text-amber-300' : kontrakIsActive ? 'text-root-accent' : undefined} labelClass={isResearchRatifying ? 'text-amber-300' : kontrakIsActive ? 'text-root-accent' : undefined} />
        </div>
        <ActionButton
          icon={Sword}
          label={t('detail_negara_ai.actions.sendTroops')}
          onClick={() => {
            if (stationedPeacekeeper) {
              openActionModal(setIsWithdrawPeacekeeperModalOpen);
              return;
            }
            openActionModal(setIsKirimPasukanModalOpen);
          }}
          disabled={!stationedPeacekeeper && !aliansiIsActive}
          className={stationedPeacekeeper
            ? 'bg-sky-500/10 border-2 !border-sky-300 shadow-[0_0_18px_rgba(56,189,248,0.2)]'
            : undefined}
          iconClass={stationedPeacekeeper ? 'text-sky-300' : undefined}
          labelClass={stationedPeacekeeper ? 'text-sky-200' : undefined}
        />
        <ActionButton icon={Phone} label={t('detail_negara_ai.actions.callAlly')} onClick={() => { openActionModal(setIsPanggilSekutuModalOpen); }} disabled={!aliansiIsActive} />
        <ActionButton
          icon={Ban}
          label={isSanctionActive ? t('detail_negara_ai.actions.removeSanction') : t('detail_negara_ai.actions.imposeSanction')}
          onClick={() => {
            if (isSanctionActive) {
              const previousCount = removeEconomicSanctions(countryName);
              if (setPlayerCountryDetail) {
                setPlayerCountryDetail((previous: Record<string, unknown> | null) => {
                  if (!previous) return previous;
                  const sanctions = previous.economicSanctions &&
                    typeof previous.economicSanctions === 'object' &&
                    !Array.isArray(previous.economicSanctions)
                    ? previous.economicSanctions as Record<string, number>
                    : {};
                  const remainingSanctions = Object.fromEntries(
                    Object.entries(sanctions).filter(
                      ([name]) => name.trim().toLowerCase() !== countryName.trim().toLowerCase()
                    )
                  );
                  return withDiplomacyNotification({ ...previous, economicSanctions: remainingSanctions }, {
                    titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.sanctionsRemovedTitle',
                    senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                    messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.sanctionsRemovedMessage',
                    messageParams: { country: countryName },
                  });
                });
              }
              console.log(`Sanksi ekonomi terhadap ${countryName} dicabut. ${previousCount} sanksi dihapus; netto kas kembali tanpa pengurangan sanksi.`);
              return;
            }
            openActionModal(setIsBerikanSanksiModalOpen);
          }}
          className={isSanctionActive ? modernGreenBorderClass : undefined}
          iconClass={isSanctionActive ? 'text-root-accent' : undefined}
          labelClass={isSanctionActive ? 'text-root-accent' : undefined}
        />
      </div>}

      <DestroyEmbassyModal
        isOpen={isDestroyModalOpen && !isAnnexedTerritory}
        countryName={countryName}
        onClose={() => setIsDestroyModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          const relationCountry = playerCountryName;
          const relationBeforeDestruction = getRelationValue(
            relationCountry,
            countryName,
            currentDate || undefined
          );
          const relationPenalty = 10 + Math.floor(Math.random() * 11);
          setRelationModifier(relationCountry, countryName, -relationPenalty);
          const relationAfterDestruction = getRelationValue(
            relationCountry,
            countryName,
            currentDate || undefined
          );
          const actualRelationLoss = relationBeforeDestruction - relationAfterDestruction;
          window.dispatchEvent(new CustomEvent('country_relations_updated'));
          setEmbassyActive(false);
          setTradeActive(false);
          setPaktaActive(false);
          setAliansiActive(false);
          setKontrakActive(false);
          removeEconomicSanctions(countryName);
          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: Record<string, unknown> | null) => {
              if (!prev) return prev;
              const existingEmbassies = Array.isArray(prev.embassies) ? prev.embassies : [];
              const existingRemovedEmbassies = Array.isArray(prev.removedEmbassies) ? prev.removedEmbassies : [];
              const existingRemovedTrade = Array.isArray(prev.removedTradePartners) ? prev.removedTradePartners : [];
              const existingAddedTrade = Array.isArray(prev.addedTradePartners) ? prev.addedTradePartners : [];
              const existingConstructions = Array.isArray(prev.ongoingEmbassyConstructions) ? prev.ongoingEmbassyConstructions : [];
              const existingPactRatifications = Array.isArray(prev.ongoingNonAggressionPactRatifications) ? prev.ongoingNonAggressionPactRatifications : [];
              const existingDiplomacyRatifications = Array.isArray(prev.ongoingDiplomacyRatifications) ? prev.ongoingDiplomacyRatifications : [];
              const existingPacts = Array.isArray(prev.nonAggressionPacts) ? prev.nonAggressionPacts : [];
              const existingPactHistory = Array.isArray(prev.nonAggressionPactHistory) ? prev.nonAggressionPactHistory : [];
              const existingAlliances = Array.isArray(prev.defenseAlliances) ? prev.defenseAlliances : [];
              const existingResearchContracts = Array.isArray(prev.researchContracts) ? prev.researchContracts : [];
              const sanctions = prev.economicSanctions && typeof prev.economicSanctions === 'object' && !Array.isArray(prev.economicSanctions)
                ? prev.economicSanctions as Record<string, number>
                : {};

              return withDiplomacyNotification({
                ...prev,
                embassies: existingEmbassies.filter(
                  (embassy: any) => normalizeDiplomaticPartner(typeof embassy === 'string' ? embassy : embassy?.mitra || embassy?.nama_negara) !== normCountryName
                ),
                ongoingEmbassyConstructions: existingConstructions.filter(
                  (construction: any) => normalizeDiplomaticPartner(construction.targetCountry) !== normCountryName
                ),
                ongoingNonAggressionPactRatifications: existingPactRatifications.filter(
                  (pact: any) => normalizeDiplomaticPartner(pact.targetCountry) !== normCountryName
                ),
                ongoingDiplomacyRatifications: existingDiplomacyRatifications.filter(
                  (ratification: any) => normalizeDiplomaticPartner(ratification.targetCountry) !== normCountryName
                ),
                nonAggressionPacts: existingPacts.filter(
                  (pact: unknown) => normalizeDiplomaticPartner(pact) !== normCountryName
                ),
                nonAggressionPactHistory: existingPactHistory.map((period: NonAggressionPactPeriod) =>
                  normalizeDiplomaticPartner(period.partner) === normCountryName && !period.endDate
                    ? { ...period, endDate: getCurrentDateString() }
                    : period
                ),
                defenseAlliances: existingAlliances.filter(
                  (partner: unknown) => normalizeDiplomaticPartner(partner) !== normCountryName
                ),
                researchContracts: existingResearchContracts.filter(
                  (partner: unknown) => normalizeDiplomaticPartner(partner) !== normCountryName
                ),
                addedTradePartners: existingAddedTrade.filter(
                  (partner: unknown) => normalizeDiplomaticPartner(partner) !== normCountryName
                ),
                removedEmbassies: Array.from(new Set([...existingRemovedEmbassies, countryName])),
                removedTradePartners: Array.from(new Set([...existingRemovedTrade, countryName])),
                economicSanctions: Object.fromEntries(
                  Object.entries(sanctions).filter(([partner]) => normalizeDiplomaticPartner(partner) !== normCountryName)
                ),
              }, {
                titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.embassyDestroyedTitle',
                senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.embassyDestroyedMessage',
                messageParams: {
                  country: countryName,
                  relationLoss: actualRelationLoss,
                  relationPenalty,
                },
              });
            });
          }
          window.dispatchEvent(new CustomEvent('neosantara_cancel_diplomacy_path', {
            detail: { targetCountry: countryName }
          }));
          window.dispatchEvent(new CustomEvent('neosantara_cancel_non_aggression_pact_path', {
            detail: { targetCountry: countryName }
          }));
          console.log(`Kedutaan di ${countryName} dihancurkan.`);
        }}
      />

      <BuildEmbassyModal
        isOpen={isBuildEmbassyModalOpen && !isAnnexedTerritory}
        countryName={countryName}
        continent={continentLabel}
        currentBudget={playerBudget}
        cost={embassyCost}
        buildTimeDays={embassyBuildTimeDays}
        countryDetail={playerCountryDetail}
        onClose={() => setIsBuildEmbassyModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          if (!isEmbassyBuildRelationAllowed(embassyBuildInitiator, embassyRelation)) {
            setIsEmbassyRelationRequirementModalOpen(true);
            return;
          }
          if (estimatedEmbassyBuildTimeDays === null) {
            console.error('[Embassy] Unable to estimate construction duration', {
              originCountry: playerCountryName,
              targetCountry: countryName,
              fallbackDays: MIN_EMBASSY_CONSTRUCTION_DAYS,
            });
          }
          const effectiveDays = getEffectiveEmbassyBuildTime(embassyBuildTimeDays, playerCountryDetail);
          // Hitung Tanggal Selesai
          const baseDate = currentDate ? new Date(currentDate) : new Date();
          const endDateObj = new Date(baseDate);
          endDateObj.setDate(endDateObj.getDate() + effectiveDays);

          const endYear = endDateObj.getFullYear();
          const endMonth = String(endDateObj.getMonth() + 1).padStart(2, '0');
          const endDay = String(endDateObj.getDate()).padStart(2, '0');
          const endDateStr = `${endYear}-${endMonth}-${endDay}`;

          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: any) => {
              const existingConstructions = Array.isArray(prev?.ongoingEmbassyConstructions) ? prev.ongoingEmbassyConstructions : [];
              const normTarget = String(countryName || '').toLowerCase().trim();

              return withDiplomacyNotification({
                ...prev,
                ongoingEmbassyConstructions: [
                  ...existingConstructions.filter(
                    (c: any) => String(c.targetCountry || '').toLowerCase().trim() !== normTarget
                  ),
                  {
                    id: Date.now(),
                    targetCountry: countryName,
                    startDate: baseDate.toISOString(),
                    endDate: endDateStr,
                    durationDays: effectiveDays,
                    continent: continentLabel
                  }
                ]
              }, {
                titleKey: 'side_inbox.dynamicNotifications.embassyConstruction.title',
                titleParams: { target: countryName },
                senderKey: 'side_inbox.dynamicNotifications.embassyConstruction.sender',
                senderParams: { country: playerCountryName },
                messageKey: 'side_inbox.dynamicNotifications.embassyConstruction.message',
                messageParams: { target: countryName, date: endDateStr },
              }, 0);
            });
          }

          if (adjustNetBalance) {
            adjustNetBalance(-embassyCost);
          }
          console.log(`Konstruksi Kedutaan di ${countryName} dimulai. Estimasi selesai: ${endDateStr}`);
        }}
      />

      <EmbassyRelationRequirementModal
        isOpen={isEmbassyRelationRequirementModalOpen}
        countryName={countryName}
        currentRelation={embassyRelation}
        minimumRelation={minimumEmbassyRelation}
        onClose={() => setIsEmbassyRelationRequirementModalOpen(false)}
      />

      <DestroyTradeModal
        isOpen={isDestroyTradeModalOpen}
        countryName={countryName}
        onClose={() => setIsDestroyTradeModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setTradeActive(false);
          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: any) => {
              if (!prev) return prev;
              const normalizePartner = (name: unknown) => String(name || '').toLowerCase().trim();
              const existingRemovedTrade = Array.isArray(prev.removedTradePartners) ? prev.removedTradePartners : [];
              const existingAddedTrade = Array.isArray(prev.addedTradePartners) ? prev.addedTradePartners : [];
              return withDiplomacyNotification({
                ...prev,
                addedTradePartners: existingAddedTrade.filter(
                  (partner: string) => normalizePartner(partner) !== normalizePartner(countryName)
                ),
                removedTradePartners: Array.from(new Set([
                  ...existingRemovedTrade.filter(
                    (partner: string) => normalizePartner(partner) !== normalizePartner(countryName)
                  ),
                  countryName
                ])),
              }, {
                titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.tradeAgreementEndedTitle',
                senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.tradeAgreementEndedMessage',
                messageParams: { country: countryName },
              });
            });
          }
          console.log(`Perjanjian dagang dengan ${countryName} diputus.`);
        }}
      />


      <BuildTradeModal
        isOpen={isBuildTradeModalOpen}
        countryName={countryName}
        chancePercent={tradeAcceptanceChance}
        travelFuelStatus={travelFuelStatus}
        onClose={() => setIsBuildTradeModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          if (Math.random() * 100 >= tradeAcceptanceChance) {
            if (setPlayerCountryDetail) {
              setPlayerCountryDetail((prev: any) => {
                if (!prev) return prev;
                const existingNotifications = Array.isArray(prev.pending_notifications)
                  ? prev.pending_notifications
                  : [];
                return {
                  ...prev,
                  pending_notifications: [{
                    id: `trade-offer-rejected-${Date.now()}`,
                    title: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.tradeOfferRejectedTitle'),
                    titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.tradeOfferRejectedTitle',
                    sender: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.rejectedOfferSender', { country: countryName }),
                    senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.rejectedOfferSender',
                    senderParams: { country: countryName },
                    message: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.tradeOfferRejectedMessage', {
                      country: countryName,
                      chance: Math.round(tradeAcceptanceChance),
                    }),
                    messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.tradeOfferRejectedMessage',
                    messageParams: { country: countryName, chance: Math.round(tradeAcceptanceChance) },
                    timestamp: getCurrentDateString(),
                    type: 'peringkat',
                    value: Math.round(tradeAcceptanceChance),
                    isRead: false,
                  }, ...existingNotifications],
                };
              });
            }
            return;
          }

          setTradeActive(false);
          if (startDiplomacyRatification('trade-agreement')) {
            console.log(`Ratifikasi perjanjian dagang dengan ${countryName} dimulai.`);
          }
        }}
      />

      <PaktaNonAgresiModal
        isOpen={isPaktaModalOpen}
        countryName={countryName}
        chancePercent={nonAggressionPactAcceptanceChance}
        travelFuelStatus={travelFuelStatus}
        onClose={() => setIsPaktaModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          if (Math.random() * 100 >= nonAggressionPactAcceptanceChance) {
            if (setPlayerCountryDetail) {
              setPlayerCountryDetail((prev: Record<string, unknown> | null) => {
                if (!prev) return prev;
                const existingNotifications = Array.isArray(prev.pending_notifications)
                  ? prev.pending_notifications
                  : [];
                return {
                  ...prev,
                  pending_notifications: [{
                    id: `non-aggression-pact-rejected-${Date.now()}`,
                    title: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.nonAggressionOfferRejectedTitle'),
                    titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionOfferRejectedTitle',
                    sender: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.sender', {
                      country: countryName,
                    }),
                    senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                    senderParams: { country: countryName },
                    message: getDefaultInboxText('side_inbox.dynamicNotifications.diplomacyActions.nonAggressionOfferRejectedMessage', {
                      country: countryName,
                      chance: Math.round(nonAggressionPactAcceptanceChance),
                    }),
                    messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionOfferRejectedMessage',
                    messageParams: { country: countryName, chance: Math.round(nonAggressionPactAcceptanceChance) },
                    timestamp: getCurrentDateString(),
                    type: 'peringkat',
                    value: Math.round(nonAggressionPactAcceptanceChance),
                    isRead: false,
                  }, ...existingNotifications],
                };
              });
            }
            return;
          }

          const arrival = getDiplomacyTravelArrival('non-aggression-pact');
          if (!arrival) return;
          const pathId = consumeDiplomacyTravelFuel('non-aggression-pact');
          if (!pathId) return;
          setPlayerCountryDetail?.((prev: Record<string, unknown> | null) => {
            if (!prev) return prev;
            const ongoing = Array.isArray(prev.ongoingNonAggressionPactRatifications) ? prev.ongoingNonAggressionPactRatifications : [];
            return withDiplomacyNotification({ ...prev, ongoingNonAggressionPactRatifications: [...ongoing.filter((p: any) => String(p.targetCountry || '').toLowerCase().trim() !== normCountryName), { id: `pact-${Date.now()}`, targetCountry: countryName, startDate: getCurrentDateString(), endDate: arrival.date, durationDays: arrival.days }] }, {
              titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionRatificationStartedTitle',
              senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
              messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionRatificationStartedMessage',
              messageParams: { country: countryName, arrivalDate: arrival.date },
            });
          });
          startDiplomacyPath('non-aggression-pact', pathId);
          console.log(`Ratifikasi Pakta Non-Agresi dengan ${countryName} dimulai. Estimasi tiba: ${arrival.date} (${arrival.days} hari).`);
        }}
      />

      <DestroyPaktaModal
        isOpen={isDestroyPaktaOpen}
        countryName={countryName}
        onClose={() => setIsDestroyPaktaOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setPaktaActive(false);
          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: Record<string, unknown> | null) => {
              const existingPacts = Array.isArray(prev?.nonAggressionPacts)
                ? prev.nonAggressionPacts.filter((pact): pact is string => typeof pact === 'string')
                : [];
              const history = Array.isArray(prev?.nonAggressionPactHistory)
                ? prev.nonAggressionPactHistory as NonAggressionPactPeriod[]
                : [];
              return withDiplomacyNotification({
                ...(prev || {}),
                nonAggressionPacts: existingPacts.filter(pact => pact.toLowerCase().trim() !== normCountryName),
                nonAggressionPactHistory: history.map(period =>
                  period.partner.toLowerCase().trim() === normCountryName && !period.endDate
                    ? { ...period, endDate: getCurrentDateString() }
                    : period
                ),
              }, {
                titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionPactEndedTitle',
                senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.nonAggressionPactEndedMessage',
                messageParams: { country: countryName },
              });
            });
          }
          console.log(`Pakta Non-Agresi dengan ${countryName} diputus.`);
        }}
      />

      <AliansiPertahananModal
        isOpen={isAliansiModalOpen}
        countryName={countryName}
        travelFuelStatus={travelFuelStatus}
        onClose={() => setIsAliansiModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setAliansiActive(false);
          if (startDiplomacyRatification('defense-alliance')) {
            console.log(`Ratifikasi aliansi pertahanan dengan ${countryName} dimulai.`);
          }
        }}
      />

      <DestroyAliansiModal
        isOpen={isDestroyAliansiOpen}
        countryName={countryName}
        onClose={() => setIsDestroyAliansiOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setAliansiActive(false);
          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: any) => withDiplomacyNotification({
              ...prev,
              defenseAlliances: (prev?.defenseAlliances || []).filter((c: string) => String(c).toLowerCase().trim() !== normCountryName)
            }, {
              titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.defenseAllianceEndedTitle',
              senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
              messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.defenseAllianceEndedMessage',
              messageParams: { country: countryName },
            }));
          }
          console.log(`Aliansi Pertahanan dengan ${countryName} diputus.`);
        }}
      />

      <KontrakPenelitianModal
        isOpen={isKontrakModalOpen}
        countryName={countryName}
        travelFuelStatus={travelFuelStatus}
        onClose={() => setIsKontrakModalOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setKontrakActive(false);
          if (startDiplomacyRatification('research-contract')) {
            console.log(`Ratifikasi kontrak penelitian dengan ${countryName} dimulai.`);
          }
        }}
      />

      <DestroyKontrakModal
        isOpen={isDestroyKontrakOpen}
        countryName={countryName}
        onClose={() => setIsDestroyKontrakOpen(false)}
        onConfirm={() => {
          if (blockDiplomaticAction()) return;
          setKontrakActive(false);
          if (setPlayerCountryDetail) {
            setPlayerCountryDetail((prev: any) => withDiplomacyNotification({
              ...prev,
              researchContracts: (prev?.researchContracts || []).filter((c: string) => String(c).toLowerCase().trim() !== normCountryName)
            }, {
              titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.researchContractEndedTitle',
              senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
              messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.researchContractEndedMessage',
              messageParams: { country: countryName },
            }));
          }
          console.log(`Kontrak Penelitian dengan ${countryName} diputus.`);
        }}
      />

      <KirimPasukanModal
        isOpen={isKirimPasukanModalOpen}
        countryName={countryName}
        playerCountryDetail={playerCountryDetail}
        targetCountryDetail={provinceData}
        onClose={() => setIsKirimPasukanModalOpen(false)}
        onConfirm={(deploymentConfig, fuelCost) => {
          if (blockDiplomaticAction()) return false;
          const arrival = getDiplomacyTravelArrival('serang-negara');
          if (!arrival) return false;
          if (!setPlayerCountryDetail || !playerCountryDetail || !getTravelFuelStatus(playerCountryDetail, fuelCost).ok) {
            console.error('Pengiriman pasukan perdamaian dibatalkan karena bahan bakar tidak mencukupi atau data negara tidak tersedia.');
            return false;
          }
          const fuelTripId = `peacekeeper-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
          const fuelUpdatedDetail = consumeTravelFuel(playerCountryDetail, fuelCost, {
            id: fuelTripId,
            date: getCurrentDateString(),
            targetCountry: countryName,
            travelType: 'military-attack',
            amount: fuelCost,
          });
          if (fuelUpdatedDetail === playerCountryDetail) {
            console.error('Pengiriman pasukan perdamaian dibatalkan karena konsumsi bahan bakar gagal.');
            return false;
          }
          const playerName = String(
            playerCountryDetail?.country ||
            playerCountryDetail?.nama_negara ||
            playerCountryDetail?.name_id ||
            playerCountryDetail?.name_en ||
            ''
          );

          // Potong armada user yang dikerahkan sebagai penjaga perdamaian
          const { updatedDetail, losses } = applyWarLossesToUserArmada(
            fuelUpdatedDetail,
            1,
            false,
            deploymentConfig
          );
          if (losses.length === 0) {
            console.error('Pengiriman pasukan perdamaian dibatalkan karena tidak ada unit yang dapat dikerahkan.');
            return false;
          }
          const deployedUnitQuantities = Object.fromEntries(
            losses.map(({ unitKey, quantity }) => [unitKey, quantity])
          );
          const titleKey = 'side_inbox.dynamicNotifications.peacekeeperDeparture.title';
          const senderKey = 'side_inbox.dynamicNotifications.peacekeeperDeparture.sender';
          const messageKey = 'side_inbox.dynamicNotifications.peacekeeperDeparture.message';
          const titleParams = { target: countryName };
          const messageParams = {
            target: countryName,
            arrivalDate: arrival.date,
            arrivalDays: arrival.days,
          };
          setPlayerCountryDetail(withDiplomacyNotification(
            updatedDetail,
            {
              titleKey,
              titleParams,
              senderKey,
              senderParams: {},
              messageKey,
              messageParams,
            },
            0,
            arrival,
          ));

          // Hitung kekuatan pasukan yang dikerahkan
          let peacekeeperPower = 0;
          for (const [unitKey, pct] of Object.entries(deploymentConfig)) {
            if (pct > 0) {
              peacekeeperPower += Math.round(pct * 15);
            }
          }
          if (peacekeeperPower === 0) peacekeeperPower = 100;

          // Dispatch event animasi konvoi penjaga perdamaian (warna biru muda PBB)
          if (typeof window !== 'undefined') {
            const peacekeeperDeploymentId = `pk-transit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            registerPeacekeeperInTransit({
              id: peacekeeperDeploymentId,
              allyCountry: countryName,
              deployedUnitQuantities,
            });
            window.dispatchEvent(
              new CustomEvent('start_war_animation', {
                detail: {
                  attacker: playerName,
                  target: countryName,
                  isMilitaryAid: true,
                  isPeacekeeperDeploy: true,
                  playerPower: peacekeeperPower,
                  targetPower: 0,
                  travelDurationDays: arrival.days,
                  deployedUnitsConfig: deploymentConfig,
                  deployedUnitQuantities,
                  peacekeeperDeploymentId,
                  allyCountry: countryName,
                  allyIso: undefined,
                  attackerCountryDetail: playerCountryDetail,
                  troopsCommitted: true,
                },
              })
            );
          }
          console.log(`Perintah kirim pasukan penjaga perdamaian ke ${countryName} dikonfirmasi.`, deploymentConfig);
          return true;
        }}
      />

      <TarikPasukanModal
        isOpen={isWithdrawPeacekeeperModalOpen}
        countryName={countryName}
        onClose={() => setIsWithdrawPeacekeeperModalOpen(false)}
        confirmDisabled={
          !setPlayerCountryDetail ||
          !stationedPeacekeeper ||
          Object.keys(getStationedPeacekeeperUnitQuantities(stationedPeacekeeper)).length === 0
        }
        onConfirm={() => {
          if (!stationedPeacekeeper || !setPlayerCountryDetail) return;
          setPlayerCountryDetail((previous: Record<string, unknown> | null) =>
            restoreStationedPeacekeeperUnits(previous, stationedPeacekeeper)
          );
          removeStationedPeacekeeper(stationedPeacekeeper.allyCountry);
        }}
      />

      <PanggilSekutuModal
        isOpen={isPanggilSekutuModalOpen}
        countryName={countryName}
        onClose={() => setIsPanggilSekutuModalOpen(false)}
        onConfirm={() => {
          setPlayerCountryDetail?.((prev: Record<string, any> | null) => prev ? withDiplomacyNotification(prev, {
            titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.allyCalledTitle',
            senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
            messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.allyCalledMessage',
            messageParams: { country: countryName },
          }) : prev);
          console.log(`Sekutu dipanggil terkait ${countryName}.`);
        }}
      />

      {(() => {
        const sanctionPercent = calculateSanctionReductionPercent(playerCountryDetail);
        return (
          <BerikanSanksiModal
            isOpen={isBerikanSanksiModalOpen}
            countryName={countryName}
            currentNetBalance={targetNetBalanceValue}
            reductionPercent={sanctionPercent}
            onClose={() => setIsBerikanSanksiModalOpen(false)}
            onConfirm={() => {
              const relationPenalty = Math.floor(Math.random() * 16) + 15;
              const sanctionCount = addEconomicSanction(countryName);
              const player = playerCountryName;
              const relationSanctionTotal = addRelationSanctionModifier(player, countryName, -relationPenalty);
              window.dispatchEvent(new CustomEvent('country_relations_updated'));
              if (setPlayerCountryDetail) {
                setPlayerCountryDetail((previous: Record<string, unknown> | null) => {
                  if (!previous) return previous;
                  const savedSanctions = previous.economicSanctions &&
                    typeof previous.economicSanctions === 'object' &&
                    !Array.isArray(previous.economicSanctions)
                    ? previous.economicSanctions as Record<string, number>
                    : {};
                  const savedRelationSanctions = previous.relationSanctionModifiers &&
                    typeof previous.relationSanctionModifiers === 'object' &&
                    !Array.isArray(previous.relationSanctionModifiers)
                    ? previous.relationSanctionModifiers as Record<string, number>
                    : {};
                  return withDiplomacyNotification({
                    ...previous,
                    economicSanctions: { ...savedSanctions, [countryName]: sanctionCount },
                    relationSanctionModifiers: { ...savedRelationSanctions, [countryName]: relationSanctionTotal },
                  }, {
                    titleKey: 'side_inbox.dynamicNotifications.diplomacyActions.sanctionsAppliedTitle',
                    senderKey: 'side_inbox.dynamicNotifications.diplomacyActions.sender',
                    messageKey: 'side_inbox.dynamicNotifications.diplomacyActions.sanctionsAppliedMessage',
                    messageParams: { country: countryName, relationPenalty },
                  });
                });
              }
              console.log(`Sanksi terhadap ${countryName} diterapkan: hubungan -${relationPenalty}, netto kas -${sanctionPercent}% (sanksi ke-${sanctionCount}).`);
            }}
          />
        );
      })()}

    </div>
  );
}