'use client';

import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

interface MissionaryResultModalProps {
  targetCountry: string;
  succeeded: boolean;
  successChance: number;
  message: string;
  actionLabel: string;
  onClose: () => void;
}

export default function MissionaryResultModal({
  targetCountry,
  succeeded,
  successChance,
  message,
  actionLabel,
  onClose
}: MissionaryResultModalProps) {
  const { t, language } = useLanguage();
  const localizedTargetCountry = getLocalizedCountryName(targetCountry, language);
  const ResultIcon = succeeded ? CheckCircle2 : XCircle;
  const resultColor = succeeded ? 'text-root-accent' : 'text-red-400';

  return (
    <NotebookModalWrapper
      compact
      zIndexClass="z-[200001]"
      portalToRoot
      frameClassName="root-confirm-modal-frame province-action-modal-frame"
      hideWhenInfoModalOpen={false}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="missionary-result-header"
        className="w-full flex flex-col p-4 sm:p-5 font-sans text-white"
      >
        <RootInfoModalHeader
          title={`${t('detail_negara_ai.province.resultPrefix')} ${actionLabel}`}
          titleId="missionary-result-header"
          onClose={onClose}
          icon={<ResultIcon />}
          size="compact"
        />
        <div className="overflow-y-auto py-4 text-center">
          <ResultIcon className={`mx-auto mb-3 h-12 w-12 ${resultColor}`} aria-hidden="true" />
          <h3 className={`mb-2 text-lg font-black uppercase ${resultColor}`}>
            {actionLabel} {succeeded ? t('detail_negara_ai.province.succeeded') : t('detail_negara_ai.province.failed')}
          </h3>
          <p className="mb-4 text-sm text-[#B7D5CD]">
            {t('detail_negara_ai.province.actionResultSummary', { action: actionLabel, country: localizedTargetCountry })}
          </p>
          <div className="mb-5 rounded-xl border border-white/10 bg-black/20 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[#B7D5CD]">{t('detail_negara_ai.province.successChance')}</p>
            <p className="mt-1 text-2xl font-black text-root-accent">{successChance}%</p>
          </div>
          <p className="text-sm text-white">{message}</p>
        </div>
        <div className="mt-2 flex justify-end border-t border-root-accent/20 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-root-accent px-6 py-2 text-xs font-black uppercase tracking-widest text-root-canvas transition-colors hover:bg-[#00D991] sm:w-auto"
          >
            {t('detail_negara_ai.common.close')}
          </button>
        </div>
      </div>
    </NotebookModalWrapper>
  );
}