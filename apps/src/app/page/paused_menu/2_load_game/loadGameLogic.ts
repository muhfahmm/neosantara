import { stagePendingGameSave } from '@/app/logic/pendingGameSave';
import { fetchWithFirebaseAuth } from '@/lib/firebaseClient';
import type { ApiErrorResponse } from '@/lib/apiErrors';

export interface LoadGameSave {
    id: number;
    save_name: string;
    country_name: string;
    country_iso: string;
    game_date: string;
}

export async function fetchLoadableGameSaves(): Promise<LoadGameSave[]> {
    const response = await fetchWithFirebaseAuth('/api/game-save');
    if (!response.ok) {
        const errorData = await response.json().catch(() => null) as ApiErrorResponse | null;
        throw new Error(errorData?.errorCode || errorData?.error || 'SAVE_LIST_REQUEST_FAILED');
    }

    const data: unknown = await response.json();
    if (!Array.isArray(data)) {
        throw new Error('INVALID_SAVE_LIST_RESPONSE');
    }
    return data as LoadGameSave[];
}

export async function deleteGameSave(id: number): Promise<void> {
    const response = await fetchWithFirebaseAuth(`/api/game-save?id=${id}`, { method: 'DELETE' });
    if (!response.ok) {
        throw new Error('SAVE_DELETE_REQUEST_FAILED');
    }
}

export async function loadGameSave(save: LoadGameSave): Promise<void> {
    const response = await fetchWithFirebaseAuth(`/api/game-save?id=${save.id}`);
    if (!response.ok) {
        const error = await response.json().catch(() => null) as ApiErrorResponse | null;
        throw new Error(error?.errorCode || error?.error || 'SAVE_DETAILS_REQUEST_FAILED');
    }
    await stagePendingGameSave(await response.json());
    window.location.href = `/page/map_system?country=${encodeURIComponent(save.country_name)}`;
}
