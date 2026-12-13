'use client';
import { gameStateStorage } from '@/app/logic/gameStateStorage';

import { getRelationColor } from '@/app/logic/relationTiers';
import { Layers, Smile } from "lucide-react";
import { clearPendingGameSave } from '@/app/logic/pendingGameSave';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Play,
  ArrowLeft,
  Users,
  Landmark,
  MapPin,
  TrendingUp,
  Home,
  Scale,
  Gem,
  Droplet,
  Flame,
  Mountain,
  Radiation,
  Hammer,
  Cable,
  Battery,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';
import { getRelationValue } from '../../../../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import { COUNTRIES_DATA, CAPITALS_DATA } from '../map-data';
import { countryPaths } from '../mapDataAssets';
import {
  ensureSharedMapEngineInitialized,
  mountSharedMapCanvas,
  parkSharedMapCanvas,
  resetSharedMapFeatureColors,
} from '../mapLoader';
import { attachMapGestureController, type MapCameraApi } from '../mapGestureController';

// Import logika ekonomi dari folder logic agar kalkulasi sama persis
import { calculateCountryNetBalance, calculateGoldIncome, calculateTotalTaxIncome, calculateTotalMinistryCostPerDay } from '@/app/logic/economic_logic/treasuryUpdater';
import { clearActiveNpcCountrySimulationState } from '@/app/logic/npc_country_simulation/npcCountrySimulation';
import { fetchClientJson } from '@/lib/clientJsonCache';

// Type untuk SDA data per negara
interface SDAData {
  emas?: boolean;
  uranium?: boolean;
  batu_bara?: boolean;
  minyak_bumi?: boolean;
  gas_alam?: boolean;
  garam?: boolean;
  litium?: boolean;
  logam_tanah_jarang?: boolean;
  bijih_besi?: boolean;
  [key: string]: boolean | undefined;
}

function getNestedTaxRate(country: Record<string, unknown>, taxKey: string): number | undefined {
  const taxes = country.pajak;
  if (typeof taxes !== 'object' || taxes === null) return undefined;
  const tax = (taxes as Record<string, unknown>)[taxKey];
  if (typeof tax !== 'object' || tax === null) return undefined;
  const rate = (tax as Record<string, unknown>).tarif;
  return typeof rate === 'number' ? rate : undefined;
}

function readSdaData(value: unknown): SDAData | null {
  if (typeof value !== 'object' || value === null) return null;
  const data = value as Record<string, unknown>;
  return {
    emas: Boolean(data.emas),
    uranium: Boolean(data.uranium),
    batu_bara: Boolean(data.batu_bara),
    minyak_bumi: Boolean(data.minyak_bumi),
    gas_alam: Boolean(data.gas_alam),
    garam: Boolean(data.garam),
    litium: Boolean(data.litium),
    logam_tanah_jarang: Boolean(data.logam_tanah_jarang),
    bijih_besi: Boolean(data.bijih_besi),
  };
}

// === LOGIKA KALKULASI EKONOMI UNTUK NAVBAR (SAMA PERSIS DENGAN MODAL) ===

const calculateGoldMiningIncome = (detail: any) => {
  return calculateGoldIncome(detail);
};

// Cache memori instan untuk detail negara & SDA agar perpindahan negara tampil langsung tanpa jeda render
const countryPreviewCache = new Map<string, { detail: any; sda: SDAData | null }>();
const countryPreviewInFlight = new Map<string, Promise<{ detail: any; sda: SDAData | null }>>();

const getFlagEmoji = (iso: string) => {
  if (!iso || iso.length !== 2) return '🌐';
  const codePoints = iso
    .toUpperCase()
    .split('')
    .map((c) => 127397 + c.charCodeAt(0));
  return String.fromCodePoint(...codePoints);
};

const IDEOLOGY_TRANSLATION_KEYS: Record<string, string> = {
  demokrasi: 'nav_sosial_budaya_ideologi.ideologies.demokrasi',
  democracy: 'nav_sosial_budaya_ideologi.ideologies.demokrasi',
  monarki: 'nav_sosial_budaya_ideologi.ideologies.monarki',
  monarchy: 'nav_sosial_budaya_ideologi.ideologies.monarki',
  kapitalisme: 'nav_sosial_budaya_ideologi.ideologies.kapitalisme',
  capitalism: 'nav_sosial_budaya_ideologi.ideologies.kapitalisme',
  sosialisme: 'nav_sosial_budaya_ideologi.ideologies.sosialisme',
  socialism: 'nav_sosial_budaya_ideologi.ideologies.sosialisme',
  komunisme: 'nav_sosial_budaya_ideologi.ideologies.komunisme',
  communism: 'nav_sosial_budaya_ideologi.ideologies.komunisme',
  nasionalisme: 'nav_sosial_budaya_ideologi.ideologies.nasionalisme',
  nationalism: 'nav_sosial_budaya_ideologi.ideologies.nasionalisme',
  konservatisme: 'nav_sosial_budaya_ideologi.ideologies.konservatisme',
  conservatism: 'nav_sosial_budaya_ideologi.ideologies.konservatisme',
  liberalisme: 'nav_sosial_budaya_ideologi.ideologies.liberalisme',
  liberalism: 'nav_sosial_budaya_ideologi.ideologies.liberalisme',
  otoritarianisme: 'nav_sosial_budaya_ideologi.ideologies.otoritarianisme',
  authoritarianism: 'nav_sosial_budaya_ideologi.ideologies.otoritarianisme',
  민주주의: 'nav_sosial_budaya_ideologi.ideologies.demokrasi',
  군주제: 'nav_sosial_budaya_ideologi.ideologies.monarki',
  자본주의: 'nav_sosial_budaya_ideologi.ideologies.kapitalisme',
  사회주의: 'nav_sosial_budaya_ideologi.ideologies.sosialisme',
  공산주의: 'nav_sosial_budaya_ideologi.ideologies.komunisme',
  민족주의: 'nav_sosial_budaya_ideologi.ideologies.nasionalisme',
  보수주의: 'nav_sosial_budaya_ideologi.ideologies.konservatisme',
  자유주의: 'nav_sosial_budaya_ideologi.ideologies.liberalisme',
  권위주의: 'nav_sosial_budaya_ideologi.ideologies.otoritarianisme',
};

const RELIGION_TRANSLATION_KEYS: Record<string, string> = {
  islam: 'nav_sosial_budaya_agama.religions.islam',
  katolik: 'nav_sosial_budaya_agama.religions.katolik',
  catholicism: 'nav_sosial_budaya_agama.religions.katolik',
  protestan: 'nav_sosial_budaya_agama.religions.protestan',
  protestantism: 'nav_sosial_budaya_agama.religions.protestan',
  kristen_ortodoks: 'nav_sosial_budaya_agama.religions.kristen_ortodoks',
  eastern_orthodoxy: 'nav_sosial_budaya_agama.religions.kristen_ortodoks',
  orthodox: 'nav_sosial_budaya_agama.religions.kristen_ortodoks',
  hindu: 'nav_sosial_budaya_agama.religions.hindu',
  hinduism: 'nav_sosial_budaya_agama.religions.hindu',
  buddha: 'nav_sosial_budaya_agama.religions.buddha',
  buddhism: 'nav_sosial_budaya_agama.religions.buddha',
  yahudi: 'nav_sosial_budaya_agama.religions.yahudi',
  judaism: 'nav_sosial_budaya_agama.religions.yahudi',
  shinto: 'nav_sosial_budaya_agama.religions.shinto',
  ateisme: 'nav_sosial_budaya_agama.religions.ateisme',
  atheisme: 'nav_sosial_budaya_agama.religions.ateisme',
  atheism: 'nav_sosial_budaya_agama.religions.ateisme',
  이슬람교: 'nav_sosial_budaya_agama.religions.islam',
  이슬람: 'nav_sosial_budaya_agama.religions.islam',
  카톨릭: 'nav_sosial_budaya_agama.religions.katolik',
  개신교: 'nav_sosial_budaya_agama.religions.protestan',
  동방정교: 'nav_sosial_budaya_agama.religions.kristen_ortodoks',
  정교회: 'nav_sosial_budaya_agama.religions.kristen_ortodoks',
  힌두교: 'nav_sosial_budaya_agama.religions.hindu',
  불교: 'nav_sosial_budaya_agama.religions.buddha',
  유대교: 'nav_sosial_budaya_agama.religions.yahudi',
  신토: 'nav_sosial_budaya_agama.religions.shinto',
  무신론: 'nav_sosial_budaya_agama.religions.ateisme',
};

function normalizeCultureKey(value: unknown): string {
  return String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('en')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function getLocalizedCultureValue(
  value: unknown,
  translationKeys: Record<string, string>,
  t: (key: string) => string,
): string {
  const raw = String(value || '').trim();
  if (!raw || raw === '-') return '-';
  const key = translationKeys[raw] || translationKeys[normalizeCultureKey(raw)];
  return key ? t(key) : raw;
}

function getNumberLocale(language: string): string {
  if (language === 'ko') return 'ko-KR';
  if (language === 'en') return 'en-US';
  return 'id-ID';
}

// --- LOGIKA PARIWISATA DIHAPUS ---
// =================================================

export default function PilihNegaraPage() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const countries = useMemo(
    () =>
      COUNTRIES_DATA.map((c) => ({
        ...c,
        flag: getFlagEmoji(c.iso),
        name_id: c.country.charAt(0).toUpperCase() + c.country.slice(1),
      })),
    []
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);
  const [mapLoadAttempt, setMapLoadAttempt] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasInteracted, setHasInteracted] = useState(false);
  const [wasmModule, setWasmModule] = useState<any>(null);
  const wasmModuleRef = useRef<any>(null);
  const [countryDetail, setCountryDetail] = useState<any>(null);
  const [isDiplomacyMapActive, setIsDiplomacyMapActive] = useState(false);
  const [relationDataRevision, setRelationDataRevision] = useState(0);
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  // Ref untuk menyimpan ISO negara yang diklik dari peta (fix bug klik pertama)
  const pendingIsoRef = useRef<string | null>(null);

  // State SDA - data boolean sumber daya alam dari database_SDA
  const [sdaData, setSdaData] = useState<SDAData | null>(null);

  // Mapping sumber daya alam yang tersedia di database_SDA
  const resourceMap = useMemo(() => [
    { key: 'emas', icon: Gem, label: t('pilih_negara.resource_gold') },
    { key: 'minyak_bumi', icon: Droplet, label: t('pilih_negara.resource_oil') },
    { key: 'gas_alam', icon: Flame, label: t('pilih_negara.resource_natural_gas') },
    { key: 'batu_bara', icon: Mountain, label: t('pilih_negara.resource_coal') },
    { key: 'uranium', icon: Radiation, label: t('pilih_negara.resource_uranium') },
    { key: 'bijih_besi', icon: Hammer, label: t('pilih_negara.resource_iron_ore') },
    { key: 'garam', icon: Cable, label: t('pilih_negara.resource_salt') },
    { key: 'litium', icon: Battery, label: t('pilih_negara.resource_lithium') },
    { key: 'logam_tanah_jarang', icon: Sparkles, label: t('pilih_negara.resource_rare_earth') },
  ], [t]);

  // Gunakan sdaData sebagai sumber ketersediaan SDA
  const getCurrentSDA = sdaData;

  useEffect(() => {
    // Pastikan seluruh state NPC dan game simulasi sebelumnya dibersihkan saat kembali ke menu Pilih Negara
    clearActiveNpcCountrySimulationState();
    if (typeof window !== 'undefined') {
      resetSharedMapFeatureColors();

      try {
        gameStateStorage.removeItem('programNuklirActive');
        gameStateStorage.removeItem('icbmBuildTask');
        sessionStorage.removeItem('programNuklirActive');
        sessionStorage.removeItem('program_nuklir_modal_open');
        sessionStorage.removeItem('icbm_detail_open');
        sessionStorage.removeItem('perang_nuklir_detail_open');
      } catch (e) {
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[pilih-country] Failed to clear storage simulasi nuklir:', e);
        }
      }
    }

    let cancelled = false;
    const sharedCanvas = mountSharedMapCanvas(
      canvasHostRef.current,
      'map-canvas',
      'w-full h-full block cursor-pointer'
    );

    const initMap = async () => {
      setMapLoadError(null);
      try {
        const { mod, reused } = await ensureSharedMapEngineInitialized('map-canvas');
        if (cancelled) return;

        if (reused) {
          mod.set_show_province_borders_on_map?.(false);
          mod.set_selected_country_on_map?.('', false);
          resetSharedMapFeatureColors();
          mod.set_capitals_on_map?.(CAPITALS_DATA);
          const centerX = (sharedCanvas?.clientWidth || window.innerWidth || 1280) / 2;
          const centerY = (sharedCanvas?.clientHeight || window.innerHeight || 720) / 2;
          mod.zoom_map_at_on_map?.(0.01, centerX, centerY);
        }

        wasmModuleRef.current = mod;
        setWasmModule({
          start_map_engine: mod.start_map_engine,
          set_selected_country_on_map: mod.set_selected_country_on_map,
          get_country_at_on_map: mod.get_country_at_on_map,
          pan_map_by_on_map: mod.pan_map_by_on_map,
          zoom_map_at_on_map: mod.zoom_map_at_on_map,
          end_map_pan_on_map: mod.end_map_pan_on_map,
        });
      } catch (e) {
        console.error('Failed to start map engine bg:', e);
        if (!cancelled) {
          setMapLoadError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void initMap();

    return () => {
      cancelled = true;
      parkSharedMapCanvas(sharedCanvas);
      wasmModuleRef.current = null;
    };
  }, [mapLoadAttempt]);

  useEffect(() => {
    const canvas = document.getElementById('map-canvas');
    if (!(canvas instanceof HTMLCanvasElement)) return;

    canvas.style.userSelect = 'none';
    canvas.style.touchAction = 'none';
    canvas.style.overscrollBehavior = 'none';

    return attachMapGestureController(canvas, {
      camera: () => {
        const mod = wasmModuleRef.current as Partial<MapCameraApi> | null;
        if (
          typeof mod?.end_map_pan_on_map !== 'function' ||
          typeof mod?.pan_map_by_on_map !== 'function' ||
          typeof mod?.zoom_map_at_on_map !== 'function'
        ) {
          return null;
        }
        return {
          end_map_pan_on_map: mod.end_map_pan_on_map,
          pan_map_by_on_map: mod.pan_map_by_on_map,
          zoom_map_at_on_map: mod.zoom_map_at_on_map,
        };
      },
      onGestureStart: () => {},
      onGestureEnd: () => {},
      onWheel: () => {},
    });
  }, [wasmModule]);

  const filteredCountries = useMemo(
    () =>
      countries.filter(
        (c) =>
          c.country.toLowerCase().includes(searchQuery.toLowerCase()) ||
          getLocalizedCountryName(c.iso || c.country, language).toLowerCase().includes(searchQuery.toLowerCase()) ||
          c.capital.toLowerCase().includes(searchQuery.toLowerCase())
      ),
    [countries, searchQuery]
  );

  useEffect(() => {
    const selected = filteredCountries[currentIndex];

    if (!selected) {
      setCountryDetail(null);
      setSdaData(null);
      setHasInteracted(false);
      return;
    }

    if (selected) {
      let cancelled = false;
      const countryKey = selected.country.toLowerCase();

      const fetchCountryPreview = (countryName: string): Promise<{ detail: any; sda: SDAData | null }> => {
        const key = countryName.toLowerCase();
        const existing = countryPreviewCache.get(key);
        if (existing) return Promise.resolve(existing);

        const inflight = countryPreviewInFlight.get(key);
        if (inflight) return inflight;

        const relPath = Object.entries(countryPaths).find(
          ([name]) => name.toLowerCase() === key
        )?.[1];

        const promise = (relPath
          ? fetchClientJson<Record<string, unknown>>(
              `/api/country-data?path=${relPath}`,
            ).then(resData => {
              const sda = readSdaData(resData.sda);
              const prices = typeof resData.harga === 'object' && resData.harga !== null
                ? resData.harga as Record<string, unknown>
                : {};
              const detail = !('error' in resData)
              ? {
                  ...resData,
                  ppn: getNestedTaxRate(resData, 'ppn'),
                  corporate: getNestedTaxRate(resData, 'korporasi'),
                  income_tax: getNestedTaxRate(resData, 'penghasilan'),
                  cigarette_tax: getNestedTaxRate(resData, 'bea_cukai'),
                  environment_tax: getNestedTaxRate(resData, 'lingkungan'),
                  harga: prices,
                  price_rice: prices.harga_beras,
                  price_fuel: prices.harga_minyak_goreng,
                  un_vote: resData.un_vote,
                  reputation: resData.reputasi_diplomatik,
                  kepuasan: resData.kepuasan ?? 50,
                }
              : null;
              const result = { detail, sda };
              if (detail) countryPreviewCache.set(key, result);
              return result;
            })
          : Promise.resolve({ detail: null, sda: null }))
          .finally(() => {
            countryPreviewInFlight.delete(key);
          });

        countryPreviewInFlight.set(key, promise);
        return promise;
      };

      router.prefetch(`/page/map_system?country=${encodeURIComponent(selected.country)}`);
      const cached = countryPreviewCache.get(countryKey);
      const debounceTimer = window.setTimeout(() => {
        const previewPromise = cached
          ? Promise.resolve(cached)
          : fetchCountryPreview(selected.country);
        void previewPromise.then(({ detail, sda }) => {
          if (cancelled || !hasInteracted) return;
          setSdaData(sda);
          setCountryDetail(detail);
        }).catch((e) => {
          if (cancelled) return;
          console.error('Failed to load country data directly:', e);
          setCountryDetail(null);
        });
      }, 250);

      return () => {
        cancelled = true;
        window.clearTimeout(debounceTimer);
      };
    }
  }, [currentIndex, hasInteracted, filteredCountries, router]);

  useEffect(() => {
    const selected = filteredCountries[currentIndex];
    if (!hasInteracted || !selected || !wasmModule) return;
    try {
      wasmModule.set_selected_country_on_map(selected.iso, true);
    } catch (e) {
      console.error('Failed to sync selection to map:', e);
    }
  }, [currentIndex, filteredCountries, hasInteracted, wasmModule]);

  const nextCountry = () => {
    if (filteredCountries.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % filteredCountries.length);
    setHasInteracted(true);
  };

  const prevCountry = () => {
    if (filteredCountries.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + filteredCountries.length) % filteredCountries.length);
    setHasInteracted(true);
  };

  const handleCountrySelectionAt = (clientX: number, clientY: number) => {
    if (!wasmModule || !wasmModule.get_country_at_on_map) return;
    const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);

    const clickedCountry = wasmModule.get_country_at_on_map(x, y);
    if (clickedCountry && clickedCountry.iso) {
      const iso = clickedCountry.iso;
      pendingIsoRef.current = iso;
      const filteredIndex = filteredCountries.findIndex(
        (c) => c.iso.toLowerCase() === iso.toLowerCase()
      );

      if (filteredIndex !== -1) {
        pendingIsoRef.current = null;
        setCurrentIndex(filteredIndex);
        setHasInteracted(true);
      } else {
        setSearchQuery('');
        setHasInteracted(true);
      }
    }
  };

  // Effect untuk menangani klik pertama / setelah search di-reset
  // Saat pendingIsoRef ada, cari country di countries (full list) dan set index
  useEffect(() => {
    if (!pendingIsoRef.current || countries.length === 0) return;
    const iso = pendingIsoRef.current;
    const fullIndex = countries.findIndex(
      (c) => c.iso.toLowerCase() === iso.toLowerCase()
    );
    if (fullIndex !== -1) {
      pendingIsoRef.current = null;
      setCurrentIndex(fullIndex);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasInteracted, countries, searchQuery]);

  const getVisibleItems = () => {
    if (filteredCountries.length === 0) return [];

    if (filteredCountries.length < 5) {
      return filteredCountries.map((item, idx) => ({
        ...item,
        offset: idx - currentIndex,
      }));
    }

    const items = [];
    for (let i = -3; i <= 3; i++) {
      const index = (currentIndex + i + filteredCountries.length) % filteredCountries.length;
      items.push({ ...filteredCountries[index], offset: i });
    }
    return items;
  };

  // Ambil data negara yang sedang dipilih untuk kalkulasi income & outcome
  const currentCountry = hasInteracted ? filteredCountries[currentIndex] : null;

  useEffect(() => {
    const mapModule = wasmModuleRef.current;
    if (!mapModule?.set_feature_colors_on_map) return;

    const mapWindow = window as Window & {
      neosantara_world_geojson_features?: Array<{ properties?: Record<string, unknown> }>;
    };
    const features = mapWindow.neosantara_world_geojson_features;

    if (!isDiplomacyMapActive || !currentCountry) {
      mapModule.set_feature_colors_on_map(
        Array.isArray(features) ? Array(features.length).fill(null) : [],
        false
      );
      return;
    }

    if (!Array.isArray(features)) return;

    const normalizeKey = (value: unknown) =>
      String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const featureColors = features.map(feature => {
      const properties = feature.properties;
      if (!properties) return null;

      const isoKeys = [
        properties.ISO_A2,
        properties.ISO_A2_EH,
        properties.ISO_A3,
        properties.ISO_A3_EH,
      ].map(normalizeKey).filter(Boolean);
      const nameKeys = [
        properties.NAME,
        properties.ADMIN,
        properties.NAME_LONG,
        properties.GEOUNIT,
        properties.NAME_ID,
        properties.NAME_EN,
        properties.NAME_IND,
      ].map(normalizeKey).filter(Boolean);

      const country = COUNTRIES_DATA.find(candidate => {
        const countryIso = normalizeKey(candidate.iso);
        const countryName = normalizeKey(candidate.country);
        return isoKeys.includes(countryIso) ||
          nameKeys.includes(countryName) ||
          nameKeys.some(name => name.length > 4 && countryName.length > 4 &&
            (name.includes(countryName) || countryName.includes(name)));
      });

      return country
        ? getRelationColor(getRelationValue(currentCountry.country, country.country))
        : null;
    });

    mapModule.set_feature_colors_on_map(featureColors, true);
  }, [currentCountry, isDiplomacyMapActive, relationDataRevision, wasmModule]);

  useEffect(() => {
    const refreshRelationColors = () => setRelationDataRevision(revision => revision + 1);

    window.addEventListener('country_relations_updated', refreshRelationColors);
    window.addEventListener('world_map_features_ready', refreshRelationColors);
    return () => {
      window.removeEventListener('country_relations_updated', refreshRelationColors);
      window.removeEventListener('world_map_features_ready', refreshRelationColors);
    };
  }, []);

  const taxIncome = hasInteracted ? calculateTotalTaxIncome(countryDetail) : 0;
  const goldIncome = hasInteracted ? calculateGoldMiningIncome(countryDetail) : 0;
  const totalIncome = taxIncome + goldIncome;

  const ministryCostDaily = hasInteracted ? calculateTotalMinistryCostPerDay(countryDetail) : 0;

  const netBalance = hasInteracted ? calculateCountryNetBalance(countryDetail) : 0;

  return (
    <div className="relative min-h-screen bg-[#070b14] overflow-hidden font-sans">
      {/* Status Bar / Top Bar (Header) */}
      <nav className="fixed top-0 left-0 right-0 z-40 bg-root-canvas border-b border-root-accent/20 px-2 sm:px-3 lg:px-4 xl:px-8 py-1 sm:py-1.5 xl:py-3.5 flex items-center justify-between min-h-[48px] lg:h-14 xl:h-20 overflow-hidden">
        <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 xl:gap-6 overflow-hidden">
          <div className="flex items-center gap-1.5 lg:gap-3 xl:gap-6 shrink-0">
            <StatusItem
              icon={<MapPin className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-root-accent" />}
              label={t('pilih_negara.capital')}
              value={hasInteracted && filteredCountries[currentIndex] ? (filteredCountries[currentIndex]?.capital || '-') : '-'}
            />
            <StatusItem
              icon={<Users className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-root-accent" />}
              label={t('pilih_negara.population')}
              value={hasInteracted && countryDetail ? (countryDetail?.jumlah_penduduk?.toLocaleString(getNumberLocale(language), { maximumFractionDigits: 2 }) || '0') : '-'}
            />
            <StatusItem
              icon={<Landmark className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-root-accent" />}
              label={t('pilih_negara.treasury')}
              value={hasInteracted && countryDetail
                ? `${Number(countryDetail?.anggaran || 0).toLocaleString(getNumberLocale(language), { maximumFractionDigits: 0 })} NEO`
                : '-'}
            />

            <StatusItem
              icon={<TrendingUp className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-root-accent" />}
              label={t('pilih_negara.net_national_budget')}
              value={
                hasInteracted && countryDetail && Object.keys(countryDetail).length > 0
                  ? netBalance >= 0
                    ? `+ ${netBalance.toLocaleString(getNumberLocale(language), { maximumFractionDigits: 0 })}`
                    : `- ${Math.abs(netBalance).toLocaleString(getNumberLocale(language), { maximumFractionDigits: 0 })}`
                  : '-'
              }
              color={
                hasInteracted && countryDetail && Object.keys(countryDetail).length > 0
                  ? netBalance >= 0
                    ? 'text-root-accent'
                    : 'text-rose-400'
                  : 'text-root-text'
              }
            />

            <StatusItem
              icon={<Home className="w-3.5 h-3.5 text-root-accent" />}
              label={t('pilih_negara.majority_religion')}
              value={hasInteracted && countryDetail
                ? getLocalizedCultureValue(countryDetail?.religion, RELIGION_TRANSLATION_KEYS, t)
                : '-'}
            />
            <StatusItem
              icon={<Scale className="w-3.5 h-3.5 text-root-accent" />}
              label={t('pilih_negara.ideology')}
              value={hasInteracted && countryDetail
                ? getLocalizedCultureValue(countryDetail?.ideology, IDEOLOGY_TRANSLATION_KEYS, t)
                : '-'}
            />

            {/* UN Vote Badge */}
            <div className="flex items-center gap-1.5 lg:gap-2.5 xl:gap-4 border-l border-root-accent/20 pl-2 lg:pl-3 xl:pl-6 shrink-0">
              <span className="text-[7.5px] lg:text-[8.5px] xl:text-[10px] font-black text-root-subtle tracking-widest uppercase">
                {t('pilih_negara.un_votes')}
              </span>
              <div className="bg-root-surface text-root-accent px-1.5 lg:px-2.5 xl:px-4 py-0.5 xl:py-1.5 rounded-lg font-black text-[9px] lg:text-[11px] xl:text-[14px] border border-root-accent/30">
                {hasInteracted && countryDetail ? (countryDetail?.un_vote || 0) : '-'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 xl:gap-4 ml-1.5 xl:ml-4 shrink-0">
          <div className="bg-root-surface border border-root-accent/30 px-2 lg:px-3 xl:px-5 py-1 lg:py-1.5 xl:py-2.5 rounded-xl xl:rounded-2xl min-w-[110px] lg:min-w-[150px] xl:min-w-[200px] flex items-center">
            {hasInteracted && filteredCountries[currentIndex] ? (
              <img
                src={`/images/flags/${String(filteredCountries[currentIndex]?.iso || 'un').toLowerCase()}.png`}
                className="w-4.5 h-3 lg:w-5.5 lg:h-3.5 xl:w-8 xl:h-5 rounded-sm object-cover border border-root-accent/30 shrink-0"
                alt="flag"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/images/flags/un.png';
                }}
              />
            ) : (
              <div className="w-5 h-5 lg:w-6 lg:h-6 xl:w-8 xl:h-8 rounded-full bg-root-canvas border border-root-accent/30 flex items-center justify-center text-xs lg:text-sm xl:text-xl shrink-0">🌐</div>
            )}
            <div className="ml-1.5 lg:ml-2 xl:ml-3 overflow-hidden">
              <Link
                href={hasInteracted && filteredCountries[currentIndex] ? `/page/map_system?country=${filteredCountries[currentIndex]?.country}` : '#'}
                onClick={(e) => {
                  if (!hasInteracted || !filteredCountries[currentIndex]) {
                    e.preventDefault();
                    return;
                  }
                  if (typeof window !== 'undefined') {
                    gameStateStorage.removeItem('dailyRewardData');
                    gameStateStorage.removeItem('presiden_simulator_mission_completions');
                    gameStateStorage.removeItem('presiden_simulator_active_mission');
                    gameStateStorage.removeItem('presiden_simulator_claimable_missions');
                    gameStateStorage.removeItem('hutangModalLoanSources');
                    gameStateStorage.removeItem('hutangModalLoanSourcesLastRefresh');
                    gameStateStorage.removeItem('pbb_active_resolutions_v4');
                    gameStateStorage.removeItem('pbb_active_keamanan_v4');
                    gameStateStorage.removeItem('pbb_reported_war_ban_violations_v1');
                    gameStateStorage.removeItem('programNuklirActive');
                    gameStateStorage.removeItem('icbmBuildTask');
                    gameStateStorage.removeItem('neosantara_covert_personnel');
                    gameStateStorage.removeItem('neosantara_achievements_state');
                    gameStateStorage.removeItem('neosantara_player_xp');
                    window.sessionStorage.removeItem('programNuklirActive');
                    window.sessionStorage.removeItem('program_nuklir_modal_open');
                    window.sessionStorage.removeItem('icbm_detail_open');
                    window.sessionStorage.removeItem('perang_nuklir_detail_open');
                    void clearPendingGameSave().catch(error => {
                      console.error('Failed to clear save sementara:', error);
                    });
                    gameStateStorage.setItem('player_diamonds', '500');
                    gameStateStorage.setItem('presiden_simulator_new_game', '1');
                  }
                }}
                className="flex flex-col"
              >
                <span className="text-[8.5px] lg:text-[10px] xl:text-[12px] font-black text-root-text tracking-tight uppercase group-hover:text-root-accent transition-colors truncate">
                  {hasInteracted && filteredCountries[currentIndex] ? getLocalizedCountryName(filteredCountries[currentIndex].iso || filteredCountries[currentIndex].country, language) : t('pilih_negara.select_country')}
                </span>
                <span className="text-[8px] sm:text-[9px] font-bold text-root-subtle uppercase tracking-widest truncate">
                  {hasInteracted && filteredCountries[currentIndex] ? filteredCountries[currentIndex]?.capital : t('pilih_negara.region_map')}
                </span>
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-3 right-3 z-30 flex items-center gap-2 rounded-lg border border-root-accent/30 bg-root-canvas/90 px-3 py-2 text-[10px] font-bold tracking-wider text-root-subtle pointer-events-none"
        >
          <div className="h-3 w-3 rounded-full border-2 border-root-accent/20 border-t-root-accent animate-spin" />
          {t('pilih_negara.map_preparing')}
        </div>
      )}
      {mapLoadError && (
        <div
          role="alert"
          className="fixed bottom-3 right-3 z-30 flex max-w-[min(90vw,28rem)] items-center gap-3 rounded-lg border border-rose-500/40 bg-root-canvas/95 px-3 py-2 text-[10px] font-bold text-rose-300"
        >
          <span className="min-w-0 break-words">{t('pilih_negara.map_load_failed')} {mapLoadError}</span>
          <button
            type="button"
            onClick={() => setMapLoadAttempt((attempt) => attempt + 1)}
            className="shrink-0 rounded border border-rose-400/40 px-2 py-1 text-white"
          >
            {t('pilih_negara.retry')}
          </button>
        </div>
      )}

      <div
        ref={canvasHostRef}
        style={{
          touchAction: 'none',
          overscrollBehavior: 'none',
          userSelect: 'none',
        }}
        className="fixed top-0 inset-x-0 bottom-0 z-0 pt-[48px] lg:pt-[56px] xl:pt-[80px] bg-[#06101a] select-none touch-none"
        onClick={(e) => {
          handleCountrySelectionAt(e.clientX, e.clientY);
        }}
      />

      <div className="relative z-10 flex flex-col items-center justify-end min-h-screen pb-4 sm:pb-8 lg:pb-12 pointer-events-none px-4 sm:px-6">

        {/* Search and diplomatic relations map toggle */}
        <div className="mb-3 sm:mb-6 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6 pointer-events-auto w-full max-w-lg sm:max-w-none">
          <div className="flex w-full sm:w-auto items-center justify-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none md:w-80">
              <Search className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 sm:w-4 sm:h-4 text-root-accent" />
              <input
                type="text"
                placeholder={t('pilih_negara.search_placeholder')}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentIndex(0);
                }}
                className="w-full bg-root-surface border border-root-accent/30 rounded-xl sm:rounded-2xl py-2 sm:py-2.5 pl-10 sm:pl-12 pr-4 sm:pr-6 text-[11px] sm:text-xs text-root-text placeholder:text-root-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] focus:border-root-accent transition-all"
              />
            </div>
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsDiplomacyMapActive(active => !active)}
                disabled={!currentCountry}
                aria-label={t('navbar.navigation.top.diplomacy')}
                aria-pressed={isDiplomacyMapActive}
                title={t('navbar.navigation.top.diplomacy')}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all sm:h-10 sm:w-10 ${
                  isDiplomacyMapActive
                    ? 'border-root-accent bg-root-accent text-root-canvas shadow-[0_0_16px_rgba(0,255,170,0.3)]'
                    : 'border-root-accent/30 bg-root-surface text-root-accent hover:border-root-accent hover:bg-root-accent/10'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <Smile className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* RESOURCE MENU DENGAN BORDER BERDASARKAN DATABASE_SDA */}
        <div className="sda-responsive-width absolute top-[72px] right-2 sm:right-4 lg:top-[80px] lg:right-4 xl:top-[104px] xl:right-6 z-30 flex flex-wrap items-center justify-center lg:justify-end gap-1 lg:gap-1.5 xl:gap-2 pointer-events-auto p-2 lg:p-2.5 xl:p-3.5 bg-root-surface border border-root-accent/30 rounded-xl xl:rounded-2xl">
          
          {/* MODERN HEADER */}
          <div className="flex items-center justify-between w-full mb-1 lg:mb-2 xl:mb-3 pb-1 lg:pb-2 xl:pb-3 border-b border-root-accent/20">
            <div className="flex items-center gap-1.5 lg:gap-2 xl:gap-3">
              <div className="p-0.5 lg:p-1 xl:p-1.5 bg-root-accent/10 rounded-lg border border-root-accent/30">
                <Layers className="w-3 lg:w-3.5 xl:w-4 h-3 lg:h-3.5 xl:h-4 text-root-accent" />
              </div>
              <p className="text-[9px] lg:text-[10px] xl:text-xs font-black text-root-text uppercase tracking-wider leading-none">
                {t('pilih_negara.natural_resources')}
              </p>
            </div>

            {/* Badge Indikator Tersedia */}
            {hasInteracted && getCurrentSDA ? (
              <div className="flex items-center gap-1 xl:gap-1.5 bg-root-accent/10 px-1.5 lg:px-2 xl:px-2.5 py-0.5 xl:py-1 rounded-full border border-root-accent/40">
                <span className="w-1 xl:w-1.5 h-1 xl:h-1.5 rounded-full bg-root-accent animate-pulse"></span>
                <span className="text-[7px] lg:text-[8px] xl:text-[9px] font-bold text-root-accent uppercase tracking-wide">
                  {Object.values(getCurrentSDA).filter(Boolean).length}/{resourceMap.length} {t('pilih_negara.available')}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1 xl:gap-1.5 bg-root-canvas px-1.5 lg:px-2 xl:px-2.5 py-0.5 xl:py-1 rounded-full border border-root-subtle/30">
                <span className="w-1 xl:w-1.5 h-1 xl:h-1.5 rounded-full bg-root-subtle"></span>
                <span className="text-[7px] lg:text-[8px] xl:text-[9px] font-bold text-root-subtle uppercase tracking-wide">{t('pilih_negara.select_country')}</span>
              </div>
            )}
          </div>
          
          {/* LOGIKA MAPPING SDA */}
          {resourceMap.map((resource) => {
            const Icon = resource.icon;
            const sdaStatus = getCurrentSDA?.[resource.key as keyof SDAData];

            let borderClass = 'border border-root-accent/20 opacity-70';
            let dotColor = 'bg-root-subtle';
            let statusLabel: string | null = null;
            let statusColor = '';
            let cardBg = 'bg-root-canvas';

            if (sdaStatus === true) {
              borderClass = 'border border-root-accent';
              dotColor = 'bg-root-accent';
              statusColor = 'text-root-accent';
              cardBg = 'bg-root-surface';
            } else if (sdaStatus === false) {
              borderClass = 'border border-rose-500/50';
              dotColor = 'bg-rose-500';
              statusColor = 'text-rose-400';
              cardBg = 'bg-root-canvas';
            }

            return (
              <div
                key={resource.key}
                className={`flex items-center gap-1 lg:gap-1.5 xl:gap-2 px-1.5 lg:px-2 xl:px-3 py-0.5 lg:py-1 xl:py-1.5 ${cardBg} rounded-lg xl:rounded-xl text-root-text transition-all hover:bg-root-accent hover:text-root-canvas group cursor-pointer ${borderClass}`}
              >
                <div className={`w-1 xl:w-1.5 h-1 xl:h-1.5 rounded-full ${dotColor} shrink-0 ${sdaStatus === true ? 'animate-pulse' : ''}`} />
                <Icon className={`w-2.5 lg:w-3 xl:w-3.5 h-2.5 lg:h-3 xl:h-3.5 ${sdaStatus === true ? 'text-root-accent group-hover:text-root-canvas' : sdaStatus === false ? 'text-rose-400/60 group-hover:text-root-canvas' : 'text-root-subtle group-hover:text-root-canvas'}`} />
                <span className="text-[7px] lg:text-[8px] xl:text-[9px] font-bold uppercase tracking-wider group-hover:text-root-canvas">{resource.label}</span>
                {statusLabel && (
                  <span className={`text-[7px] xl:text-[8px] font-black ml-0.5 ${statusColor} group-hover:text-root-canvas`}>{statusLabel}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Slider Negara */}
        <div className="relative w-full max-w-6xl flex items-center justify-center mb-2 lg:mb-4 xl:mb-8 pointer-events-auto">
          <button
            onClick={prevCountry}
            className="absolute left-0 z-30 p-1.5 lg:p-2 xl:p-2.5 rounded-full bg-root-surface text-root-accent border border-root-accent/30 hover:bg-root-accent hover:text-root-canvas transition-all cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5 lg:w-4 lg:h-4 xl:w-5 xl:h-5" />
          </button>

          <div className="flex items-end justify-center gap-2 lg:gap-2.5 xl:gap-3 overflow-visible h-24 lg:h-28 xl:h-32 px-8 lg:px-10 xl:px-12 w-full">
            <AnimatePresence initial={false}>
              {getVisibleItems().map((item) => (
                <motion.div
                  key={item.offset}
                  onClick={() => {
                    setCurrentIndex(
                      (prev) => (prev + item.offset + filteredCountries.length) % filteredCountries.length
                    );
                    setHasInteracted(true);
                  }}
                  animate={{
                    opacity: item.offset === 0 && hasInteracted ? 1 : Math.abs(item.offset) > 2 ? 0 : 0.5,
                    scale: item.offset === 0 && hasInteracted ? 1.15 : 0.9,
                    y: item.offset === 0 && hasInteracted ? -15 : 0,
                    zIndex: 10 - Math.abs(item.offset),
                  }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  className={`
                    relative w-24 lg:w-28 xl:w-36 h-20 lg:h-24 xl:h-28 rounded-xl xl:rounded-2xl p-2 lg:p-3 xl:p-4 flex flex-col items-center justify-center text-center cursor-pointer
                    ${item.offset === 0 && hasInteracted
                      ? 'bg-root-surface border-2 border-root-accent'
                      : 'bg-root-canvas border border-root-accent/20 hover:border-root-accent/50'
                    }
                    transition-all duration-300
                  `}
                >
                  <div
                    className={`w-8 lg:w-10 xl:w-12 h-5 lg:h-6.5 xl:h-8 rounded-sm mb-1 lg:mb-1.5 xl:mb-2.5 overflow-hidden border ${
                      item.offset === 0 && hasInteracted ? 'border-root-accent/50' : 'border-root-accent/20'
                    }`}
                  >
                    <img
                      src={`/images/flags/${String((item as any).iso || 'un').toLowerCase()}.png`}
                      alt={getLocalizedCountryName(item.iso || item.country, language)}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        if (!target.src.endsWith('/un.png')) {
                          target.src = '/images/flags/un.png';
                        }
                      }}
                    />
                  </div>

                  <h3
                    className={`text-[7.5px] lg:text-[8.5px] xl:text-[9px] font-black leading-tight uppercase mb-0.5 truncate max-w-full ${
                      item.offset === 0 && hasInteracted ? 'text-root-accent' : 'text-root-text/70'
                    }`}
                  >
                    {getLocalizedCountryName(item.iso || item.country, language)}
                  </h3>
                  <p
                    className={`text-[5.5px] lg:text-[6.5px] xl:text-[7px] font-bold uppercase truncate max-w-full ${
                      item.offset === 0 && hasInteracted ? 'text-root-text' : 'text-root-subtle'
                    }`}
                  >
                    {item.capital}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <button
            onClick={nextCountry}
            className="absolute right-0 z-30 p-1.5 lg:p-2 xl:p-2.5 rounded-full bg-root-surface text-root-accent border border-root-accent/30 hover:bg-root-accent hover:text-root-canvas transition-all cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5 lg:w-4 lg:h-4 xl:w-5 xl:h-5" />
          </button>
        </div>

        {/* Tombol Kembali & Mulai */}
        <div className="w-full px-4 sm:px-8 flex items-center justify-between pointer-events-auto">
          <Link
            href="/page"
            className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 bg-root-surface hover:bg-root-accent hover:text-root-canvas active:scale-95 border border-root-accent/30 rounded-lg sm:rounded-xl text-root-accent font-bold tracking-widest text-[9px] sm:text-[10px] transition-all group cursor-pointer select-none touch-manipulation"
          >
            <div className="p-0.5 sm:p-1 bg-root-accent/10 group-hover:bg-root-canvas/20 rounded-md sm:rounded-lg">
              <ArrowLeft className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-root-accent group-hover:text-root-canvas" />
            </div>
            {t('common.back')}
          </Link>

          <button
            type="button"
            disabled={!hasInteracted || !filteredCountries[currentIndex]}
            onClick={() => {
              const currentCountry = filteredCountries[currentIndex];
              if (!hasInteracted || !currentCountry) return;
              if (typeof window !== 'undefined') {
                gameStateStorage.removeItem('dailyRewardData');
                gameStateStorage.removeItem('presiden_simulator_mission_completions');
                gameStateStorage.removeItem('presiden_simulator_active_mission');
                gameStateStorage.removeItem('presiden_simulator_claimable_missions');
                gameStateStorage.removeItem('hutangModalLoanSources');
                gameStateStorage.removeItem('hutangModalLoanSourcesLastRefresh');
                gameStateStorage.removeItem('pbb_active_resolutions_v4');
                gameStateStorage.removeItem('pbb_active_keamanan_v4');
                gameStateStorage.removeItem('pbb_reported_war_ban_violations_v1');
                gameStateStorage.removeItem('programNuklirActive');
                gameStateStorage.removeItem('icbmBuildTask');
                gameStateStorage.removeItem('neosantara_covert_personnel');
                gameStateStorage.removeItem('neosantara_achievements_state');
                gameStateStorage.removeItem('neosantara_player_xp');
                window.sessionStorage.removeItem('programNuklirActive');
                window.sessionStorage.removeItem('program_nuklir_modal_open');
                window.sessionStorage.removeItem('icbm_detail_open');
                window.sessionStorage.removeItem('perang_nuklir_detail_open');
                void clearPendingGameSave().catch(error => {
                  console.error('Failed to clear save sementara:', error);
                });
                gameStateStorage.setItem('player_diamonds', '500');
                gameStateStorage.setItem('presiden_simulator_new_game', '1');
              }

              router.push(`/page/map_system?country=${encodeURIComponent(currentCountry.country)}`);
            }}
            className={`flex items-center gap-2 sm:gap-3 px-5 sm:px-8 py-2 sm:py-2.5 ${
              hasInteracted && filteredCountries[currentIndex]
                ? 'bg-root-accent text-root-canvas hover:scale-105 active:scale-95 border border-root-accent'
                : 'bg-root-surface text-root-subtle opacity-50 border border-root-accent/10 cursor-not-allowed'
            } font-black tracking-widest rounded-lg sm:rounded-xl text-[9px] sm:text-[10px] transition-all cursor-pointer select-none touch-manipulation`}
            aria-disabled={!hasInteracted || !filteredCountries[currentIndex]}
          >
            {t('game.selectCountry.startSimulation')}
            <Play className={`w-2.5 h-2.5 sm:w-3 sm:h-3 ${hasInteracted && filteredCountries[currentIndex] ? 'fill-root-canvas' : 'fill-root-subtle'}`} />
          </button>
        </div>
      </div>

    </div>
  );
}

function StatusItem({
  icon,
  label,
  value,
  color = 'text-root-text',
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-4 min-w-fit">
      <div className="p-2 bg-root-surface rounded-xl text-root-accent border border-root-accent/20">
        {icon}
      </div>
      <div className="flex flex-col">
        <span className="text-[10px] font-black text-root-subtle tracking-widest uppercase leading-none mb-1.5">
          {label}
        </span>
        <span className={`text-[13px] font-black tracking-tighter uppercase leading-none ${color}`}>
          {value}
        </span>
      </div>
    </div>
  );
}