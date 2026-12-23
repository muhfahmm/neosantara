import React from 'react';
import { Flame, Megaphone, ShieldAlert, MessageSquare, Banknote, EyeOff, Users } from 'lucide-react';
import { DemonstrasiNotification } from './demonstrasiEkonomiLogic';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getInboxNotificationMessage, getInboxNotificationSender, getInboxNotificationTitle } from '@/app/page/menus/inbox/logic/notificationMessage';

interface Props {
  notification: DemonstrasiNotification;
  onAction?: (actionType: 'hard_power' | 'dialog' | 'fulfill' | 'ignore') => void;
}

export default function DemonstrasiEkonomiNotificationCard({ notification, onAction }: Props) {
  const { t, language } = useLanguage();
  const isEkstrem = notification.severity === 'ekstrem';
  const isHandled = notification.demo_status === 'selesai' || notification.demo_status === 'kerusuhan';
  const statusKey = notification.demo_status
    ? ({ aktif: 'active', dialog: 'inDialogue', ignored: 'ignored', selesai: 'completed', kerusuhan: 'riot' } as const)[notification.demo_status]
    : 'ongoing';

  return (
    <div
      className={`rounded-lg border border-slate-800/90 border-l-2 bg-[#0f1622] p-4 sm:p-5 flex flex-col gap-3.5 select-none ${
        isEkstrem ? 'border-l-rose-500' : 'border-l-amber-500'
      }`}
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${isEkstrem ? 'text-rose-400' : 'text-amber-400'}`}>
          {isEkstrem ? <Flame className="w-5 h-5" /> : <Megaphone className="w-5 h-5" />}
        </div>
        <div className="flex-1 min-w-0 space-y-0.5">
          <h4 className="text-sm font-semibold text-slate-100 leading-snug">
            {getInboxNotificationTitle(notification, t)}
          </h4>
          <p className="text-[11px] text-slate-400">
            {t('side_inbox.senderPrefix', { sender: getInboxNotificationSender(notification, t), date: notification.timestamp })}
          </p>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-medium border ${
            notification.demo_status === 'selesai'
              ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-300'
              : notification.demo_status === 'kerusuhan'
              ? 'bg-rose-950/60 border-rose-500/30 text-rose-300'
              : 'bg-amber-950/60 border-amber-500/30 text-amber-300'
          }`}
        >
          {t(`side_inbox.demo.statuses.${statusKey}`)}
        </span>
      </div>

      {/* Message */}
      <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap">
        {getInboxNotificationMessage(notification, t)}
      </p>

      {/* Cause & Demonstrator Count */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-900/70 border border-slate-800/80 px-3 py-2 text-xs text-slate-300">
        <div className="flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>
            {t('side_inbox.demo.cause')}:{' '}
            <strong className="text-slate-100 font-semibold">{t(`side_inbox.demo.causes.${notification.cause}`)}</strong>
          </span>
        </div>
        {notification.demonstratorCount != null && (
          <div className="flex items-center gap-1.5 text-slate-300">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {t('side_inbox.demo.mass')}:{' '}
              <strong className="text-slate-100 font-mono">{Number(notification.demonstratorCount).toLocaleString(language)}</strong>{' '}
              {t('side_inbox.demo.people')}
            </span>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      {!isHandled && onAction && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => onAction('hard_power')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer"
            title={t('side_inbox.demo.tooltips.hardPower')}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('side_inbox.demo.hardPower')}</span>
          </button>

          <button
            type="button"
            onClick={() => onAction('dialog')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 transition-colors cursor-pointer"
            title={t('side_inbox.demo.tooltips.dialog')}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('side_inbox.demo.dialog')}</span>
          </button>

          <button
            type="button"
            onClick={() => onAction('fulfill')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
            title={t('side_inbox.demo.tooltips.fulfill')}
          >
            <Banknote className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('side_inbox.demo.fulfill')}</span>
          </button>

          <button
            type="button"
            onClick={() => onAction('ignore')}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
            title={t('side_inbox.demo.tooltips.ignore')}
          >
            <EyeOff className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t('side_inbox.demo.ignore')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
