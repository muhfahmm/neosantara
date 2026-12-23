'use client';
import { gameStateStorage, purgeMigratedLocalStorage } from '@/app/logic/gameStateStorage';

import { getRelationColor } from '@/app/logic/relationTiers';
import React, { memo, startTransition, useCallback, useMemo, useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Pause, Palmtree, Play, Shield } from 'lucide-react';
import Link from 'next/link';
import { COUNTRIES_DATA, CAPITALS_DATA } from './map-data';
import { majorCities as MAJOR_CITIES_DATA, countryPaths } from './mapDataAssets';
import { TERRITORY_OVERRIDES } from './territoryOverrides';
import { getMapDisplaySettings, type MapDisplaySettings } from '../paused_menu/4_settings/mapSettingsLogic';
import { restartGame } from '../paused_menu/3_restart_game/restartGameLogic';
import { SaveGameModal } from '../paused_menu/1_savegame/SaveGameModal';
import { SaveAuthRequiredModal } from '../paused_menu/1_savegame/SaveAuthRequiredModal';
import { checkIsUserAuthenticated, isAuthRequiredError } from '@/lib/firebaseClient';
import { localizeApiError } from '@/lib/apiErrors';
import { fetchGameSaves, saveGameToDatabase, type GameSaveRecord } from '../paused_menu/1_savegame/saveGameLogic';
import { mergeClaimedTerritories } from './world-map-geometry';
import {
    ensureSharedMapEngineInitialized,
    loadMapEngineWasm,
    loadWorldGeojson,
    mountSharedMapCanvas,
    parkSharedMapCanvas,
    resetSharedMapFeatureColors,
} from './mapLoader';
import { initializeSimulationClock, SimulationTimeManager, createSimulationCalendar } from '../time_controllers';
import dynamic from 'next/dynamic';
import useKeyboardShortcuts from '../paused_menu/5_keyword';
import { subMenuItems } from '../navigasi_menu/navigationData';
import ModalsManager from '../navigasi_menu/2_navigasi_bawah/ModalsManager';
import { useLanguage } from '../paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';
import {
    canAcceptTradeDeal,
    getTradeRejectionDescription,
} from '../menus/inbox/logic/3_notifikasi_perdagangan/tradeValidationLogic';
import {
    calculateTradeAccess,
    getAverageNationalization,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/1_perdagangan/umum/tradeAccessLogic';
import {
    advanceTradePriceHistoriesForSimulationDay,
    createDailyMarketPriceFactors,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/1_perdagangan/umum/priceHistoryLogic';
import {
    buildEmbargoEvent,
    buildWarEvent,
    COMMODITY_CLASS,
    registerMarketEvent,
    type MarketEvent,
    type MarketProducer,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/1_perdagangan/umum/marketEventsLogic';
import {
    calculateGlobalProduction,
    recordTrade,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/1_perdagangan/umum/tradeVolumeLedger';

const GameMenuModal = dynamic(() => import('../paused_menu/GameMenuModal').then(m => m.GameMenuModal), { ssr: false });
const TopNav = dynamic(() => import('../navigasi_menu/1_navigasi_atas/TopNav'), { ssr: false });
const ConfirmRestartModal = dynamic(() => import('../paused_menu/3_restart_game/ConfirmRestartModal').then(m => m.ConfirmRestartModal), { ssr: false });
const ModalsPeringatanPeringkat = dynamic(() => import('./menu_notifikasi/notifikasi_peringatan/modalsPeringatanPeringkat').then(m => m.ModalsPeringatanPeringkat), { ssr: false });
const ModalsKudeta = dynamic(() => import('./menu_notifikasi/notifikasi_peringatan/modalsKudeta'), { ssr: false });
type KudetaType = import('./menu_notifikasi/notifikasi_peringatan/modalsKudeta').KudetaType;
const ModalsAnnexedGameOver = dynamic(() => import('./menu_notifikasi/notifikasi_peringatan/modalsAnnexedGameOver'), { ssr: false });
const DiplomacyTracking = dynamic(() => import('../menus/tracking-modals/tracking'), { ssr: false });
const ResultModal = dynamic(() => import('./warResultModal'), { ssr: false });
const TradeRejectionModal = dynamic(() => import('../menus/inbox/logic/3_notifikasi_perdagangan/tradeRejectionModal'), { ssr: false });
const ClosedTradeRejectionModal = dynamic(() => import('../menus/inbox/logic/3_notifikasi_perdagangan/ClosedTradeRejectionModal'), { ssr: false });

const RequireEmbassyModal = dynamic(() => import('./RequireEmbassyModal').then(m => m.RequireEmbassyModal), { ssr: false });
import { Navbar } from '../navbar/Navbar';
const BottomNav = dynamic(() => import('../navigasi_menu/2_navigasi_bawah/BottomNav'), { ssr: false });
import { calculateDailyPopulationChange, updateDailyPopulation } from '@/app/logic/populations_logic/population_logic';
import { normalizeCountryFinancialState, roundNeo } from '@/app/logic/economic_logic/neoCurrency';
import { logger } from '../../../lib/logger';
const CountryDetailModal = dynamic(() => import('../detail_negara/detail_negara').then(m => m.CountryDetailModal), { ssr: false });
const NegaraUserModal = dynamic(() => import('./negara_user'), { ssr: false });
const WarMap = dynamic(() => import('../path_logic/path-war'), { ssr: false });
const StationedPeacekeepersOverlay = dynamic(() => import('../path_logic/peacekeeper/StationedPeacekeepersOverlay'), { ssr: false });
import {
    addStationedPeacekeeper,
    getStationedPeacekeeperPower,
    getStationedPeacekeeper,
    removeStationedPeacekeeper,
    restoreStationedPeacekeeperUnits,
    loadStationedPeacekeepers,
    saveStationedPeacekeepers,
    loadRawPeacekeepersInTransit,
    saveRawPeacekeepersInTransit,
} from '../path_logic/peacekeeper/peacekeeperLogic';
const DialogTerbukaMenu = dynamic(() => import('../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/2_dialog_terbuka/DialogTerbukaMenu'), { ssr: false });
import { buildCapitalPoint, getCapitalCoord } from '../path_logic/path-war';
import {
    doesRouteArriveBefore,
    estimateTravelTime,
    getSimulationDayPosition,
    MAX_TRAVEL_DAYS,
} from '../path_logic/time_logic';
import {
    applyWarLossesToUserArmada,
    restoreCommittedArmyDeployment,
} from '../detail_negara/3_operasi_militer/1_serang_negara/war_algoritm/battleEngine';
import {
    lootUserProductionInventory,
    resolvePlayerLootOperation,
} from '../detail_negara/3_operasi_militer/1_serang_negara/penjarahan/penjarahanLogic';
import { mergeAnnexedForces, resolveCountryPoolOwner } from '../detail_negara/3_operasi_militer/1_serang_negara/war_algoritm/annexedForcePool';
import { getArmadaPowerSummary, getArmadaUnitBreakdown } from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/armadaLogic';
import {
    COVERT_OPS_EFFECT_CONFIG,
    addEspionageEffect,
    applySabotageLosses,
    getElapsedGameDays,
    parseActiveEspionageEffects,
    rollEspionageDuration,
    updateArmadaEquipmentCounts,
} from '../detail_negara/3_operasi_militer/covertEffectsLogic';
import { convertBarakToSoldiers } from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/4_armada/logic/1_barak_logic';
import { fetchBuildingMetadata } from '@/lib/buildingMetadata';
import { NEOSANTARA_ALL_BUILDING_KEYS } from '@/lib/buildingRegistryKeys';
import { fetchAllCountriesData } from '@/lib/allCountriesCache';
import { fetchClientJson, parseJsonInWorker } from '@/lib/clientJsonCache';
import {
    hasActiveNationalization,
    syncNationalizationDiplomacyRelations,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/7_sistem_ekonomi/logic/nationalizationLogic';
import { calculateDailyMaterialProduction } from '../navigasi_menu/2_navigasi_bawah/5_pembangunan/build_logic/build_logic';
import { getDaysElapsed } from '@/app/logic/production_logic';
import {
    calculatePlayerDailyMaterialsInRust,
    flushNpcCountrySimulation,
    getNpcCountrySimulationReadOnly,
    getNpcCountrySimulationSnapshot,
    restoreNpcCountrySimulationState,
    applyNpcCountrySimulationState,
    useNpcCountrySimulation,
    clearActiveNpcCountrySimulationState,
    updateNpcCountrySimulationState,
    NPC_COUNTRY_SIMULATION_UPDATED_EVENT,
    type CountryRecord,
} from '@/app/logic/npc_country_simulation/npcCountrySimulation';
import { setCurrentGameDateString } from '@/app/logic/gameSessionState';
import {
    captureGameSaveStorage,
    clearPendingGameSave,
    readPendingGameSave,
    stagePendingGameSave,
    saveActiveGameSessionSnapshot,
    readActiveGameSessionSnapshot,
    readSyncActiveGameSessionSnapshot,
    clearActiveGameSessionSnapshot,
} from '@/app/logic/pendingGameSave';
import { executeCoup } from '@/app/page/detail_negara/3_operasi_militer/5_lakukan_kudeta/logic/coupLogic';
import { TutorialOverlay } from '../tutorials_menu/TutorialOverlay';
import { TutorialWelcomeModal } from '../tutorials_menu/TutorialWelcomeModal';
import { getTutorialProgress, resetTutorial, setTutorialProgress, startTutorial } from '../tutorials_menu/tutorialProgress';
import { useViewportMode } from '@/app/hooks/useViewportMode';
import { isMobileDevice } from './rust_map_mobile';
import { attachMapGestureController, type MapCameraApi } from './mapGestureController';
import {
    calculateKepuasan,
    calculateKeterbukaanScore,
    calculateKesehatanScore,
    calculatePenegakanHukumScore,
    countLowSatisfactionSectors,
    createSatisfactionSectorBaseline,
    LOW_SECTOR_DECAY_INTERVAL_MONTHS,
    LOW_SECTOR_DECAY_MAX_POINTS_PER_INTERVAL,
    LOW_SECTOR_DECAY_POINTS_PER_SECTOR,
} from '@/app/logic/kepuasanCalculator';
import { calculatePresidentRating, getMonthsDifference } from '@/app/logic/peringkatCalculator';
import { calculateKesejahteraan, calculateKesejahteraanDecay } from '@/app/logic/kesejahteraanCalculator';
const TopLeftIcon = dynamic(() => import('../menus/inbox/inboxModals'), { ssr: false });
const TopRightGiftIcon = dynamic(() => import('../menus/reward/rewardModals'), { ssr: false });
const TopRightNewsIcon = dynamic(() => import('../menus/news/newsModals'), { ssr: false });
import {
    acknowledgeAiNews,
    clearPendingAiNews,
    clearStoredAiNews,
    takePendingAiNews,
    terbitkanBeritaAI,
    type AiNewsItem,
} from '@/app/logic/npc_ai_brain/core/aiNewsBridge';
const BottomLeftPenelitianIcon = dynamic(() => import('../menus/penelitian/penelitianModals'), { ssr: false });
const BottomLeftMissionIcon = dynamic(() => import('../menus/mission/missionModals'), { ssr: false });
const BottomLeftShopIcon = dynamic(() => import('../menus/shop/shopModals'), { ssr: false });
const LoadGameOfferModal = dynamic(() => import('../menus/shop/LoadGameOfferModal'), { ssr: false });
import { rollLoadGameOffer, type LoadGameOfferItem } from '../menus/shop/LoadGameOfferModal';
import { NotificationMessage, getKepuasanWarningMessage } from '../menus/inbox/logic/1_notifikasi_kepuasan_dan_peringkat/1_kepuasan/kepuasanLogic';
import { getInboxNotificationRedirectMenu } from '../menus/inbox/inboxNotificationNavigation';
import { getPlayerNuclearState } from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/5_icbm/playerNuclearState';
import {
    createInboxNotificationText,
    getDefaultInboxText,
    getInboxNotificationMessage,
    getInboxNotificationTitle,
} from '../menus/inbox/logic/notificationMessage';
import {
    createAllyDefenseArrivalNotification,
    createAllyDefenseDeployments,
    createAllyDefenseRequestNotification,
    getEligibleDefenseAllies,
    type AllyDefenseDeployment,
} from '../menus/inbox/logic/18_notifikasi_serangan_dan_minta_bantuan/allyDefenseRequestLogic';
import { isNonActionableUpdateNotification } from '../menus/inbox/logic/automaticChangeNotification';
import { generateReligionChangeNotification } from '../menus/inbox/logic/10_sosial_budaya/1_notifikasi_agama/religionChangeLogic';
import { generateIdeologyChangeNotification } from '../menus/inbox/logic/10_sosial_budaya/2_notifikasi_ideologi/ideologyChangeLogic';
import { isPendingSocialCulturalChange, type PendingSocialCulturalChange } from '../menus/inbox/logic/10_sosial_budaya/socialCulturalChangeLogic';
import { getPeringkatWarningMessage } from '../menus/inbox/logic/1_notifikasi_kepuasan_dan_peringkat/2_peringkat/peringkatLogic';
import { getKesejahteraanWarningMessage } from '../menus/inbox/logic/1_notifikasi_kepuasan_dan_peringkat/3_kesejahteraan/kesejahteraanLogic';
import { getTradeAgreementsForCountry } from '../../../../../json/9_database_mitra_perdagangan/tradeAgreementRegistry';
import { getEmbassiesForCountry } from '../../../../../json/6_database_kedutaan_besar/embassyRegistry';
import { getRelationValue, setNonAggressionPactHistory, setRelationModifier, setRelationSanctionModifiers, setRelationSourceModifier, setRelationSourceValue, setSimulationDate, exportRelationModifiersSnapshot, restoreRelationModifiersSnapshot } from '../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import type { NonAggressionPactPeriod } from '../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import { setEconomicSanctionCounts } from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/3_economicEmbargoLogic';
import { playerHasEmbassyWith, playerHasEmbassyOrTradePartners } from '../detail_negara/1_informasi_umum/1_kedutaan_besar/logic/kedutaanBesarLogic';
import { areSameWarCountry, getWarCountryIdentity } from '../detail_negara/3_operasi_militer/1_serang_negara/warCountryIdentity';
import { getActivePlayerAttack, setActivePlayerAttack } from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/1_serang_negara/modals_menu/playerAttackStatus';
import { generateAITradeBeliNotification } from '../menus/inbox/logic/3_notifikasi_perdagangan/2_beli/tradeBeliLogic';
import { generateAITradeJualNotification } from '../menus/inbox/logic/3_notifikasi_perdagangan/1_jual/tradeJualLogic';
import { generateTradeRelationOfferNotification } from '../menus/inbox/logic/3_notifikasi_perdagangan/3_hubungan_dagang/tradeRelationLogic';
import { generatePlayerSpionaseResultNotification, generateSpionaseNotification } from '../detail_negara/3_operasi_militer/2_spionase/logic/spionaseLogic';
import { collectSpionaseMilitaryIntel } from '../detail_negara/3_operasi_militer/2_spionase/logic/spionaseMiliterLogic';
import { collectSpionaseEconomicIntel } from '../detail_negara/3_operasi_militer/2_spionase/logic/spionaseEkonomiLogic';
import { generatePlayerSabotaseResultNotification, generateSabotaseNotification } from '../detail_negara/3_operasi_militer/3_sabotase/logic/sabotaseLogic';
import { normalizeSpionaseTargetId } from '../detail_negara/3_operasi_militer/2_spionase/spionaseTargetOptions';
import { normalizeSabotaseTargetId } from '../detail_negara/3_operasi_militer/3_sabotase/sabotaseTargetOptions';
import { applySabotaseMiliterToTarget } from '../detail_negara/3_operasi_militer/3_sabotase/logic/sabotaseMiliterLogic';
import { applySabotaseInfrastrukturToTarget, calculateSabotaseInfrastructureDamage } from '../detail_negara/3_operasi_militer/3_sabotase/logic/sabotaseInfrastrukturLogic';
import { applySabotaseProduksiPanganToTarget } from '../detail_negara/3_operasi_militer/3_sabotase/logic/sabotaseProduksiPanganLogic';
import { applySabotaseManufakturToTarget } from '../detail_negara/3_operasi_militer/3_sabotase/logic/sabotaseManufakturLogic';
import { createEmbassyOfferNotification } from '../menus/inbox/logic/4_notifikasi_kedubes/1_penawaran_kedutaan_besar';
import { executeAparatOperation } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/1_bubarkan_dengan_aparat/bubarkanAparatLogic';
import type { DetailOpsiBubarkan } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/1_bubarkan_dengan_aparat/opsiBubarkanMassaConfig';
import type { DemonstrasiNotification } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/demonstrasiEkonomiLogic';
const MenuBubarkanMassaModal = dynamic(() => import('../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/1_bubarkan_dengan_aparat/MenuBubarkanMassaModal'), { ssr: false });
const HasilBubarkanMassaModal = dynamic(() => import('../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/1_bubarkan_dengan_aparat/HasilBubarkanMassaModal'), { ssr: false });
import { startDialogTerbuka } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/2_dialog_terbuka/dialogTerbukaLogic';
import { executePenuhiTuntutan } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/3_penuhi_tuntutan/penuhiTuntutanLogic';
import { executeAbaikanDemo, calculateDailyIgnoredDemoPenalties } from '../menus/inbox/logic/7_notifikasi_ekonomi/demo_logic/4_abaikan_demo/abaikanDemoLogic';
import { generateBencanaAlamNotification } from '../menus/inbox/logic/6_notifikasi_bencana/1_bencana_alam/bencanaLogic';
import { isPremiumItemOwned } from '../menus/shop/premiumItemsStorage';
import { generateKeamananNotification } from '../menus/inbox/logic/14_notifikasi_keamanan/keamananLogic';
import {
    createAllyHelpRequest,
    expireAllyHelpRequest,
    BANTUAN_SEKUTU_CONFIG,
    BantuanSekutuNotification,
} from '../menus/inbox/logic/17_notifikasi_ai_meminta_bantuan_pertahanan_ke_user/bantuanPertahananLogic';
import {
    EPIDEMIC_BASE_CHANCE_PERCENT,
    generateWabahPenyakitNotification,
    canPandemicOccur,
    canEpidemicOccur,
    getDailyOutbreakChancePercent,
    getMonthlyOutbreakChancePercent,
    getPandemicBaseChancePercentByYear,
    handleMedicalAssistance,
    deactivateOutbreak,
    applyOutbreakPopulationLoss,
} from '../menus/inbox/logic/6_notifikasi_bencana/2_wabah_penyakit/wabahLogic';
import { getDaysDifference } from '../menus/inbox/logic/6_notifikasi_bencana/2_wabah_penyakit/outbreakManagement';
import {
    combineMilitaryAidWithDefender,
    shouldShowBattleAnalysis,
    type WarPartyIdentity,
} from '../path_logic/warAnalysisLogic';
import {
    cancelOrphanedRequestedAttackRequests,
    createRequestedAttackRequest,
    resolveAttackRequest,
    setRequestedAttackArrivalDate,
    setRequestedAttackInProgress,
    getRequestedAttackRequests,
    type RequestedAttackRecord,
} from '../detail_negara/3_operasi_militer/6_minta_serang_negara/requestedInvasionLogic';
import {
    generateDiserangNotification,
    getAttackChancePercentFromRelation,
} from '../menus/inbox/logic/2_notifikasi_pertahanan/3_diserang/diserangLogic';
import { generatePemberontakanNotification, calculateSeparatismeAnnualChancePercent } from '../menus/inbox/logic/2_notifikasi_pertahanan/4_pemberontakan/pemberontakanLogic';
import { applyDoktrinPertahananDiriBonus, applyWarCasualtyToPopulation } from '../bonus_logic';
import { generateICBMNotification, generateProgramNuklirSelesaiNotification, generateUjicobaNuklirAINotification } from '../menus/inbox/logic/2_notifikasi_pertahanan/5_icbm/icbmLogic';
import { isNegaraNuklirBawaan, getNegaraNuklirBaseIcbm } from '@/app/logic/npc_ai_brain/military/nuclearControllerAI';
import { getRealisticTargetLocationName } from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/5_icbm/modals_menu/5_ujicoba_icbm/ujicobaIcbmLogic';
import { generateListrikDefisitNotification } from '../menus/inbox/logic/8_kebutuhan_pokok_warga/1_kelistrikan/listrikDefisitLogic';
import { generateHunianDefisitNotification } from '../menus/inbox/logic/8_kebutuhan_pokok_warga/2_hunian/hunianDefisitLogic';
import { generatePanganDefisitNotification } from '../menus/inbox/logic/8_kebutuhan_pokok_warga/3_pangan/panganDefisitLogic';
import { generateTempatUmumDefisitNotification } from '../menus/inbox/logic/8_kebutuhan_pokok_warga/4_tempat_umum/tempatUmumDefisitLogic';
import { generateNonAggressionOfferNotification } from '../menus/inbox/logic/5_notifikasi_geopolitik/1_pakta_non_agresi/nonAggressionLogic';
import { generateDefenseAllianceOfferNotification } from '../menus/inbox/logic/5_notifikasi_geopolitik/2_aliansi_pertahanan/defenseAllianceLogic';
import { generateResearchContractOfferNotification } from '../menus/inbox/logic/5_notifikasi_geopolitik/3_kontrak_penelitian/researchContractLogic';
import {
    DIPLOMATIC_OFFER_CONFIG,
    getDiplomaticOfferResearchBonuses,
    getPlayerCountryIdentity,
    normalizeDiplomaticOfferState,
    recordEmbassyOfferRejection,
    rollDailyOffer,
    isDiplomaticInteractionBlocked,
    type DiplomaticOfferCandidate,
    type DiplomaticOfferKind,
    type DiplomaticOfferState,
    type EmbassyOfferCandidate,
    type PendingDiplomaticOffer,
} from './diplomaticOfferLogic';
import { generateHubunganPanasNotification } from '../menus/inbox/logic/5_notifikasi_geopolitik/4_hubungan_panas/hubunganPanasLogic';
import {
    evaluateAIResolusiPBBTrigger,
    evaluateAIInvasionResolutionTrigger,
    generateAIResolusiPBBNotification
} from '../menus/inbox/logic/5_notifikasi_geopolitik/5_pbb/1_resolusi/resolusiPBBLogic';
import { evaluateAIKeamananPBBTrigger } from '../menus/inbox/logic/5_notifikasi_geopolitik/5_pbb/2_keamanan/keamananPBBLogic';
import {
    clearActiveResolutionsForSession,
    loadActiveResolutions,
    saveActiveResolutions,
    tickPBBResolutions,
    spawnAIResolutionFromTrigger
} from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic';
import {
    clearActiveSecurityCouncilItems,
    loadActiveSecurityCouncilItems,
    tickPBBSecurityCouncil,
    spawnAISecurityCouncilFromTrigger,
} from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/keamananPBBUILogic';
import { initCountryIsoFromDatabase, getIsoForCountryName } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/pbbCountryIso';
import {
    getWHOPandemicRiskModifier,
    getWMODisasterRiskModifier,
    applyKementerianLingkunganHidupDisasterRiskReduction,
} from '../bonus_logic';
import {
    checkAndProcessOrgApplications,
    clearUnpersistedOrganizationMembershipState,
    getOrgApplicationType,
    getUserJoinedOrgSnapshot,
    restoreUserJoinedOrgs,
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/3_organisasi_internasional/orgMembershipLogic';
import { createPBBMembershipNotification } from '../menus/inbox/logic/16_notifikasi_organisasi_internasional/1_notifikasi_organisasi_pbb/organisasiPBBNotificationLogic';
import { createRegionalMembershipNotification } from '../menus/inbox/logic/16_notifikasi_organisasi_internasional/2_notifikasi_organisasi_regional/organisasiRegionalNotificationLogic';
import { fetchAllCountryProfilesFromDb } from '@/../../json/semua_fitur_negara/0_profiles';
import {
    expelCountryFromSecurityCouncil,
    getEligibleUNMemberCountries,
    loadSecurityCouncilElectionState,
    normalizeElectionState,
    SECURITY_COUNCIL_ELECTION_STATE_KEY,
    tickSecurityCouncilElectionSchedule,
} from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logika_anggota_tidak_tetap/securityCouncilElection';
import { calculateLayananPublikScore, calculateHunianScore } from '@/app/logic/kepuasanCalculator';
import { applyTotalHousingCapacityBonus } from '../bonus_logic';
import {
    calculateActualElectricityProduction,
    formatElectricityMW,
    getCountryConsumptionBreakdown,
    logElectricityProductionCalculation,
} from '../navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/1_grid_nasional/consumptionLogic';
import { generateInvasionNews, evaluateAnnualHotRelationsInvasion, getCountryColor } from '../menus/news/logic/1_berita_invasi/beritaInvasiLogic';
import { generateAnnexationNews, updateMapTerritoryColor } from '../menus/news/logic/2_berita_aneksasi/beritaAneksasiLogic';
import { hasActiveGlobalWarBan } from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/1_warBanLogic';
import {
    hasActiveApprovedInvasionResolution
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/4_resolusiInvasiLogic';
import { calculateNetBalanceWithEconomicEmbargo, getEconomicEmbargoProductionMultiplier, isCountryUnderEconomicEmbargo, getEconomicSanctionCounts } from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/3_economicEmbargoLogic';
import {
    clearReportedInvasionViolations,
    createWarAttackId,
    getApprovedInvasionMandatesSnapshot,
    isUnauthorizedInvasion,
    isTradeEmbargoActive,
    processUnauthorizedInvasionCouncilTriggers,
    PBB_REGULAR_TRIGGER_ANNUAL_CHANCE_PERCENT,
    submitInvasionViolationSanctions,
    type ApprovedInvasionMandateSnapshot,
    type WarSanctionAttackResult
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/pbbWarSanctions';
import {
    getPbbChancePercentForPeriod,
    rollPbbChancePercent,
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/pbbResolutionFrequency';
import {
    rollZeroRelationInvasionWindows,
    ZERO_RELATION_WINDOW_CHANCE_PERCENT,
    type ZeroRelationInvasionSchedules,
} from './zeroRelationInvasionLogic';
import {
    getCountryIcbmCount,
    consumeCountryIcbm,
    launchIcbmWarStrike,
    applyIcbmMilitaryDamageToNpc
} from '../navigasi_menu/2_navigasi_bawah/6_pertahanan/5_icbm/modals_menu/3_perang_nuklir/icbmWarLogic';
import { generateResourceLootNews } from '../menus/news/logic/3_berita_pengambilan_sda/beritaPengambilanSDALogic';
import { generateDiplomacyNews } from '../menus/news/logic/4_diplomasi/diplomasiNewsLogic';
import {
    generateEconomicCrisisNotification,
    generateEconomyNews,
} from '../menus/news/logic/5_ekonomi_keuangan/ekonomiKeuanganNewsLogic';
import { generateMilitaryAchievementNews } from '../menus/news/logic/6_pencapaian_militer/pencapaianMiliterNewsLogic';
import { generateWorldNewsEvents } from '../menus/news/logic/worldNewsLogic';
import { generateWorldNewsEventsInRust } from '../menus/news/rust/newsWorkerClient';
import { selectDailyNotificationsInRust } from '../menus/inbox/rust/inboxWorkerClient';
import { NewsItemData } from '../menus/news/newsModals';
import {
    pruneNewsHistory,
    pruneNotificationHistory,
} from '@/app/logic/gameHistoryRetention';
import {
    createSecurityCouncilInvasionNews,
    type SecurityCouncilInvasionOperation,
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/1_invasiMiliterGabunganLogic';
import {
    clearMissionProgressData,
    markMissionAsClaimable,
    type MissionNavigationTarget
} from '../menus/mission/missionModals';
import { clearAchievementProgressData } from '../menus/mission/achievementProgressLogic';
import { calculateFoodCoverageByGroup } from '../navigasi_menu/2_navigasi_bawah/3_produksi_konsumsi/2_industri_pangan/logic/produksiKonsumsiLogic';
import {
    clearExpelledOrganizationCountries,
    expelCountryFromOrganizations,
    expelCountryFromUNOrganizations,
    exportExpelledOrganizationSnapshot,
    restoreExpelledOrganizationSnapshot,
} from '@/../../json/14_database_organisasi_internasional';
import {
    exportActiveResolutionsSnapshot,
    restoreActiveResolutionsSnapshot,
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic';
import {
    exportActiveSecurityCouncilSnapshot,
    restoreActiveSecurityCouncilSnapshot,
} from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/keamananPBBUILogic';
import {
    exportNationalizationDiplomacySnapshot,
    restoreNationalizationDiplomacySnapshot,
} from '../navigasi_menu/2_navigasi_bawah/4_ekonomi/7_sistem_ekonomi/logic/nationalizationLogic';
import {
    exportPendingAiNewsSnapshot,
    restorePendingAiNewsSnapshot,
} from '@/app/logic/npc_ai_brain/core/aiNewsBridge';
import { clearAllOrganizationMembershipData } from '../navigasi_menu/2_navigasi_bawah/7_geopolitik/3_organisasi_internasional/orgMembershipLogic';
import {
    PROVINCE_ACTION_EVENT,
    type ProvinceActionEventDetail
} from '../detail_negara/1_informasi_umum/provinsi_logic/provinceActionTypes';
import {
    ANNEXED_AGGREGATE_KEYS,
    releaseAnnexedProvince,
    type AnnexedContribution
} from '../detail_negara/1_informasi_umum/provinsi_logic/1_informasi_umum/1_beri_kemerdekaan';
import {
    createProvinceReferendum,
    hasProvinceReferendumEnded,
    resolveProvinceReferendum,
    type ProvinceReferendum
} from '../detail_negara/1_informasi_umum/provinsi_logic/ketegangan_provinsi/3_referendum';

type AnnexedTerritoryEntry = {
    attackerCountry?: string;
    attackerIso?: string;
    isPbbOccupied?: boolean;
    pbbLiberationCountry?: string;
};
type AnnexedTerritories = Record<string, AnnexedTerritoryEntry>;
type MapCity = {
    country: string;
    capital: string;
    lat: number;
    lng: number;
    iso: string;
    city_id?: string;
    country_iso?: string;
    color?: string;
    owner_country?: string;
    is_major_city?: boolean;
};
type CityOwnerEntry = {
    cell?: [number, number][];
    cells?: [number, number][][];
    regionId?: string;
    cityId: string;
    cityName: string;
    countryIso: string;
    ownerCountry: string;
    ownerIso: string;
    ownerColor: string;
    lat: number;
    lng: number;
    isCapital: boolean;
    isPbbOccupied?: boolean;
    pbbLiberationCountry?: string;
};
type CityOwnerStore = Record<string, CityOwnerEntry>;

const normalizeMapKey = (value: unknown) => String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const sameCountrySlug = (first: unknown, second: unknown) => {
    const firstSlug = String(first || '').trim().toLowerCase();
    return firstSlug !== '' && firstSlug === String(second || '').trim().toLowerCase();
};

const NPC_WAR_UNIT_GROUPS = {
    darat: [
        'pasukan_infanteri', 'tank_tempur_utama', 'apc_ifv', 'artileri_berat',
        'sistem_peluncur_roket', 'pertahanan_udara_mobile', 'kendaraan_taktis',
    ],
    laut: [
        'kapal_induk', 'kapal_induk_nuklir', 'kapal_destroyer', 'kapal_korvet',
        'kapal_selam_nuklir', 'kapal_selam_regular', 'kapal_ranjau', 'kapal_logistik',
    ],
    udara: [
        'jet_tempur_siluman', 'jet_tempur_interceptor', 'pesawat_pengebom',
        'helikopter_serang', 'pesawat_pengintai', 'drone_intai_uav',
        'drone_kamikaze', 'pesawat_angkut',
    ],
} as const;

function toWarRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, unknown>
        : {};
}

function applyNpcWarLosses(
    country: Record<string, unknown> | null | undefined,
    lossRatio: number | undefined,
    countryNameFallback?: string,
): Array<{ unitKey: string; quantity: number }> {
    if (!country || typeof lossRatio !== 'number' || !Number.isFinite(lossRatio) || lossRatio <= 0) return [];

    const countrySlug = resolveCountrySlug(country, countryNameFallback);
    if (!countrySlug) {
        console.error('[WarLosses] Cannot persist NPC casualties: country profile has no resolvable country slug.', {
            country,
            countryNameFallback,
        });
        return [];
    }

    const result = applyWarLossesToUserArmada(country, lossRatio, false, {});
    const updatedDetail = toWarRecord(result.updatedDetail);
    const { losses } = result;
    if (losses.length === 0) return [];

    const armadaSource = toWarRecord(updatedDetail.armada);
    const armada: Record<string, unknown> = {
        ...armadaSource,
        darat: { ...toWarRecord(armadaSource.darat) },
        laut: { ...toWarRecord(armadaSource.laut) },
        udara: { ...toWarRecord(armadaSource.udara) },
    };
    const armadaGroups = {
        darat: toWarRecord(armada.darat),
        laut: toWarRecord(armada.laut),
        udara: toWarRecord(armada.udara),
    };
    const armyUpdates: Record<string, number> = {};

    for (const [group, unitKeys] of Object.entries(NPC_WAR_UNIT_GROUPS)) {
        for (const unitKey of unitKeys) {
            const value = updatedDetail[unitKey] ??
                armadaGroups[group as keyof typeof armadaGroups][unitKey] ??
                armada[unitKey];
            if (value === undefined || !Number.isFinite(Number(value))) continue;
            const quantity = Math.max(0, Number(value));
            armyUpdates[unitKey] = quantity;
            armadaGroups[group as keyof typeof armadaGroups][unitKey] = quantity;
            armada[unitKey] = quantity;
        }
    }
    armada.darat = armadaGroups.darat;
    armada.laut = armadaGroups.laut;
    armada.udara = armadaGroups.udara;

    for (const unitKey of ['barak', 'pasukan_infanteri'] as const) {
        const groupValue = unitKey === 'pasukan_infanteri'
            ? armadaGroups.darat[unitKey]
            : undefined;
        const value = updatedDetail[unitKey] ?? armada[unitKey] ?? groupValue;
        if (value === undefined || !Number.isFinite(Number(value))) continue;
        const quantity = Math.max(0, Number(value));
        armyUpdates[unitKey] = quantity;
        armada[unitKey] = quantity;
        if (unitKey === 'pasukan_infanteri') armadaGroups.darat[unitKey] = quantity;
    }
    armada.darat = armadaGroups.darat;

    if (!updateNpcCountrySimulationState(countrySlug, { ...armyUpdates, armada })) {
        console.error('[WarLosses] NPC casualties could not be saved to the active simulation.', {
            countrySlug,
            lossRatio,
            losses,
        });
    }
    return losses;
}

function mergeNpcAnnexedForces(
    conqueror: Record<string, unknown>,
    annexed: Record<string, unknown>,
    targetLossRatio: number,
): void {
    const merged = mergeAnnexedForces(conqueror, annexed, targetLossRatio);
    if (merged.alreadyMerged) return;

    const countrySlug = typeof conqueror.country_slug === 'string'
        ? conqueror.country_slug
        : '';
    if (!countrySlug) {
        console.error('[WarForces] Cannot persist annexed forces: conqueror profile has no country_slug.', conqueror);
        return;
    }

    const persisted = updateNpcCountrySimulationState(countrySlug, {
        armada: merged.country.armada,
        annexed_forces_ledger: merged.country.annexed_forces_ledger,
    });
    if (!persisted) {
        console.warn('[WarForces] Annexed forces could not be written to the active NPC simulation pool.', {
            conqueror: countrySlug,
            annexed: annexed.country_slug || annexed.country,
        });
        return;
    }

    if (process.env.NODE_ENV !== 'production') {
        console.debug('[WarForces] Annexed force pool merged', {
            conqueror: countrySlug,
            annexed: annexed.country_slug || annexed.country,
            addedUnits: merged.addedUnits,
            targetLossRatio,
            armada: merged.country.armada,
        });
    }
}

function resolveCountrySlug(country: Record<string, unknown> | null | undefined, countryNameFallback?: string): string {
    if (country) {
        if (typeof country.country_slug === 'string' && country.country_slug.trim()) {
            return country.country_slug.trim().toLowerCase();
        }
        if (typeof country.slug === 'string' && country.slug.trim()) {
            return country.slug.trim().toLowerCase();
        }
    }
    const nameToLookup = String(
        country?.country ||
        country?.nama_negara ||
        country?.name_id ||
        country?.name_en ||
        countryNameFallback ||
        ''
    ).trim();
    if (!nameToLookup) return '';

    const normName = normalizeMapKey(nameToLookup);
    const matchedPath = Object.entries(countryPaths as Record<string, string>).find(
        ([k]) => normalizeMapKey(k) === normName
    )?.[1];
    if (matchedPath) {
        const filename = matchedPath.split(/[\\/]/).pop() || '';
        return filename.replace(/\.ts$/i, '').replace(/^\d+_/, '').trim().toLowerCase();
    }
    return normName;
}

function applyNpcWarLoot(
    attacker: Record<string, unknown> | null | undefined,
    attackerName: string,
    target: Record<string, unknown> | null | undefined,
    targetName: string,
    isPlayerAttacker: boolean,
    onPlayerTreasuryLooted?: (amount: number) => void,
): number {
    const targetSlug = resolveCountrySlug(target, targetName);
    const attackerSlug = resolveCountrySlug(attacker, attackerName);

    const simSnapshot = getNpcCountrySimulationSnapshot();
    const targetSim = targetSlug ? simSnapshot?.countries[targetSlug] : null;
    const targetCash = Math.max(
        0,
        Number(targetSim?.anggaran ?? target?.anggaran ?? 0)
    );

    // Kuras kas negara target ke 0 di simulasi NPC
    if (targetSlug) {
        updateNpcCountrySimulationState(targetSlug, { anggaran: 0 });
    }
    if (target) {
        target.anggaran = 0;
    }

    // Transfer uang hasil jarahan ke kas negara penyerang
    if (isPlayerAttacker) {
        if (onPlayerTreasuryLooted && targetCash > 0) {
            onPlayerTreasuryLooted(targetCash);
        }
    } else if (attackerSlug) {
        const attackerSim = simSnapshot?.countries[attackerSlug];
        const currentAttackerCash = Number(attackerSim?.anggaran ?? attacker?.anggaran ?? 0);
        const nextAttackerCash = currentAttackerCash + targetCash;
        updateNpcCountrySimulationState(attackerSlug, { anggaran: nextAttackerCash });
        if (attacker) {
            attacker.anggaran = nextAttackerCash;
        }
    }

    return targetCash;
}

const getCityOwnerId = (countryIso: string, cityName: string) =>
    `${countryIso.toLowerCase()}:${normalizeMapKey(cityName)}`;

const getCurrentCityOwner = (city: MapCity) => {
    if (typeof window === 'undefined') return city.country;
    const cityOwners = (window as Window & {
        neosantara_city_owner?: CityOwnerStore;
    }).neosantara_city_owner || {};
    return cityOwners[getCityOwnerId(city.iso, city.capital)]?.ownerCountry || city.country;
};

// Mengembalikan daftar seluruh negara yang berada di bawah hegemoni/kekaisaran suatu negara
// (termasuk dirinya sendiri dan seluruh negara/wilayah taklukan yang pernah dianeksasi olehnya)
function getAnnexedEmpireCountries(countryName: string): string[] {
    const empire = new Set<string>();
    const norm = normalizeMapKey(countryName);
    empire.add(norm);

    if (typeof window === 'undefined') return Array.from(empire);

    const annexedStore = (window as Window & {
        neosantara_annexed_countries?: AnnexedTerritories;
    }).neosantara_annexed_countries || {};

    const cityOwners = (window as Window & {
        neosantara_city_owner?: CityOwnerStore;
    }).neosantara_city_owner || {};

    // 1. Cek dari neosantara_annexed_countries
    Object.entries(annexedStore).forEach(([key, val]) => {
        if (val?.attackerCountry && normalizeMapKey(val.attackerCountry) === norm) {
            empire.add(normalizeMapKey(key));
        }
    });

    // 2. Cek dari neosantara_city_owner
    Object.values(cityOwners).forEach(city => {
        if (city?.ownerCountry && normalizeMapKey(city.ownerCountry) === norm) {
            const origCountry = COUNTRIES_DATA.find(
                c => c.iso.toLowerCase() === city.countryIso.toLowerCase()
            );
            if (origCountry) {
                empire.add(normalizeMapKey(origCountry.country));
                empire.add(origCountry.iso.toLowerCase());
            }
        }
    });

    return Array.from(empire);
}

const getMapCities = () => {
    const cities = [
        ...(CAPITALS_DATA as MapCity[]),
        ...(MAJOR_CITIES_DATA as MapCity[]),
    ];
    const seen = new Set<string>();
    return cities.filter(city => {
        const id = getCityOwnerId(city.iso, city.capital);
        if (!city.iso || !city.capital || seen.has(id)) return false;
        seen.add(id);
        return true;
    });
};

function resolveWarTargetCity(
    targetCountry: string,
    targetCityId?: string,
    targetCityName?: string,
    chooseForAi = false
): CityOwnerEntry | null {
    const allCities = getMapCities();
    const requestedCity = targetCityId
        ? allCities.find(city =>
            getCityOwnerId(city.iso, city.capital) === targetCityId
        )
        : undefined;
    const cities = allCities.filter(city =>
        areSameWarCountry(
            getCurrentCityOwner(city),
            targetCountry,
            getIsoForCountryName(getCurrentCityOwner(city)),
            getIsoForCountryName(targetCountry)
        )
    );
    if (cities.length === 0 && !requestedCity) return null;

    const requestedOwnedCity = cities.find(city =>
        normalizeMapKey(city.capital) === normalizeMapKey(targetCityName)
    );
    const city = requestedCity ||
        requestedOwnedCity ||
        (chooseForAi
            ? cities[Math.floor(Math.random() * cities.length)]
            : cities.find(candidate =>
                (CAPITALS_DATA as MapCity[]).some(capital =>
                    getCityOwnerId(capital.iso, capital.capital) === getCityOwnerId(candidate.iso, candidate.capital)
                )
            )) ||
        cities[0];
    const isCapital = (CAPITALS_DATA as MapCity[]).some(capital =>
        normalizeMapKey(capital.country) === normalizeMapKey(targetCountry) &&
        getCityOwnerId(capital.iso, capital.capital) === getCityOwnerId(city.iso, city.capital)
    );

    return {
        cityId: getCityOwnerId(city.iso, city.capital),
        cityName: city.capital,
        countryIso: city.iso.toLowerCase(),
        ownerCountry: getCurrentCityOwner(city),
        ownerIso: city.iso.toLowerCase(),
        ownerColor: city.color || '#2e7d32',
        lat: city.lat,
        lng: city.lng,
        isCapital,
    };
}

type CityBoundaryCell = [number, number][][];

const isCityBoundaryRing = (value: unknown): value is [number, number][] =>
    Array.isArray(value) &&
    value.length >= 3 &&
    value.every(point =>
        Array.isArray(point) &&
        point.length >= 2 &&
        typeof point[0] === 'number' &&
        Number.isFinite(point[0]) &&
        typeof point[1] === 'number' &&
        Number.isFinite(point[1])
    );

const parseCityBoundaryCell = (value: unknown): CityBoundaryCell => {
    if (isCityBoundaryRing(value)) return [value];
    if (!Array.isArray(value)) return [];
    return value.filter(isCityBoundaryRing);
};

let cachedCityProvinceCells: Record<string, CityBoundaryCell> = {};
let cachedRegionalCityCells: Record<string, CityBoundaryCell> = {};
let cachedCityRegions: Record<string, string[]> = {};
let cachedRegionCities: Record<string, string[]> = {};
let cityBoundaryCellsPromise: Promise<void> | null = null;

function loadCityBoundaryCells(path: string): Promise<void> {
    if (!cityBoundaryCellsPromise) {
        const pending = fetch(path)
            .then(async res => {
                if (!res.ok) {
                    throw new Error(`Failed to load city boundary data from ${path}: HTTP ${res.status}`);
                }
                const text = await res.text();
                return text.length > 150_000
                    ? parseJsonInWorker<unknown>(text)
                    : JSON.parse(text) as unknown;
            })
            .then(data => {
                if (data && typeof data === 'object') {
                    const boundaryData = data as {
                        cityCells?: Record<string, unknown>;
                        regions?: Record<string, unknown>;
                        cityRegions?: Record<string, unknown>;
                    };
                    const cityCells = boundaryData.cityCells || data as Record<string, unknown>;
                    const normalizedCells: Record<string, CityBoundaryCell> = {};
                    Object.entries(cityCells).forEach(([cityId, rawCell]) => {
                        const rings = parseCityBoundaryCell(rawCell);
                        if (rings.length > 0) normalizedCells[normalizeMapKey(cityId)] = rings;
                    });
                    cachedCityProvinceCells = { ...cachedCityProvinceCells, ...normalizedCells };

                    const regionCells = new Map<string, CityBoundaryCell>();
                    Object.entries(boundaryData.regions || {}).forEach(([regionId, rawCell]) => {
                        const rings = parseCityBoundaryCell(rawCell);
                        if (rings.length > 0) regionCells.set(normalizeMapKey(regionId), rings);
                    });
                    const normalizedRegionCells: Record<string, CityBoundaryCell> = {};
                    regionCells.forEach((rings, regionKey) => {
                        normalizedRegionCells[regionKey] = rings;
                    });
                    const cityRegions: Record<string, string[]> = {};
                    const regionCities: Record<string, string[]> = {};
                    Object.entries(boundaryData.cityRegions || {}).forEach(([cityId, rawRegionIds]) => {
                        if (!Array.isArray(rawRegionIds)) return;
                        const cityKey = normalizeMapKey(cityId);
                        const regionIds = rawRegionIds.filter(
                            (regionId): regionId is string =>
                                typeof regionId === 'string' &&
                                regionCells.has(normalizeMapKey(regionId))
                        );
                        if (regionIds.length > 0) {
                            cityRegions[cityKey] = regionIds.map(normalizeMapKey);
                            regionIds.forEach(regionId => {
                                const regionKey = normalizeMapKey(regionId);
                                regionCities[regionKey] = [
                                    ...(regionCities[regionKey] || []),
                                    cityKey,
                                ].filter((value, index, values) => values.indexOf(value) === index).sort();
                            });
                        }
                    });
                    cachedRegionalCityCells = { ...cachedRegionalCityCells, ...normalizedRegionCells };
                    cachedCityRegions = { ...cachedCityRegions, ...cityRegions };
                    cachedRegionCities = { ...cachedRegionCities, ...regionCities };
                    window.dispatchEvent(new Event('neosantara_city_boundaries_ready'));
                } else {
                    throw new Error(`Invalid city boundary data from ${path}`);
                }
            })
            .catch((error: unknown) => {
                cityBoundaryCellsPromise = null;
                console.error(`Failed to load official city boundary data from ${path}:`, error);
            });
        cityBoundaryCellsPromise = pending;
    }
    return cityBoundaryCellsPromise;
}
if (typeof window !== 'undefined' && !isMobileDevice()) {
    // Mobile loads this large dataset only when city ownership features need it.
    const delayMs = 1500;
    setTimeout(() => {
        if ('requestIdleCallback' in window) {
            (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(() => {
                void loadCityBoundaryCells('/city_province_cells.json');
            }, { timeout: 5000 });
        } else {
            void loadCityBoundaryCells('/city_province_cells.json');
        }
    }, delayMs);
}

// Only use a supplied administrative boundary; never invent city borders.
function computeCityRegionCells(city: { cityId: string }): CityBoundaryCell {
    const cityKey = normalizeMapKey(city.cityId);
    return cachedCityRegions[cityKey]
        ? []
        : cachedCityProvinceCells[cityKey] || [];
}

function getCanvasCityOwners(cityOwners: CityOwnerStore): CityOwnerEntry[] {
    return Object.values(cityOwners).map(owner => {
        if (owner.regionId) {
            const cells = cachedRegionalCityCells[normalizeMapKey(owner.regionId)] || [];
            return { ...owner, cell: cells[0] || [], cells };
        }
        const cells = computeCityRegionCells(owner);
        return { ...owner, cell: cells[0] || [], cells };
    });
}

function getCapitalFlagsForCurrentTerritories(settingsOverride?: MapDisplaySettings) {
    const annexedCountries = typeof window === 'undefined'
        ? {}
        : ((window as Window & { neosantara_annexed_countries?: AnnexedTerritories })
            .neosantara_annexed_countries || {});
    const customCapitalName = typeof window !== 'undefined'
        ? (window as Window & { neosantara_player_capital?: string }).neosantara_player_capital
        : undefined;
    const cityOwners = typeof window === 'undefined'
        ? {}
        : ((window as Window & { neosantara_city_owner?: CityOwnerStore }).neosantara_city_owner || {});
    const normalizeKey = (value: unknown) =>
        String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const settings = settingsOverride || getMapDisplaySettings();

    let citiesPool: MapCity[] = [];
    if (settings.showCapitals) {
        citiesPool = citiesPool.concat(CAPITALS_DATA as MapCity[]);
    }
    if (settings.showMajorCities) {
        citiesPool = citiesPool.concat(MAJOR_CITIES_DATA as MapCity[]);
    }

    // Cari nama negara asal dari customCapitalName (misal jika Baotou -> negara 'china')
    let targetCountryKey: string | null = null;
    if (customCapitalName) {
        const found = citiesPool.find(c => normalizeKey(c.capital) === normalizeKey(customCapitalName));
        if (found) {
            targetCountryKey = normalizeKey(found.country);
        }
    }

    return citiesPool.map(item => {
        let capital = { ...item };
        if (customCapitalName && targetCountryKey) {
            if (normalizeKey(capital.country) === targetCountryKey) {
                const isTargetCapital = normalizeKey(capital.capital) === normalizeKey(customCapitalName);
                if (isTargetCapital) {
                    capital = { ...capital, is_capital: true, is_major_city: false } as any;
                } else {
                    capital = { ...capital, is_capital: false, is_major_city: true } as any;
                }
            }
        }

        capital = {
            ...capital,
            city_id: getCityOwnerId(capital.iso, capital.capital),
            country_iso: capital.iso,
        };
        const cityOwner = cityOwners[getCityOwnerId(capital.iso, capital.capital)];
        if (cityOwner) {
            const canonicalOwnerIso = COUNTRIES_DATA.find(country =>
                normalizeKey(country.country) === normalizeKey(cityOwner.ownerCountry)
            )?.iso;
            const ownerIso = canonicalOwnerIso ||
                (cityOwner.ownerIso.length === 2 ? cityOwner.ownerIso : capital.iso);
            capital = {
                ...capital,
                iso: ownerIso.toLowerCase(),
                owner_country: cityOwner.ownerCountry,
            };
        }

        const capitalKeys = new Set([
            normalizeKey(capital.country),
            normalizeKey(capital.iso),
            normalizeKey(`iso_${capital.iso}`)
        ]);
        const annexation = Object.entries(annexedCountries).find(([key]) =>
            capitalKeys.has(normalizeKey(key))
        )?.[1];
        if (!annexation?.attackerCountry) {
            const territoryOverride = capital.city_id
                ? TERRITORY_OVERRIDES[capital.city_id]
                : undefined;
            return !cityOwner && territoryOverride
                ? { ...capital, iso: territoryOverride.sovereignIso }
                : capital;
        }

        const attackerIso = COUNTRIES_DATA.find(country =>
            normalizeKey(country.country) === normalizeKey(annexation.attackerCountry)
        )?.iso || (
                annexation.attackerIso?.trim().length === 2
                    ? annexation.attackerIso
                    : undefined
            );

        return attackerIso
            ? {
                ...capital,
                iso: attackerIso.toLowerCase(),
                owner_country: annexation.attackerCountry,
            }
            : capital;
    });
}

function hasAnnexedTerritories(countryName: string): boolean {
    if (typeof window === 'undefined') return false;

    const territories = (window as Window & {
        neosantara_annexed_countries?: AnnexedTerritories;
    }).neosantara_annexed_countries || {};
    return Object.values(territories).some(territory =>
        areSameWarCountry(territory.attackerCountry, countryName)
    );
}

interface Country {
    id: number;
    country: string;
    capital: string;
    iso: string;
    latitude?: number;
    longitude?: number;
    lat?: number;
    lng?: number;
    continent: string;
    color?: string;
}

const EMPTY_COUNTRY_OVERRIDES: Record<string, string> = {};
const EMPTY_ANNEXED_COUNTRIES: Record<string, unknown> = {};
const MAP_INTERACTION_IDLE_MS = 600;

// Caches for fast O(1) diplomacy and territory color mapping
let cachedFeatureCountryMap: (Country | undefined)[] | null = null;
let cachedFeatureKeysMap: string[][] | null = null;
const relationColorCache = new Map<string, { colors: Record<string, string>; featureColors: (string | undefined)[] }>();

function buildFeatureCountryCache(features: Array<{ properties?: Record<string, unknown> }>) {
    const normalizeKey = (value: unknown) =>
        String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const featureToCountry: (Country | undefined)[] = [];
    const featureKeys: string[][] = [];

    features.forEach(feature => {
        const properties = feature.properties;
        if (!properties) {
            featureToCountry.push(undefined);
            featureKeys.push([]);
            return;
        }

        const isoKeys = [
            properties.ISO_A2,
            properties.ISO_A2_EH,
            properties.ISO_A3,
            properties.ISO_A3_EH,
        ].map(normalizeKey).filter(Boolean);

        const nameKeys = [
            properties.NAME,
            properties.ADMIN,
            properties.NAME_LONG,
            properties.GEOUNIT,
            properties.NAME_ID,
            properties.NAME_EN,
            properties.NAME_IND,
        ].map(normalizeKey).filter(Boolean);

        const country = COUNTRIES_DATA.find(candidate => {
            const countryIso = normalizeKey(candidate.iso);
            const countryName = normalizeKey(candidate.country);
            return isoKeys.includes(countryIso) ||
                nameKeys.includes(countryName) ||
                nameKeys.some(name => name.length > 4 && countryName.length > 4 &&
                    (name.includes(countryName) || countryName.includes(name)));
        });

        featureToCountry.push(country);
        featureKeys.push([...isoKeys, ...nameKeys]);
    });

    cachedFeatureCountryMap = featureToCountry;
    cachedFeatureKeysMap = featureKeys;
}

const MapCanvasView = memo(function MapCanvasView({
    containerRef,
    interactionDisabled,
    isSelectingTarget,
    isWarActive,
    onClick,
    camera,
    onGestureStart,
    onGestureEnd,
    onWheel,
    onContextMenu,
}: {
    containerRef: React.RefObject<HTMLDivElement | null>;
    interactionDisabled: boolean;
    isSelectingTarget?: boolean;
    isWarActive: boolean;
    onClick: (event: React.MouseEvent<HTMLCanvasElement>) => void;
    camera: () => MapCameraApi | null;
    onGestureStart: () => void;
    onGestureEnd: () => void;
    onWheel: () => void;
    onContextMenu: (event: React.MouseEvent<HTMLCanvasElement>) => void;
}) {
    // Custom target reticle cursor SVG encoded
    const targetCursorSvg = encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="14" fill="none" stroke="#FF4D4D" stroke-width="2.5" opacity="0.9"/>
            <circle cx="18" cy="18" r="6" fill="none" stroke="#FF4D4D" stroke-width="2" opacity="0.95"/>
            <circle cx="18" cy="18" r="2" fill="#FF4D4D"/>
            <line x1="18" y1="0" x2="18" y2="8" stroke="#FF4D4D" stroke-width="2.5"/>
            <line x1="18" y1="28" x2="18" y2="36" stroke="#FF4D4D" stroke-width="2.5"/>
            <line x1="0" y1="18" x2="8" y2="18" stroke="#FF4D4D" stroke-width="2.5"/>
            <line x1="28" y1="18" x2="36" y2="18" stroke="#FF4D4D" stroke-width="2.5"/>
        </svg>`
    );
    const targetCursorStyle = `url("data:image/svg+xml,${targetCursorSvg}") 18 18, crosshair`;

    useEffect(() => {
        const shared = mountSharedMapCanvas(
            containerRef.current,
            'map-canvas',
            'w-full h-full block select-none touch-none bg-[#0f244a] cursor-grab'
        );
        if (shared) {
            shared.setAttribute('data-tutorial', 'map-view');
            shared.style.userSelect = 'none';
            shared.style.touchAction = 'none';
            shared.style.overscrollBehavior = 'none';
        }
        return () => {
            parkSharedMapCanvas(shared);
        };
    }, [containerRef]);

    useEffect(() => {
        const shared = document.getElementById('map-canvas');
        if (!shared) return;
        shared.className = `w-full h-full block select-none touch-none bg-[#0f244a] ${isSelectingTarget ? '' : 'cursor-grab'}`;
        shared.style.cursor = isSelectingTarget ? targetCursorStyle : '';
        shared.style.visibility = isWarActive ? 'visible' : '';
        shared.style.userSelect = 'none';
        shared.style.touchAction = 'none';
        shared.style.overscrollBehavior = 'none';
    }, [isSelectingTarget, isWarActive, targetCursorStyle]);

    // Saat jendela dipindah antar monitor (DPR/ukuran berbeda) atau di-resize, paksa engine
    // merender ulang & mempublikasikan kamera terbaru agar rute perang/tank/penanda tetap
    // sinkron tanpa harus menggeser peta secara manual.
    useEffect(() => {
        let rafId: number | null = null;
        let timeoutId: number | null = null;
        const resync = () => {
            const w = window as Window & { __neosantara_wasm?: MapCameraApi & { end_map_pan_on_map?: () => void } };
            const mod = w.__neosantara_wasm;
            if (mod && typeof mod.pan_map_by_on_map === 'function') {
                try {
                    mod.pan_map_by_on_map(0, 0);
                    mod.end_map_pan_on_map?.();
                } catch {}
            }
            window.dispatchEvent(new Event('neosantara_map_camera'));
        };
        const schedule = () => {
            if (rafId !== null) cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(() => {
                rafId = null;
                resync();
                // Ulangi setelah layout/DPR stabil
                if (timeoutId !== null) window.clearTimeout(timeoutId);
                timeoutId = window.setTimeout(resync, 150);
            });
        };
        window.addEventListener('resize', schedule, { passive: true });
        let observer: ResizeObserver | null = null;
        const canvas = document.getElementById('map-canvas');
        if (canvas && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(schedule);
            observer.observe(canvas);
        }
        let dprQuery: MediaQueryList | null = null;
        const watchDpr = () => {
            dprQuery?.removeEventListener?.('change', onDprChange);
            dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
            dprQuery.addEventListener?.('change', onDprChange);
        };
        const onDprChange = () => {
            schedule();
            watchDpr();
        };
        watchDpr();
        schedule();
        return () => {
            window.removeEventListener('resize', schedule);
            observer?.disconnect();
            dprQuery?.removeEventListener?.('change', onDprChange);
            if (rafId !== null) cancelAnimationFrame(rafId);
            if (timeoutId !== null) window.clearTimeout(timeoutId);
        };
    }, []);

    useEffect(() => {
        const canvas = document.getElementById('map-canvas');
        if (!(canvas instanceof HTMLCanvasElement)) return;
        return attachMapGestureController(canvas, {
            camera,
            onGestureStart,
            onGestureEnd,
            onWheel,
        });
    }, [camera, onGestureEnd, onGestureStart, onWheel]);

    return (
        <div
            ref={containerRef}
            style={{
                top: 'var(--map-content-top)',
                touchAction: 'none',
                overscrollBehavior: 'none',
                userSelect: 'none',
            }}
            className={`fixed inset-x-0 bottom-0 z-0 select-none touch-none bg-[#0f244a] ${interactionDisabled && !isSelectingTarget ? 'pointer-events-none' : ''}`}
            onClick={event => onClick(event as unknown as React.MouseEvent<HTMLCanvasElement>)}
            onContextMenu={event => onContextMenu(event as unknown as React.MouseEvent<HTMLCanvasElement>)}
        />
    );
});

function applyUniformRelationPenalty(attackerCountry: string, minimum: number, maximum: number): number {
    const penalty = Math.floor(Math.random() * (maximum - minimum + 1)) + minimum;
    const attackerIdentity = getWarCountryIdentity(attackerCountry);

    COUNTRIES_DATA.forEach(country => {
        if (getWarCountryIdentity(country.country, country.iso) !== attackerIdentity) {
            setRelationModifier(attackerCountry, country.country, -penalty);
        }
    });

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('country_relations_updated'));
    }

    return penalty;
}

function applyInvasionRelationPenalty(attackerCountry: string, targetCountry: string): number {
    const attackerIdentity = getWarCountryIdentity(attackerCountry);
    const targetIdentity = getWarCountryIdentity(targetCountry);
    const penaltyRanges = [
        { minimumRelation: 0, maximumRelation: 25, minimumPenalty: 5, maximumPenalty: 10 },
        { minimumRelation: 26, maximumRelation: 40, minimumPenalty: 10, maximumPenalty: 15 },
        { minimumRelation: 41, maximumRelation: 65, minimumPenalty: 15, maximumPenalty: 20 },
        { minimumRelation: 66, maximumRelation: 80, minimumPenalty: 20, maximumPenalty: 25 },
        { minimumRelation: 81, maximumRelation: 100, minimumPenalty: 25, maximumPenalty: 30 },
    ];
    let affectedCountries = 0;

    COUNTRIES_DATA.forEach(country => {
        const countryIdentity = getWarCountryIdentity(country.country, country.iso);
        if (countryIdentity === attackerIdentity || countryIdentity === targetIdentity) return;

        const relation = getRelationValue(attackerCountry, country.country);
        const range = penaltyRanges.find(
            candidate => relation >= candidate.minimumRelation && relation <= candidate.maximumRelation
        );
        if (!range) return;

        const penalty = Math.floor(
            Math.random() * (range.maximumPenalty - range.minimumPenalty + 1)
        ) + range.minimumPenalty;
        setRelationModifier(attackerCountry, country.country, -penalty);
        affectedCountries += 1;
    });

    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('country_relations_updated'));
    }

    return affectedCountries;
}

function setMilitaryAttackRelation(
    attackerCountry: string,
    targetCountry: string,
    relationValue: 1 | 20
): void {
    const canonicalCountryName = (name: string) => {
        const identity = getWarCountryIdentity(name);
        return COUNTRIES_DATA.find(country => country.iso.toLowerCase() === identity)?.country || name;
    };
    setRelationSourceValue(
        canonicalCountryName(attackerCountry),
        canonicalCountryName(targetCountry),
        'military-attack',
        relationValue
    );
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('country_relations_updated'));
    }
}

function getMarketProducers(
    countries: readonly Record<string, unknown>[],
    metadata: Record<string, unknown>,
): MarketProducer[] {
    return countries.map(country => {
        const countryName = String(
            country.name_id || country.nama_negara || country.country || country.country_name || country.country_slug || '',
        ).trim();
        const production: Record<string, number> = {};
        for (const commodity of Object.keys(COMMODITY_CLASS)) {
            const buildingCount = Number(country[commodity]) || 0;
            const metadataEntry = metadata[commodity];
            const productionRate = metadataEntry && typeof metadataEntry === 'object'
                ? Number((metadataEntry as Record<string, unknown>).produksi) || 0
                : 0;
            const recordedOutput = Number(country[`production_${commodity}`]) || 0;
            production[commodity] = buildingCount > 0 && productionRate > 0
                ? buildingCount * productionRate
                : Math.max(0, recordedOutput);
        }
        return { country: countryName, production };
    }).filter(producer => producer.country.length > 0);
}


const subscribeToHydration = () => () => undefined;
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

function TimeControllerPortal({
    children,
    isMounted,
}: {
    children: React.ReactNode;
    isMounted: boolean;
}) {
    return isMounted ? createPortal(children, document.body) : children;
}

function formatWarLossSummary(
    losses: ReadonlyArray<{ unitKey: string; quantity: number }>,
    translate: (key: string, params?: Record<string, string | number>) => string,
    locale: string,
): string {
    if (losses.length === 0) return translate('game.warResultModal.noLosses');

    return losses.map(({ unitKey, quantity }) => {
        const normalizedUnitKey = unitKey === 'pasukan_infanteri' ? 'barak' : unitKey;
        const translationKey = `navigation_defense_attack.units.${normalizedUnitKey}`;
        const translatedUnit = translate(translationKey);
        const unitName = translatedUnit === translationKey
            ? translate('game.warResultModal.unknownUnit')
            : translatedUnit;
        return translate('navigation_defense_attack.warResult.lossEntry', {
            quantity: quantity.toLocaleString(locale, { maximumFractionDigits: 2 }),
            unit: unitName,
        });
    }).join(', ');
}

export default function MapPage() {
    const { t, language } = useLanguage();
    const router = useRouter();
    const viewportMode = useViewportMode();
    const isLandscapePhone = viewportMode === 'landscapePhone';
    const isPortraitPhone = viewportMode === 'portraitPhone';
    const [selectedCountry, setSelectedCountry] = useState<Country | null>(null);
    const countryStatsRequestRef = useRef(0);
    const mapInteractionGenerationRef = useRef(0);
    const [countryDetail, setCountryDetailState] = useState<any>(null);
    const setCountryDetail = useCallback<React.Dispatch<React.SetStateAction<any>>>((update) => {
        setCountryDetailState((previous: any) => {
            const next = typeof update === 'function' ? update(previous) : update;
            return next === previous ? previous : normalizeCountryFinancialState(next);
        });
    }, []);
    const [metadata, setMetadata] = useState<Record<string, any>>({});
    const [tutorialStartup, setTutorialStartup] = useState<'pending' | 'new-game' | 'resume' | 'suppressed'>('pending');
    const [isTutorialWelcomeOpen, setIsTutorialWelcomeOpen] = useState(false);

    useEffect(() => {
        const isLoadSave = Boolean(sessionStorage.getItem('presiden_simulator_load_save'));
        const isNewGame = gameStateStorage.getItem('presiden_simulator_new_game') === '1';

        if (isLoadSave) {
            setTutorialStartup('suppressed');
            return;
        }

        if (isNewGame) {
            resetTutorial();
            setTutorialStartup('new-game');
            setIsTutorialWelcomeOpen(true);
            return;
        }

        if (readSyncActiveGameSessionSnapshot()) {
            setTutorialStartup('suppressed');
            return;
        }

        const currentProgress = getTutorialProgress();
        if (currentProgress.status === 'completed' || currentProgress.status === 'skipped') {
            setTutorialStartup('suppressed');
            setIsTutorialWelcomeOpen(false);
            return;
        }

        if (
            currentProgress.status === 'not_started' ||
            (currentProgress.status === 'in_progress' && currentProgress.stepIndex === 0)
        ) {
            setIsTutorialWelcomeOpen(true);
        }
        setTutorialStartup('resume');
    }, []);

    useEffect(() => {
        if (countryDetail && typeof window !== 'undefined') {
            (window as any).neosantara_player_country_detail = countryDetail;
        }
    }, [countryDetail]);

    useEffect(() => {
        const handleAidArrival = (event: Event) => {
            const detail = (event as CustomEvent<{
                id?: string;
                resourceKey?: string;
                amount?: number;
                senderCountry?: string;
                aidType?: string;
                attackerCountry?: string;
            }>).detail;
            if (detail?.aidType === 'military') {
                window.dispatchEvent(new CustomEvent('neosantara_military_aid_arrived', { detail }));
                return;
            }
            const resourceKey = String(detail?.resourceKey || '');
            const amount = Number(detail?.amount) || 0;
            const addsToTreasury = detail?.aidType === 'economic';
            if (!detail?.id || (!resourceKey && !addsToTreasury) || amount < 5000) return;
            const aidId = detail.id;

            const titleKey = 'side_inbox.dynamicNotifications.aidDelivery.title';
            const senderKey = 'side_inbox.dynamicNotifications.aidDelivery.sender';
            const messageKey = 'side_inbox.dynamicNotifications.aidDelivery.message';
            const senderCountry = detail.senderCountry || '';
            const defaultCountryNameKey = 'side_inbox.dynamicNotifications.aidDelivery.defaultCountryName';
            const senderParams = { country: senderCountry };
            const resourceNameKey = resourceKey ? `side_inbox.items.${resourceKey}` : '';
            const messageParams = {
                country: senderCountry,
                amount: new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(amount),
                resource: addsToTreasury || !resourceNameKey
                    ? 'NEO'
                    : getDefaultInboxText(resourceNameKey),
            };

            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const receivedIds = Array.isArray(previous.receivedAidDeliveryIds)
                    ? previous.receivedAidDeliveryIds.filter((id): id is string => typeof id === 'string')
                    : [];
                const alreadyReceived = receivedIds.includes(aidId);
                const ongoingDeliveries = Array.isArray(previous.ongoingAidDeliveries)
                    ? previous.ongoingAidDeliveries
                    : [];
                const remainingDeliveries = ongoingDeliveries.filter(
                    (delivery: unknown) => {
                        if (typeof delivery !== 'object' || delivery === null) return true;
                        return (delivery as Record<string, unknown>).id !== aidId;
                    }
                );
                if (alreadyReceived) {
                    return remainingDeliveries.length === ongoingDeliveries.length
                        ? previous
                        : { ...previous, ongoingAidDeliveries: remainingDeliveries };
                }

                const inventory = typeof previous.inventory === 'object' &&
                    previous.inventory !== null && !Array.isArray(previous.inventory)
                    ? { ...(previous.inventory as Record<string, unknown>) }
                    : {};
                if (resourceKey) {
                    inventory[resourceKey] = (Number(inventory[resourceKey]) || 0) + amount;
                }
                return {
                    ...previous,
                    ...(addsToTreasury ? { anggaran: (Number(previous.anggaran) || 0) + amount } : { inventory }),
                    receivedAidDeliveryIds: [...receivedIds, aidId],
                    ongoingAidDeliveries: remainingDeliveries,
                    pending_notifications: [{
                        id: `aid-arrived-${aidId}`,
                        title: getDefaultInboxText(titleKey),
                        titleKey,
                        sender: getDefaultInboxText(senderKey, senderParams),
                        senderKey,
                        senderParams,
                        ...(!detail.senderCountry
                            ? { senderParamKeys: { country: defaultCountryNameKey } }
                            : {}),
                        message: getDefaultInboxText(messageKey, messageParams),
                        messageKey,
                        messageParams,
                        messageParamKeys: {
                            resource: resourceNameKey,
                            ...(!detail.senderCountry
                                ? { country: defaultCountryNameKey }
                                : {}),
                        },
                        timestamp: new Date().toISOString().slice(0, 10),
                        type: 'peringkat',
                        value: 0,
                        isRead: false,
                    }, ...(Array.isArray(previous.pending_notifications) ? previous.pending_notifications : [])],
                };
            });
        };
        window.addEventListener('neosantara_aid_arrived', handleAidArrival);
        return () => window.removeEventListener('neosantara_aid_arrived', handleAidArrival);
    }, [language, setCountryDetail]);

    useEffect(() => {
        const idleWindow = window as Window & {
            requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
            cancelIdleCallback?: (id: number) => void;
        };
        let cancelled = false;
        let idleCallbackId: number | null = null;
        let timeoutId: number | null = null;
        const loadSecondaryData = () => {
            if (cancelled) return;
            initCountryIsoFromDatabase().catch(err => console.error("Failed to init country ISO from DB:", err));
            fetchBuildingMetadata()
                .then(data => setMetadata(data || {}))
                .catch(err => console.error("Failed to load metadata in MapPage:", err));
        };
        const scheduleLoad = () => {
            if (idleWindow.requestIdleCallback) {
                idleCallbackId = idleWindow.requestIdleCallback(() => {
                    idleCallbackId = null;
                    loadSecondaryData();
                }, { timeout: 2000 });
            } else {
                timeoutId = window.setTimeout(() => {
                    timeoutId = null;
                    loadSecondaryData();
                }, 250);
            }
        };
        const frameId = window.requestAnimationFrame(scheduleLoad);
        return () => {
            cancelled = true;
            window.cancelAnimationFrame(frameId);
            if (idleCallbackId !== null) idleWindow.cancelIdleCallback?.(idleCallbackId);
            if (timeoutId !== null) window.clearTimeout(timeoutId);
        };
    }, []);
    const [playerNetBalanceAdjustment, setPlayerNetBalanceAdjustment] = useState<number>(0);
    const [isPaused, setIsPaused] = useState(true);
    const hasMounted = useSyncExternalStore(
        subscribeToHydration,
        getClientHydrationSnapshot,
        getServerHydrationSnapshot,
    );
    const isPausedRef = useRef(isPaused);
    const warPauseStateRef = useRef<{ wasPaused: boolean } | null>(null);
    const dialogPauseStateRef = useRef<{ wasPaused: boolean } | null>(null);
    const [isDialogTerbukaOpen, setIsDialogTerbukaOpen] = useState(false);
    const [speed, setSpeed] = useState(1);
    const [currentDate, setCurrentDate] = useState<Date>(new Date());
    const currentDateRef = useRef(currentDate);
    currentDateRef.current = currentDate;
    const tradePriceProgressRef = useRef<{ country: string; day: number } | null>(null);

    useEffect(() => {
        isPausedRef.current = isPaused;
        if (typeof window !== 'undefined') {
            (window as any).neosantara_is_paused = isPaused;
        }
    }, [isPaused]);
    const pactHistorySignatureRef = useRef('');
    const autoRemovedEmbassyRef = useRef<{ playerCountry: string; countries: Set<string> } | null>(null);
    const simulationDateString = [
        currentDate.getFullYear(),
        String(currentDate.getMonth() + 1).padStart(2, '0'),
        String(currentDate.getDate()).padStart(2, '0'),
    ].join('-');
    useNpcCountrySimulation(currentDate, countryDetail?.country_slug, metadata, isPaused);

    const countryDetailLatestRef = useRef(countryDetail);
    countryDetailLatestRef.current = countryDetail;
    const hasCountryDetail = Boolean(countryDetail);

    useEffect(() => {
        const latestDetail = countryDetailLatestRef.current;
        const country = String(latestDetail?.country || latestDetail?.nama || '').trim().toLowerCase();
        if (!country) return;

        const day = Math.floor(Date.UTC(
            currentDate.getFullYear(),
            currentDate.getMonth(),
            currentDate.getDate(),
        ) / (24 * 60 * 60 * 1000));
        const previous = tradePriceProgressRef.current;
        if (!previous || previous.country !== country) {
            tradePriceProgressRef.current = { country, day };
            return;
        }
        if (day <= previous.day) return;

        let cancelled = false;
        const applyTradePriceTick = () => {
            if (cancelled) return;
            if (
                typeof window !== 'undefined' &&
                Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active)
            ) {
                return;
            }
            const curPrev = tradePriceProgressRef.current;
            if (curPrev && curPrev.country === country && day <= curPrev.day) return;
            tradePriceProgressRef.current = { country, day };

            const detailSnap = countryDetailLatestRef.current;
            const randomFactors = createDailyMarketPriceFactors(currentDate);
            const npcSnapshot = getNpcCountrySimulationReadOnly();
            const productionCountries = [
                ...(npcSnapshot ? Object.values(npcSnapshot.countries) : []),
                ...(detailSnap ? [detailSnap] : []),
            ];
            const globalProduction = calculateGlobalProduction(
                productionCountries,
                metadata,
                Object.keys(COMMODITY_CLASS),
            );
            setCountryDetail((previousDetail: Record<string, unknown>) => (
                advanceTradePriceHistoriesForSimulationDay(
                    previousDetail,
                    currentDate,
                    randomFactors,
                    globalProduction,
                )
            ));
        };

        if (
            typeof window !== 'undefined' &&
            Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active)
        ) {
            window.addEventListener('neosantara:map-pan-ended', applyTradePriceTick, { once: true });
            return () => {
                cancelled = true;
                window.removeEventListener('neosantara:map-pan-ended', applyTradePriceTick);
            };
        }

        applyTradePriceTick();
        return () => {
            cancelled = true;
        };
    }, [currentDate, hasCountryDetail, metadata]);

    useEffect(() => {
        const refreshNpcCountryDetail = () => {
            const latest = countryDetailLatestRef.current;
            if (!latest) return;
            const probe = applyNpcCountrySimulationState(latest);
            if (probe === latest) return;
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const updated = applyNpcCountrySimulationState(previous);
                return updated === previous ? previous : updated;
            });
        };
        window.addEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, refreshNpcCountryDetail);
        return () => window.removeEventListener(NPC_COUNTRY_SIMULATION_UPDATED_EVENT, refreshNpcCountryDetail);
    }, []);

    useEffect(() => {
        setSimulationDate(currentDate);
        const playerCountry = String(countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name || '').trim();
        const activePartners: string[] = Array.isArray(countryDetail?.nonAggressionPacts)
            ? countryDetail.nonAggressionPacts.filter((partner: unknown): partner is string => typeof partner === 'string')
            : [];
        const savedHistory: unknown[] = Array.isArray(countryDetail?.nonAggressionPactHistory)
            ? countryDetail.nonAggressionPactHistory
            : [];
        const history = savedHistory.filter((period: unknown): period is NonAggressionPactPeriod => {
            if (!period || typeof period !== 'object') return false;
            const candidate = period as Partial<NonAggressionPactPeriod>;
            return typeof candidate.country === 'string' &&
                typeof candidate.partner === 'string' &&
                typeof candidate.startDate === 'string';
        });

        activePartners.forEach(partner => {
            const hasActiveHistory = history.some(period =>
                period.country.toLowerCase().trim() === playerCountry.toLowerCase() &&
                period.partner.toLowerCase().trim() === partner.toLowerCase().trim() &&
                !period.endDate
            );
            if (!hasActiveHistory && playerCountry) {
                // Legacy saves have no signing date; treat those pacts as active since the game began.
                history.push({ country: playerCountry, partner, startDate: '2026-01-01' });
            }
        });

        const historySignature = JSON.stringify(history);
        if (historySignature !== pactHistorySignatureRef.current) {
            pactHistorySignatureRef.current = historySignature;
            setNonAggressionPactHistory(history);
            window.dispatchEvent(new CustomEvent('country_relations_updated'));
        }
    }, [countryDetail?.country, countryDetail?.nama_negara, countryDetail?.name, countryDetail?.nonAggressionPacts, countryDetail?.nonAggressionPactHistory, currentDate, simulationDateString]);

    useEffect(() => {
        const playerCountry = String(
            selectedCountry?.country ||
            countryDetail?.country ||
            countryDetail?.nama_negara ||
            countryDetail?.name ||
            ''
        ).trim();
        if (!playerCountry || !countryDetail) return;

        void syncNationalizationDiplomacyRelations(
            playerCountry,
            countryDetail.sector_nationalization,
            countryDetail.nationalization_diplomacy_month_counter
        ).catch((error) => {
            console.error('failed memperbarui effect relations nasionalisasi:', error);
        });
    }, [
        selectedCountry?.country,
        countryDetail?.country,
        countryDetail?.nama_negara,
        countryDetail?.name,
        countryDetail?.sector_nationalization,
        countryDetail?.nationalization_diplomacy_month_counter,
    ]);

    useEffect(() => {
        if (!countryDetail) {
            setEconomicSanctionCounts({});
            return;
        }
        const sanctions = countryDetail.economicSanctions;
        setEconomicSanctionCounts(
            sanctions && typeof sanctions === 'object' && !Array.isArray(sanctions) ? sanctions : {}
        );
    }, [countryDetail?.economicSanctions]);

    useEffect(() => {
        const playerCountry = String(countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name || '').trim();
        const sanctions = countryDetail?.relationSanctionModifiers;
        setRelationSanctionModifiers(
            playerCountry,
            sanctions && typeof sanctions === 'object' && !Array.isArray(sanctions) ? sanctions : {}
        );
    }, [countryDetail?.country, countryDetail?.nama_negara, countryDetail?.name, countryDetail?.relationSanctionModifiers]);

    useEffect(() => {
        if (!countryDetail) {
            autoRemovedEmbassyRef.current = null;
            return;
        }
        const playerCountry = String(countryDetail.country || countryDetail.nama_negara || countryDetail.name || '').trim();
        const autoRemoved: string[] = Array.isArray(countryDetail.autoRemovedEmbassies)
            ? countryDetail.autoRemovedEmbassies.map((entry: unknown) => {
                if (entry && typeof entry === 'object' && 'id' in entry) {
                    return String((entry as { id: unknown }).id);
                }
                return String(entry || '').toLowerCase().trim();
            })
            : [];
        const previous = autoRemovedEmbassyRef.current;
        if (!previous || previous.playerCountry !== playerCountry) {
            autoRemovedEmbassyRef.current = { playerCountry, countries: new Set(autoRemoved) };
            return;
        }
        const newlyRemoved = autoRemoved.filter(name => name && !previous.countries.has(name));
        if (newlyRemoved.length > 0) {
            setPlayerNetBalanceAdjustment(value => value + newlyRemoved.length * 10);
            newlyRemoved.forEach(name => previous.countries.add(name));
        }
    }, [countryDetail?.country, countryDetail?.nama_negara, countryDetail?.name, countryDetail?.autoRemovedEmbassies]);

    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [showSaveAuthModal, setShowSaveAuthModal] = useState(false);
    const [saveAuthModalMessage, setSaveAuthModalMessage] = useState<string | undefined>(undefined);
    const [saveNameInput, setSaveNameInput] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [existingSaveFiles, setExistingSaveFiles] = useState<GameSaveRecord[]>([]);
    const [isLoadingExistingSaves, setIsLoadingExistingSaves] = useState(false);
    const [isCreatingNewSaveSlot, setIsCreatingNewSaveSlot] = useState(false);
    const [isPresidentMenuOpen, setIsPresidentMenuOpen] = useState(false);
    const [isMapSettingsModalOpen, setIsMapSettingsModalOpen] = useState(false);
    const [isRestartConfirmOpen, setIsRestartConfirmOpen] = useState(false);
    const [activeMenu, setActiveMenu] = useState('Peta Taktis');
    const isMenuModalOpen = activeMenu !== '' &&
        activeMenu !== 'Peta Taktis' &&
        !Object.prototype.hasOwnProperty.call(subMenuItems, activeMenu);

    const [isDiplomacyMapActive, setIsDiplomacyMapActive] = useState(false);
    const [resetTrigger, setResetTrigger] = useState(0);
    const restartInProgressRef = useRef(false);
    const [productionDeepLink, setProductionDeepLink] = useState<{ tab: string; key: string } | null>(null);
    const [tempatUmumDeepLink, setTempatUmumDeepLink] = useState<string | null>(null);
    const [kesejahteraanDeepLink, setKesejahteraanDeepLink] = useState<boolean>(false);
    const [kesejahteraanInitialTab, setKesejahteraanInitialTab] = useState<"statistik" | "naikkan">("statistik");
    const [countryDetailModalOpen, setCountryDetailModalOpen] = useState(false);
    const [countryDetailModalName, setCountryDetailModalName] = useState<string | null>(null);
    const [countryDetailModalCity, setCountryDetailModalCity] = useState<string | null>(null);
    const [countryDetailModalCityId, setCountryDetailModalCityId] = useState<string | null>(null);
    const [aiConstructionNavigation, setAiConstructionNavigation] = useState<{
        countryName: string;
        buildingKey?: string;
        targetTab?: string;
    } | null>(null);
    const [autoBuildEmbassyState, setAutoBuildEmbassyState] = useState(false);
    const [requireEmbassyModalOpen, setRequireEmbassyModalOpen] = useState(false);
    const [requireEmbassyPartner, setRequireEmbassyPartner] = useState<string | null>(null);
    const [playerDetailModalOpen, setPlayerDetailModalOpen] = useState(false);
    const [inboxModalOpen, setInboxModalOpen] = useState(false);
    const [aparatConfirmState, setAparatConfirmState] = useState<{
        isOpen: boolean;
        notification: any | null;
    }>({
        isOpen: false,
        notification: null,
    });
    const [hasilBubarkanState, setHasilBubarkanState] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        titleParams?: Record<string, string | number>;
        messageParams?: Record<string, string | number>;
        type: 'success' | 'error' | 'info';
        casualties?: number;
        deadCount?: number;
        injuredCount?: number;
        remainingMassa?: number;
        actionName?: string;
    }>({
        isOpen: false,
        title: '',
        message: '',
        type: 'success',
    });
    const [giftModalOpen, setGiftModalOpen] = useState(false);
    const [newsModalOpen, setNewsModalOpen] = useState(false);
    const [tradeRejectionState, setTradeRejectionState] = useState<{
        isOpen: boolean;
        partnerCountry: string;
        tradeType: 'jual' | 'beli';
        reason?: 'closed_system' | 'high_centralization';
        ekonomiNegara?: string;
    }>({
        isOpen: false,
        partnerCountry: '',
        tradeType: 'jual',
    });
    const [closedTradeRejectionState, setClosedTradeRejectionState] = useState<{
        isOpen: boolean;
        partnerCountry: string;
        centralizationScore: number;
        averageNationalization: number;
        ideologyModifier: number;
        religionModifier: number;
        reasons: string[];
    }>({
        isOpen: false,
        partnerCountry: '',
        centralizationScore: 0,
        averageNationalization: 0,
        ideologyModifier: 1,
        religionModifier: 1,
        reasons: [],
    });

    // Stable primitive player country name to avoid re-running diplomacy effects unnecessarily
    const playerCountryName = useMemo(() => String(
        selectedCountry?.country ||
        countryDetail?.country ||
        countryDetail?.nama_negara ||
        countryDetail?.name ||
        ''
    ).trim(), [selectedCountry?.country, countryDetail?.country, countryDetail?.nama_negara, countryDetail?.name]);

    const simulationMonthString = simulationDateString.slice(0, 7);
    const updateDiplomacyVersionRef = useRef(0);

    const updateDiplomacyMapColors = useCallback((
        immediate: boolean = false,
        diplomacyActive: boolean = isDiplomacyMapActive
    ) => {
        if (typeof window === 'undefined') return;
        const gameWindow = window as any;
        const showDiplomacyMap = diplomacyActive && !isMenuModalOpen;
        gameWindow.neosantara_diplomacy_map_active = showDiplomacyMap;

        if (!showDiplomacyMap) {
            gameWindow.neosantara_diplomacy_map_colors = {};
            gameWindow.neosantara_diplomacy_map_feature_colors = [];
            window.dispatchEvent(new Event(immediate ? 'map_feature_colors_now' : 'map_feature_colors_dirty'));
            return;
        }

        const features = gameWindow.neosantara_world_geojson_features;
        if (!Array.isArray(features)) return;

        // Ensure feature country cache exists
        if (!cachedFeatureCountryMap || cachedFeatureCountryMap.length !== features.length) {
            buildFeatureCountryCache(features);
        }

        const currentVersion = ++updateDiplomacyVersionRef.current;
        const cacheKey = `${playerCountryName}|${simulationMonthString}`;
        const cached = relationColorCache.get(cacheKey);

        if (cached) {
            gameWindow.neosantara_diplomacy_map_colors = cached.colors;
            gameWindow.neosantara_diplomacy_map_feature_colors = cached.featureColors;
            window.dispatchEvent(new Event(immediate ? 'map_feature_colors_now' : 'map_feature_colors_dirty'));
            return;
        }

        const featureToCountry = cachedFeatureCountryMap || [];
        const featureKeys = cachedFeatureKeysMap || [];
        const colors: Record<string, string> = {};
        const featureColors: Array<string | undefined> = new Array(features.length);

        // Pre-compute relation color per country to avoid duplicate lookups
        const countryColorMap = new Map<string, string>();
        for (let i = 0; i < featureToCountry.length; i++) {
            const country = featureToCountry[i];
            if (!country) {
                featureColors[i] = undefined;
                continue;
            }
            let color = countryColorMap.get(country.country);
            if (!color) {
                const relation = getRelationValue(playerCountryName, country.country, currentDate);
                color = getRelationColor(relation);
                countryColorMap.set(country.country, color);
            }
            featureColors[i] = color;
            const keys = featureKeys[i];
            if (keys) {
                for (let k = 0; k < keys.length; k++) {
                    colors[keys[k]] = color;
                }
            }
        }

        // Drop stale async calculations if another request superseded this
        if (currentVersion !== updateDiplomacyVersionRef.current) return;

        relationColorCache.set(cacheKey, { colors, featureColors });
        gameWindow.neosantara_diplomacy_map_colors = colors;
        gameWindow.neosantara_diplomacy_map_feature_colors = featureColors;
        window.dispatchEvent(new Event(immediate ? 'map_feature_colors_now' : 'map_feature_colors_dirty'));
    }, [isDiplomacyMapActive, isMenuModalOpen, playerCountryName, simulationMonthString, currentDate]);
    const updateDiplomacyMapColorsRef = useRef(updateDiplomacyMapColors);
    updateDiplomacyMapColorsRef.current = updateDiplomacyMapColors;

    useEffect(() => {
        if (typeof window === 'undefined') return;

        // Run diplomacy color update
        updateDiplomacyMapColors(false);

        const handleRelationsOrAnnexationUpdated = () => {
            relationColorCache.clear();
            updateDiplomacyMapColors(false);
        };

        const handleFeaturesReady = () => {
            const features = (window as any).neosantara_world_geojson_features;
            if (Array.isArray(features)) {
                buildFeatureCountryCache(features);
            }
            relationColorCache.clear();
            updateDiplomacyMapColors(false);
        };

        window.addEventListener('country_relations_updated', handleRelationsOrAnnexationUpdated);
        window.addEventListener('world_map_features_ready', handleFeaturesReady);
        window.addEventListener('map_territory_color_updated', handleRelationsOrAnnexationUpdated);
        window.addEventListener('annexation_completed', handleRelationsOrAnnexationUpdated);

        return () => {
            window.removeEventListener('country_relations_updated', handleRelationsOrAnnexationUpdated);
            window.removeEventListener('world_map_features_ready', handleFeaturesReady);
            window.removeEventListener('map_territory_color_updated', handleRelationsOrAnnexationUpdated);
            window.removeEventListener('annexation_completed', handleRelationsOrAnnexationUpdated);
        };
    }, [updateDiplomacyMapColors]);

    useEffect(() => {
        return () => {
            updateDiplomacyVersionRef.current += 1;
            relationColorCache.clear();
            resetSharedMapFeatureColors();
        };
    }, []);

    const handleTopNavSelect = useCallback((view: 'map' | 'diplomacy') => {
        const nextDiplomacyActive = view === 'diplomacy';
        setIsDiplomacyMapActive(nextDiplomacyActive);
        updateDiplomacyMapColorsRef.current(true, nextDiplomacyActive);
    }, []);
    const openInbox = useCallback(() => {
        setHasilBubarkanState(prev => ({ ...prev, isOpen: false }));
        setInboxModalOpen(true);
    }, []);
    const [newsList, setNewsListRaw] = useState<NewsItemData[]>([]);
    const setNewsList = useCallback((action: React.SetStateAction<NewsItemData[]>) => {
        startTransition(() => setNewsListRaw(previous => {
            const next = typeof action === 'function'
                ? (action as (value: NewsItemData[]) => NewsItemData[])(previous)
                : action;
            const today = [
                currentDateRef.current.getFullYear(),
                String(currentDateRef.current.getMonth() + 1).padStart(2, '0'),
                String(currentDateRef.current.getDate()).padStart(2, '0'),
            ].join('-');
            const isPausedNow = isPausedRef.current ||
                (typeof window !== 'undefined' && Boolean((window as any).neosantara_is_paused));

            if (dailyNewsQuotaRef.current.date !== today) {
                const roll = Math.random();
                const maxForDay = roll < 0.40 ? 0 : roll < 0.90 ? 1 : 2;
                dailyNewsQuotaRef.current = { date: today, quota: maxForDay };
            }

            const alreadyPublished = previous.filter(item => item.dateStr === today).length;
            let quota = Math.max(0, dailyNewsQuotaRef.current.quota - alreadyPublished);
            const previousIds = new Set(previous.map(item => item.id));
            const result: NewsItemData[] = [];

            for (const item of next) {
                if (!item || previousIds.has(item.id)) {
                    result.push(item);
                    continue;
                }
                if (isPausedNow || quota <= 0) continue;
                quota -= 1;
                result.push(item);
            }

            return pruneNewsHistory(result.length === next.length ? next : result);
        }));
    }, []);
    const dailyNewsQuotaRef = useRef<{ date: string; quota: number }>({ date: '', quota: 0 });
    const lastObservedNewsResetDateRef = useRef<string | null>(null);

    const isMapFocusedRef = useRef(false);

    const openGameMenu = useCallback(() => {
        setActiveMenu('Peta Taktis');
        setCountryDetailModalOpen(false);
        setPlayerDetailModalOpen(false);
        setInboxModalOpen(false);
        setGiftModalOpen(false);
        setNewsModalOpen(false);
        setPenelitianModalOpen(false);
        setMissionModalOpen(false);
        setShopModalOpen(false);
        setIsSaveModalOpen(false);
        setIsRestartConfirmOpen(false);
        setIsPresidentMenuOpen(true);
    }, []);

    const handleFocusHome = useCallback(() => {
        // 1. Tutup semua modal overlay yang sedang terbuka agar peta terlihat jelas
        setIsPresidentMenuOpen(false);
        setCountryDetailModalOpen(false);
        setPlayerDetailModalOpen(false);
        setInboxModalOpen(false);
        setGiftModalOpen(false);
        setNewsModalOpen(false);
        setPenelitianModalOpen(false);
        setMissionModalOpen(false);
        setShopModalOpen(false);
        setIsSaveModalOpen(false);
        setIsRestartConfirmOpen(false);
        setActiveMenu('Peta Taktis');

        // 2. Dapatkan ISO negara player
        let iso = selectedCountry?.iso;
        if (!iso) {
            const rawName = (countryDetail?.country || countryDetail?.nama_negara || '').toLowerCase().trim();
            const found = COUNTRIES_DATA.find(c => c.country.toLowerCase().trim() === rawName);
            if (found) iso = found.iso;
        }
        if (!iso && typeof window !== 'undefined') {
            const param = new URLSearchParams(window.location.search).get('country');
            if (param) {
                const found = COUNTRIES_DATA.find(
                    c => c.country.toLowerCase() === param.toLowerCase() || c.iso.toLowerCase() === param.toLowerCase()
                );
                if (found) iso = found.iso;
            }
        }

        // 3. Toggle Zoom: Jika sudah ter-fokus, kembalikan zoom ke default (overview). Jika belum, fokus ke negara player.
        if (isMapFocusedRef.current) {
            const mapCanvas = document.getElementById('map-canvas');
            if (mapCanvas) {
                // Trigger event wheel untuk mereset scale dan offset kembali ke default (1.0)
                mapCanvas.dispatchEvent(new WheelEvent('wheel', {
                    deltaY: 50000,
                    clientX: window.innerWidth / 2,
                    clientY: window.innerHeight / 2,
                    bubbles: true,
                }));
            }
            isMapFocusedRef.current = false;
        } else if (iso && wasmModuleRef.current?.set_selected_country_on_map) {
            try {
                wasmModuleRef.current.set_selected_country_on_map(iso, true);
                isMapFocusedRef.current = true;
            } catch (err) {
                console.error("Failed to zoom or pan to the player country:", err);
            }
        } else if (iso) {
            // Fallback jika wasmModuleRef belum terikat langsung
            const mod = (window as any).__neosantara_wasm_module;
            if (mod?.set_selected_country_on_map) {
                try {
                    mod.set_selected_country_on_map(iso, true);
                    isMapFocusedRef.current = true;
                } catch (err) {
                    console.error("Failed to zoom or pan to the player country via global WASM:", err);
                }
            }
        }
    }, [selectedCountry, countryDetail, setActiveMenu]);

    useEffect(() => {
        const onFocusEvent = () => handleFocusHome();
        window.addEventListener('focus_home_country', onFocusEvent);
        return () => {
            window.removeEventListener('focus_home_country', onFocusEvent);
        };
    }, [handleFocusHome]);

    // Auto-focus ke negara player setelah profil negara termuat
    useEffect(() => {
        if (!selectedCountry) return;
        const timer = setTimeout(() => {
            if (!isMapFocusedRef.current) {
                const iso = selectedCountry.iso;
                const mod = wasmModuleRef.current || (typeof window !== 'undefined' && (window as any).__neosantara_wasm_module);
                if (iso && mod?.set_selected_country_on_map) {
                    try {
                        mod.set_selected_country_on_map(iso, true);
                        isMapFocusedRef.current = true;
                    } catch {}
                }
            }
        }, 200);
        return () => clearTimeout(timer);
    }, [selectedCountry]);

    // 🎮 Integrasi Keyboard Shortcuts Neosantara
    useKeyboardShortcuts({
        onFocusHome: handleFocusHome,
        onOpenMission: () => {
            setMissionModalOpen(true);
            setPenelitianModalOpen(false);
            setShopModalOpen(false);
            setInboxModalOpen(false);
            setGiftModalOpen(false);
            setNewsModalOpen(false);
            setIsPresidentMenuOpen(false);
            setActiveMenu('');
        },
        onMenuSelect: (target) => {
            // Tutup paksa modal overlay yang sedang terbuka saat membuka menu baru
            setIsPresidentMenuOpen(false);
            setCountryDetailModalOpen(false);
            setPlayerDetailModalOpen(false);
            setGiftModalOpen(false);
            setNewsModalOpen(false);
            setIsSaveModalOpen(false);
            setIsRestartConfirmOpen(false);
            setMissionModalOpen(false);

            // Tentukan menuId jika target adalah array (siklus sub-tab dengan huruf yang sama)
            let menuId: string;
            if (Array.isArray(target)) {
                const currentIndex = target.indexOf(activeMenu);
                if (currentIndex >= 0) {
                    menuId = target[(currentIndex + 1) % target.length];
                } else {
                    menuId = target[0];
                }
            } else {
                menuId = target;
            }

            if (menuId === 'Menu:Penelitian' || menuId === 'penelitian') {
                setInboxModalOpen(false);
                setPenelitianModalOpen(true);
                setMissionModalOpen(false);
                setActiveMenu("");
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('reset_penelitian_selection'));
                }
            } else if (menuId === 'inbox' || menuId === 'Menu:Inbox') {
                setPenelitianModalOpen(false);
                setMissionModalOpen(false);
                openInbox();
                setActiveMenu("");
            } else {
                setPenelitianModalOpen(false);
                setMissionModalOpen(false);
                setInboxModalOpen(false);
                if (activeMenu === menuId) {
                    setActiveMenu("");
                    setTimeout(() => setActiveMenu(menuId), 0);
                } else {
                    setActiveMenu(menuId);
                }
            }
        },
        onCloseAllModals: () => {
            // M -> Tutup paksa semua modal & kembali ke map utama
            setIsPresidentMenuOpen(false);
            setCountryDetailModalOpen(false);
            setPlayerDetailModalOpen(false);
            setInboxModalOpen(false);
            setGiftModalOpen(false);
            setNewsModalOpen(false);
            setPenelitianModalOpen(false);
            setMissionModalOpen(false);
            setShopModalOpen(false);
            setIsSaveModalOpen(false);
            setIsRestartConfirmOpen(false);

            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('close_all_game_modals'));
            }

            setActiveMenu('Peta Taktis');
        },
        onCloseMenu: () => {
            if (shopModalOpen) {
                setShopModalOpen(false);
            } else if (missionModalOpen) {
                setMissionModalOpen(false);
            } else if (penelitianModalOpen) {
                setPenelitianModalOpen(false);
            } else if (isPresidentMenuOpen) {
                setIsPresidentMenuOpen(false);
            } else if (activeMenu && activeMenu !== 'Peta Taktis') {
                setActiveMenu('Peta Taktis');
            } else if (countryDetailModalOpen || playerDetailModalOpen || inboxModalOpen || giftModalOpen || newsModalOpen || isSaveModalOpen || isRestartConfirmOpen) {
                setCountryDetailModalOpen(false);
                setPlayerDetailModalOpen(false);
                setInboxModalOpen(false);
                setGiftModalOpen(false);
                setNewsModalOpen(false);
                setIsSaveModalOpen(false);
                setIsRestartConfirmOpen(false);
            } else {
                openGameMenu();
            }
        },
        onTogglePlayPause: () => {
            const nextPaused = !isPausedRef.current;
            isPausedRef.current = nextPaused;
            if (typeof window !== 'undefined') {
                (window as any).neosantara_is_paused = nextPaused;
            }
            if (calendarRef.current) {
                calendarRef.current.controls.handlePlayPauseClick(!nextPaused);
            }
            if (timeManagerRef.current) {
                timeManagerRef.current.setPaused(nextPaused);
                if (pendingDateRef.current) {
                    schedulePendingDateCommit(true);
                } else {
                    const cur = timeManagerRef.current.getCurrentDate();
                    setCurrentDate(cur);
                }
            }
            setIsPaused(nextPaused);
        },
        onTimeSpeedChange: (delta) => {
            if (calendarRef.current) {
                const newSpeed = delta > 0
                    ? calendarRef.current.controls.handleSpeedClick()
                    : Math.max(1, speed - 1);
                setSpeed(newSpeed);
                if (timeManagerRef.current) {
                    timeManagerRef.current.setSpeed(newSpeed);
                }
            }
        },
    });

    // State untuk tracking perubahan warna negara akibat aneksasi
    // Format: { "NamaNegara": "WarnaHex", ... }
    // Contoh: { "Afganistan": "#E8C303" } berarti Afganistan sudah dianeksasi dan warnanya diubah ke kuning
    const [countryColorOverrides, setCountryColorOverrides] = useState<Record<string, string>>({});
    const annexedContributionRef = useRef<Record<string, AnnexedContribution>>({});

    const recordAnnexedTerritory = (
        targetCountry: string,
        targetIso: string,
        attackerCountry: string,
        attackerIso: string,
        attackerColor: string,
        isPbbOccupied: boolean = false,
        skipColorOverride: boolean = false,
        pbbLiberationCountry?: string
    ) => {
        const annexationInfo = { attackerCountry, attackerIso, isPbbOccupied, pbbLiberationCountry };
        const targetNorm = targetCountry.toLowerCase().trim();
        const mapCountry = COUNTRIES_DATA.find(
            country => country.country.toLowerCase().trim() === targetNorm
        ) || COUNTRIES_DATA.find(
            country => country.iso.toLowerCase() === targetIso.toLowerCase()
        );
        const targetIsoNorm = (mapCountry?.iso || targetIso).toLowerCase();
        const targetAliases = new Set([
            targetNorm,
            targetIsoNorm,
            `iso_${targetIsoNorm}`
        ]);
        const overrideUpdates: Record<string, string> = skipColorOverride
            ? {}
            : {
                [targetCountry]: attackerColor,
                [targetNorm]: attackerColor,
                [targetIsoNorm]: attackerColor,
                [`iso_${targetIsoNorm}`]: attackerColor
            };
        if (!skipColorOverride && targetNorm === 'mongolia') {
            overrideUpdates.mongolia = attackerColor;
            overrideUpdates.mn = attackerColor;
            overrideUpdates.iso_mn = attackerColor;
        }

        if (!isPbbOccupied) {
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const normalizeCountryName = (name: unknown) => String(name || '').toLowerCase().trim();
                const matchesTarget = (name: unknown) => targetAliases.has(normalizeCountryName(name));
                const embassies = Array.isArray(previous.embassies) ? previous.embassies : [];
                const removedEmbassies = Array.isArray(previous.removedEmbassies) ? previous.removedEmbassies : [];
                const constructions = Array.isArray(previous.ongoingEmbassyConstructions)
                    ? previous.ongoingEmbassyConstructions
                    : [];
                return {
                    ...previous,
                    embassies: embassies.filter((embassy: unknown) => {
                        const partner = typeof embassy === 'string'
                            ? embassy
                            : typeof embassy === 'object' && embassy !== null && 'mitra' in embassy
                                ? (embassy as { mitra?: unknown }).mitra
                                : '';
                        return !matchesTarget(partner);
                    }),
                    ongoingEmbassyConstructions: constructions.filter(
                        (construction: { targetCountry?: unknown }) => !matchesTarget(construction.targetCountry)
                    ),
                    removedEmbassies: Array.from(new Set([
                        ...removedEmbassies.filter((name: unknown) => !matchesTarget(name)),
                        targetCountry
                    ]))
                };
            });
        }

        if (typeof window === 'undefined') return;

        const nextOverrides = {
            ...((window as any).neosantara_country_color_overrides || {}),
            ...overrideUpdates
        };
        const previousAnnexed = (window as any).neosantara_annexed_countries || {};
        const nextAnnexed = {
            ...previousAnnexed,
            [targetCountry]: annexationInfo,
            [targetNorm]: annexationInfo,
            [targetIsoNorm]: annexationInfo,
            [`iso_${targetIsoNorm}`]: annexationInfo
        };

        // Cascading Annexation: Alihkan seluruh wilayah bawahan/taklukan yang sebelumnya dikuasai oleh targetCountry ke attackerCountry baru
        Object.entries(previousAnnexed).forEach(([key, info]: [string, any]) => {
            if (
                info?.attackerCountry &&
                areSameWarCountry(info.attackerCountry, targetCountry)
            ) {
                nextAnnexed[key] = {
                    ...info,
                    attackerCountry,
                    attackerIso,
                    isPbbOccupied,
                    pbbLiberationCountry,
                };
                if (!skipColorOverride && attackerColor) {
                    overrideUpdates[key] = attackerColor;
                    nextOverrides[key] = attackerColor;
                }
            }
        });
        const normalizedTargetCountry = targetCountry.toLowerCase().replace(/[^a-z0-9]/g, '');
        const normalizedTerritoryKeys = new Set<string>();
        const returnedTerritories: string[] = [];
        const returnedToCountries = new Set<string>();
        Object.entries(previousAnnexed).forEach(([key, info]: [string, any]) => {
            if (
                !info?.returnedToCountry ||
                info?.returnedToColor !== '#10b981' ||
                info?.attackerCountry?.toLowerCase().replace(/[^a-z0-9]/g, '') !== normalizedTargetCountry
            ) {
                return;
            }

            const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
            const territory = COUNTRIES_DATA.find(country =>
                country.country.toLowerCase().replace(/[^a-z0-9]/g, '') === normalizedKey ||
                country.iso.toLowerCase() === normalizedKey ||
                `iso${country.iso.toLowerCase()}` === normalizedKey
            );
            if (!territory || normalizedTerritoryKeys.has(territory.country.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
                return;
            }

            const territoryNorm = territory.country.toLowerCase().replace(/[^a-z0-9]/g, '');
            const territoryIsoNorm = territory.iso.toLowerCase();
            const territoryAliases = new Set([territoryNorm, territoryIsoNorm, `iso${territoryIsoNorm}`]);
            normalizedTerritoryKeys.add(territoryNorm);
            returnedTerritories.push(territory.country);
            returnedToCountries.add(info.returnedToCountry);

            Object.entries(previousAnnexed).forEach(([alias, aliasInfo]: [string, any]) => {
                if (
                    territoryAliases.has(alias.toLowerCase().replace(/[^a-z0-9]/g, '')) &&
                    aliasInfo?.attackerCountry?.toLowerCase().replace(/[^a-z0-9]/g, '') === normalizedTargetCountry
                ) {
                    const { returnedToCountry, returnedToIso, ...reclaimedInfo } = aliasInfo;
                    nextAnnexed[alias] = {
                        ...reclaimedInfo,
                        attackerCountry: returnedToCountry,
                        attackerIso: returnedToIso,
                    };
                }
            });

            [
                territory.country,
                territoryNorm,
                territoryIsoNorm,
                `iso_${territoryIsoNorm}`,
            ].forEach(alias => {
                nextAnnexed[alias] = {
                    attackerCountry: info.returnedToCountry,
                    attackerIso: info.returnedToIso,
                };
                overrideUpdates[alias] = info.returnedToColor;
                nextOverrides[alias] = info.returnedToColor;
            });
            Object.keys(nextOverrides).forEach(alias => {
                if (territoryAliases.has(alias.toLowerCase().replace(/[^a-z0-9]/g, ''))) {
                    overrideUpdates[alias] = info.returnedToColor;
                    nextOverrides[alias] = info.returnedToColor;
                }
            });
        });

        setCountryColorOverrides(previous => ({ ...previous, ...overrideUpdates }));
        (window as any).neosantara_country_color_overrides = nextOverrides;
        (window as any).neosantara_annexed_countries = nextAnnexed;
        mapFeatureColorSyncRef.current();
        window.dispatchEvent(new CustomEvent('map_territory_color_updated', {
            detail: {
                targetCountry,
                newColor: attackerColor,
                attackerCountry,
                returnedTerritories,
                returnedToCountries: Array.from(returnedToCountries),
            }
        }));
    };

    const recordCityCapture = (
        city: CityOwnerEntry,
        targetCountry: string,
        attackerCountry: string,
        attackerIso: string,
        attackerColor: string,
        isPbbOccupied = false,
        skipCanvasColor = false,
        pbbLiberationCountry?: string
    ) => {
        if (typeof window === 'undefined' || !city.cityId) {
            console.error('[CityAnnexation] Cannot record city ownership without a browser and city ID.', city);
            return false;
        }
        if (isMobileDevice() && !cityBoundaryCellsPromise) {
            void loadCityBoundaryCells('/city_province_cells.json');
        }

        const territoryOwnerCountry = isPbbOccupied ? 'Perserikatan Bangsa-Bangsa' : attackerCountry;
        const territoryOwnerIso = isPbbOccupied ? 'un' : attackerIso.toLowerCase();
        const territoryOwnerColor = isPbbOccupied ? '#009EDB' : attackerColor;
        const previousOwners = (window as Window & {
            neosantara_city_owner?: CityOwnerStore;
        }).neosantara_city_owner || {};
        const cells = computeCityRegionCells(city);
        const cityRegionIds = cachedCityRegions[normalizeMapKey(city.cityId)] || [];
        const targetCitiesBeforeCapture = getMapCities().filter(candidate =>
            normalizeMapKey(getCurrentCityOwner(candidate)) === normalizeMapKey(targetCountry)
        );
        const effectiveCityColor = skipCanvasColor ? 'transparent' : territoryOwnerColor;
        const nextOwners: CityOwnerStore = {
            ...previousOwners,
            [city.cityId]: {
                ...city,
                cell: cells[0] || [],
                cells,
                ownerCountry: territoryOwnerCountry,
                ownerIso: territoryOwnerIso,
                ownerColor: effectiveCityColor,
                isPbbOccupied,
                pbbLiberationCountry,
            },
        };
        cityRegionIds.forEach(regionId => {
            const regionKey = normalizeMapKey(regionId);
            const regionCells = cachedRegionalCityCells[regionKey] || [];
            const regionOwnerKey = `region:${regionKey}`;
            nextOwners[regionOwnerKey] = {
                ...city,
                cityId: regionOwnerKey,
                regionId,
                cell: regionCells[0] || [],
                cells: regionCells,
                ownerCountry: territoryOwnerCountry,
                ownerIso: territoryOwnerIso,
                ownerColor: effectiveCityColor,
                isPbbOccupied,
                pbbLiberationCountry,
            };

            (cachedRegionCities[regionKey] || []).forEach(memberCityId => {
                const member = getMapCities().find(candidate =>
                    normalizeMapKey(getCityOwnerId(candidate.iso, candidate.capital)) === memberCityId
                );
                if (!member) return;
                const memberCityIdKey = getCityOwnerId(member.iso, member.capital);
                const isCapital = (CAPITALS_DATA as MapCity[]).some(capital =>
                    getCityOwnerId(capital.iso, capital.capital) === memberCityIdKey
                );
                nextOwners[memberCityIdKey] = {
                    cityId: memberCityIdKey,
                    cityName: member.capital,
                    countryIso: member.iso.toLowerCase(),
                    ownerCountry: territoryOwnerCountry,
                    ownerIso: territoryOwnerIso,
                    ownerColor: effectiveCityColor,
                    lat: member.lat,
                    lng: member.lng,
                    isCapital,
                    cell: [],
                    cells: [],
                    isPbbOccupied,
                    pbbLiberationCountry,
                };
            });
        });
        (window as Window & { neosantara_city_owner?: CityOwnerStore }).neosantara_city_owner = nextOwners;
        console.info('[CityAnnexation][4-store] Ownership stored', nextOwners[city.cityId], {
            wasmReady: Boolean(wasmModuleRef.current),
        });
        wasmModuleRef.current?.set_capitals_on_map(getCapitalFlagsForCurrentTerritories());
        wasmModuleRef.current?.set_city_ownership_on_map(getCanvasCityOwners(nextOwners));
        mapFeatureColorSyncRef.current();

        const hasRemainingTargetCities = targetCitiesBeforeCapture.some(candidate => {
            const cityId = getCityOwnerId(candidate.iso, candidate.capital);
            return normalizeMapKey(nextOwners[cityId]?.ownerCountry || candidate.country) ===
                normalizeMapKey(targetCountry);
        });
        const countryCollapsed = city.isCapital ||
            (targetCitiesBeforeCapture.length > 0 && !hasRemainingTargetCities);

        window.dispatchEvent(new CustomEvent('map_territory_color_updated', {
            detail: {
                targetCountry,
                targetCityId: city.cityId,
                targetCityName: city.cityName,
                attackerCountry: territoryOwnerCountry,
                attackerIso: territoryOwnerIso,
                ownerColor: territoryOwnerColor,
            },
        }));

        if (countryCollapsed) {
            // Ketika seluruh negara atau ibukota jatuh, seluruh kota target DAN seluruh kota negara-negara
            // bawahannya dalam kekaisaran target dialihkan kepemilikannya ke penakluk (Cascading Annexation)
            const targetEmpireKeys = new Set(getAnnexedEmpireCountries(targetCountry));
            const allTargetCities = getMapCities().filter(candidate => {
                const normCandidateCountry = normalizeMapKey(candidate.country);
                const normCurrentOwner = normalizeMapKey(getCurrentCityOwner(candidate));
                return targetEmpireKeys.has(normCandidateCountry) ||
                    targetEmpireKeys.has(normCurrentOwner) ||
                    normCandidateCountry === normalizeMapKey(targetCountry) ||
                    normCurrentOwner === normalizeMapKey(targetCountry);
            });
            allTargetCities.forEach(c => {
                const cId = getCityOwnerId(c.iso, c.capital);
                const cells = computeCityRegionCells({ cityId: cId });
                const isCap = (CAPITALS_DATA as MapCity[]).some(capital =>
                    normalizeMapKey(capital.country) === normalizeMapKey(targetCountry) &&
                    getCityOwnerId(capital.iso, capital.capital) === cId
                );
                nextOwners[cId] = {
                    cityId: cId,
                    cityName: c.capital,
                    countryIso: c.iso.toLowerCase(),
                    ownerCountry: territoryOwnerCountry,
                    ownerIso: territoryOwnerIso,
                    ownerColor: effectiveCityColor,
                    lat: c.lat,
                    lng: c.lng,
                    isCapital: isCap,
                    cell: cells[0] || [],
                    cells,
                    isPbbOccupied,
                    pbbLiberationCountry,
                };
            });
            const collapsedRegionIds = new Set(
                allTargetCities.flatMap(candidate =>
                    cachedCityRegions[normalizeMapKey(getCityOwnerId(candidate.iso, candidate.capital))] || []
                )
            );
            collapsedRegionIds.forEach(regionId => {
                const regionKey = normalizeMapKey(regionId);
                const regionCells = cachedRegionalCityCells[regionKey] || [];
                const regionOwnerKey = `region:${regionKey}`;
                nextOwners[regionOwnerKey] = {
                    ...city,
                    cityId: regionOwnerKey,
                    regionId,
                    cell: regionCells[0] || [],
                    cells: regionCells,
                    ownerCountry: territoryOwnerCountry,
                    ownerIso: territoryOwnerIso,
                    ownerColor: effectiveCityColor,
                    isPbbOccupied,
                    pbbLiberationCountry,
                };
            });
            (window as Window & { neosantara_city_owner?: CityOwnerStore }).neosantara_city_owner = nextOwners;
            wasmModuleRef.current?.set_capitals_on_map(getCapitalFlagsForCurrentTerritories());
            wasmModuleRef.current?.set_city_ownership_on_map(getCanvasCityOwners(nextOwners));

            const targetIso = COUNTRIES_DATA.find(country =>
                normalizeMapKey(country.country) === normalizeMapKey(targetCountry)
            )?.iso || city.countryIso;
            recordAnnexedTerritory(
                targetCountry,
                targetIso,
                territoryOwnerCountry,
                territoryOwnerIso,
                territoryOwnerColor,
                isPbbOccupied,
                skipCanvasColor,
                pbbLiberationCountry
            );
        }

        return countryCollapsed;
    };

    // Territory changes are runtime-only and are restored from an explicitly loaded save.
    useEffect(() => {
        if (typeof window !== 'undefined') {
            (window as any).neosantara_country_color_overrides = {};
            (window as any).neosantara_annexed_countries = {};
            (window as any).neosantara_city_owner = {};
        }
    }, []);

    // Sinkronkan override ke window agar dibaca hook canvas
    useEffect(() => {
        if (typeof window !== 'undefined') {
            (window as any).neosantara_country_color_overrides = countryColorOverrides;
        }
    }, [countryColorOverrides]);

    useEffect(() => {
        const syncTerritoryColorOverrides = () => {
            const overrides = (window as any).neosantara_country_color_overrides;
            if (overrides && typeof overrides === 'object') {
                setCountryColorOverrides({ ...overrides });
            }
            wasmModuleRef.current?.set_capitals_on_map(getCapitalFlagsForCurrentTerritories());
            const cityOwners = (window as Window & {
                neosantara_city_owner?: CityOwnerStore;
            }).neosantara_city_owner || {};
            wasmModuleRef.current?.set_city_ownership_on_map(getCanvasCityOwners(cityOwners));
        };
        const handleCapitalChanged = (e: Event) => {
            const newCap = (e as CustomEvent<{ newCapital?: string }>)?.detail?.newCapital;
            if (newCap && typeof window !== 'undefined') {
                (window as Window & { neosantara_player_capital?: string }).neosantara_player_capital = newCap;
            }
            wasmModuleRef.current?.set_capitals_on_map(getCapitalFlagsForCurrentTerritories());
        };
        const handleCityBoundariesReady = () => {
            const cityOwners = (window as Window & {
                neosantara_city_owner?: CityOwnerStore;
            }).neosantara_city_owner || {};
            const updatedOwners = Object.fromEntries(
                Object.entries(cityOwners).map(([cityId, city]) => {
                    const cells = computeCityRegionCells({ cityId });
                    return [cityId, { ...city, cell: cells[0] || [], cells }];
                })
            ) as CityOwnerStore;
            const mapCitiesById = new Map(
                getMapCities().map(mapCity => [
                    normalizeMapKey(getCityOwnerId(mapCity.iso, mapCity.capital)),
                    mapCity,
                ])
            );
            Object.entries(cachedRegionCities).forEach(([regionKey, memberCityIds]) => {
                const regionId = Object.keys(cachedRegionalCityCells)
                    .find(key => normalizeMapKey(key) === regionKey);
                if (!regionId) return;

                const regionOwnerKey = `region:${regionKey}`;
                const existingRegionOwner = updatedOwners[regionOwnerKey];
                const memberCities = memberCityIds.flatMap(memberCityId => {
                    const mapCity = mapCitiesById.get(memberCityId);
                    return mapCity
                        ? [{ cityId: getCityOwnerId(mapCity.iso, mapCity.capital), mapCity }]
                        : [];
                });
                const sourceOwner = existingRegionOwner || memberCities
                    .map(member => updatedOwners[member.cityId])
                    .find(Boolean);
                if (!sourceOwner) return;

                const regionCells = cachedRegionalCityCells[regionKey];
                updatedOwners[regionOwnerKey] = {
                    ...sourceOwner,
                    cityId: regionOwnerKey,
                    regionId,
                    cell: regionCells[0] || [],
                    cells: regionCells,
                };
                memberCities.forEach(({ cityId, mapCity }) => {
                    const member = updatedOwners[cityId];
                    updatedOwners[cityId] = {
                        ...(member || {
                            cityId,
                            cityName: mapCity.capital,
                            countryIso: mapCity.iso.toLowerCase(),
                            lat: mapCity.lat,
                            lng: mapCity.lng,
                            isCapital: (CAPITALS_DATA as MapCity[]).some(capital =>
                                getCityOwnerId(capital.iso, capital.capital) ===
                                getCityOwnerId(mapCity.iso, mapCity.capital)
                            ),
                        }),
                        ownerCountry: sourceOwner.ownerCountry,
                        ownerIso: sourceOwner.ownerIso,
                        ownerColor: sourceOwner.ownerColor,
                        cell: [],
                        cells: [],
                        isPbbOccupied: sourceOwner.isPbbOccupied,
                        pbbLiberationCountry: sourceOwner.pbbLiberationCountry,
                    };
                });
            });
            (window as Window & { neosantara_city_owner?: CityOwnerStore }).neosantara_city_owner = updatedOwners;
            wasmModuleRef.current?.set_city_ownership_on_map(getCanvasCityOwners(updatedOwners));
        };
        window.addEventListener('map_territory_color_updated', syncTerritoryColorOverrides);
        window.addEventListener('neosantara_capital_changed', handleCapitalChanged);
        window.addEventListener('neosantara_city_boundaries_ready', handleCityBoundariesReady);
        return () => {
            window.removeEventListener('map_territory_color_updated', syncTerritoryColorOverrides);
            window.removeEventListener('neosantara_capital_changed', handleCapitalChanged);
            window.removeEventListener('neosantara_city_boundaries_ready', handleCityBoundariesReady);
        };
    }, []);

    // Listener custom event ketika pemain berhasil meminta negara sekutu menyerang negara target
    useEffect(() => {
        const handleRequestedInvasion = (e: Event) => {
            const detail = (e as CustomEvent)?.detail;
            if (!detail) return;

            const { attackerCountry, targetCountry, targetCityId, targetCityName, amount } = detail;
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const day = String(currentDate.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;
            if (typeof attackerCountry !== 'string' || typeof targetCountry !== 'string') {
                console.error('[RequestedInvasion] Invalid attacker or target.', detail);
                return;
            }
            const requestId = typeof detail.requestId === 'string'
                ? detail.requestId
                : `requested-attack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const existingRequest = getRequestedAttackRequests().find(request => request.id === requestId);
            if (existingRequest) {
                console.warn('[RequestedInvasion] Duplicate request event ignored.', requestId);
                return;
            }
            createRequestedAttackRequest({
                id: requestId,
                requesterCountry: String(
                    selectedCountry?.country ||
                    countryDetail?.country ||
                    countryDetail?.nama_negara ||
                    countryDetail?.name_id ||
                    ''
                ),
                attackerCountry,
                targetCountry,
                requestedAt: dateStr,
            });
            const resolveRequest = (outcome: 'completed' | 'failed' | 'cancelled') =>
                resolveAttackRequest({ requestId, attackerCountry, targetCountry }, outcome);

            if (areSameWarCountry(attackerCountry, targetCountry)) {
                resolveRequest('cancelled');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.sameCountryTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.sameCountryMessage';
                const messageParams = { attackerCountry, targetCountry };
                setNotifications(prev => [{
                    id: `notif-self-invasion-block-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }
            const attackerIso = getIsoForCountryName(attackerCountry) || 'un';
            const targetIso = getIsoForCountryName(targetCountry) || 'un';
            if (typeof targetCityId !== 'string' || typeof targetCityName !== 'string') {
                console.error('[RequestedInvasion] Target city was not provided.', detail);
                resolveRequest('cancelled');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.noCityTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.noCityMessage';
                const messageParams = { attackerCountry, targetCountry };
                setNotifications(prev => [{
                    id: `notif-requested-invasion-no-city-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }
            const requestedTargetCity = resolveWarTargetCity(
                targetCountry,
                targetCityId,
                targetCityName
            );
            if (!requestedTargetCity || requestedTargetCity.cityId !== targetCityId) {
                console.error('[RequestedInvasion] Selected target city is unavailable for the selected country.', {
                    attackerCountry,
                    targetCountry,
                    targetCityId,
                    targetCityName,
                    resolvedCityId: requestedTargetCity?.cityId,
                });
                resolveRequest('cancelled');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.invalidCityTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.invalidCityMessage';
                const messageParams = { attackerCountry, targetCountry, city: targetCityName };
                setNotifications(prev => [{
                    id: `notif-requested-invasion-invalid-city-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }
            if (!areSameWarCountry(
                requestedTargetCity.ownerCountry,
                targetCountry
            )) {
                resolveRequest('cancelled');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.targetCapturedTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.targetCapturedMessage';
                const messageParams = { targetCountry, city: targetCityName };
                setNotifications(prev => [{
                    id: `notif-requested-invasion-target-captured-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }
            const attackerHasTerritory = getMapCities().some(city =>
                areSameWarCountry(
                    getCurrentCityOwner(city),
                    attackerCountry,
                    getIsoForCountryName(getCurrentCityOwner(city)),
                    attackerIso
                )
            );
            if (!attackerHasTerritory) {
                resolveRequest('cancelled');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.attackerGoneTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.attackerGoneMessage';
                const messageParams = { attackerCountry };
                setNotifications(prev => [{
                    id: `notif-requested-invasion-attacker-gone-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }

            const paymentAmount = Math.max(0, Number(amount) || 0);
            const attackerCountrySlug = String(detail.attackerCountrySlug || '').trim().toLowerCase();
            const isPuppetAttacker = Boolean(
                attackerCountrySlug &&
                getNpcCountrySimulationSnapshot()?.countries[attackerCountrySlug]?.isPuppet === true
            );
            const acceptanceChance = isPuppetAttacker
                ? 100
                : Math.min(100, Math.floor((paymentAmount / 100000) * 100));
            if (Math.random() * 100 >= acceptanceChance) {
                resolveRequest('failed');
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.declinedTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.foreignAffairsSender';
                const senderParams = { attackerCountry };
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.declinedMessage';
                const messageParams = {
                    attackerCountry,
                    targetCountry,
                    amount: paymentAmount.toLocaleString(language),
                    chance: acceptanceChance,
                };
                setNotifications(prev => [{
                    id: `notif-requested-invasion-declined-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey, senderParams),
                    senderKey,
                    senderParams,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }

            const warBanActive = hasActiveGlobalWarBan();
            const hasInvasionMandate = hasActiveApprovedInvasionResolution(attackerCountry, targetCountry);
            if (warBanActive) {
                if (Math.random() >= 0.2) {
                    resolveRequest('cancelled');
                    const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.warBanTitle';
                    const senderKey = 'side_inbox.notificationMessages.securityCouncilElection.sender';
                    const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.warBanMessage';
                    const messageParams = { attackerCountry, targetCountry };
                    setNotifications(prev => [{
                        id: `notif-war-ban-block-${Date.now()}`,
                        title: getDefaultInboxText(titleKey),
                        titleKey,
                        sender: getDefaultInboxText(senderKey),
                        senderKey,
                        message: getDefaultInboxText(messageKey, messageParams),
                        messageKey,
                        messageParams,
                        timestamp: dateStr,
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    }, ...prev]);
                    return;
                }
            }
            setNpcWarQueue(previous => [...previous, {
                attacker: attackerCountry,
                target: targetCountry,
                isNpcWar: !areSameWarCountry(
                    targetCountry,
                    selectedCountry?.country || countryDetail?.country || ''
                ),
                requestedInvasion: true,
                requestedAttackRequestId: requestId,
                targetCityId: requestedTargetCity?.cityId,
                targetCityName: requestedTargetCity?.cityName,
                targetCityLat: requestedTargetCity?.lat,
                targetCityLng: requestedTargetCity?.lng,
                targetCityCountryIso: requestedTargetCity?.countryIso,
                targetCityIsCapital: requestedTargetCity?.isCapital,
                resolutionViolationAuthorized: !hasInvasionMandate,
            }]);
            const travelEstimate = estimateTravelTime(attackerCountry, targetCountry);
            if (travelEstimate) {
                const arrivalDate = new Date(currentDate);
                arrivalDate.setHours(0, 0, 0, 0);
                arrivalDate.setDate(arrivalDate.getDate() + travelEstimate.days);
                const arrivalDateString = [
                    arrivalDate.getFullYear(),
                    String(arrivalDate.getMonth() + 1).padStart(2, '0'),
                    String(arrivalDate.getDate()).padStart(2, '0'),
                ].join('-');
                setRequestedAttackArrivalDate(requestId, arrivalDateString);
            } else {
                resolveRequest('cancelled');
                return;
            }

            // Berita deklarasi perang dibuat saat serangan diluncurkan; wilayah berubah setelah hasil perang.
            const invNews = generateInvasionNews(attackerCountry, attackerIso, targetCountry, targetIso, dateStr);
            const newNewsItems: NewsItemData[] = [invNews];

            // Tambahkan ke daftar Berita & Update Geopolitik
            setNewsList(prev => [...newNewsItems, ...prev]);

            // Tambahkan Notifikasi Pertahanan / Geopolitik ke Inbox Player
            const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.acceptedTitle';
            const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.alliedDefenseSender';
            const senderParams = { attackerCountry };
            const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.acceptedMessage';
            const messageParams = {
                attackerCountry,
                targetCountry,
                amount: paymentAmount.toLocaleString(language, { maximumFractionDigits: 2 }),
                chance: acceptanceChance,
            };
            const notifMsg: NotificationMessage = {
                id: `notif-req-inv-${Date.now()}`,
                title: getDefaultInboxText(titleKey),
                titleKey,
                sender: getDefaultInboxText(senderKey, senderParams),
                senderKey,
                senderParams,
                message: getDefaultInboxText(messageKey, messageParams),
                messageKey,
                messageParams,
                timestamp: dateStr,
                type: 'peringkat',
                value: 100,
                isRead: false
            };

            setNotifications(prev => [notifMsg, ...prev]);
        };

        window.addEventListener('trigger_requested_invasion', handleRequestedInvasion);

        const handlePlayerAttack = (e: Event) => {
            const detail = (e as CustomEvent)?.detail;
            if (!detail) return;

            const { actionType, targetCountry, isPbbCoalition, pbbLiberationCountry } = detail;
            console.info('[CityAnnexation][2-event] trigger_player_attack received', detail);
            const attackerCountry = typeof detail.attackerCountry === 'string'
                ? detail.attackerCountry
                : selectedCountry?.country || countryDetail?.country || 'China';
            const attackerIso = String(
                detail.attackerCountryDetail?.iso ||
                (countryDetail?.country ? getIsoForCountryName(countryDetail.country) : '') ||
                getIsoForCountryName(attackerCountry) ||
                selectedCountry?.iso ||
                countryDetail?.iso ||
                'un'
            ).toLowerCase();
            if (
                sameCountrySlug(countryDetail?.country_slug, detail.targetCountryDetail?.country_slug) ||
                areSameWarCountry(attackerCountry, targetCountry, attackerIso, getIsoForCountryName(targetCountry))
            ) {
                const titleKey = 'side_inbox.dynamicNotifications.requestedInvasion.selfAttackTitle';
                const senderKey = 'side_inbox.dynamicNotifications.requestedInvasion.defenseSender';
                const messageKey = 'side_inbox.dynamicNotifications.requestedInvasion.selfAttackMessage';
                const messageParams = { targetCountry };
                setNotifications(prev => [{
                    id: `notif-self-attack-block-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    timestamp: currentDate.toISOString().slice(0, 10),
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...prev]);
                return;
            }
            const targetIso = String(
                detail.targetCountryDetail?.iso ||
                getIsoForCountryName(targetCountry) ||
                'un'
            ).toLowerCase();

            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const day = String(currentDate.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;

            const newNewsItems: NewsItemData[] = [];
            let appliedTargetLosses: Array<{ unitKey: string; quantity: number }> = [];
            if (actionType !== 'aneksasi') {
                appliedTargetLosses = applyNpcWarLosses(
                    detail.targetCountryDetail,
                    Number(detail.targetLossRatio),
                    targetCountry,
                );
            }

            const normalizeDirectLosses = (directLosses: unknown) => {
                if (!Array.isArray(directLosses)) return [];
                return directLosses.reduce<Array<{ unitKey: string; quantity: number }>>((losses, item) => {
                    if (!item || typeof item !== 'object') return losses;
                    const loss = item as Record<string, unknown>;
                    const rawUnitKey = typeof loss.unitKey === 'string'
                        ? loss.unitKey
                        : typeof loss.translationKey === 'string'
                            ? loss.translationKey
                            : '';
                    const quantity = Number(loss.lost ?? loss.quantity);
                    if (!rawUnitKey || !Number.isFinite(quantity) || quantity <= 0) return losses;
                    losses.push({
                        unitKey: rawUnitKey === 'barak' ? 'pasukan_infanteri' : rawUnitKey,
                        quantity,
                    });
                    return losses;
                }, []);
            };
            let attackerLosses = normalizeDirectLosses(detail.directAttackerLosses);
            const targetLosses = normalizeDirectLosses(detail.directTargetLosses);
            const applyAttackerArmyLosses = (fallbackRatio: number, randomizeLosses: boolean) => {
                const hasCommittedTroops = detail.troopsCommitted === true;
                const armySource = hasCommittedTroops && detail.committedArmySnapshot
                    ? detail.committedArmySnapshot
                    : countryDetail;
                if (!armySource) return;

                const reportedRatio = Number(detail.attackerLossRatio);
                const lossRatio = hasCommittedTroops && Number.isFinite(reportedRatio)
                    ? Math.min(1, Math.max(0, reportedRatio))
                    : fallbackRatio;
                const deploymentConfig = hasCommittedTroops &&
                    detail.deployedUnitsConfig &&
                    typeof detail.deployedUnitsConfig === 'object' &&
                    !Array.isArray(detail.deployedUnitsConfig)
                    ? detail.deployedUnitsConfig as Record<string, number>
                    : undefined;
                const { updatedDetail: detailAfterBattle, losses } = applyWarLossesToUserArmada(
                    armySource,
                    lossRatio,
                    hasCommittedTroops ? false : randomizeLosses,
                    deploymentConfig,
                );
                if (attackerLosses.length === 0 && losses.length > 0) {
                    attackerLosses = losses;
                }
                setCountryDetail(detailAfterBattle);
            };

            if (actionType === 'aneksasi') {
                const targetCity = resolveWarTargetCity(
                    targetCountry,
                    detail.targetCityId,
                    detail.targetCityName
                );
                if (!targetCity) {
                    console.error('[CityAnnexation] No mapped target city; annexation was cancelled.', {
                        targetCountry,
                        targetCityId: detail.targetCityId,
                        targetCityName: detail.targetCityName,
                    });
                    if (detail.troopsCommitted === true && detail.committedArmySnapshot) {
                        setCountryDetail(detail.committedArmySnapshot);
                    }
                    const titleKey = 'side_inbox.dynamicNotifications.conquest.noCityTitle';
                    const senderKey = 'side_inbox.dynamicNotifications.conquest.noCitySender';
                    const messageKey = 'side_inbox.dynamicNotifications.conquest.noCityMessage';
                    setNotifications(prev => [{
                        id: `notif-player-annex-no-city-${Date.now()}`,
                        title: getDefaultInboxText(titleKey),
                        titleKey,
                        sender: getDefaultInboxText(senderKey),
                        senderKey,
                        message: getDefaultInboxText(messageKey, { target: targetCountry }),
                        messageKey,
                        messageParams: { target: targetCountry },
                        annexationResult: {
                            attackerCountry,
                            targetCountry,
                            pbbOccupation: false,
                            countryCollapsed: false,
                            cityFound: false,
                            lossPercent: 0,
                            losses: [],
                        },
                        timestamp: dateStr,
                        type: 'peringkat',
                        value: 0,
                        isRead: false,
                    }, ...prev]);
                    return;
                }

                // 1. Potong armada penyerang pemain sebesar 25% (kemenangan perang)
                applyAttackerArmyLosses(0.25, true);

                // Pastikan jika attackerLosses masih kosong (misal belum terisi dari snapshot/slider), selalu sediakan kerugian armada
                if (attackerLosses.length === 0) {
                    const fallbackArmySource = detail.committedArmySnapshot || countryDetail;
                    if (fallbackArmySource) {
                        const fallbackLoss = applyWarLossesToUserArmada(fallbackArmySource, 0.25, true, undefined);
                        if (fallbackLoss.losses.length > 0) {
                            attackerLosses = fallbackLoss.losses;
                        }
                    }
                }

                // 2. Berita Invasi
                const territoryAuthority = isPbbCoalition
                    ? { country: 'Perserikatan Bangsa-Bangsa', iso: 'un', color: '#009EDB' }
                    : { country: attackerCountry, iso: attackerIso, color: '#00C853' };
                const invNews = generateInvasionNews(
                    territoryAuthority.country,
                    territoryAuthority.iso,
                    targetCountry,
                    targetIso,
                    dateStr
                );
                newNewsItems.push(invNews);

                const attackerColor = territoryAuthority.color;
                console.info('[CityAnnexation][3-handler] Aneksasi handler reached; resolved target city', {
                    attackerCountry,
                    targetCountry,
                    requestedCityId: detail.targetCityId,
                    requestedCityName: detail.targetCityName,
                    resolvedCityId: targetCity.cityId,
                    resolvedCityName: targetCity.cityName,
                });
                if (detail.targetCityId && targetCity.cityId !== detail.targetCityId) {
                    console.warn('[CityAnnexation][3-handler] Requested city did not match resolved city (fallback used).');
                }
                const { news: annexationNews } = generateAnnexationNews(
                    territoryAuthority.country,
                    territoryAuthority.iso,
                    attackerColor,
                    detail.targetCityName
                        ? `${detail.targetCityName}, ${targetCountry}`
                        : targetCountry,
                    targetIso,
                    dateStr
                );
                newNewsItems.push(annexationNews);

                const countryCollapsed = recordCityCapture(
                    targetCity,
                    targetCountry,
                    attackerCountry,
                    attackerIso,
                    attackerColor,
                    isPbbCoalition,
                    false,
                    pbbLiberationCountry
                );
                if (!countryCollapsed) {
                    // Jika belum aneksasi ke ibukota dan negara belum runtuh,
                    // pasukan target hanya berkurang 10-15% saja
                    const rawLossRatio = Number(detail.targetLossRatio);
                    const effectiveLossRatio = Number.isFinite(rawLossRatio) && rawLossRatio > 0
                        ? Math.min(rawLossRatio, 0.15)
                        : (0.10 + Math.random() * 0.05);
                    const safeLossRatio = Math.max(0.10, Math.min(0.15, effectiveLossRatio));
                    appliedTargetLosses = applyNpcWarLosses(
                        detail.targetCountryDetail,
                        safeLossRatio,
                        targetCountry,
                    );
                }

                // 4. Gabungkan statistik (populasi, kas negara, kepuasan, kesejahteraan, seluruh bangunan & sisa militer target setelah kalah >50%)
                // dari SELURUH negara dalam hegemoni kekaisaran target (targetCountry + seluruh negara taklukannya) ke user (Cascading Annexation)
                const mergeTargetDataToUser = async () => {
                    if (isPbbCoalition) return;
                    if (!countryCollapsed) return;

                    // Kumpulkan semua negara yang berada di bawah hegemoni targetCountry
                    const targetEmpireNorms = new Set(getAnnexedEmpireCountries(targetCountry));
                    targetEmpireNorms.add(normalizeMapKey(targetCountry));

                    // Temukan path file JSON untuk setiap negara dalam kekaisaran tersebut
                    const targetPathsToMerge: { countryName: string; relPath: string }[] = [];
                    Object.entries(countryPaths as Record<string, string>).forEach(([name, relPath]) => {
                        if (targetEmpireNorms.has(normalizeMapKey(name))) {
                            targetPathsToMerge.push({ countryName: name, relPath });
                        }
                    });

                    // Jika targetCountry itu sendiri belum masuk karena beda ejaan, pastikan dimasukkan
                    if (!targetPathsToMerge.some(t => normalizeMapKey(t.countryName) === normalizeMapKey(targetCountry))) {
                        const directMatch = Object.entries(countryPaths as Record<string, string>).find(
                            ([name]) => name.toLowerCase().trim() === targetCountry.toLowerCase().trim()
                        );
                        if (directMatch) {
                            targetPathsToMerge.push({ countryName: directMatch[0], relPath: directMatch[1] });
                        }
                    }

                    if (targetPathsToMerge.length === 0) return;

                    // Fetch seluruh data negara anggota kekaisaran target secara paralel
                    const loadedTargetList: { countryName: string; data: any; netBalance: number }[] = [];
                    await Promise.all(
                        targetPathsToMerge.map(async ({ countryName: cName, relPath }) => {
                            try {
                                const res = await fetch(`/api/country-data?path=${encodeURIComponent(relPath)}`);
                                const data = await res.json();
                                if (!data?.error) {
                                    const simData = applyNpcCountrySimulationState(data);
                                    const netBal = calculateNetBalanceWithEconomicEmbargo(simData, cName);
                                    loadedTargetList.push({ countryName: cName, data: simData, netBalance: netBal });
                                    annexedContributionRef.current[cName.toLowerCase().trim()] = {
                                        targetData: simData,
                                        netBalance: netBal
                                    };
                                }
                            } catch (e) {
                                console.error(`Failed to fetch data ${cName} for aneksasi:`, e);
                            }
                        })
                    );

                    if (loadedTargetList.length > 0 && setCountryDetail) {
                        let totalAddedNetBal = 0;

                        setCountryDetail((prev: any) => {
                            if (!prev) return prev;
                            let currentDetail = { ...prev };

                            for (const { countryName: cName, data: targetData, netBalance: targetNetBal } of loadedTargetList) {
                                if (targetNetBal > 0) {
                                    totalAddedNetBal += targetNetBal;
                                }

                                const prevPop = Number(currentDetail.jumlah_penduduk || currentDetail.populasi || 0);
                                const targetPop = Number(targetData.jumlah_penduduk || targetData.populasi || 0);

                                const prevAnggaran = Number(currentDetail.anggaran || 0);
                                const targetAnggaran = Number(targetData.anggaran || 0);

                                const prevKepuasan = Number(currentDetail.kepuasan || currentDetail.kepuasan_masyarakat || 75);
                                const targetKepuasan = Number(targetData.kepuasan || targetData.kepuasan_masyarakat || 70);

                                const prevKesejahteraan = Number(currentDetail.kesejahteraan || currentDetail.kesejahteraan_masyarakat || 75);
                                const targetKesejahteraan = Number(targetData.kesejahteraan || targetData.kesejahteraan_masyarakat || 70);

                                // Hitung rerata tertimbang kepuasan & kesejahteraan berdasarkan proporsi populasi
                                const totalPop = prevPop + targetPop;
                                const newKepuasan = totalPop > 0
                                    ? Math.round(((prevKepuasan * prevPop) + (targetKepuasan * targetPop)) / totalPop)
                                    : prevKepuasan;
                                const newKesejahteraan = totalPop > 0
                                    ? Math.round(((prevKesejahteraan * prevPop) + (targetKesejahteraan * targetPop)) / totalPop)
                                    : prevKesejahteraan;

                                const aggregatedFields: Record<string, number> = {};
                                ANNEXED_AGGREGATE_KEYS.forEach(key => {
                                    const prevVal = Number(currentDetail[key] ?? currentDetail?.armada?.[key] ?? currentDetail?.pertahanan?.[key] ?? 0);
                                    let targetVal = Number(targetData[key] ?? targetData?.armada?.[key] ?? targetData?.pertahanan?.[key] ?? 0);
                                    const isMilitaryUnit = [
                                        'pasukan_infanteri', 'tank_tempur_utama', 'apc_ifv', 'artileri_berat',
                                        'sistem_peluncur_roket', 'pertahanan_udara_mobile', 'kendaraan_taktis',
                                        'kapal_induk', 'kapal_induk_nuklir', 'kapal_destroyer', 'kapal_korvet',
                                        'kapal_selam_nuklir', 'kapal_selam_regular', 'kapal_ranjau', 'kapal_logistik',
                                        'jet_tempur_siluman', 'jet_tempur_interceptor', 'pesawat_pengebom',
                                        'helikopter_serang', 'pesawat_pengintai', 'drone_intai_uav', 'drone_kamikaze', 'pesawat_angkut'
                                    ].includes(key);

                                    if (isMilitaryUnit) return;

                                    if (targetVal > 0 || prevVal > 0) {
                                        aggregatedFields[key] = prevVal + targetVal;
                                    }
                                });

                                const weightedAverageFields: Record<string, number> = {};
                                ['harapan_hidup', 'indeks_kesehatan', 'indeks_keamanan'].forEach(key => {
                                    const prevValue = Number(currentDetail[key]);
                                    const targetValue = Number(targetData[key]);
                                    if (Number.isFinite(prevValue) && Number.isFinite(targetValue) && totalPop > 0) {
                                        weightedAverageFields[key] = Math.round(((prevValue * prevPop) + (targetValue * targetPop)) / totalPop);
                                    }
                                });

                                const normalizePartnerName = (name: unknown) => String(name || '').toLowerCase().trim();
                                const addedTradePartners = Array.isArray(currentDetail.addedTradePartners) ? currentDetail.addedTradePartners : [];
                                const removedTradePartners = Array.isArray(currentDetail.removedTradePartners) ? currentDetail.removedTradePartners : [];

                                currentDetail = {
                                    ...currentDetail,
                                    ...aggregatedFields,
                                    ...weightedAverageFields,
                                    addedTradePartners: addedTradePartners.filter(
                                        (partner: string) => normalizePartnerName(partner) !== normalizePartnerName(cName)
                                    ),
                                    removedTradePartners: Array.from(new Set([
                                        ...removedTradePartners.filter(
                                            (partner: string) => normalizePartnerName(partner) !== normalizePartnerName(cName)
                                        ),
                                        cName
                                    ])),
                                    jumlah_penduduk: totalPop,
                                    populasi: totalPop,
                                    anggaran: prevAnggaran + targetAnggaran,
                                    kepuasan: newKepuasan,
                                    kepuasan_masyarakat: newKepuasan,
                                    kesejahteraan: newKesejahteraan,
                                    kesejahteraan_masyarakat: newKesejahteraan
                                };

                                const targetLossRatio = Number.isFinite(Number(detail.targetLossRatio))
                                    ? Number(detail.targetLossRatio)
                                    : 0.75;
                                const previousPoolPower = getArmadaPowerSummary(currentDetail).totals.totalPower;
                                const mergedForces = mergeAnnexedForces(currentDetail, targetData, targetLossRatio);
                                currentDetail = mergedForces.country;
                                if (process.env.NODE_ENV !== 'production' && !mergedForces.alreadyMerged) {
                                    console.debug('[WarForces] Player annexation force pool merged', {
                                        conqueror: currentDetail.country || currentDetail.nama_negara,
                                        annexed: cName,
                                        previousPoolPower,
                                        nextPoolPower: getArmadaPowerSummary(currentDetail).totals.totalPower,
                                        targetLossRatio,
                                        addedUnits: mergedForces.addedUnits,
                                    });
                                }
                            }

                            return currentDetail;
                        });

                        if (totalAddedNetBal > 0) {
                            setPlayerNetBalanceAdjustment(prev => prev + totalAddedNetBal);
                        }
                    }
                };
                mergeTargetDataToUser();

                // Notifikasi Inbox User
                const lossPercent = detail.troopsCommitted === true && Number.isFinite(Number(detail.attackerLossRatio))
                    ? Math.round(Number(detail.attackerLossRatio) * 100)
                    : 25;
                const lossNote = attackerLosses.length > 0
                    ? t('side_inbox.dynamicNotifications.conquest.lossNote', {
                        percent: lossPercent,
                        losses: formatWarLossSummary(attackerLosses, t, language),
                    })
                    : '';
                const titleKey = isPbbCoalition
                    ? 'side_inbox.dynamicNotifications.conquest.pbbTitle'
                    : 'side_inbox.dynamicNotifications.conquest.title';
                const senderKey = isPbbCoalition
                    ? 'side_inbox.dynamicNotifications.conquest.pbbSender'
                    : 'side_inbox.dynamicNotifications.conquest.sender';
                const messageKey = !targetCity
                    ? 'side_inbox.dynamicNotifications.conquest.noCityMessage'
                    : isPbbCoalition
                        ? 'side_inbox.dynamicNotifications.conquest.pbbMessage'
                        : 'side_inbox.dynamicNotifications.conquest.cityMessage';
                const outcomeKey = countryCollapsed
                    ? 'side_inbox.dynamicNotifications.conquest.fullCollapse'
                    : 'side_inbox.dynamicNotifications.conquest.remainingCities';
                const messageParams: Record<string, string | number> = !targetCity
                    ? { target: targetCountry }
                    : isPbbCoalition
                        ? { city: targetCity.cityName, target: targetCountry, lossNote }
                        : {
                            attacker: attackerCountry,
                            city: targetCity.cityName,
                            target: targetCountry,
                            outcome: getDefaultInboxText(outcomeKey, { target: targetCountry }),
                            lossNote,
                        };
                const notifMsg: NotificationMessage = {
                    id: `notif-player-annex-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey, { attacker: attackerCountry }),
                    senderKey,
                    senderParams: isPbbCoalition ? undefined : { attacker: attackerCountry },
                    message: getDefaultInboxText(messageKey, messageParams),
                    messageKey,
                    messageParams,
                    annexationResult: {
                        attackerCountry,
                        targetCountry,
                        ...(targetCity ? { cityName: targetCity.cityName } : {}),
                        pbbOccupation: isPbbCoalition,
                        countryCollapsed,
                        cityFound: Boolean(targetCity),
                        lossPercent,
                        losses: attackerLosses,
                    },
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 100,
                    isRead: false
                };
                setNotifications(prev => [notifMsg, ...prev]);

                // Tampilkan selalu modal rincian kerugian alutsista dengan tab kedua belah pihak
                const partyTargetLosses = appliedTargetLosses.length > 0
                    ? appliedTargetLosses
                    : targetLosses;
                const finalLosses = attackerLosses.length > 0
                    ? attackerLosses
                    : partyTargetLosses;
                setResultModal({
                    isOpen: true,
                    title: '',
                    message: '',
                    losses: finalLosses,
                    attackerParty: {
                        name: attackerCountry,
                        iso: attackerIso,
                        losses: attackerLosses,
                    },
                    targetParty: {
                        name: targetCountry,
                        iso: targetIso,
                        losses: partyTargetLosses,
                    },
                    type: 'success',
                    persistent: true,
                });

            } else if (actionType === 'jarah') {
                const lootResult = resolvePlayerLootOperation({
                    attackerCountry,
                    attackerIso,
                    targetCountry,
                    targetIso,
                    dateStr,
                    attackerDetail: countryDetail,
                    targetCountryDetail: detail.targetCountryDetail,
                    committedArmySnapshot: detail.committedArmySnapshot,
                    troopsCommitted: detail.troopsCommitted,
                    attackerLossRatio: detail.attackerLossRatio,
                    deployedUnitsConfig: detail.deployedUnitsConfig,
                    language,
                });
                if (lootResult.updatedAttackerDetail !== undefined) {
                    setCountryDetail(lootResult.updatedAttackerDetail);
                }
                newNewsItems.push(...lootResult.newsItems);
                setNotifications(prev => [lootResult.notification, ...prev]);

                if (attackerLosses.length === 0 && lootResult.losses && lootResult.losses.length > 0) {
                    attackerLosses = lootResult.losses;
                }
                if (attackerLosses.length === 0) {
                    const fallbackArmySource = detail.committedArmySnapshot || countryDetail;
                    if (fallbackArmySource) {
                        const fallbackLoss = applyWarLossesToUserArmada(fallbackArmySource, 0.25, true, undefined);
                        if (fallbackLoss.losses.length > 0) {
                            attackerLosses = fallbackLoss.losses;
                        }
                    }
                }
                const partyTargetLosses = lootResult.losses && lootResult.losses.length > 0
                    ? lootResult.losses
                    : appliedTargetLosses.length > 0
                        ? appliedTargetLosses
                        : targetLosses;
                const lootLosses = attackerLosses.length > 0
                    ? attackerLosses
                    : partyTargetLosses;
                setResultModal({
                    isOpen: true,
                    title: '',
                    message: '',
                    losses: lootLosses,
                    attackerParty: {
                        name: attackerCountry,
                        iso: attackerIso,
                        losses: attackerLosses,
                    },
                    targetParty: {
                        name: targetCountry,
                        iso: targetIso,
                        losses: partyTargetLosses,
                    },
                    type: 'success',
                    persistent: true,
                });

            } else if (actionType === 'mundur') {
                // Cek apakah mundur dalam keadaan menang atau kalah terpukul mundur
                const isVictoryRetreat = detail?.warResult === 'win';
                const fallbackLossRate = isVictoryRetreat ? 0.25 : 0.75;
                const lossRate = detail.troopsCommitted === true && Number.isFinite(Number(detail.attackerLossRatio))
                    ? Math.min(1, Math.max(0, Number(detail.attackerLossRatio)))
                    : fallbackLossRate;
                const lossPctStr = `${Math.round(lossRate * 100)}%`;
                applyAttackerArmyLosses(fallbackLossRate, isVictoryRetreat);

                if (attackerLosses.length === 0) {
                    const fallbackArmySource = detail.committedArmySnapshot || countryDetail;
                    if (fallbackArmySource) {
                        const fallbackLoss = applyWarLossesToUserArmada(fallbackArmySource, fallbackLossRate, true, undefined);
                        if (fallbackLoss.losses.length > 0) {
                            attackerLosses = fallbackLoss.losses;
                        }
                    }
                }

                if (attackerLosses.length > 0) {
                    const lossSummaryText = formatWarLossSummary(attackerLosses, t, language);
                    setNotifications(prev => [{
                        id: `notif-war-losses-${Date.now()}`,
                        title: t('game.warOutcomes.armyLossTitle', { lossRate: lossPctStr }),
                        sender: t('game.warOutcomes.armyCommandSender', { country: attackerCountry }),
                        message: isVictoryRetreat
                            ? t('game.warOutcomes.armyLossVictory', { target: targetCountry, lossRate: lossPctStr, losses: lossSummaryText })
                            : t('game.warOutcomes.armyLossDefeat', { target: targetCountry, lossRate: lossPctStr, losses: lossSummaryText }),
                        timestamp: dateStr,
                        type: 'peringkat',
                        value: Math.round(lossRate * 100),
                        isRead: false
                    }, ...prev]);
                }

                const relationPenalty = applyUniformRelationPenalty(attackerCountry, 1, 5);
                setNotifications(prev => [{
                    id: `notif-retreat-relations-${Date.now()}`,
                    title: t('game.warOutcomes.relationsDeclinedTitle'),
                    sender: t('game.warOutcomes.foreignMinistrySender'),
                    message: t('game.warOutcomes.relationsDeclined', {
                        attacker: attackerCountry,
                        target: targetCountry,
                        penalty: relationPenalty,
                    }),
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: relationPenalty,
                    isRead: false
                }, ...prev]);

                const invNews = generateInvasionNews(attackerCountry, attackerIso, targetCountry, targetIso, dateStr);
                newNewsItems.push(invNews);

                const notifMsg: NotificationMessage = {
                    id: `notif-player-root-accent-${Date.now()}`,
                    title: t('side_inbox.dynamicNotifications.militaryOperations.retreatTitle'),
                    titleKey: 'side_inbox.dynamicNotifications.militaryOperations.retreatTitle',
                    sender: t('side_inbox.dynamicNotifications.militaryOperations.retreatSender', { attacker: attackerCountry }),
                    senderKey: 'side_inbox.dynamicNotifications.militaryOperations.retreatSender',
                    senderParams: { attacker: attackerCountry },
                    message: t('side_inbox.dynamicNotifications.militaryOperations.retreatMessage', { target: targetCountry }),
                    messageKey: 'side_inbox.dynamicNotifications.militaryOperations.retreatMessage',
                    messageParams: { target: targetCountry },
                    timestamp: dateStr,
                    type: 'peringkat',
                    value: 50,
                    isRead: false
                };
                setNotifications(prev => [notifMsg, ...prev]);

                const partyTargetLosses = targetLosses.length > 0
                    ? targetLosses
                    : appliedTargetLosses;
                const retreatLosses = attackerLosses.length > 0
                    ? attackerLosses
                    : partyTargetLosses;
                setResultModal({
                    isOpen: true,
                    title: '',
                    message: '',
                    losses: retreatLosses,
                    attackerParty: {
                        name: attackerCountry,
                        iso: attackerIso,
                        losses: attackerLosses,
                    },
                    targetParty: {
                        name: targetCountry,
                        iso: targetIso,
                        losses: partyTargetLosses,
                    },
                    type: isVictoryRetreat ? 'info' : 'error',
                    persistent: true,
                });
            }

            window.dispatchEvent(new CustomEvent('military_operation_resolved', {
                detail: { targetCountry, actionType },
            }));

            // Tambahkan ke Berita & Update Geopolitik
            setNewsList(prev => [...newNewsItems, ...prev]);
        };

        window.addEventListener('trigger_player_attack', handlePlayerAttack);

        return () => {
            window.removeEventListener('trigger_requested_invasion', handleRequestedInvasion);
            window.removeEventListener('trigger_player_attack', handlePlayerAttack);
        };
    }, [currentDate, countryDetail, selectedCountry?.country, selectedCountry?.iso, t]);

    useEffect(() => {
        const handleCoupArrival = (event: Event) => {
            const detail = (event as CustomEvent<{
                pathId?: string;
                senderCountry?: string;
                targetCountry?: string;
                targetCountrySlug?: string;
                targetCountryDetail?: Record<string, unknown> | null;
                relationValue?: number;
            }>).detail;
            const playerCountryName = String(
                selectedCountry?.country ||
                countryDetail?.country ||
                countryDetail?.nama_negara ||
                countryDetail?.name_id ||
                ''
            );
            if (
                !detail?.pathId ||
                !detail.senderCountry ||
                !detail.targetCountry ||
                !detail.targetCountrySlug ||
                !areSameWarCountry(detail.senderCountry, playerCountryName)
            ) {
                return;
            }

            const coupTargetCountry = detail.targetCountry;
            const result = executeCoup({
                playerCountryName,
                targetCountryName: coupTargetCountry,
                targetCountrySlug: detail.targetCountrySlug,
                playerIdeology: String(countryDetail?.ideology || countryDetail?.ideologi || '').trim(),
                playerCountryDetail: countryDetail,
                targetCountryDetail: detail.targetCountryDetail,
                relationValue: detail.relationValue,
                updatePlayerCountryDetail: setCountryDetail,
            });
            const dateString = [
                currentDate.getFullYear(),
                String(currentDate.getMonth() + 1).padStart(2, '0'),
                String(currentDate.getDate()).padStart(2, '0'),
            ].join('-');
            if (!result.success) {
                console.info(`[Coup] Operation ${detail.pathId} failed on arrival:`, result.reasonKey);
                setNotifications(previous => [{
                    id: `coup-failed-${detail.pathId}`,
                    title: t('side_inbox.dynamicNotifications.coup.failedTitle'),
                    titleKey: 'side_inbox.dynamicNotifications.coup.failedTitle',
                    sender: t('side_inbox.dynamicNotifications.coup.sender'),
                    senderKey: 'side_inbox.dynamicNotifications.coup.sender',
                    message: t(`side_inbox.dynamicNotifications.coup.failedMessages.${result.reasonKey}`, result.reasonParams),
                    messageKey: `side_inbox.dynamicNotifications.coup.failedMessages.${result.reasonKey}`,
                    messageParams: result.reasonParams,
                    timestamp: dateString,
                    type: 'peringkat',
                    value: 0,
                    isRead: false,
                }, ...previous]);
                return;
            }

            setNotifications(previous => [{
                id: `coup-completed-${detail.pathId}`,
                title: t('side_inbox.dynamicNotifications.coup.successTitle'),
                titleKey: 'side_inbox.dynamicNotifications.coup.successTitle',
                sender: t('side_inbox.dynamicNotifications.coup.sender'),
                senderKey: 'side_inbox.dynamicNotifications.coup.sender',
                message: t('side_inbox.dynamicNotifications.coup.successMessage', {
                    target: getLocalizedCountryName(coupTargetCountry, language),
                    relationIncrease: result.relationIncrease,
                }),
                messageKey: 'side_inbox.dynamicNotifications.coup.successMessage',
                messageParams: {
                    target: coupTargetCountry,
                    relationIncrease: result.relationIncrease,
                },
                timestamp: dateString,
                type: 'peringkat',
                value: 0,
                isRead: false,
            }, ...previous]);
        };

        window.addEventListener('neosantara_kudeta_arrived', handleCoupArrival);
        return () => window.removeEventListener('neosantara_kudeta_arrived', handleCoupArrival);
    }, [countryDetail, currentDate, selectedCountry?.country, setCountryDetail]);

    // ICBM Target Selection Mode & Efek Keclap Putih
    const [isSelectingIcbmTarget, setIsSelectingIcbmTarget] = useState(false);
    const [icbmFlashEffect, setIcbmFlashEffect] = useState<{
        x: number;
        y: number;
        visible: boolean;
        targetName?: string;
    } | null>(null);

    useEffect(() => {
        const handleStartSelection = (event: any) => {
            setIsSelectingIcbmTarget(Boolean(event.detail?.active));
        };

        const handleExplosionFlash = (event: any) => {
            const detail = event.detail;
            if (detail) {
                setIcbmFlashEffect({
                    x: detail.x,
                    y: detail.y,
                    visible: true,
                    targetName: detail.targetName,
                });

                // Efek kilatan keclap putih berlangsung cepat lalu memudar
                setTimeout(() => {
                    setIcbmFlashEffect(prev => (prev ? { ...prev, visible: false } : null));
                }, 1200);

                setTimeout(() => {
                    setIcbmFlashEffect(null);
                }, 2000);
            }
        };

        window.addEventListener('start_icbm_target_selection', handleStartSelection);
        window.addEventListener('trigger_icbm_explosion_flash', handleExplosionFlash);

        const handleIcbmLaunched = (event: any) => {
            const detail = event?.detail;
            const playerCountryName = selectedCountry?.country ||
                countryDetail?.country ||
                countryDetail?.nama_negara ||
                countryDetail?.name_id ||
                '';

            // The defense action belongs only to an incoming strike against the player.
            if (!detail?.attackerCountry || !detail?.targetCountry || !areSameWarCountry(detail.targetCountry, playerCountryName, detail.targetIso, countryDetail?.iso)) {
                return;
            }

            const target = COUNTRIES_DATA.find((country) =>
                areSameWarCountry(country.country, detail.targetCountry, country.iso, detail.targetIso)
            );
            const targetCity = target?.capital || detail.targetCountry;
            const dateStr = detail.currentDate || (currentDate ? currentDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));

            setNotifications((previous) => [
                generateICBMNotification(detail.attackerCountry, targetCity, dateStr),
                ...previous,
            ]);
        };

        const handleIcbmStrikeArrived = (event: any) => {
            const detail = event?.detail;
            if (detail && detail.senderCountry && detail.targetCountry) {
                // Ketika selesai penyerangan dengan ICBM, hubungan bilateral kedua negara berubah ke 20 secara default
                setRelationSourceValue(detail.senderCountry, detail.targetCountry, 'icbm-strike', 20);
                if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('country_relations_updated'));
                }

                // ── LOGIKA SERANGAN BALASAN (COUNTER-ATTACK) ──
                // Jika serangan ICBM ini diluncurkan terlebih dahulu oleh USER:
                const playerCountryName = selectedCountry?.country ||
                    countryDetail?.country ||
                    countryDetail?.nama_negara ||
                    countryDetail?.name_id ||
                    '';

                const isUserAttacker = detail.isPlayerAttacker === true ||
                    areSameWarCountry(detail.senderCountry, playerCountryName, undefined, countryDetail?.iso);

                const isUserTarget = areSameWarCountry(detail.targetCountry, playerCountryName, undefined, countryDetail?.iso);

                // ── PENGURANGAN KEKUATAN MILITER AKIBAT LEDAKAN ICBM ──
                // 1. Jika user yang menyerang target: target kehilangan 30% kekuatan militernya
                if (isUserAttacker && !isUserTarget) {
                    const victimCountry = detail.targetCountry;
                    const victimIso = detail.targetIso;
                    const { reducedCount, losses } = applyIcbmMilitaryDamageToNpc(victimCountry, victimIso);

                    setNotifications(previous => [{
                        id: `notif-icbm-impact-${Date.now()}-${Math.random()}`,
                        title: t('side_inbox.dynamicNotifications.icbmImpact.attackerTitle'),
                        titleKey: 'side_inbox.dynamicNotifications.icbmImpact.attackerTitle',
                        sender: t('side_inbox.dynamicNotifications.icbmImpact.attackerSender'),
                        senderKey: 'side_inbox.dynamicNotifications.icbmImpact.attackerSender',
                        message: t('side_inbox.dynamicNotifications.icbmImpact.attackerMessage', {
                            country: getLocalizedCountryName(victimCountry, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.icbmImpact.attackerMessage',
                        messageParams: { country: victimCountry },
                        timestamp: currentDate ? currentDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
                        type: 'peringkat',
                        value: 20,
                        isRead: false,
                    }, ...previous]);

                    setResultModal({
                        isOpen: true,
                        title: t('game.warResultModal.icbmAttackerTitle', {
                            country: getLocalizedCountryName(victimCountry, language),
                        }),
                        titleKey: 'game.warResultModal.icbmAttackerTitle',
                        titleParams: { country: victimCountry },
                        message: t('game.warResultModal.icbmAttackerMessage', {
                            country: getLocalizedCountryName(victimCountry, language),
                        }),
                        messageKey: 'game.warResultModal.icbmAttackerMessage',
                        messageParams: { country: victimCountry },
                        losses,
                        type: 'success',
                        persistent: true,

                    });
                }

                // 2. Jika user yang menjadi target serangan ICBM: user kehilangan 15% kekuatan militernya
                if (isUserTarget) {
                    let userLosses: Array<{ unitKey: string; quantity: number }> = [];
                    if (setCountryDetail) {
                        setCountryDetail((prev: any) => {
                            if (!prev) return prev;
                            const { updatedDetail, losses } = applyWarLossesToUserArmada(prev, 0.15);
                            userLosses = losses;
                            return updatedDetail;
                        });
                    }

                    setNotifications(previous => [{
                        id: `notif-user-icbm-damage-${Date.now()}-${Math.random()}`,
                        title: t('side_inbox.dynamicNotifications.icbmImpact.defenderTitle'),
                        titleKey: 'side_inbox.dynamicNotifications.icbmImpact.defenderTitle',
                        sender: t('side_inbox.dynamicNotifications.icbmImpact.defenderSender'),
                        senderKey: 'side_inbox.dynamicNotifications.icbmImpact.defenderSender',
                        message: t('side_inbox.dynamicNotifications.icbmImpact.defenderMessage', {
                            country: getLocalizedCountryName(detail.senderCountry, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.icbmImpact.defenderMessage',
                        messageParams: { country: detail.senderCountry },
                        timestamp: currentDate ? currentDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
                        type: 'peringkat',
                        value: 50,
                        isRead: false,
                    }, ...previous]);

                    setResultModal({
                        isOpen: true,
                        title: t('game.warResultModal.icbmDefenderTitle'),
                        titleKey: 'game.warResultModal.icbmDefenderTitle',
                        message: t('game.warResultModal.icbmDefenderMessage', {
                            country: getLocalizedCountryName(detail.senderCountry, language),
                        }),
                        messageKey: 'game.warResultModal.icbmDefenderMessage',
                        messageParams: { country: detail.senderCountry },
                        losses: userLosses,
                        type: 'error',
                        persistent: true,

                    });
                }

                if (isUserAttacker) {
                    const victimCountry = detail.targetCountry;
                    const victimIso = detail.targetIso;
                    const targetHasIcbmStock = getCountryIcbmCount(victimCountry, victimIso) > 0;
                    const roll = Math.random();

                    // Peluang 50% untuk serangan balasan
                    const willCounterAttack = roll < 0.50;

                    if (willCounterAttack) {
                        const dateString = currentDate ? currentDate.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

                        if (targetHasIcbmStock) {
                            // 1. Serangan Balasan Menggunakan ICBM (Peluang 50% jika target memiliki ICBM)
                            consumeCountryIcbm(victimCountry, victimIso);
                            launchIcbmWarStrike({
                                attackerCountry: victimCountry,
                                targetCountry: playerCountryName,
                                attackerIso: victimIso,
                                targetIso: countryDetail?.iso,
                                currentDate: dateString,
                                isPlayerAttacker: false,
                            });

                            setNotifications(previous => [{
                                id: `notif-icbm-retaliation-${Date.now()}-${Math.random()}`,
                                title: t('side_inbox.dynamicNotifications.icbmImpact.retaliationTitle'),
                                titleKey: 'side_inbox.dynamicNotifications.icbmImpact.retaliationTitle',
                                sender: t('side_inbox.dynamicNotifications.icbmImpact.retaliationSender'),
                                senderKey: 'side_inbox.dynamicNotifications.icbmImpact.retaliationSender',
                                message: t('side_inbox.dynamicNotifications.icbmImpact.retaliationMessage', {
                                    attacker: getLocalizedCountryName(victimCountry, language),
                                    target: getLocalizedCountryName(playerCountryName, language),
                                }),
                                messageKey: 'side_inbox.dynamicNotifications.icbmImpact.retaliationMessage',
                                messageParams: { attacker: victimCountry, target: playerCountryName },
                                timestamp: dateString,
                                type: 'peringkat',
                                value: 10,
                                isRead: false,
                            }, ...previous]);
                        } else {
                            // 2. Jika tidak ada ICBM, peluang 50% berubah menjadi Invasi Konvensional Biasa.
                            // Masih terikat dengan sanksi dan embargo PBB jika tidak memiliki resolusi resmi dari PBB.
                            setNotifications(previous => [{
                                id: `notif-invasion-retaliation-${Date.now()}-${Math.random()}`,
                                title: t('side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationTitle'),
                                titleKey: 'side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationTitle',
                                sender: t('side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationSender'),
                                senderKey: 'side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationSender',
                                message: t('side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationMessage', {
                                    attacker: getLocalizedCountryName(victimCountry, language),
                                    target: getLocalizedCountryName(playerCountryName, language),
                                }),
                                messageKey: 'side_inbox.dynamicNotifications.icbmImpact.conventionalRetaliationMessage',
                                messageParams: { attacker: victimCountry, target: playerCountryName },
                                timestamp: dateString,
                                type: 'peringkat',
                                value: 10,
                                isRead: false,
                            }, ...previous]);

                            // Jalankan invasi melalui antrean perang map-system (memeriksa resolusi resmi PBB, sanksi pelanggaran, dan embargo)
                            window.dispatchEvent(new CustomEvent('start_war_animation', {
                                detail: {
                                    attacker: victimCountry,
                                    target: playerCountryName,
                                    isNpcWar: false, // Targetnya adalah pemain!
                                    resolutionViolationAuthorized: false,
                                },
                            }));
                        }
                    }
                }
            }
        };

        window.addEventListener('neosantara_icbm_strike_arrived', handleIcbmStrikeArrived);
        window.addEventListener('neosantara_icbm_launched', handleIcbmLaunched);

        return () => {
            window.removeEventListener('start_icbm_target_selection', handleStartSelection);
            window.removeEventListener('trigger_icbm_explosion_flash', handleExplosionFlash);
            window.removeEventListener('neosantara_icbm_strike_arrived', handleIcbmStrikeArrived);
            window.removeEventListener('neosantara_icbm_launched', handleIcbmLaunched);
        };
    }, [currentDate, countryDetail, selectedCountry?.country]);

    const [penelitianModalOpen, setPenelitianModalOpen] = useState(false);
    const [researchMainPageOpen, setResearchMainPageOpen] = useState(false);
    const [missionModalOpen, setMissionModalOpen] = useState(false);
    const [shopModalOpen, setShopModalOpen] = useState(false);
    const [shopInitialTab, setShopInitialTab] = useState<"neo" | "gems">("neo");
    const [loadGameOffer, setLoadGameOffer] = useState<LoadGameOfferItem | null>(null);
    const [playerDiamonds, setPlayerDiamonds] = useState<number>(0);

    // Sinkronisasi saldo diamond dari gameStateStorage saat client mounted & realtime event
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const loadSaveStr = sessionStorage.getItem('presiden_simulator_load_save');
            const newGameMarker = gameStateStorage.getItem('presiden_simulator_new_game');
            if (newGameMarker === '1') {
                gameStateStorage.setItem('player_diamonds', '0');
                setPlayerDiamonds(0);
            }

            const syncDiamonds = () => {
                const saved = gameStateStorage.getItem('player_diamonds');
                if (saved !== null) {
                    const parsed = parseInt(saved, 10);
                    if (!isNaN(parsed)) {
                        setPlayerDiamonds(parsed);
                        return;
                    }
                }
                setPlayerDiamonds(0);
            };

            if (loadSaveStr) {
                syncDiamonds();
                const rolledOffer = rollLoadGameOffer();
                if (rolledOffer) {
                    setLoadGameOffer(rolledOffer);
                }
            }

            const handleDiamondsUpdated = (e: any) => {
                if (e.detail?.diamonds !== undefined) {
                    setPlayerDiamonds(Number(e.detail.diamonds));
                } else {
                    syncDiamonds();
                }
            };

            const handleWalletNeoClaimed = (event: Event) => {
                const customEvent = event as CustomEvent<{ amount?: number }>;
                const claimedAmount = Number(customEvent.detail?.amount ?? 0);
                if (claimedAmount > 0) {
                    setCountryDetail((prev: typeof countryDetail) => {
                        if (!prev) return prev;
                        const currentAnggaran = Number(prev.anggaran) || 0;
                        return { ...prev, anggaran: currentAnggaran + claimedAmount };
                    });
                    // Paksa penulisan recovery snapshot sesi agar NEO yang baru dicairkan langsung aman
                    window.dispatchEvent(new CustomEvent('neosantara_force_recovery_snapshot'));
                }
            };

            window.addEventListener('player_diamonds_updated', handleDiamondsUpdated);
            window.addEventListener('wallet_neo_claimed', handleWalletNeoClaimed);
            window.addEventListener('storage', syncDiamonds);
            return () => {
                window.removeEventListener('player_diamonds_updated', handleDiamondsUpdated);
                window.removeEventListener('wallet_neo_claimed', handleWalletNeoClaimed);
                window.removeEventListener('storage', syncDiamonds);
            };
        }
    }, []);
    const [activeWarAnimation, setActiveWarAnimation] = useState<any>(null);
    const activeWarAnimationRef = useRef<any>(null);
    activeWarAnimationRef.current = activeWarAnimation;
    const warMapAttackerCountry = activeWarAnimation?.attacker || '';
    const warMapTargetCountry = activeWarAnimation?.target || '';
    const warMapTargetCityId = activeWarAnimation?.targetCityId || '';
    const warMapTargetCityLat = activeWarAnimation?.targetCityLat;
    const warMapTargetCityLng = activeWarAnimation?.targetCityLng;
    const warMapAttackerDetail = activeWarAnimation?.attackerCountryDetail;
    const warMapTargetDetail = activeWarAnimation?.targetCountryDetail;
    const userCountryDetailIso = countryDetail?.iso;
    const selectedCountryIso = selectedCountry?.iso;
    const userCountryDetailName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || countryDetail?.nama || selectedCountry?.country || '';

    const warMapAttacker = useMemo(() => {
        if (!warMapAttackerCountry) return null;
        const isUser = areSameWarCountry(
            warMapAttackerCountry,
            userCountryDetailName,
            undefined,
            userCountryDetailIso || selectedCountryIso
        );
        const baseDetail = warMapAttackerDetail || (isUser ? countryDetail : {});
        const capPoint = buildCapitalPoint(warMapAttackerCountry) || {
            country: warMapAttackerCountry,
            capital: warMapAttackerCountry,
            lat: 0,
            lng: 0,
        };
        return {
            ...baseDetail,
            ...capPoint,
        };
    }, [warMapAttackerCountry, warMapAttackerDetail, userCountryDetailName, userCountryDetailIso, selectedCountryIso]);

    const warMapTarget = useMemo(() => {
        if (!warMapTargetCountry) return null;
        const isUser = areSameWarCountry(
            warMapTargetCountry,
            userCountryDetailName,
            warMapTargetDetail?.iso,
            userCountryDetailIso || selectedCountryIso
        );
        const baseDetail = warMapTargetDetail || (isUser ? countryDetail : {});
        const capPoint = buildCapitalPoint(warMapTargetCountry) || {
            country: warMapTargetCountry,
            capital: warMapTargetCountry,
            lat: 0,
            lng: 0,
        };
        return {
            ...baseDetail,
            ...capPoint,
            ...(warMapTargetCityId ? {
                cityId: warMapTargetCityId,
                cityName: activeWarAnimationRef.current?.targetCityName,
                cityIsCapital: activeWarAnimationRef.current?.targetCityIsCapital,
                lat: warMapTargetCityLat,
                lng: warMapTargetCityLng,
            } : {}),
        };
    }, [warMapTargetCountry, warMapTargetDetail, warMapTargetCityId, warMapTargetCityLat, warMapTargetCityLng, userCountryDetailName, userCountryDetailIso, selectedCountryIso]);

    const [isWarAnalysisActive, setIsWarAnalysisActive] = useState(false);
    const isWarAnalysisActiveRef = useRef(false);
    const [isAttackerForcesModalOpen, setIsAttackerForcesModalOpen] = useState(false);
    const activeWarBattlePhaseRef = useRef<'travel' | 'impact' | 'comparison' | 'battle' | 'result'>('travel');
    const handleWarAnalysisVisibilityChange = useCallback((isVisible: boolean) => {
        const analysisIsVisible = isVisible &&
            activeWarAnimationRef.current?.shouldShowBattleAnalysis === true;
        if (isWarAnalysisActiveRef.current !== analysisIsVisible) {
            isWarAnalysisActiveRef.current = analysisIsVisible;
            setIsWarAnalysisActive(analysisIsVisible);
            if (analysisIsVisible) {
                setActiveMenu('Peta Taktis');
                setIsPresidentMenuOpen(false);
                setIsSaveModalOpen(false);
                setIsMapSettingsModalOpen(false);
                setIsRestartConfirmOpen(false);
                setCountryDetailModalOpen(false);
                setCountryDetailModalName(null);
                setCountryDetailModalCity(null);
                setCountryDetailModalCityId(null);
                setAiConstructionNavigation(null);
                setAutoBuildEmbassyState(false);
                setRequireEmbassyModalOpen(false);
                setRequireEmbassyPartner(null);
                setPlayerDetailModalOpen(false);
                setInboxModalOpen(false);
                setGiftModalOpen(false);
                setNewsModalOpen(false);
                setPenelitianModalOpen(false);
                setMissionModalOpen(false);
                setAparatConfirmState({ isOpen: false, notification: null });
                setHasilBubarkanState(previous => ({ ...previous, isOpen: false }));
                setTradeRejectionState(previous => ({ ...previous, isOpen: false }));
                setClosedTradeRejectionState(previous => ({ ...previous, isOpen: false }));
                setIsRatingWarningOpen(false);
                setIsKudetaOpen(false);
                setAnnexedModalData(previous => ({ ...previous, isOpen: false }));
                setResultModal(previous => ({ ...previous, isOpen: false }));
                setIsTutorialWelcomeOpen(false);
                setIsDialogTerbukaOpen(false);
            }
        }
    }, []);
    const handleWarBattlePhaseChange = useCallback((phase: 'travel' | 'impact' | 'comparison' | 'battle' | 'result') => {
        activeWarBattlePhaseRef.current = phase;
        if (phase === 'battle') {
            const pauseState = warPauseStateRef.current;
            warPauseStateRef.current = null;
            if (pauseState && !pauseState.wasPaused) {
                isPausedRef.current = false;
                setIsPaused(false);
                timeManagerRef.current?.setPaused(false);
            }
        }
    }, []);
    const [npcWarQueue, setNpcWarQueue] = useState<Array<{
        attacker: string;
        target: string;
        targetCityId?: string;
        targetCityName?: string;
        targetCityLat?: number;
        targetCityLng?: number;
        targetCityCountryIso?: string;
        targetCityIsCapital?: boolean;
        isNpcWar?: boolean;
        isPlayerAttack?: boolean;
        requestedInvasion?: boolean;
        requestedAttackRequestId?: string;
        isPbbCoalition?: boolean;
        isPlayerCoalitionProposer?: boolean;
        resolutionViolationAuthorized?: boolean;
        coalitionParticipants?: Array<{ name: string; iso: string }>;
        pbbLiberationCountry?: string;
        shouldShowBattleAnalysis?: boolean;
        isPlayerCoalitionAttacker?: boolean;
    }>>([]);
    const npcWarQueueRef = useRef(npcWarQueue);
    npcWarQueueRef.current = npcWarQueue;

    const isBilateralWarWithCountry = useCallback((
        partnerCountry: string,
        requestedAttackRequests: readonly RequestedAttackRecord[] = getRequestedAttackRequests()
    ): boolean => {
        const playerCountryName = getPlayerCountryIdentity(countryDetail);
        if (!playerCountryName || !partnerCountry) return false;

        const pairIsAtWar = (war: {
            attacker?: unknown;
            target?: unknown;
            coalitionParticipants?: unknown;
        }): boolean => {
            const attacker = typeof war.attacker === 'string' ? war.attacker : '';
            const target = typeof war.target === 'string' ? war.target : '';
            const coalitionNames = Array.isArray(war.coalitionParticipants)
                ? war.coalitionParticipants.flatMap(participant => {
                    if (!participant || typeof participant !== 'object') return [];
                    const name = (participant as { name?: unknown }).name;
                    return typeof name === 'string' && name.trim() ? [name] : [];
                })
                : [];
            const attackerSide = [attacker, ...coalitionNames].filter(Boolean);
            return (
                attackerSide.some(country => areSameWarCountry(country, playerCountryName)) &&
                areSameWarCountry(target, partnerCountry)
            ) || (
                attackerSide.some(country => areSameWarCountry(country, partnerCountry)) &&
                areSameWarCountry(target, playerCountryName)
            );
        };

        const activeWar = activeWarAnimationRef.current as {
            attacker?: unknown;
            target?: unknown;
            coalitionParticipants?: unknown;
        } | null;
        if (activeWar && pairIsAtWar(activeWar)) return true;
        if (npcWarQueueRef.current.some(war => pairIsAtWar(war))) return true;
        return requestedAttackRequests.some(request =>
            (request.status === 'pending' || request.status === 'in_progress') &&
            pairIsAtWar({
                attacker: request.attackerCountry,
                target: request.targetCountry,
            })
        );
    }, [countryDetail]);
    const isDiplomacyBlockedWithCountry = useCallback((partnerCountry: string): boolean =>
        isDiplomaticInteractionBlocked({
            playerUnderEmbargo: isCountryUnderEconomicEmbargo(getPlayerCountryIdentity(countryDetail)),
            partnerUnderEmbargo: isCountryUnderEconomicEmbargo(partnerCountry),
            bilateralWar: isBilateralWarWithCountry(partnerCountry),
        }), [countryDetail, isBilateralWarWithCountry]);

    const npcWarQueueRunningRef = useRef(false);

    useEffect(() => {
        cancelOrphanedRequestedAttackRequests();
    }, []);

    useEffect(() => {
        const handleStartWarAnimation = async (event: Event) => {
            let detail = (event as CustomEvent).detail;
            const requestedAttackRequestId = typeof detail?.requestedAttackRequestId === 'string'
                ? detail.requestedAttackRequestId
                : undefined;
            const resolveRequestedAttack = (
                outcome: 'completed' | 'failed' | 'cancelled'
            ) => {
                if (!detail?.requestedInvasion) return;
                resolveAttackRequest({
                    requestId: requestedAttackRequestId,
                    attackerCountry: detail.attacker,
                    targetCountry: detail.target,
                }, outcome);
            };
            const storedRequestedAttack = requestedAttackRequestId
                ? getRequestedAttackRequests().find(request => request.id === requestedAttackRequestId)
                : undefined;
            if (storedRequestedAttack && (
                storedRequestedAttack.status === 'completed' ||
                storedRequestedAttack.status === 'failed' ||
                storedRequestedAttack.status === 'cancelled' ||
                (detail.fromQueue !== true &&
                    (storedRequestedAttack.status === 'pending' || storedRequestedAttack.status === 'in_progress'))
            )) {
                console.warn('[WarAnimation] Duplicate or resolved requested attack ignored.', requestedAttackRequestId);
                return;
            }
            const returnUnengagedMilitaryAid = (
                aidDetail: Record<string, unknown>,
            ) => {
                const armySnapshot = aidDetail.committedArmySnapshot;
                const committedDetail = aidDetail.committedArmyDetail;
                if (aidDetail.troopsCommitted === true && armySnapshot && committedDetail) {
                    setCountryDetail((previous: Record<string, unknown> | null) =>
                        restoreCommittedArmyDeployment(previous, armySnapshot, committedDetail)
                    );
                } else if (aidDetail.troopsCommitted === true) {
                    console.error('[WarAnimation] Cannot return unengaged aid troops without both army snapshots.', {
                        supportCountry: aidDetail.attacker,
                        allyCountry: aidDetail.allyCountry || aidDetail.target,
                    });
                }
                const allyCountry = String(aidDetail.allyCountry || aidDetail.target || '').trim();
                const titleKey = 'side_inbox.dynamicNotifications.militaryAidLate.title';
                const senderKey = 'side_inbox.dynamicNotifications.militaryAidLate.sender';
                setNotifications(previous => [{
                    id: `military-aid-late-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    ...createInboxNotificationText(
                        'side_inbox.dynamicNotifications.militaryAidLate.message',
                        { allyCountry },
                        allyCountry
                            ? {}
                            : { allyCountry: 'side_inbox.dynamicNotifications.militaryAidLate.unknownAlly' },
                    ),
                    timestamp: currentDate.toISOString().slice(0, 10),
                    type: 'kepuasan',
                    value: 0,
                    isRead: false,
                }, ...previous]);
            };
            const isStandaloneMilitaryAid =
                detail?.isMilitaryAid === true &&
                detail?.isPeacekeeperDeploy !== true &&
                !activeWarAnimationRef.current;
            if (isStandaloneMilitaryAid) {
                const supportCountry = String(detail.attacker || '').trim();
                const aggressorCountry = String(detail.aggressorCountry || '').trim();
                const allyCountry = String(detail.allyCountry || detail.target || '').trim();
                if (!supportCountry || !aggressorCountry || !allyCountry) {
                    console.error('[WarAnimation] Military aid is missing its support, aggressor, or ally country.', {
                        supportCountry,
                        aggressorCountry,
                        allyCountry,
                    });
                    returnUnengagedMilitaryAid(detail);
                } else {
                    returnUnengagedMilitaryAid(detail);
                }
                return;
            }
            if (detail?.isPbbCoalition && hasActiveGlobalWarBan()) {
                console.warn('[WarAnimation] Global war ban active; refusing PBB coalition attack.');
                return;
            }
            if (typeof detail?.attacker !== 'string' || !detail.attacker.trim() ||
                typeof detail?.target !== 'string' || !detail.target.trim()) {
                console.error('[WarAnimation] Invalid attacker or target name', detail);
                resolveRequestedAttack('cancelled');
                return;
            }
            if (areSameWarCountry(
                detail.attacker,
                detail.target,
                detail.attackerCountryDetail?.iso,
                detail.targetCountryDetail?.iso
            )) {
                console.error('[WarAnimation] Blocked attack targeting the attacker country itself', {
                    attacker: detail.attacker,
                    target: detail.target,
                });
                resolveRequestedAttack('cancelled');
                return;
            }
            const approvedMandatesAtLaunch: ApprovedInvasionMandateSnapshot[] =
                Array.isArray(detail.approvedMandatesAtLaunch)
                    ? detail.approvedMandatesAtLaunch
                    : getApprovedInvasionMandatesSnapshot();
            const hasInvasionMandateAtLaunch = approvedMandatesAtLaunch.some(mandate =>
                mandate.status === 'passed' &&
                mandate.daysRemaining > 0 &&
                areSameWarCountry(mandate.proposerName, detail.attacker) &&
                areSameWarCountry(mandate.targetName, detail.target)
            );
            const currentSimulationDayPosition =
                getSimulationDayPosition() ?? currentDate.getTime() / (24 * 60 * 60 * 1000);
            const routeEstimate = estimateTravelTime(detail.attacker, detail.target, {
                diplomacyKind: 'serang-negara',
            });
            const travelStartedAtDayPosition = detail.fromQueue === true
                ? currentSimulationDayPosition
                : typeof detail.travelStartedAtDayPosition === 'number' &&
                    Number.isFinite(detail.travelStartedAtDayPosition)
                    ? detail.travelStartedAtDayPosition
                    : currentSimulationDayPosition;
            const travelDurationDays = detail.fromQueue !== true &&
                typeof detail.travelDurationDays === 'number' &&
                Number.isFinite(detail.travelDurationDays) &&
                detail.travelDurationDays > 0
                ? detail.travelDurationDays
                : routeEstimate?.days ?? MAX_TRAVEL_DAYS;
            detail = {
                ...detail,
                attackId: typeof detail.attackId === 'string' && detail.attackId
                    ? detail.attackId
                    : createWarAttackId(currentDate.toISOString().slice(0, 10)),
                attackDateAtLaunch: typeof detail.attackDateAtLaunch === 'string'
                    ? detail.attackDateAtLaunch
                    : currentDate.toISOString().slice(0, 10),
                travelStartedAtDayPosition,
                travelDurationDays,
                approvedMandatesAtLaunch,
                invasionMandateAtLaunch: hasInvasionMandateAtLaunch,
            };
            const playerCountryName = selectedCountry?.country ||
                countryDetail?.country ||
                countryDetail?.nama_negara ||
                countryDetail?.name_id ||
                countryDetail?.name_en ||
                countryDetail?.nama;
            const playerCountryIdentity: WarPartyIdentity | null = typeof playerCountryName === 'string'
                ? {
                    name: playerCountryName,
                    ...(typeof (selectedCountry?.iso || countryDetail?.iso) === 'string'
                        ? { iso: selectedCountry?.iso || countryDetail?.iso }
                        : {}),
                }
                : null;
            const pbbCoalitionParties: WarPartyIdentity[] = Array.isArray(detail.coalitionParticipants)
                ? detail.coalitionParticipants.flatMap((participant: unknown) => {
                    if (!participant || typeof participant !== 'object') return [];
                    const record = participant as Record<string, unknown>;
                    return typeof record.name === 'string'
                        ? [{
                            name: record.name,
                            ...(typeof record.iso === 'string' ? { iso: record.iso } : {}),
                        }]
                        : [];
                })
                : [];
            const attackingParties: WarPartyIdentity[] = [
                {
                    name: detail.attacker,
                    ...(typeof detail.attackerCountryDetail?.iso === 'string'
                        ? { iso: detail.attackerCountryDetail.iso }
                        : {}),
                },
                ...pbbCoalitionParties,
            ];
            const source = detail.isPbbCoalition === true
                ? 'pbb'
                : detail.troopsCommitted === true
                    ? 'player'
                    : 'ai';
            const isPlayerCoalitionAttacker = detail.isPbbCoalition === true &&
                shouldShowBattleAnalysis({
                    attackers: attackingParties,
                    targets: [],
                    playerCountry: playerCountryIdentity,
                    source: 'pbb',
                });
            let showBattleAnalysis = shouldShowBattleAnalysis({
                attackers: attackingParties,
                targets: [{
                    name: detail.target,
                    ...(typeof detail.targetCountryDetail?.iso === 'string'
                        ? { iso: detail.targetCountryDetail.iso }
                        : {}),
                }],
                playerCountry: playerCountryIdentity,
                source,
            });
            let isPlayerAttacker = detail.isMilitaryAid === true
                ? false
                : Boolean(playerCountryName) && (
                    detail.troopsCommitted === true ||
                    sameCountrySlug(detail.attackerCountryDetail?.country_slug, countryDetail?.country_slug) ||
                    areSameWarCountry(
                        detail.attacker,
                        playerCountryName || '',
                        detail.attackerCountryDetail?.iso,
                        selectedCountry?.iso || countryDetail?.iso
                    )
                ) || isPlayerCoalitionAttacker;
            let isPlayerDefender = (Boolean(playerCountryName) && areSameWarCountry(
                detail.target,
                playerCountryName || '',
                detail.targetCountryDetail?.iso,
                selectedCountry?.iso || countryDetail?.iso
            )) || sameCountrySlug(detail.targetCountryDetail?.country_slug, countryDetail?.country_slug)
               || Boolean(getStationedPeacekeeper(detail.target));
            const notifyPlayerOfIncomingAttack = () => {
                if (!isPlayerDefender) return;
                const incomingAttack = generateDiserangNotification(
                    detail.attacker,
                    currentDate.toISOString().slice(0, 10),
                    hasAnnexedTerritories(playerCountryName || ''),
                    'invasi'
                );
                setNotifications(previous => {
                    const hasExistingAlert = previous.some(notification =>
                        (notification as any).tradeType === 'diserang' &&
                        areSameWarCountry((notification as any).enemyCountry, detail.attacker) &&
                        notification.timestamp === incomingAttack.timestamp
                    );
                    return hasExistingAlert ? previous : [incomingAttack, ...previous];
                });
            };
            if (getStationedPeacekeeper(detail.target)) {
                showBattleAnalysis = true;
            }
            let isNpcWar = detail.isPbbCoalition === true
                ? !isPlayerDefender
                : !isPlayerAttacker && !isPlayerDefender;
            let isPlayerAttack =
                isPlayerAttacker &&
                !isPlayerDefender &&
                detail.requestedInvasion !== true &&
                detail.isNpcWar !== true &&
                detail.isPeacekeeperDeploy !== true;

            if (isPlayerAttack) {
                const activePlayerAttack = getActivePlayerAttack();
                if (activePlayerAttack && detail.fromQueue !== true) return;

                setMilitaryAttackRelation(detail.attacker, detail.target, 1);

                setActivePlayerAttack({
                    targetCountry: detail.target,
                    targetCityName: typeof detail.targetCityName === 'string'
                        ? detail.targetCityName
                        : undefined,
                    startedAt: detail.fromQueue === true && activePlayerAttack
                        ? activePlayerAttack.startedAt
                        : Date.now(),
                });
            }

            if (activeWarAnimationRef.current) {
                // Jika sedang ada perang aktif dan perang baru ini adalah bantuan militer (atau perang terhadap target yang sama),
                // gabungkan hanya jika konvoi bantuan diperkirakan tiba lebih dahulu.
                if (detail.isMilitaryAid === true || activeWarAnimationRef.current.isMilitaryAid === true) {
                    const currentActive = activeWarAnimationRef.current;
                    const incomingAid = detail.isMilitaryAid === true;
                    const aidDetail = detail.isMilitaryAid === true ? detail : currentActive;
                    const battleDetail = detail.isMilitaryAid === true ? currentActive : detail;
                    const aidAttackerCountry = String(aidDetail.attacker || '').trim();
                    const aidTargetCountry = String(aidDetail.allyCountry || aidDetail.target || '').trim();
                    if (!areSameWarCountry(aidTargetCountry, String(battleDetail.target || ''))) {
                        if (incomingAid) {
                            returnUnengagedMilitaryAid(aidDetail);
                            return;
                        }
                        notifyPlayerOfIncomingAttack();
                        setNpcWarQueue(previous => [...previous, { ...detail, isPlayerAttack }]);
                        return;
                    }
                    const expectedAggressorCountry = String(aidDetail.aggressorCountry || '').trim();
                    if (expectedAggressorCountry && !areSameWarCountry(
                        expectedAggressorCountry,
                        String(battleDetail.attacker || ''),
                    )) {
                        if (incomingAid) {
                            returnUnengagedMilitaryAid(aidDetail);
                            return;
                        }
                        notifyPlayerOfIncomingAttack();
                        setNpcWarQueue(previous => [...previous, { ...detail, isPlayerAttack }]);
                        return;
                    }
                    const currentDayPosition =
                        getSimulationDayPosition() ?? currentDate.getTime() / (24 * 60 * 60 * 1000);
                    const getRouteStartDayPosition = (route: Record<string, unknown>) => {
                        if (typeof route.travelStartedAtDayPosition === 'number' &&
                            Number.isFinite(route.travelStartedAtDayPosition)) {
                            return route.travelStartedAtDayPosition;
                        }
                        const launchDate = typeof route.attackDateAtLaunch === 'string'
                            ? new Date(route.attackDateAtLaunch)
                            : null;
                        if (!launchDate || !Number.isFinite(launchDate.getTime())) {
                            return currentDayPosition;
                        }
                        const today = new Date(currentDate.toISOString().slice(0, 10));
                        const elapsedCalendarDays = Math.max(
                            0,
                            Math.floor((today.getTime() - launchDate.getTime()) / (24 * 60 * 60 * 1000)),
                        );
                        return currentDayPosition - elapsedCalendarDays;
                    };
                    const aidTravelDays = typeof aidDetail.travelDurationDays === 'number' &&
                        Number.isFinite(aidDetail.travelDurationDays) &&
                        aidDetail.travelDurationDays > 0
                        ? aidDetail.travelDurationDays
                        : estimateTravelTime(aidAttackerCountry, aidTargetCountry)?.days ?? MAX_TRAVEL_DAYS;
                    const battleTravelDays = typeof battleDetail.travelDurationDays === 'number' &&
                        Number.isFinite(battleDetail.travelDurationDays) &&
                        battleDetail.travelDurationDays > 0
                        ? battleDetail.travelDurationDays
                        : estimateTravelTime(battleDetail.attacker, battleDetail.target)?.days ?? MAX_TRAVEL_DAYS;
                    const fallbackAidAttackerCoord = getCapitalCoord(aidAttackerCountry);
                    const fallbackAidTargetCoord = getCapitalCoord(aidTargetCountry);
                    const aidAttacker = buildCapitalPoint(aidAttackerCountry) || {
                        country: aidAttackerCountry,
                        capital: aidAttackerCountry,
                        lat: fallbackAidAttackerCoord?.lat ?? 0,
                        lng: fallbackAidAttackerCoord?.lng ?? 0,
                    };
                    const aidTarget = buildCapitalPoint(aidTargetCountry) || {
                        country: aidTargetCountry,
                        capital: aidTargetCountry,
                        lat: fallbackAidTargetCoord?.lat ?? 0,
                        lng: fallbackAidTargetCoord?.lng ?? 0,
                    };
                    const aidStartedAtDayPosition = getRouteStartDayPosition(aidDetail);
                    const battleHasImpacted =
                        activeWarBattlePhaseRef.current !== 'travel' ||
                        getRouteStartDayPosition(battleDetail) + battleTravelDays <= currentDayPosition;
                    if (!doesRouteArriveBefore(
                        aidStartedAtDayPosition,
                        aidTravelDays,
                        getRouteStartDayPosition(battleDetail),
                        battleTravelDays,
                    )) {
                        if (!incomingAid) {
                            notifyPlayerOfIncomingAttack();
                            setNpcWarQueue(previous => [...previous, { ...detail, isPlayerAttack }]);
                            return;
                        }
                        setActiveWarAnimation((previous: any) => previous ? ({
                            ...previous,
                            primaryWar: {
                                attacker: aidAttacker,
                                target: aidTarget,
                                isMilitaryAid: true,
                                startedAtDayPosition: aidStartedAtDayPosition,
                                visualOnly: true,
                            },
                            ...(battleHasImpacted ? {} : {
                                lateMilitaryAid: {
                                    supportCountry: aidAttackerCountry,
                                    allyCountry: aidTargetCountry,
                                    troopsCommitted: aidDetail.troopsCommitted === true,
                                    committedArmySnapshot: aidDetail.committedArmySnapshot,
                                    committedArmyDetail: aidDetail.committedArmyDetail,
                                },
                            }),
                        }) : previous);
                        if (battleHasImpacted) {
                            returnUnengagedMilitaryAid(aidDetail);
                        }
                        return;
                    }
                    const aidCountryDetail = aidDetail.attackerCountryDetail;
                    const aidArmadaBreakdown = aidCountryDetail
                        ? getArmadaPowerSummary(aidCountryDetail).breakdown
                        : [];
                    const defenderBreakdown = battleDetail.targetCountryDetail
                        ? getArmadaPowerSummary(battleDetail.targetCountryDetail).breakdown
                        : [];
                    const combinedDefender = combineMilitaryAidWithDefender({
                        defenderDetail: battleDetail.targetCountryDetail,
                        defenderBreakdown,
                        aidBreakdown: aidArmadaBreakdown,
                        deploymentConfig: aidDetail.deployedUnitsConfig || {},
                        supportCountry: aidAttackerCountry,
                    });
                    const baseTargetPower = Number(battleDetail.targetPower);

                    setActiveWarAnimation((prev: any) => ({
                        ...prev,
                        ...aidDetail,
                        ...battleDetail,
                        attacker: battleDetail.attacker,
                        target: battleDetail.target,
                        attackerPower: battleDetail.attackerPower,
                        targetPower: (Number.isFinite(baseTargetPower) ? baseTargetPower : 0) +
                            combinedDefender.addedPower,
                        attackerCountryDetail: battleDetail.attackerCountryDetail,
                        targetCountryDetail: combinedDefender.detail,
                        militaryAidDefenderCountryDetail: battleDetail.targetCountryDetail,
                        militaryAidSupportCountry: aidAttackerCountry,
                        militaryAidCountryDetail: aidDetail.attackerCountryDetail,
                        militaryAidArmySnapshot: aidDetail.committedArmySnapshot,
                        militaryAidDeploymentConfig: aidDetail.deployedUnitsConfig,
                        isNpcWar: battleDetail.isNpcWar ?? isNpcWar,
                        isUserDefender: battleDetail.isUserDefender ?? isPlayerDefender,
                        isPlayerAttacker: battleDetail.isPlayerAttacker ?? isPlayerAttack,
                        isMilitaryAid: true,
                        shouldShowBattleAnalysis:
                            battleDetail.shouldShowBattleAnalysis === true ||
                            aidDetail.shouldShowBattleAnalysis === true ||
                            showBattleAnalysis,
                        primaryWar: {
                            attacker: aidAttacker,
                            target: aidTarget,
                            isMilitaryAid: true,
                            startedAtDayPosition: aidDetail.travelStartedAtDayPosition,
                        },
                    }));
                    return;
                }

                // Jangan batalkan animasi perang yang sedang berjalan, masukkan ke antrean!
                notifyPlayerOfIncomingAttack();
                setNpcWarQueue(previous => [...previous, { ...detail, isPlayerAttack }]);
                return;
            }

            const targetCity = resolveWarTargetCity(
                detail.target,
                detail.targetCityId,
                detail.targetCityName,
                isNpcWar || isPlayerDefender
            );
            const annexedTerritories = typeof window !== 'undefined'
                ? (window as Window & {
                    neosantara_annexed_countries?: Record<string, {
                        attackerCountry?: string;
                        attackerIso?: string;
                    }>;
                }).neosantara_annexed_countries || {}
                : {};
            const effectiveTargetCountry = resolveCountryPoolOwner(
                targetCity?.isPbbOccupied ? detail.target : targetCity?.ownerCountry || detail.target,
                annexedTerritories
            );
            if (!areSameWarCountry(effectiveTargetCountry, detail.target)) {
                detail.target = effectiveTargetCountry;
                isPlayerDefender = (Boolean(playerCountryName) && areSameWarCountry(
                    effectiveTargetCountry,
                    playerCountryName,
                    targetCity?.ownerIso,
                    selectedCountry?.iso || countryDetail?.iso
                )) || Boolean(getStationedPeacekeeper(effectiveTargetCountry));
                if (getStationedPeacekeeper(effectiveTargetCountry)) {
                    showBattleAnalysis = true;
                }
                isNpcWar = detail.isPbbCoalition === true
                    ? !isPlayerDefender
                    : !isPlayerAttacker && !isPlayerDefender;
                isPlayerAttack = isPlayerAttacker &&
                    !isPlayerDefender &&
                    detail.requestedInvasion !== true &&
                    detail.isNpcWar !== true;
                showBattleAnalysis = shouldShowBattleAnalysis({
                    attackers: attackingParties,
                    targets: [{
                        name: effectiveTargetCountry,
                        ...(targetCity?.ownerIso ? { iso: targetCity.ownerIso } : {}),
                    }],
                    playerCountry: playerCountryIdentity,
                    source,
                });
            }
            if (detail.requestedInvasion === true) {
                const attackerHasTerritory = getMapCities().some(city =>
                    areSameWarCountry(
                        getCurrentCityOwner(city),
                        detail.attacker,
                        getIsoForCountryName(getCurrentCityOwner(city)),
                        getIsoForCountryName(detail.attacker)
                    )
                );
                const targetStillOwnsRequestedCity = targetCity && areSameWarCountry(
                    targetCity.ownerCountry,
                    detail.target
                );
                if (!attackerHasTerritory || !targetStillOwnsRequestedCity) {
                    resolveRequestedAttack('cancelled');
                    npcWarQueueRunningRef.current = false;
                    return;
                }
            }

            const hasApprovedInvasionMandate = detail.invasionMandateAtLaunch === true;
            const unauthorizedAttackSanctionsApplied =
                detail.isPeacekeeperDeploy !== true &&
                (detail.unauthorizedAttackSanctionsApplied === true ||
                (Boolean(playerCountryName) &&
                areSameWarCountry(
                    detail.attacker,
                    playerCountryName || '',
                    detail.attackerCountryDetail?.iso,
                    selectedCountry?.iso || countryDetail?.iso
                ) &&
                isUnauthorizedInvasion({
                    attacker: detail.attacker,
                    target: detail.target,
                    isPbbCoalition: detail.isPbbCoalition === true,
                    approvedMandates: approvedMandatesAtLaunch,
                })));
            const resolutionViolationAuthorized = detail.resolutionViolationAuthorized === true;
            if (
                detail.isPeacekeeperDeploy !== true &&
                !detail.isPbbCoalition &&
                !isPlayerAttacker &&
                !hasApprovedInvasionMandate &&
                !resolutionViolationAuthorized &&
                Math.random() >= 0.25
            ) {
                npcWarQueueRunningRef.current = false;
                const titleKey = 'side_inbox.dynamicNotifications.pbb.unauthorizedAttackCancelledTitle';
                const senderKey = 'side_inbox.dynamicNotifications.pbb.sender';
                setNotifications(previous => [{
                    id: `notif-war-no-mandate-${Date.now()}`,
                    title: getDefaultInboxText(titleKey),
                    titleKey,
                    sender: getDefaultInboxText(senderKey),
                    senderKey,
                    ...createInboxNotificationText(
                        'side_inbox.dynamicNotifications.pbb.unauthorizedAttackCancelledMessage',
                        { attacker: detail.attacker, target: detail.target, chance: 25 }
                    ),
                    timestamp: currentDate.toISOString().slice(0, 10),
                    type: 'peringkat',
                    value: 100,
                    isRead: false,
                }, ...previous]);
                resolveRequestedAttack('cancelled');
                return;
            }
            if (isPlayerDefender) {
                notifyPlayerOfIncomingAttack();
            }
            if (
                unauthorizedAttackSanctionsApplied &&
                detail.unauthorizedAttackSanctionsApplied !== true
            ) {
                // Existing membership and diplomatic penalties remain separate from reactive proposals.
                const expelledOrganizations = expelCountryFromOrganizations(detail.attacker);
                if (expelledOrganizations.length > 0) {
                    setNotifications(previous => [{
                        id: `notif-organization-expulsion-${Date.now()}-${Math.random()}`,
                        title: t('side_inbox.dynamicNotifications.unapprovedInvasion.organizationTitle'),
                        titleKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.organizationTitle',
                        sender: t('side_inbox.dynamicNotifications.unapprovedInvasion.sender'),
                        senderKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.sender',
                        message: t('side_inbox.dynamicNotifications.unapprovedInvasion.organizationMessage', {
                            attacker: getLocalizedCountryName(detail.attacker, language),
                            target: getLocalizedCountryName(detail.target, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.organizationMessage',
                        messageParams: { attacker: detail.attacker, target: detail.target },
                        timestamp: currentDate.toISOString().slice(0, 10),
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    }, ...previous]);
                }

                // 3. Pencabutan Kursi Anggota Tidak Tetap Dewan Keamanan PBB
                const revokedCouncilMember = expelCountryFromSecurityCouncil(detail.attacker);
                if (revokedCouncilMember) {
                    setNotifications(previous => [{
                        id: `notif-dk-pbb-expulsion-${Date.now()}-${Math.random()}`,
                        title: t('side_inbox.dynamicNotifications.unapprovedInvasion.councilTitle'),
                        titleKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.councilTitle',
                        sender: t('side_inbox.dynamicNotifications.unapprovedInvasion.councilSender'),
                        senderKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.councilSender',
                        message: t('side_inbox.dynamicNotifications.unapprovedInvasion.councilMessage', {
                            attacker: getLocalizedCountryName(detail.attacker, language),
                            target: getLocalizedCountryName(detail.target, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.councilMessage',
                        messageParams: { attacker: detail.attacker, target: detail.target },
                        timestamp: currentDate.toISOString().slice(0, 10),
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    }, ...previous]);
                }

                // 3. Sanksi Hubungan Diplomatik Bertubi-tubi: Hubungan dengan SELURUH negara dunia hancur lebur
                const affectedCountries = applyInvasionRelationPenalty(detail.attacker, detail.target);
                setNotifications(previous => [{
                    id: `notif-unapproved-invasion-relations-${Date.now()}-${Math.random()}`,
                    title: t('side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsTitle'),
                    titleKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsTitle',
                    sender: t('side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsSender'),
                    senderKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsSender',
                    message: t('side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsMessage', {
                        attacker: getLocalizedCountryName(detail.attacker, language),
                        target: getLocalizedCountryName(detail.target, language),
                        affectedCountries,
                    }),
                    messageKey: 'side_inbox.dynamicNotifications.unapprovedInvasion.sanctionsMessage',
                    messageParams: { attacker: detail.attacker, target: detail.target, affectedCountries },
                    timestamp: currentDate.toISOString().slice(0, 10),
                    type: 'peringkat',
                    value: 30,
                    isRead: false,
                }, ...previous]);
            }

            if (
                detail.isPeacekeeperDeploy !== true &&
                detail.isMilitaryAid !== true &&
                playerCountryName &&
                areSameWarCountry(
                    detail.attacker,
                    playerCountryName,
                    detail.attackerCountryDetail?.iso,
                    selectedCountry?.iso || countryDetail?.iso
                )
            ) {
                setMilitaryAttackRelation(detail.attacker, detail.target, 1);
            }

            const COUNTRY_NAME_ALIASES: Record<string, string> = {
                brasil: 'brazil',
                tiongkok: 'china',
            };
            const normalizeCountryName = (name: unknown) => {
                const normalized = String(name || '')
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '');
                return COUNTRY_NAME_ALIASES[normalized] ?? normalized;
            };
            const getCountryLookupKeys = (countryName: string): Set<string> => {
                const keys = new Set([normalizeCountryName(countryName)]);
                const matchedPaths = Object.entries(countryPaths as Record<string, string>)
                    .filter(([name]) => normalizeCountryName(name) === normalizeCountryName(countryName))
                    .map(([, relativePath]) => relativePath);

                matchedPaths.forEach((relativePath) => {
                    const filename = relativePath.split(/[\\/]/).pop() || '';
                    const withoutExtension = filename.replace(/\.ts$/i, '');
                    keys.add(normalizeCountryName(withoutExtension.replace(/^\d+_/, '')));
                });

                return keys;
            };
            const userCountryNames = [
                countryDetail?.country,
                countryDetail?.nama_negara,
                countryDetail?.name_id,
                countryDetail?.name_en,
                countryDetail?.country_slug,
                selectedCountry?.country,
            ].map(normalizeCountryName).filter(Boolean);
            const findCountryDetail = (countryName: string, countries: any[]) => {
                const lookupKeys = getCountryLookupKeys(countryName);
                return countries.find((country: any) => {
                    const countryKeys = [
                        country?.country,
                        country?.nama_negara,
                        country?.name_id,
                        country?.name_en,
                        country?.country_slug,
                    ].map(normalizeCountryName);
                    const filename = String(country?.__fileName || '').split(/[\\/]/).pop() || '';
                    countryKeys.push(normalizeCountryName(filename.replace(/\.ts$/i, '').replace(/^\d+_/, '')));
                    return countryKeys.some((key) => key && lookupKeys.has(key));
                });
            };

            const isCountryRecord = (value: unknown): value is Record<string, any> =>
                Boolean(value && typeof value === 'object' && !Array.isArray(value));
            const resolveProvidedCountry = (countryName: string, provided: unknown) => {
                if (!isCountryRecord(provided)) return null;
                const candidateNames = [
                    provided.country,
                    provided.nama_negara,
                    provided.name_id,
                    provided.name_en,
                    provided.country_slug,
                ].map(normalizeCountryName).filter(Boolean);

                if (candidateNames.length === 0) {
                    return applyNpcCountrySimulationState({ ...provided, country: countryName });
                }
                const lookupKeys = getCountryLookupKeys(countryName);
                if (!candidateNames.some((name) => lookupKeys.has(name))) return null;
                return applyNpcCountrySimulationState(provided);
            };

            let countries: any[] | null = null;
            const resolveCountryDetail = (countryName: string, provided?: unknown) => {
                const suppliedDetail = resolveProvidedCountry(countryName, provided);
                if (suppliedDetail) return suppliedDetail;

                const normalizedName = normalizeCountryName(countryName);
                if (userCountryNames.includes(normalizedName) && countryDetail) {
                    return countryDetail;
                }

                if (!countries) return null;
                const countryRecord = findCountryDetail(countryName, countries);
                if (!countryRecord) return null;

                return applyNpcCountrySimulationState({
                    ...countryRecord,
                });
            };

            let attackerDetailData = resolveCountryDetail(detail.attacker, detail.attackerCountryDetail);
            let targetDetailData = resolveCountryDetail(detail.target, detail.targetCountryDetail);
            if (!attackerDetailData || !targetDetailData || detail.isPbbCoalition) {
                try {
                    countries = await fetchAllCountriesData();
                    attackerDetailData = attackerDetailData || resolveCountryDetail(detail.attacker, detail.attackerCountryDetail);
                    targetDetailData = targetDetailData || resolveCountryDetail(detail.target, detail.targetCountryDetail);
                } catch (error) {
                    console.warn('[WarAnimation] Unable to load country military data from API', error);
                }
            }

            if (!attackerDetailData) {
                attackerDetailData = applyNpcCountrySimulationState({
                    country: detail.attacker,
                    nama_negara: detail.attacker,
                    kekuatanMiliter: Number(detail.playerPower ?? detail.attackerPower ?? 75),
                });
            }
            if (!targetDetailData) {
                targetDetailData = applyNpcCountrySimulationState({
                    country: detail.target,
                    nama_negara: detail.target,
                    kekuatanMiliter: Number(detail.targetPower ?? 50),
                });
            }
            if (detail.isPbbCoalition && countries) {
                targetDetailData = resolveCountryDetail(detail.target, undefined) || targetDetailData;
            }

            const resolvedPlayerAttacker = sameCountrySlug(
                attackerDetailData.country_slug,
                countryDetail?.country_slug,
            );
            const resolvedPlayerDefender = sameCountrySlug(
                targetDetailData.country_slug,
                countryDetail?.country_slug,
            );
            if (resolvedPlayerAttacker || resolvedPlayerDefender) {
                isPlayerAttacker = isPlayerAttacker || resolvedPlayerAttacker;
                isPlayerDefender = isPlayerDefender || resolvedPlayerDefender;
                isNpcWar = detail.isPbbCoalition === true
                    ? !isPlayerDefender
                    : !isPlayerAttacker && !isPlayerDefender;
                isPlayerAttack = isPlayerAttacker &&
                    !isPlayerDefender &&
                    detail.requestedInvasion !== true &&
                    !isNpcWar;
            }

            if (detail.isPbbCoalition && Array.isArray(detail.coalitionParticipants)) {
                const coalitionProfiles = detail.coalitionParticipants
                    .map((participant: { name: string; iso: string }) =>
                        resolveCountryDetail(participant.name, undefined)
                    )
                    .filter((profile: Record<string, unknown> | null): profile is Record<string, unknown> => Boolean(profile));
                const forceSources = coalitionProfiles.length > 0
                    ? coalitionProfiles
                    : attackerDetailData
                        ? [attackerDetailData]
                        : [];
                if (forceSources.length !== detail.coalitionParticipants.length) {
                    console.warn('[PBBMilitaryOperation] Some participant force data could not be resolved', {
                        expected: detail.coalitionParticipants.length,
                        resolved: forceSources.length,
                    });
                }

                const coalitionArmada: Record<string, Record<string, number>> = {
                    darat: {},
                    laut: {},
                    udara: {},
                };
                let coalitionPower = 0;
                forceSources.forEach((profile: Record<string, unknown>) => {
                    const profileSummary = getArmadaPowerSummary(profile);
                    profileSummary.breakdown.forEach(unit => {
                        coalitionArmada[unit.groupId] ??= {};
                        coalitionArmada[unit.groupId][unit.dataKey] =
                            (coalitionArmada[unit.groupId][unit.dataKey] || 0) + Math.round(unit.quantity * 0.1);
                        coalitionPower += unit.totalPower * 0.1;
                    });

                    const profileArmada = profile.armada && typeof profile.armada === 'object'
                        ? profile.armada as Record<string, unknown>
                        : profile;
                    const groundForces = profileArmada.darat && typeof profileArmada.darat === 'object'
                        ? profileArmada.darat as Record<string, unknown>
                        : {};
                    const infantry = Number(
                        groundForces.pasukan_infanteri ??
                        profileArmada.pasukan_infanteri ??
                        profile.pasukan_infanteri
                    ) || convertBarakToSoldiers(Number(
                        groundForces.barak ??
                        profileArmada.barak ??
                        profile.barak ??
                        0
                    ));
                    if (infantry > 0) {
                        coalitionArmada.darat.pasukan_infanteri =
                            (coalitionArmada.darat.pasukan_infanteri || 0) + Math.round(infantry * 0.1);
                    }
                });

                attackerDetailData = {
                    ...attackerDetailData,
                    armada: coalitionArmada,
                    pbbCoalitionPower: Math.round(coalitionPower),
                    pbbCoalitionParticipants: detail.coalitionParticipants.map(
                        (participant: { name: string }) => participant.name
                    ),
                };
            }

            if (detail.isPeacekeeperDeploy === true) {
                setCountryDetailModalOpen(false);
                setCountryDetailModalName(null);
                setCountryDetailModalCity(null);
                setCountryDetailModalCityId(null);
                setPlayerDetailModalOpen(false);
            }

            if (showBattleAnalysis) {
                setIsPresidentMenuOpen(false);
                setCountryDetailModalOpen(false);
                setCountryDetailModalName(null);
                setCountryDetailModalCity(null);
                setCountryDetailModalCityId(null);
                setAiConstructionNavigation(null);
                setAutoBuildEmbassyState(false);
                setRequireEmbassyModalOpen(false);
                setRequireEmbassyPartner(null);
                setPlayerDetailModalOpen(false);
                setInboxModalOpen(false);
                setGiftModalOpen(false);
                setNewsModalOpen(false);
                setPenelitianModalOpen(false);
                setMissionModalOpen(false);
                setIsSaveModalOpen(false);
                setIsRestartConfirmOpen(false);
                setAparatConfirmState({ isOpen: false, notification: null });
                setHasilBubarkanState(previous => ({ ...previous, isOpen: false }));
                setTradeRejectionState(previous => ({ ...previous, isOpen: false }));
                setClosedTradeRejectionState(previous => ({ ...previous, isOpen: false }));
                setIsRatingWarningOpen(false);
                setIsKudetaOpen(false);
                setAnnexedModalData(previous => ({ ...previous, isOpen: false }));
                setResultModal(previous => ({ ...previous, isOpen: false }));
                setIsDialogTerbukaOpen(false);
                const pauseState = dialogPauseStateRef.current;
                dialogPauseStateRef.current = null;
                if (pauseState && !pauseState.wasPaused) {
                    isPausedRef.current = false;
                    setIsPaused(false);
                    timeManagerRef.current?.setPaused(false);
                }
            }

            const attackerPowerSummary = getArmadaPowerSummary(attackerDetailData);
            const targetPowerSummary = getArmadaPowerSummary(targetDetailData);
            if (process.env.NODE_ENV !== 'production') {
                console.debug('[WarForces] Target force pool resolved', {
                    target: detail.target,
                    owner: effectiveTargetCountry,
                    sourceCountry: targetDetailData.country || targetDetailData.nama_negara || targetDetailData.name_id,
                    power: targetPowerSummary.totals.totalPower,
                    armada: targetDetailData.armada,
                });
            }
            if (!countries) {
                try {
                    const data = await fetchAllCountriesData();
                    countries = data.filter((entry): entry is Record<string, unknown> => (
                        entry !== null && typeof entry === 'object' && !Array.isArray(entry)
                    ));
                } catch (error) {
                    console.error('[MarketEvents] Unable to load global production data for war event.', error);
                }
            }
            const marketStartDay = Math.floor(Date.UTC(
                currentDate.getFullYear(),
                currentDate.getMonth(),
                currentDate.getDate(),
            ) / 86_400_000);
            const marketProducers = countries
                ? getMarketProducers(countries, metadata)
                : [];
            const warMarketEvent = buildWarEvent(
                detail.attacker,
                detail.target,
                marketStartDay,
                marketProducers,
            );
            setCountryDetail((previous: Record<string, unknown> | null) => (
                previous ? registerMarketEvent(previous, warMarketEvent) : previous
            ));

            setIsWarAnalysisActive(false);

            // 1. Notifikasi Perang Antarnegara (AI vs AI) ke Inbox Pemain
            if (isNpcWar && !isPlayerDefender && !isPlayerAttacker) {
                const attackerCountryName = detail.attacker;
                const targetCountryName = detail.target;
                const currentDateStr = simulationDateString || currentDate.toISOString().slice(0, 10);
                const warNotifId = `notif-npc-war-${currentDateStr}-${detail.attackerIso || attackerDetailData?.iso || 'att'}-${detail.targetIso || targetDetailData?.iso || 'tgt'}`;

                setNotifications(previous => {
                    const hasExistingAlert = previous.some(n =>
                        n.id === warNotifId ||
                        (n.titleKey === 'side_inbox.dynamicNotifications.npcWar.title' &&
                         areSameWarCountry((n as any).attackerCountry, attackerCountryName) &&
                         areSameWarCountry((n as any).targetCountry, targetCountryName))
                    );
                    if (hasExistingAlert) return previous;

                    return [{
                        id: warNotifId,
                        title: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.title'),
                        titleKey: 'side_inbox.dynamicNotifications.npcWar.title',
                        sender: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.sender', {
                            attacker: attackerCountryName,
                        }),
                        senderKey: 'side_inbox.dynamicNotifications.npcWar.sender',
                        senderParams: { attacker: attackerCountryName },
                        message: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.message', {
                            attacker: attackerCountryName,
                            target: targetCountryName,
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.npcWar.message',
                        messageParams: { attacker: attackerCountryName, target: targetCountryName },
                        attackerCountry: attackerCountryName,
                        targetCountry: targetCountryName,
                        timestamp: currentDateStr,
                        type: 'peringkat',
                        value: 50,
                        isRead: false,
                    }, ...previous];
                });

                // 2. Jika target memiliki aliansi pertahanan aktif dengan pemain, picu permintaan bantuan sekutu
                const effectiveCountryDetail = countryDetail ||
                    (typeof window !== 'undefined' ? (window as any).neosantara_player_country_detail : null);
                const defenseAlliances = Array.isArray(effectiveCountryDetail?.defenseAlliances)
                    ? effectiveCountryDetail.defenseAlliances
                    : [];
                
                const hasActiveAlliance = defenseAlliances.some((ally: string) =>
                    areSameWarCountry(ally, targetCountryName, undefined, detail.targetIso || targetDetailData?.iso)
                );

                if (hasActiveAlliance) {
                    const resolvedPlayerCountry = getPlayerCountryIdentity(effectiveCountryDetail, '') || selectedCountry?.country || '';
                    const allyHelpRequest = createAllyHelpRequest({
                        playerCountry: resolvedPlayerCountry,
                        playerIso: effectiveCountryDetail?.iso,
                        defenseAlliances,
                        attackerCountry: attackerCountryName,
                        attackerIso: detail.attackerIso || attackerDetailData?.iso,
                        targetCountry: targetCountryName,
                        targetIso: detail.targetIso || targetDetailData?.iso,
                        attackerPower: Number(attackerDetailData?.pbbCoalitionPower) || attackerPowerSummary.totals.totalPower,
                        targetPower: targetPowerSummary.totals.totalPower,
                        currentDateStr: currentDateStr,
                        existingRequests: notifications as unknown as BantuanSekutuNotification[],
                    });

                    if (allyHelpRequest) {
                        setNotifications(prev => prev.some(n => n.id === allyHelpRequest.id)
                            ? prev
                            : [allyHelpRequest as unknown as NotificationMessage, ...prev]
                        );
                    }
                }
            }

            // Tambahkan kekuatan pasukan penjaga perdamaian (peacekeepers) pemain yang sedang bertugas di negara target
            const stationedPk = getStationedPeacekeeper(detail.target);
            const stationedPower = stationedPk ? stationedPk.power : getStationedPeacekeeperPower(detail.target);

            // Jika ada pasukan penjaga perdamaian (PBB) pemain yang sedang bertugas di negara target,
            // gabungkan armada pasukan pemain dengan armada negara sekutu (targetDetailData)
            if (stationedPk && stationedPk.deployedUnits) {
                const combinedArmada: Record<string, Record<string, number>> = {
                    darat: { ...(targetDetailData.armada?.darat || {}) },
                    laut: { ...(targetDetailData.armada?.laut || {}) },
                    udara: { ...(targetDetailData.armada?.udara || {}) },
                };

                // Ambil data armada user dari snapshot atau countryDetail
                const userSourceArmada = stationedPk.userArmadaSnapshot || countryDetail?.armada || {};

                for (const [unitKey, rawVal] of Object.entries(stationedPk.deployedUnits)) {
                    if (typeof rawVal === 'number' && rawVal > 0) {
                        // Tentukan unit ini masuk matra apa (darat, laut, udara)
                        let groupKey: 'darat' | 'laut' | 'udara' = 'darat';
                        if (['kapal_induk', 'kapal_induk_nuklir', 'kapal_destroyer', 'kapal_korvet', 'kapal_selam_nuklir', 'kapal_selam_regular', 'kapal_ranjau', 'kapal_logistik'].includes(unitKey)) {
                            groupKey = 'laut';
                        } else if (['jet_tempur_siluman', 'jet_tempur_interceptor', 'pesawat_pengebom', 'helikopter_serang', 'pesawat_pengintai', 'drone_intai_uav', 'drone_kamikaze', 'pesawat_angkut'].includes(unitKey)) {
                            groupKey = 'udara';
                        }

                        // Jika rawVal berupa persentase (1-100), hitung jumlah unit dari armada pemain
                        const userUnitTotal = Number(userSourceArmada?.[groupKey]?.[unitKey] || userSourceArmada?.[unitKey] || 0);
                        const quantityToAdd = userUnitTotal > 0 ? Math.round((userUnitTotal * rawVal) / 100) : rawVal;

                        combinedArmada[groupKey][unitKey] = (combinedArmada[groupKey][unitKey] || 0) + quantityToAdd;
                    }
                }

                targetDetailData = {
                    ...targetDetailData,
                    armada: combinedArmada,
                    hasPeacekeeperSupport: true,
                    peacekeeperCountry: playerCountryName || 'PBB',
                };
            }

            let militaryAidPower = 0;
            let militaryAidDefenderCountryDetail: unknown;
            if (isStandaloneMilitaryAid) {
                const supportCountry = String(detail.militaryAidSupportCountry || '');
                militaryAidDefenderCountryDetail = targetDetailData;
                const supportDetail = resolveCountryDetail(
                    supportCountry,
                    detail.militaryAidCountryDetail,
                );
                const aidBreakdown = supportDetail
                    ? getArmadaPowerSummary(supportDetail).breakdown
                    : [];
                const defenderBreakdown = getArmadaPowerSummary(targetDetailData).breakdown;
                const combinedDefender = combineMilitaryAidWithDefender({
                    defenderDetail: targetDetailData,
                    defenderBreakdown,
                    aidBreakdown,
                    deploymentConfig: detail.deployedUnitsConfig || {},
                    supportCountry,
                });
                if (combinedDefender.detail) {
                    targetDetailData = combinedDefender.detail;
                }
                militaryAidPower = combinedDefender.addedPower;
                showBattleAnalysis = true;
                isPlayerAttacker = false;
                isPlayerAttack = false;
                isNpcWar = true;

                const aidAttackerCoord = getCapitalCoord(supportCountry);
                const aidTargetCoord = getCapitalCoord(detail.target);
                detail.primaryWar = {
                    attacker: buildCapitalPoint(supportCountry) || {
                        country: supportCountry,
                        capital: supportCountry,
                        lat: aidAttackerCoord?.lat ?? 0,
                        lng: aidAttackerCoord?.lng ?? 0,
                    },
                    target: buildCapitalPoint(detail.target) || {
                        country: detail.target,
                        capital: detail.target,
                        lat: aidTargetCoord?.lat ?? 0,
                        lng: aidTargetCoord?.lng ?? 0,
                    },
                    isMilitaryAid: true,
                };
            }

            const effectiveTargetPower =
                targetPowerSummary.totals.totalPower + stationedPower + militaryAidPower;

            if (
                !isPlayerAttacker &&
                detail.isMilitaryAid !== true &&
                detail.isPeacekeeperDeploy !== true
            ) {
                window.dispatchEvent(new CustomEvent('neosantara_serang_negara_path', {
                    detail: {
                        pathId: `war-movement-${detail.attackId}`,
                        senderCountry: detail.attacker,
                        targetCountry: detail.target,
                        isPlayerAttacker: false,
                        trackOnly: true,
                    },
                }));
            }

            setActiveWarAnimation({
                ...detail,
                isNpcWar,
                isMilitaryAid: detail.isMilitaryAid === true,
                isPeacekeeperDeploy: detail.isPeacekeeperDeploy === true,
                targetCityId: targetCity?.cityId,
                targetCityName: targetCity?.cityName,
                targetCityLat: targetCity?.lat,
                targetCityLng: targetCity?.lng,
                targetCityCountryIso: targetCity?.countryIso,
                targetCityIsCapital: targetCity?.isCapital,
                attackerCountryDetail: attackerDetailData,
                targetCountryDetail: targetDetailData,
                ...(isStandaloneMilitaryAid
                    ? { militaryAidDefenderCountryDetail }
                    : {}),
                isUserDefender: isPlayerDefender,
                isPlayerAttacker: isPlayerAttack,
                unauthorizedAttackSanctionsApplied,
                invasionMandateAtLaunch: hasApprovedInvasionMandate,
                attackerPower: Number(attackerDetailData.pbbCoalitionPower) || attackerPowerSummary.totals.totalPower,
                targetPower: effectiveTargetPower,
                shouldShowBattleAnalysis: showBattleAnalysis,
                isPlayerCoalitionAttacker,
            });
            if (typeof detail.requestedAttackRequestId === 'string') {
                setRequestedAttackInProgress(detail.requestedAttackRequestId);
            }
        };
        const handlePauseGameTime = (event: Event) => {
            const source = (event as CustomEvent<{ source?: string }>).detail?.source;
            if (source === 'war' && !warPauseStateRef.current) {
                warPauseStateRef.current = { wasPaused: isPausedRef.current };
            }
            setIsPaused(true);
            if (timeManagerRef.current) {
                timeManagerRef.current.setPaused(true);
            }
        };
        const handlePbbMilitaryOperation = (event: Event) => {
            const operation = (event as CustomEvent<SecurityCouncilInvasionOperation>).detail;
            if (
                !operation?.resolutionId ||
                !operation.proposer?.name ||
                !operation.target?.name ||
                !Array.isArray(operation.participants)
            ) {
                console.error('[PBBMilitaryOperation] Invalid approved operation', operation);
                return;
            }
            if (hasActiveGlobalWarBan()) {
                console.warn('[PBBMilitaryOperation] Global war ban active; refusing military operation.', operation.resolutionId);
                return;
            }

            setNewsList(previous => {
                const news = createSecurityCouncilInvasionNews(operation);
                return [news, ...previous.filter(item => item.id !== news.id)];
            });

            const playerCountryName = selectedCountry?.country ||
                countryDetail?.country ||
                countryDetail?.nama_negara ||
                countryDetail?.name_id ||
                '';
            const targetsPlayer = Boolean(playerCountryName) && areSameWarCountry(
                operation.target.name,
                playerCountryName,
                operation.target.iso,
                selectedCountry?.iso || countryDetail?.iso
            );
            const operationForces = [
                operation.proposer,
                ...operation.participants,
            ].filter((participant, index, forces) =>
                participant?.name &&
                !areSameWarCountry(participant.name, operation.target.name, participant.iso, operation.target.iso) &&
                forces.findIndex(candidate =>
                    candidate?.name &&
                    areSameWarCountry(candidate.name, participant.name, candidate.iso, participant.iso)
                ) === index
            );
            const pbbLiberationCountry = operationForces.some(participant =>
                Boolean(playerCountryName) && areSameWarCountry(
                    participant.name,
                    playerCountryName,
                    participant.iso,
                    selectedCountry?.iso || countryDetail?.iso
                )
            ) ? playerCountryName : undefined;
            const attacks = [{
                attacker: operation.proposer.name,
                target: operation.target.name,
                attackerCountryDetail: {
                    country: operation.proposer.name,
                    iso: operation.proposer.iso,
                },
                targetCountryDetail: {
                    country: operation.target.name,
                    iso: operation.target.iso,
                },
                isNpcWar: !targetsPlayer,
                isPbbCoalition: true,
                isPlayerCoalitionProposer: Boolean(playerCountryName) && areSameWarCountry(
                    operation.proposer.name,
                    playerCountryName,
                    operation.proposer.iso,
                    selectedCountry?.iso || countryDetail?.iso
                ),
                coalitionParticipants: operationForces,
                pbbLiberationCountry,
            }];

            setNpcWarQueue(previous => [...previous, ...attacks]);
        };
        window.addEventListener('start_war_animation', handleStartWarAnimation);
        window.addEventListener('start_pbb_military_operation', handlePbbMilitaryOperation);
        window.addEventListener('pause_game_time', handlePauseGameTime);
        return () => {
            window.removeEventListener('start_war_animation', handleStartWarAnimation);
            window.removeEventListener('start_pbb_military_operation', handlePbbMilitaryOperation);
            window.removeEventListener('pause_game_time', handlePauseGameTime);
        };
    }, [countryDetail, selectedCountry?.country, selectedCountry?.iso]);

    useEffect(() => {
        if (activeWarAnimation || npcWarQueue.length === 0 || npcWarQueueRunningRef.current) return;

        const [nextWar, ...remainingWars] = npcWarQueue;
        if (!nextWar) return;
        if ((nextWar.isPbbCoalition || nextWar.requestedInvasion) && hasActiveGlobalWarBan()) {
            npcWarQueueRunningRef.current = false;
            setNpcWarQueue(remainingWars);
            if (nextWar.requestedInvasion === true) {
                resolveAttackRequest({
                    requestId: nextWar.requestedAttackRequestId,
                    attackerCountry: nextWar.attacker,
                    targetCountry: nextWar.target,
                }, 'cancelled');
            }
            return;
        }
        npcWarQueueRunningRef.current = true;
        setNpcWarQueue(remainingWars);
        window.dispatchEvent(new CustomEvent('start_war_animation', {
            detail: {
                ...nextWar,
                isNpcWar: nextWar.isPlayerAttack ? false : nextWar.isNpcWar ?? true,
                fromQueue: true,
            },
        }));
    }, [activeWarAnimation, npcWarQueue]);

    const [presidentRating, setPresidentRating] = useState<number>(50);
    const [kesejahteraan, setKesejahteraan] = useState<number>(50);
    const [militaryAidContext, setMilitaryAidContext] = useState<{
        allyCountry: string;
        attackerCountry: string;
        allyIso?: string;
        attackerIso?: string;
    } | null>(null);
    const [notifications, setNotificationsRaw] = useState<NotificationMessage[]>([]);
    const notificationDateRef = useRef('');
    const processedCovertNotificationsRef = useRef<{ countryIdentity: string; ids: Set<string> }>({
        countryIdentity: '',
        ids: new Set<string>(),
    });
    const processedAllyDefenseRequestsRef = useRef(new Set<string>());
    notificationDateRef.current = simulationDateString;
    // Gerbang pusat semua notifikasi inbox:
    // - 30% hari kosong (0 notif), 50% dapat 1 notif, 20% dapat 2 notif per hari simulasi
    // - Tidak ada notifikasi otomatis baru saat game paused.
    // - Notifikasi hasil aksi langsung pemain dikecualikan dari batas.
    const dailyQuotaRef = useRef<{ date: string; quota: number }>({ date: '', quota: 0 });
    const setNotifications = useCallback((action: React.SetStateAction<NotificationMessage[]>) => {
        startTransition(() => setNotificationsRaw(prev => {
            const next = typeof action === 'function'
                ? (action as (value: NotificationMessage[]) => NotificationMessage[])(prev)
                : action;
            const isExempt = (n: NotificationMessage) => {
                const tradeType = (n as NotificationMessage & { tradeType?: string }).tradeType;
                return /player|user|province|requested|self-|aid-|demo|demonstrasi|subsidi|harga|pajak/i.test(String(n.id)) ||
                n.priority === 'critical' ||
                String(n.id).startsWith('war-') ||
                String(n.id).startsWith('notif-invasion-sanctions-') ||
                [
                    'penawaran_hubungan_dagang',
                    'penawaran_pakta_non_agresi',
                    'penawaran_kontrak_penelitian',
                    'penawaran_aliansi_pertahanan',
                    'penawaran_kedutaan_besar',
                    'keanggotaan_organisasi_pbb',
                    'keanggotaan_organisasi_regional',
                ].includes(String(tradeType)) ||
                tradeType === 'diserang' ||
                tradeType === 'bantuan_sekutu' ||
                tradeType === 'demonstrasi_rakyat' ||
                tradeType === 'kebijakan_subsidi' ||
                tradeType === 'harga_barang_pokok' ||
                tradeType === 'perubahan_pajak';
            };
            const isPausedNow = isPausedRef.current ||
                (typeof window !== 'undefined' &&
                    Boolean((window as Window & { neosantara_is_paused?: boolean }).neosantara_is_paused));
            const today = notificationDateRef.current;
            // Tentukan kuota untuk hari ini jika belum ada (diundi sekali per hari)

            // logika persentase kemunculan notifikasi di inbox
            if (dailyQuotaRef.current.date !== today) {
                const roll = Math.random();
                // 40% → 0 notif, 50% → 1 notif, 10% → 2 notif
                const maxForDay = roll < 0.40 ? 0 : roll < 0.90 ? 1 : 2;
                dailyQuotaRef.current = { date: today, quota: maxForDay };
            }

            const alreadySent = prev.filter(n => !isExempt(n) && n.timestamp === today).length;
            let quota = Math.max(0, dailyQuotaRef.current.quota - alreadySent);
            const prevIds = new Set(prev.map(n => n.id));
            const result: NotificationMessage[] = [];
            const seenSanctionIds = new Set<string>();
            for (const n of next) {
                if (String(n.id).startsWith('notif-invasion-sanctions-')) {
                    if (prevIds.has(n.id) || seenSanctionIds.has(n.id)) continue;
                    seenSanctionIds.add(n.id);
                }
                if (!n || prevIds.has(n.id) || isExempt(n)) {
                    result.push(n);
                    continue;
                }
                if (isPausedNow || quota <= 0) continue;
                quota -= 1;
                result.push(n);
            }
            return pruneNotificationHistory(result.length === next.length ? next : result);
        }));
    }, []);
    const handleRequestAllyDefense = useCallback((notification: NotificationMessage) => {
        const attackNotification = notification as NotificationMessage & {
            tradeType?: string;
            enemyCountry?: string;
            allyHelpRequested?: boolean;
        };
        if (
            attackNotification.tradeType !== 'diserang' ||
            attackNotification.allyHelpRequested ||
            processedAllyDefenseRequestsRef.current.has(notification.id)
        ) return;

        const playerCountry = getPlayerCountryIdentity(countryDetail) ||
            selectedCountry?.country ||
            '';
        const attackerCountry = String(attackNotification.enemyCountry || '').trim();
        if (!playerCountry.trim() || !attackerCountry) return;
        const allies = getEligibleDefenseAllies(
            countryDetail?.defenseAlliances,
            playerCountry,
            attackerCountry,
        );
        const timestamp = simulationDateString || new Date().toISOString().slice(0, 10);
        const deployments = createAllyDefenseDeployments(
            allies,
            playerCountry,
            attackerCountry,
            notification.id,
        );
        const routableDeployments = deployments.filter(deployment => {
            const route = estimateTravelTime(deployment.senderCountry, deployment.targetCountry, {
                diplomacyKind: 'aid-delivery',
            });
            if (route) return true;
            console.error('[AllyDefense] Cannot create a troop route for ally.', deployment);
            return false;
        });
        if (routableDeployments.length === 0) return;

        processedAllyDefenseRequestsRef.current.add(notification.id);
        setNotifications(previous => [
            createAllyDefenseRequestNotification(
                notification.id,
                playerCountry,
                attackerCountry,
                routableDeployments.length,
                timestamp,
            ),
            ...previous.map(item => item.id === notification.id
                ? { ...item, allyHelpRequested: true }
                : item),
        ]);
        setCountryDetail((previous: Record<string, unknown> | null) => {
            if (!previous) return previous;
            const ongoing = Array.isArray(previous.ongoingMilitaryAidDeployments)
                ? previous.ongoingMilitaryAidDeployments
                : [];
            const knownIds = new Set(ongoing
                .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
                .map(item => item.id)
                .filter((id): id is string => typeof id === 'string'));
            return {
                ...previous,
                ongoingMilitaryAidDeployments: [
                    ...ongoing,
                    ...routableDeployments
                        .filter(deployment => !knownIds.has(deployment.id))
                        .map(deployment => ({ ...deployment, startDate: timestamp, status: 'in_transit' })),
                ],
            };
        });

        routableDeployments.forEach(deployment => {
            window.dispatchEvent(new CustomEvent('neosantara_diplomacy_path', {
                detail: {
                    pathId: deployment.id,
                    kind: 'aid-delivery',
                    aidType: 'military',
                    senderCountry: deployment.senderCountry,
                    targetCountry: deployment.targetCountry,
                    attackerCountry: deployment.attackerCountry,
                },
            }));
        });
    }, [countryDetail, selectedCountry?.country, setCountryDetail, setNotifications, simulationDateString]);

    useEffect(() => {
        const handleMilitaryAidArrival = (event: Event) => {
            const detail = (event as CustomEvent<
                Pick<AllyDefenseDeployment, 'id' | 'senderCountry' | 'targetCountry' | 'attackerCountry'> & {
                    aidType?: string;
                }
            >).detail;
            if (
                detail?.aidType !== 'military' ||
                !detail.id ||
                !detail.senderCountry ||
                !detail.targetCountry ||
                !detail.attackerCountry
            ) return;

            const arrivalDate = simulationDateString || new Date().toISOString().slice(0, 10);
            const arrival = createAllyDefenseArrivalNotification(detail, arrivalDate);
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const receivedIds = Array.isArray(previous.receivedMilitaryAidIds)
                    ? previous.receivedMilitaryAidIds.filter((id): id is string => typeof id === 'string')
                    : [];
                if (receivedIds.includes(detail.id)) return previous;
                const ongoing = Array.isArray(previous.ongoingMilitaryAidDeployments)
                    ? previous.ongoingMilitaryAidDeployments
                    : [];
                return {
                    ...previous,
                    receivedMilitaryAidIds: [...receivedIds, detail.id],
                    ongoingMilitaryAidDeployments: ongoing.filter(item =>
                        !item || typeof item !== 'object' ||
                        (item as Record<string, unknown>).id !== detail.id
                    ),
                    ongoingAidDeliveries: (Array.isArray(previous.ongoingAidDeliveries)
                        ? previous.ongoingAidDeliveries
                        : []).filter(item =>
                        !item || typeof item !== 'object' ||
                        (item as Record<string, unknown>).id !== detail.id
                    ),
                    alliedMilitarySupport: [
                        ...(Array.isArray(previous.alliedMilitarySupport) ? previous.alliedMilitarySupport : []),
                        {
                            id: detail.id,
                            allyCountry: detail.senderCountry,
                            attackerCountry: detail.attackerCountry,
                            arrivedAt: simulationDateString,
                        },
                    ],
                };
            });
            setNotifications(previous => previous.some(item => item.id === arrival.id)
                ? previous
                : [arrival, ...previous]);
        };

        window.addEventListener('neosantara_military_aid_arrived', handleMilitaryAidArrival);
        return () => window.removeEventListener('neosantara_military_aid_arrived', handleMilitaryAidArrival);
    }, [language, setCountryDetail, setNotifications, simulationDateString]);

    useEffect(() => {
        const handleCovertOperationArrival = async (event: Event) => {
            const detail = (event as CustomEvent<{
                pathId?: unknown;
                kind?: unknown;
                targetCountry?: unknown;
                operationTarget?: unknown;
                operationSucceeded?: unknown;
            }>).detail;
            if (
                typeof detail?.pathId !== 'string' ||
                typeof detail.targetCountry !== 'string' ||
                (detail.kind !== 'spionase' && detail.kind !== 'sabotase') ||
                typeof detail.operationSucceeded !== 'boolean'
            ) return;

            let operationSucceeded = detail.operationSucceeded;
            let losses: Awaited<ReturnType<typeof applySabotaseMiliterToTarget>> = [];
            let militaryReport: Awaited<ReturnType<typeof collectSpionaseMilitaryIntel>> = null;
            let economicReport: Awaited<ReturnType<typeof collectSpionaseEconomicIntel>> = null;
            const rawOperationTarget = typeof detail.operationTarget === 'string'
                ? detail.operationTarget
                : undefined;
            const operationTarget = detail.kind === 'spionase'
                ? normalizeSpionaseTargetId(rawOperationTarget)
                : normalizeSabotaseTargetId(rawOperationTarget);
            const normalizedOperationTarget = (operationTarget ?? rawOperationTarget ?? '').toLowerCase();
            const isMilitaryTarget = !rawOperationTarget ||
                operationTarget === 'pabrik_militer' ||
                (!operationTarget && (
                    normalizedOperationTarget.includes('militer') ||
                    normalizedOperationTarget.includes('pabrik')
                ));
            const isInfrastructureTarget = operationTarget === 'infrastruktur_energi' ||
                (!operationTarget && (
                    normalizedOperationTarget.includes('listrik') ||
                    normalizedOperationTarget.includes('energi') ||
                    normalizedOperationTarget.includes('infrastruktur')
                ));
            const isFoodProductionTarget = operationTarget === 'rantai_pasok' ||
                (!operationTarget && (
                    normalizedOperationTarget.includes('pangan') ||
                    normalizedOperationTarget.includes('sembako') ||
                    normalizedOperationTarget.includes('rantai_pasok')
                ));
            const isManufacturingTarget = operationTarget === 'manufaktur' ||
                (!operationTarget && normalizedOperationTarget.includes('manufaktur'));
            const isMilitaryIntelTarget = operationTarget === 'militer' ||
                (!operationTarget && (
                    normalizedOperationTarget.includes('militer') ||
                    normalizedOperationTarget.includes('pertahanan')
                ));
            const isEconomicIntelTarget = operationTarget === 'ekonomi' ||
                (!operationTarget && (
                    normalizedOperationTarget.includes('ekonomi') ||
                    normalizedOperationTarget.includes('anggaran')
                ));

            if (
                detail.kind === 'sabotase' &&
                operationSucceeded &&
                (isMilitaryTarget || isInfrastructureTarget || isFoodProductionTarget || isManufacturingTarget)
            ) {
                try {
                    losses = isFoodProductionTarget
                        ? await applySabotaseProduksiPanganToTarget(detail.targetCountry)
                        : isManufacturingTarget
                            ? await applySabotaseManufakturToTarget(detail.targetCountry)
                            : isInfrastructureTarget
                                ? await applySabotaseInfrastrukturToTarget(detail.targetCountry)
                                : await applySabotaseMiliterToTarget(detail.targetCountry);
                    operationSucceeded = losses.length > 0;
                } catch (error) {
                    console.error('[Sabotase] Failed to apply the operation effect on arrival.', error);
                    operationSucceeded = false;
                }
            }

            if (detail.kind === 'spionase' && operationSucceeded && isMilitaryIntelTarget) {
                try {
                    militaryReport = await collectSpionaseMilitaryIntel(detail.targetCountry);
                    operationSucceeded = militaryReport !== null;
                } catch (error) {
                    console.error('[SpionaseMiliter] Failed to collect the report when the operation arrived.', error);
                    operationSucceeded = false;
                }
            }

            if (detail.kind === 'spionase' && operationSucceeded && isEconomicIntelTarget) {
                try {
                    economicReport = await collectSpionaseEconomicIntel(detail.targetCountry);
                    operationSucceeded = economicReport !== null;
                } catch (error) {
                    console.error('[SpionaseEkonomi] Failed to collect the report when the operation arrived.', error);
                    operationSucceeded = false;
                }
            }

            const notification = detail.kind === 'spionase'
                ? generatePlayerSpionaseResultNotification(
                    detail.targetCountry,
                    operationSucceeded,
                    simulationDateString,
                    operationTarget,
                    militaryReport || undefined,
                    economicReport || undefined,
                )
                : generatePlayerSabotaseResultNotification(
                    detail.targetCountry,
                    operationSucceeded,
                    simulationDateString,
                    operationTarget,
                    losses.length > 0
                        ? losses.map(loss => `${loss.unitKey}: -${loss.lostQuantity}`).join(', ')
                        : undefined,
                );
            const notificationId = `player-covert-result-${detail.pathId}`;
            const uniqueNotification = { ...notification, id: notificationId };

            setNotifications(previous => previous.some(item => item.id === notificationId)
                ? previous
                : [uniqueNotification, ...previous]);
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const pending = Array.isArray(previous.pending_notifications)
                    ? previous.pending_notifications
                    : [];
                if (pending.some((item: unknown) =>
                    item !== null && typeof item === 'object' &&
                    (item as { id?: unknown }).id === notificationId
                )) return previous;
                return {
                    ...previous,
                    pending_notifications: [uniqueNotification, ...pending],
                };
            });
            window.dispatchEvent(new CustomEvent('neosantara_covert_operation_resolved', {
                detail: {
                    pathId: detail.pathId,
                    kind: detail.kind,
                    targetCountry: detail.targetCountry,
                    operationTarget,
                    operationSucceeded,
                    losses,
                    militaryReport,
                    economicReport,
                },
            }));
        };

        window.addEventListener('neosantara_covert_operation_arrived', handleCovertOperationArrival);
        return () => window.removeEventListener('neosantara_covert_operation_arrived', handleCovertOperationArrival);
    }, [setCountryDetail, setNotifications, simulationDateString]);

    const claimCovertNotification = useCallback((notificationId: string): boolean => {
        const countryIdentity = getWarCountryIdentity(getPlayerCountryIdentity(countryDetail));
        const storedIds = Array.isArray(countryDetail?.processed_covert_notification_ids)
            ? countryDetail.processed_covert_notification_ids.filter((id: unknown): id is string => typeof id === 'string')
            : [];
        if (processedCovertNotificationsRef.current.countryIdentity !== countryIdentity) {
            processedCovertNotificationsRef.current = {
                countryIdentity,
                ids: new Set(storedIds),
            };
        }
        const ids = processedCovertNotificationsRef.current.ids;
        if (ids.has(notificationId) || storedIds.includes(notificationId)) return false;
        ids.add(notificationId);
        return true;
    }, [countryDetail]);
    const applyIgnoredCovertNotification = useCallback((
        notification: NotificationMessage,
        trigger: 'ignored' | 'expired',
    ) => {
        const covertNotification = notification as NotificationMessage & {
            tradeType?: unknown;
            costEM?: unknown;
            targetCountry?: unknown;
            sabotaseType?: unknown;
        };
        if (
            !countryDetail ||
            (covertNotification.tradeType !== 'spionase' && covertNotification.tradeType !== 'sabotase') ||
            (typeof covertNotification.targetCountry === 'string' &&
                !areSameWarCountry(covertNotification.targetCountry, getPlayerCountryIdentity(countryDetail))) ||
            notification.isHandled ||
            notification.status === 'ignored' ||
            !claimCovertNotification(notification.id)
        ) return;

        const currentDateStr = simulationDateString;
        let resultNotification: NotificationMessage;

        if (covertNotification.tradeType === 'spionase') {
            const durationDays = rollEspionageDuration();
            const activeEffects = parseActiveEspionageEffects(countryDetail?.active_disaster_effects);
            const activeEffectsAtCurrentDate = activeEffects.filter(effect => {
                const elapsedDays = getElapsedGameDays(effect.startDate, currentDateStr);
                return elapsedDays !== null && elapsedDays < effect.durationDays;
            });
            const nextEffects = addEspionageEffect(activeEffectsAtCurrentDate, notification.id, currentDateStr, durationDays);
            const activeEffect = nextEffects[0];
            const wasAlreadyActive = activeEffectsAtCurrentDate.length > 0;
            const titleKey = 'side_inbox.dynamicNotifications.espionage.activeTitle';
            const senderKey = 'side_inbox.dynamicNotifications.espionage.activeSender';
            const messageKey = `side_inbox.dynamicNotifications.espionage.${wasAlreadyActive ? 'extendedMessage' : 'activeMessage'}`;
            const messageParams = { remainingDays: activeEffect.remainingDays };
            resultNotification = {
                id: `notif-covert-espionage-active-${encodeURIComponent(notification.id)}`,
                title: getDefaultInboxText(titleKey),
                titleKey,
                sender: getDefaultInboxText(senderKey),
                senderKey,
                message: getDefaultInboxText(messageKey, messageParams),
                messageKey,
                messageParams,
                timestamp: currentDateStr,
                type: 'peringkat',
                value: 0,
                isRead: false,
                priority: 'critical',
            };
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const existingIds = Array.isArray(previous.processed_covert_notification_ids)
                    ? previous.processed_covert_notification_ids.filter((id: unknown): id is string => typeof id === 'string')
                    : [];
                if (existingIds.includes(notification.id)) return previous;
                const pending = Array.isArray(previous.pending_notifications)
                    ? previous.pending_notifications
                    : [];
                const pendingNext = pending.some((entry: unknown) =>
                    entry !== null && typeof entry === 'object' &&
                    (entry as { id?: unknown }).id === resultNotification.id
                ) ? pending : [...pending, resultNotification];
                const previousDisasterEffects = Array.isArray(previous.active_disaster_effects)
                    ? previous.active_disaster_effects
                    : [];
                const expiredEspionageEffects = parseActiveEspionageEffects(previousDisasterEffects)
                    .filter(effect => {
                        const elapsedDays = getElapsedGameDays(effect.startDate, currentDateStr);
                        return elapsedDays === null || elapsedDays >= effect.durationDays;
                    })
                    .map(effect => ({
                        ...effect,
                        remainingDays: 0,
                        isHandled: true,
                        healthMultiplier: effect.multiplier,
                        militaryMultiplier: effect.multiplier,
                    }));
                return {
                    ...previous,
                    active_disaster_effects: [
                        ...previousDisasterEffects.filter((effect: unknown) =>
                                !effect || typeof effect !== 'object' ||
                                (effect as { effectType?: unknown }).effectType !== 'covert_spionage'
                        ),
                        ...expiredEspionageEffects,
                        ...addEspionageEffect(
                            activeEffectsAtCurrentDate,
                            notification.id,
                            currentDateStr,
                            durationDays,
                        ).map(effect => ({
                            ...effect,
                            isHandled: true,
                            healthMultiplier: effect.multiplier,
                            militaryMultiplier: effect.multiplier,
                        })),
                    ],
                    processed_covert_notification_ids: [...new Set([...existingIds, notification.id])],
                    pending_notifications: pendingNext,
                };
            });
            if (process.env.NODE_ENV !== 'production') {
                console.debug('[CovertEffects] Espionage activated', {
                    notificationId: notification.id,
                    trigger,
                    durationDays,
                    multiplier: 0.95,
                });
            }
        } else {
            const infrastructureSabotage = covertNotification.sabotaseType === 'infrastruktur';
            const infrastructureDamage = infrastructureSabotage
                ? calculateSabotaseInfrastructureDamage(countryDetail)
                : null;
            const breakdown = infrastructureSabotage
                ? []
                : getArmadaUnitBreakdown(countryDetail);
            const equipment = Object.fromEntries(
                breakdown.map(unit => [unit.dataKey, unit.quantity]),
            );
            const militaryLosses = infrastructureSabotage
                ? []
                : applySabotageLosses(equipment).losses;
            const unitUpdates = militaryLosses.map(loss => {
                const unit = breakdown.find(item => item.dataKey === loss.unitKey);
                return {
                    unitKey: loss.unitKey,
                    groupId: unit?.groupId || 'darat',
                    quantity: loss.remainingQuantity,
                };
            });
            const losses = infrastructureDamage?.losses || militaryLosses;
            const lossesMessage = losses.length > 0
                ? losses.map(loss => {
                    let unitTranslationKey: string;
                    if (!infrastructureSabotage) {
                        const unitKey = loss.unitKey === 'pasukan_infanteri' ? 'barak' : loss.unitKey;
                        unitTranslationKey = `navigation_defense_attack.units.${unitKey}`;
                    } else if (loss.unitKey.startsWith('pembangkit_listrik_')) {
                        unitTranslationKey = `navigation_electricity_grid.plantDescriptions.${loss.unitKey}`;
                    } else if (['litium', 'logam_tanah_jarang', 'bijih_besi'].includes(loss.unitKey)) {
                        unitTranslationKey = `side_inbox.dynamicNotifications.sabotage.infrastructureItems.${loss.unitKey}`;
                    } else {
                        unitTranslationKey = `navigation_electricity_grid.detail.buildings.${loss.unitKey}`;
                    }
                    const translatedUnit = t(unitTranslationKey);
                    return t('side_inbox.dynamicNotifications.sabotage.lossEntry', {
                        unit: translatedUnit && translatedUnit !== unitTranslationKey
                            ? translatedUnit
                            : t('game.warResultModal.unknownUnit'),
                        lost: loss.lostQuantity.toLocaleString(language),
                        remaining: loss.remainingQuantity.toLocaleString(language),
                    });
                }).join('; ')
                : infrastructureSabotage
                    ? t('side_inbox.dynamicNotifications.sabotage.noInfrastructureLosses')
                    : t('side_inbox.dynamicNotifications.sabotage.noMilitaryLosses');
            const titleKey = 'side_inbox.dynamicNotifications.sabotage.impactTitle';
            const senderKey = 'side_inbox.dynamicNotifications.sabotage.impactSender';
            const messageKey = `side_inbox.dynamicNotifications.sabotage.${infrastructureSabotage ? 'infrastructureResultMessage' : 'militaryResultMessage'}`;
            const messageParams = { losses: lossesMessage };
            resultNotification = {
                id: `notif-covert-sabotage-result-${encodeURIComponent(notification.id)}`,
                title: getDefaultInboxText(titleKey),
                titleKey,
                sender: getDefaultInboxText(senderKey),
                senderKey,
                message: getDefaultInboxText(messageKey, messageParams),
                messageKey,
                messageParams,
                sabotageResult: {
                    infrastructure: infrastructureSabotage,
                    losses,
                },
                timestamp: currentDateStr,
                type: 'kesejahteraan',
                value: 0,
                isRead: false,
                priority: 'critical',
            };
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const existingIds = Array.isArray(previous.processed_covert_notification_ids)
                    ? previous.processed_covert_notification_ids.filter((id: unknown): id is string => typeof id === 'string')
                    : [];
                if (existingIds.includes(notification.id)) return previous;
                const pending = Array.isArray(previous.pending_notifications)
                    ? previous.pending_notifications
                    : [];
                const pendingNext = pending.some((entry: unknown) =>
                    entry !== null && typeof entry === 'object' &&
                    (entry as { id?: unknown }).id === resultNotification.id
                ) ? pending : [...pending, resultNotification];
                const damagedCountry = infrastructureSabotage && infrastructureDamage
                    ? { ...previous, ...infrastructureDamage.updates }
                    : updateArmadaEquipmentCounts(previous, unitUpdates);
                return {
                    ...damagedCountry,
                    processed_covert_notification_ids: [...new Set([...existingIds, notification.id])],
                    pending_notifications: pendingNext,
                };
            });
            if (process.env.NODE_ENV !== 'production') {
                console.debug('[CovertEffects] Sabotage losses applied', {
                    notificationId: notification.id,
                    trigger,
                    losses,
                });
            }
        }

        setNotifications(previous => previous.map(item => item.id === notification.id
            ? { ...item, isHandled: true, status: 'ignored' }
            : item));
        if (trigger === 'ignored') {
            setInboxModalOpen(false);
        }
    }, [claimCovertNotification, countryDetail, setCountryDetail, setNotifications, simulationDateString]);
    useEffect(() => {
        if (!countryDetail) return;
        for (const notification of notifications) {
            const covertNotification = notification as NotificationMessage & {
                tradeType?: unknown;
                remainingResponseDays?: number;
                targetCountry?: unknown;
            };
            if (
                (covertNotification.tradeType !== 'spionase' && covertNotification.tradeType !== 'sabotase') ||
                (typeof covertNotification.targetCountry === 'string' &&
                    !areSameWarCountry(covertNotification.targetCountry, getPlayerCountryIdentity(countryDetail))) ||
                notification.isHandled ||
                notification.status === 'ignored'
            ) continue;
            const ageDays = getElapsedGameDays(notification.timestamp, simulationDateString);
            if (ageDays === null) {
                console.error('[CovertEffects] Invalid covert notification timestamp; expiry skipped.', {
                    notificationId: notification.id,
                    timestamp: notification.timestamp,
                });
                continue;
            }
            const remainingResponseDays = Math.max(0, COVERT_OPS_EFFECT_CONFIG.notificationExpiryDays - ageDays);
            if (remainingResponseDays === 0) {
                applyIgnoredCovertNotification(notification, 'expired');
            } else if (covertNotification.remainingResponseDays !== remainingResponseDays) {
                setNotifications(previous => previous.map(item => item.id === notification.id
                    ? { ...item, remainingResponseDays }
                    : item));
            }
        }
    }, [applyIgnoredCovertNotification, countryDetail, notifications, simulationDateString, setNotifications]);
    const submitSanctionsForWar = (
        war: {
            attacker: string;
            target: string;
            attackId?: string;
            attackDateAtLaunch?: string;
            isPbbCoalition?: boolean;
            approvedMandatesAtLaunch?: ApprovedInvasionMandateSnapshot[];
        },
        attackResult: WarSanctionAttackResult
    ) => {
        const playerCountryName = selectedCountry?.country ||
            countryDetail?.country ||
            countryDetail?.nama_negara ||
            countryDetail?.name_id ||
            '';
        const playerIsInvolved = Boolean(playerCountryName) && (
            areSameWarCountry(war.attacker, playerCountryName) ||
            areSameWarCountry(war.target, playerCountryName)
        );

        const sanctions = submitInvasionViolationSanctions(
            war.attacker,
            war.target,
            war.attackDateAtLaunch || currentDate.toISOString().slice(0, 10),
            'missing_military_resolution',
            {
                attackId: war.attackId,
                approvedMandates: war.approvedMandatesAtLaunch || [],
                isPbbCoalition: war.isPbbCoalition === true,
                attackResult,
            }
        );
        if (playerIsInvolved && sanctions.length > 0) {
            setNotifications(previous => [...sanctions, ...previous]);
        }
    };
    useEffect(() => {
        if (!countryDetail) return;
        const playerCountryName = getPlayerCountryIdentity(countryDetail);
        const playerEmbassies = Array.isArray(countryDetail.embassies) ? countryDetail.embassies : [];
        const removedEmbassies = Array.isArray(countryDetail.removedEmbassies)
            ? countryDetail.removedEmbassies.filter((country: unknown): country is string => typeof country === 'string')
            : [];
        const ongoingEmbassyConstructions = Array.isArray(countryDetail.ongoingEmbassyConstructions)
            ? countryDetail.ongoingEmbassyConstructions
            : [];
        const hasEmbassyOrConstruction = (partnerCountry: string) =>
            playerHasEmbassyWith(partnerCountry, playerEmbassies, playerCountryName, removedEmbassies) ||
            ongoingEmbassyConstructions.some((construction: unknown) => {
                if (!construction || typeof construction !== 'object') return false;
                const targetCountry = (construction as { targetCountry?: unknown }).targetCountry;
                return typeof targetCountry === 'string' && areSameWarCountry(targetCountry, partnerCountry);
            });

        const staleInboxIds = notifications.flatMap(notification => {
            const embassyNotification = notification as NotificationMessage & {
                tradeType?: string;
                partnerCountry?: string;
            };
            return embassyNotification.tradeType === 'penawaran_kedutaan_besar' &&
                typeof embassyNotification.partnerCountry === 'string' &&
            hasEmbassyOrConstruction(embassyNotification.partnerCountry)
                ? [notification.id]
                : [];
        });
        if (staleInboxIds.length > 0) {
            const staleIdSet = new Set(staleInboxIds);
            setNotifications(previous => previous.filter(notification => !staleIdSet.has(notification.id)));
        }

        const pendingNotifications: unknown[] = Array.isArray(countryDetail.pending_notifications)
            ? countryDetail.pending_notifications as unknown[]
            : [];
        const nextPendingNotifications = pendingNotifications.filter(notification => {
            if (!notification || typeof notification !== 'object') return true;
            const embassyNotification = notification as {
                tradeType?: unknown;
                partnerCountry?: unknown;
            };
            return embassyNotification.tradeType !== 'penawaran_kedutaan_besar' ||
                typeof embassyNotification.partnerCountry !== 'string' ||
            !hasEmbassyOrConstruction(embassyNotification.partnerCountry);
        });
        if (nextPendingNotifications.length !== pendingNotifications.length) {
            setCountryDetail((previous: Record<string, unknown> | null) => previous
                ? { ...previous, pending_notifications: nextPendingNotifications }
                : previous);
        }
    }, [countryDetail, notifications, setCountryDetail, setNotifications]);

    const [annexedModalData, setAnnexedModalData] = useState<{
        isOpen: boolean;
        countryName: string;
        attackerCountry: string;
    }>({
        isOpen: false,
        countryName: '',
        attackerCountry: '',
    });
    const processedReferendumsRef = useRef(new Set<string>());
    const electionScheduleTickRef = useRef<string | null>(null);
    useEffect(() => {
        const handleProvinceAction = async (event: Event) => {
            const detail = (event as CustomEvent<ProvinceActionEventDetail>).detail;
            if (!detail?.actionLabel || !detail.targetCountry || !detail.occupyingCountry) return;

            const timestamp = currentDate.toISOString().slice(0, 10);
            const senderParams = { country: detail.occupyingCountry };
            const senderParamKeys = detail.occupyingCountryParamKey
                ? { country: detail.occupyingCountryParamKey }
                : undefined;
            if (detail.actionId === 'beri_kemerdekaan') {
                try {
                    const releaseResult = await releaseAnnexedProvince({
                        detail,
                        contributionCache: annexedContributionRef.current,
                        updateCountryDetail: setCountryDetail,
                        adjustPlayerNetBalance: delta => setPlayerNetBalanceAdjustment(previous => previous + delta),
                        updateCountryColorOverrides: setCountryColorOverrides
                    });
                    const isPbbLiberation = releaseResult.wasPbbOccupied;
                    const titleKey = isPbbLiberation
                        ? 'side_inbox.dynamicNotifications.provinceIndependence.pbbTitle'
                        : detail.triggeredByReferendum
                            ? 'side_inbox.dynamicNotifications.provinceIndependence.referendumTitle'
                            : 'side_inbox.dynamicNotifications.provinceIndependence.restoredTitle';
                    const senderKey = isPbbLiberation
                        ? 'side_inbox.dynamicNotifications.provinceIndependence.pbbSender'
                        : 'side_inbox.dynamicNotifications.provinceActions.sender';
                    const messageKey = isPbbLiberation
                        ? 'side_inbox.dynamicNotifications.provinceIndependence.pbbMessage'
                        : detail.triggeredByReferendum
                            ? 'side_inbox.dynamicNotifications.provinceIndependence.referendumMessage'
                            : 'side_inbox.dynamicNotifications.provinceIndependence.restoredMessage';
                    const titleParams = { target: detail.targetCountry };
                    const messageParams: Record<string, string | number> = {
                        target: detail.targetCountry,
                    };
                    if (detail.triggeredByReferendum) {
                        messageParams.voteShare = detail.referendumVoteShare ?? detail.actionMessageParams?.voteShare ?? 0;
                    }
                    setNotifications(previous => [{
                        id: `province-independence-${Date.now()}`,
                        title: getDefaultInboxText(titleKey, titleParams),
                        titleKey,
                        titleParams,
                        sender: getDefaultInboxText(senderKey, senderParams),
                        senderKey,
                        senderParams,
                        ...(senderParamKeys ? { senderParamKeys } : {}),
                        message: getDefaultInboxText(messageKey, messageParams),
                        messageKey,
                        messageParams,
                        timestamp,
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    }, ...previous]);
                    return;
                } catch (error) {
                    console.error(`Failed to restore ${detail.targetCountry} independence:`, error);
                    if (detail.triggeredByReferendum) {
                        setCountryDetail((previous: Record<string, unknown> | null) => {
                            if (!previous) return previous;
                            const referendums = previous.provinceReferendums && typeof previous.provinceReferendums === 'object'
                                ? previous.provinceReferendums as Record<string, ProvinceReferendum>
                                : {};
                            const referendumEntry = Object.keys(referendums).find(
                                name => name.toLowerCase().trim() === detail.targetCountry.toLowerCase().trim()
                            );
                            if (!referendumEntry) return previous;
                            return {
                                ...previous,
                                provinceReferendums: {
                                    ...referendums,
                                    [referendumEntry]: {
                                        ...referendums[referendumEntry],
                                        status: 'failed'
                                    }
                                }
                            };
                        });
                    }
                    setNotifications(previous => [{
                        id: `province-independence-failed-${Date.now()}`,
                        title: getDefaultInboxText('side_inbox.dynamicNotifications.provinceIndependenceFailure.title'),
                        titleKey: 'side_inbox.dynamicNotifications.provinceIndependenceFailure.title',
                        sender: getDefaultInboxText('side_inbox.dynamicNotifications.provinceIndependenceFailure.sender', senderParams),
                        senderKey: 'side_inbox.dynamicNotifications.provinceIndependenceFailure.sender',
                        senderParams,
                        ...(senderParamKeys ? { senderParamKeys } : {}),
                        message: getDefaultInboxText('side_inbox.dynamicNotifications.provinceIndependenceFailure.message', {
                            target: detail.targetCountry,
                            error: error instanceof Error
                                ? error.message
                                : getDefaultInboxText('side_inbox.dynamicNotifications.provinceIndependenceFailure.unknownError'),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.provinceIndependenceFailure.message',
                        messageParams: {
                            target: detail.targetCountry,
                            error: error instanceof Error
                                ? error.message
                                : getDefaultInboxText('side_inbox.dynamicNotifications.provinceIndependenceFailure.unknownError'),
                        },
                        timestamp,
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    }, ...previous]);
                    return;
                }
                return;
            }

            const actionSucceeded = detail.actionSucceeded !== false;
            const titleParams: Record<string, string | number> = {};
            const titleParamKeys: Record<string, string> = {};
            let titleKey: string;
            if (detail.actionId === 'referendum_dimulai') {
                titleKey = 'side_inbox.dynamicNotifications.provinceActions.referendumStartedTitle';
            } else if (detail.actionId === 'referendum_ditolak') {
                titleKey = 'side_inbox.dynamicNotifications.provinceActions.referendumRejectedTitle';
            } else {
                titleKey = actionSucceeded
                    ? detail.actionMessageKey || detail.actionMessage
                        ? 'side_inbox.dynamicNotifications.provinceActions.actionSucceededTitle'
                        : 'side_inbox.dynamicNotifications.provinceActions.actionRecordedTitle'
                    : 'side_inbox.dynamicNotifications.provinceActions.actionFailedTitle';
                titleParams.action = '';
                titleParamKeys.action = `side_inbox.dynamicNotifications.provinceActions.actionNames.${detail.actionId}`;
            }
            const messageKey = detail.actionMessageKey || (
                actionSucceeded
                    ? 'side_inbox.dynamicNotifications.provinceActions.genericSucceededMessage'
                    : 'side_inbox.dynamicNotifications.provinceActions.genericFailedMessage'
            );
            const messageParams = detail.actionMessageParams || { target: detail.targetCountry };
            const senderKey = 'side_inbox.dynamicNotifications.provinceActions.sender';
            setNotifications(previous => [{
                id: `province-action-${detail.actionId}-${Date.now()}`,
                title: getDefaultInboxText(titleKey, titleParams),
                titleKey,
                titleParams,
                titleParamKeys,
                sender: getDefaultInboxText(senderKey, senderParams),
                senderKey,
                senderParams,
                ...(senderParamKeys ? { senderParamKeys } : {}),
                message: getDefaultInboxText(messageKey, messageParams),
                messageKey,
                messageParams,
                messageParamKeys: detail.actionMessageParamKeys,
                timestamp,
                type: 'peringkat',
                value: 100,
                isRead: false,
                provinceIncident: detail.provinceIncident
            }, ...previous]);
        };

        window.addEventListener(PROVINCE_ACTION_EVENT, handleProvinceAction);
        return () => window.removeEventListener(PROVINCE_ACTION_EVENT, handleProvinceAction);
    }, [currentDate]);

    useEffect(() => {
        if (!countryDetail || !Number.isFinite(currentDate.getTime())) return;
        const referendums = countryDetail.provinceReferendums;
        if (!referendums || typeof referendums !== 'object') return;

        Object.entries(referendums as Record<string, ProvinceReferendum>).forEach(([targetCountry, referendum]) => {
            if (!hasProvinceReferendumEnded(referendum, currentDate)) return;
            const referendumKey = `${targetCountry.toLowerCase().trim()}-${referendum.openedAt}`;
            if (processedReferendumsRef.current.has(referendumKey)) return;
            processedReferendumsRef.current.add(referendumKey);

            const result = resolveProvinceReferendum(referendum.crackdownIncidents);
            setCountryDetail((previous: Record<string, unknown> | null) => {
                if (!previous) return previous;
                const currentReferendums = previous.provinceReferendums && typeof previous.provinceReferendums === 'object'
                    ? previous.provinceReferendums as Record<string, ProvinceReferendum>
                    : {};
                const currentEntry = Object.keys(currentReferendums).find(
                    name => name.toLowerCase().trim() === targetCountry.toLowerCase().trim()
                );
                if (!currentEntry || !hasProvinceReferendumEnded(currentReferendums[currentEntry], currentDate)) {
                    return previous;
                }

                if (result.approved) {
                    return {
                        ...previous,
                        provinceReferendums: {
                            ...currentReferendums,
                            [currentEntry]: {
                                ...currentReferendums[currentEntry],
                                status: 'processing',
                                independenceVoteShare: result.independenceVoteShare
                            }
                        }
                    };
                }

                const nextReferendums = { ...currentReferendums };
                delete nextReferendums[currentEntry];
                const tensions = previous.provinceTensions && typeof previous.provinceTensions === 'object'
                    ? previous.provinceTensions as Record<string, unknown>
                    : {};
                const tensionEntry = Object.keys(tensions).find(
                    name => name.toLowerCase().trim() === targetCountry.toLowerCase().trim()
                ) || targetCountry;
                return {
                    ...previous,
                    provinceReferendums: nextReferendums,
                    provinceTensions: { ...tensions, [tensionEntry]: 70 }
                };
            });

            if (result.approved) {
                window.dispatchEvent(new CustomEvent(PROVINCE_ACTION_EVENT, {
                    detail: {
                        actionId: 'beri_kemerdekaan',
                        actionLabel: 'Referendum Kemerdekaan',
                        targetCountry,
                        occupyingCountry: countryDetail.country || countryDetail.nama ||
                            getDefaultInboxText('side_inbox.dynamicNotifications.provinceActions.defaultCountryName'),
                        occupyingCountryParamKey: countryDetail.country || countryDetail.nama
                            ? undefined
                            : 'side_inbox.dynamicNotifications.provinceActions.defaultCountryName',
                        actionSucceeded: true,
                        actionMessageKey: 'side_inbox.dynamicNotifications.provinceActions.referendumApprovedMessage',
                        actionMessageParams: {
                            voteShare: result.independenceVoteShare,
                            target: targetCountry,
                        },
                        triggeredByReferendum: true,
                        referendumVoteShare: result.independenceVoteShare
                    } satisfies ProvinceActionEventDetail
                }));
            } else {
                window.dispatchEvent(new CustomEvent(PROVINCE_ACTION_EVENT, {
                    detail: {
                        actionId: 'referendum_ditolak',
                        actionLabel: 'Hasil Referendum',
                        targetCountry,
                        occupyingCountry: countryDetail.country || countryDetail.nama ||
                            getDefaultInboxText('side_inbox.dynamicNotifications.provinceActions.defaultCountryName'),
                        occupyingCountryParamKey: countryDetail.country || countryDetail.nama
                            ? undefined
                            : 'side_inbox.dynamicNotifications.provinceActions.defaultCountryName',
                        actionSucceeded: true,
                        actionMessageKey: 'side_inbox.dynamicNotifications.provinceActions.referendumRejectedMessage',
                        actionMessageParams: {
                            voteShare: result.independenceVoteShare,
                            target: targetCountry,
                        },
                    } satisfies ProvinceActionEventDetail
                }));
            }
        });
    }, [countryDetail, currentDate]);
    const [resultModal, setResultModal] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        titleKey?: string;
        titleParams?: Record<string, string | number>;
        messageKey?: string;
        messageParams?: Record<string, string | number>;
        messageParamKeys?: Record<string, string>;
        losses?: Array<{ unitKey: string; quantity: number }>;
        attackerParty?: { name: string; iso?: string; losses: Array<{ unitKey: string; quantity: number }> };
        targetParty?: { name: string; iso?: string; losses: Array<{ unitKey: string; quantity: number }> };
        type?: 'success' | 'error' | 'info';
        compact?: boolean;
        persistent?: boolean;
        hideLosses?: boolean;
    }>({
        isOpen: false,
        title: '',
        message: '',
        type: 'success'
    });
    const translatedResultModalContent = (
        titleKey: string,
        messageKey: string,
        messageParams: Record<string, string | number> = {},
        titleParams: Record<string, string | number> = {},
        messageParamKeys: Record<string, string> = {},
    ) => ({
        title: getDefaultInboxText(titleKey, titleParams),
        titleKey,
        titleParams,
        message: getDefaultInboxText(messageKey, messageParams),
        messageKey,
        messageParams,
        messageParamKeys,
    });

    // Confirmation & war result modals remain visible until the player closes them manually.

    // Track triggers to prevent spamming notifications on every tick when index is in warning zone
    const [hasShownEarlyWarning, setHasShownEarlyWarning] = useState<{
        kepuasan: boolean;
        peringkat: boolean;
        kesejahteraan: boolean;
    }>({ kepuasan: false, peringkat: false, kesejahteraan: false });

    // Sync presidentRating state to countryDetail so simulation ticks always use the newest rating
    useEffect(() => {
        if (!countryDetail) return;
        if (countryDetail.presidentRating !== presidentRating) {
            setCountryDetail((prev: any) => {
                if (!prev || prev.presidentRating === presidentRating) return prev;
                return { ...prev, presidentRating };
            });
        }
    }, [presidentRating, countryDetail?.presidentRating]);

    const [isRatingWarningOpen, setIsRatingWarningOpen] = useState(false);
    const [hasShownRatingWarning, setHasShownRatingWarning] = useState(false);
    const [warningType, setWarningType] = useState<"peringkat" | "kepuasan" | "kesejahteraan">("peringkat");
    const [warningValue, setWarningValue] = useState<number>(50);

    const [isKudetaOpen, setIsKudetaOpen] = useState(false);
    const [kudetaType, setKudetaType] = useState<KudetaType>("peringkat");
    const [kudetaValue, setKudetaValue] = useState<number>(1);
    // Tampilkan modal peringatan ketika peringkat, kepuasan, atau kesejahteraan turun ke 10 atau kurang
    // Serta trigger notifikasi peringatan dini di inbox saat mencapai threshold (25-20-15)
    useEffect(() => {
        if (isPausedRef.current || (typeof window !== "undefined" && (window as any).neosantara_is_paused)) {
            return;
        }

        const kepuasanVal = countryDetail?.kepuasan ?? 50;
        const kesejahteraanVal = countryDetail?.kesejahteraan ?? 50;

        // Formatting date inline
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
        const day = String(currentDate.getDate()).padStart(2, '0');
        const currentDateStr = `${year}-${month}-${day}`;

        // 1. EARLY WARNING INBOX NOTIFICATIONS
        const nextEarlyWarning = { ...hasShownEarlyWarning };
        let hasNotificationUpdates = false;
        const newNotifs: NotificationMessage[] = [];

        // Kepuasan early warning (threshold <= 25, modal limit <= 10)
        if (kepuasanVal <= 25 && kepuasanVal > 10) {
            if (!hasShownEarlyWarning.kepuasan) {
                newNotifs.push(getKepuasanWarningMessage(kepuasanVal, currentDateStr));
                nextEarlyWarning.kepuasan = true;
                hasNotificationUpdates = true;
            }
        } else if (kepuasanVal > 25) {
            if (hasShownEarlyWarning.kepuasan) {
                nextEarlyWarning.kepuasan = false;
                hasNotificationUpdates = true;
            }
        }

        // Peringkat early warning (threshold <= 20, modal limit <= 10)
        if (presidentRating <= 20 && presidentRating > 10) {
            if (!hasShownEarlyWarning.peringkat) {
                newNotifs.push(getPeringkatWarningMessage(presidentRating, currentDateStr));
                nextEarlyWarning.peringkat = true;
                hasNotificationUpdates = true;
            }
        } else if (presidentRating > 20) {
            if (hasShownEarlyWarning.peringkat) {
                nextEarlyWarning.peringkat = false;
                hasNotificationUpdates = true;
            }
        }

        // Kesejahteraan early warning (threshold <= 15, modal limit <= 10)
        if (kesejahteraanVal <= 15 && kesejahteraanVal > 10) {
            if (!hasShownEarlyWarning.kesejahteraan) {
                newNotifs.push(getKesejahteraanWarningMessage(kesejahteraanVal, currentDateStr));
                nextEarlyWarning.kesejahteraan = true;
                hasNotificationUpdates = true;
            }
        } else if (kesejahteraanVal > 15) {
            if (hasShownEarlyWarning.kesejahteraan) {
                nextEarlyWarning.kesejahteraan = false;
                hasNotificationUpdates = true;
            }
        }

        if (hasNotificationUpdates) {
            setHasShownEarlyWarning(nextEarlyWarning);
            if (newNotifs.length > 0) {
                setNotifications(prev => [
                    ...newNotifs,
                    ...prev
                ]);
            }
        }

        // 2. CRITICAL MODAL WARNINGS & KUDETA (GAME OVER)
        let triggerWarning = false;
        let type: "peringkat" | "kepuasan" | "kesejahteraan" = "peringkat";
        let value = 50;

        // Cek Kudeta terlebih dahulu (titik didih di angka <= 1)
        if (presidentRating <= 1 || kepuasanVal <= 1 || kesejahteraanVal <= 1) {
            let kType: KudetaType = "peringkat";
            let kVal = presidentRating;
            if (kepuasanVal <= 1) {
                kType = "kepuasan";
                kVal = Math.round(kepuasanVal);
            } else if (kesejahteraanVal <= 1) {
                kType = "kesejahteraan";
                kVal = Math.round(kesejahteraanVal);
            }

            setKudetaType(kType);
            setKudetaValue(kVal);
            setIsKudetaOpen(true);
            setIsPaused(true);
            if (timeManagerRef.current) {
                timeManagerRef.current.setPaused(true);
            }
            return;
        }

        if (presidentRating <= 10) {
            triggerWarning = true;
            type = "peringkat";
            value = presidentRating;
        } else if (kepuasanVal <= 10) {
            triggerWarning = true;
            type = "kepuasan";
            value = Math.round(kepuasanVal);
        } else if (kesejahteraanVal <= 10) {
            triggerWarning = true;
            type = "kesejahteraan";
            value = Math.round(kesejahteraanVal);
        }

        if (triggerWarning) {
            if (!hasShownRatingWarning) {
                setWarningType(type);
                setWarningValue(value);
                setIsRatingWarningOpen(true);
                setHasShownRatingWarning(true);

                // 🔥 HENTIKAN PAKSA SIMULATION CALENDAR / CLOCK
                setIsPaused(true);
                if (timeManagerRef.current) {
                    timeManagerRef.current.setPaused(true);
                }
            }
        } else {
            // Reset trigger jika semua indikator sudah aman di atas 10
            setHasShownRatingWarning(false);
        }
    }, [presidentRating, countryDetail?.kepuasan, countryDetail?.kesejahteraan, hasShownRatingWarning, hasShownEarlyWarning, currentDate]);

    // 🔥 Sync pending notifications from modals into inbox
    useEffect(() => {
        if (Array.isArray(countryDetail?.pending_notifications) && countryDetail.pending_notifications.length > 0) {
            const pending = countryDetail.pending_notifications;
            const inboxNotifications = pending.filter(
                (notification: unknown) => !isNonActionableUpdateNotification(notification),
            );
            if (inboxNotifications.length > 0) {
                setNotifications(prev => {
                    const existingIds = new Set(prev.map(n => n.id));
                    const uniqueNew: NotificationMessage[] = [];
                    for (const notif of inboxNotifications) {
                        if (!notif || !notif.id || existingIds.has(notif.id)) continue;
                        existingIds.add(notif.id);
                        uniqueNew.push(notif);
                    }
                    return uniqueNew.length > 0 ? [...uniqueNew, ...prev] : prev;
                });
            }
            const generatedNews: NewsItemData[] = [];
            const notificationCountry = String(
                countryDetail.country ||
                countryDetail.nama_negara ||
                countryDetail.nama ||
                selectedCountry?.country ||
                '',
            );
            for (const notification of pending) {
                const candidates: Array<NewsItemData | null> = [
                    generateDiplomacyNews(notification),
                    generateEconomyNews(notification),
                    generateMilitaryAchievementNews(notification),
                ];
                for (const item of candidates) {
                    if (item) generatedNews.push({ ...item, countryName: notificationCountry });
                }
            }
            if (generatedNews.length > 0) {
                setNewsList(previous => {
                    const existingIds = new Set(previous.map(item => item.id));
                    return [
                        ...generatedNews.filter(item => !existingIds.has(item.id)),
                        ...previous,
                    ];
                });
            }
            setCountryDetail((prev: any) => ({
                ...prev,
                pending_notifications: []
            }));
        }
    }, [countryDetail?.pending_notifications, countryDetail?.country, countryDetail?.nama_negara, countryDetail?.nama, selectedCountry?.country, setCountryDetail]);

    // Sinkronisasi Berita dari Pembangunan & Aksi AI NPC ke daftar Berita & Update Geopolitik
    useEffect(() => {
        const handleAiNewsUpdated = (e: Event) => {
            // Jika game sedang paused, jangan masukkan berita baru
            const isPaused = isPausedRef.current || (typeof window !== "undefined" && Boolean((window as any).neosantara_is_paused));
            if (isPaused) return;

            const detail = (e as CustomEvent)?.detail as NewsItemData | undefined;
            if (!detail || !detail.id) return;
            acknowledgeAiNews(detail.id);
            setNewsList(prev => {
                if (prev.some(item => item.id === detail.id)) return prev;
                return [detail, ...prev];
            });
        };

        if (typeof window !== "undefined") {
            window.addEventListener("neosantara:ai-news-updated", handleAiNewsUpdated);
            clearStoredAiNews();
            const pending = takePendingAiNews();
            if (pending.length > 0) {
                setNewsList(previous => {
                    const existingIds = new Set(previous.map(item => item.id));
                    const additions = pending.filter(item => !existingIds.has(item.id));
                    return additions.length > 0 ? [...additions, ...previous] : previous;
                });
            }
        }

        return () => {
            if (typeof window !== "undefined") {
                window.removeEventListener("neosantara:ai-news-updated", handleAiNewsUpdated);
            }
        };
    }, []);

    useEffect(() => {
        if (!countryDetail) return;
        if (isPausedRef.current || (typeof window !== "undefined" && (window as any).neosantara_is_paused)) {
            return;
        }
        const budget = Number(countryDetail.anggaran) || 0;
        const crisisActive = Boolean(countryDetail.economic_crisis_active);

        if (budget < 0 && !crisisActive) {
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const day = String(currentDate.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;
            setCountryDetail((prev: Record<string, unknown> | null) => {
                if (!prev || (Number(prev.anggaran) || 0) >= 0 || prev.economic_crisis_active) return prev;
                const eventNumber = (Number(prev.economic_crisis_event_count) || 0) + 1;
                const sourceCountry = String(prev.country || prev.nama || selectedCountry?.country || '').trim();
                const crisisNotification = generateEconomicCrisisNotification(
                    sourceCountry,
                    Number(prev.anggaran) || 0,
                    dateStr,
                    eventNumber,
                    sourceCountry
                        ? undefined
                        : 'side_inbox.dynamicNotifications.economicCrisis.unknownCountry',
                );
                const marketStartDay = Math.floor(Date.UTC(
                    currentDate.getFullYear(),
                    currentDate.getMonth(),
                    currentDate.getDate(),
                ) / 86_400_000);
                const crisisAffected = Object.fromEntries(
                    Object.entries(COMMODITY_CLASS).map(([commodity, commodityClass]) => [
                        commodity,
                        commodityClass === 'manufaktur' || commodityClass === 'olahan' ? -1 : -0.25,
                    ]),
                );
                return registerMarketEvent({
                    ...prev,
                    economic_crisis_active: true,
                    economic_crisis_event_count: eventNumber,
                    pending_notifications: [crisisNotification, ...(Array.isArray(prev.pending_notifications) ? prev.pending_notifications : [])],
                }, {
                    id: `economic-crisis:${dateStr}:${eventNumber}`,
                    kind: 'economic_crisis',
                    startDay: marketStartDay,
                    halfLifeDays: 30,
                    magnitude: 0.3,
                    affected: crisisAffected,
                    sourceCountries: sourceCountry ? [sourceCountry] : [],
                });
            });
        } else if (budget >= 0 && crisisActive) {
            setCountryDetail((prev: Record<string, unknown> | null) => (
                prev && (Number(prev.anggaran) || 0) >= 0 && prev.economic_crisis_active
                    ? { ...prev, economic_crisis_active: false }
                    : prev
            ));
        }
    }, [countryDetail?.anggaran, countryDetail?.economic_crisis_active, currentDate, selectedCountry?.country, setCountryDetail]);

    // --- TIMED WEEKLY TRADE OFFER NOTIFICATIONS (1-2 PER WEEK) ---
    useEffect(() => {
        if (!currentDate || !countryDetail) return;
        const gameStartStr = countryDetail.game_start_date as string | undefined;
        if (!gameStartStr) return;

        // Hitung selisih hari simulasi kalender
        const startParts = gameStartStr.split("-").map(Number);
        const startDate = new Date(startParts[0], startParts[1] - 1, startParts[2]);
        const currentOnlyDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
        const diffDays = Math.round((currentOnlyDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays < 7) return;

        // Cari index hari dalam seminggu (misal hari ke 3 dan 6 memicu)
        const dayInWeek = diffDays % 7;
        const currentWeekIndex = Math.floor(diffDays / 7);

        // Track last notification sent days to prevent duplicate sends on the same day
        const globalLastSentDay = Number(countryDetail.last_trade_notification_day ?? -1);
        if (diffDays === globalLastSentDay) return;

    }, [currentDate, countryDetail, setCountryDetail]);

    // Clear the previous year's inbox and news when simulation time rolls into January 1.
    useEffect(() => {
        if (!currentDate) return;

        const currentYear = currentDate.getFullYear();
        const currentMonth = currentDate.getMonth();
        const currentDay = currentDate.getDate();
        const currentDateKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(currentDay).padStart(2, '0')}`;
        const previousDateKey = lastObservedNewsResetDateRef.current;
        lastObservedNewsResetDateRef.current = currentDateKey;

        if (
            !previousDateKey ||
            currentMonth !== 0 ||
            currentDay !== 1 ||
            Number(previousDateKey.slice(0, 4)) >= currentYear
        ) {
            return;
        }

        setNotifications([]);
        setNewsList([]);
        setCountryDetail((previous: Record<string, unknown> | null) => (
            previous && Array.isArray(previous.pending_notifications) && previous.pending_notifications.length > 0
                ? { ...previous, pending_notifications: [] }
                : previous
        ));
    }, [currentDate, setCountryDetail]);

    const lastProcessedNotificationMonthRef = useRef<string | null>(null);
    const lastProcessedNotificationDateRef = useRef<string | null>(null);
    const diplomaticOfferStateRef = useRef<{
        playerCountry: string;
        state: DiplomaticOfferState;
    } | null>(null);

    // --- DAILY NOTIFICATIONS GENERATOR (diplomatic offers roll once per game month) ---
    useEffect(() => {
        if (!currentDate || !countryDetail) return;

        const yearStr = currentDate.getFullYear();
        const monthStr = String(currentDate.getMonth() + 1).padStart(2, '0');
        const dayStr = String(currentDate.getDate()).padStart(2, '0');
        const currentDateStr = `${yearStr}-${monthStr}-${dayStr}`;

        // ===== CHANGE TO DAILY CHECK (tidak monthly) =====
        const lastCheckedDate = countryDetail.last_checked_notification_date;

        // Check both state AND ref untuk prevent duplicate notifications across reloads
        if (lastCheckedDate === currentDateStr && lastProcessedNotificationDateRef.current === currentDateStr) {
            return; // Already checked today (both persisted state and in-memory ref match)
        }

        // Catat tanggal awal permainan jika belum ada
        if (!countryDetail.game_start_date) {
            setCountryDetail((prev: any) => (prev ? { ...prev, game_start_date: currentDateStr } : prev));
            // Jangan langsung spawn/spam event di hari pertama game dimulai
            return;
        }

        // Cek apakah minimal 1 hari sudah berlalu sejak hari pertama game dimulai
        const startDiff = getDaysDifference(countryDetail.game_start_date, currentDateStr);
        if (startDiff < 1) {
            return;
        }

        if (isPausedRef.current || (typeof window !== "undefined" && (window as any).neosantara_is_paused)) {
            return;
        }

        let idleCallbackId: number | null = null;
        let fallbackTimerId: number | null = null;
        const runNotificationGenerator = async () => {
            if (lastProcessedNotificationDateRef.current === currentDateStr) return;
            lastProcessedNotificationMonthRef.current = currentDateStr;
            lastProcessedNotificationDateRef.current = currentDateStr;

            const userCountryName = getPlayerCountryIdentity(countryDetail);
            let worldNewsResult;
            try {
                worldNewsResult = await generateWorldNewsEventsInRust(
                    COUNTRIES_DATA,
                    userCountryName,
                    Number(countryDetail.world_news_country_cursor) || 0,
                    currentDateStr,
                );
            } catch (error) {
                console.error('Rust world news generation failed; using TypeScript fallback:', error);
                worldNewsResult = generateWorldNewsEvents(
                    COUNTRIES_DATA,
                    userCountryName,
                    Number(countryDetail.world_news_country_cursor) || 0,
                    currentDateStr,
                );
            }

            const currentNotificationDate = notificationDateRef.current;
            const interactionStarted = Boolean(
                (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active
            ) || isTimeControllerHoveredRef.current;
            if (currentNotificationDate !== currentDateStr || interactionStarted) {
                if (lastProcessedNotificationDateRef.current === currentDateStr) {
                    lastProcessedNotificationDateRef.current = null;
                }
                if (currentNotificationDate === currentDateStr && interactionStarted) {
                    scheduleNotificationGenerator();
                }
                return;
            }
            if (worldNewsResult.news.length > 0) {
                setNewsList(previous => {
                    const existingIds = new Set(previous.map(item => item.id));
                    const uniqueNews = worldNewsResult.news.filter(item => !existingIds.has(item.id));
                    return uniqueNews.length > 0 ? [...uniqueNews, ...previous] : previous;
                });
            }

            const playerEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
            const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
            const addedTradePartners = Array.isArray(countryDetail?.addedTradePartners) ? countryDetail.addedTradePartners : [];
            const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];
            const normalizePartnerName = (name: string) => name.toLowerCase().trim();

            const staticPartners = getTradeAgreementsForCountry(userCountryName).map(c => c.mitra);
            const allTradePartners = Array.from(new Set([
                ...staticPartners.filter(p => !removedTradePartners.some(
                    (removed: string) => normalizePartnerName(removed) === normalizePartnerName(p)
                )),
                ...addedTradePartners.filter((partner: string) => !removedTradePartners.some(
                    (removed: string) => normalizePartnerName(removed) === normalizePartnerName(partner)
                ))
            ]));

            const internationalPool = [
                'Jepang', 'Amerika Serikat', 'Jerman', 'Inggris', 'Prancis', 'China',
                'Korea Selatan', 'Australia', 'Rusia', 'Arab Saudi', 'Kanada', 'Brasil',
                'India', 'Turki', 'Meksiko', 'Singapura', 'Malaysia', 'Thailand', 'Vietnam'
            ];
            const embassyCandidatePool = Array.from(new Set(
                COUNTRIES_DATA.map(country => country.country.trim())
                    .filter(country => country && !areSameWarCountry(country, userCountryName))
            ));

            const staticEmbassyPartners = getEmbassiesForCountry(userCountryName);
            const activeEmbassies = Array.from(new Set([
                ...staticEmbassyPartners.filter(p => !removedEmbassies.includes(p)),
                ...playerEmbassies.map((e: any) => typeof e === 'string' ? e : e.mitra || e.nama_negara || '')
            ])).filter(Boolean);

            const newNotifsToAdd: any[] = [];
            let diplomaticOfferStateForSave: DiplomaticOfferState | null = null;

            // 1. Penawaran Transaksi Ekspor / Impor (8% daily chance)
            const transactionPartnerPool = allTradePartners.length > 0 ? allTradePartners : internationalPool;
            if (transactionPartnerPool.length > 0 && Math.random() < 0.08) {
                const partnerName = transactionPartnerPool[Math.floor(Math.random() * transactionPartnerPool.length)];
                if (!isDiplomacyBlockedWithCountry(partnerName)) {
                    const premiumProducts = ["uranium", "pabrik_semikonduktor", "logam_tanah_jarang", "pabrik_mesin", "pabrik_besi", "litium"];
                    const productKey = premiumProducts[Math.floor(Math.random() * premiumProducts.length)];
                    const quantity = Math.floor(Math.random() * 300) + 20;
                    const prices: Record<string, number> = {
                        uranium: 8000, pabrik_semikonduktor: 4000, logam_tanah_jarang: 5000, pabrik_mesin: 10000, pabrik_besi: 10000, litium: 3000
                    };
                    const basePrice = prices[productKey] || 100;
                    const pricePerUnit = Math.round(basePrice * (0.85 + Math.random() * 0.3) * 100) / 100;

                    if (Math.random() > 0.5) {
                        newNotifsToAdd.push(generateAITradeJualNotification(partnerName, productKey, quantity, pricePerUnit, currentDateStr));
                    } else {
                        newNotifsToAdd.push(generateAITradeBeliNotification(partnerName, productKey, quantity, pricePerUnit, currentDateStr));
                    }
                }
            }

            // 🎲 RANDOMISASI BENCANA ALAM & WABAH (Sangat Tidak Terduga & Sulit Ditebak)
            // Menggunakan jitter acak, ambang batas dinamis, dan faktor kejutan musiman
            const surpriseJitter = (Math.random() - 0.5) * 0.15; // Jitter tak terduga ±7.5%
            const wmoDisasterModifier = getWMODisasterRiskModifier(userCountryName, countryDetail);
            const disasterBaseChance = Math.max(0.05, 0.22 + wmoDisasterModifier / 100 + surpriseJitter);
            const disasterOccurrenceChance = disasterBaseChance * (0.45 + Math.random() * 0.35); // 0.45x - 0.80x fluktuasi

            let pendingDisasterEffect: any = null;
            let pendingDisasterCasualties = 0;
            if (!isPremiumItemOwned('disable_event_disaster') && Math.random() < disasterOccurrenceChance) {
                const remainingDisasterRisk = applyKementerianLingkunganHidupDisasterRiskReduction(
                    1,
                    countryDetail
                );
                if (Math.random() < remainingDisasterRisk) {
                    const disaster = generateBencanaAlamNotification(userCountryName, currentDateStr, countryDetail);
                    newNotifsToAdd.push(disaster);
                    pendingDisasterCasualties = disaster.korban;
                    pendingDisasterEffect = {
                        id: disaster.id,
                        eventName: disaster.eventName,
                        category: disaster.category,
                        korban: disaster.korban,
                        startDate: currentDateStr,
                        durationDays: 30,
                        healthMultiplier: 0.9,
                        isHandled: false
                    };
                }
            }

            // Peluang tahunan dikonversi ke peluang harian agar konsisten sepanjang simulasi.
            const whoPandemicModifier = getWHOPandemicRiskModifier(userCountryName, countryDetail);
            const currentYearPandemicBase = getPandemicBaseChancePercentByYear(countryDetail, currentDateStr);
            const epidemicAnnualChance = Math.max(
                0,
                Math.min(100, EPIDEMIC_BASE_CHANCE_PERCENT + whoPandemicModifier)
            );

            // ===== GRACE PERIOD: Jangan spawn outbreak di 30 hari pertama game =====
            const gameStartStr = countryDetail?.game_start_date as string | undefined;
            let daysSinceGameStart = 365 * 10; // Default: jauh di masa depan (no grace period)
            if (gameStartStr) {
                daysSinceGameStart = getDaysDifference(gameStartStr, currentDateStr);
            } else if (countryDetail?.game_start_year) {
                const gameStartDate = new Date(Number(countryDetail.game_start_year), 0, 1);
                const currentDate = new Date(currentDateStr);
                daysSinceGameStart = Math.floor((currentDate.getTime() - gameStartDate.getTime()) / (1000 * 60 * 60 * 24));
            }

            const isInGracePeriod = daysSinceGameStart < 30;
            const daysInYear = (Date.UTC(currentDate.getFullYear() + 1, 0, 1) -
                Date.UTC(currentDate.getFullYear(), 0, 1)) / 86400000;
            const dynamicEpidemicChance = getDailyOutbreakChancePercent(
                epidemicAnnualChance,
                daysInYear
            );
            const outbreakRoll = Math.random() * 100;
            let nextPandemicSchedule: { year: number; hit: boolean; day: number; fired?: boolean } | undefined;

            // Pandemi diundi sekali per tahun, lalu dijadwalkan pada hari acak di tahun tersebut.
            const pandemicYear = currentDate.getFullYear();
            const dayOfYear = Math.floor(
                (new Date(pandemicYear, currentDate.getMonth(), currentDate.getDate()).getTime() -
                    new Date(pandemicYear, 0, 1).getTime()) / 86400000
            );
            let pandemicSchedule = countryDetail?.pandemic_schedule as
                { year: number; hit: boolean; day: number; fired?: boolean } | undefined;
            if (!pandemicSchedule || pandemicSchedule.year !== pandemicYear) {
                const yearlyChance = Math.min(100, Math.max(0, currentYearPandemicBase + whoPandemicModifier));
                // Jadwalkan paling cepat 30 hari setelah hari ini/tahun baru agar tidak langsung muncul di bulan pertama
                const minDay = Math.max(30, dayOfYear + 30);
                const remainingDaysInYear = Math.max(1, 350 - minDay);
                pandemicSchedule = {
                    year: pandemicYear,
                    hit: Math.random() * 100 < yearlyChance,
                    day: minDay + Math.floor(Math.random() * remainingDaysInYear),
                    fired: false,
                };
            }
            let isPandemicHit = !isInGracePeriod && pandemicSchedule.hit &&
                !pandemicSchedule.fired && dayOfYear >= pandemicSchedule.day;
            nextPandemicSchedule = pandemicSchedule;
            let isEpidemicHit = !isInGracePeriod && !isPandemicHit &&
                outbreakRoll < dynamicEpidemicChance;

            // 🔒 APPLY FREQUENCY CONTROLS
            // Pandemi: 0-1 kali setahun
            if (isPandemicHit && !canPandemicOccur(countryDetail, currentDateStr)) {
                isPandemicHit = false;
            }
            if (isPandemicHit && nextPandemicSchedule) {
                nextPandemicSchedule = { ...nextPandemicSchedule, fired: true };
            }

            // Epidemi mengikuti peluang tahunan dengan minimum 2 minggu spacing
            if (isEpidemicHit && !canEpidemicOccur(countryDetail, currentDateStr)) {
                isEpidemicHit = false;
            }

            const outbreakType = isPremiumItemOwned('disable_event_pandemic')
                ? null
                : isPandemicHit
                    ? 'pandemi'
                    : isEpidemicHit
                        ? 'epidemi'
                        : null;
            let pendingOutbreakEffect: any = null;
            let pendingOutbreakPopulationLoss = 0;
            let pendingConsecutiveOutbreakBoost = 0;

            if (outbreakType) {
                const currentPopulation = Number(countryDetail?.jumlah_penduduk);
                const outbreak = generateWabahPenyakitNotification(
                    userCountryName,
                    currentDateStr,
                    Number.isFinite(currentPopulation) && currentPopulation > 0
                        ? currentPopulation
                        : undefined,
                    outbreakType
                );
                newNotifsToAdd.push(outbreak);

                // 💀 APPLY POPULATION LOSS IMMEDIATELY
                // Populasi langsung berkurang sebesar perkiraanKematian (tidak bertahap)
                const populationAfterOutbreak = applyOutbreakPopulationLoss(currentPopulation, outbreak);
                pendingOutbreakPopulationLoss = Math.max(0, currentPopulation - populationAfterOutbreak);
                pendingConsecutiveOutbreakBoost = outbreakType === 'pandemi' ? 2 : 1;
                pendingOutbreakEffect = {
                    id: outbreak.id,
                    eventName: outbreak.eventName,
                    category: outbreak.category,
                    korban: outbreak.korban,
                    perkiraanKematian: outbreak.perkiraanKematian,
                    durationDays: outbreak.durationDays,
                    startDate: currentDateStr,
                    isHandled: false
                };
            }

            // Risiko keamanan mengikuti rata-rata kekurangan fasilitas kesehatan dan hukum.
            const healthAndLawScore = (
                calculateKesehatanScore(countryDetail) +
                calculatePenegakanHukumScore(countryDetail)
            ) / 2;
            const securityRiskPercent = 100 - healthAndLawScore;

            // ── FIX: notifikasi kepolisian sebelumnya muncul tiap hari karena peluangnya
            // langsung = securityRiskPercent% (bisa 50–100%), tanpa cooldown & tanpa grace.
            // Sekarang: flat 2%/hari (selaras dengan notifikasi lain), hanya saat risiko
            // benar-benar berarti (>= 20%), dan ada jeda minimal 14 hari antar-notifikasi.
            const SECURITY_COOLDOWN_DAYS = 14;
            const SECURITY_DAILY_CHANCE_PERCENT = 2;
            const SECURITY_MIN_RISK_PERCENT = 20;

            const lastSecurityNotifDate = typeof countryDetail?.last_keamanan_notification_date === 'string'
                ? countryDetail.last_keamanan_notification_date
                : null;
            const daysSinceLastSecurityNotif = lastSecurityNotifDate
                ? getDaysDifference(lastSecurityNotifDate, currentDateStr)
                : Number.POSITIVE_INFINITY;
            let nextKeamananNotificationDate: string | null = lastSecurityNotifDate;

            if (
                !isInGracePeriod &&
                securityRiskPercent >= SECURITY_MIN_RISK_PERCENT &&
                daysSinceLastSecurityNotif >= SECURITY_COOLDOWN_DAYS &&
                Math.random() * 100 < SECURITY_DAILY_CHANCE_PERCENT
            ) {
                newNotifsToAdd.push(
                    generateKeamananNotification(userCountryName, currentDateStr, securityRiskPercent),
                );
                nextKeamananNotificationDate = currentDateStr;
            }

            // 5. Notifikasi Pertahanan & Intelijen (Spionase, Sabotase, Diserang, Pemberontakan, ICBM)
            const separatismeAnnualChancePercent = calculateSeparatismeAnnualChancePercent(countryDetail);
            const separatismeMonthlyChancePercent = getMonthlyOutbreakChancePercent(
                separatismeAnnualChancePercent,
            );
            const separatismeDailyChancePercent = getDailyOutbreakChancePercent(
                separatismeAnnualChancePercent,
                daysInYear,
            );
            const isSeparatismeTriggered = separatismeAnnualChancePercent > 0 &&
                Math.random() * 100 < separatismeDailyChancePercent;
            const defensePartners = internationalPool.filter(
                partner => partner.trim().toLowerCase() !== userCountryName.trim().toLowerCase()
            );

            if (!isPremiumItemOwned('disable_event_rebellion') && isSeparatismeTriggered) {
                newNotifsToAdd.push(generatePemberontakanNotification(userCountryName, currentDateStr, {
                    annualPercent: separatismeAnnualChancePercent,
                    monthlyPercent: separatismeMonthlyChancePercent,
                    dailyPercent: separatismeDailyChancePercent,
                }));
            }

            const COVERT_OPS_ANNUAL_CHANCE_PERCENT = 25;
            const covertOpsDailyChancePercent = getDailyOutbreakChancePercent(
                COVERT_OPS_ANNUAL_CHANCE_PERCENT,
                daysInYear,
            );
            if (
                defensePartners.length > 0 &&
                Math.random() * 100 < covertOpsDailyChancePercent
            ) {
                const randomPartner = defensePartners[Math.floor(Math.random() * defensePartners.length)];
                if (Math.random() < 0.5) {
                    newNotifsToAdd.push(generateSpionaseNotification(randomPartner, currentDateStr, userCountryName));
                } else {
                    newNotifsToAdd.push(generateSabotaseNotification(randomPartner, currentDateStr, userCountryName));
                }
            }

            // 5.1 Simulasi Uji Coba Nuklir / ICBM Negara Lain (2% daily chance)
            // Mengevaluasi negara-negara lain di dunia yang telah memiliki Program Nuklir atau ICBM
            if (Math.random() < 0.02) {
                const simSnapshot = getNpcCountrySimulationSnapshot();
                const defaultNuclearNames = ['Amerika Serikat', 'Rusia', 'China', 'Korea Utara', 'India'];
                const userNorm = userCountryName.trim().toLowerCase();

                // Kumpulkan kandidat negara pemilik nuklir / ICBM selain negara pemain
                const candidateNuclearCountries: Array<{
                    name: string;
                    slug: string;
                    icbmCount: number;
                    isDefault: boolean;
                }> = [];

                // 1. Masukkan negara superpower default nuklir yang bukan pemain
                defaultNuclearNames.forEach(name => {
                    if (name.trim().toLowerCase() !== userNorm) {
                        const slug = name.toLowerCase().replace(/\s+/g, '_');
                        const baseIcbm = getNegaraNuklirBaseIcbm(slug, name);
                        const npcData = simSnapshot?.countries?.[slug];
                        const currentIcbm = Number(npcData?.icbm_jumlah ?? baseIcbm);
                        candidateNuclearCountries.push({
                            name,
                            slug,
                            icbmCount: Math.max(0, currentIcbm),
                            isDefault: true,
                        });
                    }
                });

                // 2. Masukkan negara NPC lain yang mengembangkan program nuklir atau memiliki ICBM di snapshot
                if (simSnapshot?.countries) {
                    Object.entries(simSnapshot.countries).forEach(([cSlug, cData]: [string, any]) => {
                        const cName = String(cData?.nama_negara || cData?.country || cData?.name_id || cSlug);
                        if (
                            cSlug !== simSnapshot.playerCountrySlug &&
                            cName.trim().toLowerCase() !== userNorm &&
                            !candidateNuclearCountries.some(c => c.slug === cSlug)
                        ) {
                            const hasActiveNuclear = Boolean(cData?.programNuklirActive);
                            const icbmNum = Number(cData?.icbm_jumlah ?? 0);
                            const hasIcbm = Boolean(cData?.icbm_status) || icbmNum > 0;
                            if (hasActiveNuclear || hasIcbm) {
                                candidateNuclearCountries.push({
                                    name: cName,
                                    slug: cSlug,
                                    icbmCount: Math.max(0, icbmNum),
                                    isDefault: isNegaraNuklirBawaan(cSlug, cName),
                                });
                            }
                        }
                    });
                }

                if (candidateNuclearCountries.length > 0) {
                    const chosenTester = candidateNuclearCountries[Math.floor(Math.random() * candidateNuclearCountries.length)];
                    const targetLoc = getRealisticTargetLocationName(
                        chosenTester.name,
                        chosenTester.name,
                        (key, params) => t(`navigation_icbm_menu.${key}`, {
                            ...params,
                            ...(typeof params?.country === 'string'
                                ? { country: getLocalizedCountryName(params.country, language) }
                                : {}),
                        })
                    );
                    const targetLocationName = targetLoc.realisticName;

                    // Kurangi 1 ICBM jika negara memiliki stok ICBM
                    let remainingCount = chosenTester.icbmCount;
                    if (remainingCount > 0) {
                        remainingCount -= 1;
                        updateNpcCountrySimulationState(chosenTester.slug, {
                            icbm_jumlah: remainingCount,
                            icbm_status: remainingCount > 0,
                        });
                    }

                    // Tambahkan notifikasi uji coba nuklir ke Inbox
                    newNotifsToAdd.push(
                        generateUjicobaNuklirAINotification(
                            chosenTester.name,
                            targetLocationName,
                            remainingCount,
                            currentDateStr
                        )
                    );

                    // Siarkan berita geopolitik uji coba nuklir / rudal balistik
                    terbitkanBeritaAI({
                        id: `news-ujicoba-${chosenTester.slug}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                        type: 'update_geopolitik',
                        category: 'pencapaian_militer',
                        headline: 'side_news.headlines.icbmTest',
                        content: 'side_news.contents.icbmTest',
                        timestamp: currentDateStr,
                        dateStr: currentDateStr,
                        countryName: chosenTester.name,
                        countrySlug: chosenTester.slug,
                        constructionSection: 'militer',
                        targetLocation: targetLocationName,
                    });
                }
            }

            // Check all countries in the world for possible AI attackers.
            const playerIdentity = getWarCountryIdentity(userCountryName);
            const potentialAttackers = Array.from(new Map(
                COUNTRIES_DATA
                    .filter(country => country.country.trim())
                    .map(country => [
                        getWarCountryIdentity(country.country, country.iso),
                        country.country.trim(),
                    ] as const)
            ).entries())
                .filter(([identity, name]) => identity && name && identity !== playerIdentity)
                .map(([, name]) => name);

            // === INVASION YEARLY GATE (siklus 10/20/30/40/50%) ===
            // Probabilitas invasi meningkat tiap tahun, sama seperti pandemi.
            // Undian dilakukan SEKALI per tahun; jika lolos, invasi dijadwalkan pada hari acak.
            const INVASION_YEARLY_CYCLE = [10, 20, 30, 40, 50]; // %
            const invasionYear = currentDate.getFullYear();
            let invasionYearlyGatePassed = false;
            type InvasionSchedule = { year: number; hit: boolean; day: number; fired?: boolean };
            const invasionPendingState = countryDetail as typeof countryDetail & {
                __invasionSchedulePending?: InvasionSchedule;
                __zeroRelationInvasionSchedulesPending?: ZeroRelationInvasionSchedules;
                zero_relation_invasion_schedules?: ZeroRelationInvasionSchedules;
            };
            {
                const gameStartStr2 = countryDetail?.game_start_date as string | undefined;
                let gameStartYear2 = invasionYear;
                if (gameStartStr2) {
                    gameStartYear2 = parseInt(gameStartStr2.split('-')[0], 10) || invasionYear;
                } else if (countryDetail?.game_start_year) {
                    gameStartYear2 = Number(countryDetail.game_start_year);
                }
                const yearIndex2 = Math.max(0, invasionYear - gameStartYear2);
                const cycleIdx = yearIndex2 % INVASION_YEARLY_CYCLE.length;
                const yearlyChance = INVASION_YEARLY_CYCLE[cycleIdx];

                let invSchedule = countryDetail?.invasion_schedule as InvasionSchedule | undefined;
                if (!invSchedule || invSchedule.year !== invasionYear) {
                    invSchedule = {
                        year: invasionYear,
                        hit: Math.random() * 100 < yearlyChance,
                        day: 7 + Math.floor(Math.random() * 350),
                        fired: false,
                    };
                }
                const dayOfYearInv = Math.floor(
                    (new Date(invasionYear, currentDate.getMonth(), currentDate.getDate()).getTime() -
                        new Date(invasionYear, 0, 1).getTime()) / 86400000
                );
                invasionYearlyGatePassed = !isInGracePeriod &&
                    invSchedule.hit && !invSchedule.fired && dayOfYearInv >= invSchedule.day;
                // Simpan jadwal ke countryDetail (akan di-persist bersama last_checked_notification_date)
                invasionPendingState.__invasionSchedulePending = invSchedule;
            }

            const attackerScores = potentialAttackers.map(attacker => ({
                attacker,
                identity: getWarCountryIdentity(attacker),
                score: getRelationValue(userCountryName, attacker, currentDateStr),
            })).sort((a, b) => a.score - b.score);
            const zeroRelationAttackers = attackerScores
                .filter(item => item.score === 0)
                .map(item => ({ identity: item.identity, country: item.attacker }));
            const zeroRelationWindowChancePercent = applyDoktrinPertahananDiriBonus(
                ZERO_RELATION_WINDOW_CHANCE_PERCENT,
                countryDetail
            );
            const userInvasionFrequency = (countryDetail?.zero_relation_invasion_frequency ||
                (countryDetail as any)?.invasion_frequency ||
                'yearly') as 'daily' | 'weekly' | 'yearly';
            const zeroRelationInvasionRoll = rollZeroRelationInvasionWindows(
                currentDateStr,
                isInGracePeriod ? [] : zeroRelationAttackers,
                invasionPendingState.zero_relation_invasion_schedules,
                zeroRelationWindowChancePercent,
                Math.random,
                userInvasionFrequency
            );
            invasionPendingState.__zeroRelationInvasionSchedulesPending = zeroRelationInvasionRoll.schedules;

            const selectedAttackers = zeroRelationInvasionRoll.triggeredTargets.flatMap(target => {
                const attacker = attackerScores.find(item => item.identity === target.identity);
                return attacker ? [attacker] : [];
            });

            if (
                selectedAttackers.length === 0 &&
                zeroRelationAttackers.length === 0 &&
                potentialAttackers.length > 0 &&
                invasionYearlyGatePassed
            ) {
                const criticalAttackers = attackerScores.filter(item => item.score < 25);
                selectedAttackers.push(
                    criticalAttackers.length > 0
                        ? criticalAttackers[Math.floor(Math.random() * criticalAttackers.length)]
                        : attackerScores[Math.floor(Math.random() * attackerScores.length)]
                );
            }

            if (zeroRelationInvasionRoll.triggeredTargets.length > 0 && invasionPendingState.__invasionSchedulePending) {
                invasionPendingState.__invasionSchedulePending = {
                    ...invasionPendingState.__invasionSchedulePending,
                    fired: true,
                };
            }

            for (const chosenAttackerObj of selectedAttackers) {
                const attackerCountry = chosenAttackerObj.attacker;
                const relationScore = chosenAttackerObj.score;
                const isZeroRelationAttack = relationScore === 0;

                let baseChance = getAttackChancePercentFromRelation(relationScore);
                if (relationScore <= 10) {
                    baseChance = Math.max(baseChance, 80);
                } else if (relationScore <= 20) {
                    baseChance = Math.max(baseChance, 50);
                }

                const attackChancePercent = isZeroRelationAttack
                    ? zeroRelationWindowChancePercent
                    : applyDoktrinPertahananDiriBonus(baseChance, countryDetail);

                if (isZeroRelationAttack || Math.random() * 100 < attackChancePercent) {
                    if (!isZeroRelationAttack && invasionPendingState.__invasionSchedulePending) {
                        invasionPendingState.__invasionSchedulePending = {
                            ...invasionPendingState.__invasionSchedulePending,
                            fired: true,
                        };
                    }
                    const userHasAnnexedTerritories = hasAnnexedTerritories(userCountryName);
                    const attackNotification = generateDiserangNotification(
                        attackerCountry,
                        currentDateStr,
                        userHasAnnexedTerritories
                    );
                    const hasApprovedInvasionResolution = hasActiveApprovedInvasionResolution(
                        attackerCountry,
                        userCountryName
                    );
                    if (hasApprovedInvasionResolution) {
                        if (Math.random() < 0.95) {
                            newNotifsToAdd.push(attackNotification);
                            window.dispatchEvent(new CustomEvent('start_war_animation', {
                                detail: {
                                    attacker: attackerCountry,
                                    target: userCountryName,
                                    targetCountryDetail: countryDetail,
                                }
                            }));
                        }
                    } else if (isZeroRelationAttack) {
                        // Jika hubungan sudah 0, negara agresor langsung meluncurkan agresi/invasi militer ke pemain
                        newNotifsToAdd.push(generateDiserangNotification(
                            attackerCountry,
                            currentDateStr,
                            userHasAnnexedTerritories,
                            'invasi'
                        ));
                        window.dispatchEvent(new CustomEvent('start_war_animation', {
                            detail: {
                                attacker: attackerCountry,
                                target: userCountryName,
                                targetCountryDetail: countryDetail,
                                resolutionViolationAuthorized: true,
                            }
                        }));
                    } else {
                        if (Math.random() < 0.15) {
                            newNotifsToAdd.push(generateDiserangNotification(
                                attackerCountry,
                                currentDateStr,
                                userHasAnnexedTerritories,
                                'invasi'
                            ));
                            window.dispatchEvent(new CustomEvent('start_war_animation', {
                                detail: {
                                    attacker: attackerCountry,
                                    target: userCountryName,
                                    targetCountryDetail: countryDetail,
                                    resolutionViolationAuthorized: true,
                                }
                            }));
                        } else {
                            const activeResolutions = loadActiveResolutions();
                            const pendingInvasionResolution = activeResolutions.find(item =>
                                item.type === 'military_invasion' &&
                                item.status === 'voting' &&
                                areSameWarCountry(item.proposer.name, attackerCountry) &&
                                areSameWarCountry(item.target.name, userCountryName)
                            );
                            if (pendingInvasionResolution) {
                                if (pendingInvasionResolution.aiInvasionAttackChance === undefined) {
                                    saveActiveResolutions(activeResolutions.map(item =>
                                        item.id === pendingInvasionResolution.id
                                            ? { ...item, aiInvasionAttackChance: attackChancePercent }
                                            : item
                                    ));
                                }
                            } else {
                                const invasionProposal = generateAIResolusiPBBNotification(
                                    attackerCountry,
                                    userCountryName,
                                    relationScore,
                                    currentDateStr,
                                    'military_invasion'
                                );
                                invasionProposal.aiInvasionAttackChance = attackChancePercent;
                                newNotifsToAdd.push(invasionProposal);
                                spawnAIResolutionFromTrigger(invasionProposal, currentDateStr);
                            }
                        }
                    }
                }
            }

            // Pool mitra diplomasi: kombinasikan kedutaan aktif dan negara internasional dengan relasi bersahabat
            const diplomacyCandidatePool = Array.from(new Set([
                ...activeEmbassies,
                ...internationalPool.filter(country => getRelationValue(userCountryName, country, currentDateStr) >= 40)
            ])).filter(c => c && c.trim().toLowerCase() !== userCountryName.trim().toLowerCase());
            const effectiveDiplomacyPool = diplomacyCandidatePool.length > 0 ? diplomacyCandidatePool : internationalPool;

            const offerMonth = currentDateStr.slice(0, 7);
            const normalizedPlayerCountry = userCountryName.trim().toLowerCase();
            const currentOfferStateRef = diplomaticOfferStateRef.current;
            const isSamePlayer = currentOfferStateRef !== null &&
                currentOfferStateRef.playerCountry === normalizedPlayerCountry;
            const savedOfferState = isSamePlayer
                ? currentOfferStateRef.state
                : normalizeDiplomaticOfferState(countryDetail.diplomaticOfferState);
            if (!isSamePlayer) {
                diplomaticOfferStateRef.current = {
                    playerCountry: normalizedPlayerCountry,
                    state: savedOfferState,
                };
            }

            if (savedOfferState.lastRollDate !== currentDateStr && savedOfferState.lastOfferMonth !== offerMonth) {
                const tradeCandidatePool = activeEmbassies.length > 0 && Math.random() < 0.6
                    ? activeEmbassies
                    : internationalPool;
                const toOfferCandidates = (countries: readonly string[]): DiplomaticOfferCandidate[] =>
                    Array.from(new Set(countries))
                        .filter(country => country && country.trim().toLowerCase() !== normalizedPlayerCountry)
                        .map(country => ({
                            countryName: country,
                            relationScore: getRelationValue(userCountryName, country, currentDateStr),
                        }));
                const pendingKindByTradeType: Record<string, DiplomaticOfferKind> = {
                    penawaran_hubungan_dagang: "trade-agreement",
                    penawaran_pakta_non_agresi: "non-aggression",
                    penawaran_kontrak_penelitian: "research-contract",
                    penawaran_aliansi_pertahanan: "defense-alliance",
                };
                const persistedPendingNotifications = Array.isArray(countryDetail.pending_notifications)
                    ? countryDetail.pending_notifications
                    : [];
                const pendingOffers: PendingDiplomaticOffer[] = [
                    ...notifications,
                    ...persistedPendingNotifications,
                ].flatMap(notification => {
                    if (!notification || typeof notification !== "object") return [];
                    const offerNotification = notification as {
                        tradeType?: unknown;
                        partnerCountry?: unknown;
                        isHandled?: unknown;
                        status?: unknown;
                    };
                    const tradeType = typeof offerNotification.tradeType === "string"
                        ? offerNotification.tradeType
                        : "";
                    const kind = tradeType
                        ? pendingKindByTradeType[tradeType]
                        : undefined;
                    if (
                        !kind ||
                        typeof offerNotification.partnerCountry !== "string" ||
                        offerNotification.isHandled ||
                        offerNotification.status === "accepted" ||
                        offerNotification.status === "rejected"
                    ) return [];
                    return [{ kind, countryName: offerNotification.partnerCountry }];
                });
                const pendingEmbassyOffers = [
                    ...notifications,
                    ...persistedPendingNotifications,
                ].filter(notification => {
                    if (!notification || typeof notification !== "object") return false;
                    const offerNotification = notification as {
                        tradeType?: unknown;
                        partnerCountry?: unknown;
                        isHandled?: unknown;
                        status?: unknown;
                    };
                    return offerNotification.tradeType === "penawaran_kedutaan_besar" &&
                        typeof offerNotification.partnerCountry === "string" &&
                        !offerNotification.isHandled &&
                        offerNotification.status !== "accepted" &&
                        offerNotification.status !== "rejected";
                });
                const diplomacyBlocked = isCountryUnderEconomicEmbargo(userCountryName);
                const diplomacyCountryPool = Array.from(new Set([
                    ...internationalPool,
                    ...embassyCandidatePool,
                    ...activeEmbassies,
                    ...allTradePartners,
                ]));
                const monthlyAttackRequests = getRequestedAttackRequests();
                const blockedCountryNames = diplomacyCountryPool.filter(country =>
                    isDiplomaticInteractionBlocked({
                        playerUnderEmbargo: false,
                        partnerUnderEmbargo: isCountryUnderEconomicEmbargo(country),
                        bilateralWar: isBilateralWarWithCountry(country, monthlyAttackRequests),
                    })
                );
                const ongoingEmbassyConstructions = Array.isArray(countryDetail.ongoingEmbassyConstructions)
                    ? countryDetail.ongoingEmbassyConstructions
                    : [];
                const embassyCandidates: EmbassyOfferCandidate[] = embassyCandidatePool.map(country => ({
                    countryName: country,
                    relationScore: getRelationValue(userCountryName, country, currentDateStr),
                    hasEmbassy: playerHasEmbassyWith(country, playerEmbassies, userCountryName, removedEmbassies),
                    hasPendingOffer: pendingEmbassyOffers.some(notification => {
                        const partnerCountry = (notification as { partnerCountry?: unknown }).partnerCountry;
                        return typeof partnerCountry === "string" &&
                            areSameWarCountry(partnerCountry, country);
                    }),
                    hasOngoingConstruction: ongoingEmbassyConstructions.some((construction: unknown) => {
                        if (!construction || typeof construction !== "object") return false;
                        const targetCountry = (construction as { targetCountry?: unknown }).targetCountry;
                        return typeof targetCountry === "string" &&
                            areSameWarCountry(targetCountry, country);
                    }),
                }));
                const offerResult = rollDailyOffer({
                    month: offerMonth,
                    date: currentDateStr,
                    daysInMonth: new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate(),
                    state: savedOfferState,
                    candidatesByType: {
                        "trade-agreement": toOfferCandidates(tradeCandidatePool),
                        "non-aggression": toOfferCandidates(effectiveDiplomacyPool),
                        "research-contract": toOfferCandidates(effectiveDiplomacyPool)
                            .filter(candidate => candidate.relationScore >= DIPLOMATIC_OFFER_CONFIG.minimumGoodRelation),
                        "defense-alliance": toOfferCandidates(diplomacyCandidatePool),
                    },
                    embassyCandidates,
                    pendingOffers,
                    researchBonusPercent: getDiplomaticOfferResearchBonuses(countryDetail),
                    diplomacyBlocked,
                    blockedCountryNames,
                });
                diplomaticOfferStateForSave = offerResult.state;
                diplomaticOfferStateRef.current = {
                    playerCountry: normalizedPlayerCountry,
                    state: offerResult.state,
                };
                setCountryDetail((previous: Record<string, unknown> | null) => previous
                    ? { ...previous, diplomaticOfferState: offerResult.state }
                    : previous);

                if (offerResult.offer) {
                    switch (offerResult.offer.kind) {
                        case "trade-agreement":
                            newNotifsToAdd.push(generateTradeRelationOfferNotification(
                                offerResult.offer.countryName,
                                userCountryName,
                                currentDateStr
                            ));
                            break;
                        case "non-aggression":
                            newNotifsToAdd.push(generateNonAggressionOfferNotification(
                                offerResult.offer.countryName,
                                userCountryName,
                                currentDateStr
                            ));
                            break;
                        case "research-contract":
                            newNotifsToAdd.push(generateResearchContractOfferNotification(
                                offerResult.offer.countryName,
                                userCountryName,
                                currentDateStr
                            ));
                            break;
                        case "defense-alliance":
                            newNotifsToAdd.push(generateDefenseAllianceOfferNotification(
                                offerResult.offer.countryName,
                                userCountryName,
                                currentDateStr
                            ));
                            break;
                        case "embassy":
                            newNotifsToAdd.push(createEmbassyOfferNotification(
                                offerResult.offer.countryName,
                                userCountryName,
                                currentDateStr
                            ));
                            break;
                    }
                }
            }

            // 5E. Notifikasi Hubungan Panas / Memburuk (Setiap bulan jika skor hubungan <= 20, 15, 10, 5, 1)
            internationalPool.forEach(partner => {
                const relScore = getRelationValue(userCountryName, partner, currentDateStr);
                if (relScore <= 20) {
                    newNotifsToAdd.push(generateHubunganPanasNotification(partner, relScore, currentDateStr));
                }
            });

            // Annual PBB chances are converted to daily rolls.
            const generalAssemblyDailyChancePercent = getPbbChancePercentForPeriod(
                PBB_REGULAR_TRIGGER_ANNUAL_CHANCE_PERCENT.generalAssembly,
                'day',
                daysInYear,
            );
            const securityCouncilDailyChancePercent = getPbbChancePercentForPeriod(
                PBB_REGULAR_TRIGGER_ANNUAL_CHANCE_PERCENT.securityCouncil,
                'day',
                daysInYear,
            );
            const generalAssemblyInvasionDailyChancePercent = getPbbChancePercentForPeriod(
                PBB_REGULAR_TRIGGER_ANNUAL_CHANCE_PERCENT.generalAssemblyInvasion,
                'day',
                daysInYear,
            );
            const triggerRes = rollPbbChancePercent(generalAssemblyDailyChancePercent);
            const triggerSec = rollPbbChancePercent(securityCouncilDailyChancePercent);
            const triggerGeneralAssemblyInvasion = rollPbbChancePercent(
                generalAssemblyInvasionDailyChancePercent,
            );

            if (triggerRes) {
                const aiResNotif = evaluateAIResolusiPBBTrigger(
                    internationalPool,
                    userCountryName,
                    (c1, c2) => getRelationValue(c1, c2, currentDateStr),
                    currentDateStr
                );
                if (aiResNotif) {
                    newNotifsToAdd.push(aiResNotif);
                    spawnAIResolutionFromTrigger(aiResNotif, currentDateStr);
                }
            }

            if (triggerSec) {
                const aiSecNotif = evaluateAIKeamananPBBTrigger(
                    internationalPool,
                    userCountryName,
                    (c1, c2) => getRelationValue(c1, c2, currentDateStr),
                    currentDateStr
                );
                if (aiSecNotif) {
                    newNotifsToAdd.push(aiSecNotif);
                    spawnAISecurityCouncilFromTrigger(aiSecNotif, currentDateStr);
                }
            }

            if (triggerGeneralAssemblyInvasion) {
                const invasionNotif = evaluateAIInvasionResolutionTrigger(
                    internationalPool,
                    userCountryName,
                    (c1, c2) => getRelationValue(c1, c2, currentDateStr),
                    currentDateStr,
                );
                if (invasionNotif) {
                    const hasActiveMatchingInvasion = loadActiveResolutions().some(item =>
                        item.type === 'military_invasion' &&
                        areSameWarCountry(item.proposer.name, invasionNotif.proposerCountry) &&
                        areSameWarCountry(item.target.name, invasionNotif.targetCountry) &&
                        (item.status === 'voting' || (item.status === 'passed' && item.daysRemaining > 0))
                    );
                    if (!hasActiveMatchingInvasion) {
                        newNotifsToAdd.push(invasionNotif);
                        spawnAIResolutionFromTrigger(invasionNotif, currentDateStr);
                    }
                }
            }

            newNotifsToAdd.push(...processUnauthorizedInvasionCouncilTriggers(
                currentDateStr,
                daysInYear,
                userCountryName,
            ));

            // 5H. Evaluasi Berita Perang / Invasi / Aneksasi / Rampasan SDA Geopolitik (2% daily chance)
            if (Math.random() < 0.02) {
                const proposedInvasions = evaluateAnnualHotRelationsInvasion(currentDateStr, userCountryName);
                const warBanActive = hasActiveGlobalWarBan();
                const authorizedInvasions = proposedInvasions.filter(invasion =>
                    hasActiveApprovedInvasionResolution(invasion.attackerCountry, invasion.targetCountry)
                );
                const violationInvasions = proposedInvasions.filter(invasion =>
                    !hasActiveApprovedInvasionResolution(invasion.attackerCountry, invasion.targetCountry) &&
                    Math.random() < 0.25
                );
                const possibleInvasions = [...authorizedInvasions, ...violationInvasions];
                const annualInvasions = warBanActive
                    ? possibleInvasions.filter(() => Math.random() < 0.2)
                    : possibleInvasions;

                if (annualInvasions.length > 0) {
                    setNpcWarQueue(previous => [
                        ...previous,
                        ...annualInvasions.map(invasion => ({
                            attacker: invasion.attackerCountry,
                            target: invasion.targetCountry,
                            resolutionViolationAuthorized: !hasActiveApprovedInvasionResolution(
                                invasion.attackerCountry,
                                invasion.targetCountry
                            ),
                        })),
                    ]);
                }

                const cancelledUnauthorizedCount = proposedInvasions.length -
                    authorizedInvasions.length -
                    violationInvasions.length;
                if (cancelledUnauthorizedCount > 0) {
                    const titleKey = 'side_inbox.dynamicNotifications.pbb.unauthorizedAttacksCancelledTitle';
                    const senderKey = 'side_inbox.dynamicNotifications.pbb.sender';
                    newNotifsToAdd.push({
                        id: `notif-npc-war-no-mandate-${currentDateStr}`,
                        title: getDefaultInboxText(titleKey),
                        titleKey,
                        sender: getDefaultInboxText(senderKey),
                        senderKey,
                        ...createInboxNotificationText(
                            'side_inbox.dynamicNotifications.pbb.unauthorizedAttacksCancelledMessage',
                            { count: cancelledUnauthorizedCount, chance: 25 }
                        ),
                        timestamp: currentDateStr,
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    });
                }

                if (warBanActive && annualInvasions.length < possibleInvasions.length) {
                    const titleKey = 'side_inbox.dynamicNotifications.pbb.warBanCancelledTitle';
                    const senderKey = 'side_inbox.dynamicNotifications.pbb.sender';
                    newNotifsToAdd.push({
                        id: `notif-war-ban-ai-block-${currentDateStr}`,
                        title: getDefaultInboxText(titleKey),
                        titleKey,
                        sender: getDefaultInboxText(senderKey),
                        senderKey,
                        ...createInboxNotificationText(
                            'side_inbox.dynamicNotifications.pbb.warBanCancelledMessage',
                            {
                                count: possibleInvasions.length - annualInvasions.length,
                                chance: 20,
                            }
                        ),
                        timestamp: currentDateStr,
                        type: 'peringkat',
                        value: 100,
                        isRead: false
                    });
                }

                if (annualInvasions.length > 0) {
                    const generatedNewsItems: NewsItemData[] = [];
                    annualInvasions.forEach(inv => {
                        newNotifsToAdd.push({
                            id: `notif-npc-war-${currentDateStr}-${inv.attackerIso}-${inv.targetIso}`,
                            title: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.title'),
                            sender: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.sender', {
                                attacker: inv.attackerCountry,
                            }),
                            titleKey: 'side_inbox.dynamicNotifications.npcWar.title',
                            senderKey: 'side_inbox.dynamicNotifications.npcWar.sender',
                            senderParams: { attacker: inv.attackerCountry },
                            message: getDefaultInboxText('side_inbox.dynamicNotifications.npcWar.message', {
                                attacker: inv.attackerCountry,
                                target: inv.targetCountry,
                            }),
                            messageKey: 'side_inbox.dynamicNotifications.npcWar.message',
                            messageParams: { attacker: inv.attackerCountry, target: inv.targetCountry },
                            attackerCountry: inv.attackerCountry,
                            targetCountry: inv.targetCountry,
                            timestamp: currentDateStr,
                            type: 'peringkat',
                            value: 50,
                            isRead: false,
                        });

                        generatedNewsItems.push(inv);

                        // Evaluasi Permintaan Bantuan Sekutu jika target memiliki aliansi pertahanan aktif dengan pemain
                        const defenseAlliances = Array.isArray(countryDetail?.defenseAlliances)
                            ? countryDetail.defenseAlliances
                            : [];
                        const existingAllRequests = [
                            ...(notifications as unknown as BantuanSekutuNotification[]),
                            ...(newNotifsToAdd as unknown as BantuanSekutuNotification[]),
                        ];
                        const allyHelpRequest = createAllyHelpRequest({
                            playerCountry: userCountryName,
                            playerIso: countryDetail?.iso,
                            defenseAlliances,
                            attackerCountry: inv.attackerCountry,
                            attackerIso: inv.attackerIso,
                            targetCountry: inv.targetCountry,
                            targetIso: inv.targetIso,
                            currentDateStr,
                            existingRequests: existingAllRequests,
                        });

                        if (allyHelpRequest) {
                            newNotifsToAdd.push(allyHelpRequest);
                        }

                        // CATATAN: Hasil perang (aneksasi wilayah atau penjarahan SDA) TIDAK BOLEH dieksekusi secara instan di sini!
                        // Operasi militer harus mengalir melalui antrean animasi/pertempuran (npcWarQueue -> onAutoResolve)
                        // agar tidak terjadi aneksasi siluman tanpa visual tank di peta.
                    });

                    setNewsList(prev => [...generatedNewsItems, ...prev]);
                }
            }

            // 6. Notifikasi Defisit Listrik Grid Nasional (Kelipatan -5%: -5, -10, -15, ...)
            const electricityProduction = calculateActualElectricityProduction(countryDetail, metadata);
            const totalElectricityProd = electricityProduction.actualTotal;
            logElectricityProductionCalculation(electricityProduction, 'notification');
            const totalElectricityCons = getCountryConsumptionBreakdown(countryDetail, metadata).totalAllBreakdownConsumption;
            let currentListrikStep = countryDetail?.last_notified_listrik_step || 0;

            if (totalElectricityCons > 0 && totalElectricityProd < totalElectricityCons) {
                const deficitMW = totalElectricityCons - totalElectricityProd;
                const deficitPct = (deficitMW / totalElectricityCons) * 100;
                const deficitStep = Math.floor(deficitPct / 5) * 5;

                if (deficitStep >= 5 && deficitStep !== currentListrikStep) {
                    newNotifsToAdd.push(generateListrikDefisitNotification(
                        totalElectricityProd,
                        totalElectricityCons,
                        deficitMW,
                        deficitPct,
                        deficitStep,
                        currentDateStr,
                        language
                    ));
                    currentListrikStep = deficitStep;
                }
            } else if (totalElectricityProd >= totalElectricityCons) {
                currentListrikStep = 0;
            }

            // 7. Notifikasi Defisit Hunian Permukiman (Maksimal 1 kali sebulan / interval minimal 30 hari)
            const DEFAULT_HUNIAN_CAPACITIES: Record<string, number> = {
                rumah_subsidi: 5,
                apartemen: 6000,
                mansion: 10,
            };
            const findHousingMeta = (key: string) => {
                if (!metadata) return undefined;
                if (metadata[key]) return metadata[key];
                for (const k of Object.keys(metadata)) {
                    const entry = metadata[k];
                    if (!entry) continue;
                    if (entry.dataKey === key || k.endsWith(`_${key}`) || k === `1_${key}`) return entry;
                }
                return undefined;
            };

            let totalHousingCap = 0;
            const hunianBuildingKeys = ["rumah_subsidi", "apartemen", "mansion"] as const;
            hunianBuildingKeys.forEach((key) => {
                const count = Number(countryDetail?.[key]) || 0;
                const bMeta = findHousingMeta(key);
                const baseCap = Number(bMeta?.kapasitas) || DEFAULT_HUNIAN_CAPACITIES[key] || 0;
                const effectiveCap = applyTotalHousingCapacityBonus(baseCap, countryDetail);
                totalHousingCap += count * effectiveCap;
            });

            const totalPop = Number(countryDetail?.jumlah_penduduk) || 0;
            const housingShortage = Math.max(0, totalPop - totalHousingCap);
            // Sinkronkan indeks kepuasan perumahan dengan formula resmi HunianPermukimanModal / calculateHunianScore
            const housingSatisfaction = totalPop > 0
                ? (totalHousingCap <= 0 ? 1 : Math.min(100, Math.max(1, Math.round((Math.min(totalHousingCap / totalPop, 1)) * 100))))
                : (countryDetail?.satisfaction?.housing !== undefined ? Number(countryDetail.satisfaction.housing) : 100);

            let nextHunianNotificationDate: string | null = countryDetail?.last_notified_hunian_date || null;
            const daysSinceLastHunianNotif = nextHunianNotificationDate
                ? getDaysDifference(nextHunianNotificationDate, currentDateStr)
                : Number.POSITIVE_INFINITY;

            // Hanya memicu notifikasi defisit hunian jika terjadi krisis nyata dan sudah berselang minimal 30 hari (sebulan sekali)
            if (daysSinceLastHunianNotif >= 30 && housingShortage > 0 && housingSatisfaction < 100 && (housingSatisfaction <= 40 || housingShortage >= 1000)) {
                const percentageMet = totalPop > 0 ? Math.min(100, (totalHousingCap / totalPop) * 100) : 0;
                newNotifsToAdd.push(generateHunianDefisitNotification(
                    totalHousingCap,
                    totalPop,
                    housingShortage,
                    percentageMet,
                    housingSatisfaction,
                    currentDateStr
                ));
                nextHunianNotificationDate = currentDateStr;
            }

            // 8. Notifikasi defisit kategori pangan inti (Maksimal 1 kali sebulan / interval minimal 30 hari)
            const foodCoverageGroups = calculateFoodCoverageByGroup(countryDetail, metadata);
            const deficitFoodCategories = foodCoverageGroups
                .filter(group => group.coverage < 0.95)
                .map(group => group.label);
            const weightedFoodCoverage = foodCoverageGroups.reduce(
                (sum, group) => sum + group.coverage * group.weight,
                0
            );

            let nextPanganNotificationDate: string | null = countryDetail?.last_notified_pangan_date || null;
            const daysSinceLastPanganNotif = nextPanganNotificationDate
                ? getDaysDifference(nextPanganNotificationDate, currentDateStr)
                : Number.POSITIVE_INFINITY;

            if (daysSinceLastPanganNotif >= 30 && (deficitFoodCategories.length >= 2 || weightedFoodCoverage < 0.85 || foodCoverageGroups.some(group => group.coverage < 0.7))) {
                newNotifsToAdd.push(generatePanganDefisitNotification(
                    deficitFoodCategories.length,
                    foodCoverageGroups.length,
                    deficitFoodCategories,
                    currentDateStr
                ));
                nextPanganNotificationDate = currentDateStr;
            }

            // 9. Notifikasi Defisit Tempat Umum & Layanan Publik (Maksimal 1 kali sebulan / interval minimal 30 hari jika skor <= 20)
            const tempatUmumScore = calculateLayananPublikScore(countryDetail);
            let nextTempatUmumNotificationDate: string | null = countryDetail?.last_notified_tempat_umum_date || null;
            const daysSinceLastTempatUmumNotif = nextTempatUmumNotificationDate
                ? getDaysDifference(nextTempatUmumNotificationDate, currentDateStr)
                : Number.POSITIVE_INFINITY;

            if (daysSinceLastTempatUmumNotif >= 30 && tempatUmumScore <= 20) {
                newNotifsToAdd.push(generateTempatUmumDefisitNotification(
                    tempatUmumScore,
                    totalPop,
                    currentDateStr
                ));
                nextTempatUmumNotificationDate = currentDateStr;
            }

            // Pisahkan notifikasi critical (bantuan sekutu, diserang, sanksi) agar tidak tersaring generator cap
            const criticalNotifs = newNotifsToAdd.filter(n =>
                n && (n.priority === 'critical' || n.tradeType === 'bantuan_sekutu' || n.tradeType === 'diserang')
            );
            const nonCriticalNotifs = newNotifsToAdd.filter(n =>
                !n || (n.priority !== 'critical' && n.tradeType !== 'bantuan_sekutu' && n.tradeType !== 'diserang')
            );

            // Pisahkan notifikasi diplomasi & perdagangan agar tidak selalu tersingkir oleh krisis domestik
            const DIPLOMATIC_TRADE_TYPES = new Set([
                'jual',
                'beli',
                'penawaran_pakta_non_agresi',
                'penawaran_aliansi_pertahanan',
                'penawaran_kontrak_penelitian',
                'penawaran_hubungan_dagang',
                'penawaran_kedutaan_besar'
            ]);
            const diplomaticCandidates = nonCriticalNotifs.filter(n => n && DIPLOMATIC_TRADE_TYPES.has(String(n.tradeType)));
            const generalCandidates = nonCriticalNotifs.filter(n => !n || !DIPLOMATIC_TRADE_TYPES.has(String(n.tradeType)));

            const MAX_GENERATOR_CAP = 3;
            const cappedNotifs: Array<NotificationMessage & { tradeType?: string }> = [...criticalNotifs];

            // Pastikan jika ada penawaran diplomasi/dagang yang lolos undian harian, berikan 1 slot prioritas
            if (diplomaticCandidates.length > 0) {
                const monthlyTreatyOffer = diplomaticCandidates.find(notification =>
                    [
                        'penawaran_hubungan_dagang',
                        'penawaran_pakta_non_agresi',
                        'penawaran_kontrak_penelitian',
                        'penawaran_aliansi_pertahanan',
                    ].includes(String(notification.tradeType))
                );
                const pickedDiplomacy = diplomaticCandidates.find(notification =>
                    String(notification.tradeType) === 'penawaran_kedutaan_besar'
                ) || monthlyTreatyOffer
                    || diplomaticCandidates[Math.floor(Math.random() * diplomaticCandidates.length)];
                cappedNotifs.push(pickedDiplomacy);
            }

            const remainingQuota = MAX_GENERATOR_CAP - cappedNotifs.length;
            if (remainingQuota > 0 && generalCandidates.length > 0) {
                try {
                    const selectedGeneral = await selectDailyNotificationsInRust(
                        generalCandidates,
                        Math.floor(Math.random() * 0x1_0000_0000),
                        remainingQuota,
                    );
                    cappedNotifs.push(...selectedGeneral);
                } catch (error) {
                    console.error('Rust inbox selection failed; using TypeScript fallback:', error);
                    const shuffled = generalCandidates.filter(n => n && n.id).sort(() => Math.random() - 0.5);
                    const usedKinds = new Set<string>(cappedNotifs.map(n => String(n.tradeType || n.type || n.title)));
                    for (const notif of shuffled) {
                        const kind = String(notif.tradeType || notif.type || notif.title);
                        if (usedKinds.has(kind)) continue;
                        usedKinds.add(kind);
                        cappedNotifs.push(notif);
                        if (cappedNotifs.length >= MAX_GENERATOR_CAP) break;
                    }
                }
            }

            if (cappedNotifs.length > 0) {
                setNotifications(prev => {
                    const existingIds = new Set(prev.map(n => n.id));
                    const uniqueNew: NotificationMessage[] = [];
                    for (const notif of cappedNotifs) {
                        if (!notif || !notif.id || existingIds.has(notif.id)) continue;
                        if (
                            (notif as any).tradeType === 'diserang' &&
                            prev.some(existing =>
                                (existing as any).tradeType === 'diserang' &&
                                areSameWarCountry((existing as any).enemyCountry, (notif as any).enemyCountry) &&
                                existing.timestamp === notif.timestamp
                            )
                        ) continue;
                        if (
                            (notif as any).tradeType === 'bantuan_sekutu' &&
                            prev.some(existing =>
                                (existing as any).tradeType === 'bantuan_sekutu' &&
                                areSameWarCountry((existing as any).allyCountry, (notif as any).allyCountry) &&
                                areSameWarCountry((existing as any).attackerCountry, (notif as any).attackerCountry) &&
                                (existing as any).status === 'pending'
                            )
                        ) continue;
                        existingIds.add(notif.id);
                        uniqueNew.push(notif);
                    }

                    // Cek kedaluwarsa otomatis notifikasi bantuan sekutu yang masih pending
                    const playerCountryName = userCountryName;
                    const defenseAlliances: string[] = Array.isArray(countryDetail?.defenseAlliances) ? countryDetail.defenseAlliances : [];
                    
                    const updatedPrev = prev.map(notif => {
                        if ((notif as any).tradeType === 'bantuan_sekutu' && (notif as any).status === 'pending') {
                            const allyNotif = notif as unknown as BantuanSekutuNotification;
                            const hasActiveAlly = defenseAlliances.some((ally: string) =>
                                areSameWarCountry(ally, allyNotif.allyCountry, undefined, allyNotif.allyIso)
                            );
                            const expired = expireAllyHelpRequest(allyNotif, {
                                currentDateStr,
                                isWarEnded: false,
                                hasActiveAlliance: hasActiveAlly,
                            });
                            if (expired.status === 'expired' && !allyNotif.isHandled) {
                                setRelationModifier(
                                    playerCountryName,
                                    allyNotif.allyCountry,
                                    BANTUAN_SEKUTU_CONFIG.relationPenaltyReject
                                );
                            }
                            return expired as unknown as NotificationMessage;
                        }
                        return notif;
                    });

                    return uniqueNew.length > 0 ? [...uniqueNew, ...updatedPrev] : updatedPrev;
                });
            }

            setCountryDetail((prev: any) => {
                if (!prev) return prev;
                const currentPop = Number(prev.jumlah_penduduk || 0);
                const totalCasualties = pendingDisasterCasualties + pendingOutbreakPopulationLoss;
                const nextPop = totalCasualties > 0 ? Math.max(0, currentPop - totalCasualties) : currentPop;

                const prevDisasters = Array.isArray(prev.active_disaster_effects) ? prev.active_disaster_effects : [];
                const nextDisasters = pendingDisasterEffect ? [...prevDisasters, pendingDisasterEffect] : prevDisasters;

                const prevOutbreaks = Array.isArray(prev.active_outbreaks) ? prev.active_outbreaks : [];
                const nextOutbreaks = pendingOutbreakEffect ? [...prevOutbreaks, pendingOutbreakEffect] : prevOutbreaks;

                const prevConsecutive = Number(prev.consecutive_outbreak_count || 0);
                const nextConsecutive = prevConsecutive + pendingConsecutiveOutbreakBoost;
                const savedAidDeliveries = Array.isArray(prev.ongoingAidDeliveries)
                    ? prev.ongoingAidDeliveries as unknown[]
                    : [];
                const aidDeliveriesById = new Map<string, unknown>();
                for (const delivery of savedAidDeliveries) {
                    if (typeof delivery !== 'object' || delivery === null) continue;
                    const id = (delivery as Record<string, unknown>).id;
                    if (typeof id === 'string') aidDeliveriesById.set(id, delivery);
                }
                const nextState = {
                    ...prev,
                    jumlah_penduduk: nextPop,
                    active_disaster_effects: nextDisasters,
                    active_outbreaks: nextOutbreaks,
                    consecutive_outbreak_count: nextConsecutive,
                    last_checked_notification_date: currentDateStr,
                    ...(nextPandemicSchedule ? { pandemic_schedule: nextPandemicSchedule } : {}),
                    ...(invasionPendingState.__invasionSchedulePending
                        ? { invasion_schedule: invasionPendingState.__invasionSchedulePending }
                        : {}),
                    zero_relation_invasion_schedules:
                        invasionPendingState.__zeroRelationInvasionSchedulesPending ?? {},
                    world_news_country_cursor: worldNewsResult.nextCursor,
                    last_notified_listrik_step: currentListrikStep,
                    last_notified_hunian_date: nextHunianNotificationDate,
                    last_notified_pangan_date: nextPanganNotificationDate,
                    last_notified_tempat_umum_date: nextTempatUmumNotificationDate,
                    ongoingAidDeliveries: Array.from(aidDeliveriesById.values()),
                    ...(diplomaticOfferStateForSave
                        ? { diplomaticOfferState: diplomaticOfferStateForSave }
                        : {})
                };
                const marketStartDay = Math.floor(Date.UTC(
                    currentDate.getFullYear(),
                    currentDate.getMonth(),
                    currentDate.getDate(),
                ) / 86_400_000);
                const newMarketEvents: MarketEvent[] = [];
                if (pendingDisasterEffect) {
                    newMarketEvents.push({
                        id: `disaster:${pendingDisasterEffect.id}`,
                        kind: 'disaster',
                        startDay: marketStartDay,
                        halfLifeDays: 20,
                        magnitude: 0.3,
                        affected: Object.fromEntries(
                            Object.entries(COMMODITY_CLASS)
                                .filter(([, commodityClass]) => commodityClass === 'pangan' || commodityClass === 'olahan')
                                .map(([commodity]) => [commodity, 0.5]),
                        ),
                        sourceCountries: [userCountryName],
                    });
                }
                if (pendingOutbreakEffect) {
                    newMarketEvents.push({
                        id: `pandemic:${pendingOutbreakEffect.id}`,
                        kind: 'pandemic',
                        startDay: marketStartDay,
                        halfLifeDays: 35,
                        magnitude: 0.25,
                        affected: Object.fromEntries(
                            Object.entries(COMMODITY_CLASS).map(([commodity, commodityClass]) => [
                                commodity,
                                commodityClass === 'pangan' ? 0.35
                                    : commodityClass === 'manufaktur' || commodityClass === 'olahan' ? -0.5
                                        : -0.15,
                            ]),
                        ),
                        sourceCountries: [userCountryName],
                    });
                }
                return newMarketEvents.reduce(
                    (state, marketEvent) => registerMarketEvent(state, marketEvent),
                    nextState,
                );
            });
        };

        const idleWindow = window as Window & {
            requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
            cancelIdleCallback?: (id: number) => void;
        };
        const interactionActive = () =>
            Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) ||
            isTimeControllerHoveredRef.current;
        const cancelNotificationGenerator = () => {
            if (idleCallbackId !== null) {
                idleWindow.cancelIdleCallback?.(idleCallbackId);
                idleCallbackId = null;
            }
            if (fallbackTimerId !== null) {
                window.clearTimeout(fallbackTimerId);
                fallbackTimerId = null;
            }
        };
        const scheduleNotificationGenerator = () => {
            cancelNotificationGenerator();
            if (interactionActive()) return;
            if (idleWindow.requestIdleCallback) {
                idleCallbackId = idleWindow.requestIdleCallback(() => {
                    idleCallbackId = null;
                    if (!interactionActive()) void runNotificationGenerator().catch(error => {
                        console.error('Daily inbox/news generator failed:', error);
                    });
                }, { timeout: 1000 });
            } else {
                fallbackTimerId = window.setTimeout(() => {
                    fallbackTimerId = null;
                    if (!interactionActive()) void runNotificationGenerator().catch(error => {
                        console.error('Daily inbox/news generator failed:', error);
                    });
                }, 250);
            }
        };
        const pauseNotificationGenerator = () => cancelNotificationGenerator();
        window.addEventListener('neosantara:map-pan-started', pauseNotificationGenerator);
        window.addEventListener('neosantara:time-controller-hovered', pauseNotificationGenerator);
        window.addEventListener('neosantara:map-pan-ended', scheduleNotificationGenerator);
        window.addEventListener('neosantara:time-controller-idle', scheduleNotificationGenerator);
        scheduleNotificationGenerator();
        return () => {
            cancelNotificationGenerator();
            window.removeEventListener('neosantara:map-pan-started', pauseNotificationGenerator);
            window.removeEventListener('neosantara:time-controller-hovered', pauseNotificationGenerator);
            window.removeEventListener('neosantara:map-pan-ended', scheduleNotificationGenerator);
            window.removeEventListener('neosantara:time-controller-idle', scheduleNotificationGenerator);
        };
    }, [
        currentDate,
        countryDetail,
        notifications,
        metadata,
        setCountryDetail,
        isBilateralWarWithCountry,
        isDiplomacyBlockedWithCountry,
    ]);

    const nonModalMenus = [
        "",
        "Peta Taktis",
        "Kepuasan",
        "Populasi",
        "ProduksiKonsumsi",
        "Ekonomi",
        "Pembangunan",
        "Pertahanan",
        "Geopolitik",
        "Sosial & Budaya",
        "Kementerian"
    ];
    const isMapInteractionDisabled =
        !isSelectingIcbmTarget && (
            isSaveModalOpen ||
            isPresidentMenuOpen ||
            isRestartConfirmOpen ||
            countryDetailModalOpen ||
            playerDetailModalOpen ||
            inboxModalOpen ||
            giftModalOpen ||
            newsModalOpen ||
            !nonModalMenus.includes(activeMenu)
        );

    const dateTextRef = useRef<HTMLSpanElement | null>(null);
    const progressBarRef = useRef<HTMLDivElement | null>(null);
    const timeManagerRef = useRef<SimulationTimeManager | null>(null);
    const calendarRef = useRef<any>(null);
    const resumeGameTimeAfterWar = () => {
        const pauseState = warPauseStateRef.current;
        warPauseStateRef.current = null;
        if (!pauseState || pauseState.wasPaused) return;

        isPausedRef.current = false;
        setIsPaused(false);
        timeManagerRef.current?.setPaused(false);
    };
    const wasmModuleRef = useRef<any>(null);
    const mapFeatureColorSyncRef = useRef<() => void>(() => {});
    const hasInitRef = useRef(false);
    const wheelIdleTimerRef = useRef<NodeJS.Timeout | null>(null);
    const panEndGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const isTimeControllerHoveredRef = useRef(false);
    const playerDailyTickInFlightRef = useRef(false);
    const playerDailyTickRerunRef = useRef(false);
    const dailyTickGenerationRef = useRef(0);
    const playerDailyTickRunnerRef = useRef<() => void>(() => {});
    const lastMapInteractionAtRef = useRef(0);
    const pendingDateRef = useRef<Date | null>(null);
    const pendingDateTimingRef = useRef<{
        dateKey: string;
        tickAt: number;
        commitStartedAt: number | null;
        source: 'clock' | 'date-commit';
        rustDateMs: number;
    } | null>(null);
    const longTaskEntriesRef = useRef<PerformanceEntry[]>([]);
    const dateCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (typeof PerformanceObserver === 'undefined' ||
            !PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;

        const observer = new PerformanceObserver(list => {
            const now = performance.now();
            longTaskEntriesRef.current = [
                ...longTaskEntriesRef.current,
                ...list.getEntries(),
            ].filter(entry => entry.startTime + entry.duration > now - 30_000);
        });
        observer.observe({ entryTypes: ['longtask'] });

        return () => observer.disconnect();
    }, []);

    const schedulePendingDateCommit = useCallback((force = false) => {
        if (!pendingDateRef.current) return;
        if (dateCommitTimerRef.current !== null) {
            clearTimeout(dateCommitTimerRef.current);
            dateCommitTimerRef.current = null;
        }

        const commit = (wasDeferred: boolean) => {
            dateCommitTimerRef.current = null;
            if (!pendingDateRef.current) return;
            const pendingDate = pendingDateRef.current;
            pendingDateRef.current = null;
            const dateKey = `${pendingDate.getFullYear()}-${pendingDate.getMonth()}-${pendingDate.getDate()}`;
            const pendingTiming = pendingDateTimingRef.current;
            if (pendingTiming?.dateKey === dateKey) {
                pendingTiming.commitStartedAt = performance.now();
                if (wasDeferred) {
                    pendingTiming.source = 'date-commit';
                }
            }
            startTransition(() => setCurrentDate(pendingDate));
        };

        const isPanOrHoverActive =
            !force &&
            typeof window !== 'undefined' &&
            (Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) ||
                isTimeControllerHoveredRef.current);

        if (isPanOrHoverActive) {
            // Tunda commit React state selama user sedang menggeser/zoom peta agar main thread 100% fokus ke 60fps rendering canvas;
            // teks tanggal & progress bar di HUD tetap jalan real-time via DOM ref.
            dateCommitTimerRef.current = setTimeout(() => {
                dateCommitTimerRef.current = null;
                schedulePendingDateCommit(false);
            }, 180);
            return;
        }

        commit(false);
    }, []);

    useEffect(() => {
        if (
            process.env.NODE_ENV === 'production' &&
            process.env.NEXT_PUBLIC_ENABLE_DATE_TIMING_LOG !== '1'
        ) {
            return;
        }
        const timing = pendingDateTimingRef.current;
        if (!timing || timing.commitStartedAt === null) return;

        const dateKey = `${currentDate.getFullYear()}-${currentDate.getMonth()}-${currentDate.getDate()}`;
        if (timing.dateKey !== dateKey) return;

        let secondFrame = 0;
        const firstFrame = requestAnimationFrame(() => {
            secondFrame = requestAnimationFrame((paintedAt) => {
                if (pendingDateTimingRef.current !== timing) return;
                pendingDateTimingRef.current = null;

                const timingData = {
                    date: `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`,
                    tickToPaintMs: paintedAt - timing.tickAt,
                    commitMs: paintedAt - timing.commitStartedAt!,
                    queuedMs: timing.commitStartedAt! - timing.tickAt,
                    speed: timeManagerRef.current?.getSpeed() ?? 1,
                    source: timing.source,
                    rustDateMs: timing.rustDateMs,
                    longTaskMs: longTaskEntriesRef.current.reduce((total, entry) => {
                        const overlap = Math.max(
                            0,
                            Math.min(paintedAt, entry.startTime + entry.duration) -
                                Math.max(timing.tickAt, entry.startTime),
                        );
                        return total + overlap;
                    }, 0),
                    playerPresent: Boolean(countryDetail?.country_slug),
                };
                longTaskEntriesRef.current = longTaskEntriesRef.current.filter(
                    entry => entry.startTime + entry.duration > timing.tickAt,
                );
                void fetch('/api/simulation-date-timing', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(timingData),
                    keepalive: true,
                }).then(response => {
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }
                }).catch(error => {
                    console.error('Failed to send the date-change timing log to the server terminal:', error);
                });
            });
        });

        return () => {
            cancelAnimationFrame(firstFrame);
            if (secondFrame !== 0) cancelAnimationFrame(secondFrame);
        };
    }, [currentDate, countryDetail?.country_slug]);

    const markMapInteraction = useCallback(() => {
        mapInteractionGenerationRef.current += 1;
        lastMapInteractionAtRef.current = Date.now();
        if (dateCommitTimerRef.current !== null) {
            clearTimeout(dateCommitTimerRef.current);
            dateCommitTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        const handleGlobalMouseUp = (e: MouseEvent) => {
            // Hindari memproses event hasil dispatch kita sendiri untuk mencegah loop tak terbatas
            if (e.target && (e.target as HTMLElement).id === 'map-canvas') return;

            const canvas = document.getElementById('map-canvas');
            if (canvas) {
                const event = new MouseEvent('mouseup', {
                    bubbles: false, // Set false agar tidak memicu bubble up ke window lagi
                    cancelable: true,
                    view: window,
                });
                canvas.dispatchEvent(event);
            }
        };

        window.addEventListener('mouseup', handleGlobalMouseUp);
        return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
    }, []);

    // Hide BottomNav when inbox, gift, or news modal is opened — and show it again when they all close
    const notifModalMountedRef = React.useRef(false);
    useEffect(() => {
        if (!notifModalMountedRef.current) {
            notifModalMountedRef.current = true;
            return; // skip initial mount
        }
        if (inboxModalOpen || giftModalOpen || newsModalOpen || penelitianModalOpen || missionModalOpen || shopModalOpen) {
            window.dispatchEvent(new Event('hide_strategy_modal'));
        } else {
            window.dispatchEvent(new Event('show_strategy_modal'));
        }
    }, [inboxModalOpen, giftModalOpen, newsModalOpen, penelitianModalOpen, missionModalOpen, shopModalOpen]);

    // Close inbox, gift, news, and penelitian modals if a navigation menu modal is opened
    useEffect(() => {
        if (!nonModalMenus.includes(activeMenu)) {
            setInboxModalOpen(false);
            setGiftModalOpen(false);
            setNewsModalOpen(false);
            setPenelitianModalOpen(false);
            setMissionModalOpen(false);
            setShopModalOpen(false);
        }
    }, [activeMenu]);

    // Deteksi aksi user / perubahan pembangunan / kebijakan / anggaran negara saat misi sedang aktif
    const lastCountryDetailStateRef = React.useRef<string>('');
    useEffect(() => {
        if (!countryDetail) return;
        const serialized = JSON.stringify({
            anggaran: countryDetail.anggaran,
            ongoingConstructions: countryDetail.ongoingConstructions?.length || 0,
            populasi: countryDetail.populasi,
            produksi: countryDetail.produksi,
            kebijakan: countryDetail.kebijakan,
            armada: countryDetail.armada,
            fasilitas: countryDetail.fasilitas,
        });

        if (lastCountryDetailStateRef.current && lastCountryDetailStateRef.current !== serialized) {
            // Ada tindakan pembangunan, pelaksanaan event, alokasi anggaran, atau perubahan negara
            const activeMission = typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_active_mission') : null;
            if (activeMission) {
                try {
                    // Cek apakah misi aktif merupakan salah satu misi produksi dengan kuantitas khusus (0/5, dst.)
                    // Jika iya, biarkan recordBuildingProgress yang memvalidasi target terpenuhi
                    const rawProgressMap = gameStateStorage.getItem('presiden_simulator_mission_building_progress');
                    const bMap = rawProgressMap ? JSON.parse(rawProgressMap) : {};
                    const curProgress = Number(bMap[activeMission]) || 0;

                    const rawCompletions = gameStateStorage.getItem('presiden_simulator_mission_completions');
                    const compMap = rawCompletions ? JSON.parse(rawCompletions) : {};
                    const completionCount = Number(compMap[activeMission]) || 0;
                    const requiredTarget = 5 * (completionCount + 1);

                    const productionMissionIds = [
                        'tambang_emas', 'tambang_uranium', 'tambang_batu_bara', 'kilang_minyak_bumi',
                        'kilang_gas_alam', 'tambang_garam', 'tambang_litium', 'tambang_ltj', 'tambang_bijih_besi',
                        'pabrik_semikonduktor', 'pabrik_mesin', 'pabrik_besi', 'pabrik_semen_beton', 'pabrik_kayu',
                        'peternakan_ayam', 'peternakan_sapi_perah', 'peternakan_sapi_potong', 'peternakan_domba',
                        'sawah_padi', 'ladang_gandum', 'ladang_jagung', 'kebun_sayur', 'ladang_umbi',
                        'ladang_kedelai', 'kebun_sawit', 'kebun_kopi', 'kebun_teh', 'kebun_kakao', 'kebun_tebu', 'kebun_karet',
                        'tambak_udang', 'budidaya_mutiara', 'perikanan_ikan',
                        'pabrik_air_mineral', 'pabrik_gula', 'pabrik_roti', 'pabrik_daging', 'pabrik_mie_instan',
                        'pabrik_minyak_goreng', 'pabrik_susu', 'pabrik_beras'
                    ];

                    const isProductionBuildingMission = productionMissionIds.includes(activeMission);

                    // Jika ini misi pembangunan produksi dan target belum tercapai (misal belum mencapai 5), jangan tandai claimable
                    if (!isProductionBuildingMission || curProgress >= requiredTarget) {
                        const rawList = gameStateStorage.getItem('presiden_simulator_claimable_missions');
                        const list: string[] = rawList ? JSON.parse(rawList) : [];
                        if (!list.includes(activeMission)) {
                            list.push(activeMission);
                            gameStateStorage.setItem('presiden_simulator_claimable_missions', JSON.stringify(list));
                            window.dispatchEvent(new CustomEvent('mission_claimable_updated', { detail: { cardId: activeMission, claimableList: list } }));
                        }
                    }
                } catch { }
            }
        }
        lastCountryDetailStateRef.current = serialized;
    }, [countryDetail]);

    // Initialize high-performance simulation clock on mount
    useEffect(() => {
        let disposed = false;
        let manager: SimulationTimeManager | null = null;
        const initialLoadSave = typeof window !== 'undefined'
            ? window.sessionStorage.getItem('presiden_simulator_load_save')
            : null;
        const initialSyncActiveSnapshot = !initialLoadSave
            ? readSyncActiveGameSessionSnapshot<Record<string, unknown>>()
            : null;

        const initializeClock = async () => {
            await initializeSimulationClock();
            if (disposed) return;

            let lastDateKey = '';
            const timeManager = new SimulationTimeManager(
                (formattedDate) => {
                    if (dateTextRef.current) {
                        dateTextRef.current.textContent = formattedDate;
                    }
                    // Update React state HANYA saat tanggal (hari) benar-benar berganti
                    // untuk mencegah re-render React berlebihan & frame drop pada canvas map
                    const activeManager = timeManagerRef.current;
                    if (activeManager) {
                        const newDate = activeManager.getCurrentDate();
                        const dateKey = `${newDate.getFullYear()}-${newDate.getMonth()}-${newDate.getDate()}`;
                        if (dateKey !== lastDateKey) {
                            // Update lastDateKey SETELAH menyimpan pending date agar tidak terlewat
                            // jika schedulePendingDateCommit ditunda karena interaksi peta
                            pendingDateRef.current = newDate;
                            pendingDateTimingRef.current = !activeManager.getIsPaused()
                                ? {
                                    dateKey,
                                    tickAt: performance.now(),
                                    commitStartedAt: null,
                                    source: 'clock',
                                    rustDateMs: activeManager.getLastRustDateCalculationMs(),
                                }
                                : null;
                            lastDateKey = dateKey;
                            schedulePendingDateCommit();
                        }
                    }
                },
                (progress) => {
                    if (progressBarRef.current) {
                        progressBarRef.current.style.transform = `scaleX(${progress / 100})`;
                    }
                }
            );
            manager = timeManager;

            // Assign manager to ref immediately after construction
            timeManagerRef.current = timeManager;
            if (typeof window !== 'undefined') {
                (window as Window & { neosantara_time_controller?: SimulationTimeManager }).neosantara_time_controller = timeManager;
            }

            // Create calendar system with factory
            const calendarSystem = createSimulationCalendar(timeManager);
            calendarRef.current = calendarSystem;

            // Check if there is a save to load to restore the date
            if (typeof window !== 'undefined') {
                const loadSaveStr = sessionStorage.getItem('presiden_simulator_load_save') ?? initialLoadSave;
                const newGameMarker = gameStateStorage.getItem('presiden_simulator_new_game');
                // Reset hanya saat pemain benar-benar memulai game baru. Navigasi ke dialog lalu kembali
                // tidak boleh menghapus progress sesi yang masih berjalan.
                if (newGameMarker === '1') {
                    clearMissionProgressData();
                    clearAchievementProgressData();
                    gameStateStorage.setItem('player_diamonds', '500');
                    setPlayerDiamonds(0);
                    window.dispatchEvent(new CustomEvent('player_diamonds_updated', { detail: { diamonds: 0 } }));
                }

                if (newGameMarker === '1') {
                    clearExpelledOrganizationCountries();
                    clearAllOrganizationMembershipData();
                    clearActiveResolutionsForSession();
                    clearActiveSecurityCouncilItems();
                    clearReportedInvasionViolations();
                    gameStateStorage.removeItem('hutangModalLoanSources');
                    gameStateStorage.removeItem('hutangModalLoanSourcesLastRefresh');
                    gameStateStorage.removeItem('pbb_active_resolutions_v4');
                    gameStateStorage.removeItem('pbb_active_keamanan_v4');
                    gameStateStorage.removeItem('pbb_reported_war_ban_violations_v1');
                    gameStateStorage.removeItem('programNuklirActive');
                    gameStateStorage.removeItem('icbmBuildTask');
                    gameStateStorage.removeItem('neosantara_covert_personnel');
                    window.dispatchEvent(new CustomEvent('neosantara_covert_personnel_updated', { detail: { mataMata: 0, penyabot: 0 } }));
                    try {
                        sessionStorage.removeItem('programNuklirActive');
                        sessionStorage.removeItem('program_nuklir_modal_open');
                        sessionStorage.removeItem('icbm_detail_open');
                        sessionStorage.removeItem('perang_nuklir_detail_open');
                        void clearPendingGameSave().catch(error => {
                            console.error('Failed to clear save sementara:', error);
                        });
                    } catch (e) { }
                    clearActiveNpcCountrySimulationState();
                    (window as any).neosantara_annexed_countries = {};
                    (window as any).neosantara_country_color_overrides = {};
                    gameStateStorage.removeItem('presiden_simulator_new_game');
                }
                if (loadSaveStr || typeof initialSyncActiveSnapshot?.game_date === 'string') {
                    try {
                        const savedMetadata: unknown = loadSaveStr ? JSON.parse(loadSaveStr) : null;
                        const savedGameDate = typeof savedMetadata === 'object' && savedMetadata !== null
                            ? 'game_date' in savedMetadata && typeof savedMetadata.game_date === 'string'
                                ? savedMetadata.game_date
                                : 'gameDate' in savedMetadata && typeof savedMetadata.gameDate === 'string'
                                    ? savedMetadata.gameDate
                                    : ''
                            : '';
                        const targetDate = savedGameDate ||
                            (typeof initialSyncActiveSnapshot?.game_date === 'string'
                                ? initialSyncActiveSnapshot.game_date
                                : '');
                        if (targetDate) {
                            timeManager.setCurrentDate(new Date(targetDate));
                        }
                    } catch (err) {
                        console.error("Failed to restore date from save:", err);
                    }
                }
            }

            setCurrentDate(timeManager.getCurrentDate());
        };

        void initializeClock().catch((error: unknown) => {
            console.error('Failed to initialize Rust simulation clock:', error);
        });

        return () => {
            disposed = true;
            if (!manager) {
                if (dateCommitTimerRef.current !== null) {
                    clearTimeout(dateCommitTimerRef.current);
                    dateCommitTimerRef.current = null;
                }
                return;
            }

            if (typeof window !== 'undefined') {
                const runtimeWindow = window as Window & { neosantara_time_controller?: SimulationTimeManager };
                if (runtimeWindow.neosantara_time_controller === manager) {
                    delete runtimeWindow.neosantara_time_controller;
                }
            }
            manager.destroy();
            if (dateCommitTimerRef.current !== null) {
                clearTimeout(dateCommitTimerRef.current);
                dateCommitTimerRef.current = null;
            }
        };
    }, [markMapInteraction]);

    // Get Flag emoji helper
    const getFlagEmoji = (iso: string) => {
        if (!iso || iso.length !== 2) return null;
        const codePoints = iso.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0));
        return String.fromCodePoint(...codePoints);
    };

    const religionCacheKey = (countrySlug: string) =>
        `neosantara_country_religion_${countrySlug.trim().toLowerCase()}`;

    const cacheDatabaseReligion = (countrySlug: string, religion: string) => {
        if (typeof window === 'undefined' || !countrySlug || !religion) return;
        try {
            gameStateStorage.setItem(religionCacheKey(countrySlug), religion);
        } catch (error) {
            console.error('Failed to save cache agama country:', error);
        }
    };

    // Reusable function to load stats for a country
    const loadCountryStats = async (countryName: string, capitalName: string) => {
        const requestId = ++countryStatsRequestRef.current;
        const relPath = Object.entries(countryPaths).find(
            ([name]) => name.toLowerCase() === countryName.toLowerCase()
        )?.[1];

        if (!relPath) return;

        try {
            const responseData = await fetchClientJson<CountryRecord>(
                `/api/country-data?path=${encodeURIComponent(relPath)}`
            );
            if (requestId !== countryStatsRequestRef.current) return;
            const mergedData = applyNpcCountrySimulationState(responseData);
            const {
                pabrik_mesin_mobil: legacyCarMachineCount,
                pabrik_mesin_motor: legacyMotorMachineCount,
                mobil: legacyCarFactoryCount,
                sepeda_motor: legacyMotorFactoryCount,
                ...countryData
            } = mergedData;

            if (mergedData?.error) {
                console.warn(`Country data load error for ${countryName}:`, mergedData.error);
                return;
            }

            if (mergedData.country_slug && mergedData.religion) {
                cacheDatabaseReligion(mergedData.country_slug, mergedData.religion);
            }

            const loadedCountryDetail = {
                ...countryData,
                country: countryName,
                capital: mergedData.capital || capitalName,
                jumlah_penduduk: mergedData.jumlah_penduduk || 0,
                anggaran: mergedData.anggaran || 0,
                religion: mergedData.religion || '-',
                ideology: mergedData.ideology || '-',
                un_vote: mergedData.un_vote || 0,
                kepuasan: mergedData.kepuasan ?? 50,
                harga: mergedData?.harga || {},
                price_rice: mergedData?.harga?.harga_beras,
                price_fuel: mergedData?.harga?.harga_minyak_goreng,
                // Preserve satisfaction field if it exists
                satisfaction: mergedData.satisfaction || {},
                // Tax fields
                income_tax: mergedData.pajak?.penghasilan?.tarif ?? mergedData.income_tax,
                corporate: mergedData.pajak?.korporasi?.tarif ?? mergedData.corporate,
                ppn: mergedData.pajak?.ppn?.tarif ?? mergedData.ppn,
                cigarette_tax: mergedData.pajak?.bea_cukai?.tarif ?? mergedData.cigarette_tax,
                environment_tax: mergedData.pajak?.lingkungan?.tarif ?? mergedData.environment_tax,
                // Production/Extraction fields (ensure they're set from data files)
                emas: mergedData.emas ?? 0,
                uranium: mergedData.uranium ?? 0,
                batu_bara: mergedData.batu_bara ?? 0,
                minyak_bumi: mergedData.minyak_bumi ?? 0,
                gas_alam: mergedData.gas_alam ?? 0,
                garam: mergedData.garam ?? 0,
                litium: mergedData.litium ?? 0,
                logam_tanah_jarang: mergedData.logam_tanah_jarang ?? 0,
                bijih_besi: mergedData.bijih_besi ?? 0,
                // Building fields - Kelistrikan
                pembangkit_listrik_tenaga_nuklir: mergedData.pembangkit_listrik_tenaga_nuklir ?? 0,
                pembangkit_listrik_tenaga_air: mergedData.pembangkit_listrik_tenaga_air ?? 0,
                pembangkit_listrik_tenaga_surya: mergedData.pembangkit_listrik_tenaga_surya ?? 0,
                pembangkit_listrik_tenaga_uap: mergedData.pembangkit_listrik_tenaga_uap ?? 0,
                pembangkit_listrik_tenaga_gas: mergedData.pembangkit_listrik_tenaga_gas ?? 0,
                pembangkit_listrik_tenaga_angin: mergedData.pembangkit_listrik_tenaga_angin ?? 0,
                // Building fields - Manufaktur
                pabrik_semikonduktor: countryData.pabrik_semikonduktor ?? countryData.semikonduktor ?? 0,
                pabrik_besi: countryData.pabrik_besi ?? 0,
                pabrik_mesin: Number(countryData.pabrik_mesin
                    ?? (Number(legacyCarMachineCount ?? legacyCarFactoryCount ?? 0)
                        + Number(legacyMotorMachineCount ?? legacyMotorFactoryCount ?? 0))),
                semen_beton: countryData.semen_beton ?? 0,
                kayu: countryData.kayu ?? 0,
                // Building fields - Peternakan
                ayam_unggas: mergedData.ayam_unggas ?? 0,
                sapi_perah: mergedData.sapi_perah ?? 0,
                sapi_potong: mergedData.sapi_potong ?? 0,
                domba_kambing: mergedData.domba_kambing ?? 0,
                // Building fields - Agrikultur
                padi: mergedData.padi ?? 0,
                jagung: mergedData.jagung ?? 0,
                kedelai: mergedData.kedelai ?? 0,
                tebu: mergedData.tebu ?? 0,
                kelapa_sawit: mergedData.kelapa_sawit ?? 0,
                cokelat: mergedData.cokelat ?? 0,
                kopi: mergedData.kopi ?? 0,
                // Building fields - Perikanan
                udang: mergedData.udang ?? 0,
                mutiara: mergedData.mutiara ?? 0,
                ikan: mergedData.ikan ?? 0,
                // Building fields - Olahan Pangan
                air_mineral: mergedData.air_mineral ?? 0,
                gula: mergedData.gula ?? 0,
                roti: mergedData.roti ?? 0,
                pengolahan_daging: mergedData.pengolahan_daging ?? 0,
                mie_instan: mergedData.mie_instan ?? 0,
                minyak_goreng: mergedData.minyak_goreng ?? 0,
                susu: mergedData.susu ?? 0,
                // Ongoing constructions array
                kesejahteraan_bonus: mergedData.kesejahteraan_bonus ?? 0,
                kesejahteraan_decay: mergedData.kesejahteraan_decay ?? 0,
                // Player nuclear progress starts empty; national defaults remain NPC-only.
                ...getPlayerNuclearState(mergedData, true),
            };
            setCountryDetail(loadedCountryDetail);
        } catch (e) {
            console.error("Failed to load country data:", e);
        }
    };

    useEffect(() => {
        if (
            typeof window === 'undefined' ||
            sessionStorage.getItem('presiden_simulator_load_save') ||
            gameStateStorage.getItem('presiden_simulator_new_game') === '1' ||
            readSyncActiveGameSessionSnapshot()
        ) return;

        let cancelled = false;
        void readActiveGameSessionSnapshot<Record<string, unknown>>()
            .then(snapshot => {
                const countryName = typeof snapshot?.country_name === 'string'
                    ? snapshot.country_name
                    : '';
                if (
                    cancelled ||
                    restartInProgressRef.current ||
                    !snapshot ||
                    !countryName ||
                    sessionStorage.getItem('presiden_simulator_load_save') ||
                    gameStateStorage.getItem('presiden_simulator_new_game') === '1'
                ) return;

                sessionStorage.setItem('presiden_simulator_load_save', JSON.stringify({
                    id: snapshot.id ?? 1,
                    country_name: countryName,
                    countryName,
                    game_date: snapshot.game_date ?? '',
                    pendingSaveId: 'active-session-indexeddb',
                }));
                window.location.reload();
            })
            .catch(error => {
                console.warn('Failed to recover the active session from IndexedDB:', error);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    // Client-side query param extraction & profile fetching
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const syncActiveSnapshot = !sessionStorage.getItem('presiden_simulator_load_save') && gameStateStorage.getItem('presiden_simulator_new_game') !== '1'
                ? readSyncActiveGameSessionSnapshot<any>()
                : null;
            if (syncActiveSnapshot && syncActiveSnapshot.country_name) {
                // Jangan hapus atau reload, langsung jadikan sebagai target load pending
                const metadata = {
                    id: syncActiveSnapshot.id ?? 1,
                    country_name: syncActiveSnapshot.country_name,
                    countryName: syncActiveSnapshot.country_name,
                    game_date: syncActiveSnapshot.game_date ?? '',
                    pendingSaveId: 'active-session-sync',
                };
                sessionStorage.setItem('presiden_simulator_load_save', JSON.stringify(metadata));
                (window as any).__neosantara_active_sync_save = syncActiveSnapshot;
            }

            const loadSaveStr = sessionStorage.getItem('presiden_simulator_load_save');
            const isNewGame = gameStateStorage.getItem('presiden_simulator_new_game') === '1';
            clearUnpersistedOrganizationMembershipState();
            if (loadSaveStr || isNewGame) {
                setActivePlayerAttack(null);
            }
            const returningFromDialog = sessionStorage.getItem('presiden_simulator_returning_from_dialog') === '1';
            sessionStorage.removeItem('presiden_simulator_returning_from_dialog');
            if (loadSaveStr) {
                void (async () => {
                    try {
                        const loadMetadata = JSON.parse(loadSaveStr);
                        const isActiveSessionSnapshotLoad =
                            loadMetadata?.pendingSaveId === 'active-session-indexeddb';
                        let savedState = (window as any).__neosantara_active_sync_save;
                        if (!savedState) {
                            savedState = isActiveSessionSnapshotLoad
                                ? await readActiveGameSessionSnapshot<ReturnType<typeof JSON.parse>>()
                                : await readPendingGameSave<ReturnType<typeof JSON.parse>>();
                        }
                        if (!savedState && !isActiveSessionSnapshotLoad) {
                            savedState = await readActiveGameSessionSnapshot<ReturnType<typeof JSON.parse>>();
                        }
                        if (!savedState) {
                            console.warn('Data save yang dipilih tidak ditemukan di penyimpanan sementara.');
                            return;
                        }
                        const savedCountryName = String(savedState.country_name || '');
                        const chosen = COUNTRIES_DATA.find(
                            c => c.country.toLowerCase() === savedCountryName.toLowerCase()
                        );
                        if (!chosen) return;

                        setSelectedCountry(chosen);
                        const savedDetail = savedState.countryDetail && typeof savedState.countryDetail === 'object'
                            ? savedState.countryDetail
                            : {};
                        const savedOrganizationMemberships = Array.isArray(savedDetail.organizationMemberships)
                            ? savedDetail.organizationMemberships.filter(
                                (organization: unknown): organization is string => typeof organization === 'string'
                            )
                            : [];
                        restoreUserJoinedOrgs(chosen.country, savedOrganizationMemberships);
                        const {
                            __neosantara_game_session: savedSessionState,
                            pabrik_mesin_mobil: legacyCarMachineCount,
                            pabrik_mesin_motor: legacyMotorMachineCount,
                            mobil: legacyCarFactoryCount,
                            sepeda_motor: legacyMotorFactoryCount,
                            inventory_pabrik_mesin_mobil: legacyCarMachineInventory,
                            inventory_pabrik_mesin_motor: legacyMotorMachineInventory,
                            ...savedCountryDetail
                        } = savedDetail;
                        const sessionState = savedSessionState && typeof savedSessionState === 'object'
                            ? savedSessionState
                            : {};
                        restoreNpcCountrySimulationState(sessionState.npcSimulation ?? null);
                        const savedAnnexed = (sessionState.annexedCountries || {}) as AnnexedTerritories;
                        const restoredAnnexed = Object.fromEntries(
                            Object.entries(savedAnnexed).map(([key, info]) => {
                                if (!info?.isPbbOccupied) return [key, info];
                                const pbbLiberationCountry = info.pbbLiberationCountry || (
                                    info.attackerCountry && areSameWarCountry(
                                        info.attackerCountry,
                                        chosen.country,
                                        info.attackerIso,
                                        chosen.iso
                                    )
                                        ? chosen.country
                                        : undefined
                                );
                                return [key, {
                                    ...info,
                                    attackerCountry: 'Perserikatan Bangsa-Bangsa',
                                    attackerIso: 'un',
                                    pbbLiberationCountry,
                                }];
                            })
                        ) as AnnexedTerritories;
                        const restoredOverrides: Record<string, string> = {
                            ...(sessionState.countryColorOverrides
                            || savedState.countryColorOverrides
                            || {}),
                        };
                        Object.entries(restoredAnnexed).forEach(([key, info]) => {
                            if (info?.isPbbOccupied) restoredOverrides[key] = '#009EDB';
                        });
                        const restoredCityOwners = Object.fromEntries(
                            Object.entries((sessionState.cityOwner || {}) as CityOwnerStore).map(([cityId, owner]) => {
                                const originalCountry = COUNTRIES_DATA.find(country =>
                                    normalizeMapKey(country.iso) === normalizeMapKey(owner.countryIso)
                                );
                                const countryAliases = new Set([
                                    normalizeMapKey(owner.countryIso),
                                    `iso${normalizeMapKey(owner.countryIso)}`,
                                    normalizeMapKey(originalCountry?.country),
                                ]);
                                const countryOccupation = Object.entries(restoredAnnexed)
                                    .find(([key]) => countryAliases.has(normalizeMapKey(key)))?.[1];
                                const isPbbOccupied = owner.isPbbOccupied || countryOccupation?.isPbbOccupied;
                                if (!isPbbOccupied) return [cityId, owner];
                                const pbbLiberationCountry = owner.pbbLiberationCountry ||
                                    countryOccupation?.pbbLiberationCountry ||
                                    (owner.ownerCountry && areSameWarCountry(
                                        owner.ownerCountry,
                                        chosen.country,
                                        owner.ownerIso,
                                        chosen.iso
                                    )
                                        ? chosen.country
                                        : undefined);
                                return [cityId, {
                                    ...owner,
                                    ownerCountry: 'Perserikatan Bangsa-Bangsa',
                                    ownerIso: 'un',
                                    ownerColor: '#009EDB',
                                    isPbbOccupied: true,
                                    pbbLiberationCountry,
                                }];
                            })
                        ) as CityOwnerStore;
                        setCountryColorOverrides(restoredOverrides);
                        (window as any).neosantara_country_color_overrides = restoredOverrides;
                        (window as any).neosantara_annexed_countries = restoredAnnexed;
                        (window as any).neosantara_city_owner = restoredCityOwners;
                        (window as any).neosantara_province_religion_overrides = sessionState.provinceReligionOverrides || {};
                        (window as any).neosantara_province_ideology_overrides = sessionState.provinceIdeologyOverrides || {};
                        if (sessionState.playerAttack) {
                            (window as any).neosantara_player_attack = sessionState.playerAttack;
                            setActivePlayerAttack(sessionState.playerAttack);
                        }
                        if (isMobileDevice() && Object.keys(restoredCityOwners).length > 0) {
                            void loadCityBoundaryCells('/city_province_cells.json');
                        }
                        window.dispatchEvent(new CustomEvent('map_territory_color_updated'));
                        let databaseReligion = '';
                        let databaseSlug = '';
                        let databaseSectorNationalization: Record<string, unknown> = {};
                        const relPath = Object.entries(countryPaths as Record<string, string>).find(
                            ([name]) => name.toLowerCase() === chosen.country.toLowerCase()
                        )?.[1];

                        if (!relPath) {
                            console.error(`Jalur profil ${chosen.country} not found; agama from database cannot dimuat.`);
                        } else {
                            try {
                                const response = await fetch(`/api/country-data?path=${encodeURIComponent(relPath)}`);
                                if (!response.ok) {
                                    throw new Error(`HTTP ${response.status}`);
                                }
                                const profile = await response.json();
                                if (profile?.error) throw new Error(profile.error);
                                databaseReligion = typeof profile?.religion === 'string' ? profile.religion : '';
                                databaseSlug = typeof profile?.country_slug === 'string' ? profile.country_slug : '';
                                if (
                                    profile?.sector_nationalization &&
                                    typeof profile.sector_nationalization === 'object' &&
                                    !Array.isArray(profile.sector_nationalization)
                                ) {
                                    databaseSectorNationalization = profile.sector_nationalization;
                                }
                                if (databaseSlug && databaseReligion) {
                                    cacheDatabaseReligion(databaseSlug, databaseReligion);
                                }
                            } catch (error) {
                                console.error(`Failed to load agama ${chosen.country} from database:`, error);
                            }
                        }

                        let cachedReligion = '';
                        const cacheSlug = databaseSlug || String(savedDetail.country_slug || savedCountryName);
                        try {
                            cachedReligion = gameStateStorage.getItem(religionCacheKey(cacheSlug)) || '';
                        } catch (error) {
                            console.error('Failed to read cache agama country:', error);
                        }

                        const restoredDetail: any = {
                            capital: savedState.capital || chosen.capital,
                            jumlah_penduduk: Number(savedState.jumlah_penduduk),
                            anggaran: Number(savedState.anggaran),
                            ideology: savedState.ideology || '-',
                            un_vote: Number(savedState.un_vote),
                            kepuasan: Number(savedState.kepuasan) || 50,
                            ...savedCountryDetail,
                            pabrik_mesin: Number(savedCountryDetail.pabrik_mesin
                                ?? (Number(legacyCarMachineCount ?? legacyCarFactoryCount ?? 0)
                                    + Number(legacyMotorMachineCount ?? legacyMotorFactoryCount ?? 0))),
                            inventory_pabrik_mesin: Number(savedCountryDetail.inventory_pabrik_mesin ?? 0)
                                + Number(legacyCarMachineInventory ?? 0)
                                + Number(legacyMotorMachineInventory ?? 0),
                            ...(databaseSlug ? { country_slug: databaseSlug } : {}),
                            sector_nationalization: {
                                ...databaseSectorNationalization,
                                ...(savedCountryDetail.sector_nationalization &&
                                    typeof savedCountryDetail.sector_nationalization === 'object' &&
                                    !Array.isArray(savedCountryDetail.sector_nationalization)
                                    ? savedCountryDetail.sector_nationalization
                                    : {}),
                            },
                            religion: savedDetail.religion || savedState.religion || databaseReligion || cachedReligion || '-',
                            pending_social_cultural_changes: Array.isArray(savedCountryDetail.pending_social_cultural_changes) ? savedCountryDetail.pending_social_cultural_changes : [],
                            subsidy_states: savedCountryDetail.subsidy_states || {},
                            sistem_ekonomi_val: savedCountryDetail.sistem_ekonomi_val !== undefined ? Number(savedCountryDetail.sistem_ekonomi_val) : 50,
                            policy_price_control: savedCountryDetail.policy_price_control || 'A',
                            policy_strategic_ownership: savedCountryDetail.policy_strategic_ownership || 'A',
                            policy_trade_policy: savedCountryDetail.policy_trade_policy || 'A',
                            policy_labor_regulation: savedCountryDetail.policy_labor_regulation || 'A',
                            policy_land_property_rights: savedCountryDetail.policy_land_property_rights || 'A',
                            policy_labor_unions_rights: savedCountryDetail.policy_labor_unions_rights || 'A',
                            policy_monetary_banking: savedCountryDetail.policy_monetary_banking || 'A',
                            opennessIndex: savedCountryDetail.opennessIndex !== undefined ? Number(savedCountryDetail.opennessIndex) : 73,
                            speechScore: savedCountryDetail.speechScore !== undefined ? Number(savedCountryDetail.speechScore) : 50,
                            religionScore: savedCountryDetail.religionScore !== undefined ? Number(savedCountryDetail.religionScore) : 60,
                            demoScore: savedCountryDetail.demoScore !== undefined ? Number(savedCountryDetail.demoScore) : 45,
                            transparencyScore: savedCountryDetail.transparencyScore !== undefined ? Number(savedCountryDetail.transparencyScore) : 55,
                            mediaScore: savedCountryDetail.mediaScore !== undefined ? Number(savedCountryDetail.mediaScore) : 50,
                            internetScore: savedCountryDetail.internetScore !== undefined ? Number(savedCountryDetail.internetScore) : 60,
                            borderScore: savedCountryDetail.borderScore !== undefined ? Number(savedCountryDetail.borderScore) : 40,
                            tradeScore: savedCountryDetail.tradeScore !== undefined ? Number(savedCountryDetail.tradeScore) : 60,
                            diplomacyScore: savedCountryDetail.diplomacyScore !== undefined ? Number(savedCountryDetail.diplomacyScore) : 80,
                            research_levels: savedCountryDetail.research_levels || {},
                            completed_research: Array.isArray(savedCountryDetail.completed_research) ? savedCountryDetail.completed_research : [],
                            active_research_by_category: savedCountryDetail.active_research_by_category || null,
                            active_research: savedCountryDetail.active_research || null,
                            active_research_end_date: savedCountryDetail.active_research_end_date || null,
                            researchContracts: Array.isArray(savedCountryDetail.researchContracts) ? savedCountryDetail.researchContracts : [],
                            nonAggressionPacts: Array.isArray(savedCountryDetail.nonAggressionPacts) ? savedCountryDetail.nonAggressionPacts : [],
                            nonAggressionPactHistory: Array.isArray(savedCountryDetail.nonAggressionPactHistory) ? savedCountryDetail.nonAggressionPactHistory : [],
                            defenseAlliances: Array.isArray(savedCountryDetail.defenseAlliances) ? savedCountryDetail.defenseAlliances : [],
                            ongoingDiplomacyRatifications: Array.isArray(savedCountryDetail.ongoingDiplomacyRatifications) ? savedCountryDetail.ongoingDiplomacyRatifications : [],
                            economicSanctions: savedCountryDetail.economicSanctions || sessionState.economicSanctionCounts || {},
                            taxedProvinces: Array.isArray(savedCountryDetail.taxedProvinces) ? savedCountryDetail.taxedProvinces : [],
                            poin_pendidikan: savedCountryDetail.poin_pendidikan !== undefined && savedCountryDetail.poin_pendidikan !== null ? Number(savedCountryDetail.poin_pendidikan) : undefined,
                            prasekolah: Number(savedCountryDetail.prasekolah || 0),
                            dasar: Number(savedCountryDetail.dasar || 0),
                            menengah: Number(savedCountryDetail.menengah || 0),
                            lanjutan: Number(savedCountryDetail.lanjutan || 0),
                            universitas: Number(savedCountryDetail.universitas || 0),
                            lembaga_pendidikan: Number(savedCountryDetail.lembaga_pendidikan || 0),
                            laboratorium: Number(savedCountryDetail.laboratorium || 0),
                            observatorium: Number(savedCountryDetail.observatorium || 0),
                            pusat_penelitian: Number(savedCountryDetail.pusat_penelitian || 0),
                            pusat_pengembangan: Number(savedCountryDetail.pusat_pengembangan || 0),
                            provinceTensions: savedCountryDetail.provinceTensions && typeof savedCountryDetail.provinceTensions === 'object' && !Array.isArray(savedCountryDetail.provinceTensions) ? savedCountryDetail.provinceTensions : {},
                            provinceReferendums: savedCountryDetail.provinceReferendums && typeof savedCountryDetail.provinceReferendums === 'object' && !Array.isArray(savedCountryDetail.provinceReferendums) ? savedCountryDetail.provinceReferendums : {},
                            provinceCasualties: savedCountryDetail.provinceCasualties && typeof savedCountryDetail.provinceCasualties === 'object' && !Array.isArray(savedCountryDetail.provinceCasualties) ? savedCountryDetail.provinceCasualties : {},
                            ...Object.fromEntries(
                                Object.entries(savedCountryDetail || {}).filter(([k]) => k.startsWith('menteri_') || k.startsWith('kem_') || k.startsWith('keamanan_') || k.startsWith('layanan_') || k.startsWith('inventory_') || k.startsWith('last_update_date_') || k.startsWith('build_date_') || k.startsWith('accumulated_'))
                            ),
                            ...Object.fromEntries(
                                NEOSANTARA_ALL_BUILDING_KEYS
                                    .filter(k => savedCountryDetail[k] !== undefined && savedCountryDetail[k] !== null)
                                    .map(k => [k, Number(savedCountryDetail[k]) || 0])
                            ),
                        };

                        await syncNationalizationDiplomacyRelations(
                            String(restoredDetail.country || restoredDetail.nama_negara || savedCountryName),
                            restoredDetail.sector_nationalization,
                            restoredDetail.nationalization_diplomacy_month_counter
                        );
                        if (typeof window !== 'undefined') {
                            if (savedCountryDetail.deployed_units_config) {
                                gameStateStorage.setItem('deployed_units_config', typeof savedCountryDetail.deployed_units_config === 'string'
                                    ? savedCountryDetail.deployed_units_config
                                    : JSON.stringify(savedCountryDetail.deployed_units_config));
                            } else {
                                gameStateStorage.removeItem('deployed_units_config');
                            }
                        }
                        if (restoredDetail.capital && typeof window !== 'undefined') {
                            (window as any).neosantara_player_capital = restoredDetail.capital;
                        }
                        setCountryDetail(restoredDetail);
                        setNewsListRaw(pruneNewsHistory(
                            Array.isArray(savedDetail.newsList) ? savedDetail.newsList : []
                        ));
                        if (restoredDetail.presidentRating !== undefined) {
                            setPresidentRating(Number(restoredDetail.presidentRating));
                        }
                        if (restoredDetail.kesejahteraan !== undefined) {
                            setKesejahteraan(Number(restoredDetail.kesejahteraan));
                        }
                        if (Array.isArray(restoredDetail.notifications)) {
                            setNotificationsRaw(pruneNotificationHistory(restoredDetail.notifications));
                        }

                        if (restoredDetail.playerDiamonds !== undefined) {
                            const dia = Number(restoredDetail.playerDiamonds);
                            setPlayerDiamonds(dia);
                            gameStateStorage.setItem('player_diamonds', dia.toString());
                        }
                        if (restoredDetail.playerXp !== undefined) {
                            const xpVal = Number(restoredDetail.playerXp) || 0;
                            gameStateStorage.setItem('neosantara_player_xp', String(xpVal));
                            window.dispatchEvent(new CustomEvent('player_xp_updated', { detail: { xp: xpVal, added: 0 } }));
                        }
                        if (restoredDetail.missionCompletions !== undefined) {
                            if (restoredDetail.missionCompletions) {
                                gameStateStorage.setItem('presiden_simulator_mission_completions', restoredDetail.missionCompletions);
                            } else {
                                gameStateStorage.removeItem('presiden_simulator_mission_completions');
                            }
                            window.dispatchEvent(new CustomEvent('mission_completions_updated'));
                        }
                        if (restoredDetail.activeMissionId !== undefined) {
                            if (restoredDetail.activeMissionId) {
                                gameStateStorage.setItem('presiden_simulator_active_mission', restoredDetail.activeMissionId);
                            } else {
                                gameStateStorage.removeItem('presiden_simulator_active_mission');
                            }
                            window.dispatchEvent(new CustomEvent('mission_active_updated', { detail: { cardId: restoredDetail.activeMissionId } }));
                        }
                        if (restoredDetail.claimableMissions !== undefined) {
                            if (restoredDetail.claimableMissions) {
                                gameStateStorage.setItem('presiden_simulator_claimable_missions', restoredDetail.claimableMissions);
                            } else {
                                gameStateStorage.removeItem('presiden_simulator_claimable_missions');
                            }
                            window.dispatchEvent(new CustomEvent('mission_claimable_updated', { detail: { claimableList: restoredDetail.claimableMissions ? JSON.parse(restoredDetail.claimableMissions) : [] } }));
                        }
                        if (restoredDetail.achievementsState !== undefined) {
                            if (restoredDetail.achievementsState) {
                                gameStateStorage.setItem('neosantara_achievements_state', restoredDetail.achievementsState);
                                try {
                                    const parsedState = JSON.parse(restoredDetail.achievementsState);
                                    window.dispatchEvent(new CustomEvent('achievements_state_updated', { detail: parsedState }));
                                } catch {}
                            } else {
                                clearAchievementProgressData();
                            }
                        }
                        if (restoredDetail.dailyRewardData !== undefined) {
                            if (restoredDetail.dailyRewardData) {
                                gameStateStorage.setItem('dailyRewardData', typeof restoredDetail.dailyRewardData === 'string'
                                    ? restoredDetail.dailyRewardData
                                    : JSON.stringify(restoredDetail.dailyRewardData));
                            } else {
                                gameStateStorage.removeItem('dailyRewardData');
                            }
                            window.dispatchEvent(new CustomEvent('daily_reward_updated'));
                        }

                        // Pulihkan status Program Nuklir & Stok Rudal ICBM User
                        if (restoredDetail.programNuklirActive !== undefined) {
                            if (restoredDetail.programNuklirActive) {
                                gameStateStorage.setItem('programNuklirActive', '1');
                            } else {
                                gameStateStorage.removeItem('programNuklirActive');
                            }
                        }
                        if (restoredDetail.icbmBuildTask !== undefined) {
                            if (restoredDetail.icbmBuildTask) {
                                gameStateStorage.setItem('icbmBuildTask', JSON.stringify(restoredDetail.icbmBuildTask));
                            } else {
                                gameStateStorage.removeItem('icbmBuildTask');
                            }
                        }

                        // Pulihkan Pasukan Perdamaian PBB (Stationed Peacekeepers)
                        if (Array.isArray(sessionState.stationedPeacekeepers)) {
                            saveStationedPeacekeepers(sessionState.stationedPeacekeepers);
                        }
                        if (Array.isArray(sessionState.peacekeepersInTransit)) {
                            saveRawPeacekeepersInTransit(sessionState.peacekeepersInTransit);
                        }
                        if (sessionState.economicSanctionCounts && typeof sessionState.economicSanctionCounts === 'object') {
                            setEconomicSanctionCounts(sessionState.economicSanctionCounts as Record<string, unknown>);
                        }

                        // Pulihkan Personel Intelijen (Covert Personnel)
                        if (sessionState.covertPersonnel) {
                            gameStateStorage.setItem('neosantara_covert_personnel', sessionState.covertPersonnel);
                            try {
                                const parsedCovert = JSON.parse(sessionState.covertPersonnel);
                                window.dispatchEvent(new CustomEvent('neosantara_covert_personnel_updated', { detail: parsedCovert }));
                            } catch {}
                        }

                        // Pulihkan Permintaan Invasi Sekutu
                        if (sessionState.requestedInvasions) {
                            gameStateStorage.setItem('requested_attack_requests_v1', sessionState.requestedInvasions);
                        }

                        // Pulihkan Status Dewan Keamanan PBB & Sanksi Perang
                        if (sessionState.pbbSecurityCouncilState) {
                            gameStateStorage.setItem('neosantara_pbb_security_council_election', sessionState.pbbSecurityCouncilState);
                            gameStateStorage.setItem('pbb_security_council_election_state_v1', sessionState.pbbSecurityCouncilState);
                        }
                        if (sessionState.pbbWarSanctions) {
                            gameStateStorage.setItem('pbb_war_sanction_history_v1', sessionState.pbbWarSanctions);
                        }
                        if (sessionState.pendingOrgApplications) {
                            gameStateStorage.setItem('neosantara_org_applications_v1', sessionState.pendingOrgApplications);
                            gameStateStorage.setItem('org_membership_pending_applications_v1', sessionState.pendingOrgApplications);
                        }

                        // Pulihkan Dinamika Relasi Bilateral Antar-Negara (Hubungan Diplomatik)
                        if (sessionState.relationModifiersSnapshot) {
                            restoreRelationModifiersSnapshot(sessionState.relationModifiersSnapshot);
                        }

                        // Pulihkan Resolusi PBB aktif, Agenda Dewan Keamanan PBB, Nasionalisasi, Organisasi Dikeluarkan, Berita Pending, Dialog & Preferensi
                        if (sessionState.activeResolutionsSnapshot) {
                            restoreActiveResolutionsSnapshot(sessionState.activeResolutionsSnapshot);
                        }
                        if (sessionState.activeSecurityCouncilSnapshot) {
                            restoreActiveSecurityCouncilSnapshot(sessionState.activeSecurityCouncilSnapshot);
                        }
                        if (sessionState.nationalizationDiplomacySnapshot) {
                            restoreNationalizationDiplomacySnapshot(sessionState.nationalizationDiplomacySnapshot);
                        }
                        if (sessionState.expelledOrganizationSnapshot) {
                            restoreExpelledOrganizationSnapshot(sessionState.expelledOrganizationSnapshot);
                        }
                        if (sessionState.pendingAiNewsSnapshot) {
                            restorePendingAiNewsSnapshot(sessionState.pendingAiNewsSnapshot);
                        }
                        if (typeof sessionState.activeDialogNotification === 'string') {
                            sessionStorage.setItem('dialog-terbuka-notification', sessionState.activeDialogNotification);
                        }
                        if (sessionState.userPreferencesSnapshot && typeof sessionState.userPreferencesSnapshot === 'object') {
                            const prefs = sessionState.userPreferencesSnapshot as Record<string, string | null>;
                            for (const [prefKey, prefVal] of Object.entries(prefs)) {
                                if (typeof prefVal === 'string') {
                                    window.localStorage.setItem(prefKey, prefVal);
                                }
                            }
                        }

                        delete (window as any).__neosantara_active_sync_save;
                        await clearPendingGameSave();
                        if (!isActiveSessionSnapshotLoad && !syncActiveSnapshot) {
                            await clearActiveGameSessionSnapshot();
                        }
                    } catch (error) {
                        console.error('Failed to restore data save:', error);
                    }
                })();
                return;
            }

            const params = new URLSearchParams(window.location.search);
            const countryParam = params.get('country');

            if (countryParam) {
                const chosen = COUNTRIES_DATA.find(
                    c => c.country.toLowerCase() === countryParam.toLowerCase()
                );

                if (chosen) {
                    setSelectedCountry(chosen);
                    loadCountryStats(chosen.country, chosen.capital);
                    if (isNewGame) {
                        void clearActiveGameSessionSnapshot();
                        expelCountryFromOrganizations(chosen.country);
                        clearMissionProgressData();
                        clearAchievementProgressData();
                        clearActiveNpcCountrySimulationState();
                        gameStateStorage.removeItem('programNuklirActive');
                        gameStateStorage.removeItem('icbmBuildTask');
                        gameStateStorage.removeItem('neosantara_covert_personnel');
                        window.dispatchEvent(new CustomEvent('neosantara_covert_personnel_updated', { detail: { mataMata: 0, penyabot: 0 } }));
                        try {
                            sessionStorage.removeItem('programNuklirActive');
                            sessionStorage.removeItem('program_nuklir_modal_open');
                            sessionStorage.removeItem('icbm_detail_open');
                            sessionStorage.removeItem('perang_nuklir_detail_open');
                        } catch (e) { }
                        gameStateStorage.setItem('player_diamonds', '500');
                        setPlayerDiamonds(500);
                        window.dispatchEvent(new CustomEvent('player_diamonds_updated', { detail: { diamonds: 500 } }));
                    }
                }
            }
        }
    }, []);

    // Update accumulated production every time date changes
    useEffect(() => {
        if (!currentDate) return;

        // Format date inline (can't import formatDate here due to path issues)
        const year = currentDate.getFullYear();
        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
        const day = String(currentDate.getDate()).padStart(2, '0');
        const currentDateStr = `${year}-${month}-${day}`;
        if (typeof window !== 'undefined') {
            setCurrentGameDateString(currentDateStr);
            const userCountryName = String(countryDetail?.country || countryDetail?.nama || '');
            if (userCountryName) {
                checkAndProcessOrgApplications(userCountryName, currentDateStr, (application, outcome) => {
                    const organizationType = getOrgApplicationType(application);
                    const notification = organizationType === 'pbb'
                        ? createPBBMembershipNotification(application, outcome, currentDateStr)
                        : createRegionalMembershipNotification(application, outcome, currentDateStr);
                    setNotifications(previous => [notification, ...previous]);
                });
            }
        }

        const isGamePaused = isPausedRef.current || (typeof window !== 'undefined' && (window as any).neosantara_is_paused);
        if (isGamePaused) return;

        let electionStateSource: unknown = countryDetail?.pbbSecurityCouncilElection;
        if (countryDetail && !electionStateSource) {
            const initialElectionState = loadSecurityCouncilElectionState(
                currentDate.getFullYear(),
                countryDetail.pbbSecurityCouncilElection
            );
            try {
                gameStateStorage.setItem(
                    SECURITY_COUNCIL_ELECTION_STATE_KEY,
                    JSON.stringify(initialElectionState)
                );
                setCountryDetail((previous: Record<string, unknown> | null) => previous
                    ? { ...previous, pbbSecurityCouncilElection: initialElectionState }
                    : previous
                );
                electionStateSource = initialElectionState;
            } catch (storageError) {
                console.error("Failed to initialize the Security Council election schedule:", storageError);
            }
        }

        if (electionStateSource) {
            const currentYear = currentDate.getFullYear();
            const electionState = normalizeElectionState(
                electionStateSource,
                currentYear
            );
            if (JSON.stringify(electionStateSource) !== JSON.stringify(electionState)) {
                try {
                    if (gameStateStorage.getItem(SECURITY_COUNCIL_ELECTION_STATE_KEY) !== JSON.stringify(electionState)) {
                        gameStateStorage.setItem(
                            SECURITY_COUNCIL_ELECTION_STATE_KEY,
                            JSON.stringify(electionState)
                        );
                    }
                } catch (storageError) {
                    console.error("Failed to sync the default Security Council state:", storageError);
                }
                setCountryDetail((previous: Record<string, unknown> | null) => previous
                    ? { ...previous, pbbSecurityCouncilElection: electionState }
                    : previous
                );
                window.dispatchEvent(new CustomEvent("pbb_security_council_roster_updated"));
            }
            const electionOverdue = electionState.phase !== "completed" && (
                electionState.year < currentYear ||
                (electionState.year === currentYear && currentDate.getMonth() > 5)
            );
            if (electionOverdue || (
                electionState.phase !== "completed" &&
                electionState.year === currentYear &&
                currentDate.getMonth() === 5
            )) {
                const electionYear = electionState.year;
                const dueStage = electionOverdue
                    ? 4
                    : currentDate.getDate() >= 30
                        ? 4
                        : currentDate.getDate() >= 25
                            ? 3
                            : currentDate.getDate() >= 15
                                ? 2
                                : 1;
                const votingDayActive = electionState.phase === 'voting' &&
                    currentDate.getMonth() === 5 &&
                    currentDate.getDate() >= 25 &&
                    currentDate.getDate() <= 30;
                const tickKey = currentDateStr;
                if (
                    (electionState.scheduleStage < dueStage || votingDayActive) &&
                    electionScheduleTickRef.current !== tickKey
                ) {
                    electionScheduleTickRef.current = tickKey;
                    fetchAllCountryProfilesFromDb()
                        .then(profiles => {
                            const electionCountries = getEligibleUNMemberCountries(profiles);
                            const profiledVoters = electionCountries.filter(country => country.profile).length;
                            if (electionCountries.length !== 193 || profiledVoters !== 193) {
                                const warningId = `pbb-security-election-data-${electionYear}`;
                                console.error(
                                    `Pemilihan DK PBB ${electionYear} could not be scheduled: ${profiledVoters}/193 member profiles are available.`
                                );
                                setNotifications(previous => previous.some(notification => notification.id === warningId)
                                    ? previous
                                    : [{
                                        id: warningId,
                                        title: t('side_inbox.dynamicNotifications.securityCouncilElection.dataTitle'),
                                        titleKey: 'side_inbox.dynamicNotifications.securityCouncilElection.dataTitle',
                                        sender: t('side_inbox.dynamicNotifications.securityCouncilElection.sender'),
                                        senderKey: 'side_inbox.dynamicNotifications.securityCouncilElection.sender',
                                        message: t('side_inbox.dynamicNotifications.securityCouncilElection.dataMessage', { profiledVoters }),
                                        messageKey: 'side_inbox.dynamicNotifications.securityCouncilElection.dataMessage',
                                        messageParams: { profiledVoters },
                                        timestamp: currentDateStr,
                                        type: "peringkat",
                                        value: 0,
                                        isRead: false,
                                    }, ...previous]);
                                return;
                            }

                            const result = tickSecurityCouncilElectionSchedule(
                                currentDateStr,
                                electionState,
                                profiles
                            );
                            if (!result) return;
                            if (result.error) {
                                console.error(`Agenda pemilihan DK PBB ${electionYear}: ${result.error}`);
                                const warningId = `pbb-security-election-schedule-${electionYear}-${electionState.scheduleStage + 1}`;
                                setNotifications(previous => previous.some(notification => notification.id === warningId)
                                    ? previous
                                    : [{
                                        id: warningId,
                                        title: t('side_inbox.dynamicNotifications.securityCouncilElection.delayedTitle'),
                                        titleKey: 'side_inbox.dynamicNotifications.securityCouncilElection.delayedTitle',
                                        sender: t('side_inbox.dynamicNotifications.securityCouncilElection.sender'),
                                        senderKey: 'side_inbox.dynamicNotifications.securityCouncilElection.sender',
                                        message: t('side_inbox.dynamicNotifications.securityCouncilElection.delayedMessage'),
                                        messageKey: 'side_inbox.dynamicNotifications.securityCouncilElection.delayedMessage',
                                        timestamp: currentDateStr,
                                        type: "peringkat",
                                        value: 0,
                                        isRead: false,
                                    }, ...previous]);
                                return;
                            }

                            try {
                                gameStateStorage.setItem(
                                    "neosantara_pbb_security_council_election",
                                    JSON.stringify(result.state)
                                );
                            } catch (storageError) {
                                console.error("Failed to save the Security Council election schedule:", storageError);
                                return;
                            }
                            setCountryDetail((previous: Record<string, unknown> | null) => previous
                                ? { ...previous, pbbSecurityCouncilElection: result.state }
                                : previous
                            );
                            setNotifications(previous => {
                                const knownIds = new Set(previous.map(notification => notification.id));
                                const newNotifications = result.notifications.filter(notification => !knownIds.has(notification.id));
                                return [...newNotifications, ...previous];
                            });
                            window.dispatchEvent(new CustomEvent("pbb_security_council_election_updated"));
                            window.dispatchEvent(new CustomEvent("pbb_security_council_election_roster_updated"));
                        })
                        .catch(error => {
                            console.error("Failed to process the UN Security Council election schedule:", error);
                            const warningId = `pbb-security-election-load-${electionYear}`;
                            setNotifications(previous => previous.some(notification => notification.id === warningId)
                                ? previous
                                : [{
                                    id: warningId,
                                    title: t('side_inbox.dynamicNotifications.securityCouncilElection.loadFailedTitle'),
                                    titleKey: 'side_inbox.dynamicNotifications.securityCouncilElection.loadFailedTitle',
                                    sender: t('side_inbox.dynamicNotifications.securityCouncilElection.sender'),
                                    senderKey: 'side_inbox.dynamicNotifications.securityCouncilElection.sender',
                                    message: t('side_inbox.dynamicNotifications.securityCouncilElection.loadFailedMessage'),
                                    messageKey: 'side_inbox.dynamicNotifications.securityCouncilElection.loadFailedMessage',
                                    timestamp: currentDateStr,
                                    type: "peringkat",
                                    value: 0,
                                    isRead: false,
                                }, ...previous]);
                        });
                }
            }
        }

        // Tick PBB resolutions and Security Council countdown & AI 206 country voting logic
        if (typeof tickPBBResolutions === 'function') {
            const previousResolutionStatuses = new Map(
                loadActiveResolutions().map(item => [item.id, item.status]),
            );
            const updatedResolutions = tickPBBResolutions(currentDateStr, (newNotif) => {
                setNotifications((prev: any[]) => [newNotif, ...prev]);
            }, selectedCountry?.country);
            const approvedEmbargoes = updatedResolutions.filter(item =>
                item.type === 'economic_embargo'
                && item.status === 'passed'
                && previousResolutionStatuses.get(item.id) === 'voting',
            );
            if (approvedEmbargoes.length > 0) {
                const marketStartDay = Math.floor(Date.UTC(
                    currentDate.getFullYear(),
                    currentDate.getMonth(),
                    currentDate.getDate(),
                ) / 86_400_000);
                const npcSnapshot = getNpcCountrySimulationSnapshot();
                const npcCountries = Object.entries(npcSnapshot?.countries || {}).map(([slug, details]) => ({
                    ...details,
                    country: String(details.country || details.nama_negara || details.name_id || slug),
                }));
                const producers = getMarketProducers(
                    [...npcCountries, ...(countryDetail ? [countryDetail] : [])],
                    metadata,
                );
                setCountryDetail((previous: Record<string, unknown> | null) => {
                    if (!previous) return previous;
                    return approvedEmbargoes.reduce((state, resolution) => registerMarketEvent(
                        state,
                        buildEmbargoEvent(
                            resolution.target.name,
                            marketStartDay,
                            producers,
                            `embargo:${resolution.id}`,
                        ),
                    ), previous);
                });
            }
            const decidedInvasions = updatedResolutions.filter(item =>
                item.aiInvasionAttackChance !== undefined &&
                item.status !== 'voting' &&
                !item.aiInvasionDecisionProcessed
            );

            if (decidedInvasions.length > 0) {
                const decidedIds = new Set(decidedInvasions.map(item => item.id));
                saveActiveResolutions(updatedResolutions.map(item =>
                    decidedIds.has(item.id)
                        ? { ...item, aiInvasionDecisionProcessed: true }
                        : item
                ));

                decidedInvasions.forEach(item => {
                    const isApproved = item.status === 'passed';
                    const resolutionViolationAuthorized = !isApproved && Math.random() < 0.25;
                    const willInvade = (isApproved && Math.random() < 0.95) || resolutionViolationAuthorized;
                    const targetHasAnnexedTerritories = hasAnnexedTerritories(item.target.name);

                    if (willInvade) {
                        const attackNotification = generateDiserangNotification(
                            item.proposer.name,
                            currentDateStr,
                            targetHasAnnexedTerritories,
                            'invasi'
                        );
                        setNotifications(previous => [
                            attackNotification,
                            ...previous
                        ]);
                        window.dispatchEvent(new CustomEvent('start_war_animation', {
                            detail: {
                                attacker: item.proposer.name,
                                target: item.target.name,
                                targetCountryDetail: countryDetail,
                                resolutionViolationAuthorized,
                            }
                        }));
                    } else {
                        const titleKey = isApproved
                            ? 'side_inbox.dynamicNotifications.invasionDecision.approvedTitle'
                            : 'side_inbox.dynamicNotifications.invasionDecision.rejectedTitle';
                        const messageKey = isApproved
                            ? 'side_inbox.dynamicNotifications.invasionDecision.approvedMessage'
                            : 'side_inbox.dynamicNotifications.invasionDecision.rejectedMessage';
                        const messageParams = {
                            proposer: item.proposer.name,
                            target: item.target.name,
                        };
                        const senderKey = 'side_inbox.dynamicNotifications.invasionDecision.sender';
                        setNotifications(previous => [{
                            id: `ai-invasion-decision-${item.id}`,
                            title: getDefaultInboxText(titleKey),
                            titleKey,
                            sender: getDefaultInboxText(senderKey),
                            senderKey,
                            message: getDefaultInboxText(messageKey, messageParams),
                            messageKey,
                            messageParams,
                            timestamp: currentDateStr,
                            type: 'peringkat',
                            value: 0,
                            isRead: false,
                        }, ...previous]);
                    }
                });
            }
        }

        if (!countryDetail) return;

        const resourceKeys = [
            "pembangkit_listrik_tenaga_nuklir", "pembangkit_listrik_tenaga_air", "pembangkit_listrik_tenaga_surya",
            "pembangkit_listrik_tenaga_uap", "pembangkit_listrik_tenaga_gas", "pembangkit_listrik_tenaga_angin",
            "emas", "uranium", "batu_bara", "minyak_bumi", "gas_alam", "garam", "litium",
            "logam_tanah_jarang", "bijih_besi",
            "pabrik_semikonduktor", "pabrik_mesin", "pabrik_besi", "semen_beton", "kayu",
            "ayam_unggas", "sapi_perah", "sapi_potong", "domba_kambing",
            "padi", "gandum", "jagung", "sayur", "umbi", "kedelai", "kelapa_sawit", "kopi", "teh", "kakao",
            "tebu", "karet",
            "udang", "mutiara", "ikan",
            "air_mineral", "gula", "roti", "pengolahan_daging", "mie_instan", "minyak_goreng", "susu"
        ];

        let hasChanges = false;
        const updatedDetail = { ...countryDetail };

        for (const resourceKey of resourceKeys) {
            const buildingCount = Number(countryDetail[resourceKey]) || 0;
            const buildDateKey = `build_date_${resourceKey}`;
            const buildDate = countryDetail[buildDateKey];

            // If building exists but no build date, auto-set to TODAY so production = 0
            // This ensures legacy buildings without build dates start from 0
            if (buildingCount > 0 && !buildDate) {
                updatedDetail[buildDateKey] = currentDateStr; // Set to TODAY, not game start
                hasChanges = true;
                logger.log('AutoSetBuildDate', `${resourceKey}: Auto-set to today ${currentDateStr}`);
            }
        }

        if (hasChanges) {
            logger.log('MapPage', 'Auto-setting missing build dates for existing buildings to TODAY');
            setCountryDetail(updatedDetail);
        }
    }, [currentDate, countryDetail, selectedCountry?.country]);

    // Log population metrics when the active country or its metadata is initialized.
    useEffect(() => {
        if (!countryDetail) return;

        const populationMetrics = calculateDailyPopulationChange(
            countryDetail,
            selectedCountry?.country,
            metadata,
            currentDateRef.current
        );
        logger.log('PopulationInit', 'Initial population metrics calculated', {
            populasi: countryDetail.jumlah_penduduk,
            netChange: populationMetrics.netDailyChange,
        });
    }, [countryDetail?.country_slug, selectedCountry?.country, metadata]);

    useEffect(() => {
        if (!countryDetail || !currentDate) return;

        const runDailyTick = async () => {
            if (playerDailyTickInFlightRef.current) {
                playerDailyTickRerunRef.current = true;
                return;
            }
            playerDailyTickInFlightRef.current = true;
            try {
                await runDailyTickWork();
            } catch (error) {
                console.error('Player daily simulation failed:', error);
            } finally {
                playerDailyTickInFlightRef.current = false;
                if (playerDailyTickRerunRef.current) {
                    playerDailyTickRerunRef.current = false;
                    window.setTimeout(() => playerDailyTickRunnerRef.current(), 0);
                }
            }
        };
        playerDailyTickRunnerRef.current = runDailyTick;

        const runDailyTickWork = async () => {
            const generation = dailyTickGenerationRef.current;
            const year = currentDate.getFullYear();
            const month = String(currentDate.getMonth() + 1).padStart(2, '0');
            const day = String(currentDate.getDate()).padStart(2, '0');
            const currentDateStr = `${year}-${month}-${day}`;

            const lastDate = typeof countryDetail.last_daily_tick_date === 'string'
                ? countryDetail.last_daily_tick_date.slice(0, 10)
                : null;
            if (!lastDate) {
                // Persist the baseline so remounts cannot skip the next calendar tick.
                setCountryDetail((prev: any) => prev && {
                    ...prev,
                    last_daily_tick_date: currentDateStr,
                });
                return;
            }

            if (lastDate >= currentDateStr) return;

            // Calculate economy updates
            const playerCountryName = selectedCountry?.country || countryDetail.country || countryDetail.nama_negara || '';
            const materialUpdatesPromise = metadata && Object.keys(metadata).length > 0
                ? calculatePlayerDailyMaterialsInRust(
                    { ...countryDetail, name_id: playerCountryName },
                    metadata,
                    currentDateStr,
                    lastDate,
                )
                : Promise.resolve({});
            // Store net population change for display in Navbar
            let updates: Record<string, any>;
            try {
                updates = await materialUpdatesPromise;
            } catch (error) {
                console.error('Rust daily material simulation failed; using TypeScript fallback:', error);
                updates = calculateDailyMaterialProduction(
                    countryDetail,
                    metadata,
                    currentDateStr,
                    resourceKey => getEconomicEmbargoProductionMultiplier(playerCountryName, resourceKey),
                    lastDate,
                ).updates;
            }
            if (generation !== dailyTickGenerationRef.current) return;

            const populationMetrics = calculateDailyPopulationChange(
                countryDetail,
                selectedCountry?.country,
                metadata,
                currentDateStr
            );

            // Also deduct fuel consumption for power plants daily!
            const daysPassed = lastDate ? getDaysElapsed(lastDate, currentDateStr) : 0;
            if (daysPassed > 0) {
                const electricityFuelBuildings = [
                    "pembangkit_listrik_tenaga_gas",
                    "pembangkit_listrik_tenaga_nuklir",
                    "pembangkit_listrik_tenaga_uap",
                ];

                const dailyCons: Record<string, number> = {
                    gas_alam: 0,
                    uranium: 0,
                    batu_bara: 0,
                    minyak_bumi: 0,
                };

                electricityFuelBuildings.forEach((buildingKey) => {
                    const count = Number(countryDetail[buildingKey]) || 0;
                    if (count === 0) return;
                    switch (buildingKey) {
                        case "pembangkit_listrik_tenaga_gas":
                            dailyCons.gas_alam += 2 * count;
                            break;
                        case "pembangkit_listrik_tenaga_nuklir":
                            dailyCons.uranium += 1 * count;
                            break;
                        case "pembangkit_listrik_tenaga_uap":
                            dailyCons.batu_bara += 50 * count;
                            dailyCons.minyak_bumi += 5 * count;
                            break;
                    }
                });

                // Deduct the consumption from updates
                for (const [fuelKey, consPerDay] of Object.entries(dailyCons)) {
                    if (consPerDay > 0) {
                        const inventoryKey = `inventory_${fuelKey}`;
                        const currentVal = updates[inventoryKey] !== undefined ? updates[inventoryKey] : (Number(countryDetail[inventoryKey]) || 0);
                        updates[inventoryKey] = Math.max(0, currentVal - (consPerDay * daysPassed));
                    }
                }
            }

            setCountryDetail((prev: any) => {
                if (
                    !prev ||
                    (typeof prev.last_daily_tick_date === 'string' &&
                        prev.last_daily_tick_date.slice(0, 10) >= currentDateStr)
                ) return prev;

                const currentPlayerCountryName = String(prev?.country || prev?.nama_negara || prev?.name || selectedCountry?.country || '').trim();

                // Step-by-step compounding day-by-day:
                // Hari 1: default populasi misal 10, pertumbuhan 5 -> 10 + 5 = 15
                // Hari 2: pertumbuhan 4 -> 15 + 4 = 19, dst.
                // Begitu juga kas negara: saldo awal + netto hari 1 -> saldo hari 2, dst.
                let simPop = Math.max(0, Number(prev.jumlah_penduduk) || 10_000_000);
                let simBudget = Number(prev.anggaran) || 0;
                let accumulatedBirths = Number(prev.accumulated_births) || 0;
                let accumulatedDeaths = Number(prev.accumulated_deaths) || 0;

                const advanceOneDay = (dStr: string) => {
                    const d = new Date(`${dStr}T00:00:00.000Z`);
                    d.setUTCDate(d.getUTCDate() + 1);
                    return d.toISOString().slice(0, 10);
                };

                const intermediateCountry = { ...prev };
                let simDate = lastDate;
                let latestMetrics = populationMetrics;

                while (simDate < currentDateStr) {
                    const stepFromDate = simDate;
                    const stepToDate = advanceOneDay(simDate);

                    intermediateCountry.jumlah_penduduk = simPop;
                    intermediateCountry.anggaran = simBudget;

                    const stepMetrics = calculateDailyPopulationChange(
                        intermediateCountry,
                        selectedCountry?.country,
                        metadata,
                        stepFromDate
                    );
                    latestMetrics = stepMetrics;

                    const stepNetBalance = calculateNetBalanceWithEconomicEmbargo(
                        intermediateCountry,
                        currentPlayerCountryName
                    );

                    simPop = Math.max(0, Math.floor(simPop + stepMetrics.netDailyChange));
                    accumulatedBirths += stepMetrics.dailyBirths;
                    accumulatedDeaths += stepMetrics.dailyDeaths;
                    simBudget = roundNeo(simBudget + roundNeo(stepNetBalance));

                    simDate = stepToDate;
                }

                simBudget = roundNeo(simBudget - roundNeo(prev.minister_recruitment_expense_pending));

                const populationUpdates = {
                    jumlah_penduduk: simPop,
                    accumulated_births: accumulatedBirths,
                    accumulated_deaths: accumulatedDeaths,
                    laju_pertumbuhan: latestMetrics.netDailyChange,
                    food_supply_ratio: latestMetrics.foodRatio,
                    food_deficit_tier: latestMetrics.foodTier,
                    housing_fulfillment: latestMetrics.housingFulfillment,
                    housing_deficit_tier: latestMetrics.housingTier,
                    overpop_tier: latestMetrics.overpopulationTier,
                    health_tier: latestMetrics.healthTier,
                    population_status: latestMetrics.populationStatus.label,
                };
                const previousCrisisTiers = prev.population_crisis_tiers;
                const currentCrisisTiers = {
                    pangan: latestMetrics.foodTier,
                    hunian: latestMetrics.housingTier,
                    overpopulasi: latestMetrics.overpopulationTier,
                    kesehatan: latestMetrics.healthTier,
                };
                const populationStatusKey = populationMetrics.populationStatus.label === 'KRISIS NASIONAL'
                    ? 'nationalCrisis'
                    : populationMetrics.populationStatus.label === 'KRISIS PANGAN'
                        ? 'foodCrisis'
                        : populationMetrics.populationStatus.label === 'TEKANAN DEMOGRAFI'
                            ? 'demographicPressure'
                            : populationMetrics.populationStatus.label === 'PERLU PERHATIAN'
                                ? 'needsAttention'
                                : 'stable';
                const newCrisisNotifications = previousCrisisTiers
                    ? Object.entries(currentCrisisTiers)
                        .filter(([key, tier]) => tier >= 2 && tier > Number(previousCrisisTiers[key] ?? tier))
                        .map(([key, tier]) => ({
                            id: `population-crisis-${key}-${currentDateStr}-${tier}`,
                            title: populationMetrics.populationStatus.label,
                            sender: 'Kementerian Kependudukan',
                            message: '',
                            titleKey: 'side_inbox.dynamicNotifications.populationCrisis.title',
                            titleParams: { statusKey: populationStatusKey },
                            titleParamKeys: { status: `side_inbox.dynamicNotifications.populationCrisis.status.${populationStatusKey}` },
                            senderKey: 'side_inbox.dynamicNotifications.populationCrisis.sender',
                            messageKey: 'side_inbox.dynamicNotifications.populationCrisis.message',
                            messageParams: {
                                factor: key,
                                tier,
                                netGrowth: populationMetrics.netDailyChange,
                            },
                            messageParamKeys: {
                                factor: `side_inbox.dynamicNotifications.populationCrisis.factor.${key}`,
                            },
                            timestamp: currentDateStr,
                            type: 'kesejahteraan' as const,
                            value: tier,
                            isRead: false,
                            tradeType: 'population_crisis',
                            factor: key,
                        }))
                    : [];
                let currentCompletedBoost = 0;
                let currentCompletedKesejahteraanBoost = 0;
                let currentOngoing = prev.ongoingConstructions || [];

                const currentCompletedEvents = currentOngoing.filter((c: any) => {
                    if (c.type !== "event") return false;
                    return c.endDate <= currentDateStr;
                });

                if (currentCompletedEvents.length > 0) {
                    console.log('[MapPage Tick] Completed events found:', currentCompletedEvents);
                    currentCompletedEvents.forEach((c: any) => {
                        if (c.category === "Kesejahteraan") {
                            currentCompletedKesejahteraanBoost += Number(c.boost) || 0;
                            console.log('[MapPage Tick] Kesejahteraan event completed!', { name: c.name, boost: c.boost });
                        } else {
                            currentCompletedBoost += Number(c.boost) || 0;
                            console.log('[MapPage Tick] Kepuasan event completed!', { name: c.name, boost: c.boost });
                        }
                    });
                    const completedIds = currentCompletedEvents.map((c: any) => c.id);
                    currentOngoing = currentOngoing.filter((c: any) => !completedIds.includes(c.id));
                }

                // 🔥 OTOMATIS SELESAIKAN ANTREAN BANGUNAN UMUM, PRODUKSI & MANUFAKTUR DI BACKGROUND
                const completedGeneralBuilds = currentOngoing.filter((c: any) => {
                    if (c.type === "event" || c.buildingKey === "program_nuklir") return false;
                    return c.endDate && c.endDate <= currentDateStr;
                });

                let generalBuildCompletedUpdates: Record<string, number> = {};
                if (completedGeneralBuilds.length > 0) {
                    completedGeneralBuilds.forEach((c: any) => {
                        const key = c.buildingKey;
                        if (key) {
                            generalBuildCompletedUpdates[key] = (Number(generalBuildCompletedUpdates[key] ?? prev[key]) || 0) + (Number(c.quantity) || 1);
                        }
                    });
                    const completedGeneralIds = completedGeneralBuilds.map((c: any) => c.id);
                    currentOngoing = currentOngoing.filter((c: any) => !completedGeneralIds.includes(c.id));
                }

                // 🔥 HITUNG SELESAINYA PEMBANGUNAN PROGRAM NUKLIR
                const completedNuclearBuilds = currentOngoing.filter((c: any) => c.buildingKey === "program_nuklir" && c.endDate <= currentDateStr);
                let nextProgramNuklirActive = Boolean(prev.programNuklirActive);
                let nextPendingNotifications = Array.isArray(prev.pending_notifications) ? [...prev.pending_notifications] : [];
                const rawPendingSocialChanges: unknown[] = Array.isArray(prev.pending_social_cultural_changes)
                    ? prev.pending_social_cultural_changes
                    : [];
                const pendingSocialChanges = rawPendingSocialChanges.filter(isPendingSocialCulturalChange);
                const completedSocialChanges = pendingSocialChanges.filter(change => change.endDate <= currentDateStr);
                if (completedSocialChanges.some(change => change.type === 'religion')) {
                    markMissionAsClaimable('ganti_agama');
                }
                if (completedSocialChanges.some(change => change.type === 'ideology')) {
                    markMissionAsClaimable('ganti_ideologi');
                    markMissionAsClaimable('ideologi_negara');
                }
                const nextPendingSocialChanges = rawPendingSocialChanges.filter(change =>
                    !isPendingSocialCulturalChange(change) || change.endDate > currentDateStr
                );
                let nextReligion = prev.religion;
                let nextIdeology = prev.ideology;
                const socialChangeNotifications = completedSocialChanges.map((change: PendingSocialCulturalChange) => {
                    if (change.type === 'religion') {
                        nextReligion = change.toValue;
                        return {
                            ...generateReligionChangeNotification(change.fromValue, change.toValue, change.endDate),
                            id: `social-change-completed-${change.id}`,
                        };
                    }
                    nextIdeology = change.toValue;
                    return {
                        ...generateIdeologyChangeNotification(change.fromValue, change.toValue, change.endDate),
                        id: `social-change-completed-${change.id}`,
                    };
                });

                if (completedNuclearBuilds.length > 0 && !nextProgramNuklirActive) {
                    nextProgramNuklirActive = true;
                    const completedNuclearIds = completedNuclearBuilds.map((c: any) => c.id);
                    currentOngoing = currentOngoing.filter((c: any) => !completedNuclearIds.includes(c.id));
                    const userCountry = prev?.country || prev?.nama || "";
                    const completeNotif = generateProgramNuklirSelesaiNotification(userCountry, currentDateStr);
                    nextPendingNotifications.unshift(completeNotif);
                }

                // 🔥 HITUNG SELESAINYA PEMBANGUNAN RUDAL ICBM PEMAIN (BERTAHAP PER UNIT)
                let nextIcbmTask = prev.icbmBuildTask || null;
                let nextIcbmJumlah = Number(prev.icbm_jumlah || 0);
                let nextIcbmStatus = Boolean(prev.icbm_status);
                if (nextIcbmTask && nextIcbmTask.startDate && nextIcbmTask.endDate) {
                    const totalTaskQty = Math.max(1, Number(nextIcbmTask.quantity) || 1);
                    const taskStartDate = new Date(`${nextIcbmTask.startDate}T00:00:00`);
                    const taskEndDate = new Date(`${nextIcbmTask.endDate}T00:00:00`);
                    const currDateObj = new Date(`${currentDateStr}T00:00:00`);

                    const totalDays = Math.max(1, Math.round((taskEndDate.getTime() - taskStartDate.getTime()) / (1000 * 60 * 60 * 24)));
                    const daysPerUnit = Math.max(1, Math.round(totalDays / totalTaskQty));

                    // Hitung berapa unit yang seharusnya sudah selesai sampai currentDateStr
                    let finishedUnits = 0;
                    for (let i = 0; i < totalTaskQty; i++) {
                        const unitDueDate = new Date(taskStartDate);
                        unitDueDate.setDate(unitDueDate.getDate() + daysPerUnit * (i + 1));
                        if (unitDueDate <= currDateObj) {
                            finishedUnits++;
                        }
                    }

                    const prevDeliveredUnits = Number(nextIcbmTask.deliveredUnits || 0);
                    const newlyFinished = Math.max(0, finishedUnits - prevDeliveredUnits);

                    if (newlyFinished > 0) {
                        nextIcbmJumlah += newlyFinished;
                        nextIcbmStatus = true;
                        const newDelivered = prevDeliveredUnits + newlyFinished;
                        const isAllDone = newDelivered >= totalTaskQty;

                        nextIcbmTask = {
                            ...nextIcbmTask,
                            deliveredUnits: newDelivered,
                            completed: isAllDone,
                        };

                        const userCountry = prev?.country || prev?.nama || "";
                        const icbmSelesaiNotif = {
                            id: `icbm-done-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
                            title: getDefaultInboxText('side_inbox.dynamicNotifications.icbmAssembly.title', { count: newlyFinished }),
                            titleKey: 'side_inbox.dynamicNotifications.icbmAssembly.title',
                            titleParams: { count: newlyFinished },
                            sender: getDefaultInboxText('side_inbox.dynamicNotifications.icbmAssembly.sender'),
                            senderKey: 'side_inbox.dynamicNotifications.icbmAssembly.sender',
                            message: getDefaultInboxText('side_inbox.dynamicNotifications.icbmAssembly.message', {
                                count: newlyFinished,
                                country: userCountry,
                                total: nextIcbmJumlah,
                            }),
                            messageKey: 'side_inbox.dynamicNotifications.icbmAssembly.message',
                            messageParams: {
                                count: newlyFinished,
                                country: userCountry,
                                total: nextIcbmJumlah,
                            },
                            timestamp: currentDateStr,
                            type: 'peringkat',
                            value: 100,
                            isRead: false,
                            tradeType: 'icbm_selesai',
                            effectText: getDefaultInboxText('side_inbox.dynamicNotifications.icbmAssembly.effect', {
                                count: newlyFinished,
                            }),
                            effectTextKey: 'side_inbox.dynamicNotifications.icbmAssembly.effect',
                            effectTextParams: { count: newlyFinished },
                            isHandled: true,
                        };
                        nextPendingNotifications.unshift(icbmSelesaiNotif);
                    }
                }

                const monthsPassed = lastDate ? getMonthsDifference(lastDate, currentDateStr) : 0;
                const nationalizationDiplomacyMonthCounter =
                    Math.max(0, Math.floor(Number(prev.nationalization_diplomacy_month_counter) || 0)) +
                    (hasActiveNationalization(prev.sector_nationalization) ? Math.max(0, monthsPassed) : 0);
                const lowSectorCount = countLowSatisfactionSectors(prev, metadata);
                const previousSectorDeficitMonths = Math.max(0, Number(prev.sector_deficit_month_counter) || 0);
                const sectorDeficitMonths = lowSectorCount > 0
                    ? previousSectorDeficitMonths + monthsPassed
                    : 0;
                const sectorDeficitPeriods = lowSectorCount > 0
                    ? Math.floor(sectorDeficitMonths / LOW_SECTOR_DECAY_INTERVAL_MONTHS)
                    : 0;
                const sectorDeficitMonthCounter = lowSectorCount > 0
                    ? sectorDeficitMonths % LOW_SECTOR_DECAY_INTERVAL_MONTHS
                    : 0;
                const sectorDeficitPenaltyPerPeriod = Math.min(
                    LOW_SECTOR_DECAY_MAX_POINTS_PER_INTERVAL,
                    lowSectorCount * LOW_SECTOR_DECAY_POINTS_PER_SECTOR,
                );
                const sectorDeficitPenaltyThisTick = sectorDeficitPeriods * sectorDeficitPenaltyPerPeriod;
                const accumulatedSectorPenalty = lowSectorCount > 0
                    ? Math.max(0, Number(prev.sector_deficit_kepuasan_penalty) || 0) +
                    sectorDeficitPenaltyThisTick
                    : 0;
                const nextKepuasan = Math.max(
                    0,
                    Math.min(
                        100,
                        parseFloat(
                            (
                                (prev.kepuasan ?? 50) +
                                currentCompletedBoost -
                                sectorDeficitPenaltyThisTick
                            ).toFixed(1),
                        ),
                    ),
                );

                // --- FILTER BENCANA & WABAH SERTA DETEKSI EVENT KEDALUWARSA TANPA BANTUAN ---
                const rawOutbreaks = Array.isArray(prev.active_outbreaks) ? prev.active_outbreaks : [];
                const rawDisasters = Array.isArray(prev.active_disaster_effects) ? prev.active_disaster_effects : [];

                let unhandledExpiredDisastersCount = 0;
                const espionageRecoveryNotifications: NotificationMessage[] = [];
                const nextActiveOutbreaks = rawOutbreaks.filter((event: any) => {
                    const elapsed = Date.parse(`${currentDateStr}T00:00:00Z`) - Date.parse(`${String(event.startDate || '').slice(0, 10)}T00:00:00Z`);
                    const isStillActive = Number.isFinite(elapsed) && elapsed >= 0 && elapsed < (Number(event.durationDays) || 0) * 86_400_000;
                    if (!isStillActive) {
                        const notif = notifications.find((n: any) => n.id === event.id);
                        const isHandled = event.isHandled || notif?.isHandled;
                        const isRejected = event.isRejected;
                        if (!isHandled && !isRejected) {
                            unhandledExpiredDisastersCount++;
                        }
                    }
                    return isStillActive;
                });

                const nextActiveDisasters = rawDisasters.flatMap((event: Record<string, unknown>) => {
                    const isEspionageEffect = event.effectType === 'covert_spionage';
                    const elapsed = Date.parse(`${currentDateStr}T00:00:00Z`) -
                        Date.parse(`${String(event.startDate || '').slice(0, 10)}T00:00:00Z`);
                    const durationDays = Number(event.durationDays) || 30;
                    const isStillActive = Number.isFinite(elapsed) && elapsed >= 0 &&
                        elapsed < durationDays * 86_400_000;
                    if (!isStillActive) {
                        const notif = notifications.find((n: any) => n.id === event.id);
                        const isHandled = event.isHandled || notif?.isHandled;
                        const isRejected = event.isRejected;
                        if (!isHandled && !isRejected) {
                            unhandledExpiredDisastersCount++;
                        }
                        if (isEspionageEffect) {
                            const effectId = String(event.id || '');
                            espionageRecoveryNotifications.push({
                                id: `notif-covert-espionage-recovered-${encodeURIComponent(effectId)}`,
                                title: getDefaultInboxText('side_inbox.dynamicNotifications.espionageRecovery.title'),
                                titleKey: 'side_inbox.dynamicNotifications.espionageRecovery.title',
                                sender: getDefaultInboxText('side_inbox.dynamicNotifications.espionageRecovery.sender'),
                                senderKey: 'side_inbox.dynamicNotifications.espionageRecovery.sender',
                                message: getDefaultInboxText('side_inbox.dynamicNotifications.espionageRecovery.message'),
                                messageKey: 'side_inbox.dynamicNotifications.espionageRecovery.message',
                                timestamp: currentDateStr,
                                type: 'peringkat',
                                value: 0,
                                isRead: false,
                                priority: 'critical',
                            });
                            if (process.env.NODE_ENV !== 'production') {
                                console.debug('[CovertEffects] Espionage recovered', {
                                    effectId,
                                    multiplier: 1,
                                    currentDate: currentDateStr,
                                });
                            }
                        }
                        return [];
                    }
                    if (isEspionageEffect) {
                        const elapsedDays = Math.floor(elapsed / 86_400_000);
                        return [{
                            ...event,
                            remainingDays: Math.max(0, durationDays - elapsedDays),
                        }];
                    }
                    return [event];
                });

                // Setiap krisis yang dibiarkan selesai memberi satu penalti peringkat.
                const unhandledDisasterPenalty = unhandledExpiredDisastersCount;

                // --- HITUNG PENURUNAN PERINGKAT BERDASARKAN KEPUASAN (menggunakan peringkatCalculator) ---
                // Cek apakah ada bencana alam, epidemi, atau pandemi aktif yang belum diatasi dan sudah melebihi 1 bulan (>= 30 hari)
                const isCrisisUnhandledAndPastOneMonth = (event: any) => {
                    if (event?.isHandled) return false;
                    const notif = notifications.find((n: any) => n.id === event.id);
                    if (notif?.isHandled) return false;
                    const startDateStr = String(event.startDate || '').slice(0, 10);
                    if (!startDateStr) return false;
                    const elapsedDays = Math.max(0, (Date.parse(`${currentDateStr}T00:00:00Z`) - Date.parse(`${startDateStr}T00:00:00Z`)) / 86_400_000);
                    return elapsedDays >= 30;
                };

                const hasUnhandledCrisis = nextActiveOutbreaks.some(isCrisisUnhandledAndPastOneMonth) ||
                    nextActiveDisasters.some(isCrisisUnhandledAndPastOneMonth);

                const keterbukaanScore = calculateKeterbukaanScore(prev);
                const ratingResult = calculatePresidentRating({
                    currentRating: prev.presidentRating ?? 50,
                    ratingMonthCounter: prev.rating_month_counter ?? 0,
                    lastRatingThreshold: prev.last_rating_threshold ?? 1.0,
                    monthsPassed,
                    currentKepuasan: nextKepuasan,
                    keterbukaanScore,
                    lowSectorCount,
                    hasUnhandledPopulationCrisis: hasUnhandledCrisis,
                    additionalDecay: sectorDeficitPenaltyThisTick + unhandledDisasterPenalty,
                    currentCompletedBoost: currentCompletedBoost,
                    countryDetail: prev,
                    lastDate,
                    currentDate: currentDateStr,
                });

                if (ratingResult.nextRating !== (prev.presidentRating ?? 50) || currentCompletedBoost > 0) {
                    setPresidentRating(ratingResult.nextRating);
                }

                // --- HITUNG PENURUNAN KESEJAHTERAAN BERDASARKAN KEPUASAN ---
                // Tambahkan boost bantuan sosial kesejahteraan ke score dasar sebelum dikurangi decay
                const baseKesejahteraan = Math.min(100, (prev.kesejahteraan ?? 50) + currentCompletedKesejahteraanBoost);
                const decayResult = calculateKesejahteraanDecay({
                    currentKesejahteraan: baseKesejahteraan,
                    kesejahteraanMonthCounter: prev.kesejahteraan_month_counter ?? 0,
                    lastKesejahteraanThreshold: prev.last_kesejahteraan_threshold ?? 12,
                    monthsPassed,
                    currentKepuasan: nextKepuasan,
                    keterbukaanScore,
                    lowSectorCount,
                    additionalDecay: sectorDeficitPenaltyThisTick,
                });

                const nextKesejahteraan = decayResult.nextKesejahteraan;
                if (nextKesejahteraan !== (prev.kesejahteraan ?? 50)) {
                    setKesejahteraan(nextKesejahteraan);
                }

                const nextKesejahteraanBonus = (prev.kesejahteraan_bonus ?? 0) + currentCompletedKesejahteraanBoost;
                const nextKesejahteraanDecay = (prev.kesejahteraan_decay ?? 0) + decayResult.decayThisTick;

                const existingEmbassyConstructions = Array.isArray(prev?.ongoingEmbassyConstructions) ? prev.ongoingEmbassyConstructions : [];
                const completedEmbassyConstructions = existingEmbassyConstructions.filter((c: any) => c.endDate <= currentDateStr);

                let nextOngoingEmbassyConstructions = existingEmbassyConstructions;
                let nextEmbassies = Array.isArray(prev?.embassies) ? [...prev.embassies] : [];
                let nextRemovedEmbassies = Array.isArray(prev?.removedEmbassies) ? [...prev.removedEmbassies] : [];
                const playerCountryName = currentPlayerCountryName;
                const previousAutoRemovedEmbassies = Array.isArray(prev?.autoRemovedEmbassies)
                    ? [...prev.autoRemovedEmbassies]
                    : [];

                if (completedEmbassyConstructions.length > 0) {
                    const completedTargetCountries = completedEmbassyConstructions.map((c: any) => c.targetCountry);
                    const normalizeCountryName = (name: unknown) => String(name || '')
                        .toLowerCase()
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .replace(/[^a-z0-9]/g, '');
                    const completedTargetNames = new Set(completedTargetCountries.map(normalizeCountryName));
                    nextOngoingEmbassyConstructions = existingEmbassyConstructions.filter((c: any) => !completedTargetCountries.includes(c.targetCountry));
                    nextRemovedEmbassies = nextRemovedEmbassies.filter(
                        (name: string) => !completedTargetNames.has(normalizeCountryName(name))
                    );

                    completedEmbassyConstructions.forEach((c: any) => {
                        if (!nextEmbassies.some((emb: any) => {
                            const embassyCountry = typeof emb === 'string' ? emb : emb.mitra || emb.nama_negara;
                            return normalizeCountryName(embassyCountry) === normalizeCountryName(c.targetCountry);
                        })) {
                            nextEmbassies.push({
                                id: Date.now() + Math.random(),
                                mitra: c.targetCountry,
                                type: 'Kedutaan Besar',
                                status: 'Aktif',
                                continent: c.continent || 'Asia',
                                builtAt: currentDateStr,
                            });
                        }
                    });
                }

                const ongoingPactRatifications = Array.isArray(prev?.ongoingNonAggressionPactRatifications)
                    ? prev.ongoingNonAggressionPactRatifications
                    : [];
                const hasEmbassyForPact = (targetCountry: unknown) => playerHasEmbassyOrTradePartners(
                    String(targetCountry || ''),
                    playerCountryName,
                    nextEmbassies,
                    nextRemovedEmbassies,
                    Array.isArray(prev?.removedTradePartners) ? prev.removedTradePartners : []
                );
                const validPactRatifications = ongoingPactRatifications.filter((pact: any) => hasEmbassyForPact(pact.targetCountry));
                const completedPactRatifications = validPactRatifications.filter((p: any) => p.endDate <= currentDateStr);
                const nextOngoingPactRatifications = validPactRatifications.filter((p: any) => p.endDate > currentDateStr);
                const ongoingDiplomacyRatifications = Array.isArray(prev?.ongoingDiplomacyRatifications)
                    ? prev.ongoingDiplomacyRatifications
                    : [];
                const validDiplomacyRatifications = ongoingDiplomacyRatifications.filter(
                    (ratification: any) => hasEmbassyForPact(ratification.targetCountry)
                );
                const completedDiplomacyRatifications = validDiplomacyRatifications.filter(
                    (ratification: any) => ratification.endDate <= currentDateStr
                );
                const nextOngoingDiplomacyRatifications = validDiplomacyRatifications.filter(
                    (ratification: any) => ratification.endDate > currentDateStr
                );
                const existingPacts = Array.isArray(prev?.nonAggressionPacts) ? prev.nonAggressionPacts : [];
                const nextPacts = Array.from(new Set([...existingPacts, ...completedPactRatifications.map((p: any) => p.targetCountry)]));
                const existingPactHistory = Array.isArray(prev?.nonAggressionPactHistory) ? prev.nonAggressionPactHistory : [];
                const nextPactHistory = completedPactRatifications.reduce((history: any[], pact: any) => {
                    const exists = history.some((period: any) => String(period.partner || '').toLowerCase().trim() === String(pact.targetCountry || '').toLowerCase().trim() && !period.endDate);
                    return exists ? history : [...history, { country: playerCountryName, partner: pact.targetCountry, startDate: currentDateStr }];
                }, existingPactHistory);
                const diplomacyCompletionNotifications = [
                    ...completedEmbassyConstructions.map((construction: any) => ({
                        id: `embassy-completed-${construction.id || construction.targetCountry}-${currentDateStr}`,
                        title: t('side_inbox.dynamicNotifications.embassyCompletion.title'),
                        titleKey: 'side_inbox.dynamicNotifications.embassyCompletion.title',
                        sender: t('side_inbox.dynamicNotifications.embassyCompletion.sender'),
                        senderKey: 'side_inbox.dynamicNotifications.embassyCompletion.sender',
                        message: t('side_inbox.dynamicNotifications.embassyCompletion.message', {
                            target: getLocalizedCountryName(construction.targetCountry, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.embassyCompletion.message',
                        messageParams: { target: construction.targetCountry },
                        timestamp: currentDateStr,
                        type: 'peringkat' as const,
                        value: 0,
                        isRead: false,
                    })),
                    ...completedPactRatifications.map((pact: any) => ({
                        id: `pact-ratified-${pact.id || pact.targetCountry}-${currentDateStr}`,
                        title: t('side_inbox.dynamicNotifications.diplomacyCompletion.pactTitle'),
                        titleKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.pactTitle',
                        sender: t('side_inbox.dynamicNotifications.diplomacyCompletion.sender'),
                        senderKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.sender',
                        message: t('side_inbox.dynamicNotifications.diplomacyCompletion.pactMessage', {
                            country: getLocalizedCountryName(pact.targetCountry, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.pactMessage',
                        messageParams: { country: pact.targetCountry },
                        timestamp: String(pact.endDate || currentDateStr),
                        diplomacyArrivalDate: String(pact.endDate || currentDateStr),
                        diplomacyArrivalDays: Number(pact.durationDays) || 0,
                        type: 'peringkat' as const,
                        value: 0,
                        isRead: false,
                    })),
                    ...completedDiplomacyRatifications.map((ratification: any) => ({
                        id: `diplomacy-ratified-${ratification.id || ratification.targetCountry}-${currentDateStr}`,
                        title: t('side_inbox.dynamicNotifications.diplomacyCompletion.agreementTitle', {
                            agreement: t(`side_inbox.dynamicNotifications.diplomacyCompletion.agreements.${ratification.kind === 'defense-alliance'
                                ? 'defenseAlliance'
                                : ratification.kind === 'trade-agreement'
                                    ? 'tradeAgreement'
                                    : 'researchContract'}`),
                        }),
                        titleKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.agreementTitle',
                        titleParams: { agreement: '' },
                        titleParamKeys: {
                            agreement: `side_inbox.dynamicNotifications.diplomacyCompletion.agreements.${ratification.kind === 'defense-alliance'
                                ? 'defenseAlliance'
                                : ratification.kind === 'trade-agreement'
                                    ? 'tradeAgreement'
                                    : 'researchContract'}`,
                        },
                        sender: t('side_inbox.dynamicNotifications.diplomacyCompletion.sender'),
                        senderKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.sender',
                        message: t('side_inbox.dynamicNotifications.diplomacyCompletion.agreementMessage', {
                            agreement: t(`side_inbox.dynamicNotifications.diplomacyCompletion.agreements.${ratification.kind === 'defense-alliance'
                                ? 'defenseAlliance'
                                : ratification.kind === 'trade-agreement'
                                    ? 'tradeAgreement'
                                    : 'researchContract'}`),
                            country: getLocalizedCountryName(ratification.targetCountry, language),
                        }),
                        messageKey: 'side_inbox.dynamicNotifications.diplomacyCompletion.agreementMessage',
                        messageParams: { agreement: '', country: ratification.targetCountry },
                        messageParamKeys: {
                            agreement: `side_inbox.dynamicNotifications.diplomacyCompletion.agreements.${ratification.kind === 'defense-alliance'
                                ? 'defenseAlliance'
                                : ratification.kind === 'trade-agreement'
                                    ? 'tradeAgreement'
                                    : 'researchContract'}`,
                        },
                        timestamp: String(ratification.endDate || currentDateStr),
                        diplomacyArrivalDate: String(ratification.endDate || currentDateStr),
                        diplomacyArrivalDays: Number(ratification.durationDays) || 0,
                        type: 'peringkat' as const,
                        value: 0,
                        isRead: false,
                    })),
                ];

                const normalizeCountryName = (name: unknown) => String(name || '')
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-z0-9]/g, '');
                const embassiesBelowRelationThreshold = nextEmbassies.filter((embassy: any) => {
                    const embassyCountry = typeof embassy === 'string' ? embassy : embassy?.mitra || embassy?.nama_negara;
                    return embassyCountry &&
                        getRelationValue(playerCountryName, embassyCountry, currentDateStr) <= 40;
                });
                if (embassiesBelowRelationThreshold.length > 0) {
                    const autoRemovedNames = embassiesBelowRelationThreshold.map((embassy: any) =>
                        typeof embassy === 'string' ? embassy : embassy.mitra || embassy.nama_negara
                    );
                    const autoRemovedEvents = embassiesBelowRelationThreshold.map((embassy: any, index: number) => ({
                        id: `${normalizeCountryName(autoRemovedNames[index])}:${String(embassy?.builtAt || 'legacy')}:${currentDateStr}:${String(embassy?.id || '')}`,
                        country: autoRemovedNames[index],
                        date: currentDateStr,
                    }));
                    const normalizedRemovedNames = new Set(autoRemovedNames.map(normalizeCountryName));
                    nextEmbassies = nextEmbassies.filter((embassy: any) => {
                        const embassyCountry = typeof embassy === 'string' ? embassy : embassy?.mitra || embassy?.nama_negara;
                        return !normalizedRemovedNames.has(normalizeCountryName(embassyCountry));
                    });
                    nextRemovedEmbassies = Array.from(new Set([...nextRemovedEmbassies, ...autoRemovedNames]));
                    const existingAutoRemovedIds = new Set(previousAutoRemovedEmbassies.map((entry: any) =>
                        entry && typeof entry === 'object' && 'id' in entry
                            ? String(entry.id)
                            : String(entry || '').toLowerCase().trim()
                    ));
                    previousAutoRemovedEmbassies.push(
                        ...autoRemovedEvents.filter((event: { id: string }) => !existingAutoRemovedIds.has(event.id))
                    );
                }

                const updatedCountry = {
                    ...prev,
                    ...updates,
                    ...populationUpdates,
                    anggaran: simBudget,
                    last_daily_tick_date: currentDateStr,
                    minister_recruitment_expense_pending: 0,
                    satisfaction: prev.satisfaction, // Preserve satisfaction scores
                    programNuklirActive: nextProgramNuklirActive,
                    icbm_jumlah: nextIcbmJumlah,
                    icbm_status: nextIcbmStatus,
                    icbmBuildTask: nextIcbmTask,
                    population_crisis_tiers: currentCrisisTiers,
                    ...(completedSocialChanges.some(change => change.type === 'religion') ? { religion: nextReligion } : {}),
                    ...(completedSocialChanges.some(change => change.type === 'ideology') ? { ideology: nextIdeology } : {}),
                    pending_social_cultural_changes: nextPendingSocialChanges,
                    pending_notifications: [
                        ...socialChangeNotifications,
                        ...diplomacyCompletionNotifications,
                        ...nextPendingNotifications,
                        ...newCrisisNotifications,
                        ...espionageRecoveryNotifications,
                    ],
                    active_outbreaks: nextActiveOutbreaks,
                    active_disaster_effects: nextActiveDisasters,
                    ...generalBuildCompletedUpdates,
                    ongoingConstructions: currentOngoing,
                    ongoingEmbassyConstructions: nextOngoingEmbassyConstructions,
                    ongoingNonAggressionPactRatifications: nextOngoingPactRatifications,
                    ongoingDiplomacyRatifications: nextOngoingDiplomacyRatifications,
                    nonAggressionPacts: nextPacts,
                    nonAggressionPactHistory: nextPactHistory,
                    defenseAlliances: Array.from(new Set([
                        ...(Array.isArray(prev?.defenseAlliances) ? prev.defenseAlliances : []),
                        ...completedDiplomacyRatifications
                            .filter((ratification: any) => ratification.kind === 'defense-alliance')
                            .map((ratification: any) => ratification.targetCountry),
                    ])),
                    addedTradePartners: Array.from(new Set([
                        ...(Array.isArray(prev?.addedTradePartners) ? prev.addedTradePartners : []),
                        ...completedDiplomacyRatifications
                            .filter((ratification: any) => ratification.kind === 'trade-agreement')
                            .map((ratification: any) => ratification.targetCountry),
                    ])),
                    researchContracts: Array.from(new Set([
                        ...(Array.isArray(prev?.researchContracts) ? prev.researchContracts : []),
                        ...completedDiplomacyRatifications
                            .filter((ratification: any) => ratification.kind === 'research-contract')
                            .map((ratification: any) => ratification.targetCountry),
                    ])),
                    nationalization_diplomacy_month_counter: nationalizationDiplomacyMonthCounter,
                    embassies: nextEmbassies,
                    removedEmbassies: nextRemovedEmbassies,
                    autoRemovedEmbassies: previousAutoRemovedEmbassies,
                    kepuasan: nextKepuasan,
                    sector_deficit_month_counter: sectorDeficitMonthCounter,
                    sector_deficit_kepuasan_penalty: accumulatedSectorPenalty,
                    presidentRating: ratingResult.presidentRating,
                    rating_month_counter: ratingResult.rating_month_counter,
                    last_rating_threshold: ratingResult.last_rating_threshold,
                    kesejahteraan: nextKesejahteraan,
                    kesejahteraan_bonus: nextKesejahteraanBonus,
                    kesejahteraan_decay: nextKesejahteraanDecay,
                    kesejahteraan_month_counter: decayResult.kesejahteraan_month_counter,
                    last_kesejahteraan_threshold: decayResult.last_kesejahteraan_threshold,
                };
                if (typeof window !== 'undefined') {
                    (window as any).neosantara_player_country_detail = updatedCountry;
                }
                return updatedCountry;
            });

            // ⏳ Hitung mundur durasi notifikasi wabah (pandemi/epidemi), bencana alam, serta demonstrasi rakyat setiap pergantian hari
            let demoKepuasanDelta = 0;
            let demoRatingDelta = 0;
            const activeEspionageEffects = parseActiveEspionageEffects(countryDetail.active_disaster_effects);

            setNotifications((prevNotifications) => {
                let hasChanges = false;
                let ignoredCount = 0;

                const nextNotifications = prevNotifications.map((notif: any) => {
                    if (String(notif.id).startsWith('notif-covert-espionage-active-')) {
                        const activeEffect = activeEspionageEffects.find(effect =>
                            effect.sourceNotificationIds.some(sourceNotificationId =>
                                notif.id === `notif-covert-espionage-active-${encodeURIComponent(sourceNotificationId)}`
                            )
                        );
                        const elapsedDays = activeEffect
                            ? getElapsedGameDays(activeEffect.startDate, currentDateStr)
                            : null;
                        if (activeEffect && elapsedDays !== null) {
                            const remainingDays = Math.max(0, activeEffect.durationDays - elapsedDays);
                            const nextMessage = String(notif.message).replace(
                                /(\d+)(?= hari (?:tersisa|game))/,
                                String(remainingDays),
                            );
                            if (nextMessage !== notif.message) {
                                hasChanges = true;
                                return { ...notif, message: nextMessage };
                            }
                        }
                    }

                    // 1. Evaluasi demonstrasi rakyat
                    if (notif.tradeType === 'demonstrasi_rakyat') {
                        if (notif.demo_status === 'ignored' || notif.demo_status === 'aktif' || !notif.demo_status) {
                            ignoredCount++;
                        }
                    }

                    // 2. Evaluasi wabah dan bencana alam
                    if (notif.tradeType === 'wabah_penyakit' || notif.tradeType === 'bencana_alam') {
                        const totalDuration = Number(notif.durationDays) || (notif.tradeType === 'bencana_alam' ? 30 : 14);
                        const start = notif.startDate || notif.timestamp;
                        let remaining: number;
                        if (start) {
                            const elapsedMs = Date.parse(`${currentDateStr}T00:00:00Z`) - Date.parse(`${String(start).slice(0, 10)}T00:00:00Z`);
                            const elapsedDays = Math.max(0, Math.floor(elapsedMs / 86_400_000));
                            remaining = Math.max(0, totalDuration - elapsedDays);
                        } else if (typeof notif.remainingDurationDays === 'number') {
                            remaining = Math.max(0, notif.remainingDurationDays - 1);
                        } else {
                            remaining = Math.max(0, totalDuration - 1);
                        }

                        if (notif.remainingDurationDays !== remaining) {
                            hasChanges = true;
                            return {
                                ...notif,
                                remainingDurationDays: remaining,
                            };
                        }
                    }
                    return notif;
                });

                if (ignoredCount > 0) {
                    const ignoredPenalties = calculateDailyIgnoredDemoPenalties(ignoredCount);
                    demoKepuasanDelta -= ignoredPenalties.dailyKepuasanPenalty;
                    demoRatingDelta -= ignoredPenalties.dailyRatingPenalty;
                }

                if (demoKepuasanDelta !== 0 || demoRatingDelta !== 0) {
                    setCountryDetail((prev: any) => {
                        if (!prev) return prev;
                        const currentK = Number(prev.kepuasan ?? 50);
                        const nextK = Math.max(0, Math.min(100, currentK + demoKepuasanDelta));
                        return { ...prev, kepuasan: nextK };
                    });

                    if (demoRatingDelta !== 0) {
                        setPresidentRating((prev: number) => Math.max(0, Math.min(100, prev + demoRatingDelta)));
                    }
                }

                return hasChanges ? nextNotifications : prevNotifications;
            });
        };

        // Jalankan segera agar sinkron instan dengan tanggal kalender baru bahkan saat peta digeser
        playerDailyTickRunnerRef.current();
        return () => {
            if (playerDailyTickRunnerRef.current === runDailyTick) {
                playerDailyTickRunnerRef.current = () => {};
            }
        };
    }, [currentDate, countryDetail, metadata, selectedCountry?.country]);

    // ─── Auto-refresh kepuasan di navbar ────────────────────────────────
    // Hitung ulang kepuasan setiap kali countryDetail atau metadata berubah
    // sehingga nilai di navbar selalu up-to-date tanpa harus buka modal
    useEffect(() => {
        if (!countryDetail || !metadata || Object.keys(metadata).length === 0) return;

        const runKepuasanSync = () => {
            const detail = countryDetailLatestRef.current;
            if (!detail) return;
            if (!detail.satisfaction_sector_baseline) {
                setCountryDetail((prev: any) => {
                    if (!prev || prev.satisfaction_sector_baseline) return prev;
                    return {
                        ...prev,
                        satisfaction_sector_baseline: createSatisfactionSectorBaseline(prev, metadata),
                    };
                });
                return;
            }

            const newKepuasan = calculateKepuasan(detail, metadata);
            const currentKepuasan = detail?.kepuasan ?? 50;
            if (Math.abs(currentKepuasan - newKepuasan) < 0.1) return;

            setCountryDetail((prev: any) => {
                if (!prev) return prev;
                return { ...prev, kepuasan: newKepuasan };
            });
        };

        if (
            typeof window !== 'undefined' &&
            Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active)
        ) {
            window.addEventListener('neosantara:map-pan-ended', runKepuasanSync, { once: true });
            return () => window.removeEventListener('neosantara:map-pan-ended', runKepuasanSync);
        }

        runKepuasanSync();
    }, [countryDetail, metadata]);

    // ─── Auto-refresh kesejahteraan di navbar ────────────────────────────────
    // Hitung ulang indeks kesejahteraan setiap kali fasilitas/detail negara berubah
    useEffect(() => {
        if (!countryDetail || !metadata || Object.keys(metadata).length === 0) return;

        const runKesejahteraanSync = () => {
            const detail = countryDetailLatestRef.current;
            if (!detail) return;
            const kesejahteraanResult = calculateKesejahteraan(
                detail,
                metadata,
                detail?.kesejahteraan
            );

            const currentKesejahteraan = detail?.kesejahteraan ?? 50;
            if (Math.abs(currentKesejahteraan - kesejahteraanResult.overallScore) < 1) return;

            setCountryDetail((prev: any) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    kesejahteraan: kesejahteraanResult.overallScore,
                    kesejahteraanTrend: kesejahteraanResult.trend,
                };
            });

            setKesejahteraan(kesejahteraanResult.overallScore);
        };

        if (
            typeof window !== 'undefined' &&
            Boolean((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active)
        ) {
            window.addEventListener('neosantara:map-pan-ended', runKesejahteraanSync, { once: true });
            return () => window.removeEventListener('neosantara:map-pan-ended', runKesejahteraanSync);
        }

        runKesejahteraanSync();
    }, [countryDetail, metadata]);

    const handleRestart = async () => {
        if (restartInProgressRef.current) return;
        restartInProgressRef.current = true;
        setIsRestartConfirmOpen(false);
        setIsPresidentMenuOpen(false);
        try {
            // Let an in-flight autosave finish before deleting the active-session snapshot.
            await activeSessionSnapshotSavePromiseRef.current;
            activeSessionSnapshotDirtyRef.current = false;
            await restartGame({
                selectedCountry,
                timeManager: timeManagerRef.current,
                clearMissionProgress: clearMissionProgressData,
                clearAchievementProgress: clearAchievementProgressData,
                loadCountryStats,
                setActivePlayerAttack: () => setActivePlayerAttack(null),
                setIsPaused,
                setSpeed,
                setCountryDetail,
                setPlayerDiamonds,
                setPlayerNetBalanceAdjustment,
                setPresidentRating,
                setKesejahteraan,
                setNotifications: () => setNotifications([]),
                setNewsList: () => setNewsList([]),
                lastObservedNewsResetDateRef,
                setHasShownEarlyWarning,
                setHasShownRatingWarning,
                setProductionDeepLink: () => setProductionDeepLink(null),
                setTempatUmumDeepLink: () => setTempatUmumDeepLink(null),
                setKesejahteraanDeepLink,
                setAiConstructionNavigation: () => setAiConstructionNavigation(null),
                setCountryColorOverrides,
                setCountryDetailModalOpen,
                setPlayerDetailModalOpen,
                setInboxModalOpen,
                setGiftModalOpen,
                setNewsModalOpen,
                setPenelitianModalOpen,
                setMissionModalOpen,
                setActiveMenu,
                resetTutorial,
                setTutorialStartup,
                setIsTutorialWelcomeOpen,
                setResetTrigger,
                resetMapRuntimeState: () => {
                    countryStatsRequestRef.current += 1;
                    dailyTickGenerationRef.current += 1;
                    setIsDialogTerbukaOpen(false);
                    setIsDiplomacyMapActive(false);
                    setIsSelectingIcbmTarget(false);
                    setIcbmFlashEffect(null);
                    setActiveWarAnimation(null);
                    activeWarAnimationRef.current = null;
                    setIsWarAnalysisActive(false);
                    isWarAnalysisActiveRef.current = false;
                    setIsAttackerForcesModalOpen(false);
                    setNpcWarQueue([]);
                    npcWarQueueRef.current = [];
                    npcWarQueueRunningRef.current = false;
                    activeWarBattlePhaseRef.current = 'travel';
                    warPauseStateRef.current = null;
                    dialogPauseStateRef.current = null;
                    setMilitaryAidContext(null);
                    setIsSaveModalOpen(false);
                    setShowSaveAuthModal(false);
                    setSaveAuthModalMessage(undefined);
                    setSaveNameInput('');
                    setIsLoadingExistingSaves(false);
                    setIsCreatingNewSaveSlot(false);
                    setIsPresidentMenuOpen(false);
                    setIsMapSettingsModalOpen(false);
                    setIsRestartConfirmOpen(false);
                    setCountryDetailModalOpen(false);
                    setCountryDetailModalName(null);
                    setCountryDetailModalCity(null);
                    setCountryDetailModalCityId(null);
                    setAiConstructionNavigation(null);
                    setAutoBuildEmbassyState(false);
                    setRequireEmbassyModalOpen(false);
                    setRequireEmbassyPartner(null);
                    setPlayerDetailModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setPenelitianModalOpen(false);
                    setResearchMainPageOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setShopInitialTab('neo');
                    setAparatConfirmState({ isOpen: false, notification: null });
                    setHasilBubarkanState({
                        isOpen: false,
                        title: '',
                        message: '',
                        type: 'info',
                    });
                    setTradeRejectionState({
                        isOpen: false,
                        partnerCountry: '',
                        tradeType: 'jual',
                    });
                    setClosedTradeRejectionState({
                        isOpen: false,
                        partnerCountry: '',
                        centralizationScore: 0,
                        averageNationalization: 0,
                        ideologyModifier: 1,
                        religionModifier: 1,
                        reasons: [],
                    });
                    setAnnexedModalData({
                        isOpen: false,
                        countryName: '',
                        attackerCountry: '',
                    });
                    setResultModal({
                        isOpen: false,
                        title: '',
                        message: '',
                        type: 'success',
                    });
                    setIsRatingWarningOpen(false);
                    setWarningType('peringkat');
                    setWarningValue(50);
                    setIsKudetaOpen(false);
                    setKudetaType('peringkat');
                    setKudetaValue(1);
                    pactHistorySignatureRef.current = '';
                    autoRemovedEmbassyRef.current = null;
                    tradePriceProgressRef.current = null;
                    processedAllyDefenseRequestsRef.current.clear();
                    processedCovertNotificationsRef.current = {
                        countryIdentity: '',
                        ids: new Set<string>(),
                    };
                    dailyQuotaRef.current = { date: '', quota: 0 };
                    dailyNewsQuotaRef.current = { date: '', quota: 0 };
                    lastProcessedNotificationMonthRef.current = null;
                    lastProcessedNotificationDateRef.current = null;
                    diplomaticOfferStateRef.current = null;
                    processedReferendumsRef.current.clear();
                    electionScheduleTickRef.current = null;
                    playerDailyTickRerunRef.current = false;
                },
            });
        } finally {
            restartInProgressRef.current = false;
        }
    };

    // Open save dialog with existing slots check
    const getDefaultSaveName = (countryName: string) => {
        const date = timeManagerRef.current?.getCurrentDate().toLocaleDateString(language, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        }) || t('paused_menu.saveGameModal.today');
        return t('paused_menu.saveGameModal.defaultSaveName', {
            country: getLocalizedCountryName(countryName, language),
            date,
        });
    };

    const openSaveModal = async () => {
        if (!selectedCountry) return;
        const isAuthed = await checkIsUserAuthenticated();
        if (!isAuthed) {
            setSaveAuthModalMessage(t('paused_menu.saveAuthModal.accessRequired'));
            setShowSaveAuthModal(true);
            return;
        }
        const defaultName = getDefaultSaveName(selectedCountry.country);
        setSaveNameInput(defaultName);
        setIsCreatingNewSaveSlot(false);
        setIsSaveModalOpen(true);

        setIsLoadingExistingSaves(true);
        try {
            const saves = await fetchGameSaves();
            setExistingSaveFiles(saves);
            if (saves.length === 0) {
                setIsCreatingNewSaveSlot(true);
            }
        } catch (error: any) {
            setExistingSaveFiles([]);
            setIsCreatingNewSaveSlot(false);
            setIsSaveModalOpen(false);
            const msg = error instanceof Error ? error.message : (error?.message || t('game.notification.saveGameFailed'));
            const apiMessage = localizeApiError(msg, undefined, t);
            if (isAuthRequiredError(error) || msg.toLowerCase().includes('login') || msg.toLowerCase().includes('google') || msg.toLowerCase().includes('auth')) {
                setSaveAuthModalMessage(t('paused_menu.saveAuthModal.accessRequired'));
                setShowSaveAuthModal(true);
            } else {
                console.error('Error fetching saves before save:', error);
                alert(apiMessage || t('game.notification.saveGameFailed'));
            }
        } finally {
            setIsLoadingExistingSaves(false);
        }
    };

    
    const activeSessionSnapshotDirtyRef = useRef(false);
    const activeSessionSnapshotSavingRef = useRef(false);
    const activeSessionSnapshotSavePromiseRef = useRef<Promise<void> | null>(null);
    const lastPersistedGameStateRevisionRef = useRef(gameStateStorage.revision);
    const captureActiveSessionSnapshotRef = useRef<(() => unknown) | null>(null);

    // Helper untuk menangkap snapshot status permainan saat ini agar tidak hilang saat browser direfresh
    const captureCurrentActiveSessionSnapshot = () => {
        if (!selectedCountry || !countryDetail) return null;
        const timeManager = timeManagerRef.current;
        const gameDate = timeManager?.getCurrentDate().toISOString() || new Date().toISOString();
        const currentSaveVersion = countryDetail?.__neosantara_game_session?.saveVersion ?? 1;

        const sessionState = {
            npcSimulation: getNpcCountrySimulationSnapshot(),
            countryColorOverrides: (window as any).neosantara_country_color_overrides || countryColorOverrides,
            annexedCountries: (window as any).neosantara_annexed_countries || {},
            cityOwner: (window as any).neosantara_city_owner || {},
            provinceReligionOverrides: (window as any).neosantara_province_religion_overrides || {},
            provinceIdeologyOverrides: (window as any).neosantara_province_ideology_overrides || {},
            playerAttack: (window as any).neosantara_player_attack || null,
            stationedPeacekeepers: loadStationedPeacekeepers(),
            peacekeepersInTransit: loadRawPeacekeepersInTransit(),
            economicSanctionCounts: getEconomicSanctionCounts(),
            covertPersonnel: typeof window !== 'undefined' ? gameStateStorage.getItem('neosantara_covert_personnel') : null,
            requestedInvasions: typeof window !== 'undefined' ? gameStateStorage.getItem('requested_attack_requests_v1') : null,
            pbbSecurityCouncilState: typeof window !== 'undefined' ? (gameStateStorage.getItem('neosantara_pbb_security_council_election') || gameStateStorage.getItem('pbb_security_council_election_state_v1')) : null,
            pbbWarSanctions: typeof window !== 'undefined' ? gameStateStorage.getItem('pbb_war_sanction_history_v1') : null,
            pendingOrgApplications: typeof window !== 'undefined' ? (gameStateStorage.getItem('neosantara_org_applications_v1') || gameStateStorage.getItem('org_membership_pending_applications_v1')) : null,
            relationModifiersSnapshot: exportRelationModifiersSnapshot(),
            tradeVolumeLedger: countryDetail?.tradeVolumeLedger || null,
            deployed_units_config: typeof window !== 'undefined' ? gameStateStorage.getItem('deployed_units_config') : null,
            subsidy_states: (countryDetail as any)?.subsidy_states || {},
            sistem_ekonomi_val: (countryDetail as any)?.sistem_ekonomi_val !== undefined ? Number((countryDetail as any).sistem_ekonomi_val) : 50,
            policy_price_control: (countryDetail as any)?.policy_price_control || 'A',
            policy_strategic_ownership: (countryDetail as any)?.policy_strategic_ownership || 'A',
            policy_trade_policy: (countryDetail as any)?.policy_trade_policy || 'A',
            policy_labor_regulation: (countryDetail as any)?.policy_labor_regulation || 'A',
            policy_land_property_rights: (countryDetail as any)?.policy_land_property_rights || 'A',
            policy_labor_unions_rights: (countryDetail as any)?.policy_labor_unions_rights || 'A',
            policy_monetary_banking: (countryDetail as any)?.policy_monetary_banking || 'A',
            opennessIndex: (countryDetail as any)?.opennessIndex !== undefined ? Number((countryDetail as any).opennessIndex) : 73,
            speechScore: (countryDetail as any)?.speechScore !== undefined ? Number((countryDetail as any).speechScore) : 50,
            religionScore: (countryDetail as any)?.religionScore !== undefined ? Number((countryDetail as any).religionScore) : 60,
            demoScore: (countryDetail as any)?.demoScore !== undefined ? Number((countryDetail as any).demoScore) : 45,
            transparencyScore: (countryDetail as any)?.transparencyScore !== undefined ? Number((countryDetail as any).transparencyScore) : 55,
            mediaScore: (countryDetail as any)?.mediaScore !== undefined ? Number((countryDetail as any).mediaScore) : 50,
            internetScore: (countryDetail as any)?.internetScore !== undefined ? Number((countryDetail as any).internetScore) : 60,
            borderScore: (countryDetail as any)?.borderScore !== undefined ? Number((countryDetail as any).borderScore) : 40,
            tradeScore: (countryDetail as any)?.tradeScore !== undefined ? Number((countryDetail as any).tradeScore) : 60,
            diplomacyScore: (countryDetail as any)?.diplomacyScore !== undefined ? Number((countryDetail as any).diplomacyScore) : 80,
            research_levels: (countryDetail as any)?.research_levels || {},
            completed_research: Array.isArray((countryDetail as any)?.completed_research) ? (countryDetail as any).completed_research : [],
            active_research_by_category: (countryDetail as any)?.active_research_by_category || null,
            active_research: (countryDetail as any)?.active_research || null,
            active_research_end_date: (countryDetail as any)?.active_research_end_date || null,
            researchContracts: Array.isArray((countryDetail as any)?.researchContracts) ? (countryDetail as any).researchContracts : [],
            nonAggressionPacts: Array.isArray((countryDetail as any)?.nonAggressionPacts) ? (countryDetail as any).nonAggressionPacts : [],
            nonAggressionPactHistory: Array.isArray((countryDetail as any)?.nonAggressionPactHistory) ? (countryDetail as any).nonAggressionPactHistory : [],
            defenseAlliances: Array.isArray((countryDetail as any)?.defenseAlliances) ? (countryDetail as any).defenseAlliances : [],
            ongoingDiplomacyRatifications: Array.isArray((countryDetail as any)?.ongoingDiplomacyRatifications) ? (countryDetail as any).ongoingDiplomacyRatifications : [],
            economicSanctions: getEconomicSanctionCounts(),
            taxedProvinces: Array.isArray((countryDetail as any)?.taxedProvinces) ? (countryDetail as any).taxedProvinces : [],
            poin_pendidikan: (countryDetail as any)?.poin_pendidikan !== undefined ? Number((countryDetail as any).poin_pendidikan) : null,
            prasekolah: Number((countryDetail as any)?.prasekolah || 0),
            dasar: Number((countryDetail as any)?.dasar || 0),
            menengah: Number((countryDetail as any)?.menengah || 0),
            lanjutan: Number((countryDetail as any)?.lanjutan || 0),
            universitas: Number((countryDetail as any)?.universitas || 0),
            lembaga_pendidikan: Number((countryDetail as any)?.lembaga_pendidikan || 0),
            laboratorium: Number((countryDetail as any)?.laboratorium || 0),
            observatorium: Number((countryDetail as any)?.observatorium || 0),
            pusat_penelitian: Number((countryDetail as any)?.pusat_penelitian || 0),
            pusat_pengembangan: Number((countryDetail as any)?.pusat_pengembangan || 0),
            provinceTensions: (countryDetail as any)?.provinceTensions && typeof (countryDetail as any).provinceTensions === 'object' && !Array.isArray((countryDetail as any).provinceTensions) ? (countryDetail as any).provinceTensions : {},
            provinceReferendums: (countryDetail as any)?.provinceReferendums && typeof (countryDetail as any).provinceReferendums === 'object' && !Array.isArray((countryDetail as any).provinceReferendums) ? (countryDetail as any).provinceReferendums : {},
            provinceCasualties: (countryDetail as any)?.provinceCasualties && typeof (countryDetail as any).provinceCasualties === 'object' && !Array.isArray((countryDetail as any).provinceCasualties) ? (countryDetail as any).provinceCasualties : {},
            ...Object.fromEntries(
                Object.entries(countryDetail || {}).filter(([k]) => k.startsWith('menteri_') || k.startsWith('kem_') || k.startsWith('keamanan_') || k.startsWith('layanan_') || k.startsWith('inventory_') || k.startsWith('last_update_date_') || k.startsWith('build_date_') || k.startsWith('accumulated_'))
            ),
            ...Object.fromEntries(
                NEOSANTARA_ALL_BUILDING_KEYS
                    .filter(k => (countryDetail as any)?.[k] !== undefined && (countryDetail as any)?.[k] !== null)
                    .map(k => [k, Number((countryDetail as any)[k]) || 0])
            ),
        };

        return {
            id: 0,
            save_name: 'Auto Sesi Aktif',
            country_name: selectedCountry.country,
            country_iso: selectedCountry.iso,
            game_date: gameDate,
            capital: countryDetail?.capital || selectedCountry.capital,
            jumlah_penduduk: countryDetail?.jumlah_penduduk || 0,
            anggaran: countryDetail?.anggaran || 0,
            ideology: countryDetail?.ideology || '-',
            religion: countryDetail?.religion || '-',
            un_vote: countryDetail?.un_vote || 0,
            kepuasan: countryDetail?.kepuasan ?? 50,
            countryDetail: {
                ...countryDetail,
                presidentRating,
                playerDiamonds,
                playerXp: typeof window !== 'undefined' ? Number(gameStateStorage.getItem('neosantara_player_xp') || 0) : 0,
                notifications,
                newsList,
                organizationMemberships: getUserJoinedOrgSnapshot(selectedCountry.country),
                missionCompletions: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_mission_completions') : null,
                activeMissionId: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_active_mission') : null,
                claimableMissions: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_claimable_missions') : null,
                achievementsState: typeof window !== 'undefined' ? gameStateStorage.getItem('neosantara_achievements_state') : null,
                dailyRewardData: typeof window !== 'undefined' ? gameStateStorage.getItem('dailyRewardData') : null,
                programNuklirActive: countryDetail?.programNuklirActive ?? (typeof window !== 'undefined' && gameStateStorage.getItem('programNuklirActive') === '1'),
                icbm_jumlah: Number(countryDetail?.icbm_jumlah ?? countryDetail?.icbm ?? 0),
                icbm_status: Boolean(countryDetail?.icbm_status ?? (Number(countryDetail?.icbm_jumlah ?? countryDetail?.icbm ?? 0) > 0)),
                icbm_consumed: Number(countryDetail?.icbm_consumed || 0),
                icbmBuildTask: countryDetail?.icbmBuildTask || null,
                embassies: Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [],
                removedEmbassies: Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [],
                tradeAgreements: Array.isArray(countryDetail?.tradeAgreements) ? countryDetail.tradeAgreements : [],
                removedTradePartners: Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [],
                addedTradePartners: Array.isArray(countryDetail?.addedTradePartners) ? countryDetail.addedTradePartners : [],
                ongoingEmbassyConstructions: Array.isArray(countryDetail?.ongoingEmbassyConstructions) ? countryDetail.ongoingEmbassyConstructions : [],
                tradeVolumeLedger: countryDetail?.tradeVolumeLedger || null,
                __neosantara_game_session: {
                    ...sessionState,
                    saveVersion: currentSaveVersion,
                    gameState: captureGameSaveStorage(),
                },
            },
        };
    };

    useEffect(() => {
        captureActiveSessionSnapshotRef.current = captureCurrentActiveSessionSnapshot;
    });

    useEffect(() => {
        if (selectedCountry && countryDetail) {
            activeSessionSnapshotDirtyRef.current = true;
        }
    }, [
        selectedCountry,
        countryDetail,
        presidentRating,
        playerDiamonds,
        notifications,
        newsList,
        simulationDateString,
        countryColorOverrides,
    ]);

    useEffect(() => {
        const saveDirtyActiveSession = async () => {
            const gameStateChanged = gameStateStorage.revision !== lastPersistedGameStateRevisionRef.current;
            if (
                (!activeSessionSnapshotDirtyRef.current && !gameStateChanged) ||
                activeSessionSnapshotSavingRef.current ||
                restartInProgressRef.current
            ) return;

            activeSessionSnapshotSavingRef.current = true;
            activeSessionSnapshotDirtyRef.current = false;
            const snapshotGameStateRevision = gameStateStorage.revision;
            const savePromise = (async () => {
                try {
                    const snapshot = captureActiveSessionSnapshotRef.current?.();
                    if (!snapshot) return;
                    const saved = await saveActiveGameSessionSnapshot(snapshot, { updateSyncStorage: false });
                    if (saved) {
                        lastPersistedGameStateRevisionRef.current = snapshotGameStateRevision;
                    } else {
                        activeSessionSnapshotDirtyRef.current = true;
                    }
                } catch (error) {
                    activeSessionSnapshotDirtyRef.current = true;
                    console.warn('Periodic active-session autosave failed:', error);
                }
            })();
            activeSessionSnapshotSavePromiseRef.current = savePromise;
            try {
                await savePromise;
            } finally {
                activeSessionSnapshotSavingRef.current = false;
                if (activeSessionSnapshotSavePromiseRef.current === savePromise) {
                    activeSessionSnapshotSavePromiseRef.current = null;
                }
            }
        };

        const autosaveTimer = window.setInterval(() => {
            void saveDirtyActiveSession();
        }, 5 * 60 * 1000);

        return () => window.clearInterval(autosaveTimer);
    }, []);

    // Auto-save snapshot status permainan aktif ke IndexedDB saat window akan ditutup/direfresh
    useEffect(() => {
        const handleBeforeUnload = () => {
            if (restartInProgressRef.current) return;
            const snapshot = captureActiveSessionSnapshotRef.current?.();
            if (snapshot) {
                void saveActiveGameSessionSnapshot(snapshot);
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, []);

    const handleSaveGame = async (targetSaveId: number | null, requestedSaveName: string) => {
        if (!selectedCountry) return;
        const isAuthed = await checkIsUserAuthenticated();
        if (!isAuthed) {
            setIsSaveModalOpen(false);
            setSaveAuthModalMessage(t('paused_menu.saveAuthModal.accessRequired'));
            setShowSaveAuthModal(true);
            return;
        }

        const timeManager = timeManagerRef.current;
        const wasPaused = timeManager?.getIsPaused() ?? true;
        timeManager?.setPaused(true);
        setIsPaused(true);
        setIsSaving(true);
        try {
            const saveName = requestedSaveName.trim()
                || getDefaultSaveName(selectedCountry.country);
            const gameDate = timeManager?.getCurrentDate().toISOString() || new Date().toISOString();

            await flushNpcCountrySimulation();
            const sessionState = {
                npcSimulation: getNpcCountrySimulationSnapshot(),
                countryColorOverrides: (window as any).neosantara_country_color_overrides || countryColorOverrides,
                annexedCountries: (window as any).neosantara_annexed_countries || {},
                cityOwner: (window as any).neosantara_city_owner || {},
                provinceReligionOverrides: (window as any).neosantara_province_religion_overrides || {},
                provinceIdeologyOverrides: (window as any).neosantara_province_ideology_overrides || {},
                playerAttack: (window as any).neosantara_player_attack || null,
                stationedPeacekeepers: loadStationedPeacekeepers(),
                peacekeepersInTransit: loadRawPeacekeepersInTransit(),
                economicSanctionCounts: getEconomicSanctionCounts(),
                covertPersonnel: typeof window !== 'undefined' ? gameStateStorage.getItem('neosantara_covert_personnel') : null,
                requestedInvasions: typeof window !== 'undefined' ? gameStateStorage.getItem('requested_attack_requests_v1') : null,
                pbbSecurityCouncilState: typeof window !== 'undefined' ? (gameStateStorage.getItem('neosantara_pbb_security_council_election') || gameStateStorage.getItem('pbb_security_council_election_state_v1')) : null,
                pbbWarSanctions: typeof window !== 'undefined' ? gameStateStorage.getItem('pbb_war_sanction_history_v1') : null,
                pendingOrgApplications: typeof window !== 'undefined' ? (gameStateStorage.getItem('neosantara_org_applications_v1') || gameStateStorage.getItem('org_membership_pending_applications_v1')) : null,
                relationModifiersSnapshot: exportRelationModifiersSnapshot(),
                activeResolutionsSnapshot: exportActiveResolutionsSnapshot(),
                activeSecurityCouncilSnapshot: exportActiveSecurityCouncilSnapshot(),
                nationalizationDiplomacySnapshot: exportNationalizationDiplomacySnapshot(),
                expelledOrganizationSnapshot: exportExpelledOrganizationSnapshot(),
                pendingAiNewsSnapshot: exportPendingAiNewsSnapshot(),
                activeDialogNotification: typeof window !== 'undefined' ? sessionStorage.getItem('dialog-terbuka-notification') : null,
                userPreferencesSnapshot: typeof window !== 'undefined' ? {
                    app_language: window.localStorage.getItem('app_language'),
                    neosantara_theme: window.localStorage.getItem('neosantara_theme'),
                    neosantara_map_display_settings: window.localStorage.getItem('neosantara_map_display_settings'),
                    neosantara_music_volume: window.localStorage.getItem('neosantara_music_volume'),
                    neosantara_sfx_volume: window.localStorage.getItem('neosantara_sfx_volume'),
                } : null,
                tradeVolumeLedger: countryDetail?.tradeVolumeLedger || null,
                    deployed_units_config: typeof window !== 'undefined' ? gameStateStorage.getItem('deployed_units_config') : null,
                    subsidy_states: (countryDetail as any)?.subsidy_states || {},
                    sistem_ekonomi_val: (countryDetail as any)?.sistem_ekonomi_val !== undefined ? Number((countryDetail as any).sistem_ekonomi_val) : 50,
                    policy_price_control: (countryDetail as any)?.policy_price_control || 'A',
                    policy_strategic_ownership: (countryDetail as any)?.policy_strategic_ownership || 'A',
                    policy_trade_policy: (countryDetail as any)?.policy_trade_policy || 'A',
                    policy_labor_regulation: (countryDetail as any)?.policy_labor_regulation || 'A',
                    policy_land_property_rights: (countryDetail as any)?.policy_land_property_rights || 'A',
                    policy_labor_unions_rights: (countryDetail as any)?.policy_labor_unions_rights || 'A',
                    policy_monetary_banking: (countryDetail as any)?.policy_monetary_banking || 'A',
                    opennessIndex: (countryDetail as any)?.opennessIndex !== undefined ? Number((countryDetail as any).opennessIndex) : 73,
                    speechScore: (countryDetail as any)?.speechScore !== undefined ? Number((countryDetail as any).speechScore) : 50,
                    religionScore: (countryDetail as any)?.religionScore !== undefined ? Number((countryDetail as any).religionScore) : 60,
                    demoScore: (countryDetail as any)?.demoScore !== undefined ? Number((countryDetail as any).demoScore) : 45,
                    transparencyScore: (countryDetail as any)?.transparencyScore !== undefined ? Number((countryDetail as any).transparencyScore) : 55,
                    mediaScore: (countryDetail as any)?.mediaScore !== undefined ? Number((countryDetail as any).mediaScore) : 50,
                    internetScore: (countryDetail as any)?.internetScore !== undefined ? Number((countryDetail as any).internetScore) : 60,
                    borderScore: (countryDetail as any)?.borderScore !== undefined ? Number((countryDetail as any).borderScore) : 40,
                    tradeScore: (countryDetail as any)?.tradeScore !== undefined ? Number((countryDetail as any).tradeScore) : 60,
                    diplomacyScore: (countryDetail as any)?.diplomacyScore !== undefined ? Number((countryDetail as any).diplomacyScore) : 80,
                    research_levels: (countryDetail as any)?.research_levels || {},
                    completed_research: Array.isArray((countryDetail as any)?.completed_research) ? (countryDetail as any).completed_research : [],
                    active_research_by_category: (countryDetail as any)?.active_research_by_category || null,
                    active_research: (countryDetail as any)?.active_research || null,
                    active_research_end_date: (countryDetail as any)?.active_research_end_date || null,
                    researchContracts: Array.isArray((countryDetail as any)?.researchContracts) ? (countryDetail as any).researchContracts : [],
                    nonAggressionPacts: Array.isArray((countryDetail as any)?.nonAggressionPacts) ? (countryDetail as any).nonAggressionPacts : [],
                    nonAggressionPactHistory: Array.isArray((countryDetail as any)?.nonAggressionPactHistory) ? (countryDetail as any).nonAggressionPactHistory : [],
                    defenseAlliances: Array.isArray((countryDetail as any)?.defenseAlliances) ? (countryDetail as any).defenseAlliances : [],
                    ongoingDiplomacyRatifications: Array.isArray((countryDetail as any)?.ongoingDiplomacyRatifications) ? (countryDetail as any).ongoingDiplomacyRatifications : [],
                    economicSanctions: getEconomicSanctionCounts(),
                    taxedProvinces: Array.isArray((countryDetail as any)?.taxedProvinces) ? (countryDetail as any).taxedProvinces : [],
                    poin_pendidikan: (countryDetail as any)?.poin_pendidikan !== undefined ? Number((countryDetail as any).poin_pendidikan) : null,
                    prasekolah: Number((countryDetail as any)?.prasekolah || 0),
                    dasar: Number((countryDetail as any)?.dasar || 0),
                    menengah: Number((countryDetail as any)?.menengah || 0),
                    lanjutan: Number((countryDetail as any)?.lanjutan || 0),
                    universitas: Number((countryDetail as any)?.universitas || 0),
                    lembaga_pendidikan: Number((countryDetail as any)?.lembaga_pendidikan || 0),
                    laboratorium: Number((countryDetail as any)?.laboratorium || 0),
                    observatorium: Number((countryDetail as any)?.observatorium || 0),
                    pusat_penelitian: Number((countryDetail as any)?.pusat_penelitian || 0),
                    pusat_pengembangan: Number((countryDetail as any)?.pusat_pengembangan || 0),
                    provinceTensions: (countryDetail as any)?.provinceTensions && typeof (countryDetail as any).provinceTensions === 'object' && !Array.isArray((countryDetail as any).provinceTensions) ? (countryDetail as any).provinceTensions : {},
                    provinceReferendums: (countryDetail as any)?.provinceReferendums && typeof (countryDetail as any).provinceReferendums === 'object' && !Array.isArray((countryDetail as any).provinceReferendums) ? (countryDetail as any).provinceReferendums : {},
                    provinceCasualties: (countryDetail as any)?.provinceCasualties && typeof (countryDetail as any).provinceCasualties === 'object' && !Array.isArray((countryDetail as any).provinceCasualties) ? (countryDetail as any).provinceCasualties : {},
                    ...Object.fromEntries(
                        Object.entries(countryDetail || {}).filter(([k]) => k.startsWith('menteri_') || k.startsWith('kem_') || k.startsWith('keamanan_') || k.startsWith('layanan_') || k.startsWith('inventory_') || k.startsWith('last_update_date_') || k.startsWith('build_date_') || k.startsWith('accumulated_'))
                    ),
                    ...Object.fromEntries(
                        NEOSANTARA_ALL_BUILDING_KEYS
                            .filter(k => (countryDetail as any)?.[k] !== undefined && (countryDetail as any)?.[k] !== null)
                            .map(k => [k, Number((countryDetail as any)[k]) || 0])
                    ),
            };
            const existingSave = targetSaveId ? existingSaveFiles.find(s => s.id === targetSaveId) : null;
            const currentSaveVersion = existingSave?.version ?? (countryDetail?.__neosantara_game_session?.saveVersion ?? 1);
            const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10);

            await saveGameToDatabase({
                saveId: targetSaveId,
                saveName,
                countryName: selectedCountry.country,
                countryIso: selectedCountry.iso,
                gameDate,
                capital: countryDetail?.capital || selectedCountry.capital,
                jumlahPenduduk: countryDetail?.jumlah_penduduk || 0,
                anggaran: countryDetail?.anggaran || 0,
                ideology: countryDetail?.ideology || '-',
                religion: countryDetail?.religion || '-',
                unVote: countryDetail?.un_vote || 0,
                kepuasan: countryDetail?.kepuasan ?? 50,
                schemaVersion: 'v2',
                expectedVersion: targetSaveId ? currentSaveVersion : undefined,
                idempotencyKey,
                countryDetail: {
                    ...countryDetail,
                    presidentRating,
                    playerDiamonds,
                    playerXp: typeof window !== 'undefined' ? Number(gameStateStorage.getItem('neosantara_player_xp') || 0) : 0,
                    notifications,
                    newsList,
                    organizationMemberships: getUserJoinedOrgSnapshot(selectedCountry.country),
                    missionCompletions: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_mission_completions') : null,
                    activeMissionId: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_active_mission') : null,
                    claimableMissions: typeof window !== 'undefined' ? gameStateStorage.getItem('presiden_simulator_claimable_missions') : null,
                    achievementsState: typeof window !== 'undefined' ? gameStateStorage.getItem('neosantara_achievements_state') : null,
                    dailyRewardData: typeof window !== 'undefined' ? gameStateStorage.getItem('dailyRewardData') : null,
                    programNuklirActive: countryDetail?.programNuklirActive ?? (typeof window !== 'undefined' && gameStateStorage.getItem('programNuklirActive') === '1'),
                    icbm_jumlah: Number(countryDetail?.icbm_jumlah ?? countryDetail?.icbm ?? 0),
                    icbm_status: Boolean(countryDetail?.icbm_status ?? (Number(countryDetail?.icbm_jumlah ?? countryDetail?.icbm ?? 0) > 0)),
                    icbm_consumed: Number(countryDetail?.icbm_consumed || 0),
                    icbmBuildTask: countryDetail?.icbmBuildTask || null,
                    embassies: Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [],
                    removedEmbassies: Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [],
                    tradeAgreements: Array.isArray(countryDetail?.tradeAgreements) ? countryDetail.tradeAgreements : [],
                    removedTradePartners: Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [],
                    addedTradePartners: Array.isArray(countryDetail?.addedTradePartners) ? countryDetail.addedTradePartners : [],
                    ongoingEmbassyConstructions: Array.isArray(countryDetail?.ongoingEmbassyConstructions) ? countryDetail.ongoingEmbassyConstructions : [],
                    tradeVolumeLedger: countryDetail?.tradeVolumeLedger || null,
                    __neosantara_game_session: {
                        ...sessionState,
                        saveVersion: (currentSaveVersion || 1) + 1,
                        gameState: captureGameSaveStorage(),
                    },
                },
            });
            purgeMigratedLocalStorage();
            setIsSaveModalOpen(false);
            setIsCreatingNewSaveSlot(false);
        } catch (error: any) {
            const rawMsg = error?.message || t('game.notification.saveGameFailed');
            const apiMessage = localizeApiError(rawMsg, undefined, t);
            if (isAuthRequiredError(error) || rawMsg.toLowerCase().includes('login') || rawMsg.toLowerCase().includes('google') || rawMsg.toLowerCase().includes('auth')) {
                setIsSaveModalOpen(false);
                setSaveAuthModalMessage(t('paused_menu.saveAuthModal.accessRequired'));
                setShowSaveAuthModal(true);
            } else {
                console.warn('Error saving game:', error);
                setIsSaveModalOpen(false);
                setSaveAuthModalMessage(apiMessage || t('game.notification.saveGameFailed'));
                setShowSaveAuthModal(true);
            }
        } finally {
            timeManager?.setPaused(wasPaused);
            setIsPaused(wasPaused);
            setIsSaving(false);
        }
    };

    // Initial map canvas and WASM initialization hook
    useEffect(() => {
        let isDisposed = false;
        let featureColorSyncTimer: number | null = null;
        let provinceWorker: Worker | null = null;
        const listenersToCleanup: Array<{ event: string; handler: EventListenerOrEventListenerObject }> = [];
        const startupInteractionGeneration = mapInteractionGenerationRef.current;

        const addManagedListener = (event: string, handler: EventListenerOrEventListenerObject) => {
            if (isDisposed) return;
            window.addEventListener(event, handler);
            listenersToCleanup.push({ event, handler });
        };

        const initMap = async () => {
            if (hasInitRef.current) return;
            hasInitRef.current = true;

            try {
                // Gunakan cache singleton jika tersedia; jika belum, muat peta saat rute ini dibuka.
                const [wasmModule, rawGeojsonStr] = await Promise.all([
                    loadMapEngineWasm(),
                    loadWorldGeojson()
                ]);
                if (isDisposed) return;

                if (typeof window !== 'undefined') {
                    const features = (window as any).neosantara_world_geojson_features;
                    if (Array.isArray(features)) {
                        buildFeatureCountryCache(features);
                    }
                }

                wasmModuleRef.current = wasmModule;
                (window as any).__neosantara_wasm_module = wasmModule;


                // After init, the exported functions are available on the module
                const { start_map_engine, set_selected_country_on_map, set_map_horizontal_wrap } = wasmModule;

                const normalizeCountryKey = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, '');
                // Warna override (aneksasi / diplomasi) dihitung di JS hanya saat data berubah,
                // lalu dikirim ke engine WASM. Tidak ada lagi hook di setiap fillStyle.
                let lastColorSignature = '';
                const syncFeatureColors = () => {
                    const w = window as any;
                    const features = w.neosantara_world_geojson_features;
                    if (!Array.isArray(features)) return;
                    const diplomacyActive = Boolean(w.neosantara_diplomacy_map_active);
                    const overrides = w.neosantara_country_color_overrides || EMPTY_COUNTRY_OVERRIDES;
                    const annexedCountries = w.neosantara_annexed_countries || EMPTY_ANNEXED_COUNTRIES;
                    const annexedKeys = new Set(
                        Object.entries(annexedCountries)
                            .filter(([, info]) => typeof info === 'object' && info !== null && 'attackerCountry' in (info as object))
                            .map(([key]) => normalizeCountryKey(key))
                    );
                    const countryForAlias = (value: unknown) => {
                        const alias = normalizeCountryKey(typeof value === 'string' ? value : '');
                        const countryAlias = alias.startsWith('iso') ? alias.slice(3) : alias;
                        return COUNTRIES_DATA.find(country => {
                            const countryIso = normalizeCountryKey(country.iso);
                            return countryAlias === countryIso ||
                                countryAlias === normalizeCountryKey(country.country);
                        });
                    };
                    const validOverrides = Object.entries(overrides as Record<string, string>)
                        .filter(([key]) => annexedKeys.has(normalizeCountryKey(key)))
                        .map(([key, color]) => ({
                            alias: normalizeCountryKey(key),
                            color,
                            country: countryForAlias(key),
                        }));
                    // Pre-index O(1) lookup table instead of scanning COUNTRIES_DATA (195x) per GeoJSON feature (4,500x)
                    const directOverrideLookup = new Map<string, string>();
                    validOverrides.forEach(({ alias, country, color }) => {
                        if (alias) directOverrideLookup.set(alias, color);
                        if (country) {
                            const cIso = normalizeCountryKey(country.iso);
                            const cName = normalizeCountryKey(country.country);
                            if (cIso) directOverrideLookup.set(cIso, color);
                            if (cName) directOverrideLookup.set(cName, color);
                        }
                    });

                    const getFeatureOverrideColor = (feature: { properties?: Record<string, unknown> }) => {
                        const properties = feature?.properties;
                        if (!properties || directOverrideLookup.size === 0) return null;
                        for (const rawVal of [
                            properties.ISO_A2_EH,
                            properties.ISO_A2,
                            properties.ISO_A3,
                            properties.ISO_A3_EH,
                            properties.NAME,
                            properties.ADMIN,
                            properties.NAME_LONG,
                            properties.GEOUNIT,
                            properties.NAME_ID,
                            properties.NAME_EN,
                            properties.NAME_IND,
                        ]) {
                            if (typeof rawVal !== 'string' || rawVal.length === 0) continue;
                            const trimmed = rawVal.trim();
                            const normFull = normalizeCountryKey(trimmed);
                            const hitFull = directOverrideLookup.get(normFull);
                            if (hitFull) return hitFull;
                            const hitIsoPrefixed = directOverrideLookup.get(`iso${normFull}`);
                            if (hitIsoPrefixed) return hitIsoPrefixed;
                            if (trimmed.includes('-')) {
                                const parts = trimmed.split('-');
                                const suffix = normalizeCountryKey(parts[parts.length - 1] || trimmed);
                                const hitSuffix = directOverrideLookup.get(suffix);
                                if (hitSuffix) return hitSuffix;
                            }
                        }
                        return null;
                    };

                    let colors: Array<string | null>;
                    if (diplomacyActive) {
                        const src: Array<string | undefined> = w.neosantara_diplomacy_map_feature_colors || [];
                        colors = features.map((feature: { properties?: Record<string, unknown> }, i: number) => {
                            // Jika negara ini adalah wilayah aneksasi pemain, SELALU gunakan warna aneksasi (hijau)
                            const overrideColor = getFeatureOverrideColor(feature);
                            if (overrideColor) return overrideColor;
                            return src[i] ?? null;
                        });
                    } else {
                        colors = features.map((feature: { properties?: Record<string, unknown> }) => {
                            return getFeatureOverrideColor(feature);
                        });
                    }
                    const signature = `${diplomacyActive ? 1 : 0}|${colors.join(',')}`;
                    if (signature === lastColorSignature) return; // tidak berubah: hindari redraw WASM
                    lastColorSignature = signature;
                    wasmModule.set_feature_colors_on_map(colors, diplomacyActive);
                };
                mapFeatureColorSyncRef.current = syncFeatureColors;

                let featureColorsPending = false;
                const scheduleFeatureColorSync = () => {
                    featureColorsPending = true;
                    if (
                        (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active ||
                        isTimeControllerHoveredRef.current
                    ) {
                        return;
                    }
                    if (featureColorSyncTimer !== null) {
                        window.clearTimeout(featureColorSyncTimer);
                    }
                    featureColorSyncTimer = window.setTimeout(() => {
                        featureColorSyncTimer = null;
                        if ((window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
                            return;
                        }
                        if (isTimeControllerHoveredRef.current) return;
                        if (!featureColorsPending) return;
                        featureColorsPending = false;
                        syncFeatureColors();
                    }, MAP_INTERACTION_IDLE_MS);
                };
                const resumeFeatureColorSync = () => {
                    if (featureColorsPending) scheduleFeatureColorSync();
                };

                // Hook context setTransform sebelum start_map_engine untuk menangkap kamera WASM secara presisi (bebas dari gangguan last_copy dan throttle)
                const canvasEl = document.getElementById('map-canvas') as HTMLCanvasElement | null;
                if (canvasEl) {
                    const originalGetContext = canvasEl.getContext.bind(canvasEl);
                    const ctx2d = originalGetContext('2d') as CanvasRenderingContext2D | null;
                    if (ctx2d && !(ctx2d as any).__origSetTransform) {
                        const origSetTransform = ctx2d.setTransform.bind(ctx2d);
                        (ctx2d as any).__origSetTransform = origSetTransform;
                        ctx2d.setTransform = function (a: any, b?: any, c?: any, d?: any, e?: any, f?: any) {
                            if (typeof a === 'number' && typeof d === 'number' && typeof e === 'number' && typeof f === 'number') {
                                const prevCam = (window as any).__neosantara_map_camera;
                                const isDevicePixelRatioReset =
                                    e === 0 && f === 0 && a === window.devicePixelRatio;
                                const isIdentityReset =
                                    a === 1 && e === 0 && f === 0 && prevCam &&
                                    (prevCam.scale !== 1 || prevCam.offsetX !== 0 || prevCam.offsetY !== 0);
                                if (a > 0.05 && b === 0 && c === 0 && !isDevicePixelRatioReset && !isIdentityReset) {
                                    const changed = !prevCam || prevCam.scale !== a || prevCam.offsetX !== e || prevCam.offsetY !== f;
                                    if (changed) {
                                        (window as any).__neosantara_map_camera = {
                                            scale: a,
                                            offsetX: e,
                                            offsetY: f,
                                            time: performance.now(),
                                        };
                                        if (!(window as any).__neosantara_cam_notify) {
                                            (window as any).__neosantara_cam_notify = true;
                                            requestAnimationFrame(() => {
                                                (window as any).__neosantara_cam_notify = false;
                                                window.dispatchEvent(new Event('neosantara_map_camera'));
                                            });
                                        }
                                    }
                                }
                            }
                            return origSetTransform.apply(this, arguments as any);
                        };
                    }
                }

                const allMapCities = [...CAPITALS_DATA, ...(MAJOR_CITIES_DATA as typeof CAPITALS_DATA)]
                    .map(city => {
                        const cityId = getCityOwnerId(city.iso, city.capital);
                        const territoryOverride = TERRITORY_OVERRIDES[cityId];
                        return {
                            ...city,
                            city_id: cityId,
                            country_iso: city.iso,
                            iso: territoryOverride?.sovereignIso || city.iso,
                        };
                    });
                await ensureSharedMapEngineInitialized("map-canvas", allMapCities);
                if (isDisposed) return;
                set_map_horizontal_wrap?.(true);
                wasmModule.set_capitals_on_map(getCapitalFlagsForCurrentTerritories());
                const initialCityOwners = (window as Window & {
                    neosantara_city_owner?: CityOwnerStore;
                }).neosantara_city_owner || {};
                wasmModule.set_city_ownership_on_map(getCanvasCityOwners(initialCityOwners));

                // Sinkronkan setting tampilan peta awal ke engine
                const initialMapSettings = getMapDisplaySettings();
                wasmModule.set_show_province_borders_on_map?.(initialMapSettings.showProvinceBorders);
                wasmModule.set_capitals_on_map(getCapitalFlagsForCurrentTerritories(initialMapSettings));

                let provincesLoaded = false;
                let provincesLoading = false;
                const ensureProvincesLoaded = () => {
                    if (provincesLoaded || provincesLoading) return;
                    if (
                        !wasmModule.append_provinces_chunk_on_map ||
                        !wasmModule.finish_provinces_on_map ||
                        !wasmModule.clear_provinces_on_map
                    ) {
                        console.error('Map engine does not support incremental province-boundary loading.');
                        return;
                    }

                    provincesLoading = true;
                    wasmModule.clear_provinces_on_map();
                    try {
                        provinceWorker = new Worker(new URL('./provinceLinesWorker.ts', import.meta.url), {
                            type: 'module',
                        });
                    } catch (error) {
                        console.error('Could not start province-boundary worker:', error);
                        provincesLoading = false;
                        return;
                    }
                    provinceWorker.onmessage = (event: MessageEvent<{
                        type: 'chunk' | 'complete' | 'error';
                        geojson?: string;
                        message?: string;
                    }>) => {
                        if (isDisposed) {
                            provinceWorker?.terminate();
                            provinceWorker = null;
                            return;
                        }

                        const message = event.data;
                        try {
                            if (message.type === 'chunk') {
                                if (typeof message.geojson !== 'string') {
                                    throw new Error('Province-boundary worker returned an invalid chunk.');
                                }
                                wasmModule.append_provinces_chunk_on_map?.(message.geojson);
                                return;
                            }
                            if (message.type === 'complete') {
                                wasmModule.finish_provinces_on_map?.();
                                provincesLoaded = true;
                                provincesLoading = false;
                                provinceWorker?.terminate();
                                provinceWorker = null;
                                return;
                            }
                            if (message.type === 'error') {
                                console.error('Province-boundary worker failed:', message.message);
                                wasmModule.clear_provinces_on_map?.();
                                provincesLoading = false;
                                provinceWorker?.terminate();
                                provinceWorker = null;
                                return;
                            }
                            throw new Error('Province-boundary worker returned an unknown message.');
                        } catch (error) {
                            console.error('Failed to apply province-boundary data to map engine:', error);
                            wasmModule.clear_provinces_on_map?.();
                            provincesLoading = false;
                            provinceWorker?.terminate();
                            provinceWorker = null;
                        }
                    };
                    provinceWorker.onerror = event => {
                        console.error('Province-boundary worker crashed:', event.message);
                        wasmModule.clear_provinces_on_map?.();
                        provincesLoading = false;
                        provinceWorker?.terminate();
                        provinceWorker = null;
                    };
                    try {
                        provinceWorker.postMessage({
                            url: '/provinces_lines.geojson',
                            maxCoordinatePositions: 3000,
                        });
                    } catch (error) {
                        console.error('Could not request province-boundary data from worker:', error);
                        wasmModule.clear_provinces_on_map();
                        provincesLoading = false;
                        provinceWorker.terminate();
                        provinceWorker = null;
                    }
                };

                if (initialMapSettings.showProvinceBorders) {
                    ensureProvincesLoaded();
                }

                syncFeatureColors();

                // Listener ketika user mengubah preferensi tampilan peta
                const handleMapSettingsChange = (e: Event) => {
                    const nextSettings = (e as CustomEvent)?.detail as MapDisplaySettings;
                    if (!nextSettings) return;
                    if (nextSettings.showProvinceBorders) {
                        ensureProvincesLoaded();
                    }
                    wasmModule.set_show_province_borders_on_map?.(nextSettings.showProvinceBorders);
                    wasmModule.set_capitals_on_map(getCapitalFlagsForCurrentTerritories(nextSettings));
                };
                addManagedListener('neosantara_map_settings_changed', handleMapSettingsChange);

                const immediateFeatureColorSync = () => {
                    featureColorsPending = false;
                    if (featureColorSyncTimer !== null) {
                        window.clearTimeout(featureColorSyncTimer);
                        featureColorSyncTimer = null;
                    }
                    syncFeatureColors();
                };
                addManagedListener('map_feature_colors_now', immediateFeatureColorSync);
                addManagedListener('map_feature_colors_dirty', scheduleFeatureColorSync);
                addManagedListener('map_territory_color_updated', scheduleFeatureColorSync);
                addManagedListener('neosantara:map-pan-ended', resumeFeatureColorSync);
                addManagedListener('neosantara:time-controller-idle', resumeFeatureColorSync);
                // Reapply colors if diplomacy mode was selected while the map engine was loading.
                updateDiplomacyMapColorsRef.current(true);

                // Highlight and center player country if present
                if (typeof window !== 'undefined') {
                    const params = new URLSearchParams(window.location.search);
                    const countryParam = params.get('country') || selectedCountry?.country;
                    if (countryParam) {
                        const chosen = COUNTRIES_DATA.find(
                            c => c.country.toLowerCase() === countryParam.toLowerCase() || c.iso.toLowerCase() === countryParam.toLowerCase()
                        );
                        if (chosen) {
                            const centerToCountry = () => {
                                if (
                                    isDisposed ||
                                    mapInteractionGenerationRef.current !== startupInteractionGeneration
                                ) {
                                    return;
                                }
                                try {
                                    set_selected_country_on_map(chosen.iso, true);
                                    isMapFocusedRef.current = true;
                                } catch (err) {
                                    console.error("Failed to highlight player country:", err);
                                }
                            };
                            centerToCountry();
                        }
                    }
                }
            } catch (e) {
                console.error("Failed to start map engine:", e);
            }
        };
        void initMap();

        return () => {
            isDisposed = true;
            hasInitRef.current = false;
            if (featureColorSyncTimer !== null) {
                window.clearTimeout(featureColorSyncTimer);
                featureColorSyncTimer = null;
            }
            provinceWorker?.terminate();
            provinceWorker = null;
            listenersToCleanup.forEach(({ event, handler }) => {
                window.removeEventListener(event, handler);
            });
            listenersToCleanup.length = 0;
        };
    }, []);

    const mapClickContextRef = useRef({ interactionDisabled: false, playerCountryName: '', isSelectingIcbmTarget: false });
    mapClickContextRef.current = {
        interactionDisabled: isMapInteractionDisabled,
        playerCountryName: selectedCountry?.country || countryDetail?.country || countryDetail?.nama_negara || '',
        isSelectingIcbmTarget,
    };

    const handleCanvasCountryClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
        if (mapClickContextRef.current.interactionDisabled) return;

        const canvas = (document.getElementById('map-canvas') as HTMLCanvasElement | null) || event.currentTarget;
        const rect = canvas.getBoundingClientRect();
        // Skalakan koordinat client ke resolusi internal canvas agar akurat di semua ukuran layar/laptop/desktop
        const scaleX = rect.width > 0 ? (canvas.width || rect.width) / rect.width : 1;
        const scaleY = rect.height > 0 ? (canvas.height || rect.height) / rect.height : 1;
        const x = (event.clientX - rect.left) * scaleX;
        const y = (event.clientY - rect.top) * scaleY;

        // JIKA SEDANG DALAM MODE PEMILIHAN TEMPAT ICBM:
        if (mapClickContextRef.current.isSelectingIcbmTarget) {
            try {
                const wasmModule = wasmModuleRef.current;
                const clickedCountry = wasmModule?.get_country_at_on_map?.(x, y);
                const countryName = clickedCountry?.selected_city_owner || clickedCountry?.country || clickedCountry?.name || clickedCountry?.country_name || "Perairan Samudra";

                // Kirim event pemilihan target ICBM ke modal
                window.dispatchEvent(
                    new CustomEvent('icbm_target_selected', {
                        detail: {
                            locationName: countryName,
                            x,
                            y,
                        },
                    })
                );
                setIsSelectingIcbmTarget(false);
                return;
            } catch (err) {
                console.error("Error choosing ICBM target:", err);
            }
        }

        try {
            const wasmModule = wasmModuleRef.current;
            const clickedCountry = wasmModule?.get_country_at_on_map?.(x, y);
            const countryName = clickedCountry?.country || clickedCountry?.name || clickedCountry?.country_name;

            if (!countryName) return;

            const playerCountryName = mapClickContextRef.current.playerCountryName;

            // Kota hasil taklukan: buka detail kota asal (mis. Erdenet/Mongolia) dengan penguasa baru,
            // bukan detail negara penguasa, agar nama kota tetap dan bendera mengikuti penguasa.
            const clickedCityId: string | undefined = clickedCountry?.selected_city_id;
            const capturedCity = clickedCityId
                ? ((window as Window & { neosantara_city_owner?: CityOwnerStore }).neosantara_city_owner || {})[clickedCityId]
                : undefined;
            if (capturedCity) {
                const originalCountry = COUNTRIES_DATA.find(
                    country => country.iso.toLowerCase() === capturedCity.countryIso.toLowerCase()
                )?.country;
                console.info('[CityAnnexation][6-click] Captured city clicked', {
                    cityId: clickedCityId,
                    owner: capturedCity.ownerCountry,
                    originalCountry,
                });
                if (originalCountry && normalizeMapKey(originalCountry) !== normalizeMapKey(capturedCity.ownerCountry)) {
                    // Cek apakah seluruh negara target telah dianeksasi
                    const annexedStore = (window as Window & { neosantara_annexed_countries?: Record<string, any> })
                        ?.neosantara_annexed_countries || {};
                    const isEntireCountryAnnexed = Boolean(
                        annexedStore[originalCountry] ||
                        annexedStore[originalCountry.toLowerCase().trim()] ||
                        annexedStore[capturedCity.countryIso.toLowerCase()]
                    );

                    // Buka modal detail negara berdasarkan wilayah aslinya agar sistem mendeteksi identitas wilayah & bendera penguasa
                    const modalTargetCountry = originalCountry;

                    setCountryDetailModalName(modalTargetCountry);
                    setCountryDetailModalCity(capturedCity.cityName);
                    setCountryDetailModalCityId(capturedCity.cityId);
                    setAiConstructionNavigation(null);
                    setCountryDetailModalOpen(true);
                    return;
                }
            }
            const territoryOverride = clickedCityId ? TERRITORY_OVERRIDES[clickedCityId] : undefined;
            const sovereignCountry = territoryOverride
                ? COUNTRIES_DATA.find(country =>
                    country.iso.toLowerCase() === territoryOverride.sovereignIso.toLowerCase()
                )?.country || territoryOverride.sovereignCountry
                : countryName;
            const isPlayer = playerCountryName &&
                sovereignCountry.toLowerCase().trim() === playerCountryName.toLowerCase().trim();

            if (isPlayer && !territoryOverride) {
                setPlayerDetailModalOpen(true);
            } else {
                const clickedCity = clickedCountry?.selected_city || clickedCountry?.capital || null;
                setCountryDetailModalName(sovereignCountry);
                setCountryDetailModalCity(clickedCity);
                setCountryDetailModalCityId(clickedCountry?.selected_city_id || null);
                setAiConstructionNavigation(null);
                setCountryDetailModalOpen(true);
            }
        } catch (error) {
            console.error('Failed to read clicked country from map:', error);
        }
    }, []);

    const signalMapPanEnded = useCallback(() => {
        if (typeof window === 'undefined') return;
        (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active = false;
        window.dispatchEvent(new Event('neosantara:map-pan-ended'));
    }, []);

    const getMapCameraApi = useCallback((): MapCameraApi | null => {
        const wasmModule = wasmModuleRef.current as Partial<MapCameraApi> | null;
        if (
            typeof wasmModule?.end_map_pan_on_map !== 'function' ||
            typeof wasmModule?.pan_map_by_on_map !== 'function' ||
            typeof wasmModule.zoom_map_at_on_map !== 'function'
        ) {
            return null;
        }
        return {
            end_map_pan_on_map: wasmModule.end_map_pan_on_map,
            pan_map_by_on_map: wasmModule.pan_map_by_on_map,
            zoom_map_at_on_map: wasmModule.zoom_map_at_on_map,
        };
    }, []);

    const handleMapGestureStart = useCallback(() => {
        if (panEndGraceTimerRef.current !== null) {
            clearTimeout(panEndGraceTimerRef.current);
            panEndGraceTimerRef.current = null;
        }
        if (!(window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
            window.dispatchEvent(new Event('neosantara:map-pan-started'));
            (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active = true;
        }
        markMapInteraction();
        isMapFocusedRef.current = false;
    }, [markMapInteraction]);

    const handleMapGestureEnd = useCallback(() => {
        lastMapInteractionAtRef.current = Date.now();
        if (panEndGraceTimerRef.current !== null) {
            clearTimeout(panEndGraceTimerRef.current);
        }
        // Beri grace window 200ms antar-flick agar geseran berturut-turut (drag -> lepas sebentar -> drag lagi)
        // tidak langsung dipotong oleh commit simulasi harian tepat saat flick berikutnya dimulai.
        panEndGraceTimerRef.current = setTimeout(() => {
            panEndGraceTimerRef.current = null;
            signalMapPanEnded();
            schedulePendingDateCommit();
        }, 200);
    }, [schedulePendingDateCommit, signalMapPanEnded]);

    const handleCanvasWheel = useCallback(() => {
        if (panEndGraceTimerRef.current !== null) {
            clearTimeout(panEndGraceTimerRef.current);
            panEndGraceTimerRef.current = null;
        }
        if (!(window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active) {
            window.dispatchEvent(new Event('neosantara:map-pan-started'));
            (window as Window & { neosantara_map_pan_active?: boolean }).neosantara_map_pan_active = true;
        }
        markMapInteraction();
        if (wheelIdleTimerRef.current !== null) {
            clearTimeout(wheelIdleTimerRef.current);
        }
        wheelIdleTimerRef.current = setTimeout(() => {
            wheelIdleTimerRef.current = null;
            signalMapPanEnded();
            schedulePendingDateCommit();
        }, 200);
    }, [markMapInteraction, schedulePendingDateCommit, signalMapPanEnded]);

    const handleCanvasContextMenu = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
        event.preventDefault();
    }, []);

    const executeAparatOption = (
        targetNotif: DemonstrasiNotification | null,
        selectedOption: DetailOpsiBubarkan,
        onReport?: (report: {
            title: string;
            message: string;
            titleParams?: Record<string, string | number>;
            messageParams?: Record<string, string | number>;
            type: 'success' | 'error' | 'info';
            casualties?: number;
            deadCount?: number;
            injuredCount?: number;
            remainingMassa?: number;
            actionName?: string;
        }) => void,
    ) => {
        const showReport = (report: {
            title: string;
            message: string;
            titleParams?: Record<string, string | number>;
            messageParams?: Record<string, string | number>;
            type: 'success' | 'error' | 'info';
            casualties?: number;
            deadCount?: number;
            injuredCount?: number;
            remainingMassa?: number;
            actionName?: string;
        }) => {
            if (onReport) {
                onReport(report);
            } else {
                setHasilBubarkanState({ isOpen: true, ...report });
            }
        };

        if (!targetNotif) {
            showReport({
                title: 'side_inbox.demo.operation.notFoundTitle',
                message: 'side_inbox.demo.operation.notFoundMessage',
                type: 'error',
            });
            return;
        }

        const currentBudget = Number(countryDetail?.anggaran || 0);
        const currentTingkatKeamanan = Number(countryDetail?.tingkat_keamanan || 50);
        const currentPopulasi = Number(countryDetail?.jumlah_penduduk || countryDetail?.populasi || 50000000);
        const playerCountry = String(countryDetail?.country || countryDetail?.nama_negara || countryDetail?.nama || '');

        const op = executeAparatOperation({
            notification: targetNotif,
            currentBudget,
            tingkatKeamanan: currentTingkatKeamanan,
            populasi: currentPopulasi,
            currentDateStr: simulationDateString,
            playerCountry,
            selectedOption,
        });

        if (!op.canProceed || !op.result) {
            showReport({
                title: 'side_inbox.demo.operation.budgetTitle',
                message: op.errorMessage || 'side_inbox.demo.operation.insufficientBudget',
                messageParams: op.errorParams,
                type: 'error',
                actionName: selectedOption.title,
            });
            return;
        }

        const res = op.result;

        setCountryDetail((prev: Record<string, unknown> | null) => {
            if (!prev) return prev;
            const prevPop = Number(prev.jumlah_penduduk || prev.populasi || currentPopulasi);
            const nextPop = Math.max(0, prevPop - res.casualties);
            const prevKepuasan = Number(prev.kepuasan || prev.kepuasan_masyarakat || 50);
            const nextKepuasan = Math.max(0, prevKepuasan - res.kepuasanPenalty);

            return {
                ...prev,
                anggaran: Math.max(0, currentBudget - res.cost),
                jumlah_penduduk: nextPop,
                populasi: nextPop,
                kepuasan: nextKepuasan,
                kepuasan_masyarakat: nextKepuasan,
                ham_violation_count: (Number(prev.ham_violation_count) || 0) + 1,
                pending_notifications: [
                    ...res.extraNotifications,
                    ...(Array.isArray(prev.pending_notifications) ? prev.pending_notifications : []),
                ],
            };
        });

        setPresidentRating((prev: number) => Math.max(0, prev - res.ratingPenalty));

        if (res.affectedCountries.length > 0) {
            res.affectedCountries.forEach((country) => {
                setRelationModifier(playerCountry, country, -20);
            });
        }

        setNotifications((prev) => {
            const updated = prev.map((notification) =>
                notification.id === targetNotif.id
                    ? { ...notification, ...(res.updatedNotification || {}), isHandled: true }
                    : notification
            );
            return [...res.extraNotifications, ...updated];
        });

        showReport({
            title: res.resultModal.title,
            message: res.resultModal.message,
            titleParams: res.resultModal.titleParams,
            messageParams: res.resultModal.messageParams,
            type: res.resultModal.type,
            casualties: res.casualties,
            deadCount: res.deadCount,
            injuredCount: res.injuredCount,
            remainingMassa: res.updatedNotification?.demonstratorCount,
            actionName: selectedOption.title,
        });
    };

    const closeTrackingMenu = () => {
        window.dispatchEvent(new Event('neosantara:close-tracking-menu'));
    };

    return (
        <main
            data-viewport-mode={viewportMode === 'desktop' ? undefined : viewportMode}
            className="map-system-root fixed inset-0 bg-root-canvas overflow-hidden font-sans"
        >
            <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: 'radial-gradient(circle at center, color-mix(in srgb, var(--root-color-accent) 2%, transparent) 0%, transparent 100%)' }}
            />

            {/* Status Bar / Navbar */}
            {!isDialogTerbukaOpen && (
                <>
                    <Navbar
                        selectedCountry={selectedCountry}
                        countryDetail={countryDetail}
                        metadata={metadata}
                        netBalanceAdjustment={playerNetBalanceAdjustment}
                        currentDate={currentDate}
                        presidentRating={presidentRating}
                        playerDiamonds={playerDiamonds}
                        wasmModuleRef={wasmModuleRef}
                        kesejahteraan={countryDetail?.kesejahteraan !== undefined ? Math.round(Number(countryDetail.kesejahteraan)) : kesejahteraan}
                        onOpenGameMenu={openGameMenu}
                        onOpenSaveModal={openSaveModal}
                        onOpenRestartConfirm={() => setIsRestartConfirmOpen(true)}
                        onOpenKepuasan={() => setActiveMenu("Dashboard:Kepuasan")}
                        onOpenPeringkat={() => setActiveMenu("Dashboard:Peringkat")}
                        onOpenKesejahteraan={() => {
                            setKesejahteraanDeepLink(true);
                            setActiveMenu("Dashboard:Populasi:Overview");
                        }}
                        onOpenPopulasi={() => {
                            setKesejahteraanDeepLink(false);
                            setActiveMenu("Dashboard:Populasi:Overview");
                        }}
                        onOpenGemsShop={() => {
                            setCountryDetailModalOpen(false);
                            closeTrackingMenu();
                            setShopInitialTab("gems");
                            setShopModalOpen(true);
                            setMissionModalOpen(false);
                            setPenelitianModalOpen(false);
                            setInboxModalOpen(false);
                            setGiftModalOpen(false);
                            setNewsModalOpen(false);
                            setActiveMenu("");
                        }}
                        onOpenKasShop={() => {
                            setCountryDetailModalOpen(false);
                            closeTrackingMenu();
                            setShopInitialTab("neo");
                            setShopModalOpen(true);
                            setMissionModalOpen(false);
                            setPenelitianModalOpen(false);
                            setInboxModalOpen(false);
                            setGiftModalOpen(false);
                            setNewsModalOpen(false);
                            setActiveMenu("");
                        }}
                    />
                    {/* Top Left Icon - Inbox */}
                    <TopLeftIcon
                        userCountryName={String(
                            countryDetail?.country ||
                            countryDetail?.nama_negara ||
                            countryDetail?.name_id ||
                            countryDetail?.name_en ||
                            selectedCountry?.country ||
                            ''
                        )}
                defenseAlliances={Array.isArray(countryDetail?.defenseAlliances)
                    ? countryDetail.defenseAlliances
                    : []}
                onRequestAllyHelpClick={handleRequestAllyDefense}
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    openInbox();
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
                isOpen={inboxModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                isWarAnalysisActive={isWarAnalysisActive}
                onClose={() => setInboxModalOpen(false)}
                notifications={notifications}
                onClearAll={() => setNotifications([])}
                onCrackdownClick={(notif) => {
                    const incident = notif.provinceIncident;
                    if (!incident || incident.handled) return;

                    const targetCountry = incident.targetCountry;
                    const normalizedTarget = targetCountry.toLowerCase().trim();
                    const referendums = countryDetail?.provinceReferendums;
                    const referendumEntry = referendums && typeof referendums === 'object'
                        ? Object.keys(referendums).find(name => name.toLowerCase().trim() === normalizedTarget)
                        : undefined;
                    const currentReferendum = referendumEntry
                        ? (referendums as Record<string, ProvinceReferendum>)[referendumEntry]
                        : undefined;
                    if (incident.kind === 'referendum' && currentReferendum?.status !== 'pending') {
                        setNotifications(previous => previous.map(item => item.id === notif.id
                            ? { ...item, provinceIncident: { ...incident, handled: true } }
                            : item
                        ));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.provinceReferendumInactiveTitle',
                                'side_inbox.resultModals.provinceReferendumInactiveMessage',
                                { target: targetCountry },
                            ),
                            type: 'info',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    const provinceData = annexedContributionRef.current[normalizedTarget]?.targetData;
                    const provincePopulation = Number(provinceData?.jumlah_penduduk || provinceData?.populasi || 0);
                    const maximumCasualties = provincePopulation > 0
                        ? Math.max(1, Math.min(200, Math.floor(provincePopulation * 0.0005)))
                        : 200;
                    const casualties = Math.min(10 + Math.floor(Math.random() * 191), maximumCasualties);
                    const contribution = annexedContributionRef.current[normalizedTarget];
                    if (contribution && provincePopulation > 0) {
                        const remainingProvincePopulation = Math.max(0, provincePopulation - casualties);
                        annexedContributionRef.current[normalizedTarget] = {
                            ...contribution,
                            targetData: {
                                ...contribution.targetData,
                                jumlah_penduduk: remainingProvincePopulation,
                                populasi: remainingProvincePopulation
                            }
                        };
                    }
                    const tensionIncrease = 10 + Math.floor(Math.random() * 16);
                    const existingTensions = countryDetail?.provinceTensions;
                    const tensionEntry = existingTensions && typeof existingTensions === 'object'
                        ? Object.keys(existingTensions).find(name => name.toLowerCase().trim() === normalizedTarget)
                        : undefined;
                    const currentTension = Number(tensionEntry ? (existingTensions as Record<string, unknown>)[tensionEntry] : 25);
                    const nextTension = Math.min(100, (Number.isFinite(currentTension) ? currentTension : 25) + tensionIncrease);
                    const startedReferendum = nextTension >= 100 && currentReferendum?.status !== 'pending';
                    const newReferendum = startedReferendum ? createProvinceReferendum(currentDate) : null;

                    setCountryDetail((previous: Record<string, unknown> | null) => {
                        if (!previous) return previous;
                        const tensions = previous.provinceTensions && typeof previous.provinceTensions === 'object'
                            ? previous.provinceTensions as Record<string, unknown>
                            : {};
                        const savedTensionEntry = Object.keys(tensions).find(name => name.toLowerCase().trim() === normalizedTarget) || targetCountry;
                        const savedTension = Number(tensions[savedTensionEntry]);
                        const updatedTension = Math.min(100, (Number.isFinite(savedTension) ? savedTension : 25) + tensionIncrease);
                        const savedReferendums = previous.provinceReferendums && typeof previous.provinceReferendums === 'object'
                            ? previous.provinceReferendums as Record<string, ProvinceReferendum>
                            : {};
                        const savedReferendumEntry = Object.keys(savedReferendums).find(name => name.toLowerCase().trim() === normalizedTarget);
                        const nextReferendums = { ...savedReferendums };
                        if (savedReferendumEntry && savedReferendums[savedReferendumEntry].status === 'pending') {
                            nextReferendums[savedReferendumEntry] = {
                                ...savedReferendums[savedReferendumEntry],
                                crackdownIncidents: (savedReferendums[savedReferendumEntry].crackdownIncidents || 0) + 1
                            };
                        } else if (newReferendum) {
                            nextReferendums[targetCountry] = { ...newReferendum, crackdownIncidents: 1 };
                        }
                        const rawPopulation = previous.jumlah_penduduk ?? previous.populasi;
                        const previousPopulation = Number(rawPopulation);
                        const hasPopulationTotal = Number.isFinite(previousPopulation) && previousPopulation > 0;
                        const remainingPopulation = hasPopulationTotal ? Math.max(0, previousPopulation - casualties) : previousPopulation;
                        const previousCasualties = previous.provinceCasualties && typeof previous.provinceCasualties === 'object'
                            ? previous.provinceCasualties as Record<string, number>
                            : {};
                        const casualtyEntry = Object.keys(previousCasualties).find(name => name.toLowerCase().trim() === normalizedTarget) || targetCountry;

                        return {
                            ...previous,
                            ...(hasPopulationTotal ? {
                                jumlah_penduduk: remainingPopulation,
                                populasi: remainingPopulation
                            } : {}),
                            provinceTensions: { ...tensions, [savedTensionEntry]: updatedTension },
                            provinceReferendums: nextReferendums,
                            provinceCasualties: {
                                ...previousCasualties,
                                [casualtyEntry]: (previousCasualties[casualtyEntry] || 0) + casualties
                            }
                        };
                    });
                    setNotifications(previous => previous.map(item => item.id === notif.id
                        ? {
                            ...item,
                            provinceCrackdownResult: {
                                casualties,
                                increase: tensionIncrease,
                                tension: nextTension,
                                votingEndsAt: newReferendum?.votingEndsAt || currentReferendum?.votingEndsAt || '',
                                referendumStatus: currentReferendum?.status === 'pending'
                                    ? 'pending'
                                    : startedReferendum
                                        ? 'started'
                                        : undefined,
                            },
                            provinceIncident: { ...incident, handled: true }
                        }
                        : item
                    ));
                    setInboxModalOpen(false);
                    setResultModal({
                        isOpen: true,
                        ...translatedResultModalContent(
                            'side_inbox.resultModals.provinceCrackdownTitle',
                            'side_inbox.resultModals.provinceCrackdownMessage',
                            {
                                baseMessage: getInboxNotificationMessage(notif, t),
                                casualties: new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(casualties),
                                increase: tensionIncrease,
                                tension: nextTension,
                            },
                            {},
                            currentReferendum?.status === 'pending'
                                ? { referendumNote: 'side_inbox.resultModals.provinceCrackdownPendingReferendumNote' }
                                : startedReferendum
                                    ? { referendumNote: 'side_inbox.resultModals.provinceCrackdownStartedReferendumNote' }
                                    : {},
                        ),
                        type: 'error',
                        persistent: true,
                        // modal decoupled
                    });
                    if (startedReferendum && newReferendum) {
                        window.dispatchEvent(new CustomEvent(PROVINCE_ACTION_EVENT, {
                            detail: {
                                actionId: 'referendum_dimulai',
                                actionLabel: 'Referendum Kemerdekaan',
                                targetCountry,
                                occupyingCountry: countryDetail?.country || countryDetail?.nama ||
                                    getDefaultInboxText('side_inbox.dynamicNotifications.provinceActions.defaultCountryName'),
                                occupyingCountryParamKey: countryDetail?.country || countryDetail?.nama
                                    ? undefined
                                    : 'side_inbox.dynamicNotifications.provinceActions.defaultCountryName',
                                actionSucceeded: true,
                                actionMessageKey: 'side_inbox.dynamicNotifications.provinceActions.referendumAfterCrackdownMessage',
                                actionMessageParams: {
                                    target: targetCountry,
                                    votingEndsAt: newReferendum.votingEndsAt,
                                },
                                provinceIncident: { kind: 'referendum', targetCountry }
                            } satisfies ProvinceActionEventDetail
                        }));
                    }
                }}
                onActionClick={(notif, actionType) => {
                    const tNotif = notif as any;
                    const diplomaticOfferTypes = [
                        'jual',
                        'beli',
                        'penawaran_kedutaan_besar',
                        'penawaran_hubungan_dagang',
                        'penawaran_pakta_non_agresi',
                        'penawaran_aliansi_pertahanan',
                        'penawaran_kontrak_penelitian',
                    ];
                    const diplomaticPartner = typeof tNotif.partnerCountry === 'string'
                        ? tNotif.partnerCountry
                        : typeof tNotif.partnerName === 'string'
                            ? tNotif.partnerName
                            : '';
                    if (
                        diplomaticOfferTypes.includes(String(tNotif.tradeType)) &&
                        diplomaticPartner &&
                        isDiplomacyBlockedWithCountry(diplomaticPartner)
                    ) {
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.diplomaticActionBlockedTitle',
                                'side_inbox.resultModals.diplomaticActionBlockedMessage',
                                { country: diplomaticPartner },
                            ),
                            type: 'error',
                            persistent: true,
                        });
                        return;
                    }
                    const embassyConstructions = Array.isArray(countryDetail?.ongoingEmbassyConstructions)
                        ? countryDetail.ongoingEmbassyConstructions
                        : [];
                    const embassyAlreadyPresentOrBuilding = diplomaticPartner && (
                        playerHasEmbassyWith(
                            diplomaticPartner,
                            Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [],
                            getPlayerCountryIdentity(countryDetail),
                            Array.isArray(countryDetail?.removedEmbassies)
                                ? countryDetail.removedEmbassies.filter((country: unknown): country is string => typeof country === 'string')
                                : []
                        ) ||
                        embassyConstructions.some((construction: unknown) => {
                            if (!construction || typeof construction !== 'object') return false;
                            const targetCountry = (construction as { targetCountry?: unknown }).targetCountry;
                            return typeof targetCountry === 'string' &&
                                areSameWarCountry(targetCountry, diplomaticPartner);
                        })
                    );
                    if (
                        tNotif.tradeType === 'penawaran_kedutaan_besar' &&
                        diplomaticPartner &&
                        getRelationValue(
                            getPlayerCountryIdentity(countryDetail),
                            diplomaticPartner,
                            currentDate
                        ) < DIPLOMATIC_OFFER_CONFIG.embassy.aiOfferBuildMinimumRelation
                    ) {
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.embassyOfferIneligibleTitle',
                                'side_inbox.resultModals.embassyOfferIneligibleMessage',
                                {
                                    country: diplomaticPartner,
                                    minimumRelation: DIPLOMATIC_OFFER_CONFIG.embassy.aiOfferBuildMinimumRelation,
                                },
                            ),
                            type: 'error',
                            persistent: true,
                        });
                        return;
                    }
                    if (
                        tNotif.tradeType === 'penawaran_kedutaan_besar' &&
                        diplomaticPartner &&
                        embassyAlreadyPresentOrBuilding
                    ) {
                        setNotifications(previous => previous.filter(n => n.id !== notif.id));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.embassyAlreadyAvailableTitle',
                                'side_inbox.resultModals.embassyAlreadyAvailableMessage',
                                { country: diplomaticPartner },
                            ),
                            type: 'info',
                            persistent: true,
                        });
                        return;
                    }

                    // Intersep aksi demonstrasi rakyat jika ada
                    if (tNotif.tradeType === 'demonstrasi_rakyat') {
                        if (actionType === 'hard_power') {
                            setInboxModalOpen(false);
                            setAparatConfirmState({
                                isOpen: true,
                                notification: tNotif,
                            });
                            return;
                        } else if (actionType === 'dialog') {
                            sessionStorage.setItem('dialog-terbuka-notification', JSON.stringify({ selected: tNotif, notifications: notifications.filter((item: any) => item.tradeType === 'demonstrasi_rakyat') }));
                            const result = startDialogTerbuka(tNotif);
                            setInboxModalOpen(false);
                            const updatedNotifications = result.updatedNotification
                                ? notifications.map(notification =>
                                    notification.id === notif.id
                                        ? { ...notification, ...result.updatedNotification }
                                        : notification
                                )
                                : notifications;
                            if (result.updatedNotification) {
                                setNotifications(updatedNotifications);
                            }
                            setActiveMenu('Peta Taktis');

                            // Pause waktu simulasi persis seperti sistem perang
                            if (!dialogPauseStateRef.current) {
                                dialogPauseStateRef.current = { wasPaused: isPausedRef.current };
                            }
                            setIsPaused(true);
                            if (timeManagerRef.current) {
                                timeManagerRef.current.setPaused(true);
                            }

                            // Buka overlay dialog terbuka in-page (tanpa unmount map-system)
                            setIsDialogTerbukaOpen(true);
                            return;
                        } else if (actionType === 'fulfill') {
                            const result = executePenuhiTuntutan(tNotif);
                            setPresidentRating((prev: number) => Math.min(100, prev + result.presidentRatingBonus));
                            setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, ...(result.updatedNotification || {}), isHandled: true } : n));
                            setInboxModalOpen(false);
                            setActiveMenu(result.targetMenuId);
                            return;
                        } else if (actionType === 'ignore') {
                            const result = executeAbaikanDemo(tNotif);
                            setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, ...(result.updatedNotification || {}) } : n));
                            setInboxModalOpen(false);
                            return;
                        }
                    }

                    // Intersep jika ini tawaran transaksi dagang AI
                    if (
                        (tNotif.tradeType === 'jual' || tNotif.tradeType === 'beli') &&
                        isTradeEmbargoActive(countryDetail?.country || countryDetail?.nama_negara || '', tNotif.partnerName || '')
                    ) {
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.tradeEmbargoTitle',
                                'side_inbox.resultModals.tradeEmbargoMessage',
                                {
                                    country: tNotif.partnerName ||
                                        getDefaultInboxText('side_inbox.resultModals.unknownPartner'),
                                },
                            ),
                            type: 'error',
                            persistent: true,
                            // modal decoupled
                        });
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        return;
                    }

                    if (tNotif.tradeType === 'jual') {
                        // ✅ CHECK 1: Apakah negara terisolasi karena sistem ekonomi tertutup (skor sentralisasi >= 85)?
                        const userTradeAccess = calculateTradeAccess(
                            getAverageNationalization(countryDetail?.sector_nationalization),
                            String(countryDetail?.ideology || ''),
                            String(countryDetail?.religion || '')
                        );
                        if (userTradeAccess.status === 'diblokir' || !userTradeAccess.canSell) {
                            setInboxModalOpen(false);
                            setClosedTradeRejectionState({
                                isOpen: true,
                                partnerCountry: tNotif.partnerName || '',
                                centralizationScore: userTradeAccess.centralizationScore,
                                averageNationalization: userTradeAccess.averageNationalization,
                                ideologyModifier: userTradeAccess.ideologyModifier,
                                religionModifier: userTradeAccess.religionModifier,
                                reasons: userTradeAccess.reason,
                            });
                            return;
                        }

                        // ✅ CHECK 2: EKONOMI TERBUKA?
                        const { isAllowed, reason, ekonomiNegara } = canAcceptTradeDeal(countryDetail);
                        if (!isAllowed) {
                            setInboxModalOpen(false);
                            setTradeRejectionState({
                                isOpen: true,
                                partnerCountry: tNotif.partnerName || '',
                                tradeType: 'jual',
                                reason: reason as any,
                                ekonomiNegara,
                            });
                            return;
                        }

                        // AI Ingin Membeli Produk User (Jual): Tambah Kas, Kurangi Stok User
                        const myStock = Number(countryDetail?.[tNotif.productKey] || 0);
                        if (myStock < tNotif.quantity) {
                            setInboxModalOpen(false);
                            const productTranslationKey = `side_inbox.items.${tNotif.productKey}`;
                            const translatedProduct = t(productTranslationKey);
                            const product = translatedProduct === productTranslationKey
                                ? tNotif.productKey.replace(/_/g, ' ').replace(/\b\w/g, (character: string) => character.toUpperCase())
                                : translatedProduct;
                            setResultModal({
                                isOpen: true,
                                title: t('game.notification.exportFailedTitle'),
                                message: t('game.notification.exportFailedStock', {
                                    product,
                                    stock: myStock.toLocaleString(language, { maximumFractionDigits: 2 }),
                                    required: tNotif.quantity.toLocaleString(language, { maximumFractionDigits: 2 }),
                                }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        const budget = Number(countryDetail?.anggaran || 0);
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        if (tNotif.partnerName) {
                            setRelationModifier(playerCountryName, tNotif.partnerName, 5);
                        }
                        setCountryDetail((prev: any) => recordTrade({
                            ...prev,
                            anggaran: budget + tNotif.totalPrice,
                            [tNotif.productKey]: myStock - tNotif.quantity,
                            [`total_sold_${tNotif.productKey}`]: Number(prev?.[`total_sold_${tNotif.productKey}`] || 0) + tNotif.quantity
                        }, {
                            commodity: tNotif.productKey,
                            quantity: tNotif.quantity,
                            side: 'sell',
                            day: Math.floor(Date.UTC(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()) / 86_400_000),
                            hour: currentDate.getUTCHours(),
                            counterparty: tNotif.partnerName,
                        }));

                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.exportSuccessTitle',
                                'side_inbox.resultModals.exportSuccessMessage',
                                {
                                    quantity: tNotif.quantity,
                                    country: tNotif.partnerName,
                                    totalPrice: new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(tNotif.totalPrice),
                                },
                                {},
                                { product: `side_inbox.items.${tNotif.productKey}` },
                            ),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        return;
                    }

                    if (tNotif.tradeType === 'beli') {
                        // ✅ CHECK 1: Apakah negara terisolasi karena sistem ekonomi tertutup (skor sentralisasi >= 85 atau canBuy false)?
                        const userTradeAccess = calculateTradeAccess(
                            getAverageNationalization(countryDetail?.sector_nationalization),
                            String(countryDetail?.ideology || ''),
                            String(countryDetail?.religion || '')
                        );
                        if (userTradeAccess.status === 'diblokir' || !userTradeAccess.canBuy) {
                            setInboxModalOpen(false);
                            setClosedTradeRejectionState({
                                isOpen: true,
                                partnerCountry: tNotif.partnerName || '',
                                centralizationScore: userTradeAccess.centralizationScore,
                                averageNationalization: userTradeAccess.averageNationalization,
                                ideologyModifier: userTradeAccess.ideologyModifier,
                                religionModifier: userTradeAccess.religionModifier,
                                reasons: userTradeAccess.reason,
                            });
                            return;
                        }

                        // ✅ CHECK 2: EKONOMI TERBUKA?
                        const { isAllowed, reason, ekonomiNegara } = canAcceptTradeDeal(countryDetail);
                        if (!isAllowed) {
                            setInboxModalOpen(false);
                            setTradeRejectionState({
                                isOpen: true,
                                partnerCountry: tNotif.partnerName || '',
                                tradeType: 'beli',
                                reason: reason as any,
                                ekonomiNegara,
                            });
                            return;
                        }

                        // AI Menjual ke User (Beli): Kurangi Kas, Tambah Stok User
                        const budget = Number(countryDetail?.anggaran || 0);
                        if (budget < tNotif.totalPrice) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.notification.importFailedTitle'),
                                message: t('game.notification.importFailedBudget', {
                                    available: budget.toLocaleString(language, { maximumFractionDigits: 2 }),
                                    required: tNotif.totalPrice.toLocaleString(language, { maximumFractionDigits: 2 }),
                                }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        const myStock = Number(countryDetail?.[tNotif.productKey] || 0);
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        if (tNotif.partnerName) {
                            setRelationModifier(playerCountryName, tNotif.partnerName, 5);
                        }
                        setCountryDetail((prev: any) => recordTrade({
                            ...prev,
                            anggaran: budget - tNotif.totalPrice,
                            [tNotif.productKey]: myStock + tNotif.quantity,
                            [`total_bought_${tNotif.productKey}`]: Number(prev?.[`total_bought_${tNotif.productKey}`] || 0) + tNotif.quantity
                        }, {
                            commodity: tNotif.productKey,
                            quantity: tNotif.quantity,
                            side: 'buy',
                            day: Math.floor(Date.UTC(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate()) / 86_400_000),
                            hour: currentDate.getUTCHours(),
                            counterparty: tNotif.partnerName,
                        }));

                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.importSuccessTitle',
                                'side_inbox.resultModals.importSuccessMessage',
                                {
                                    quantity: tNotif.quantity,
                                    country: tNotif.partnerName,
                                    totalPrice: new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(tNotif.totalPrice),
                                },
                                {},
                                { product: `side_inbox.items.${tNotif.productKey}` },
                            ),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_kedutaan_besar') {
                        const partner = tNotif.partnerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        if (partner) {
                            setRelationModifier(playerCountryName, partner, 5);
                        }
                        // Buka Detail Negara mitra dan otomatis munculkan modal konfirmasi bangun kedutaan
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        setInboxModalOpen(false);
                        setAutoBuildEmbassyState(true);
                        setCountryDetailModalName(partner);
                        setCountryDetailModalOpen(true);
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_hubungan_dagang') {
                        const partner = tNotif.partnerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);

                        // ✅ CHECK: Apakah negara menganut sistem tertutup (skor sentralisasi >= 85)?
                        const userTradeAccess = calculateTradeAccess(
                            getAverageNationalization(countryDetail?.sector_nationalization),
                            String(countryDetail?.ideology || ''),
                            String(countryDetail?.religion || '')
                        );
                        if (userTradeAccess.status === 'diblokir') {
                            setInboxModalOpen(false);
                            setClosedTradeRejectionState({
                                isOpen: true,
                                partnerCountry: partner || '',
                                centralizationScore: userTradeAccess.centralizationScore,
                                averageNationalization: userTradeAccess.averageNationalization,
                                ideologyModifier: userTradeAccess.ideologyModifier,
                                religionModifier: userTradeAccess.religionModifier,
                                reasons: userTradeAccess.reason,
                            });
                            return;
                        }

                        if (isTradeEmbargoActive(playerCountryName, partner)) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.diplomaticRatification.tradeEmbargoTitle'),
                                message: t('game.diplomaticRatification.tradeEmbargoMessage', { partner: getLocalizedCountryName(partner) }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }
                        const playerEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
                        const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
                        const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];

                        const hasEmbassy = playerHasEmbassyOrTradePartners(partner, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
                        if (!hasEmbassy) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.diplomaticRatification.tradeMissingEmbassyTitle'),
                                message: t('game.diplomaticRatification.tradeMissingEmbassyMessage', { partner: getLocalizedCountryName(partner) }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        if (partner) {
                            setRelationModifier(playerCountryName, partner, 5);
                        }
                        setCountryDetail((prev: any) => ({
                            ...prev,
                            addedTradePartners: Array.from(new Set([...(prev?.addedTradePartners || []), partner]))
                        }));
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'accepted' } : n));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            title: t('game.diplomaticRatification.tradeSuccessTitle'),
                            message: t('game.diplomaticRatification.tradeSuccessMessage', { partner: getLocalizedCountryName(partner) }),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_pakta_non_agresi') {
                        const partner = tNotif.partnerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        const playerEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
                        const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
                        const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];

                        const hasEmbassy = playerHasEmbassyOrTradePartners(partner, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
                        if (!hasEmbassy) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.diplomaticRatification.pactMissingEmbassyTitle'),
                                message: t('game.diplomaticRatification.pactMissingEmbassyMessage', { partner: getLocalizedCountryName(partner) }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        if (partner) {
                            setRelationModifier(playerCountryName, partner, 5);
                        }
                        setCountryDetail((prev: Record<string, unknown> | null) => {
                            const history = Array.isArray(prev?.nonAggressionPactHistory)
                                ? prev.nonAggressionPactHistory as NonAggressionPactPeriod[]
                                : [];
                            const country = String(prev?.country || prev?.nama_negara || prev?.name || playerCountryName);
                            const pacts = Array.isArray(prev?.nonAggressionPacts)
                                ? prev.nonAggressionPacts.filter((activePartner): activePartner is string => typeof activePartner === 'string')
                                : [];
                            const hasActiveHistory = history.some(period =>
                                String(period.country || '').toLowerCase().trim() === String(country).toLowerCase().trim() &&
                                String(period.partner || '').toLowerCase().trim() === partner.toLowerCase().trim() &&
                                !period.endDate
                            );
                            return {
                                ...(prev || {}),
                                nonAggressionPacts: Array.from(new Set([...pacts, partner])),
                                nonAggressionPactHistory: hasActiveHistory
                                    ? history
                                    : [...history, { country, partner, startDate: simulationDateString }],
                            };
                        });
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'accepted' } : n));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            title: t('game.diplomaticRatification.pactSuccessTitle'),
                            message: t('game.diplomaticRatification.pactSuccessMessage', { partner: getLocalizedCountryName(partner) }),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_aliansi_pertahanan') {
                        const partner = tNotif.partnerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        const playerEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
                        const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
                        const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];

                        const hasEmbassy = playerHasEmbassyOrTradePartners(partner, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
                        if (!hasEmbassy) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.diplomaticRatification.allianceMissingEmbassyTitle'),
                                message: t('game.diplomaticRatification.allianceMissingEmbassyMessage', { partner: getLocalizedCountryName(partner) }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        if (partner) {
                            setRelationModifier(playerCountryName, partner, 5);
                        }
                        setCountryDetail((prev: any) => ({
                            ...prev,
                            defenseAlliances: Array.from(new Set([...(prev?.defenseAlliances || []), partner]))
                        }));
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'accepted' } : n));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            title: t('game.diplomaticRatification.allianceSuccessTitle'),
                            message: t('game.diplomaticRatification.allianceSuccessMessage', { partner: getLocalizedCountryName(partner) }),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_kontrak_penelitian') {
                        const partner = tNotif.partnerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);
                        const playerEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
                        const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
                        const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];

                        const hasEmbassy = playerHasEmbassyOrTradePartners(partner, playerCountryName, playerEmbassies, removedEmbassies, removedTradePartners);
                        if (!hasEmbassy) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.diplomaticRatification.researchMissingEmbassyTitle'),
                                message: t('game.diplomaticRatification.researchMissingEmbassyMessage', { partner: getLocalizedCountryName(partner) }),
                                type: 'error',
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        if (partner) {
                            setRelationModifier(playerCountryName, partner, 5);
                        }
                        setCountryDetail((prev: any) => ({
                            ...prev,
                            researchContracts: Array.from(new Set([...(prev?.researchContracts || []), partner]))
                        }));
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'accepted' } : n));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            title: t('game.diplomaticRatification.researchSuccessTitle'),
                            message: t('game.diplomaticRatification.researchSuccessMessage', { partner: getLocalizedCountryName(partner) }),
                            type: 'success',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'hubungan_panas') {
                        const partner = tNotif.partnerCountry;
                        setInboxModalOpen(false);
                        setCountryDetailModalName(partner);
                        setCountryDetailModalOpen(true);
                        return;
                    }

                    if (tNotif.tradeType === 'usulan_resolusi_pbb' || tNotif.tradeType === 'usulan_keamanan_pbb') {
                        setInboxModalOpen(false);
                        setActiveMenu("Menu:PBB");
                        return;
                    }

                    if (
                        tNotif.tradeType === 'program_nuklir_dimulai' ||
                        tNotif.tradeType === 'program_nuklir_selesai' ||
                        tNotif.tradeType === 'ujicoba_nuklir'
                    ) {
                        setInboxModalOpen(false);
                        setActiveMenu("Pertahanan");
                        return;
                    }

                    // ── LOGIKA KHUSUS PEMBERONTAKAN ──
                    if (tNotif.tradeType === 'pemberontakan') {
                        // Ambil biaya dari notifikasi (gambar menunjukkan 25000 NEO)
                        const cost = Number(tNotif.responseCost ?? tNotif.bantuanCost ?? 25000);
                        const budget = Number(countryDetail?.anggaran || 0);

                        // Cek apakah anggaran cukup
                        if (budget < cost) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: t('game.notification.sendTroopsFailedTitle'),
                                message: t('game.notification.sendTroopsFailedBudget', {
                                    available: budget.toLocaleString('id-ID'),
                                    required: cost.toLocaleString('id-ID'),
                                }),
                                type: 'error',
                                persistent: true,
                            });
                            return;
                        }

                        // 1. Potong anggaran negara
                        setCountryDetail((prev: any) => ({
                            ...prev,
                            anggaran: budget - cost,
                        }));

                        // 2. Naikkan Peringkat Presiden +2 Poin
                        setPresidentRating((prev: number) => Math.min(100, prev + 2));

                        // 3. Tandai notifikasi sebagai selesai ditangani
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'handled' } : n));

                        // 4. Tampilkan Modal Sukses
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.rebellionSuppressedTitle',
                                'side_inbox.resultModals.rebellionSuppressedMessage',
                                { cost: new Intl.NumberFormat(language).format(cost) },
                            ),
                            type: 'success',
                            persistent: true,
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'spionase' || tNotif.tradeType === 'sabotase') {
                        if (
                            typeof tNotif.targetCountry === 'string' &&
                            !areSameWarCountry(tNotif.targetCountry, getPlayerCountryIdentity(countryDetail))
                        ) {
                            console.error('[CovertEffects] Notification belongs to a different player country.', {
                                notificationId: notif.id,
                                notificationTarget: tNotif.targetCountry,
                                currentCountry: getPlayerCountryIdentity(countryDetail),
                            });
                            return;
                        }
                        const cost = Number(tNotif.costEM);
                        const budget = Number(countryDetail?.anggaran || 0);
                        if (!Number.isFinite(cost) || cost < 0) {
                            console.error('[CovertEffects] Invalid operation response cost.', {
                                notificationId: notif.id,
                                cost: tNotif.costEM,
                            });
                            return;
                        }
                        if (budget < cost) {
                            const warningId = `notif-covert-insufficient-funds-${encodeURIComponent(notif.id)}`;
                            const warningMessageParams = {
                                notificationTitle: getInboxNotificationTitle(tNotif, t),
                                cost: new Intl.NumberFormat(language).format(cost),
                                budget: new Intl.NumberFormat(language).format(budget),
                            };
                            const warning: NotificationMessage = {
                                id: warningId,
                                title: getDefaultInboxText('side_inbox.resultModals.covertInsufficientFundsTitle'),
                                titleKey: 'side_inbox.resultModals.covertInsufficientFundsTitle',
                                sender: getDefaultInboxText('side_inbox.resultModals.covertInsufficientFundsSender'),
                                senderKey: 'side_inbox.resultModals.covertInsufficientFundsSender',
                                message: getDefaultInboxText('side_inbox.resultModals.covertInsufficientFundsMessage', warningMessageParams),
                                messageKey: 'side_inbox.resultModals.covertInsufficientFundsMessage',
                                messageParams: warningMessageParams,
                                timestamp: simulationDateString,
                                type: 'kesejahteraan',
                                value: 0,
                                isRead: false,
                                priority: 'critical',
                            };
                            setNotifications(previous => previous.some(item => item.id === warningId)
                                ? previous
                                : [warning, ...previous]);
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                ...translatedResultModalContent(
                                    'side_inbox.resultModals.covertInsufficientFundsResultTitle',
                                    'side_inbox.resultModals.covertInsufficientFundsResultMessage',
                                    {
                                        cost: new Intl.NumberFormat(language).format(cost),
                                        budget: new Intl.NumberFormat(language).format(budget),
                                    },
                                ),
                                type: 'error',
                                persistent: true,
                            });
                            return;
                        }
                        if (!claimCovertNotification(notif.id)) return;
                        setCountryDetail((previous: Record<string, unknown> | null) => {
                            if (!previous) return previous;
                            const existingIds = Array.isArray(previous.processed_covert_notification_ids)
                                ? previous.processed_covert_notification_ids.filter((id: unknown): id is string => typeof id === 'string')
                                : [];
                            if (existingIds.includes(notif.id)) return previous;
                            return {
                                ...previous,
                                anggaran: Math.max(0, Number(previous.anggaran || 0) - cost),
                                processed_covert_notification_ids: [...new Set([...existingIds, notif.id])],
                            };
                        });
                        setNotifications(prev => prev.map(n => n.id === notif.id
                            ? { ...n, isHandled: true, status: 'handled' }
                            : n));
                        setInboxModalOpen(false);
                        const wasEspionage = tNotif.tradeType === 'spionase';
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                wasEspionage
                                    ? 'side_inbox.resultModals.covertSpyHandledTitle'
                                    : 'side_inbox.resultModals.covertSabotageHandledTitle',
                                wasEspionage
                                    ? 'side_inbox.resultModals.covertSpyHandledMessage'
                                    : 'side_inbox.resultModals.covertSabotageHandledMessage',
                                { cost: new Intl.NumberFormat(language).format(cost) },
                            ),
                            type: 'success',
                            persistent: true,
                        });
                        return;
                    }

                    // ── LOGIKA PERMINTAAN BANTUAN SEKUTU (TERIMA) ──
                    if (tNotif.tradeType === 'bantuan_sekutu') {
                        const allyCountry = tNotif.allyCountry;
                        const attackerCountry = tNotif.attackerCountry;
                        const playerCountryName = getPlayerCountryIdentity(countryDetail);

                        // Tandai notifikasi diterima
                        setNotifications(prev => prev.map(n => n.id === notif.id
                            ? { ...n, isHandled: true, status: 'accepted' }
                            : n));

                        // Dampak diplomatik terhadap agresor
                        if (attackerCountry) {
                            setRelationModifier(
                                playerCountryName,
                                attackerCountry,
                                BANTUAN_SEKUTU_CONFIG.relationPenaltyWithAttackerOnAccept
                            );
                        }

                        // Simpan konteks bantuan militer sekutu agar modal pengerahan pasukan langsung diarahkan ke agresor dengan judul 'Konfirmasi Bantuan Militer'
                        setMilitaryAidContext({
                            allyCountry,
                            attackerCountry,
                            allyIso: tNotif.allyIso,
                            attackerIso: tNotif.attackerIso,
                        });

                        setInboxModalOpen(false);

                        // Buka alur pengerahan pasukan resmi (Serang Negara terhadap agresor dalam mode bantuan militer)
                        setActiveMenu('Menu:SerangNegara');
                        return;
                    }

                    // ── LOGIKA NOTIFIKASI PERTAHANAN LAINNYA (Diserang, ICBM) ──
                    if (tNotif.tradeType === 'diserang' || tNotif.tradeType === 'icbm') {
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true } : n));

                        if (tNotif.tradeType === 'diserang' && typeof window !== 'undefined') {
                            const attackerCountry = tNotif.enemyCountry || tNotif.partnerCountry;
                            const targetCountry = countryDetail?.country ||
                                countryDetail?.nama_negara ||
                                countryDetail?.name_id ||
                                countryDetail?.name_en ||
                                selectedCountry?.country;

                            if (typeof attackerCountry !== 'string' || !attackerCountry.trim() ||
                                typeof targetCountry !== 'string' || !targetCountry.trim()) {
                                console.error('[WarAnimation] Attack notification has no valid country names', {
                                    attackerCountry, targetCountry, notification: tNotif,
                                });
                                return;
                            }

                            window.dispatchEvent(new CustomEvent('start_war_animation', {
                                detail: {
                                    attacker: attackerCountry,
                                    target: targetCountry,
                                    targetCountryDetail: countryDetail,
                                }
                            }));
                        }

                        setInboxModalOpen(false);
                        const wasAttacked = tNotif.tradeType === 'diserang';
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                wasAttacked
                                    ? 'side_inbox.resultModals.defenseAttackHandledTitle'
                                    : 'side_inbox.resultModals.defenseOperationHandledTitle',
                                'side_inbox.resultModals.defenseHandledMessage',
                                { notificationTitle: getInboxNotificationTitle(tNotif, t) },
                            ),
                            type: 'success',
                            persistent: true,
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'keamanan' || tNotif.tradeType === 'bencana_alam' || tNotif.tradeType === 'wabah_penyakit') {
                        const isPoliceIncident = tNotif.tradeType === 'keamanan' ||
                            (tNotif.tradeType === 'bencana_alam' && tNotif.eventType === 'police');
                        let cost = Number((isPoliceIncident ? tNotif.responseCost : undefined) ?? tNotif.bantuanCost ?? 0);

                        // Format medical cost for wabah_penyakit (remove last 3 digits)
                        if (tNotif.tradeType === 'wabah_penyakit') {
                            cost = Math.floor(cost / 1000);
                        }

                        const budget = Number(countryDetail?.anggaran || 0);
                        if (budget < cost) {
                            setInboxModalOpen(false);
                            setResultModal({
                                isOpen: true,
                                title: isPoliceIncident ? t('game.notification.policeOperationFailedTitle') : t('game.notification.sendAidFailedTitle'),
                                message: t('game.notification.actionBudgetInsufficient', {
                                    action: isPoliceIncident ? t('game.notification.actionPolice') : t('game.notification.actionAid'),
                                    available: budget.toLocaleString('id-ID', { maximumFractionDigits: 2 }),
                                    required: cost.toLocaleString('id-ID', { maximumFractionDigits: 2 }),
                                }),
                                type: 'error',
                                compact: !isPoliceIncident,
                                persistent: true,
                                // modal decoupled
                            });
                            return;
                        }

                        const currentPresidentRating = Number(presidentRating ?? countryDetail?.presidentRating ?? 50);
                        const isDisasterOrOutbreak = tNotif.tradeType === 'bencana_alam' || tNotif.tradeType === 'wabah_penyakit';
                        const nextPresidentRating = isDisasterOrOutbreak
                            ? Math.min(100, currentPresidentRating + 5)
                            : isPoliceIncident
                                ? Math.min(100, currentPresidentRating + 2)
                                : currentPresidentRating;

                        if (isDisasterOrOutbreak || isPoliceIncident) {
                            setPresidentRating(nextPresidentRating);
                        }

                        // Restore populasi yang hilang dari outbreak
                        let populationToRestore = 0;
                        if (tNotif.tradeType === 'wabah_penyakit') {
                            // Cari outbreak yang ditangani
                            const activeOutbreak = Array.isArray(countryDetail?.active_outbreaks)
                                ? countryDetail.active_outbreaks.find((o: any) => o.id === notif.id)
                                : null;

                            if (activeOutbreak) {
                                // Restore semua korban yang hilang karena bantuan medis diberikan
                                populationToRestore = activeOutbreak.perkiraanKematian || 0;
                            }
                        }

                        setCountryDetail((prev: any) => {
                            const isPandemicOutbreak = tNotif.tradeType === 'wabah_penyakit' &&
                                (String(tNotif.category || '').toLowerCase().includes('pandemi') ||
                                 String(tNotif.outbreakType || '').toLowerCase().includes('pandemi'));
                            const isEpidemicOutbreak = tNotif.tradeType === 'wabah_penyakit' && !isPandemicOutbreak;
                            const isNaturalDisaster = tNotif.tradeType === 'bencana_alam' && !isPoliceIncident;

                            let updatedPrev = {
                                ...prev,
                                anggaran: budget - cost,
                                presidentRating: nextPresidentRating,
                                tingkat_keamanan: isPoliceIncident
                                    ? Math.min(100, Number(prev?.tingkat_keamanan || 0) + 2)
                                    : prev?.tingkat_keamanan,
                                kepuasan_masyarakat: Math.min(100, Number(prev?.kepuasan_masyarakat || 50) + (isPoliceIncident ? 1 : 2)),
                                indeks_kesejahteraan: Math.min(100, Number(prev?.indeks_kesejahteraan || 50) + (isPoliceIncident ? 1 : 2)),
                                active_outbreaks: Array.isArray(prev?.active_outbreaks)
                                    ? prev.active_outbreaks.map((o: any) => o.id === notif.id ? { ...o, isHandled: true } : o)
                                    : prev?.active_outbreaks,
                                active_disaster_effects: Array.isArray(prev?.active_disaster_effects)
                                    ? prev.active_disaster_effects.map((d: any) => d.id === notif.id ? { ...d, isHandled: true } : d)
                                    : prev?.active_disaster_effects,
                                disasterResolvedCount: isNaturalDisaster
                                    ? Number(prev?.disasterResolvedCount || 0) + 1
                                    : Number(prev?.disasterResolvedCount || 0),
                                pandemicHandledCount: isPandemicOutbreak
                                    ? Number(prev?.pandemicHandledCount || 0) + 1
                                    : Number(prev?.pandemicHandledCount || 0),
                                epidemicHandledCount: isEpidemicOutbreak
                                    ? Number(prev?.epidemicHandledCount || 0) + 1
                                    : Number(prev?.epidemicHandledCount || 0),
                            };

                            // Restore populasi - tambahkan kembali semua perkiraanKematian
                            if (populationToRestore > 0 && tNotif.tradeType === 'wabah_penyakit') {
                                updatedPrev.jumlah_penduduk = Number(prev?.jumlah_penduduk || 0) + populationToRestore;
                            }

                            return updatedPrev;
                        });

                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true } : n));
                        setInboxModalOpen(false);
                        const localizedCost = cost.toLocaleString(language, { maximumFractionDigits: 2 });
                        const populationSaved = populationToRestore > 0
                            ? t('side_inbox.disaster.populationSaved', {
                                count: populationToRestore.toLocaleString(language),
                            })
                            : '';
                        setResultModal({
                            isOpen: true,
                            title: t(isPoliceIncident
                                ? 'side_inbox.disaster.policeOperationSuccessTitle'
                                : 'side_inbox.disaster.emergencyAidSuccessTitle'),
                            message: isPoliceIncident
                                ? t('side_inbox.disaster.policeOperationSuccessMessage', { cost: localizedCost })
                                : t('side_inbox.disaster.emergencyAidSuccessMessage', {
                                    cost: localizedCost,
                                    populationText: populationSaved,
                                }),
                            type: 'success',
                            compact: !isPoliceIncident,
                            persistent: true,
                            hideLosses: true,
                            // modal decoupled
                        });
                        return;
                    }

                    // Handle notification action click (secondary/informational actions)
                    if (notif.type === 'kepuasan') {
                        setActiveMenu("Sosial & Budaya");
                    } else if (notif.type === 'peringkat') {
                        setActiveMenu("Sosial & Budaya"); // Pidato kenegaraan / program bantuan
                    } else if (notif.type === 'kesejahteraan') {
                        setKesejahteraanDeepLink(true);
                        setActiveMenu("Dashboard:Populasi:Overview");
                    }
                    setInboxModalOpen(false);
                }}
                onRedirectClick={(notif) => {
                    const tNotif = notif as any;
                    const playerCountryName = getPlayerCountryIdentity(countryDetail);
                    const offerPartner = tNotif.partnerCountry || tNotif.partnerName;

                    // ── LOGIKA PENOLAKAN PERMINTAAN BANTUAN SEKUTU (TOLAK) ──
                    if (tNotif.tradeType === 'bantuan_sekutu') {
                        if (tNotif.isHandled) {
                            return;
                        }
                        const allyCountry = tNotif.allyCountry;
                        if (allyCountry) {
                            setRelationModifier(
                                playerCountryName,
                                allyCountry,
                                BANTUAN_SEKUTU_CONFIG.relationPenaltyReject
                            );
                        }
                        setNotifications(prev => prev.map(n => n.id === notif.id
                            ? { ...n, isHandled: true, status: 'rejected' }
                            : n));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.allyHelpRejectedTitle',
                                'side_inbox.resultModals.allyHelpRejectedMessage',
                                {
                                    country: allyCountry || getDefaultInboxText('side_inbox.resultModals.unknownPartner'),
                                    penalty: Math.abs(BANTUAN_SEKUTU_CONFIG.relationPenaltyReject),
                                },
                            ),
                            type: 'info',
                            persistent: true,
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'penawaran_pakta_non_agresi' || tNotif.tradeType === 'penawaran_aliansi_pertahanan' || tNotif.tradeType === 'penawaran_kontrak_penelitian') {
                        if (tNotif.isHandled) {
                            setInboxModalOpen(false);
                            setCountryDetailModalName(tNotif.partnerCountry);
                            setCountryDetailModalOpen(true);
                            return;
                        }
                        if (offerPartner) {
                            setRelationModifier(playerCountryName, offerPartner, -2);
                        }
                        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, isHandled: true, status: 'rejected' } : n));
                        return;
                    }

                    const internationalOfferTypes = ['jual', 'beli', 'penawaran_kedutaan_besar', 'penawaran_hubungan_dagang'];
                    if (internationalOfferTypes.includes(tNotif.tradeType)) {
                        if (offerPartner) {
                            setRelationModifier(playerCountryName, offerPartner, -2);
                        }
                        if (
                            tNotif.tradeType === 'penawaran_kedutaan_besar' &&
                            typeof offerPartner === 'string'
                        ) {
                            const normalizedPlayerCountry = playerCountryName.trim().toLowerCase();
                            const rejectionMonth = simulationDateString.slice(0, 7);
                            setCountryDetail((previous: Record<string, unknown> | null) => {
                                if (!previous) return previous;
                                const previousState = diplomaticOfferStateRef.current?.playerCountry === normalizedPlayerCountry
                                    ? diplomaticOfferStateRef.current.state
                                    : normalizeDiplomaticOfferState(previous.diplomaticOfferState);
                                const nextState = recordEmbassyOfferRejection(
                                    previousState,
                                    offerPartner,
                                    rejectionMonth
                                );
                                diplomaticOfferStateRef.current = {
                                    playerCountry: normalizedPlayerCountry,
                                    state: nextState,
                                };
                                return { ...previous, diplomaticOfferState: nextState };
                            });
                        }
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        setInboxModalOpen(false);
                        return;
                    }

                    if (tNotif.tradeType === 'bencana_alam' || tNotif.tradeType === 'wabah_penyakit') {
                        // Tolak / Abaikan Bencana atau Wabah: Turunkan peringkat presiden 4 poin
                        const currentP = Number(countryDetail?.presidentRating ?? 50);
                        const nextP = Math.max(0, currentP - 4);
                        setPresidentRating(nextP);
                        setCountryDetail((prev: any) => ({
                            ...prev,
                            presidentRating: nextP,
                            active_outbreaks: Array.isArray(prev?.active_outbreaks)
                                ? prev.active_outbreaks.map((o: any) => o.id === notif.id ? { ...o, isRejected: true } : o)
                                : prev?.active_outbreaks,
                            active_disaster_effects: Array.isArray(prev?.active_disaster_effects)
                                ? prev.active_disaster_effects.map((d: any) => d.id === notif.id ? { ...d, isRejected: true } : d)
                                : prev?.active_disaster_effects,
                        }));
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        setInboxModalOpen(false);
                        setResultModal({
                            isOpen: true,
                            ...translatedResultModalContent(
                                'side_inbox.resultModals.disasterAidRejectedTitle',
                                'side_inbox.resultModals.disasterAidRejectedMessage',
                                { notificationTitle: getInboxNotificationTitle(tNotif, t) },
                            ),
                            type: 'error',
                            persistent: true,
                            // modal decoupled
                        });
                        return;
                    }

                    if (tNotif.tradeType === 'spionase' || tNotif.tradeType === 'sabotase') {
                        applyIgnoredCovertNotification(notif, 'ignored');
                        return;
                    }

                    const otherSpecialNotifTypes = ['keamanan', 'diserang', 'pemberontakan', 'icbm'];
                    if (otherSpecialNotifTypes.includes(tNotif.tradeType)) {
                        // Tolak / Abaikan Notifikasi: Hapus notifikasi dari feed
                        setNotifications(prev => prev.filter(n => n.id !== notif.id));
                        setInboxModalOpen(false);
                        return;
                    }

                    const redirectMenu = getInboxNotificationRedirectMenu(tNotif);
                    if (redirectMenu === 'Dashboard:Populasi:Overview') {
                        setKesejahteraanInitialTab("naikkan");
                        setKesejahteraanDeepLink(true);
                    }
                    if (redirectMenu) setActiveMenu(redirectMenu);
                    setInboxModalOpen(false);
                }}
            />

            {/* Top Right Icons - Gift and News */}
            {!isWarAnalysisActive && <TopRightGiftIcon
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    setGiftModalOpen(true);
                    setInboxModalOpen(false);
                    setNewsModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
                isOpen={giftModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onClose={() => setGiftModalOpen(false)}
                canClaimReward={Boolean(countryDetail)}
                onClaimReward={(resourceKey, amount) => {
                    setCountryDetail((previous: Record<string, unknown> | null) => previous
                        ? {
                            ...previous,
                            [`inventory_${resourceKey}`]:
                                (Number(previous[`inventory_${resourceKey}`]) || 0) + amount,
                        }
                        : previous
                    );
                }}
            />}
            {!isWarAnalysisActive && <TopRightNewsIcon
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    setNewsModalOpen(true);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
                isOpen={newsModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onClose={() => setNewsModalOpen(false)}
                newsList={newsList}
                onClearNews={() => {
                    setNewsList([]);
                    clearPendingAiNews();
                    clearStoredAiNews();
                }}
                onOpenAiConstruction={(news: AiNewsItem) => {
                    const targetCountry = news.countryName;
                    if (!targetCountry) return;
                    const buildingKey = news.buildingKey;
                    const targetTab = news.targetTab || news.indicatorKey;
                    setAiConstructionNavigation({ countryName: targetCountry, buildingKey, targetTab });
                    setCountryDetailModalName(targetCountry);
                    setCountryDetailModalOpen(true);
                    setNewsModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
                onOpenNewsCountry={(countryName) => {
                    setAiConstructionNavigation(null);
                    setCountryDetailModalName(countryName);
                    setCountryDetailModalOpen(true);
                    setNewsModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
            />}
            {!isWarAnalysisActive && <BottomLeftPenelitianIcon
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    setPenelitianModalOpen(true);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setActiveMenu("");
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('reset_penelitian_selection'));
                    }
                }}
                isOpen={penelitianModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onResearchPageChange={setResearchMainPageOpen}
                onClose={() => setPenelitianModalOpen(false)}
                countryDetail={countryDetail}
                setCountryDetail={setCountryDetail}
                currentDate={currentDate}
            />}
            {!isWarAnalysisActive && <BottomLeftMissionIcon
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    setMissionModalOpen(true);
                    setPenelitianModalOpen(false);
                    setShopModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setActiveMenu("");
                }}
                isOpen={missionModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onClose={() => setMissionModalOpen(false)}
                countryDetail={countryDetail}
                setCountryDetail={setCountryDetail}
                currentDate={currentDate}
                onStartMission={(destination: MissionNavigationTarget) => {
                    closeTrackingMenu();
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setInboxModalOpen(false);
                    setNewsModalOpen(false);
                    setPenelitianModalOpen(false);

                    if (destination.menuId === 'Menu:Penelitian') {
                        setActiveMenu("");
                        setPenelitianModalOpen(true);
                        window.dispatchEvent(new CustomEvent('reset_penelitian_selection'));
                        return;
                    }

                    if (destination.menuId === 'Menu:Hadiah') {
                        setActiveMenu("");
                        setGiftModalOpen(true);
                        return;
                    }

                    if (destination.productionDeepLink) {
                        setProductionDeepLink(destination.productionDeepLink);
                    }

                    if (destination.tempatUmumTab) {
                        setTempatUmumDeepLink(destination.tempatUmumTab);
                    }

                    if (destination.openWelfareActions) {
                        setKesejahteraanDeepLink(true);
                        setKesejahteraanInitialTab("naikkan");
                    }

                    setActiveMenu(destination.menuId);
                }}
            /> }
            <LoadGameOfferModal
                offer={loadGameOffer}
                onClose={() => setLoadGameOffer(null)}
            />
            {!isWarAnalysisActive && <BottomLeftShopIcon
                onClick={() => {
                    setCountryDetailModalOpen(false);
                    closeTrackingMenu();
                    setShopInitialTab("neo");
                    setShopModalOpen(true);
                    setMissionModalOpen(false);
                    setPenelitianModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setActiveMenu("");
                }}
                isOpen={shopModalOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onClose={() => setShopModalOpen(false)}
                playerDiamonds={playerDiamonds}
                countryDetail={countryDetail}
                initialTab={shopInitialTab}
            />}

                </>
            )}


            {activeWarAnimation && (() => {
                const userCountryName =
                    countryDetail?.country ||
                    countryDetail?.nama_negara ||
                    countryDetail?.name_id ||
                    countryDetail?.name_en ||
                    countryDetail?.nama ||
                    selectedCountry?.country ||
                    '';
                const userCountryIso = selectedCountry?.iso || countryDetail?.iso;
                const isUserAttacker = activeWarAnimation.isPlayerAttacker === true ||
                    sameCountrySlug(
                        activeWarAnimation.attackerCountryDetail?.country_slug,
                        countryDetail?.country_slug,
                    ) ||
                    areSameWarCountry(
                        activeWarAnimation.attacker,
                        userCountryName,
                        activeWarAnimation.attackerCountryDetail?.iso,
                        userCountryIso
                    );
                const isUserDefender = activeWarAnimation.isUserDefender === true ||
                    sameCountrySlug(
                        activeWarAnimation.targetCountryDetail?.country_slug,
                        countryDetail?.country_slug,
                    ) ||
                    areSameWarCountry(
                        activeWarAnimation.target,
                        userCountryName,
                        activeWarAnimation.targetCountryDetail?.iso,
                        userCountryIso
                    );

                return (
                    <WarMap
                        isOpen={!!activeWarAnimation}
                        currentDate={currentDate}
                        attacker={warMapAttacker ?? {}}
                        target={warMapTarget ?? {}}
                        attackerPower={activeWarAnimation.attackerPower ?? 0}
                        targetPower={activeWarAnimation.targetPower ?? 0}
                        deployedUnitsConfig={activeWarAnimation.deployedUnitsConfig}
                        isUserDefender={isUserDefender}
                        isNpcWar={activeWarAnimation.isNpcWar === true}
                        isMilitaryAid={activeWarAnimation.isMilitaryAid === true}
                        isPeacekeeperDeploy={activeWarAnimation.isPeacekeeperDeploy === true}
                        travelStartedAtDayPosition={activeWarAnimation.travelStartedAtDayPosition}
                        primaryWar={activeWarAnimation.primaryWar}
                        requestedInvasion={activeWarAnimation.requestedInvasion === true}
                        isPbbCoalition={activeWarAnimation.isPbbCoalition === true}
                        shouldShowBattleAnalysis={activeWarAnimation.shouldShowBattleAnalysis === true}
                        isPlayerCoalitionAttacker={activeWarAnimation.isPlayerCoalitionAttacker === true}
                        isExternalModalOpen={countryDetailModalOpen || playerDetailModalOpen}
                        onAnalysisVisibilityChange={handleWarAnalysisVisibilityChange}
                        onBattlePhaseChange={handleWarBattlePhaseChange}
                        onAttackerForcesModalVisibilityChange={setIsAttackerForcesModalOpen}
                        onAutoResolve={outcome => {
                            if (
                                activeWarAnimation.isPbbCoalition !== true &&
                                !isUserAttacker
                            ) {
                                applyNpcWarLosses(
                                    activeWarAnimation.attackerCountryDetail,
                                    outcome.attackerLossRatio,
                                );
                            }
                            if (!isUserDefender) {
                                applyNpcWarLosses(
                                    activeWarAnimation.targetCountryDetail,
                                    outcome.targetLossRatio,
                                );
                            }
                            const lateAid = activeWarAnimation.lateMilitaryAid;
                            if (lateAid) {
                                if (
                                    lateAid.troopsCommitted === true &&
                                    lateAid.committedArmySnapshot &&
                                    lateAid.committedArmyDetail
                                ) {
                                    setCountryDetail((previous: Record<string, unknown> | null) =>
                                        restoreCommittedArmyDeployment(
                                            previous,
                                            lateAid.committedArmySnapshot,
                                            lateAid.committedArmyDetail,
                                        )
                                    );
                                } else {
                                    console.error('[WarAnimation] Late military aid could not restore committed troops.', {
                                        supportCountry: lateAid.supportCountry,
                                        allyCountry: lateAid.allyCountry,
                                    });
                                }
                                const allyCountry = String(lateAid.allyCountry || '').trim();
                                const titleKey = 'side_inbox.dynamicNotifications.militaryAidLate.title';
                                const senderKey = 'side_inbox.dynamicNotifications.militaryAidLate.sender';
                                setNotifications(previous => [{
                                    id: `military-aid-late-${Date.now()}`,
                                    title: getDefaultInboxText(titleKey),
                                    titleKey,
                                    sender: getDefaultInboxText(senderKey),
                                    senderKey,
                                    ...createInboxNotificationText(
                                        'side_inbox.dynamicNotifications.militaryAidLate.message',
                                        { allyCountry },
                                        allyCountry
                                            ? {}
                                            : { allyCountry: 'side_inbox.dynamicNotifications.militaryAidLate.unknownAlly' },
                                    ),
                                    timestamp: currentDate.toISOString().slice(0, 10),
                                    type: 'kepuasan',
                                    value: 0,
                                    isRead: false,
                                }, ...previous]);
                                setActiveWarAnimation((previous: any) => previous
                                    ? { ...previous, lateMilitaryAid: undefined }
                                    : previous);
                            }
                            const result = outcome.result;
                            const setWarResultModal = (modal: Parameters<typeof setResultModal>[0]) => {
                                if (activeWarAnimation.shouldShowBattleAnalysis === true) {
                                    setResultModal(modal);
                                }
                            };
                            if (result !== 'win') {
                                submitSanctionsForWar(activeWarAnimation, 'failed');
                                if (activeWarAnimation.requestedInvasion === true) {
                                    resolveAttackRequest({
                                        requestId: activeWarAnimation.requestedAttackRequestId,
                                        attackerCountry: activeWarAnimation.attacker,
                                        targetCountry: activeWarAnimation.target,
                                    }, 'failed');
                                    const resultMessageKey = 'game.mapEvents.failedAttack';
                                    const resultMessageParams = {
                                        attacker: activeWarAnimation.attacker,
                                        target: activeWarAnimation.target,
                                    };
                                    setNotifications(prev => [{
                                        id: `notif-req-inv-fail-${Date.now()}`,
                                        title: getDefaultInboxText('game.mapEvents.failedTitle'),
                                        titleKey: 'game.mapEvents.failedTitle',
                                        sender: getDefaultInboxText('game.mapEvents.commandSender', {
                                            attacker: activeWarAnimation.attacker,
                                        }),
                                        senderKey: 'game.mapEvents.commandSender',
                                        senderParams: { attacker: activeWarAnimation.attacker },
                                        message: getDefaultInboxText(resultMessageKey, resultMessageParams),
                                        messageKey: resultMessageKey,
                                        messageParams: resultMessageParams,
                                        timestamp: currentDate.toISOString().slice(0, 10),
                                        type: 'peringkat',
                                        value: 0,
                                        isRead: false
                                    }, ...prev]);
                                    setWarResultModal({
                                        isOpen: true,
                                        title: getDefaultInboxText('game.mapEvents.failedTitle'),
                                        titleKey: 'game.mapEvents.failedTitle',
                                        message: getDefaultInboxText(resultMessageKey, resultMessageParams),
                                        messageKey: resultMessageKey,
                                        messageParams: resultMessageParams,
                                        type: 'error',
                                        compact: true,
                                    });
                                } else if (activeWarAnimation.isNpcWar === true && activeWarAnimation.isPbbCoalition !== true) {
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('game.mapEvents.failedTitle'),
                                        message: t('game.mapEvents.failedAttack', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        }),
                                        type: 'error',
                                        compact: true,
                                    });
                                }
                                return;
                            }
                            const targetCity = resolveWarTargetCity(
                                activeWarAnimation.target,
                                activeWarAnimation.targetCityId,
                                activeWarAnimation.targetCityName
                            );
                            if (!targetCity) {
                                console.error('[CityAnnexation] AI victory has no mapped target city.', activeWarAnimation);
                                submitSanctionsForWar(activeWarAnimation, 'failed');
                                if (activeWarAnimation.requestedInvasion === true) {
                                    resolveAttackRequest({
                                        requestId: activeWarAnimation.requestedAttackRequestId,
                                        attackerCountry: activeWarAnimation.attacker,
                                        targetCountry: activeWarAnimation.target,
                                    }, 'failed');
                                }
                                if (activeWarAnimation.isNpcWar === true && activeWarAnimation.isPbbCoalition !== true) {
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('game.mapEvents.unappliedTitle'),
                                        message: t('game.mapEvents.unappliedAttack', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        }),
                                        type: 'error',
                                        compact: true,
                                    });
                                }
                                return;
                            }
                            const attackerIso = getIsoForCountryName(activeWarAnimation.attacker) || 'un';
                            const targetIso = getIsoForCountryName(activeWarAnimation.target) || 'un';
                            const currentDateStr = currentDate.toISOString().slice(0, 10);

                            // Jika perang ini adalah mandat dari user (Minta Serang Negara):
                            if (activeWarAnimation.requestedInvasion === true) {
                                // Otak AI: 60% peluang aneksasi, 40% peluang hanya menjarah SDA & kas
                                const decisionRoll = Math.random();
                                const isAnnexation = decisionRoll < 0.60;
                                submitSanctionsForWar(
                                    activeWarAnimation,
                                    isAnnexation ? 'aneksasi' : 'jarah'
                                );

                                if (isAnnexation) {
                                    // ANEKSASI (60%): Ubah kepemilikan kota sekaligus warna wilayah peta.
                                    const countryCollapsed = recordCityCapture(
                                        targetCity,
                                        activeWarAnimation.target,
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        getCountryColor(activeWarAnimation.attacker),
                                        activeWarAnimation.isPbbCoalition === true,
                                        false,
                                        activeWarAnimation.pbbLiberationCountry
                                    );
                                    if (
                                        countryCollapsed &&
                                        activeWarAnimation.isPbbCoalition !== true &&
                                        activeWarAnimation.attackerCountryDetail &&
                                        activeWarAnimation.targetCountryDetail
                                    ) {
                                        mergeNpcAnnexedForces(
                                            activeWarAnimation.attackerCountryDetail,
                                            activeWarAnimation.targetCountryDetail,
                                            outcome.targetLossRatio
                                        );
                                    }

                                    const { news } = generateAnnexationNews(
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        getCountryColor(activeWarAnimation.attacker),
                                        activeWarAnimation.target,
                                        targetIso,
                                        currentDateStr,
                                        targetCity.cityName
                                    );
                                    setNewsList(previous => [news, ...previous]);

                                    setNotifications(prev => [{
                                        id: `notif-req-inv-annex-${Date.now()}`,
                                        title: t('game.mapEvents.mandateAnnexNotificationTitle'),
                                        sender: t('game.mapEvents.commandSender', { attacker: activeWarAnimation.attacker }),
                                        message: t('game.mapEvents.fundedAnnexation', {
                                            attacker: activeWarAnimation.attacker,
                                            city: targetCity.cityName,
                                            target: activeWarAnimation.target,
                                        }),
                                        timestamp: currentDateStr,
                                        type: 'peringkat',
                                        value: 100,
                                        isRead: false
                                    }, ...prev]);
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('game.mapEvents.mandateAnnexTitle'),
                                        message: t('game.mapEvents.cityAnnexed', {
                                            attacker: activeWarAnimation.attacker,
                                            city: targetCity.cityName,
                                            target: activeWarAnimation.target,
                                        }),
                                        type: 'success',
                                        compact: true,
                                    });
                                } else {
                                    // JARAH SDA (40%): Menjarah SDA dan kas tanpa menganeksasi wilayah
                                    const lootedCash = applyNpcWarLoot(
                                        activeWarAnimation.attackerCountryDetail,
                                        activeWarAnimation.attacker,
                                        activeWarAnimation.targetCountryDetail,
                                        activeWarAnimation.target,
                                        Boolean(activeWarAnimation.isPlayerAttacker),
                                        (amount) => {
                                            setCountryDetail((prev: any) => prev ? {
                                                ...prev,
                                                anggaran: (Number(prev.anggaran) || 0) + amount,
                                            } : prev);
                                        }
                                    );
                                    const lootedResources = { emas: 350, minyak_bumi: 800, beras: 1500 };

                                    const lootNews = generateResourceLootNews(
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        activeWarAnimation.target,
                                        targetIso,
                                        lootedCash,
                                        lootedResources,
                                        currentDateStr
                                    );
                                    setNewsList(previous => [lootNews, ...previous]);

                                    setNotifications(prev => [{
                                        id: `notif-req-inv-loot-${Date.now()}`,
                                        title: t('game.mapEvents.mandateLootNotificationTitle'),
                                        sender: t('game.mapEvents.commandSender', { attacker: activeWarAnimation.attacker }),
                                        message: t('game.mapEvents.fundedLootOperation', {
                                            attacker: activeWarAnimation.attacker,
                                            city: targetCity.cityName,
                                            target: activeWarAnimation.target,
                                            cash: new Intl.NumberFormat(language).format(lootedCash),
                                        }),
                                        timestamp: currentDateStr,
                                        type: 'kesejahteraan',
                                        value: 80,
                                        isRead: false
                                    }, ...prev]);
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('game.mapEvents.mandateLootTitle'),
                                        message: t('game.mapEvents.territoryLooted', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        }),
                                        type: 'info',
                                        compact: true,
                                    });
                                }

                                resolveAttackRequest({
                                    requestId: activeWarAnimation.requestedAttackRequestId,
                                    attackerCountry: activeWarAnimation.attacker,
                                    targetCountry: activeWarAnimation.target,
                                }, 'completed', isAnnexation ? 'aneksasi' : 'jarah');
                                return;
                            }

                            // Perang antar-AI berakhir dengan aneksasi penuh atau penjarahan.
                            if (activeWarAnimation.isNpcWar === true && activeWarAnimation.isPbbCoalition !== true) {
                                const isAnnexation = Math.random() < 0.6;
                                submitSanctionsForWar(
                                    activeWarAnimation,
                                    isAnnexation ? 'aneksasi' : 'jarah'
                                );
                                if (isAnnexation) {
                                    const capitalCity = resolveWarTargetCity(activeWarAnimation.target);
                                    if (!capitalCity) {
                                        console.error('[CityAnnexation] AI victory has no mapped target capital.', activeWarAnimation);
                                        return;
                                    }
                                    const countryCollapsed = recordCityCapture(
                                        capitalCity,
                                        activeWarAnimation.target,
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        getCountryColor(activeWarAnimation.attacker)
                                    );
                                    if (
                                        countryCollapsed &&
                                        activeWarAnimation.attackerCountryDetail &&
                                        activeWarAnimation.targetCountryDetail
                                    ) {
                                        mergeNpcAnnexedForces(
                                            activeWarAnimation.attackerCountryDetail,
                                            activeWarAnimation.targetCountryDetail,
                                            outcome.targetLossRatio
                                        );
                                    }
                                    const { news } = generateAnnexationNews(
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        getCountryColor(activeWarAnimation.attacker),
                                        activeWarAnimation.target,
                                        targetIso,
                                        currentDateStr
                                    );
                                    setNewsList(previous => [news, ...previous]);
                                    setNotifications(prev => [{
                                        id: `notif-ai-war-annex-${Date.now()}`,
                                        title: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.annexTitle', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        }),
                                        sender: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.sender', {
                                            attacker: activeWarAnimation.attacker,
                                        }),
                                        message: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.annexMessage', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        }),
                                        titleKey: 'side_inbox.dynamicNotifications.aiWar.annexTitle',
                                        titleParams: {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        },
                                        senderKey: 'side_inbox.dynamicNotifications.aiWar.sender',
                                        senderParams: { attacker: activeWarAnimation.attacker },
                                        messageKey: 'side_inbox.dynamicNotifications.aiWar.annexMessage',
                                        messageParams: {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                        },
                                        attackerCountry: activeWarAnimation.attacker,
                                        targetCountry: activeWarAnimation.target,
                                        timestamp: currentDateStr,
                                        type: 'peringkat',
                                        value: 100,
                                        isRead: false
                                    }, ...prev]);
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('side_inbox.dynamicNotifications.aiWar.annexModalTitle'),
                                        message: t('side_inbox.dynamicNotifications.aiWar.annexModalMessage', {
                                            attacker: getLocalizedCountryName(activeWarAnimation.attacker),
                                            target: getLocalizedCountryName(activeWarAnimation.target),
                                        }),
                                        type: 'success',
                                        compact: true,
                                    });
                                } else {
                                    const lootedCash = applyNpcWarLoot(
                                        activeWarAnimation.attackerCountryDetail,
                                        activeWarAnimation.attacker,
                                        activeWarAnimation.targetCountryDetail,
                                        activeWarAnimation.target,
                                        Boolean(activeWarAnimation.isPlayerAttacker),
                                        (amount) => {
                                            setCountryDetail((prev: any) => prev ? {
                                                ...prev,
                                                anggaran: (Number(prev.anggaran) || 0) + amount,
                                            } : prev);
                                        }
                                    );
                                    const lootedResources = { emas: 350, minyak_bumi: 800, beras: 1500 };
                                    const lootNews = generateResourceLootNews(
                                        activeWarAnimation.attacker,
                                        attackerIso,
                                        activeWarAnimation.target,
                                        targetIso,
                                        lootedCash,
                                        lootedResources,
                                        currentDateStr
                                    );
                                    setNewsList(previous => [lootNews, ...previous]);
                                    const formattedLootCash = new Intl.NumberFormat(language).format(lootedCash);
                                    setNotifications(prev => [{
                                        id: `notif-ai-war-loot-${Date.now()}`,
                                        title: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.lootTitle'),
                                        sender: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.sender', {
                                            attacker: activeWarAnimation.attacker,
                                        }),
                                        message: getDefaultInboxText('side_inbox.dynamicNotifications.aiWar.lootMessage', {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                            cash: formattedLootCash,
                                        }),
                                        titleKey: 'side_inbox.dynamicNotifications.aiWar.lootTitle',
                                        senderKey: 'side_inbox.dynamicNotifications.aiWar.sender',
                                        senderParams: { attacker: activeWarAnimation.attacker },
                                        messageKey: 'side_inbox.dynamicNotifications.aiWar.lootMessage',
                                        messageParams: {
                                            attacker: activeWarAnimation.attacker,
                                            target: activeWarAnimation.target,
                                            cash: formattedLootCash,
                                        },
                                        attackerCountry: activeWarAnimation.attacker,
                                        targetCountry: activeWarAnimation.target,
                                        timestamp: currentDateStr,
                                        type: 'peringkat',
                                        value: 80,
                                        isRead: false
                                    }, ...prev]);
                                    setWarResultModal({
                                        isOpen: true,
                                        title: t('side_inbox.dynamicNotifications.aiWar.lootModalTitle'),
                                        message: t('side_inbox.dynamicNotifications.aiWar.lootModalMessage', {
                                            attacker: getLocalizedCountryName(activeWarAnimation.attacker),
                                            target: getLocalizedCountryName(activeWarAnimation.target),
                                        }),
                                        type: 'info',
                                        compact: true,
                                    });
                                }
                                return;
                            }

                            recordCityCapture(
                                targetCity,
                                activeWarAnimation.target,
                                activeWarAnimation.attacker,
                                attackerIso,
                                getCountryColor(activeWarAnimation.attacker),
                                activeWarAnimation.isPbbCoalition === true,
                                false,
                                activeWarAnimation.pbbLiberationCountry
                            );
                        }}
                        onClose={(battleOutcome) => {
                            // Jika ini adalah pengiriman pasukan penjaga perdamaian yang telah sampai di ibukota sekutu
                            if (activeWarAnimation?.isPeacekeeperDeploy === true) {
                                const targetCapital = buildCapitalPoint(activeWarAnimation.target);
                                addStationedPeacekeeper({
                                    allyCountry: activeWarAnimation.target,
                                    allyIso: activeWarAnimation.targetCountryDetail?.iso,
                                    capital: targetCapital?.capital || activeWarAnimation.target,
                                    lat: targetCapital?.lat || 0,
                                    lng: targetCapital?.lng || 0,
                                    power: activeWarAnimation.playerPower || 100,
                                    deployedUnits: activeWarAnimation.deployedUnitsConfig || {},
                                    deployedUnitQuantities: activeWarAnimation.deployedUnitQuantities || {},
                                    userArmadaSnapshot: activeWarAnimation.attackerCountryDetail?.armada || countryDetail?.armada,
                                    deployedAt: currentDate.toISOString().slice(0, 10),
                                }, activeWarAnimation.peacekeeperDeploymentId);

                                // Tambahkan hubungan bilateral dengan sekutu sebesar 5 - 10 poin secara acak
                                const bonusRelation = Math.floor(Math.random() * 6) + 5; // 5 sampai 10
                                const senderCountry = activeWarAnimation.attacker || playerCountryName || '';
                                setRelationModifier(senderCountry, activeWarAnimation.target, bonusRelation);
                                if (typeof window !== 'undefined') {
                                    window.dispatchEvent(new CustomEvent('country_relations_updated'));
                                }

                                setNotifications(prev => [{
                                    id: `notif-peacekeeper-arrived-${Date.now()}`,
                                    title: getDefaultInboxText('side_inbox.dynamicNotifications.peacekeeperArrival.title'),
                                    titleKey: 'side_inbox.dynamicNotifications.peacekeeperArrival.title',
                                    sender: getDefaultInboxText('side_inbox.dynamicNotifications.peacekeeperArrival.sender'),
                                    senderKey: 'side_inbox.dynamicNotifications.peacekeeperArrival.sender',
                                    message: t('game.mapEvents.peacekeepersArrived', {
                                        target: activeWarAnimation.target,
                                        bonus: bonusRelation,
                                    }),
                                    messageKey: 'game.mapEvents.peacekeepersArrived',
                                    messageParams: {
                                        target: activeWarAnimation.target,
                                        bonus: bonusRelation,
                                    },
                                    timestamp: currentDate.toISOString().slice(0, 10),
                                    type: 'peringkat',
                                    value: 100,
                                    isRead: false,
                                }, ...prev]);
                            }

                            if (activeWarAnimation && !battleOutcome && !activeWarAnimation.isPeacekeeperDeploy) {
                                submitSanctionsForWar(activeWarAnimation, 'failed');
                            }
                            if (activeWarAnimation?.requestedInvasion === true) {
                                resolveAttackRequest({
                                    requestId: activeWarAnimation.requestedAttackRequestId,
                                    attackerCountry: activeWarAnimation.attacker,
                                    targetCountry: activeWarAnimation.target,
                                }, battleOutcome ? 'failed' : 'cancelled');
                            }
                            if (
                                activeWarAnimation?.troopsCommitted === true &&
                                activeWarAnimation.committedArmySnapshot &&
                                !battleOutcome &&
                                !activeWarAnimation.isPeacekeeperDeploy
                            ) {
                                setCountryDetail(activeWarAnimation.committedArmySnapshot);
                            }
                            setIsWarAnalysisActive(false);
                            if (activeWarAnimation?.isPlayerAttacker === true) {
                                setActivePlayerAttack(null);
                            }
                            activeWarBattlePhaseRef.current = 'travel';
                            setActiveWarAnimation(null);
                            npcWarQueueRunningRef.current = false;
                            resumeGameTimeAfterWar();
                        }}
                        onResolve={({ action, result, attackerLossRatio, targetLossRatio, attackerLosses: directLosses, targetLosses: directTargetLosses }) => {
                            const setWarResultModal = (modal: Parameters<typeof setResultModal>[0]) => {
                                if (activeWarAnimation.shouldShowBattleAnalysis !== true) return;
                                setResultModal(modal);
                            };
                            const isMilitaryAidBattle =
                                activeWarAnimation.isMilitaryAid === true &&
                                activeWarAnimation.isPeacekeeperDeploy !== true;
                            const defenderCountryDetail = isMilitaryAidBattle
                                ? activeWarAnimation.militaryAidDefenderCountryDetail ||
                                    activeWarAnimation.targetCountryDetail
                                : activeWarAnimation.targetCountryDetail;
                            if (activeWarAnimation.isUserDefender === true) {
                                if (result !== 'lose') {
                                    submitSanctionsForWar(activeWarAnimation, 'failed');
                                }
                            } else {
                                submitSanctionsForWar(
                                    activeWarAnimation,
                                    result === 'win' && action === 'annex'
                                        ? 'aneksasi'
                                        : result === 'win' && action === 'loot'
                                            ? 'jarah'
                                            : 'failed'
                                );
                            }
                            if (
                                activeWarAnimation.isPbbCoalition !== true &&
                                !isUserAttacker
                            ) {
                                applyNpcWarLosses(activeWarAnimation.attackerCountryDetail, attackerLossRatio);
                            }
                            if (
                                activeWarAnimation.isPlayerAttacker !== true &&
                                !isUserDefender
                            ) {
                                applyNpcWarLosses(defenderCountryDetail, targetLossRatio);
                            }
                            if (isMilitaryAidBattle) {
                                const supportCountry = String(
                                    activeWarAnimation.militaryAidSupportCountry ||
                                    getPlayerCountryIdentity(countryDetail) ||
                                    '',
                                ).trim();
                                const allyCountry = String(activeWarAnimation.target || '').trim();
                                const relationBonusConfig = BANTUAN_SEKUTU_CONFIG.relationBonusOnAidCompletion;
                                const relationBonus = Math.floor(
                                    Math.random() *
                                        (relationBonusConfig.maximum - relationBonusConfig.minimum + 1),
                                ) + relationBonusConfig.minimum;
                                if (supportCountry && allyCountry) {
                                    setRelationSourceModifier(
                                        supportCountry,
                                        allyCountry,
                                        'military-attack',
                                        0,
                                    );
                                    setRelationModifier(supportCountry, allyCountry, relationBonus);
                                    window.dispatchEvent(new CustomEvent('country_relations_updated'));
                                } else {
                                    console.error('[WarAnimation] Military aid relation reward could not be applied.', {
                                        supportCountry,
                                        allyCountry,
                                    });
                                }
                                const aidArmySnapshot =
                                    activeWarAnimation.militaryAidArmySnapshot ||
                                    activeWarAnimation.committedArmySnapshot ||
                                    activeWarAnimation.militaryAidCountryDetail;
                                if (!aidArmySnapshot) {
                                    console.error('[WarAnimation] Military aid result has no committed army snapshot.');
                                } else {
                                    const aidLossRatio =
                                        typeof targetLossRatio === 'number' && Number.isFinite(targetLossRatio)
                                            ? Math.min(1, Math.max(0, targetLossRatio))
                                            : 0;
                                    const aidDeploymentConfig =
                                        activeWarAnimation.militaryAidDeploymentConfig ||
                                        activeWarAnimation.deployedUnitsConfig;
                                    const { updatedDetail: updatedAidDetail, losses } =
                                        applyWarLossesToUserArmada(
                                            aidArmySnapshot,
                                            aidLossRatio,
                                            false,
                                            aidDeploymentConfig,
                                        );
                                    setCountryDetail(updatedAidDetail);
                                    const lossSummaryText = formatWarLossSummary(losses, t, language);
                                    setResultModal({
                                        isOpen: true,
                                        title: result === 'win'
                                            ? t('game.warResultModal.militaryAidSuccessTitle')
                                            : t('game.warResultModal.militaryAidFailureTitle'),
                                        message: result === 'win'
                                            ? t('game.warResultModal.militaryAidSuccess', {
                                                target: activeWarAnimation.target,
                                                supportCountry: supportCountry || playerCountryName,
                                                attacker: activeWarAnimation.attacker,
                                                relationBonus,
                                                losses: lossSummaryText || t('game.warResultModal.noLosses'),
                                            })
                                            : t('game.warResultModal.militaryAidFailure', {
                                                target: activeWarAnimation.target,
                                                attacker: activeWarAnimation.attacker,
                                                relationBonus,
                                                losses: lossSummaryText || t('game.warResultModal.noLosses'),
                                            }),
                                        losses,
                                        type: result === 'win' ? 'success' : 'error',
                                        persistent: true,
                                    });
                                }
                                setIsWarAnalysisActive(false);
                                if (activeWarAnimation?.isPlayerAttacker === true) {
                                    setActivePlayerAttack(null);
                                }
                                setActiveWarAnimation(null);
                                npcWarQueueRunningRef.current = false;
                                resumeGameTimeAfterWar();
                                return;
                            }
                            if (isUserDefender) {
                                if (result === 'lose') {
                                    // 1. Potong armada pertahanan 75%
                                    const defenderLossRatio = typeof targetLossRatio === 'number' && Number.isFinite(targetLossRatio)
                                        ? Math.min(1, Math.max(0, targetLossRatio))
                                        : 0.75;
                                    const { updatedDetail: detailAfterLoss, losses } = applyWarLossesToUserArmada(countryDetail, defenderLossRatio);
                                    const lossSummaryText = formatWarLossSummary(losses, t, language);
                                    const targetCity = resolveWarTargetCity(
                                        activeWarAnimation.target,
                                        activeWarAnimation.targetCityId,
                                        activeWarAnimation.targetCityName
                                    );
                                    const attackerIso = getIsoForCountryName(activeWarAnimation.attacker) || 'un';
                                    const cityOwnerColor = getCountryColor(activeWarAnimation.attacker);
                                    const countryCollapsed = targetCity
                                        ? recordCityCapture(
                                            targetCity,
                                            activeWarAnimation.target,
                                            activeWarAnimation.attacker,
                                            attackerIso,
                                            cityOwnerColor,
                                            activeWarAnimation.isPbbCoalition === true,
                                            false,
                                            activeWarAnimation.pbbLiberationCountry
                                        )
                                        : false;
                                    submitSanctionsForWar(
                                        activeWarAnimation,
                                        countryCollapsed ? 'aneksasi' : 'jarah'
                                    );

                                    if (countryCollapsed) {
                                        setCountryDetail(detailAfterLoss);
                                        if (activeWarAnimation.attackerCountryDetail) {
                                            mergeNpcAnnexedForces(
                                                activeWarAnimation.attackerCountryDetail,
                                                detailAfterLoss,
                                                0
                                            );
                                        }
                                        setAnnexedModalData({
                                            isOpen: true,
                                            countryName: countryDetail?.country || countryDetail?.nama_negara || '',
                                            attackerCountry: activeWarAnimation.isPbbCoalition
                                                ? 'Perserikatan Bangsa-Bangsa'
                                                : activeWarAnimation.attacker,
                                        });
                                    } else {
                                        const currentDateStr = currentDate.toISOString().slice(0, 10);
                                        const { updatedDetail: detailAfterLoot } = lootUserProductionInventory(detailAfterLoss, currentDateStr);

                                        // 3. Potong populasi (Base 5.0%, dikurangi 2% s.d. 15% berdasarkan level riset Perlindungan Sipil Perang)
                                        const { updatedPopulation, lostPopulation, lossPercent } = applyWarCasualtyToPopulation(detailAfterLoot, 5.0);
                                        detailAfterLoot.populasi = updatedPopulation;
                                        if (detailAfterLoot.population !== undefined) detailAfterLoot.population = updatedPopulation;

                                        setCountryDetail(detailAfterLoot);

                                        setNotifications((prev: any[]) => [
                                            {
                                                id: `war-loot-${Date.now()}`,
                                                title: t('game.warOutcomes.lootAndCasualtiesTitle'),
                                                sender: t('game.warOutcomes.armyCommandSender', {
                                                    country: countryDetail?.country || countryDetail?.nama_negara || t('game.warResultModal.countryFallback'),
                                                }),
                                                message: t('game.warOutcomes.lootAndCasualties', {
                                                    attacker: activeWarAnimation.attacker,
                                                    lostPopulation: lostPopulation.toLocaleString(language, { maximumFractionDigits: 2 }),
                                                    lossPercent,
                                                    losses: lossSummaryText,
                                                }),
                                                type: 'kepuasan',
                                                value: 80,
                                                isRead: false,
                                            },
                                            ...prev,
                                        ]);

                                        setWarResultModal({
                                            isOpen: true,
                                            title: t('game.warOutcomes.defenseFailedTitle'),
                                            message: t('game.warOutcomes.defenseFailed', {
                                                attacker: activeWarAnimation.attacker,
                                                lostPopulation: lostPopulation.toLocaleString(language, { maximumFractionDigits: 2 }),
                                                lossPercent,
                                            }),
                                            losses,
                                            type: 'error',
                                        });
                                    }
                                } else {
                                    // Pertahanan Berhasil! (User Win - potong armada user sebesar 25%)
                                    const defenderLossRatio = typeof targetLossRatio === 'number' && Number.isFinite(targetLossRatio)
                                        ? Math.min(1, Math.max(0, targetLossRatio))
                                        : 0.25;
                                    const { updatedDetail: detailAfterWin, losses } = applyWarLossesToUserArmada(countryDetail, defenderLossRatio, true);
                                    setCountryDetail(detailAfterWin);
                                    const lossSummaryText = formatWarLossSummary(losses, t, language);

                                    setNotifications((prev: any[]) => [
                                        {
                                            id: `war-win-${Date.now()}`,
                                            title: t('game.warOutcomes.defenseSucceededTitle'),
                                            sender: t('game.warOutcomes.defenseMinistrySender'),
                                            message: t('game.warOutcomes.defenseSucceeded', {
                                                attacker: activeWarAnimation.attacker,
                                                losses: lossSummaryText || t('game.warResultModal.noLosses'),
                                            }),
                                            type: 'kepuasan',
                                            value: 0,
                                            isRead: false,
                                        },
                                        ...prev,
                                    ]);
                                }
                                if (activeWarAnimation.requestedInvasion === true) {
                                    resolveAttackRequest({
                                        requestId: activeWarAnimation.requestedAttackRequestId,
                                        attackerCountry: activeWarAnimation.attacker,
                                        targetCountry: activeWarAnimation.target,
                                    }, result === 'lose' ? 'completed' : 'failed');
                                }
                                setIsWarAnalysisActive(false);
                                if (activeWarAnimation?.isPlayerAttacker === true) {
                                    setActivePlayerAttack(null);
                                }
                                setActiveWarAnimation(null);
                                npcWarQueueRunningRef.current = false;
                                resumeGameTimeAfterWar();
                                return;
                            }

                            let mappedAction: 'aneksasi' | 'jarah' | 'mundur' = 'mundur';
                            if (action === 'annex') mappedAction = 'aneksasi';
                            else if (action === 'loot') mappedAction = 'jarah';
                            else mappedAction = 'mundur';

                            if (
                                activeWarAnimation.isPbbCoalition &&
                                activeWarAnimation.isNpcWar === true
                            ) {
                                if (result === 'win') {
                                    const targetCity = resolveWarTargetCity(
                                        activeWarAnimation.target,
                                        activeWarAnimation.targetCityId,
                                        activeWarAnimation.targetCityName
                                    );
                                    if (targetCity) {
                                        recordCityCapture(
                                            targetCity,
                                            activeWarAnimation.target,
                                            activeWarAnimation.attacker,
                                            getIsoForCountryName(activeWarAnimation.attacker) || 'un',
                                            getCountryColor(activeWarAnimation.attacker),
                                            true,
                                            false,
                                            activeWarAnimation.pbbLiberationCountry
                                        );
                                    }
                                }
                                setIsWarAnalysisActive(false);
                                if (activeWarAnimation?.isPlayerAttacker === true) {
                                    setActivePlayerAttack(null);
                                }
                                setActiveWarAnimation(null);
                                npcWarQueueRunningRef.current = false;
                                resumeGameTimeAfterWar();
                                return;
                            }

                            window.dispatchEvent(new CustomEvent('military_operation_resolved', {
                                detail: {
                                    targetCountry: activeWarAnimation.target,
                                    actionType: mappedAction,
                                },
                            }));

                            setMilitaryAttackRelation(activeWarAnimation.attacker, activeWarAnimation.target, 20);

                            window.dispatchEvent(
                                new CustomEvent('trigger_player_attack', {
                                    detail: {
                                        actionType: mappedAction,
                                        attackerCountry: activeWarAnimation.attacker,
                                        attackId: activeWarAnimation.attackId,
                                        attackDateAtLaunch: activeWarAnimation.attackDateAtLaunch,
                                        targetCountry: activeWarAnimation.target,
                                        targetCityId: activeWarAnimation.targetCityId,
                                        targetCityName: activeWarAnimation.targetCityName,
                                        warResult: result,
                                        isPbbCoalition: activeWarAnimation.isPbbCoalition ?? false,
                                        pbbLiberationCountry: activeWarAnimation.pbbLiberationCountry,
                                        unauthorizedAttackSanctionsApplied:
                                            activeWarAnimation.unauthorizedAttackSanctionsApplied === true,
                                        invasionMandateAtLaunch:
                                            activeWarAnimation.invasionMandateAtLaunch === true,
                                        approvedMandatesAtLaunch:
                                            activeWarAnimation.approvedMandatesAtLaunch,
                                        troopsCommitted: activeWarAnimation.troopsCommitted === true,
                                        attackerCountryDetail: activeWarAnimation.attackerCountryDetail,
                                        targetCountryDetail: activeWarAnimation.targetCountryDetail,
                                        committedArmySnapshot: activeWarAnimation.committedArmySnapshot,
                                        committedArmyDetail: activeWarAnimation.committedArmyDetail,
                                        deployedUnitsConfig: activeWarAnimation.deployedUnitsConfig,
                                        attackerLossRatio,
                                        targetLossRatio,
                                        directAttackerLosses: directLosses,
                                        directTargetLosses,
                                    },
                                })
                            );
                            if (activeWarAnimation.requestedInvasion === true) {
                                resolveAttackRequest({
                                    requestId: activeWarAnimation.requestedAttackRequestId,
                                    attackerCountry: activeWarAnimation.attacker,
                                    targetCountry: activeWarAnimation.target,
                                }, 'completed');
                            }
                            setIsWarAnalysisActive(false);
                            if (activeWarAnimation?.isPlayerAttacker === true) {
                                setActivePlayerAttack(null);
                            }
                            setActiveWarAnimation(null);
                            npcWarQueueRunningRef.current = false;
                            resumeGameTimeAfterWar();
                        }}
                    />
                );
            })()}

            {/* Overlay Tank Penjaga Perdamaian PBB yang Berjaga di Ibukota Sekutu */}
            <StationedPeacekeepersOverlay
                onWithdraw={(peacekeeper) => {
                    if (!countryDetail) return;
                    setCountryDetail((previous: Record<string, unknown> | null) =>
                        restoreStationedPeacekeeperUnits(previous, peacekeeper)
                    );
                    removeStationedPeacekeeper(peacekeeper.allyCountry);
                }}
            />

            {/* Shifted Canvas Container */}
            <MapCanvasView
                containerRef={containerRef}
                interactionDisabled={isMapInteractionDisabled}
                isSelectingTarget={isSelectingIcbmTarget}
                isWarActive={!!activeWarAnimation}
                onClick={handleCanvasCountryClick}
                camera={getMapCameraApi}
                onGestureStart={handleMapGestureStart}
                onGestureEnd={handleMapGestureEnd}
                onWheel={handleCanvasWheel}
                onContextMenu={handleCanvasContextMenu}
            />

            {/* Efek Keclap Putih Uji Coba ICBM di Koordinat Sasaran */}
            {icbmFlashEffect && (
                <div
                    className="fixed inset-x-0 bottom-0 pointer-events-none z-30 overflow-hidden"
                    style={{ top: 'var(--map-content-top)' }}
                >
                    {/* Flash cahaya putih terang global sekilas */}
                    <div
                        className={`absolute inset-0 bg-white transition-opacity duration-700 ${icbmFlashEffect.visible ? 'opacity-85' : 'opacity-0'
                            }`}
                    />

                    {/* Titik Ledakan Keclap Putih Fokus di Koordinat Target */}
                    <div
                        className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                        style={{
                            left: `${icbmFlashEffect.x}px`,
                            top: `${icbmFlashEffect.y}px`,
                        }}
                    >
                        {/* Lingkaran ledakan putih berkilau */}
                        <div
                            className={`rounded-full bg-white shadow-[0_0_100px_40px_rgba(255,255,255,0.95)] transition-all duration-1000 ${icbmFlashEffect.visible ? 'w-48 h-48 opacity-100 scale-125' : 'w-72 h-72 opacity-0 scale-150'
                                }`}
                        />
                        {/* Gelombang kejut ring putih */}
                        <div
                            className={`absolute inset-0 rounded-full border-4 border-white shadow-[0_0_50px_#ffffff] transition-all duration-1000 ${icbmFlashEffect.visible ? 'scale-150 opacity-100' : 'scale-[3.5] opacity-0'
                                }`}
                        />
                        {/* Label lokasi target */}
                        {icbmFlashEffect.targetName && (
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-10 whitespace-nowrap bg-black/80 border border-white/60 text-white font-black text-xs px-3 py-1 rounded-full shadow-lg tracking-wider uppercase animate-bounce">
                                💥 Titik Dampak: {icbmFlashEffect.targetName}
                            </div>
                        )}
                    </div>
                </div>
            )}

            <DiplomacyTracking
                isUiHidden={isWarAnalysisActive || isDialogTerbukaOpen}
                isMenuButtonHidden={researchMainPageOpen}
                onOpen={() => {
                    setCountryDetailModalOpen(false);
                    setInboxModalOpen(false);
                    setGiftModalOpen(false);
                    setNewsModalOpen(false);
                    setPenelitianModalOpen(false);
                    setMissionModalOpen(false);
                    setShopModalOpen(false);
                    setActiveMenu("");
                }}
            />

            {!isWarAnalysisActive && !isDialogTerbukaOpen && !isMenuModalOpen && !(countryDetailModalOpen || playerDetailModalOpen || inboxModalOpen || giftModalOpen || newsModalOpen || penelitianModalOpen) && (
                <>
                    {!Object.values(subMenuItems).flat().some((item: { id: string }) => activeMenu.startsWith(item.id)) && (
                        !isAttackerForcesModalOpen && (
                            <TopNav
                                activeView={isDiplomacyMapActive ? 'diplomacy' : 'map'}
                                onSelect={handleTopNavSelect}
                                onFocusHome={handleFocusHome}
                            />
                        )
                    )}
                    <BottomNav
                        activeMenu={activeMenu}
                        setActiveMenu={setActiveMenu}
                        countryDetail={countryDetail}
                        isDetailModalOpen={countryDetailModalOpen || playerDetailModalOpen || inboxModalOpen || giftModalOpen || newsModalOpen || penelitianModalOpen}
                        isAttackerForcesModalOpen={isAttackerForcesModalOpen}
                    />
                </>
            )}

            <ModalsManager
                activeMenu={isWarAnalysisActive ? 'Peta Taktis' : activeMenu}
                setActiveMenu={(menu) => {
                    if (menu !== 'Menu:SerangNegara' && militaryAidContext) {
                        setMilitaryAidContext(null);
                    }
                    setActiveMenu(menu);
                }}
                countryDetail={countryDetail}
                metadata={metadata}
                setCountryDetail={setCountryDetail}
                selectedCountry={selectedCountry}
                currentDate={currentDate}
                resetTrigger={resetTrigger}
                productionDeepLink={productionDeepLink}
                setProductionDeepLink={setProductionDeepLink}
                tempatUmumDeepLink={tempatUmumDeepLink}
                setTempatUmumDeepLink={setTempatUmumDeepLink}
                kesejahteraanDeepLink={kesejahteraanDeepLink}
                setKesejahteraanDeepLink={setKesejahteraanDeepLink}
                kesejahteraanInitialTab={kesejahteraanInitialTab}
                setKesejahteraanInitialTab={setKesejahteraanInitialTab}
                onOpenCountryDetail={(targetCountry: string) => {
                    setCountryDetailModalName(targetCountry);
                    setCountryDetailModalOpen(true);
                }}
                onOpenPlayerDetail={() => {
                    setPlayerDetailModalOpen(true);
                }}
                presidentRating={presidentRating}
                setPresidentRating={setPresidentRating}
                notifications={notifications}
                onAddNotification={(notification) => {
                    setNotifications(previous => previous.some(item => item.id === notification.id)
                        ? previous
                        : [notification, ...previous]);
                }}
                onRemoveNotification={(notificationId) => {
                    setNotifications(previous => previous.filter(notification => notification.id !== notificationId));
                }}
                onOpenInbox={openInbox}
                militaryAidContext={militaryAidContext}
            />

            {/* Premium Floating Time Controller Widget */}
            <TimeControllerPortal isMounted={hasMounted}>
                <div
                    data-tutorial="time-controller"
                    style={{
                        bottom: 'calc(var(--safe-bottom) + 0.5rem)',
                        right: 'calc(var(--safe-right) + 0.5rem)',
                    }}
                    className={`fixed ${hasMounted ? 'z-[10000000000]' : 'z-40'} transition-all ${isDialogTerbukaOpen || penelitianModalOpen ? 'hidden pointer-events-none' : ''} ${
                    isLandscapePhone
                        ? 'flex flex-row items-center gap-1.5 bg-root-surface/95 border border-root-accent/30 rounded-xl px-2 py-1 shadow-lg max-w-[210px] h-[36px]'
                        : isPortraitPhone
                        ? 'flex flex-col w-[170px]'
                        : 'flex flex-col w-[220px] lg:w-[250px] xl:w-[320px]'
                }`}
                onPointerEnter={() => {
                    isTimeControllerHoveredRef.current = true;
                    window.dispatchEvent(new Event('neosantara:time-controller-hovered'));
                    if (dateCommitTimerRef.current !== null) {
                        clearTimeout(dateCommitTimerRef.current);
                        dateCommitTimerRef.current = null;
                    }
                }}
                onPointerLeave={() => {
                    isTimeControllerHoveredRef.current = false;
                    lastMapInteractionAtRef.current = Date.now();
                    window.dispatchEvent(new Event('neosantara:time-controller-idle'));
                    schedulePendingDateCommit();
                }}
            >
                {isLandscapePhone ? (
                    // Varian Ringkas 1 Baris Khusus Landscape Phone
                    <>
                        <button
                            data-tutorial="time-controller-play"
                            onClick={() => {
                                const nextPaused = !isPausedRef.current;
                                isPausedRef.current = nextPaused;
                                if (typeof window !== 'undefined') {
                                    (window as any).neosantara_is_paused = nextPaused;
                                }
                                if (calendarRef.current) {
                                    calendarRef.current.controls.handlePlayPauseClick(!nextPaused);
                                }
                                if (timeManagerRef.current) {
                                    timeManagerRef.current.setPaused(nextPaused);
                                    if (pendingDateRef.current) {
                                        schedulePendingDateCommit(true);
                                    } else {
                                        const cur = timeManagerRef.current.getCurrentDate();
                                        setCurrentDate(cur);
                                    }
                                }
                                setIsPaused(nextPaused);
                            }}
                            aria-label={isPaused ? t('game.calendar.resumeSimulation') : t('game.calendar.pauseSimulation')}
                            className="w-7 h-7 rounded-full bg-root-accent text-root-canvas flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                        >
                            {isPaused ? (
                                <Play className="w-3.5 h-3.5 fill-root-canvas text-root-canvas translate-x-0.5" />
                            ) : (
                                <Pause className="w-3.5 h-3.5 fill-root-canvas text-root-canvas" />
                            )}
                        </button>

                        <button
                            data-tutorial="time-controller-speed"
                            onClick={() => {
                                if (!calendarRef.current) return;
                                const newSpeed = calendarRef.current.controls.handleSpeedClick();
                                setSpeed(newSpeed);
                                if (timeManagerRef.current) {
                                    timeManagerRef.current.setSpeed(newSpeed);
                                }
                            }}
                            aria-label={t('game.calendar.changeSpeed', { speed })}
                            className="w-6 h-6 rounded-full bg-root-canvas border border-root-accent/40 text-root-accent flex items-center justify-center cursor-pointer active:scale-95 text-[9px] font-black shrink-0"
                        >
                            {calendarRef.current?.display.getSpeedLabel() || `×${speed}`}
                        </button>

                        <div className="flex flex-col items-end leading-none min-w-0 flex-1 overflow-hidden">
                            <span ref={dateTextRef} className="text-[10px] font-black text-root-text tracking-tight truncate">
                                {timeManagerRef.current?.getFormattedDate() || calendarRef.current?.display.getDisplayDate() || '-'}
                            </span>
                            <div className="w-full bg-root-canvas h-1 rounded-full overflow-hidden border border-root-accent/20 mt-0.5">
                                <div
                                    ref={progressBarRef}
                                    className="bg-root-accent h-full w-full origin-left scale-x-0 transition-none rounded-full shadow-[0_0_6px_#00FFAA] will-change-transform"
                                />
                            </div>
                        </div>
                    </>
                ) : (
                    // Varian Normal / Portrait
                    <>
                        {/* Upper Card */}
                        <div className="bg-root-surface rounded-t-xl xl:rounded-t-2xl px-3.5 lg:px-4 xl:px-6 pt-2.5 sm:pt-3 lg:pt-4 xl:pt-5 pb-6 sm:pb-7 lg:pb-8 xl:pb-10 border-t border-x border-root-accent/30 flex flex-col relative overflow-hidden">
                            <div className="flex items-center justify-end mb-1 sm:mb-2 xl:mb-3.5">
                                {/* Calendar date label */}
                                <div className="flex flex-col items-end leading-none">
                                    <span className="text-[7px] sm:text-[8px] xl:text-[9px] font-black text-root-subtle tracking-wider xl:tracking-widest uppercase mb-0.5 xl:mb-1">
                                        {t('game.calendar.simulationCalendar')}
                                    </span>
                                    <span ref={dateTextRef} className="text-xs sm:text-xs lg:text-sm xl:text-lg font-black text-root-text tracking-tight">
                                        {timeManagerRef.current?.getFormattedDate() || calendarRef.current?.display.getDisplayDate() || '-'}
                                    </span>
                                </div>
                            </div>

                            {/* Progress Bar Hijau */}
                            <div className="w-full bg-root-canvas h-1 sm:h-1.5 rounded-full overflow-hidden border border-root-accent/20">
                                <div
                                    ref={progressBarRef}
                                    className="bg-root-accent h-full w-full origin-left scale-x-0 transition-none rounded-full shadow-[0_0_8px_#00FFAA] will-change-transform"
                                />
                            </div>
                        </div>

                        {/* Lower Dark Card with buttons */}
                        <div className="bg-root-canvas rounded-b-xl xl:rounded-b-2xl border-b border-x border-root-accent/30 h-9 sm:h-10 lg:h-11 xl:h-14 relative flex items-center justify-between">
                            <div className="absolute inset-x-2 sm:inset-x-3 lg:inset-x-4 xl:inset-x-6 -top-4 sm:-top-4.5 lg:-top-5 xl:-top-7 flex items-center justify-between">
                                {/* 1. Play/Pause button */}
                                <button
                                    data-tutorial="time-controller-play"
                                    onClick={() => {
                                        const nextPaused = !isPausedRef.current;
                                        isPausedRef.current = nextPaused;
                                        if (typeof window !== 'undefined') {
                                            (window as any).neosantara_is_paused = nextPaused;
                                        }
                                        if (calendarRef.current) {
                                            calendarRef.current.controls.handlePlayPauseClick(!nextPaused);
                                        }
                                        if (timeManagerRef.current) {
                                            timeManagerRef.current.setPaused(nextPaused);
                                            if (pendingDateRef.current) {
                                                schedulePendingDateCommit(true);
                                            } else {
                                                const cur = timeManagerRef.current.getCurrentDate();
                                                setCurrentDate(cur);
                                            }
                                        }
                                        setIsPaused(nextPaused);
                                    }}
                                    aria-label={isPaused ? t('game.calendar.resumeSimulation') : t('game.calendar.pauseSimulation')}
                                    className="w-8 h-8 sm:w-9 sm:h-9 lg:w-10 lg:h-10 xl:w-14 xl:h-14 rounded-full bg-root-accent text-root-canvas border-2 xl:border-4 border-root-canvas flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-all z-20 group"
                                >
                                    {isPaused ? (
                                        <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 xl:w-5 xl:h-5 fill-root-canvas text-root-canvas translate-x-0.5 transition-transform group-hover:scale-110" />
                                    ) : (
                                        <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 xl:w-5 xl:h-5 fill-root-canvas text-root-canvas transition-transform group-hover:scale-110" />
                                    )}
                                </button>

                                {/* 2. Speed Selector button */}
                                <button
                                    data-tutorial="time-controller-speed"
                                    onClick={() => {
                                        if (!calendarRef.current) return;
                                        const newSpeed = calendarRef.current.controls.handleSpeedClick();
                                        setSpeed(newSpeed);
                                        if (timeManagerRef.current) {
                                            timeManagerRef.current.setSpeed(newSpeed);
                                        }
                                    }}
                                    aria-label={t('game.calendar.changeSpeed', { speed })}
                                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 xl:w-10 xl:h-10 rounded-full bg-root-surface border border-root-accent/40 text-root-accent hover:bg-root-accent hover:text-root-canvas flex items-center justify-center cursor-pointer transition-all z-20 text-[9px] sm:text-[10px] xl:text-[12px] font-black uppercase tracking-tighter"
                                >
                                    {calendarRef.current?.display.getSpeedLabel() || `×${speed}`}
                                </button>

                                {/* 3. Holiday button */}
                                <button
                                    onClick={() => {
                                        if (calendarRef.current) {
                                            calendarRef.current.controls.handleHolidayClick();
                                        } else {
                                            setNotifications(prev => [{
                                                id: `holiday-info-${Date.now()}`,
                                                title: t('game.calendar.holidayTitle'),
                                                sender: t('game.calendar.holidaySender'),
                                                message: t('game.calendar.holidayActivated'),
                                                timestamp: simulationDateString || new Date().toISOString().slice(0, 10),
                                                type: 'kepuasan',
                                                value: 0,
                                                isRead: false,
                                            }, ...prev]);
                                        }
                                    }}
                                    aria-label={t('game.calendar.holidayTitle')}
                                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 xl:w-10 xl:h-10 rounded-full bg-root-surface border border-root-accent/40 text-root-accent hover:bg-root-accent hover:text-root-canvas flex items-center justify-center cursor-pointer transition-all z-20"
                                >
                                    <Palmtree className="w-3 h-3 sm:w-3.5 sm:h-3.5 xl:w-4.5 xl:h-4.5" />
                                </button>

                                {/* 4. Military/General button */}
                                <button
                                    onClick={() => {
                                        if (calendarRef.current) {
                                            calendarRef.current.controls.handleMilitaryClick();
                                        } else {
                                            setNotifications(prev => [{
                                                id: `military-info-${Date.now()}`,
                                                title: t('game.calendar.militaryTitle'),
                                                sender: t('game.calendar.militarySender'),
                                                message: t('game.calendar.militaryActivated'),
                                                timestamp: simulationDateString || new Date().toISOString().slice(0, 10),
                                                type: 'peringkat',
                                                value: 0,
                                                isRead: false,
                                            }, ...prev]);
                                        }
                                    }}
                                    aria-label={t('game.calendar.militaryTitle')}
                                    className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 xl:w-10 xl:h-10 rounded-full bg-root-surface border border-root-accent/40 text-root-accent hover:bg-root-accent hover:text-root-canvas flex items-center justify-center cursor-pointer transition-all z-20"
                                >
                                    <Shield className="w-3 h-3 sm:w-3.5 sm:h-3.5 xl:w-4.5 xl:h-4.5" />
                                </button>
                            </div>
                        </div>
                    </>
                )}
                </div>
            </TimeControllerPortal>

            <CountryDetailModal
                isOpen={countryDetailModalOpen && !isWarAnalysisActive}
                countryName={countryDetailModalName}
                countryDetail={countryDetail}
                metadata={metadata}
                setCountryDetail={setCountryDetail}
                currentDate={currentDate}
                playerNetBalanceAdjustment={playerNetBalanceAdjustment}
                adjustPlayerNetBalance={(delta: number) => setPlayerNetBalanceAdjustment((prev) => prev + delta)}
                autoBuildEmbassy={autoBuildEmbassyState}
                isBilateralWar={countryDetailModalName
                    ? isBilateralWarWithCountry(countryDetailModalName)
                    : false}
                onDiplomacyBlocked={() => setResultModal({
                    isOpen: true,
                    ...translatedResultModalContent(
                        'side_inbox.resultModals.diplomacyBlockedGenericTitle',
                        'side_inbox.resultModals.diplomacyBlockedGenericMessage',
                    ),
                    type: 'error',
                    persistent: true,
                })}
                initialDevelopingBuildingKey={
                    aiConstructionNavigation &&
                        aiConstructionNavigation.countryName.toLowerCase() === countryDetailModalName?.toLowerCase()
                        ? aiConstructionNavigation.buildingKey
                        : undefined
                }
                initialDevelopingTab={
                    aiConstructionNavigation &&
                        aiConstructionNavigation.countryName.toLowerCase() === countryDetailModalName?.toLowerCase()
                        ? aiConstructionNavigation.targetTab
                        : undefined
                }
                selectedCity={countryDetailModalCity}
                selectedCityId={countryDetailModalCityId}
                onClose={() => {
                    setCountryDetailModalOpen(false);
                    setCountryDetailModalName(null);
                    setCountryDetailModalCity(null);
                    setCountryDetailModalCityId(null);
                    setAiConstructionNavigation(null);
                    setAutoBuildEmbassyState(false);
                }}
            />

            {/* Modal Informasi Kedutaan Besar Diperlukan */}
            <RequireEmbassyModal
                isOpen={requireEmbassyModalOpen && !isWarAnalysisActive}
                partnerName={requireEmbassyPartner}
                onClose={() => {
                    setRequireEmbassyModalOpen(false);
                    setRequireEmbassyPartner(null);
                }}
                onProceedToDetail={(partner) => {
                    setRequireEmbassyModalOpen(false);
                    setRequireEmbassyPartner(null);
                    setCountryDetailModalName(partner);
                    setCountryDetailModalOpen(true);
                }}
            />

            {/* Modal DETAIL NEGARA USER (Prototipe) */}
            <NegaraUserModal
                isOpen={playerDetailModalOpen && !isWarAnalysisActive}
                onClose={() => setPlayerDetailModalOpen(false)}
                selectedCountry={selectedCountry}
                countryDetail={countryDetail}
            />

            {isSaveModalOpen && <SaveGameModal
                selectedCountry={selectedCountry ? { country: selectedCountry.country, iso: selectedCountry.iso } : null}
                existingSaveFiles={existingSaveFiles}
                isLoading={isLoadingExistingSaves}
                isSaving={isSaving}
                isCreatingNewSlot={isCreatingNewSaveSlot}
                saveName={saveNameInput}
                dateLabel={timeManagerRef.current?.getCurrentDate().toLocaleDateString(language, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                }) || '-'}
                budget={countryDetail?.anggaran || '-'}
                onSaveNameChange={setSaveNameInput}
                onBackToMenu={() => {
                    setIsSaveModalOpen(false);
                    setIsCreatingNewSaveSlot(false);
                    setIsPresidentMenuOpen(true);
                }}
                onCreateNewSlot={() => setIsCreatingNewSaveSlot(true)}
                onBackToSlots={() => setIsCreatingNewSaveSlot(false)}
                onSave={(saveId, saveName) => { void handleSaveGame(saveId, saveName); }}
            />}

            <SaveAuthRequiredModal
                isOpen={showSaveAuthModal}
                onClose={() => setShowSaveAuthModal(false)}
                errorMessage={saveAuthModalMessage}
                actionContext="save"
                onLoginSuccess={() => {
                    openSaveModal();
                }}
            />

            {/* Tropico Game Menu Modal */}
            <GameMenuModal
                isOpen={isPresidentMenuOpen && !isWarAnalysisActive}
                onClose={() => setIsPresidentMenuOpen(false)}
                onSaveGameClick={openSaveModal}
                onRestartClick={() => setIsRestartConfirmOpen(true)}
            />

            <TutorialWelcomeModal
                isOpen={isTutorialWelcomeOpen && !isWarAnalysisActive && Boolean(selectedCountry)}
                onContinue={() => {
                    setIsTutorialWelcomeOpen(false);
                    startTutorial();
                }}
                onSkip={() => {
                    setIsTutorialWelcomeOpen(false);
                    setTutorialStartup('suppressed');
                    setTutorialProgress({ stepIndex: 0, status: 'skipped' });
                    gameStateStorage.removeItem('presiden_simulator_new_game');
                }}
            />

            <TutorialOverlay
                autoStart={tutorialStartup === 'new-game' && !isTutorialWelcomeOpen && Boolean(selectedCountry)}
                suppressAutoStart={tutorialStartup === 'pending' || tutorialStartup === 'suppressed' || isTutorialWelcomeOpen || !selectedCountry}
            />

            {/* Confirm Restart Modal */}
            <ConfirmRestartModal
                isOpen={isRestartConfirmOpen && !isWarAnalysisActive}
                onClose={() => {
                    setIsRestartConfirmOpen(false);
                    setIsPresidentMenuOpen(true);
                }}
                onConfirm={handleRestart}
            />

            {/* Peringatan Peringkat Kritis Modal */}
            <ModalsPeringatanPeringkat
                isOpen={isRatingWarningOpen && !isWarAnalysisActive}
                onClose={() => setIsRatingWarningOpen(false)}
                currentRating={presidentRating}
                warningType={warningType}
                currentValue={warningValue}
            />

            {/* Modals Kudeta (Game Over) */}
            <ModalsKudeta
                isOpen={isKudetaOpen && !isWarAnalysisActive}
                kudetaType={kudetaType}
                currentValue={kudetaValue}
                countryName={selectedCountry?.country}
                onRestart={() => {
                    handleRestart();
                    setIsKudetaOpen(false);
                }}
            />

            {/* Modals Annexed Game Over */}
            <ModalsAnnexedGameOver
                isOpen={annexedModalData.isOpen && !isWarAnalysisActive}
                countryName={annexedModalData.countryName || selectedCountry?.country || countryDetail?.country}
                attackerCountry={annexedModalData.attackerCountry}
                onRestart={() => {
                    handleRestart();
                    setAnnexedModalData(prev => ({ ...prev, isOpen: false }));
                }}
            />

            {/* Modal Hasil Perang & Pertempuran Militer */}
            <ResultModal
                isOpen={resultModal.isOpen && !isWarAnalysisActive}
                title={resultModal.titleKey
                    ? t(resultModal.titleKey, {
                        ...resultModal.titleParams,
                        ...(typeof resultModal.titleParams?.country === 'string'
                            ? { country: getLocalizedCountryName(resultModal.titleParams.country, language) }
                            : {}),
                    })
                    : resultModal.title}
                message={resultModal.messageKey
                    ? t(resultModal.messageKey, {
                        ...resultModal.messageParams,
                        ...Object.entries(resultModal.messageParamKeys ?? {}).reduce<Record<string, string>>(
                            (params, [name, key]) => {
                                params[name] = t(key);
                                return params;
                            },
                            {},
                        ),
                        ...(typeof resultModal.messageParams?.country === 'string'
                            ? { country: getLocalizedCountryName(resultModal.messageParams.country, language) }
                            : {}),
                    })
                    : resultModal.message}
                losses={resultModal.losses}
                attackerParty={resultModal.attackerParty}
                targetParty={resultModal.targetParty}
                type={resultModal.type}
                compact={resultModal.compact}
                hideLosses={resultModal.hideLosses}
                onClose={() => {
                    setResultModal(prev => ({ ...prev, isOpen: false }));
                }}
            />

            {/* Modal Khusus Hasil Pembubaran Massa Demo (Hard Power / Aparat) */}
            <HasilBubarkanMassaModal
                isOpen={hasilBubarkanState.isOpen && !isWarAnalysisActive}
                title={hasilBubarkanState.title}
                message={hasilBubarkanState.message}
                titleParams={hasilBubarkanState.titleParams}
                messageParams={hasilBubarkanState.messageParams}
                type={hasilBubarkanState.type}
                casualties={hasilBubarkanState.casualties}
                deadCount={hasilBubarkanState.deadCount}
                injuredCount={hasilBubarkanState.injuredCount}
                remainingMassa={hasilBubarkanState.remainingMassa}
                actionName={hasilBubarkanState.actionName}
                onClose={() => {
                    setHasilBubarkanState(prev => ({ ...prev, isOpen: false }));
                }}
            />

            <TradeRejectionModal
                isOpen={tradeRejectionState.isOpen && !isWarAnalysisActive}
                onClose={() => {
                    setTradeRejectionState(prev => ({ ...prev, isOpen: false }));
                }}
                partnerCountry={tradeRejectionState.partnerCountry}
                tradeType={tradeRejectionState.tradeType}
                reason={tradeRejectionState.reason}
                customReason={tradeRejectionState.ekonomiNegara}
            />

            <ClosedTradeRejectionModal
                isOpen={closedTradeRejectionState.isOpen && !isWarAnalysisActive}
                onClose={() => {
                    setClosedTradeRejectionState(prev => ({ ...prev, isOpen: false }));
                }}
                partnerCountry={closedTradeRejectionState.partnerCountry}
                centralizationScore={closedTradeRejectionState.centralizationScore}
                averageNationalization={closedTradeRejectionState.averageNationalization}
                ideologyModifier={closedTradeRejectionState.ideologyModifier}
                religionModifier={closedTradeRejectionState.religionModifier}
                reasons={closedTradeRejectionState.reasons}
            />

            {/* Modal Menu Pilihan Bubarkan Massa */}
            <MenuBubarkanMassaModal
                isOpen={aparatConfirmState.isOpen && !isWarAnalysisActive}
                currentBudget={Number(countryDetail?.anggaran || 0)}
                onClose={() => {
                    setAparatConfirmState({ isOpen: false, notification: null });
                    if (!isDialogTerbukaOpen) {
                        setInboxModalOpen(true);
                    }
                }}
                onSelectOption={(selectedOption: DetailOpsiBubarkan) => {
                    const targetNotif = aparatConfirmState.notification;
                    setAparatConfirmState({ isOpen: false, notification: null });
                    executeAparatOption(targetNotif, selectedOption);
                }}
            />

            {/* Overlay Forum Dialog Terbuka (Paling depan dari seluruh UI: Navbar, BottomNav, dll.) */}
            {isDialogTerbukaOpen && !isWarAnalysisActive && (
                <div className="fixed inset-0 z-[99999999] overflow-hidden bg-[#081014]">
                    <DialogTerbukaMenu
                        currentBudget={Number(countryDetail?.anggaran || 0)}
                        countryDetail={countryDetail}
                        setCountryDetail={setCountryDetail}
                        onExecuteBubarkanOption={(option, onResult) => {
                            const demoNotif = notifications.find((item): item is NotificationMessage & DemonstrasiNotification =>
                                'tradeType' in item &&
                                item.tradeType === 'demonstrasi_rakyat' &&
                                !item.isHandled
                            ) || null;
                            executeAparatOption(demoNotif, option, onResult);
                        }}
                        onClose={() => {
                            setIsDialogTerbukaOpen(false);
                            if (dateTextRef.current && timeManagerRef.current) {
                                dateTextRef.current.textContent = timeManagerRef.current.getFormattedDate();
                            }
                            const pauseState = dialogPauseStateRef.current;
                            dialogPauseStateRef.current = null;
                            if (pauseState && !pauseState.wasPaused) {
                                isPausedRef.current = false;
                                setIsPaused(false);
                                timeManagerRef.current?.setPaused(false);
                            }
                        }}
                    />
                </div>
            )}
        </main>
    );
}
