import React from 'react';
import { Rocket, AlertTriangle, Shield } from 'lucide-react';
import { ICBMNotification } from './icbmLogic';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getInboxNotificationSender } from '@/app/page/menus/inbox/logic/notificationMessage';
import { getInboxNotificationMessage } from '@/app/page/menus/inbox/logic/notificationMessage';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';
import { getRealisticTargetLocationName } from '@/app/page/navigasi_menu/2_navigasi_bawah/6_pertahanan/5_icbm/modals_menu/5_ujicoba_icbm/ujicobaIcbmLogic';

interface ICBMNotificationProps {
 notification: ICBMNotification;
 onAccept?: () => void;
 onReject?: () => void;
}

export default function ICBMNotificationCard({ notification, onAccept, onReject }: ICBMNotificationProps) {
 const { t, language } = useLanguage();
 const isHandled = notification.isHandled;
 const translateTestText = (key: string, params?: Record<string, string | number>) =>
 t(`navigation_icbm_menu.${key}`, {
 ...params,
 ...(typeof params?.country === 'string'
 ? { country: getLocalizedCountryName(params.country, language) }
 : {}),
 });
 const localizedTargetLocation = notification.tradeType === 'ujicoba_nuklir' && notification.launcherCountry
 ? getRealisticTargetLocationName(
 notification.launcherCountry,
 notification.launcherCountry,
 translateTestText,
 ).realisticName
 : notification.targetLocation;
 const displayNotification = notification.tradeType === 'ujicoba_nuklir' && localizedTargetLocation
 ? {
 ...notification,
 targetLocation: localizedTargetLocation,
 messageParams: {
 ...notification.messageParams,
 target: localizedTargetLocation,
 },
 }
 : notification;

 return (
 <div className={`border-l-4 ${isHandled ? 'bg-emerald-950/30 border-emerald-500' : 'bg-red-950/50 border-red-600'} p-4 sm:p-5 rounded-r-2xl shadow-lg flex gap-4 items-start select-none relative overflow-hidden transition-all border border-red-500/30 `}>
 <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/50 text-red-500 flex items-center justify-center shrink-0 shadow-inner">
 <Rocket className="w-6 h-6 " />
 </div>

 <div className="flex-1 space-y-2">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <h4 className="text-sm font-black text-white uppercase tracking-wide leading-tight">
 {t('side_inbox.defense.icbmTitle') }
 </h4>
 <span className="text-[10px] font-bold text-red-300 bg-red-900/80 px-2.5 py-0.5 rounded-full border border-red-500/50 uppercase tracking-wider">
 {t('side_inbox.defense.icbmBadge')}
 </span>
 </div>

 <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
 {t('side_inbox.senderPrefix', { sender: getInboxNotificationSender(notification, t), date: notification.timestamp })}
 </p>

 <p className="text-xs font-medium text-slate-200 leading-relaxed pt-0.5">
 {getInboxNotificationMessage(displayNotification, t)}
 </p>

 <div className="bg-root-canvas border border-red-500/40 rounded-xl p-2.5 text-xs text-red-300 font-bold flex items-center justify-between">
 <span>{t('side_inbox.defense.targetLocation')}: {notification.tradeType === 'ujicoba_nuklir'
 ? localizedTargetLocation || notification.targetLocation || t('side_inbox.defense.defaultTargetLocation')
 : notification.targetCity || t('side_inbox.defense.defaultTargetLocation')}</span>
 <span className="text-red-400 font-black">{t('side_inbox.defense.estimatedImpact')}</span>
 </div>
 </div>
 </div>
 );
}
