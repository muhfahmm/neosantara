export interface ChangeReligionResult {
  success: boolean;
  newAnggaran: number;
}

export const RELIGION_CHANGE_COST = 50000;

export function attemptChangeReligion(currentAnggaran: number): ChangeReligionResult {
  const anggaran = Number(currentAnggaran) || 0;
  if (anggaran < RELIGION_CHANGE_COST) {
    return {
      success: false,
      newAnggaran: anggaran,
    };
  }

  return {
    success: true,
    newAnggaran: anggaran - RELIGION_CHANGE_COST,
  };
}
