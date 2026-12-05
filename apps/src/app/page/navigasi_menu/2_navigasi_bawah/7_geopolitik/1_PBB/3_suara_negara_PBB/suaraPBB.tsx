"use client"
import RootTable from "@/app/page/root_modals_design_menu/RootTable";
import React, { useEffect, useMemo, useState } from "react";
import { Vote, Search } from "lucide-react";
import { COUNTRIES_DATA } from "../../../../../map_system/map-data";
import { STATIC_PBB_VOTES } from "./staticVoteData";
import { fetchAllCountryProfilesFromDb, type CountryProfile } from "@/../../json/semua_fitur_negara/0_profiles";
import { applyCatholicVoteBonus } from "../../../../../bonus_logic/agama_bonus_logic/katolik";
import {
  applyKerjaSamaRegionalToFlatBonus,
  getLigaArabUNVoteBonus,
  getSuaraPBBResearchBonus,
} from "@/app/page/bonus_logic";
import { useGeopoliticsMenuTranslation } from "@/app/page/paused_menu/terjemahan_paused_menu/useGeopoliticsMenuTranslation";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";

interface CountryVoteRow {
  name_id: string;
  iso?: string;
  un_vote: number;
}

const normalizeName = (value?: string) => {
  if (!value) return "";
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
};

const renderFlag = (iso?: string, fallbackName?: string) => {
  if (!iso || iso.length !== 2) {
    return <span className="inline-block h-4 w-6 rounded-sm bg-slate-200 text-center text-[10px] leading-4">🏳️</span>;
  }

  const code = iso.toLowerCase();
  return (
    <img
      src={`/images/flags/${code}.png`}
      alt={fallbackName || code}
      className="h-4 w-6 rounded-sm object-cover"
      onError={(event) => {
        const img = event.currentTarget as HTMLImageElement;
        img.src = "/images/flags/un.png";
      }}
    />
  );
};

export default function SuaraPBB({ countryDetail }: { countryDetail?: any }) {
  const { language, pbb } = useGeopoliticsMenuTranslation();
  const [searchQuery, setSearchQuery] = useState("");
  const [countryProfiles, setCountryProfiles] = useState<CountryProfile[]>([]);

  useEffect(() => {
    let isCurrent = true;
    fetchAllCountryProfilesFromDb().then(profiles => {
      if (isCurrent) setCountryProfiles(profiles);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  const countryVotes = useMemo<CountryVoteRow[]>(() => {
    const byName = new Map<string, string>();
    const religionByName = new Map<string, string>();
    for (const country of COUNTRIES_DATA) {
      const normalized = normalizeName(country.country);
      if (normalized) {
        byName.set(normalized, country.iso?.toLowerCase() || "");
      }
    }
    for (const profile of countryProfiles) {
      const normalized = normalizeName(profile.name_id);
      if (normalized) religionByName.set(normalized, profile.religion);
    }

    const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};
    const playerCountryName = countryDetail?.country || countryDetail?.nama_negara || "";
    const normalizedPlayerName = normalizeName(playerCountryName);

    // Map awal dari STATIC_PBB_VOTES
    const baseVotes = new Map<string, CountryVoteRow>();
    STATIC_PBB_VOTES.forEach((entry) => {
      const norm = normalizeName(entry.name_id);
      const iso = byName.get(norm);
      const religion = religionByName.get(norm);
      const catholicBonus = applyCatholicVoteBonus(entry.un_vote, religion);
      const baseArabLeagueBonus = getLigaArabUNVoteBonus(entry.name_id);
      const arabLeagueBonus = normalizeName(entry.name_id) === normalizedPlayerName
        ? applyKerjaSamaRegionalToFlatBonus(baseArabLeagueBonus, countryDetail)
        : baseArabLeagueBonus;
      const researchVoteBonus = normalizeName(entry.name_id) === normalizedPlayerName
        ? getSuaraPBBResearchBonus(countryDetail)
        : 0;
      baseVotes.set(entry.name_id, {
        name_id: entry.name_id,
        iso,
        un_vote: catholicBonus + arabLeagueBonus + researchVoteBonus,
      });
    });

    // Proses pengalihan & penjumlahan suara untuk negara yang dianeksasi
    // annexedStore format: { [targetCountryName]: { attackerCountry: string } }
    const annexedTargets = new Set<string>();

    Object.entries(annexedStore).forEach(([targetKey, data]: [string, any]) => {
      if (!data || !data.attackerCountry) return;

      // Temukan nama asli penyerang dan target
      const targetNorm = normalizeName(targetKey);
      const attackerName = data.attackerCountry;
      const attackerNorm = normalizeName(attackerName);

      // Cari entry target di baseVotes
      let foundTargetKey: string | null = null;
      let targetVoteVal = 0;

      for (const [key, val] of baseVotes.entries()) {
        if (normalizeName(key) === targetNorm || (val.iso && val.iso.toLowerCase() === targetNorm)) {
          foundTargetKey = key;
          targetVoteVal = val.un_vote;
          break;
        }
      }

      if (foundTargetKey && !annexedTargets.has(foundTargetKey)) {
        annexedTargets.add(foundTargetKey);

        // Tambahkan suara target ke penyerang
        let foundAttackerKey: string | null = null;
        for (const [key] of baseVotes.entries()) {
          if (normalizeName(key) === attackerNorm) {
            foundAttackerKey = key;
            break;
          }
        }

        if (foundAttackerKey) {
          const attackerEntry = baseVotes.get(foundAttackerKey)!;
          baseVotes.set(foundAttackerKey, {
            ...attackerEntry,
            un_vote: attackerEntry.un_vote + targetVoteVal
          });
        }
      }
    });

    // Filter out target yang sudah dianeksasi
    return Array.from(baseVotes.values())
      .filter((entry) => !annexedTargets.has(entry.name_id))
      .sort((a, b) => (b.un_vote ?? 0) - (a.un_vote ?? 0));
  }, [countryProfiles, countryDetail]);

  const filteredVotes = useMemo(() => {
    if (!searchQuery.trim()) return countryVotes;
    const q = searchQuery.toLowerCase().trim();
    return countryVotes.filter(item =>
      item.name_id.toLowerCase().includes(q) ||
      getLocalizedCountryName(item.iso || item.name_id, language).toLowerCase().includes(q)
    );
  }, [countryVotes, searchQuery, language]);

  return (
    <div className="bg-root-canvas border border-root-accent/20 p-6 rounded-xl shadow-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-root-accent/15 mb-4">
        <div className="flex items-center gap-3">
          <Vote className="h-5 w-5 text-root-accent" />
          <h4 className="text-sm font-black text-root-text uppercase tracking-wide">{pbb("countryVotes.title")}</h4>
        </div>

        <div className="flex items-center gap-3">
          {/* Search Input Bar */}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-root-accent/60" />
            <input
              type="text"
              placeholder={pbb("common.search")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-root-canvas border border-root-accent/30 rounded-lg pl-8 pr-3 py-1 text-xs text-root-text placeholder-root-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] focus:border-root-accent transition-colors"
            />
          </div>
          <div className="text-[10px] font-black uppercase tracking-widest text-root-subtle whitespace-nowrap">
            {pbb("common.registeredCountries", { count: filteredVotes.length })}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[450px] overflow-y-auto neon-scrollbar">
        <RootTable className="w-full text-xs border-collapse">
          <thead className="bg-root-canvas border-b border-root-accent/20 sticky top-0 z-10">
            <tr>
              {/* ✅ KOLOM NOMOR BARU */}
              <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-center text-[9px] sm:text-[10px] font-black text-root-accent uppercase tracking-wider whitespace-nowrap w-12">{pbb("countryVotes.number")}</th>
              <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-left text-[9px] sm:text-[10px] font-black text-root-accent uppercase tracking-wider whitespace-nowrap">{pbb("countryVotes.country")}</th>
              <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-left text-[9px] sm:text-[10px] font-black text-root-accent uppercase tracking-wider whitespace-nowrap">{pbb("countryVotes.flag")}</th>
              <th className="sticky top-0 z-10 bg-root-canvas px-3 py-2 text-left text-[9px] sm:text-[10px] font-black text-root-accent uppercase tracking-wider whitespace-nowrap">{pbb("countryVotes.vote")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-root-accent/10">
            {filteredVotes.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-xs text-root-subtle">
                  {pbb("common.noResults")}
                </td>
              </tr>
            ) : (
              filteredVotes.map((item, idx) => {
                const displayName = getLocalizedCountryName(item.iso || item.name_id, language);
                const selectedCountryName = countryDetail?.country || countryDetail?.nama_negara || countryDetail?.name_id || countryDetail?.name_en || pbb("countryVotes.defaultCountry");
                const isUserCountry = item.name_id.toLowerCase().trim() === selectedCountryName.toLowerCase().trim();

                return (
                  <tr
                    key={`${item.name_id}-${idx}`}
                    className={`transition-colors ${isUserCountry
                        ? 'bg-root-accent/15 hover:bg-root-accent/25 border-l-4 border-l-root-accent'
                        : 'hover:bg-root-accent/5'
                      }`}
                  >
                    {/* ✅ NOMOR URUT DENGAN BADGE */}
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`inline-flex items-center justify-center min-w-[24px] h-[20px] px-1.5 rounded-md font-black text-[10px] sm:text-[11px] ${isUserCountry
                            ? 'bg-root-accent text-root-canvas'
                            : idx < 3
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                              : 'bg-root-surface text-root-subtle border border-root-accent/20'
                          }`}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td className={`px-3 py-2 font-bold ${isUserCountry ? 'text-root-accent' : 'text-root-text'}`}>{displayName}</td>
                    <td className="px-3 py-2">{renderFlag(item.iso, displayName)}</td>
                    <td className={`px-3 py-2 font-bold ${isUserCountry ? 'text-root-accent' : 'text-root-subtle'}`}>
                      <span>{item.un_vote.toLocaleString(language)}</span>
                      {isUserCountry && getSuaraPBBResearchBonus(countryDetail) > 0 && (
                        <span className="ml-2 inline-flex items-center rounded-md bg-root-accent/20 border border-root-accent/40 px-2 py-0.5 text-[9px] font-black text-root-accent uppercase">
                          +{getSuaraPBBResearchBonus(countryDetail).toLocaleString(language)} {pbb("countryVotes.researchBonus")}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </RootTable>
      </div>
    </div>
  );
}