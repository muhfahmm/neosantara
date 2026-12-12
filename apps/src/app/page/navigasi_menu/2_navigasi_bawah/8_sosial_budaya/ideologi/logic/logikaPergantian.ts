export interface ChangeIdeologyResult {
  success: boolean;
  newAnggaran: number;
}

export const IDEOLOGY_CHANGE_COST = 75000;

export function attemptChangeIdeology(currentAnggaran: number): ChangeIdeologyResult {
  const anggaran = Number(currentAnggaran) || 0;
  if (anggaran < IDEOLOGY_CHANGE_COST) {
    return {
      success: false,
      newAnggaran: anggaran,
    };
  }

  return {
    success: true,
    newAnggaran: anggaran - IDEOLOGY_CHANGE_COST,
  };
}
