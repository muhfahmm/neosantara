export type InboxNotificationRedirectMenu =
  | 'Menu:PBB'
  | 'Action:NaikkanKepuasan'
  | 'Dashboard:Populasi:Overview';

interface InboxNotificationRouteInput {
  type?: unknown;
  tradeType?: unknown;
}

export function getInboxNotificationRedirectMenu(
  notification: InboxNotificationRouteInput,
): InboxNotificationRedirectMenu | null {
  const notificationKind = typeof notification.tradeType === 'string'
    ? notification.tradeType
    : typeof notification.type === 'string'
      ? notification.type
      : '';

  if (
    notificationKind === 'usulan_resolusi_pbb' ||
    notificationKind === 'usulan_keamanan_pbb'
  ) {
    return 'Menu:PBB';
  }

  if (notification.type === 'kepuasan' || notification.type === 'peringkat') {
    return 'Action:NaikkanKepuasan';
  }

  if (notification.type === 'kesejahteraan') {
    return 'Dashboard:Populasi:Overview';
  }

  return null;
}
