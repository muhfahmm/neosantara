export interface PlayerNuclearState {
  programNuklirActive: boolean;
  icbm: number;
  icbm_jumlah: number;
  icbm_status: boolean;
  icbmBuildTask: unknown | null;
  icbm_consumed: number;
  ongoingConstructions: unknown[];
}

export function getPlayerNuclearState(
  countryData: Record<string, unknown>,
  resetProgress: boolean,
): PlayerNuclearState {
  const ongoingConstructions = Array.isArray(countryData.ongoingConstructions)
    ? countryData.ongoingConstructions
    : [];
  const icbmCount = Number(countryData.icbm_jumlah ?? countryData.icbm ?? 0);

  if (resetProgress) {
    return {
      programNuklirActive: false,
      icbm: 0,
      icbm_jumlah: 0,
      icbm_status: false,
      icbmBuildTask: null,
      icbm_consumed: 0,
      ongoingConstructions: ongoingConstructions.filter(construction =>
        !construction ||
        typeof construction !== 'object' ||
        !('buildingKey' in construction) ||
        construction.buildingKey !== 'program_nuklir'
      ),
    };
  }

  return {
    programNuklirActive: Boolean(countryData.programNuklirActive),
    icbm: Number(countryData.icbm ?? icbmCount),
    icbm_jumlah: icbmCount,
    icbm_status: Boolean(countryData.icbm_status ?? icbmCount > 0),
    icbmBuildTask: countryData.icbmBuildTask ?? null,
    icbm_consumed: Number(countryData.icbm_consumed || 0),
    ongoingConstructions,
  };
}
