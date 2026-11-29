import React from 'react';
import { Landmark, ArrowRight, Check } from 'lucide-react';
import { TempatUmumDefisitNotification } from './tempatUmumDefisitLogic';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getInboxNotificationSender } from '@/app/page/menus/inbox/logic/notificationMessage';
import { getInboxNotificationMessage } from '@/app/page/menus/inbox/logic/notificationMessage';

export interface TempatUmumDefisitNotificationCardProps {
  notification: TempatUmumDefisitNotification;
  onAccept?: () => void;
  onReject?: () => void;
  onRedirect?: () => void;
}

export default function TempatUmumDefisitNotificationCard({
  notification,
  onAccept,
  onReject,
  onRedirect
}: TempatUmumDefisitNotificationCardProps) {
  const { t } = useLanguage();
  const isHandled = notification.isHandled;

  return (
    <div
      className={`border border-root-border border-l-4 ${isHandled ? 'bg-root-success/10' : 'bg-root-accent/10'} p-4 sm:p-5 rounded-r-2xl shadow-lg flex gap-4 items-start select-none relative overflow-hidden transition-all`}
      style={{ borderLeftColor: isHandled ? 'var(--root-color-success)' : 'var(--root-color-accent)' }}
    >
      <div className={`w-11 h-11 rounded-xl ${isHandled ? 'bg-root-success/10 border-root-success/30 text-root-success' : 'bg-root-accent/10 border-root-accent/30 text-root-accent'} border flex items-center justify-center shrink-0 shadow-inner`}>
        {isHandled ? <Check className="w-6 h-6 text-emerald-400" /> : <Landmark className="w-6 h-6 animate-pulse text-blue-400" />}
      </div>

      <div className="flex-1 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-black text-root-text uppercase tracking-wide leading-tight">
            {t('side_inbox.basicNeeds.publicTitle') }
          </h4>
          <span className="text-[10px] font-bold text-root-accent bg-root-accent/10 px-2.5 py-0.5 rounded-full border border-root-accent/30 uppercase tracking-wider">
            {t('side_inbox.basicNeeds.publicBadge')}
          </span>
        </div>

        <p className="text-[10px] font-bold text-root-muted uppercase tracking-wider">
          {t('side_inbox.senderPrefix', { sender: getInboxNotificationSender(notification, t), date: notification.timestamp })}
        </p>

        <p className="text-xs font-medium text-root-body leading-relaxed pt-0.5">
          {getInboxNotificationMessage(notification, t)}
        </p>

        <div className="pt-2 flex items-center justify-end">
          {isHandled ? (
            <div className="text-[11px] font-bold text-root-success bg-root-success/10 px-3 py-1.5 rounded-xl border border-root-success/30 flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" />
              <span>{t('side_inbox.basicNeeds.resolved')}</span>
            </div>
          ) : (
            <button
              onClick={onRedirect || onAccept}
              className="px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider bg-root-accent hover:brightness-110 active:brightness-95 text-root-accent-ink rounded-xl transition-all cursor-pointer shadow-md flex items-center gap-1.5 font-bold"
            >
              <span>{t('side_inbox.basicNeeds.solveNow')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
