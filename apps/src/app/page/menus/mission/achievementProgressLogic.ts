import { gameStateStorage } from '@/app/logic/gameStateStorage';

export const LOCAL_STORAGE_ACHIEVEMENTS_KEY = 'neosantara_achievements_state';

export function clearAchievementProgressData(): void {
  if (typeof window === 'undefined') return;
  try {
    gameStateStorage.removeItem(LOCAL_STORAGE_ACHIEVEMENTS_KEY);
    gameStateStorage.removeItem('neosantara_player_xp');
    window.dispatchEvent(new CustomEvent('achievements_state_updated', {
      detail: { claimed: {}, milestones: {}, baselines: {} }
    }));
    window.dispatchEvent(new CustomEvent('player_xp_updated', { detail: { xp: 0, added: 0 } }));
  } catch {}
}
