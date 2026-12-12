import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/db';
import {
  getCachedResponse,
  setCachedResponse,
  buildCachedApiResponse,
  type CachedPayload,
} from '@/lib/apiResponseCache';

const CACHE_KEY = 'api_game_bootstrap_v2';
const CACHE_TTL = 120 * 1000;

interface RelationRow {
  country_id: number;
  country_slug: string;
  target_country_id: number;
  relation: number;
}

interface EmbassyRow {
  country_slug: string;
  mitra_country: string;
  embassy_type: string;
  status: string;
}

interface TradeAgreementRow {
  country_slug: string;
  mitra_no: number;
  mitra_country: string;
  trade_type: string;
  status: string;
}

interface BuildingMetadataRow {
  source_file: string;
  file_order: number;
  entry_key: string;
  entry_order: number;
  metadata: Record<string, unknown>;
}

interface KebijakanSubsidiRow {
  id: number;
  item_id: string;
  name: string;
  category: string;
  description: string;
  is_subsidized_default: number | boolean;
  budget_cost: number;
  approval_impact: number;
  inflation_reduction: number;
  demo_risk: string;
}

let bootstrapRefresh: Promise<CachedPayload> | null = null;

function refreshBootstrap(): Promise<CachedPayload> {
  if (!bootstrapRefresh) {
    bootstrapRefresh = loadBootstrapPayload().finally(() => {
      bootstrapRefresh = null;
    });
  }
  return bootstrapRefresh;
}

export async function GET(request: Request) {
  try {
    const cached = getCachedResponse(CACHE_KEY, CACHE_TTL);
    if (cached) {
      return buildCachedApiResponse(request, cached);
    }
    // Stale-while-revalidate sisi server: sajikan data lama, segarkan di latar belakang.
    const stale = getCachedResponse(CACHE_KEY, Number.POSITIVE_INFINITY);
    if (stale) {
      void refreshBootstrap().catch((error: unknown) => console.error('game-bootstrap refresh failed:', error));
      return buildCachedApiResponse(request, stale);
    }
    const payload = await refreshBootstrap();
    return buildCachedApiResponse(request, payload);
  } catch (error) {
    console.error('Error in /api/game-bootstrap:', error);
    const message = error instanceof Error ? error.message : 'Unknown database error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function loadBootstrapPayload(): Promise<CachedPayload> {
  {
    const [relations, embassies, tradeAgreements, buildingRows, subsidyPolicies] = await Promise.all([
      queryDb<RelationRow[]>(
        'SELECT country_id, country_slug, target_country_id, relation FROM database_hubungan_antar_negara ORDER BY country_id, target_country_id'
      ),
      queryDb<EmbassyRow[]>(
        'SELECT country_slug, mitra_country, embassy_type, status FROM database_kedutaan_besar ORDER BY country_id, mitra_no'
      ),
      queryDb<TradeAgreementRow[]>(
        'SELECT country_slug, mitra_no, mitra_country, trade_type, status FROM database_mitra_perdagangan ORDER BY country_id, mitra_no'
      ),
      queryDb<BuildingMetadataRow[]>(
        'SELECT source_file, file_order, entry_key, entry_order, metadata FROM database_building_metadata ORDER BY file_order, entry_order'
      ),
      queryDb<KebijakanSubsidiRow[]>(
        'SELECT id, item_id, name, category, description, is_subsidized_default, budget_cost, approval_impact, inflation_reduction, demo_risk FROM database_kebijakan_subsidi ORDER BY id ASC'
      ),
    ]);

    const buildingMetadata: Record<string, unknown> = {};
    for (const row of buildingRows) {
      let parsed = row.metadata;
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = {};
        }
      }
      buildingMetadata[row.entry_key] = parsed;
    }

    const slugById = new Map<number, string>();
    for (const row of relations) {
      if (!slugById.has(row.country_id)) {
        slugById.set(row.country_id, row.country_slug);
      }
    }
    const sortedIds = Array.from(slugById.keys()).sort((a, b) => a - b);
    const idToIndex = new Map<number, number>();
    const slugs = sortedIds.map((id, idx) => {
      idToIndex.set(id, idx);
      return slugById.get(id)!;
    });
    const n = slugs.length;
    const matrixBytes = new Uint8Array(n * n);
    matrixBytes.fill(50);
    for (let i = 0; i < n; i++) matrixBytes[i * n + i] = 100;
    for (const row of relations) {
      const i = idToIndex.get(row.country_id);
      const j = idToIndex.get(row.target_country_id);
      if (i !== undefined && j !== undefined) {
        matrixBytes[i * n + j] = Math.max(0, Math.min(100, row.relation));
      }
    }
    const relationMatrix = {
      slugs,
      valuesBase64: Buffer.from(matrixBytes).toString('base64'),
    };

    const bundle = {
      relationMatrix,
      embassies,
      tradeAgreements,
      buildingMetadata,
      subsidyPolicies,
    };

    return setCachedResponse(CACHE_KEY, bundle);
  }
}
