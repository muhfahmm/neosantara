import { NextResponse } from 'next/server';
import { queryDb } from '@/lib/db';
import { API_ERROR_CODES, createApiErrorPayload } from '@/lib/apiErrors';

export async function GET() {
  try {
    const rows = await queryDb<any[]>('SELECT * FROM database_icbm_negara ORDER BY country_id ASC');
    return NextResponse.json(rows || []);
  } catch (error) {
    console.error('Error querying database_icbm_negara:', error);
    return NextResponse.json(createApiErrorPayload(API_ERROR_CODES.icbmDataLoadFailed), { status: 500 });
  }
}
