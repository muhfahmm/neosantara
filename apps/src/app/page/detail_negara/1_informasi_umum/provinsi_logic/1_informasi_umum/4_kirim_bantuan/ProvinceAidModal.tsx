'use client';

import { useState } from 'react';
import { HandHeart } from 'lucide-react';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';

interface ProvinceAidItem {
  key: string;
  label: string;
}

interface ProvinceAidSector {
  id: string;
  label: string;
  items: ProvinceAidItem[];
}

interface ProvinceAidModalProps {
  targetCountry: string;
  provinceData?: Record<string, unknown> | null;
  provinceTension: number;
  onClose: () => void;
  onConfirm: (category: string, itemLabel: string) => void;
}

const AID_SECTORS: ProvinceAidSector[] = [
  {
    id: 'manufaktur',
    label: 'Manufaktur',
    items: [
      { key: 'pabrik_semikonduktor', label: 'Pabrik Semikonduktor' },
      { key: 'pabrik_mesin', label: 'Pabrik Mesin' },
      { key: 'pabrik_besi', label: 'Pabrik Besi' },
      { key: 'semen_beton', label: 'Pabrik Beton & Semen' },
      { key: 'kayu', label: 'Penggergajian Kayu' }
    ]
  },
  {
    id: 'peternakan',
    label: 'Peternakan',
    items: [
      { key: 'ayam_unggas', label: 'Peternakan Unggas' },
      { key: 'sapi_perah', label: 'Peternakan Sapi Perah' },
      { key: 'sapi_potong', label: 'Peternakan Sapi Potong' },
      { key: 'domba_kambing', label: 'Peternakan Domba & Kambing' }
    ]
  },
  {
    id: 'agrikultur',
    label: 'Agrikultur',
    items: [
      { key: 'padi', label: 'Padi' }, { key: 'gandum', label: 'Gandum' },
      { key: 'jagung', label: 'Jagung' }, { key: 'sayur', label: 'Sayur' },
      { key: 'umbi', label: 'Umbi' }, { key: 'kedelai', label: 'Kedelai' },
      { key: 'kelapa_sawit', label: 'Kelapa Sawit' }, { key: 'kopi', label: 'Kopi' },
      { key: 'teh', label: 'Teh' }, { key: 'kakao', label: 'Kakao' },
      { key: 'tebu', label: 'Tebu' }, { key: 'karet', label: 'Karet' }
    ]
  },
  {
    id: 'perikanan',
    label: 'Perikanan',
    items: [
      { key: 'udang', label: 'Udang' }, { key: 'ikan', label: 'Ikan' },
      { key: 'mutiara', label: 'Mutiara' }
    ]
  },
  {
    id: 'olahan_pangan',
    label: 'Olahan Pangan',
    items: [
      { key: 'air_mineral', label: 'Air Mineral' }, { key: 'gula', label: 'Gula' },
      { key: 'roti', label: 'Roti' }, { key: 'pengolahan_daging', label: 'Pengolahan Daging' },
      { key: 'mie_instan', label: 'Mie Instan' }, { key: 'minyak_goreng', label: 'Minyak Goreng' },
      { key: 'susu', label: 'Susu' }, { key: 'beras', label: 'Beras' }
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
  const { t } = useLanguage();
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
              <p className="text-sm text-[#B7D5CD]">{t('detail_negara_ai.province.targetLabel')}: {targetCountry}</p>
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
              {sector.label}
            </button>
          ))}
        </div>

        {selectedSector && selectedSector.availableItems.length > 0 ? (
          <div className="mb-5 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#B7D5CD]">
              {t('detail_negara_ai.province.chooseAidItem')} · {selectedSector.label}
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
                <span className="text-sm font-bold">{item.label}</span>
                <span className="text-xs text-[#B7D5CD]">
                  {t('detail_negara_ai.province.production')}: {Number(provinceData?.[item.key] ?? 0).toLocaleString()}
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
            onClick={() => selectedSector && selectedItem && onConfirm(selectedSector.label, selectedItem.label)}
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