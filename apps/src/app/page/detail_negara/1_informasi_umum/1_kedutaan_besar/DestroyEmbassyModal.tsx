"use client";
import RootConfirmModal from "@/app/page/root_modals_design_menu/RootConfirmModal";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
interface DestroyEmbassyModalProps {
  isOpen: boolean;
  countryName?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export default function DestroyEmbassyModal({ isOpen, countryName, onClose, onConfirm }: DestroyEmbassyModalProps) {
  const { t, language } = useLanguage();
  const localizedCountryName = getLocalizedCountryName(countryName, language);
  return (
    <RootConfirmModal
      isOpen={isOpen}
      title={t("detail_negara_ai.embassy.destroyTitle")}
      onClose={onClose}
      onConfirm={onConfirm}
      confirmLabel={t("detail_negara_ai.embassy.destroyConfirm")}
      isDestructive
      footerBorderClassName="border-rose-500/20"
    >
      <p className="text-sm sm:text-base text-root-text mb-6 leading-relaxed">
        {t("detail_negara_ai.embassy.destroyPrompt", { country: localizedCountryName })}
      </p>
    </RootConfirmModal>
  );
}