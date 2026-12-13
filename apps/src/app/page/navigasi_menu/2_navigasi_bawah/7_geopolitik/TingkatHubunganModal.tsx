"use client"
import RootTable from "@/app/page/root_modals_design_menu/RootTable";

import { getRelationBadge } from '@/app/logic/relationTiers';
import React, { useEffect, useState } from "react";
import { Globe, Search, Info, Building2, ShieldCheck, ShieldAlert, Heart, Gift, Coins, Sparkles, ArrowRight } from "lucide-react";
import NotebookModalWrapper from "../NotebookModalWrapper";
import { COUNTRIES_DATA } from "@/app/page/map_system/map-data";
import { getRelationValue, hasEmbassy } from "../../../../../../../json/4_database_hubungan_antar_negara/relationsRegistry";
import getTradeAgreementsForCountry from "../../../../../../../json/9_database_mitra_perdagangan/tradeAgreementRegistry";
import { getEmbassiesForCountry } from "../../../../../../../json/6_database_kedutaan_besar/embassyRegistry";
import TingkatkanHubunganModal from "@/app/page/detail_negara/2_geopolitik/3_tingkatkan_hubungan/tingkatkanHubunganModals";
import BeriHadiahModal from "@/app/page/detail_negara/2_geopolitik/2_beri_hadiah/beriHadiahModals";
import MenuInfoButton from "../MenuInfoButton";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { rootBorderRadius } from "@/app/page/root_modals_design_menu/rootBorderRadius";
import { useGeopoliticsMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useGeopoliticsMenuTranslation";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import { ALL_COUNTRIES_TARGET } from "@/app/page/detail_negara/2_geopolitik/allCountriesTarget";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry?: any;
  countryDetail?: any;
  setCountryDetail?: (detail: any | ((prev: any) => any)) => void;
}

const normalizeContinent = (continent: any) => {
  if (typeof continent !== 'string') return 'Lainnya';
  const value = continent.trim().toLowerCase();
  if (value === 'asia') return 'Asia';
  if (value === 'africa' || value === 'afrika') return 'Africa';
  if (value === 'europe' || value === 'eropa') return 'Europe';
  if (value === 'north america' || value === 'amerika utara') return 'North America';
  if (value === 'south america' || value === 'amerika selatan') return 'South America';
  if (value === 'oceania' || value === 'oseania' || value === 'australia') return 'Oceania';
  return continent || 'Lainnya';
};

export default function TingkatHubunganModal({ isOpen, onClose, selectedCountry, countryDetail, setCountryDetail }: ModalProps) {
  const { language, relations } = useGeopoliticsMenuTranslation();
  // ═══════════════════════════════════════════════════════════════
  // ✅ SEMUA HOOKS DIDEKLARASIKAN DI SINI — JANGAN DIHAPUS
  // ═══════════════════════════════════════════════════════════════
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'no',
    direction: 'asc',
  });

  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [, setRelationRevision] = useState(0);

  // State untuk alur "Tingkatkan Hubungan Semua Negara"
  const [isPilihJalurOpen, setIsPilihJalurOpen] = useState(false);
  const [isTingkatkanUangOpen, setIsTingkatkanUangOpen] = useState(false);
  const [isBeriHadiahBarangOpen, setIsBeriHadiahBarangOpen] = useState(false);

  const localizedContinent = (continent: unknown) => {
    const normalized = normalizeContinent(continent);
    const keys: Record<string, string> = {
      Asia: 'asia',
      Africa: 'africa',
      Europe: 'europe',
      'North America': 'northAmerica',
      'South America': 'southAmerica',
      Oceania: 'oceania',
      Lainnya: 'other',
    };
    const key = keys[normalized];
    return key ? relations(`continents.${key}`) : normalized;
  };

  useEffect(() => {
    const refreshRelations = () => setRelationRevision(revision => revision + 1);
    window.addEventListener('country_relations_updated', refreshRelations);
    return () => window.removeEventListener('country_relations_updated', refreshRelations);
  }, []);

  if (!isOpen) return null;

  const playerCountryName = selectedCountry?.country || countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || "";
  const normPlayer = playerCountryName.toLowerCase().trim();

  const sqlDbEmbassies = getEmbassiesForCountry(playerCountryName);
  const directEmbassies = Array.isArray(countryDetail?.embassies) ? countryDetail.embassies : [];
  const removedEmbassies = Array.isArray(countryDetail?.removedEmbassies) ? countryDetail.removedEmbassies : [];
  const removedTradePartners = Array.isArray(countryDetail?.removedTradePartners) ? countryDetail.removedTradePartners : [];
  const customTradeAgreements = Array.isArray(countryDetail?.tradeAgreements) ? countryDetail.tradeAgreements : [];

  const activeTradeMitras: string[] = Array.isArray(customTradeAgreements)
    ? customTradeAgreements
      .filter((agreement: any) => {
        const normMitra = String(agreement.mitra || '').toLowerCase().trim();
        const isRemovedTrade = removedTradePartners.some((r: string) => String(r || '').toLowerCase().trim() === normMitra);
        const isRemovedEmbassy = removedEmbassies.some((r: string) => String(r || '').toLowerCase().trim() === normMitra);
        return !isRemovedTrade && !isRemovedEmbassy;
      })
      .map((agreement: any) => agreement.mitra)
    : [];

  const activeDirectEmbassies: string[] = directEmbassies
    .map((e: any) => e.mitra || e.nama_negara || e.name)
    .filter(Boolean);

  const allActiveEmbassyNames = Array.from(new Set([...sqlDbEmbassies, ...activeTradeMitras, ...activeDirectEmbassies])).filter(m => {
    const norm = m.toLowerCase().trim();
    return !removedEmbassies.some((r: string) => r.toLowerCase().trim() === norm);
  });

  const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};

  const allTargetCountries = COUNTRIES_DATA.filter((c) => {
    const raw = String(c.country || '');
    const norm = raw.toLowerCase().trim();
    const isoNorm = String(c.iso || '').toLowerCase().trim();
    if (norm === normPlayer) return false;
    const isAnnexed = Boolean(
      annexedStore[raw] ||
      annexedStore[norm] ||
      (isoNorm && annexedStore[isoNorm])
    );
    return !isAnnexed;
  }).map((c, idx) => {
    const relVal = getRelationValue(playerCountryName, c.country);
    const embassyExists = hasEmbassy(playerCountryName, c.country, allActiveEmbassyNames);
    return {
      no: idx + 1,
      name: c.country,
      iso: c.iso,
      continent: localizedContinent(c.continent),
      relation: relVal,
      hasEmbassy: embassyExists,
    };
  });

  const handleSort = (key: string) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const renderSortArrow = (key: string) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === 'asc' ? ' ▲' : ' ▼';
  };

  let rows = allTargetCountries;

  if (searchQuery.trim() !== '') {
    const q = searchQuery.toLowerCase();
    rows = rows.filter(
      (item) => item.name.toLowerCase().includes(q) ||
        getLocalizedCountryName(item.iso || item.name, language).toLowerCase().includes(q) ||
        item.continent.toLowerCase().includes(q)
    );
  }

  const sortedRows = [...rows].sort((a, b) => {
    const key = sortConfig.key as keyof typeof a;
    const aVal = a[key];
    const bVal = b[key];
    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return sortConfig.direction === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    } else {
      return sortConfig.direction === 'asc' ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    }
  });

  const countByCategory = {
    sangatBuruk: allTargetCountries.filter(c => c.relation >= 0 && c.relation <= 25).length,
    buruk: allTargetCountries.filter(c => c.relation >= 26 && c.relation <= 40).length,
    netral: allTargetCountries.filter(c => c.relation >= 41 && c.relation <= 65).length,
    baik: allTargetCountries.filter(c => c.relation >= 66 && c.relation <= 80).length,
    sangatBaik: allTargetCountries.filter(c => c.relation >= 81 && c.relation <= 100).length,
  };

  return (
    <>
      {!isLegendOpen && !isPilihJalurOpen && !isTingkatkanUangOpen && !isBeriHadiahBarangOpen && <NotebookModalWrapper onClose={onClose}>
        <div className="root-modal-util-b74379da23">

          <RootInfoModalHeader
            title={relations('menu.title')}
            onClose={onClose}
            icon={<Globe />}
            actions={
              <MenuInfoButton
                title={relations('menu.infoTitle')}
                description={relations('menu.infoDescription')}
              />
            }
            size="standard"
          />

          <div className="relative z-10 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-root-accent/20 bg-root-canvas px-4 py-2 sm:px-6">
            <button
              type="button"
              onClick={() => setIsLegendOpen(true)}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-root-accent/30 bg-root-canvas px-4 text-[10px] font-black uppercase tracking-wider text-root-accent transition-all hover:bg-root-accent/10"
            >
              <Info className="h-3.5 w-3.5" />
              {relations('toolbar.legend')}
            </button>
            <div className="flex min-w-[220px] flex-1 items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPilihJalurOpen(true)}
                aria-label={relations('toolbar.improveAllAria')}
                title={relations('toolbar.improveAllTitle')}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-root-accent/40 bg-root-surface text-root-accent shadow-sm transition-all hover:border-root-accent hover:bg-root-accent hover:text-root-canvas"
              >
                <Heart aria-hidden="true" className="h-4 w-4 fill-current" />
              </button>
              <div className={`relative w-full sm:max-w-64 ${rootBorderRadius.card}`}>
                <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-root-accent/60" />
                <input
                  type="search"
                  aria-label={relations('toolbar.searchAria')}
                  placeholder={relations('toolbar.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`h-9 w-full border border-root-accent/30 bg-[#051111] py-1 pl-8 pr-3 text-xs text-root-text placeholder-root-subtle transition-colors focus:border-root-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] ${rootBorderRadius.card}`}
                />
              </div>
            </div>
          </div>

          {/* BODY TABEL */}
          <div className="flex-1 min-h-0 flex flex-col p-6 bg-root-surface relative z-10">
            <div className="flex-1 min-h-0 bg-root-canvas border border-root-accent/20 rounded-xl overflow-hidden shadow-sm flex flex-col">
              <div className="flex-1 min-h-0 overflow-y-auto neon-scrollbar">
                <RootTable className="min-w-full table-auto border-separate border-spacing-0 text-left">
                  <thead className="sticky top-0 z-10 bg-root-canvas">
                    <tr className="border-b border-root-accent/20">
                      <th aria-label={relations('table.sortNumber')} aria-sort={sortConfig.key === 'no' ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="sticky top-0 z-10 bg-root-canvas px-3 py-2 border-b border-root-accent/20 text-center cursor-pointer hover:bg-root-accent/10 transition text-[9px] sm:text-[10px] text-root-accent font-black uppercase tracking-wider whitespace-nowrap w-14" onClick={() => handleSort('no')}>{relations('table.number')}{renderSortArrow('no')}</th>
                      <th aria-label={relations('table.sortCountry')} aria-sort={sortConfig.key === 'name' ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="sticky top-0 z-10 bg-root-canvas px-3 py-2 border-b border-root-accent/20 cursor-pointer hover:bg-root-accent/10 transition text-[9px] sm:text-[10px] text-root-accent font-black uppercase tracking-wider whitespace-nowrap" onClick={() => handleSort('name')}>{relations('table.country')}{renderSortArrow('name')}</th>
                      <th aria-label={relations('table.sortContinent')} aria-sort={sortConfig.key === 'continent' ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="sticky top-0 z-10 bg-root-canvas px-3 py-2 border-b border-root-accent/20 cursor-pointer hover:bg-root-accent/10 transition text-[9px] sm:text-[10px] text-root-accent font-black uppercase tracking-wider whitespace-nowrap" onClick={() => handleSort('continent')}>{relations('table.continent')}{renderSortArrow('continent')}</th>
                      <th aria-label={relations('table.sortEmbassies')} aria-sort={sortConfig.key === 'hasEmbassy' ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="sticky top-0 z-10 bg-root-canvas px-3 py-2 border-b border-root-accent/20 text-center cursor-pointer hover:bg-root-accent/10 transition text-[9px] sm:text-[10px] text-root-accent font-black uppercase tracking-wider whitespace-nowrap" onClick={() => handleSort('hasEmbassy')}>{relations('table.embassies')}{renderSortArrow('hasEmbassy')}</th>
                      <th aria-label={relations('table.sortRelation')} aria-sort={sortConfig.key === 'relation' ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className="sticky top-0 z-10 bg-root-canvas px-3 py-2 border-b border-root-accent/20 text-center cursor-pointer hover:bg-root-accent/10 transition text-[9px] sm:text-[10px] text-root-accent font-black uppercase tracking-wider whitespace-nowrap" onClick={() => handleSort('relation')}>{relations('table.relation')}{renderSortArrow('relation')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-root-accent/10">
                    {sortedRows.length === 0 ? (
                      <tr>
                        <td className="px-4 py-6 text-center text-sm font-bold text-root-subtle" colSpan={5}>
                          {relations('table.emptySearch', { query: searchQuery })}
                        </td>
                      </tr>
                    ) : (
                      sortedRows.map((row, index) => {
                        const { className } = getRelationBadge(row.relation);
                        const boundedRelation = Math.max(0, Math.min(100, Math.round(row.relation)));
                        const statusKey = boundedRelation <= 25 ? 'veryPoor'
                          : boundedRelation <= 40 ? 'poor'
                            : boundedRelation <= 65 ? 'neutral'
                              : boundedRelation <= 80 ? 'good'
                                : 'veryGood';
                        return (
                          <tr key={`${row.name}-${index}`} className="hover:bg-root-accent/5 transition-colors">
                            <td className="px-4 py-3 text-center text-xs font-bold text-root-subtle">{index + 1}</td>
                            <td className="px-4 py-3 text-xs font-bold text-root-text">
                              <div className="flex items-center gap-2">
                                {row.hasEmbassy ? (
                                  <Building2 className="w-4 h-4 text-root-accent shrink-0" />
                                ) : (
                                  <Building2 className="w-4 h-4 text-root-muted opacity-60 shrink-0" />
                                )}
                                <span>{getLocalizedCountryName(row.iso || row.name, language)}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs font-bold text-root-subtle">{row.continent}</td>
                            <td className="px-4 py-3 text-center text-xs font-bold">
                              {row.hasEmbassy ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-root-accent/15 text-root-accent border border-root-accent/30 text-[11px] font-bold">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {relations('table.embassyPresent')}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-root-canvas text-root-muted border border-root-accent/20 text-[11px] font-medium">
                                  <ShieldAlert className="w-3.5 h-3.5 opacity-60" />
                                  {relations('table.embassyAbsent')}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center text-xs font-bold">
                              <span className={`inline-block px-3 py-0.5 rounded-md border font-black text-xs shadow-sm ${className}`}>
                                {row.relation} - {relations(`statuses.${statusKey}`)}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </RootTable>
              </div>
            </div>
          </div>
        </div>
      </NotebookModalWrapper>}

      {/* MODAL LEGENDA */}
      {isLegendOpen && (
        <NotebookModalWrapper
          onClose={() => setIsLegendOpen(false)}
          zIndexClass="z-[70]"
          contentSized={true}
          frameClassName="menu-info-content-sized-frame"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="relation-legend-title"
            className="root-modal-util-b74379da23 menu-info-content-sized-dialog"
          >
            <RootInfoModalHeader
              title={relations('legend.title')}
              titleId="relation-legend-title"
              onClose={() => setIsLegendOpen(false)}
              icon={<Info />}
              size="standard"
            />

            <div className="root-info-modal-content min-h-0 space-y-3 bg-root-surface p-4 sm:p-5">
              <div className="flex items-center justify-between border-b border-root-accent/15 pb-2">
                <span className="text-xs font-bold text-root-text">0 - 25</span>
                <div className="flex items-center gap-3">
                  <span className="inline-block px-3 py-1 rounded-md bg-red-500/15 text-red-400 border border-red-500/30 font-bold text-xs">{relations('statuses.veryPoor')}</span>
                  <span className="text-xs font-semibold text-root-subtle w-20 text-right">{relations('legend.countryCount', { count: countByCategory.sangatBuruk })}</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-root-accent/15 pb-2">
                <span className="text-xs font-bold text-root-text">26 - 40</span>
                <div className="flex items-center gap-3">
                  <span className="inline-block px-3 py-1 rounded-md bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold text-xs">{relations('statuses.poor')}</span>
                  <span className="text-xs font-semibold text-root-subtle w-20 text-right">{relations('legend.countryCount', { count: countByCategory.buruk })}</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-root-accent/15 pb-2">
                <span className="text-xs font-bold text-root-text">41 - 65</span>
                <div className="flex items-center gap-3">
                  <span className="inline-block px-3 py-1 rounded-md bg-yellow-500/15 text-yellow-400 border border-yellow-500/30 font-bold text-xs">{relations('statuses.neutral')}</span>
                  <span className="text-xs font-semibold text-root-subtle w-20 text-right">{relations('legend.countryCount', { count: countByCategory.netral })}</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-root-accent/15 pb-2">
                <span className="text-xs font-bold text-root-text">66 - 80</span>
                <div className="flex items-center gap-3">
                  <span className="inline-block px-3 py-1 rounded-md bg-green-500/15 text-green-400 border border-green-500/30 font-bold text-xs">{relations('statuses.good')}</span>
                  <span className="text-xs font-semibold text-root-subtle w-20 text-right">{relations('legend.countryCount', { count: countByCategory.baik })}</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-root-accent/15 pb-2">
                <span className="text-xs font-bold text-root-text">81 - 100</span>
                <div className="flex items-center gap-3">
                  <span className="inline-block px-3 py-1 rounded-md bg-root-accent/15 text-root-accent border border-root-accent/30 font-bold text-xs">{relations('statuses.veryGood')}</span>
                  <span className="text-xs font-semibold text-root-subtle w-20 text-right">{relations('legend.countryCount', { count: countByCategory.sangatBaik })}</span>
                </div>
              </div>
            </div>

          </div>
        </NotebookModalWrapper>
      )}

      {/* MODAL PILIH JALUR */}
      {isPilihJalurOpen && (
        <NotebookModalWrapper
          onClose={() => setIsPilihJalurOpen(false)}
          contentSized={true}
          frameClassName="menu-info-content-sized-frame"
        >
          <div className="root-modal-util-b74379da23 menu-info-content-sized-dialog">

            <RootInfoModalHeader
              title={relations('diplomacy.choosePath')}
              onClose={() => setIsPilihJalurOpen(false)}
              icon={<Sparkles />}
              size="standard"
            />

            <div className="root-info-modal-content min-h-0 bg-root-surface relative z-10 p-6 sm:p-8 flex flex-col items-center justify-center">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6 w-full max-w-3xl">
                <button
                  type="button"
                  onClick={() => {
                    setIsPilihJalurOpen(false);
                    setIsTingkatkanUangOpen(true);
                  }}
                  className="group flex flex-col items-center justify-center text-center p-6 sm:p-8 rounded-2xl border border-root-accent/30 bg-root-canvas hover:bg-root-accent/10 hover:border-root-accent transition-all cursor-pointer shadow-sm min-h-[160px] sm:min-h-[180px]"
                >
                  <div className="p-4 bg-root-accent/10 rounded-2xl border border-root-accent/30 mb-3 group-hover:bg-root-accent transition-all">
                    <Coins className="h-8 w-8 sm:h-10 sm:w-10 text-root-accent group-hover:text-root-canvas transition-colors" />
                  </div>
                  <h4 className="text-base sm:text-lg font-black text-root-accent uppercase tracking-wide">
                    {relations('diplomacy.moneyPath')}
                  </h4>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPilihJalurOpen(false);
                    setIsBeriHadiahBarangOpen(true);
                  }}
                  className="group flex flex-col items-center justify-center text-center p-6 sm:p-8 rounded-2xl border border-root-accent/30 bg-root-canvas hover:bg-root-accent/10 hover:border-root-accent transition-all cursor-pointer shadow-sm min-h-[160px] sm:min-h-[180px]"
                >
                  <div className="p-4 bg-root-accent/10 rounded-2xl border border-root-accent/30 mb-3 group-hover:bg-root-accent transition-all">
                    <Gift className="h-8 w-8 sm:h-10 sm:w-10 text-root-accent group-hover:text-root-canvas transition-colors" />
                  </div>
                  <h4 className="text-base sm:text-lg font-black text-root-accent uppercase tracking-wide">
                    {relations('diplomacy.commodityGiftPath')}
                  </h4>
                </button>
              </div>
            </div>

          </div>
        </NotebookModalWrapper>
      )}

      {/* MODAL TINGKATKAN HUBUNGAN (JALUR UANG) */}
      <TingkatkanHubunganModal
        isOpen={isTingkatkanUangOpen}
        countryName={ALL_COUNTRIES_TARGET}
        playerCountryDetail={countryDetail}
        setPlayerCountryDetail={setCountryDetail}
        onClose={() => setIsTingkatkanUangOpen(false)}
        onConfirm={(amount, gained) => {
          console.log(`Increase relations with all countries -> ${amount} NEO (+${gained} levels)`);
        }}
      />

      {/* MODAL BERI HADIAH (JALUR HADIAH) */}
      <BeriHadiahModal
        isOpen={isBeriHadiahBarangOpen}
        countryName={ALL_COUNTRIES_TARGET}
        playerCountryDetail={countryDetail}
        setCountryDetail={setCountryDetail}
        onClose={() => setIsBeriHadiahBarangOpen(false)}
        onConfirm={() => {
          console.log(`Gifted commodities to Semua country successfully`);
        }}
      />
    </>
  );
}