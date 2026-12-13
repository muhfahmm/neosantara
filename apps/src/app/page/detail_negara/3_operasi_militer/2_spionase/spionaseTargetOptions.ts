import idSpionaseTranslations from '@/app/page/paused_menu/terjemahan_paused_menu/id/navigasi_menu/pertahanan_menu/spionase/spionase.json';

export const SPIONASE_TARGET_OPTIONS = [
  { id: 'militer' },
  { id: 'ekonomi' },
] as const;

export type SpionaseTargetId = typeof SPIONASE_TARGET_OPTIONS[number]['id'];

const LEGACY_SPIONASE_TARGET_IDS: Record<string, SpionaseTargetId> = {
  [idSpionaseTranslations.confirmation.targets.militer.label.trim().toLowerCase()]: 'militer',
  [idSpionaseTranslations.confirmation.targets.ekonomi.label.trim().toLowerCase()]: 'ekonomi',
};

export function normalizeSpionaseTargetId(value: unknown): SpionaseTargetId | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  return SPIONASE_TARGET_OPTIONS.find(option => option.id === normalized)?.id
    ?? LEGACY_SPIONASE_TARGET_IDS[normalized];
}
