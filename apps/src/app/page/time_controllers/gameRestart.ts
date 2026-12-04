import { gameStateStorage } from '@/app/logic/gameStateStorage';
import { SimulationTimeManager } from './timeManager';
import { clearActiveResolutionsForSession } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/resolusiPBBUILogic';
import { clearActiveSecurityCouncilItems } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/keamananPBBUILogic';
import { clearReportedInvasionViolations } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/pbbWarSanctions';
import { clearExpelledOrganizationCountries } from '@/../../json/14_database_organisasi_internasional';
import { clearAllOrganizationMembershipData } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/3_organisasi_internasional/orgMembershipLogic';
import { clearActiveNpcCountrySimulationState } from '@/app/logic/npc_country_simulation/npcCountrySimulation';
import { clearAllRelationModifiers } from '../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import { clearPendingAiNews, clearStoredAiNews } from '@/app/logic/npc_ai_brain/core/aiNewsBridge';
import { clearActiveGameSessionSnapshot, clearPendingGameSave } from '@/app/logic/pendingGameSave';
import { saveRawPeacekeepersInTransit, saveStationedPeacekeepers } from '@/app/page/path_logic/peacekeeper/peacekeeperLogic';
import { setEconomicSanctionCounts } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/1_resolusi_PBB/logic/3_economicEmbargoLogic';
import { resetSecurityCouncilElectionSession } from '@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logika_anggota_tidak_tetap/securityCouncilElection';
import { resetNationalizationDiplomacySession } from '@/app/page/navigasi_menu/2_navigasi_bawah/4_ekonomi/7_sistem_ekonomi/logic/nationalizationLogic';

type RestartWindow = Window & {
    neosantara_player_country_detail?: Record<string, unknown> | null;
    neosantara_annexed_countries?: Record<string, unknown>;
    neosantara_country_color_overrides?: Record<string, string>;
    neosantara_city_owner?: Record<string, unknown>;
    neosantara_diplomacy_map_colors?: Record<string, string>;
    neosantara_province_religion_overrides?: Record<string, unknown>;
    neosantara_province_ideology_overrides?: Record<string, unknown>;
    neosantara_is_paused?: boolean;
    __neosantara_active_sync_save?: unknown;
};

export interface RestartOptions {
    timeManager: SimulationTimeManager | null;
    setIsPaused: (paused: boolean) => void;
    setSpeed: (speed: number) => void;
    reloadStats: () => Promise<void>;
    setCountryDetail?: (detail: Record<string, unknown> | null) => void;
    resetRuntimeState?: () => void;
    skipConfirm?: boolean;
}

/**
 * Handles resetting the game calendar and country statistics back to their initial values.
 */
export async function handleGameRestart(options: RestartOptions): Promise<void> {
    if (!options.skipConfirm) {
        const confirmRestart = window.confirm(
            "Apakah Anda yakin ingin mengatur ulang progres simulasi? Semua kemajuan waktu dan perubahan data akan dikembalikan ke awal."
        );
        if (!confirmRestart) return;
    }

    // 1. Reset Simulation Time Manager (Date, Pause, and Speed)
    if (options.timeManager) {
        options.timeManager.setPaused(true);
        options.timeManager.setSpeed(1);
        options.timeManager.resetDate();
    }
    options.setIsPaused(true);
    options.setSpeed(1);

    let pendingSaveCleanup: Promise<void> = Promise.resolve();
    let activeSessionCleanup: Promise<void> = Promise.resolve();

    if (typeof window !== 'undefined') {
        try {
            gameStateStorage.clearGameProgress();
            gameStateStorage.setItem('player_diamonds', '0');
            gameStateStorage.setItem('neosantara_player_xp', '0');
            window.dispatchEvent(new CustomEvent('player_diamonds_updated', { detail: { diamonds: 0 } }));
        } catch (error) {
            console.error('Gagal membersihkan atau menginisialisasi storage progres game:', error);
        }

        try {
            pendingSaveCleanup = clearPendingGameSave().catch(error => {
                console.error('Gagal membersihkan save sementara:', error);
            });
            activeSessionCleanup = clearActiveGameSessionSnapshot().catch(error => {
                console.error('Gagal membersihkan snapshot sesi aktif:', error);
            });
            sessionStorage.removeItem('programNuklirActive');
            sessionStorage.removeItem('program_nuklir_modal_open');
            sessionStorage.removeItem('icbm_detail_open');
            sessionStorage.removeItem('perang_nuklir_detail_open');
            sessionStorage.removeItem('dialog-terbuka-notification');
            sessionStorage.removeItem('presiden_simulator_load_save');
            sessionStorage.removeItem('presiden_simulator_returning_from_dialog');
            sessionStorage.removeItem('neosantara_covert_personnel');
            window.dispatchEvent(new CustomEvent('neosantara_covert_personnel_updated', { detail: { mataMata: 0, penyabot: 0 } }));
        } catch (error) {
            console.error('Gagal membersihkan session storage game:', error);
        }

        window.dispatchEvent(new CustomEvent('daily_reward_reset'));
        clearActiveResolutionsForSession();
        clearActiveSecurityCouncilItems();
        resetSecurityCouncilElectionSession();
        clearReportedInvasionViolations();
        clearExpelledOrganizationCountries();
        clearAllOrganizationMembershipData();
        clearActiveNpcCountrySimulationState();
        resetNationalizationDiplomacySession();
        clearAllRelationModifiers();
        setEconomicSanctionCounts({});
        saveStationedPeacekeepers([]);
        saveRawPeacekeepersInTransit([]);
        clearPendingAiNews();
        clearStoredAiNews();
        window.dispatchEvent(new CustomEvent('neosantara_reset_diplomacy_paths'));
        options.resetRuntimeState?.();

        try {
            const gameWindow = window as RestartWindow;
            gameWindow.neosantara_player_country_detail = null;
            gameWindow.neosantara_annexed_countries = {};
            gameWindow.neosantara_country_color_overrides = {};
            gameWindow.neosantara_city_owner = {};
            gameWindow.neosantara_diplomacy_map_colors = {};
            gameWindow.neosantara_province_religion_overrides = {};
            gameWindow.neosantara_province_ideology_overrides = {};
            gameWindow.neosantara_is_paused = true;
            gameWindow.__neosantara_active_sync_save = null;
            window.dispatchEvent(new CustomEvent('pbb_active_resolutions_updated'));
            window.dispatchEvent(new CustomEvent('map_territory_color_updated'));
            window.dispatchEvent(new CustomEvent('country_relations_updated'));
            window.dispatchEvent(new CustomEvent('reset_penelitian_selection'));
            window.dispatchEvent(new CustomEvent('achievements_state_updated', { detail: { claimed: {}, milestones: {}, baselines: {} } }));
            window.dispatchEvent(new CustomEvent('player_xp_updated', { detail: { xp: 0, added: 0 } }));
            window.dispatchEvent(new CustomEvent('player_diamonds_updated', { detail: { diamonds: 500 } }));
            window.dispatchEvent(new CustomEvent('mission_active_updated', { detail: { cardId: null } }));
            window.dispatchEvent(new CustomEvent('mission_claimable_updated', { detail: { claimableList: [] } }));
        } catch (error) {
            console.error('Gagal menyinkronkan event reset game:', error);
        }
    }

    // Drop the previous country state immediately so pending inbox and menu effects
    // cannot rehydrate progress while the baseline request is in flight.
    if (options.setCountryDetail) {
        options.setCountryDetail(null);
    }

    await Promise.all([pendingSaveCleanup, activeSessionCleanup]);

    try {
        await options.reloadStats();
        console.log('Game progress restarted successfully. All buildings and data restored to database defaults.');
    } catch (error) {
        console.error('Failed to reload country default stats on restart:', error);
    }
}
