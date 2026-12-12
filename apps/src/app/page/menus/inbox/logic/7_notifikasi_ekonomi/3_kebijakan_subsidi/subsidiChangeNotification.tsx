import React from 'react';
import { HandHelping, AlertTriangle } from 'lucide-react';
import { SubsidiChangeNotification } from './subsidiChangeLogic';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getInboxNotificationMessage, getInboxNotificationSender, getInboxNotificationTitle } from '@/app/page/menus/inbox/logic/notificationMessage';

interface SubsidiChangeNotificationProps {
 notification: SubsidiChangeNotification;
 onAccept?: () => void;
 onReject?: () => void;
}

export default function SubsidiChangeNotificationCard({ notification, onAccept, onReject }: SubsidiChangeNotificationProps) {
 const { t } = useLanguage();
 const isSubsidized = notification.isSubsidized;
 const subsidyNameKey = notification.messageParamKeys?.subsidyName;
 const subsidyName = subsidyNameKey ? t(subsidyNameKey) : notification.subsidyName;

 return (
 <div className={`border-l-4 ${isSubsidized ? 'bg-root-modal-positive-bg border-root-modal-positive' : 'bg-root-modal-negative-bg border-root-modal-negative'} p-4 sm:p-5 rounded-r-2xl shadow-lg flex gap-4 items-start select-none relative overflow-hidden transition-all border ${isSubsidized ? 'border-root-modal-positive-border' : 'border-root-modal-negative/30'}`}>
 <div className={`w-11 h-11 rounded-xl ${isSubsidized ? 'bg-root-modal-positive-bg-strong border-root-modal-positive-border text-root-modal-positive' : 'bg-root-modal-negative-bg border-root-modal-negative/30 text-root-modal-negative'} border flex items-center justify-center shrink-0 shadow-inner`}>
 {isSubsidized ? <HandHelping className="w-6 h-6 text-root-modal-positive" /> : <AlertTriangle className="w-6 h-6 text-root-modal-negative" />}
 </div>

 <div className="flex-1 space-y-2">
 <div className="flex flex-wrap items-center justify-between gap-2">
 <h4 className="text-sm font-black text-root-text uppercase tracking-wide leading-tight">
 {getInboxNotificationTitle(notification, t)}
 </h4>
 <span className={`text-[10px] font-bold ${isSubsidized ? 'text-root-modal-positive bg-root-modal-positive-bg-strong border-root-modal-positive-border' : 'text-root-modal-negative bg-root-modal-negative-bg border-root-modal-negative/30'} px-2.5 py-0.5 rounded-full border uppercase tracking-wider`}>
 {t(isSubsidized ? 'game.notification.subsidyActive' : 'game.notification.subsidyInactive')}
 </span>
 </div>

 <p className="text-[10px] font-bold text-root-subtle uppercase tracking-wider">
 {t('side_inbox.senderPrefix', { sender: getInboxNotificationSender(notification, t), date: notification.timestamp })}
 </p>

 <p className="text-xs font-medium text-root-body leading-relaxed pt-0.5">
 {getInboxNotificationMessage(notification, t)}
 </p>

 <div className="bg-root-canvas border border-root-border rounded-xl p-2.5 text-xs text-root-body font-bold flex items-center justify-between">
 <span>{t('game.notification.subsidyProgram')}: {subsidyName}</span>
 <span className={isSubsidized ? 'text-root-modal-positive font-black' : 'text-root-modal-negative font-black'}>
 {t('game.notification.subsidyStatus')}: {t(isSubsidized ? 'game.notification.active' : 'game.notification.inactive')}
 </span>
 </div>
 </div>
 </div>
 );
}
