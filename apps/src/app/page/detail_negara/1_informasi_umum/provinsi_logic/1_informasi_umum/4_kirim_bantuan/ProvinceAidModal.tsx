'use client';

import { useState } from 'react';
import { HandHeart } from 'lucide-react';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

interface ProvinceAidItem {
  key: string;
  label: string;
}

interface ProvinceAidSector {
  id: string;
  items: ProvinceAidItem[];
}

interface ProvinceAidModalProps {
  targetCountry: string;
  provinceData?: Record<string, unknown> | null;
  provinceTension: number;
  onClose: () => void;
  onConfirm: (categoryId: string, itemKey: string) => void;
}

const AID_SECTORS: ProvinceAidSector[] = [
  {
    id: 'manufaktur',
    items: [
      { key: 'pabrik_semikonduktor', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.pabrik_semikonduktor.label' },
      { key: 'pabrik_mesin', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.pabrik_mesin.label' },
      { key: 'pabrik_besi', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.pabrik_besi.label' },
      { key: 'semen_beton', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.semen_beton.label' },
      { key: 'kayu', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.kayu.label' }
    ]
  },
  {
    id: 'peternakan',
    items: [
      { key: 'ayam_unggas', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.ayam_unggas.label' },
      { key: 'sapi_perah', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.sapi_perah.label' },
      { key: 'sapi_potong', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.sapi_potong.label' },
      { key: 'domba_kambing', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.domba_kambing.label' }
    ]
  },
  {
    id: 'agrikultur',
    items: [
      { key: 'padi', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.padi.label' },
      { key: 'gandum', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.gandum.label' },
      { key: 'jagung', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.jagung.label' },
      { key: 'sayur', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.sayur.label' },
      { key: 'umbi', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.umbi.label' },
      { key: 'kedelai', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.kedelai.label' },
      { key: 'kelapa_sawit', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.kelapa_sawit.label' },
      { key: 'kopi', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.kopi.label' },
      { key: 'teh', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.teh.label' },
      { key: 'kakao', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.kakao.label' },
      { key: 'tebu', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.tebu.label' },
      { key: 'karet', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.karet.label' }
    ]
  },
  {
    id: 'perikanan',
    items: [
      { key: 'udang', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.udang.label' },
      { key: 'ikan', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.ikan.label' },
      { key: 'mutiara', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.mutiara.label' }
    ]
  },
  {
    id: 'olahan_pangan',
    items: [
      { key: 'air_mineral', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.air_mineral.label' },
      { key: 'gula', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.gula.label' },
      { key: 'roti', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.roti.label' },
      { key: 'pengolahan_daging', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.pengolahan_daging.label' },
      { key: 'mie_instan', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.mie_instan.label' },
      { key: 'minyak_goreng', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.minyak_goreng.label' },
      { key: 'susu', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.susu.label' },
      { key: 'beras', label: 'detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilItems.beras.label' }
    ]
  }
];

export default function ProvinceAidModal({
  targetCountry,
  provinceData,
  provinceTension,
  onClose,
  onConfirm
}: ProvinceAidModalProps) {
  const { t, language } = useLanguage();
  const localizedTargetCountry = getLocalizedCountryName(targetCountry, language);
  const availableSectors = AID_SECTORS.map(sector => ({
    ...sector,
    availableItems: sector.items
  }));
  const [selectedSectorId, setSelectedSectorId] = useState(AID_SECTORS[0].id);
  const [selectedItemKey, setSelectedItemKey] = useState('');
  const selectedSector = availableSectors.find(sector => sector.id === selectedSectorId);
  const selectedItem = selectedSector?.availableItems.find(item => item.key === selectedItemKey);

  const selectSector = (sector: typeof availableSectors[number]) => {
    setSelectedSectorId(sector.id);
    setSelectedItemKey('');
  };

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
        aria-labelledby="province-aid-title"
        className="flex min-h-0 w-full flex-1 flex-col relative font-sans"
      >
        <RootInfoModalHeader
          title={t('detail_negara_ai.province.aidTitle')}
          titleId="province-aid-title"
          onClose={onClose}
          icon={<HandHeart />}
          size="compact"
          actions={
            <div className="text-right">
              <p className="text-sm text-[#B7D5CD]">{t('detail_negara_ai.province.targetLabel')}: {localizedTargetCountry}</p>
              <p className="mt-1 text-xs font-bold text-orange-300">
                {t('detail_negara_ai.tension')}: {provinceTension}
              </p>
            </div>
          }
        />

        <div className="province-action-modal-scroll-body flex-1 overflow-y-auto p-4 sm:p-5">
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {availableSectors.map(sector => (
            <button
              key={sector.id}
              type="button"
              disabled={sector.availableItems.length === 0}
              onClick={() => selectSector(sector)}
              className={`rounded-lg border px-3 py-2 text-xs font-black uppercase transition-colors ${
                selectedSectorId === sector.id
                  ? 'border-root-accent bg-root-accent/20 text-root-accent'
                  : 'border-root-accent/20 bg-root-canvas text-[#B7D5CD] hover:border-root-accent/50'
              }`}
            >
              {t(`detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilCategories.${sector.id}.title`)}
            </button>
          ))}
        </div>

        {selectedSector && selectedSector.availableItems.length > 0 ? (
          <div className="mb-5 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#B7D5CD]">
              {t('detail_negara_ai.province.chooseAidItem')} · {t(`detail_negara_ai.building.pembangunanSipilMiliter.catalog.civilCategories.${selectedSector.id}.title`)}
            </p>
            {selectedSector.availableItems.map(item => (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedItemKey(item.key)}
                className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left ${
                  selectedItemKey === item.key
                    ? 'border-root-accent bg-root-accent/15 text-root-accent'
                    : 'border-root-accent/20 bg-root-canvas text-white hover:border-root-accent/50'
                }`}
              >
                <span className="text-sm font-bold">{t(item.label)}</span>
                <span className="text-xs text-[#B7D5CD]">
                  {t('detail_negara_ai.province.production')}: {Number(provinceData?.[item.key] ?? 0).toLocaleString(language)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="mb-5 rounded-lg border border-white/10 bg-black/20 p-4 text-sm text-[#B7D5CD]">
            {t('detail_negara_ai.province.chooseAidSector')}
          </p>
        )}

        </div>
        <div className="shrink-0 border-t border-root-accent/20 bg-root-canvas p-4 sm:px-8">
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-root-accent/30 px-4 py-3 text-xs font-black uppercase text-root-accent hover:bg-root-accent/10"
          >
            {t('detail_negara_ai.common.cancel')}
          </button>
          <button
            type="button"
            disabled={!selectedSector || !selectedItem}
            onClick={() => selectedSector && selectedItem && onConfirm(selectedSector.id, selectedItem.key)}
            className="flex-1 rounded-lg bg-root-accent px-4 py-3 text-xs font-black uppercase text-root-canvas hover:bg-[#00D991] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('detail_negara_ai.province.sendAid')}
          </button>
        </div>
        </div>
      </div>
    </NotebookModalWrapper>
  );
}