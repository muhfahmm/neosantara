import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/db';
import {
  getCachedResponse,
  setCachedResponse,
  buildCachedApiResponse,
} from '@/lib/apiResponseCache';

const CACHE_KEY = 'api_kebijakan_subsidi';
const CACHE_TTL = 300 * 1000; // 5 menit

export interface KebijakanSubsidiRow {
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

export async function GET(request: Request) {
  try {
    const cached = getCachedResponse(CACHE_KEY, CACHE_TTL);
    if (cached) {
      return buildCachedApiResponse(request, cached);
    }

    const rows = await queryDb<KebijakanSubsidiRow[]>(
      'SELECT id, item_id, name, category, description, is_subsidized_default, budget_cost, approval_impact, inflation_reduction, demo_risk FROM database_kebijakan_subsidi ORDER BY id ASC'
    );

    const payload = await setCachedResponse(CACHE_KEY, rows);
    return buildCachedApiResponse(request, payload);
  } catch (error) {
    console.error('Error in /api/kebijakan-subsidi:', error);
    const message = error instanceof Error ? error.message : 'Unknown database error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
