'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  setBaseRelationData,
  setBaseRelationMatrix,
  type BaseRelationMatrix,
  type BaseRelationRow,
} from '../../../json/4_database_hubungan_antar_negara/relationsRegistry';
import { setEmbassyData, type EmbassyDataRow } from '../../../json/6_database_kedutaan_besar/embassyRegistry';
import { setTradeAgreementData, type TradeAgreementDataRow } from '../../../json/9_database_mitra_perdagangan/tradeAgreementRegistry';
import { setBuildingMetadata, type BuildingMetadata } from '@/lib/buildingMetadataRegistry';
import { resolveApiUrl, patchGlobalFetch } from '@/lib/apiHelper';
import { getClientCache, setClientCache } from '@/lib/clientDataCache';

if (typeof window !== 'undefined') {
  patchGlobalFetch();
}

interface BootstrapBundle {
  relations?: BaseRelationRow[];
  relationMatrix?: BaseRelationMatrix;
  embassies: EmbassyDataRow[];
  tradeAgreements: TradeAgreementDataRow[];
  buildingMetadata: BuildingMetadata;
}

const BOOTSTRAP_CACHE_KEY = 'game_bootstrap_bundle_v2';
const CLIENT_CACHE_TIMEOUT_MS = 1500;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isBaseRelationRow(value: unknown): value is BaseRelationRow {
  return isRecord(value) &&
    typeof value.country_slug === 'string' &&
    typeof value.target_country === 'string' &&
    typeof value.relation === 'number';
}

function isEmbassyDataRow(value: unknown): value is EmbassyDataRow {
  return isRecord(value) &&
    typeof value.country_slug === 'string' &&
    typeof value.mitra_country === 'string';
}

function isTradeAgreementDataRow(value: unknown): value is TradeAgreementDataRow {
  return isRecord(value) &&
    typeof value.country_slug === 'string' &&
    typeof value.mitra_country === 'string';
}

function isBuildingMetadata(value: unknown): value is BuildingMetadata {
  return isRecord(value) && Object.keys(value).length > 0 && Object.values(value).every(isRecord);
}

const isFastArray = <T,>(
  value: unknown,
  sampleValidator: (item: unknown) => item is T,
): value is T[] => Array.isArray(value) && value.length > 0 && sampleValidator(value[0]);

function isBaseRelationMatrix(value: unknown): value is BaseRelationMatrix {
  return (
    isRecord(value) &&
    Array.isArray(value.slugs) &&
    value.slugs.length > 0 &&
    typeof value.slugs[0] === 'string' &&
    typeof value.valuesBase64 === 'string' &&
    value.valuesBase64.length > 0
  );
}

function isBootstrapBundle(value: unknown): value is BootstrapBundle {
  if (!isRecord(value)) return false;
  const hasRelations =
    isBaseRelationMatrix(value.relationMatrix) ||
    isFastArray(value.relations, isBaseRelationRow);
  return (
    hasRelations &&
    isFastArray(value.embassies, isEmbassyDataRow) &&
    isFastArray(value.tradeAgreements, isTradeAgreementDataRow) &&
    isBuildingMetadata(value.buildingMetadata)
  );
}

function applyBundleData(bundle: BootstrapBundle) {
  if (bundle.relationMatrix) {
    setBaseRelationMatrix(bundle.relationMatrix);
  } else if (bundle.relations) {
    setBaseRelationData(bundle.relations);
  }
  setEmbassyData(bundle.embassies);
  setTradeAgreementData(bundle.tradeAgreements);
  setBuildingMetadata(bundle.buildingMetadata);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('country_relations_updated'));
  }
}

async function fetchBootstrapBundle(cachedEtag: string | null = null): Promise<{ bundle: BootstrapBundle | null; etag: string | null }> {
  const targetUrl = resolveApiUrl('/api/game-bootstrap');
  const headers: Record<string, string> = {};
  if (cachedEtag) {
    headers['If-None-Match'] = cachedEtag;
  }

  const response = await fetch(targetUrl, {
    cache: 'no-store',
    headers,
  });

  if (response.status === 304) {
    return { bundle: null, etag: cachedEtag };
  }

  if (!response.ok) {
    const errorBody = (await response.text()).trim();
    const detail = errorBody ? `: ${errorBody.slice(0, 500)}` : '';
    throw new Error(`Bootstrap failed with status ${response.status}${detail}`);
  }

  const etag = response.headers.get('ETag');
  const payload = await response.json();
  if (!isBootstrapBundle(payload)) {
    throw new Error('Invalid bootstrap payload format');
  }

  return { bundle: payload, etag };
}

async function getClientCacheQuickly<T>(key: string): Promise<{ data: T; etag: string | null } | null> {
  let timeoutId: number | undefined;
  try {
    return await Promise.race([
      getClientCache<T>(key),
      new Promise<null>(resolve => {
        timeoutId = window.setTimeout(() => resolve(null), CLIENT_CACHE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  }
}

let bootstrapSessionLoad: Promise<void> | null = null;

export default function RelationsDataLoader({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hasStartedLoad = useRef(false);

  useEffect(() => {
    if (hasStartedLoad.current) return;

    hasStartedLoad.current = true;

    function loadRelationData(): Promise<void> {
      // Satu kali per sesi: pemuatan ulang akibat remount/perubahan rute memakai promise yang sama.
      if (!bootstrapSessionLoad) {
        bootstrapSessionLoad = runBootstrapLoad().then(ok => {
          if (!ok) bootstrapSessionLoad = null;
        });
      }
      return bootstrapSessionLoad;
    }

    async function runBootstrapLoad(): Promise<boolean> {
      try {
        const cached = await getClientCacheQuickly<BootstrapBundle>(BOOTSTRAP_CACHE_KEY);
        if (cached && cached.data) {
          applyBundleData(cached.data);
          void fetchBootstrapBundle(cached.etag).then(result => {
            if (result.bundle) {
              applyBundleData(result.bundle);
              void setClientCache(BOOTSTRAP_CACHE_KEY, result.bundle, result.etag);
            }
          }).catch(err => {
            console.warn('Background revalidation skipped:', err);
          });
          return true;
        }

        const { bundle, etag } = await fetchBootstrapBundle(null);
        if (bundle) {
          applyBundleData(bundle);
          void setClientCache(BOOTSTRAP_CACHE_KEY, bundle, etag);
        }
        return true;
      } catch (error) {
        hasStartedLoad.current = false;
        console.error('Failed to load database-backed game metadata:', error);
        return false;
      }
    }

    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleCallbackId: number | null = null;
    let timeoutId: number | null = null;
    let loadStarted = false;
    const startLoad = () => {
      loadStarted = true;
      void loadRelationData();
    };
    const scheduleLoad = () => {
      if (idleWindow.requestIdleCallback) {
        idleCallbackId = idleWindow.requestIdleCallback(() => {
          idleCallbackId = null;
          startLoad();
        }, { timeout: 1500 });
      } else {
        timeoutId = window.setTimeout(() => {
          timeoutId = null;
          startLoad();
        }, 250);
      }
    };
    const frameId = window.requestAnimationFrame(scheduleLoad);

    return () => {
      window.cancelAnimationFrame(frameId);
      if (idleCallbackId !== null) idleWindow.cancelIdleCallback?.(idleCallbackId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (!loadStarted) hasStartedLoad.current = false;
    };
  }, [pathname]);

  return children;
}
