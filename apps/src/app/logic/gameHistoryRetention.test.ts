import assert from 'node:assert/strict';
import test from 'node:test';
import {
    MAX_SAVED_NEWS_ITEMS,
    MAX_SAVED_NOTIFICATIONS,
    pruneNewsHistory,
    pruneNotificationHistory,
} from './gameHistoryRetention.ts';

test('news history keeps only the newest configured number of items', () => {
    const news = Array.from(
        { length: MAX_SAVED_NEWS_ITEMS + 20 },
        (_, index) => MAX_SAVED_NEWS_ITEMS + 19 - index
    );
    const retained = pruneNewsHistory(news);

    assert.equal(retained.length, MAX_SAVED_NEWS_ITEMS);
    assert.equal(retained[0], MAX_SAVED_NEWS_ITEMS + 19);
    assert.equal(retained[retained.length - 1], 20);
});

test('notification pruning retains active items and removes oldest resolved items first', () => {
    const notifications = [
        { id: 'active', isRead: false, isHandled: false },
        ...Array.from({ length: MAX_SAVED_NOTIFICATIONS }, (_, index) => ({
            id: `resolved-${index}`,
            isRead: true,
        })),
    ];
    const retained = pruneNotificationHistory(notifications);

    assert.equal(retained.length, MAX_SAVED_NOTIFICATIONS);
    assert.equal(retained[0].id, 'active');
    assert.equal(retained.at(-1)?.id, `resolved-${MAX_SAVED_NOTIFICATIONS - 2}`);
});

test('critical or unresolved notifications are not discarded to meet the cap', () => {
    const notifications = Array.from({ length: MAX_SAVED_NOTIFICATIONS + 1 }, (_, index) => ({
        id: `active-${index}`,
        isRead: false,
        priority: index === 0 ? 'critical' : 'normal',
    }));

    assert.equal(pruneNotificationHistory(notifications).length, notifications.length);
});

test('read notifications with pending actions are retained', () => {
    const notifications = [
        { id: 'offer', tradeType: 'penawaran_aliansi_pertahanan', isRead: true },
        ...Array.from({ length: MAX_SAVED_NOTIFICATIONS }, (_, index) => ({
            id: `resolved-${index}`,
            isRead: true,
        })),
    ];

    const retained = pruneNotificationHistory(notifications);
    assert.equal(retained.length, MAX_SAVED_NOTIFICATIONS);
    assert.equal(retained[0].id, 'offer');
});
