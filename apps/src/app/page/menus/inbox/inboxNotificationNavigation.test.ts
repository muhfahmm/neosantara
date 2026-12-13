import assert from 'node:assert/strict';
import test from 'node:test';
import { getInboxNotificationRedirectMenu } from './inboxNotificationNavigation.ts';

test('PBB notification redirects to the PBB menu before its ranking notification type', () => {
  assert.equal(
    getInboxNotificationRedirectMenu({
      type: 'peringkat',
      tradeType: 'usulan_resolusi_pbb',
    }),
    'Menu:PBB',
  );
  assert.equal(
    getInboxNotificationRedirectMenu({
      type: 'peringkat',
      tradeType: 'usulan_keamanan_pbb',
    }),
    'Menu:PBB',
  );
});

test('other notification redirects keep their existing destinations', () => {
  assert.equal(
    getInboxNotificationRedirectMenu({ type: 'peringkat' }),
    'Action:NaikkanKepuasan',
  );
  assert.equal(
    getInboxNotificationRedirectMenu({ type: 'kesejahteraan' }),
    'Dashboard:Populasi:Overview',
  );
  assert.equal(getInboxNotificationRedirectMenu({ type: 'berita' }), null);
});
