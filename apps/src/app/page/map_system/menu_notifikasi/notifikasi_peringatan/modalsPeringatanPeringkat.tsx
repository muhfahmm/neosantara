'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { RootNotebookDecorations } from '@/app/page/root_modals_design_menu/RootNotebookDecorations';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';

interface ModalsPeringatanPeringkatProps {
    isOpen: boolean;
    onClose: () => void;
    currentRating: number;
    warningType?: "peringkat" | "kepuasan" | "kesejahteraan";
    currentValue?: number;
}

export function ModalsPeringatanPeringkat({ isOpen, onClose, currentRating, warningType = "peringkat", currentValue }: ModalsPeringatanPeringkatProps) {
    const { t } = useLanguage();
    if (!isOpen) return null;

    const displayValue = currentValue !== undefined ? currentValue : currentRating;

    const getWarningContent = () => {
        switch (warningType) {
            case "kepuasan":
                return {
                    title: t('game.warningModal.satisfaction.title'),
                    label: t('game.warningModal.satisfaction.label'),
                    desc: t('game.warningModal.satisfaction.desc')
                };
            case "kesejahteraan":
                return {
                    title: t('game.warningModal.welfare.title'),
                    label: t('game.warningModal.welfare.label'),
                    desc: t('game.warningModal.welfare.desc')
                };
            default:
                return {
                    title: t('game.warningModal.rank.title'),
                    label: t('game.warningModal.rank.label'),
                    desc: t('game.warningModal.rank.desc')
                };
        }
    };

    const content = getWarningContent();

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm font-sans select-none animate-fade-in">

            {/* Confirmation Frame */}
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="rank-warning-title"
                className="modal-responsive-shell bg-root-canvas border-2 border-root-danger/80 rounded-2xl shadow-2xl relative flex flex-col p-3.5 pl-[52px] animate-scale-up animate-in fade-in duration-300"
            >
                <RootNotebookDecorations count={7} />

                {/* Sheet Card */}
                <div className="flex-1 bg-root-surface border border-root-border rounded-r-xl shadow-inner relative p-6 flex flex-col justify-between overflow-hidden text-center">
                    <RootInfoModalHeader
                        title={content.title}
                        titleId="rank-warning-title"
                        onClose={onClose}
                        icon={<ShieldAlert className="text-root-danger" />}
                        size="compact"
                    />

                    {/* Decorative Divider Top */}
                    <div className="flex items-center justify-center gap-1.5 text-root-danger/60 shrink-0">
                        <div className="h-[1px] w-8 bg-gradient-to-r from-transparent to-root-danger/40" />
                        <span className="text-[8px] tracking-widest font-black text-root-danger">{t('game.warningModal.criticalBadge')}</span>
                        <div className="h-[1px] w-8 bg-gradient-to-l from-transparent to-root-danger/40" />
                    </div>

                    {/* Alert Warning Symbol & Content */}
                    <div className="flex flex-col items-center gap-3.5 my-3">
                        <div className="w-14 h-14 rounded-full bg-root-danger/10 border-2 border-root-danger flex items-center justify-center text-root-danger shadow-sm animate-bounce">
                            <ShieldAlert className="w-7 h-7" />
                        </div>

                        <div className="space-y-2">
                            <p className="text-[12px] font-extrabold text-root-text uppercase tracking-tight">
                                {content.label} <span className="text-root-danger font-black text-sm">{displayValue}/100</span>
                            </p>
                            <p className="text-[11px] font-medium text-root-body leading-relaxed px-1">
                                {content.desc}
                            </p>
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-3 shrink-0 pt-2 z-10">
                        <button
                            onClick={onClose}
                            className="flex-1 bg-root-danger hover:brightness-110 active:brightness-95 border border-root-danger/80 rounded py-2.5 text-center text-root-accent-ink font-black text-[11px] tracking-widest uppercase transition-all duration-150 cursor-pointer shadow hover:shadow-md active:scale-[0.98]"
                        >
                            {t('game.warningModal.acknowledge')}
                        </button>
                    </div>

                    {/* Decorative Divider Bottom */}
                    <div className="flex items-center justify-center gap-1.5 text-root-danger/60 shrink-0 mt-3">
                        <div className="h-[1px] w-8 bg-gradient-to-r from-transparent to-root-danger/40" />
                        <span className="text-[8px] tracking-widest font-black text-root-danger">❖ ❖ ❖</span>
                        <div className="h-[1px] w-8 bg-gradient-to-l from-transparent to-root-danger/40" />
                    </div>
                </div>
            </div>
        </div>
    );
}
