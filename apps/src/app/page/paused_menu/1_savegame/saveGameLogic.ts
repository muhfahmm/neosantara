import { fetchWithFirebaseAuth } from '@/lib/firebaseClient';
import type { ApiErrorResponse } from '@/lib/apiErrors';

export interface GameSaveRecord {
    id: number;
    save_name: string;
    country_name: string;
    country_iso?: string;
    game_date: string;
    version?: number;
    schema_version?: string;
    updated_at?: string;
}

export async function fetchGameSaves(): Promise<GameSaveRecord[]> {
    const response = await fetchWithFirebaseAuth('/api/game-save');
    if (!response.ok) {
        const errorData = await response.json().catch(() => null) as ApiErrorResponse | null;
        throw new Error(errorData?.errorCode || errorData?.error || 'SAVE_LIST_REQUEST_FAILED');
    }

    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
        throw new Error('INVALID_SAVE_LIST_RESPONSE');
    }
    return data as GameSaveRecord[];
}

export async function saveGameToDatabase(payload: Record<string, unknown>): Promise<void> {
    const { kepuasan: _ignoredKepuasan, ...cleanPayload } = payload;
    void _ignoredKepuasan;
    const response = await fetchWithFirebaseAuth('/api/game-save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanPayload),
    });

    if (!response.ok) {
        const errorData = await response.json() as ApiErrorResponse;
        throw new Error(errorData.errorCode || errorData.error || 'SAVE_REQUEST_FAILED');
    }
}
