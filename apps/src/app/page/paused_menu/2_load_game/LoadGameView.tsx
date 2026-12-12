'use client';

import React from 'react';
import { Calendar, Globe, Trash2 } from 'lucide-react';
import type { LoadGameSave } from './loadGameLogic';
import { PausedMenuHeader } from '../../root_modals_design_menu/PausedMenuHeader';
import { useLanguage } from '../terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

interface LoadGameViewProps {
    saves: LoadGameSave[];
    isLoading: boolean;
    onBack: () => void;
    onLoad: (save: LoadGameSave) => void;
    onDelete: (id: number, event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function LoadGameView({ saves, isLoading, onBack, onLoad, onDelete }: LoadGameViewProps) {
    const { t, language } = useLanguage();

    return (
        <div className="flex flex-1 flex-col justify-between overflow-hidden">
            <PausedMenuHeader
                title={t('paused_menu.loadGameModal.title')}
                onBack={onBack}
                backLabel={t('paused_menu.settings.backLabel')}
            />
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {isLoading ? (
                    <p className="py-16 text-center text-xs font-bold text-root-subtle">
                        {t('paused_menu.loadGameModal.loading')}
                    </p>
                ) : saves.length === 0 ? (
                    <div className="py-20 text-center">
                        <p className="text-xs font-bold tracking-wider text-root-subtle">
                            {t('paused_menu.loadGameModal.emptyTitle')}
                        </p>
                        <p className="mx-auto mt-2 max-w-[220px] text-[10px] text-root-subtle/70">
                            {t('paused_menu.loadGameModal.emptyDesc')}
                        </p>
                    </div>
                ) : saves.map(save => (
                    <div
                        key={save.id}
                        onClick={() => onLoad(save)}
                        className="group flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-root-accent/20 bg-root-canvas p-3 text-left hover:border-root-accent/50"
                    >
                        <div className="flex min-w-0 items-start gap-2.5">
                            <img
                                src={`/images/flags/${save.country_iso?.toLowerCase() || 'un'}.png`}
                                className="mt-0.5 h-5 w-8 rounded-sm border border-root-accent/20 object-cover"
                                alt="flag"
                                onError={event => { event.currentTarget.src = '/images/flags/un.png'; }}
                            />
                            <div className="min-w-0">
                                <p className="truncate text-xs font-black text-root-text group-hover:text-root-accent">{save.save_name}</p>
                                <p className="mt-1 flex items-center gap-2 text-[9px] font-bold text-root-subtle">
                                    <Globe className="h-3 w-3" />{getLocalizedCountryName(save.country_name, language)}
                                    <Calendar className="h-3 w-3" />
                                    {new Date(save.game_date).toLocaleDateString(language, { day: 'numeric', month: 'short' })}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={event => onDelete(save.id, event)}
                            title={t('paused_menu.loadGameModal.deleteTitle')}
                            className="z-10 shrink-0 rounded bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}