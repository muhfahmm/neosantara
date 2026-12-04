import { normalizeResearchLevels } from "../../researchCardLevelBonus";
import { isPremiumItemOwned } from "@/app/page/menus/shop/premiumItemsStorage";

export const KURSI_TETAP_DEWAN_PBB_RESEARCH_ID = "kursi_tetap_dewan_pbb";
export const KURSI_TETAP_DEWAN_PBB_LEGACY_ID = "kursi_dewan_keamanan";

/**
 * Memeriksa apakah suatu negara telah meneliti/membuka "Kursi Tetap Dewan Keamanan PBB"
 * atau memiliki item premium "Duduki Dewan Keamanan Tetap PBB".
 */
export function hasPermanentSecurityCouncilSeatResearch(
  countryDetail: Record<string, unknown> | null | undefined
): boolean {
  if (isPremiumItemOwned("un_permanent_seat")) return true;
  if (!countryDetail) return false;

  const completedResearch = Array.isArray(countryDetail.completed_research)
    ? (countryDetail.completed_research as string[])
    : [];

  return (
    completedResearch.includes(KURSI_TETAP_DEWAN_PBB_RESEARCH_ID) ||
    completedResearch.includes(KURSI_TETAP_DEWAN_PBB_LEGACY_ID)
  );
}
