import { createInboxNotificationText, getDefaultInboxText } from '@/app/page/menus/inbox/logic/notificationMessage';

export type EconomyNewsType = 'krisis_ekonomi' | 'pajak_baru';

export interface EconomyNewsData {
  id: string;
  type: EconomyNewsType;
  category: 'ekonomi_keuangan';
  countryName?: string;
  headline: string;
  content: string;
  timestamp: string;
  dateStr: string;
}

interface EconomyNotification {
  id?: string;
  title?: string;
  message?: string;
  timestamp?: string;
  tradeType?: string;
  countryName?: string;
}

export function generateEconomicCrisisNotification(
  countryName: string,
  cashBalance: number,
  dateStr: string,
  eventNumber: number,
  countryNameParamKey?: string
) {
  const titleKey = 'side_inbox.dynamicNotifications.economicCrisis.title';
  const titleParams = { country: countryName };
  const senderKey = 'side_inbox.dynamicNotifications.economicCrisis.sender';
  const messageKey = 'side_inbox.dynamicNotifications.economicCrisis.message';
  const messageParams = { country: countryName, cash: cashBalance };

  return {
    id: `economic-crisis-${dateStr}-${eventNumber}`,
    title: getDefaultInboxText(titleKey, titleParams),
    titleKey,
    titleParams,
    sender: getDefaultInboxText(senderKey),
    senderKey,
    ...createInboxNotificationText(messageKey, messageParams),
    ...(countryNameParamKey ? { messageParamKeys: { country: countryNameParamKey } } : {}),
    timestamp: dateStr,
    type: 'peringkat' as const,
    value: 0,
    isRead: false,
    tradeType: 'krisis_ekonomi',
    countryName,
  };
}

export function generateEconomyNews(
  notification: EconomyNotification
): EconomyNewsData | null {
  let type: EconomyNewsType | null = null;
  if (notification.tradeType === 'perubahan_pajak') {
    type = 'pajak_baru';
  } else if (notification.tradeType === 'krisis_ekonomi') {
    type = 'krisis_ekonomi';
  }
  if (!type) return null;

  const timestamp = notification.timestamp || new Date().toISOString().slice(0, 10);
  return {
    id: `news-${notification.id || `${timestamp}-${type}`}`,
    type,
    category: 'ekonomi_keuangan',
    headline: `side_news.headlines.${type}`,
    content: `side_news.contents.${type}`,
    timestamp,
    dateStr: timestamp,
  };
}
