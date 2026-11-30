// mitra/mitraModalsMenu.tsx

"use client"

import React, { useState } from "react";
import { Handshake, ChevronRight, Globe, Plus } from "lucide-react";
import MitraDetailModals from "./mitraDetailModals";
import ConfirmRemoveTradeModal from "./ConfirmRemoveTradeModal";
import TambahMitraBaru from "./tambahMitraBaru";
import { COUNTRIES_DATA } from "../../../../../map_system/map-data";
import NotebookModalWrapper from "../../../NotebookModalWrapper";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { rootModalTypography } from "@/app/page/root_modals_design_menu/rootModalTypography";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

export interface TradePartner {
  id: number;
  nama_negara: string;
  region: string;
  status_hubungan: string; 
  total_nilai_dagang?: number;
  jenis_perjanjian?: string; 
}

interface MitraModalsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  partners: TradePartner[];
  onOpenBeli?: (partner: TradePartner) => void;
  onOpenJual?: (partner: TradePartner) => void;
  onOpenCountryDetail?: (countryName: string) => void;
  onRemoveConfirmationOpenChange?: (isOpen: boolean) => void;
  onRemovePartner?: (partnerId: number) => void;
  onAddPartner?: (countryName: string, region: string) => void;
  currentUserCountry?: string;
  countryDetail?: any;
}

export default function MitraModalsMenu({ 
  isOpen, 
  onClose, 
  partners,
  onOpenBeli,
  onOpenJual,
  onOpenCountryDetail,
  onRemoveConfirmationOpenChange,
  onRemovePartner,
  onAddPartner,
  currentUserCountry = "Amerika serikat",
  countryDetail,
}: MitraModalsMenuProps) {
  const { language, t } = useLanguage();
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [selectedPartner, setSelectedPartner] = useState<TradePartner | null>(null);
  const [isRemoveConfirmOpen, setIsRemoveConfirmOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TradePartner | null>(null);
  const [isTambahOpen, setIsTambahOpen] = useState(false);

  const getFlagEmoji = (countryName: string) => {
    const matched = COUNTRIES_DATA.find(c => c.country.toLowerCase().trim() === countryName.toLowerCase().trim());
    if (!matched || !matched.iso) return "";
    const codePoints = matched.iso.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  };

  if (!isOpen && !isRemoveConfirmOpen) return null;

  const handleBeli = (partner: TradePartner) => {
    setIsDetailOpen(false);
    if (onOpenBeli) onOpenBeli(partner);
  };

  const handleJual = (partner: TradePartner) => {
    setIsDetailOpen(false);
    if (onOpenJual) onOpenJual(partner);
  };

  const handleOpenCountryDetail = (partner: TradePartner) => {
    onClose();
    onOpenCountryDetail?.(partner.nama_negara);
  };

  return (
    <>
      <MitraDetailModals
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        partner={selectedPartner}
        onBeli={handleBeli}
        onJual={handleJual}
      />

      {isOpen && !isDetailOpen && (
        <NotebookModalWrapper onClose={onClose} zIndexClass="z-[80]">
          <div className="root-modal-util-b74379da23 min-w-0">
            <RootInfoModalHeader
              title={t("navigation_economy_trade.partners.title")}
              onClose={onClose}
              size="standard"
              icon={<Handshake aria-hidden="true" />}
            />

            <div className="root-no-scrollbar-glow min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 relative z-10 neon-scrollbar">
              {partners.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-root-subtle">
                  <Globe className="h-12 w-12 mb-3 opacity-30 text-root-accent" />
                  <p className="text-sm font-bold text-root-text">{t("navigation_economy_trade.partners.emptyTitle")}</p>
                  <p className={`${rootModalTypography.body} break-words`}>{t("navigation_economy_trade.partners.emptyDescription")}</p>
                </div>
              ) : null}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {partners.map((partner, idx) => (
                    <div 
                      key={idx}
                      className="bg-root-canvas border border-root-accent/20 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all hover:border-root-accent/50"
                    >
                      <div className="flex-1 flex items-center gap-3">
                        {/* Flag Image Rendering */}
                        {(() => {
                          const matched = COUNTRIES_DATA.find(c => c.country.toLowerCase().trim() === partner.nama_negara.toLowerCase().trim());
                          const iso = matched?.iso;
                          if (!iso || iso.length !== 2) {
                            return (
                              <div className="w-8 h-5 rounded-sm bg-root-surface border border-root-accent/20 flex-shrink-0" />
                            );
                          }
                          return (
                            <div className="w-8 h-5 rounded-sm overflow-hidden border border-root-accent/30 flex-shrink-0 bg-root-surface relative">
                              <img
                                src={`/images/flags/${iso.toLowerCase()}.png`}
                                alt={partner.nama_negara}
                                className="w-full h-full object-cover absolute inset-0"
                              />
                            </div>
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <h4 className="min-w-0 break-words text-sm font-black text-root-text uppercase">{getLocalizedCountryName(partner.nama_negara, language)}</h4>
                            {partner.jenis_perjanjian && partner.jenis_perjanjian.trim().toLowerCase() !== "perdagangan" && (
                              <span className="px-2 py-0.5 bg-root-accent/10 text-root-accent border border-root-accent/30 rounded-full text-[8px] font-bold uppercase tracking-wider">
                                {partner.jenis_perjanjian}
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider
                              ${partner.status_hubungan === 'Aktif' ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30' : 
                                partner.status_hubungan === 'Pasif' ? 'bg-amber-950/40 text-amber-400 border border-amber-500/30' : 
                                'bg-root-surface text-root-subtle border border-root-subtle/30'}`}>
                              {partner.status_hubungan === "Aktif"
                                ? t("navigation_economy_trade.partners.active")
                                : partner.status_hubungan === "Pasif"
                                  ? t("navigation_economy_trade.partners.passive")
                                  : partner.status_hubungan}
                            </span>
                          </div>
                          {partner.region.trim().toLowerCase() !== "internasional" && (
                            <p className="break-words text-[10px] text-root-subtle font-semibold flex items-center gap-1">
                              {partner.region}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        {partner.total_nilai_dagang !== undefined && (
                          <div className="text-right">
                            <p className="text-[9px] text-root-subtle uppercase">{t("navigation_economy_trade.partners.tradeValue")}</p>
                            <p className="text-xs font-black text-root-accent">{partner.total_nilai_dagang.toLocaleString(language, { maximumFractionDigits: 2 })} NEO</p>
                          </div>
                        )}
                        <div className="flex items-center gap-3">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setRemoveTarget(partner);
                              setIsRemoveConfirmOpen(true);
                              onRemoveConfirmationOpenChange?.(true);
                              onClose();
                            }}
                            className="px-3 py-2 rounded-lg border border-rose-500/40 text-rose-400 bg-rose-950/30 hover:bg-rose-600 hover:text-white text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer"
                          >
                            {t("navigation_economy_trade.partners.remove")}
                          </button>
                          <button
                            type="button"
                            aria-label={`${t("navigation_economy_trade.partners.title")}: ${getLocalizedCountryName(partner.nama_negara, language)}`}
                            title={getLocalizedCountryName(partner.nama_negara, language)}
                            onClick={() => handleOpenCountryDetail(partner)}
                            className="rounded p-1 text-root-subtle hover:text-root-accent transition-all cursor-pointer"
                          >
                            <ChevronRight aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                ))}
                <button
                  type="button"
                  onClick={() => setIsTambahOpen(true)}
                  className="bg-root-canvas border border-dashed border-root-accent/30 hover:border-root-accent p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-center gap-3 transition-all hover:bg-root-accent/5 cursor-pointer min-h-[80px]"
                >
                  <div className="p-2 rounded-full bg-root-accent/10 border border-root-accent/30">
                    <Plus className="h-6 w-6 text-root-accent" />
                  </div>
                  <span className="text-sm font-black text-root-accent uppercase tracking-wider">{t("navigation_economy_trade.partners.add")}</span>
                </button>
              </div>
            </div>
          </div>
        </NotebookModalWrapper>
      )}
      <ConfirmRemoveTradeModal
        isOpen={isRemoveConfirmOpen}
        partnerName={removeTarget ? getLocalizedCountryName(removeTarget.nama_negara, language) : null}
        onClose={() => {
          setIsRemoveConfirmOpen(false);
          setRemoveTarget(null);
          onRemoveConfirmationOpenChange?.(false);
        }}
        onConfirm={() => {
          if (removeTarget && onRemovePartner) onRemovePartner(removeTarget.id);
          setIsRemoveConfirmOpen(false);
          setRemoveTarget(null);
        }}
      />

      <TambahMitraBaru
        isOpen={isTambahOpen}
        onClose={() => setIsTambahOpen(false)}
        currentUserCountry={currentUserCountry}
        partners={partners}
        countryDetail={countryDetail}
        onAddPartner={(name, region) => {
          if (onAddPartner) onAddPartner(name, region);
          setIsTambahOpen(false);
        }}
      />
    </>
  );
}