'use client';

import React, { useEffect, useState } from 'react';
import { ShieldAlert, RotateCcw, Globe, Swords, Flag } from 'lucide-react';
import { useRouter } from 'next/navigation';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

interface ModalsAnnexedGameOverProps {
    isOpen: boolean;
    countryName?: string;
    attackerCountry?: string;
    onRestart: () => void;
}

export default function ModalsAnnexedGameOver({
    isOpen,
    countryName = "",
    attackerCountry,
    onRestart,
}: ModalsAnnexedGameOverProps) {
    const router = useRouter();
    const { t, language } = useLanguage();
    const localizedCountryName = getLocalizedCountryName(countryName, language);
    const resolvedAttacker = attackerCountry
        ? getLocalizedCountryName(attackerCountry, language)
        : t('game.annexedModal.defaultAttacker');
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const t = setTimeout(() => setVisible(true), 100);
            return () => clearTimeout(t);
        } else {
            setVisible(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handlePilihNegara = () => {
        router.push('/page/map_system/pilih-negara');
    };

    return (
        <div
            className={`fixed inset-0 z-[350] flex items-center justify-center p-4 font-sans select-none transition-all duration-700 ${
                visible ? 'opacity-100' : 'opacity-0'
            }`}
        >
            {/* Dramatic Background Atmosphere */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-rose-950 via-red-950 to-slate-950 opacity-40 animate-pulse" />
                <div className="modal-responsive-shell absolute top-0 left-1/4 bg-red-600/30 rotate-12" />
                <div className="absolute top-0 right-1/3 w-[2px] h-full bg-rose-600/25 -rotate-12" />
            </div>

            {/* Modal Container */}
            <div
                className={`relative w-full max-w-[520px] transition-all duration-700 delay-150 ${
                    visible ? 'translate-y-0 scale-100' : 'translate-y-8 scale-95'
                }`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="annexed-game-over-title"
            >
                    <div className="modal-responsive-shell bg-root-canvas border-2 border-root-danger/80 rounded-3xl shadow-[0_0_80px_rgba(225,29,72,0.4)] overflow-hidden">
                        <RootInfoModalHeader
                            title={t('game.annexedModal.title')}
                            titleId="annexed-game-over-title"
                            icon={<ShieldAlert className="text-root-danger" />}
                            size="standard"
                            actions={<span className="text-[10px] font-black tracking-wider text-root-danger uppercase">{t('game.annexedModal.gameOver')}</span>}
                        />

                    {/* Content Section */}
                    <div className="bg-root-surface p-6 flex flex-col gap-5">
                        {/* Details Card */}
                        <div className="flex items-center justify-between bg-root-danger/10 border border-root-danger/30 rounded-2xl px-4 py-3.5 shadow-sm">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-xl bg-root-danger text-root-accent-ink">
                                    <Flag className="w-5 h-5" />
                                </div>
                                <div>
                                    <p className="text-[9px] font-black text-root-danger uppercase tracking-widest">{t('game.annexedModal.victimCountry')}</p>
                                    <p className="text-sm font-black text-root-text">{localizedCountryName}</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-[9px] font-black text-root-danger uppercase tracking-widest">{t('game.annexedModal.occupyingCountry')}</p>
                                <p className="text-sm font-black text-root-danger flex items-center gap-1 justify-end">
                                    <Swords className="w-3.5 h-3.5" />
                                    {resolvedAttacker}
                                </p>
                            </div>
                        </div>

                        {/* Narrative Description */}
                        <div className="bg-root-canvas/60 border border-root-border rounded-2xl p-4 shadow-inner">
                            <p className="text-[12px] font-medium text-root-body leading-relaxed text-center">
                                {t('game.annexedModal.description', { country: localizedCountryName, attacker: resolvedAttacker })}
                            </p>
                        </div>

                        {/* Divider */}
                        <div className="flex items-center gap-2">
                            <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent to-root-danger/60" />
                            <span className="text-[9px] font-black text-root-danger uppercase tracking-widest">{t('game.annexedModal.nextAction')}</span>
                            <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent to-root-danger/60" />
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={onRestart}
                                className="w-full flex items-center justify-center gap-2.5 bg-root-surface hover:bg-root-surface-hover active:bg-root-canvas border border-root-border rounded-xl py-3.5 text-root-text font-black text-[11px] tracking-widest uppercase transition-all duration-150 cursor-pointer shadow-lg hover:shadow-xl active:scale-[0.98] group"
                            >
                                <RotateCcw className="w-4 h-4 group-hover:rotate-180 transition-transform duration-500 text-root-warning" />
                                {t('game.annexedModal.restartSameCountry')}
                            </button>

                            <button
                                onClick={handlePilihNegara}
                                className="w-full flex items-center justify-center gap-2.5 bg-root-danger hover:bg-root-danger/90 active:bg-root-danger/80 border border-root-danger rounded-xl py-3.5 text-root-accent-ink font-black text-[11px] tracking-widest uppercase transition-all duration-150 cursor-pointer shadow-lg hover:shadow-xl active:scale-[0.98] group"
                            >
                                <Globe className="w-4 h-4 group-hover:rotate-12 transition-transform duration-300 text-root-accent-ink" />
                                {t('game.annexedModal.chooseNewCountry')}
                            </button>
                        </div>

                        {/* Fine Print */}
                        <p className="text-center text-[9px] text-root-muted font-medium">
                            {t('game.annexedModal.finePrint')}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
