'use client';

import React from 'react';
import { createPortal } from 'react-dom';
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
    message,
    confirmText,
}: ExitConfirmModalProps) {
    const { t } = useLanguage();

    if (!isOpen) return null;

    const modalTitle = title ?? t('paused_menu.exitModal.defaultTitle');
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

    const content = (
        <div
            className="fixed inset-0 z-[9999999999] flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-modal-title"
            onClick={onClose}
        >
            <div
                className="w-full max-w-md rounded-lg border border-slate-800 bg-[#0f1622] p-6 sm:p-8 text-slate-100 shadow-2xl space-y-6"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="space-y-2">
                    <h2 id="exit-modal-title" className="text-xl font-semibold text-slate-100">
                        {modalTitle}
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-400">
                        {modalMessage}
                    </p>
                </div>

                <div className="flex items-center justify-end gap-4 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                        {t('paused_menu.exitModal.backLabel')}
                    </button>
                    <button
                        type="button"
                        onClick={handleExit}
                        className="px-5 py-2 rounded-md bg-red-600 hover:bg-red-500 text-sm font-medium text-white transition-colors cursor-pointer"
                    >
                        {modalConfirmText}
                    </button>
                </div>
            </div>
        </div>
    );

    if (typeof document !== 'undefined') {
        return createPortal(content, document.body);
    }

    return content;
}

export default ExitConfirmModal;
