'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { LogOut, AlertTriangle } from 'lucide-react';
import PausedMenuFrame from '../root_modals_design_menu/rootFrameMenu';
import { PausedMenuHeader } from '../root_modals_design_menu/PausedMenuHeader';
import { useLanguage } from './terjemahan_paused_menu/languageLogic';

interface ExitConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm?: () => void;
    title?: string;
    subtitle?: string;
    message?: string;
    confirmText?: string;
}

export function ExitConfirmModal({
    isOpen,
    onClose,
    onConfirm,
    title,
    subtitle,
    message,
    confirmText,
}: ExitConfirmModalProps) {
    const { t } = useLanguage();

    if (!isOpen) return null;

    const modalTitle = title ?? t('paused_menu.exitModal.defaultTitle');
    const modalSubtitle = subtitle ?? t('paused_menu.exitModal.defaultSubtitle');
    const modalMessage = message ?? t('paused_menu.exitModal.defaultMessage');
    const modalConfirmText = confirmText ?? t('paused_menu.exitModal.defaultConfirm');

    const handleExit = () => {
        if (onConfirm) {
            onConfirm();
        } else if (typeof window !== 'undefined') {
            window.close();
        }
        onClose();
    };

    const isExitWindow = modalConfirmText?.toLowerCase().includes('keluar') || modalConfirmText?.toLowerCase().includes('exit');

    const content = (
        <PausedMenuFrame zIndexClass="z-[9999999999]" ornamentCount={7}>
                <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto p-4 text-root-text custom-scrollbar sm:p-8">

                    <PausedMenuHeader
                        title={modalTitle}
                        onBack={onClose}
                        backLabel={t('paused_menu.exitModal.backLabel')}
                    />

                    {/* Konten Utama */}
                    <div className="flex-1 flex flex-col justify-center items-center space-y-6 my-4">
                        
                        {/* Ikon Peringatan */}
                        <div className="relative">
                            <div className={`w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg ${
                                isExitWindow
                                    ? 'bg-root-danger/15 border-2 border-root-danger/40 text-root-danger shadow-[0_0_20px_rgba(255,77,106,0.2)]'
                                    : 'bg-root-accent/15 border-2 border-root-accent/40 text-root-accent shadow-[0_0_20px_rgba(0,255,170,0.2)]'
                            }`}>
                                <LogOut className="w-10 h-10 stroke-[2.2]" />
                            </div>
                            <div className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-root-canvas border border-root-warning/60 flex items-center justify-center text-root-warning">
                                <AlertTriangle className="w-4 h-4" />
                            </div>
                        </div>

                        {/* Teks */}
                        <div className="text-center space-y-3 max-w-lg">
                            <div className={`text-[11px] font-black uppercase tracking-[0.25em] ${isExitWindow ? 'text-root-danger/80' : 'text-root-accent/70'}`}>
                                {modalSubtitle}
                            </div>
                            <h3 className="text-[length:var(--modal-font-title)] font-black text-root-text tracking-tight">
                                {modalTitle}
                            </h3>
                            <p className="text-sm font-semibold text-root-subtle leading-relaxed">
                                {modalMessage}
                            </p>
                        </div>
                    </div>

                    <footer className="flex shrink-0 justify-center border-t border-root-danger/20 pt-5">
                        <button
                            type="button"
                            onClick={handleExit}
                            className="inline-flex min-w-56 items-center justify-center gap-2 rounded-lg border border-root-danger/80 bg-root-danger px-6 py-3 text-sm font-black uppercase tracking-wider text-root-accent-ink shadow-lg transition-all hover:brightness-110 active:scale-[0.98] cursor-pointer"
                        >
                            <LogOut className="h-4 w-4" />
                            {modalConfirmText}
                        </button>
                    </footer>

                    <div className="flex items-center justify-center gap-1.5 text-root-accent/40 mt-4 shrink-0">
                        <div className="h-[1.5px] w-12 bg-gradient-to-r from-transparent to-root-accent/40" />
                        <span className="text-[10px] tracking-widest font-black uppercase">❖ ❖ ❖</span>
                        <div className="h-[1.5px] w-12 bg-gradient-to-l from-transparent to-root-accent/40" />
                    </div>
                </div>
        </PausedMenuFrame>
    );

    if (typeof document !== 'undefined') {
        return createPortal(content, document.body);
    }

    return content;
}

export default ExitConfirmModal;
