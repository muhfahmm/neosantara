import idSabotaseTranslations from '@/app/page/paused_menu/terjemahan_paused_menu/id/navigasi_menu/pertahanan_menu/sabotase/sabotase.json';

export const SABOTASE_TARGET_OPTIONS = [
  { id: 'pabrik_militer' },
  { id: 'infrastruktur_energi' },
  { id: 'rantai_pasok' },
  { id: 'manufaktur' },
] as const;

export type SabotaseTargetId = typeof SABOTASE_TARGET_OPTIONS[number]['id'];

const LEGACY_SABOTASE_TARGET_IDS: Record<string, SabotaseTargetId> = {
  [idSabotaseTranslations.confirmation.targets.pabrik_militer.label.trim().toLowerCase()]: 'pabrik_militer',
  [idSabotaseTranslations.confirmation.targets.pabrik_militer.legacyLabel.trim().toLowerCase()]: 'pabrik_militer',
  [idSabotaseTranslations.confirmation.targets.infrastruktur_energi.label.trim().toLowerCase()]: 'infrastruktur_energi',
  [idSabotaseTranslations.confirmation.targets.rantai_pasok.label.trim().toLowerCase()]: 'rantai_pasok',
  [idSabotaseTranslations.confirmation.targets.manufaktur.label.trim().toLowerCase()]: 'manufaktur',
};

export function normalizeSabotaseTargetId(value: unknown): SabotaseTargetId | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  return SABOTASE_TARGET_OPTIONS.find(option => option.id === normalized)?.id
    ?? LEGACY_SABOTASE_TARGET_IDS[normalized];
}
