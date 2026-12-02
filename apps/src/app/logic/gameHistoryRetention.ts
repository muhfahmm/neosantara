export const MAX_SAVED_NEWS_ITEMS = 500;
export const MAX_SAVED_NOTIFICATIONS = 200;

export interface RetainableNotification {
    id?: string;
    priority?: string;
    isRead?: boolean;
    isHandled?: boolean;
    tradeType?: string;
    actionable?: boolean;
}

const ACTIONABLE_NOTIFICATION_TYPES = new Set([
    'penawaran_hubungan_dagang',
    'penawaran_pakta_non_agresi',
    'penawaran_kontrak_penelitian',
    'penawaran_aliansi_pertahanan',
    'penawaran_kedutaan_besar',
    'keanggotaan_organisasi_pbb',
    'keanggotaan_organisasi_regional',
    'diserang',
    'bantuan_sekutu',
]);

export function pruneNewsHistory<T>(items: T[]): T[] {
    return items.length > MAX_SAVED_NEWS_ITEMS
        ? items.slice(0, MAX_SAVED_NEWS_ITEMS)
        : items;
}

export function pruneNotificationHistory<T extends RetainableNotification>(items: T[]): T[] {
    if (items.length <= MAX_SAVED_NOTIFICATIONS) return items;

    const isProtected = (notification: T) =>
        notification.priority === 'critical' ||
        notification.actionable === true ||
        String(notification.id || '').startsWith('war-') ||
        ACTIONABLE_NOTIFICATION_TYPES.has(String(notification.tradeType || '')) ||
        (!notification.isRead && !notification.isHandled);
    const protectedCount = items.reduce((count, item) => count + Number(isProtected(item)), 0);
    const resolvedSlots = Math.max(0, MAX_SAVED_NOTIFICATIONS - protectedCount);
    const retainedIndices = new Set<number>();
    let remainingResolvedSlots = resolvedSlots;

    items.forEach((item, index) => {
        if (isProtected(item)) {
            retainedIndices.add(index);
        } else if (remainingResolvedSlots > 0) {
            retainedIndices.add(index);
            remainingResolvedSlots -= 1;
        }
    });

    return items.filter((_, index) => retainedIndices.has(index));
}
