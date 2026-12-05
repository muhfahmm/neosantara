"use client"
import { useGeopoliticsMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useGeopoliticsMenuTranslation";
import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, ThumbsDown, Search } from "lucide-react";
import { formatBribeCost } from "@/app/page/navigasi_menu/2_navigasi_bawah/7_geopolitik/1_PBB/2_keamanan_PBB/logic/keamananPBBUILogic";

interface CountryOption {
  id: number;
  name: string;
  iso: string;
  continent: string;
  isProposer?: boolean;
  isTarget?: boolean;
  isUser?: boolean;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  resolutionTitle?: string;
  countries: CountryOption[];
  userVote?: 'yes' | 'no' | 'abstain' | null;
  renderFlag: (iso: string | undefined, altName: string, size?: "sm" | "md") => React.ReactElement | null;
  onBribeCountry?: (countryIso: string, targetVote: 'yes' | 'no' | 'abstain' | 'veto') => void;
}

export default function ModalMenolak({
  isOpen,
  onClose,
  resolutionTitle,
  countries,
  userVote,
  renderFlag,
  onBribeCountry
}: Props) {
  const { language, pbb } = useGeopoliticsMenuTranslation();
  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => { setMounted(true); }, []);

  if (!isOpen || !mounted) return null;

  const filtered = countries.filter(c =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.continent.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isUserSameAsModal = userVote === 'no';
  const targetBribeVote = userVote || 'yes';

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center pt-[100px] sm:pt-[110px] lg:pt-[115px] pb-[16px] sm:pb-[20px] lg:pb-[20px] px-4 sm:px-8 pointer-events-none">
      <div className="modal-responsive-shell bg-root-canvas border border-root-danger/40 rounded-2xl overflow-hidden flex flex-col relative font-sans pointer-events-auto shadow-2xl shadow-black/50">
        
        {/* Header Modal Menolak */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-3 border-b border-root-danger/30 flex items-center justify-between bg-root-surface relative z-10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-root-danger/10 rounded-xl border border-root-danger/30">
              <ThumbsDown className="h-5 w-5 text-root-danger" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-root-danger tracking-tight leading-none uppercase flex items-center gap-2">
                {pbb("vote.council.noTitle")}
              </h3>
              <p className="text-[10px] font-bold uppercase tracking-widest text-root-muted mt-1">
                {resolutionTitle ? pbb("common.councilProposed", { title: resolutionTitle, count: countries.length }) : pbb("vote.totalCountries", { count: countries.length })}
              </p>
            </div>
          </div>
          <SharedModalCloseButton
            onClick={onClose}
            className="p-1.5 lg:p-2 rounded-xl border border-root-danger/30 bg-root-canvas text-root-muted hover:text-root-danger hover:border-root-danger transition-all cursor-pointer font-bold text-xs uppercase flex items-center gap-1 shadow-sm"
           appearance="custom">
            <span className="text-[10px] lg:text-xs font-semibold uppercase tracking-widest pl-1">{pbb("common.close")}</span>
            <X className="h-4 w-4" />
          </SharedModalCloseButton>
        </div>

        {/* Input Pencarian */}
        <div className="px-4 sm:px-6 py-2.5 bg-root-surface/80 border-b border-root-border flex items-center gap-2 shrink-0">
          <Search className="w-4 h-4 text-root-muted" />
          <input
            type="text"
            placeholder={pbb("common.searchCountry")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent text-xs text-root-text placeholder:text-root-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] w-full"
          />
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-root-canvas relative z-10 custom-scrollbar flex flex-col items-center">
          <div className="w-full">
            {filtered.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-root-muted font-medium text-sm">{pbb("common.noResults")}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 w-full">
                {filtered.map((country, index) => {
                  const borderStyle = country.isProposer
                    ? "border-2 border-root-accent shadow-md shadow-root-accent/20 bg-root-surface"
                    : country.isTarget
                    ? "border-2 border-root-danger shadow-md shadow-root-danger/20 bg-root-surface"
                    : country.isUser
                    ? "border-2 border-cyan-400 shadow-md shadow-cyan-500/20 bg-root-surface"
                    : "border border-root-border bg-root-surface/60 hover:border-root-danger/40 hover:bg-root-surface";

                  return (
                    <div
                      key={`${country.iso}-${index}`}
                      className={`p-3 rounded-xl flex items-center justify-between gap-3 transition-all ${borderStyle}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[11px] font-black text-root-danger/80 w-6 text-right shrink-0">
                          #{index + 1}
                        </span>
                        {renderFlag(country.iso, country.name, "md")}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="text-xs font-bold text-root-text truncate">
                              {country.name}
                            </h4>
                            {country.isProposer && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-root-accent/20 text-root-accent border border-root-accent/40">
                                {pbb("common.proposer")}
                              </span>
                            )}
                            {country.isTarget && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-root-danger/20 text-root-danger border border-root-danger/40">
                                {pbb("common.target")}
                              </span>
                            )}
                            {country.isUser && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-400/40">
                                👤 {pbb("resolution.yourVote")}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-root-muted font-medium">
                            {country.continent}
                          </p>
                        </div>
                      </div>

                      {/* Tombol Suap (Disembunyikan jika vote negara sama dengan vote user) */}
                      {!isUserSameAsModal && !country.isUser && (
                        <button
                          onClick={() => onBribeCountry && onBribeCountry(country.iso, targetBribeVote)}
                          className="px-2.5 py-1.5 bg-root-warning/10 hover:bg-root-warning/20 border border-root-warning/40 hover:border-root-warning text-root-warning rounded-lg text-[10px] font-bold tracking-wider uppercase transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {pbb("vote.bribeButton", { amount: formatBribeCost(country.name, language) })}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="px-6 py-2.5 bg-root-surface border-t border-root-border flex items-center justify-between text-[11px] font-bold text-root-muted shrink-0">
          <span>{pbb("common.voteCountCouncil", { count: countries.length, kind: pbb("common.reject") })}</span>
          <span className="text-root-danger uppercase">{pbb("common.statusReject")}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
