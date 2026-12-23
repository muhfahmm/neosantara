'use client';

import React, { useState, useEffect } from 'react';
import { LogOut, User as UserIcon } from 'lucide-react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { ExitConfirmModal } from './paused_menu/ExitConfirmModal';
import { CreditsMenu } from './credits_menu/CreditsMenu';
import { MainMenuContinueScreen, type MainMenuSave } from './main_menu/MainMenuContinueScreen';
import { MainMenuSettingsScreen } from './main_menu/MainMenuSettingsScreen';
import { soundManager } from '@/lib/soundManager';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { stagePendingGameSave } from '@/app/logic/pendingGameSave';
import {
    checkIsUserAuthenticated,
    fetchWithFirebaseAuth,
    observeFirebaseAuth,
    signOutFromFirebase,
    isAuthRequiredError
} from '@/lib/firebaseClient';
import { SaveAuthRequiredModal } from './paused_menu/1_savegame/SaveAuthRequiredModal';

const WorldMapCanvas = () => {
    const [landPaths, setLandPaths] = useState<string[]>([]);

    useEffect(() => {
        let isMounted = true;
        import('./map_system/rust_map_mobile/mobilePrebakedPaths')
            .then(({ MOBILE_PREBAKED_CONTINENTS }) => {
                if (isMounted) setLandPaths(Object.values(MOBILE_PREBAKED_CONTINENTS));
            })
            .catch((error: unknown) => {
                console.error('Failed to load the main menu map:', error);
            });
        return () => {
            isMounted = false;
        };
    }, []);

    return (
        <div
            className="absolute inset-0 z-0 pointer-events-none overflow-hidden flex items-center justify-center"
            aria-hidden="true"
        >
            <svg
                viewBox="0 0 1000 500"
                className="w-full h-full object-cover scale-[1.12] translate-x-[14%] opacity-100 select-none"
                preserveAspectRatio="xMidYMid slice"
                fill="none"
            >
                <g
                    fill="#1a2433"
                    stroke="#334155"
                    strokeWidth="0.6"
                    strokeLinejoin="round"
                >
                    {landPaths.map((path, index) => (
                        <path key={index} d={path} />
                    ))}
                </g>
            </svg>
            {/* Darken left edge softly so menu text has effortless contrast */}
            <div
                className="absolute inset-0"
                style={{
                    background: 'linear-gradient(90deg, rgba(11,16,24,0.94) 0%, rgba(11,16,24,0.72) 38%, rgba(11,16,24,0.18) 100%)',
                }}
            />
        </div>
    );
};

export default function PlayMenuPage() {
    const { t } = useLanguage();
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [isAuthLoading, setIsAuthLoading] = useState(true);

    const [mainMenuScreen, setMainMenuScreen] = useState<'menu' | 'continue' | 'settings' | 'credits'>('menu');
    const [isExitModalOpen, setIsExitModalOpen] = useState(false);
    const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
    const [saveFiles, setSaveFiles] = useState<MainMenuSave[]>([]);
    const [isLoadingSaves, setIsLoadingSaves] = useState(false);

    useEffect(() => {
        if (soundManager) {
            soundManager.playMusic();
        }

        const unsubscribe = observeFirebaseAuth(
            (user) => {
                setCurrentUser(user);
                setIsAuthLoading(false);
            },
            () => {
                setIsAuthLoading(false);
            }
        );

        return () => {
            unsubscribe();
        };
    }, []);

    const fetchSaveFiles = async () => {
        setIsLoadingSaves(true);
        try {
            const response = await fetchWithFirebaseAuth('/api/game-save');
            if (!response.ok) {
                if (response.status === 401) {
                    setIsAuthModalOpen(true);
                    return;
                }
                throw new Error(t('menu_utama.auth.load_saves_failed'));
            }
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error(t('menu_utama.auth.invalid_saves_response'));
            setSaveFiles(data);
        } catch (error) {
            console.error('Error fetching save files:', error);
            if (isAuthRequiredError(error)) {
                setIsAuthModalOpen(true);
            } else {
                alert(t('menu_utama.auth.load_saves_failed'));
            }
        } finally {
            setIsLoadingSaves(false);
        }
    };

    const openContinueScreen = async () => {
        setMainMenuScreen('continue');
        const isAuth = await checkIsUserAuthenticated();
        if (isAuth) {
            fetchSaveFiles();
        }
    };

    const handleDeleteSave = async (id: number, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!window.confirm(t('menu_utama.confirm_delete_save'))) return;
        try {
            const response = await fetchWithFirebaseAuth(`/api/game-save?id=${id}`, { method: 'DELETE' });
            if (response.ok) {
                setSaveFiles(prev => prev.filter(save => save.id !== id));
            } else {
                alert(t('menu_utama.delete_save_failed'));
            }
        } catch (error) {
            console.error('Error deleting save:', error);
            alert(t('menu_utama.delete_save_error'));
        }
    };

    const handleLoadSave = async (save: MainMenuSave) => {
        try {
            const response = await fetchWithFirebaseAuth(`/api/game-save?id=${save.id}`);
            if (!response.ok) throw new Error(t('menu_utama.auth.load_save_failed'));
            await stagePendingGameSave(await response.json());
            window.location.href = `/page/map_system?country=${encodeURIComponent(save.country_name)}`;
        } catch (error) {
            console.error('Failed to prepare save for dimuat:', error);
            alert(t('menu_utama.auth.load_save_failed'));
        }
    };

    if (mainMenuScreen === 'continue') {
        return (
            <MainMenuContinueScreen
                saves={saveFiles}
                isLoading={isLoadingSaves}
                isAuthenticated={Boolean(currentUser)}
                onBack={() => setMainMenuScreen('menu')}
                onLoad={handleLoadSave}
                onDelete={handleDeleteSave}
                onLoginSuccess={() => {
                    fetchSaveFiles();
                }}
            />
        );
    }

    if (mainMenuScreen === 'settings') {
        return <MainMenuSettingsScreen onBack={() => setMainMenuScreen('menu')} />;
    }

    if (mainMenuScreen === 'credits') {
        return <CreditsMenu onBack={() => setMainMenuScreen('menu')} />;
    }

    const menuItems = [
        { id: 'start', label: t('menu_utama.start_label'), path: '/page/map_system/pilih-negara', primary: true },
        { id: 'continue', label: t('menu_utama.continue_label'), path: '#', primary: false },
        { id: 'settings', label: t('menu_utama.settings_label'), path: '#', primary: false },
        { id: 'credits', label: t('menu_utama.credits_label'), path: '#', primary: false },
        { id: 'exit', label: t('menu_utama.exit_label'), path: '#', primary: false },
    ];

    return (
        <div className="relative min-h-screen min-h-[100dvh] bg-[#0b1018] text-slate-100 flex flex-col justify-between px-8 sm:px-14 lg:px-24 py-10 overflow-hidden font-sans">
            <WorldMapCanvas />

            {/* Top right quiet account control */}
            <div className="relative z-10 flex justify-end items-center min-h-[32px]">
                {isAuthLoading ? null : currentUser ? (
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                            {currentUser.photoURL ? (
                                <img
                                    src={currentUser.photoURL}
                                    alt={currentUser.displayName || t('menu_utama.auth.account')}
                                    className="w-6 h-6 rounded-full object-cover opacity-90"
                                />
                            ) : (
                                <UserIcon className="w-4 h-4 text-slate-400" />
                            )}
                            <span className="text-xs text-slate-300 max-w-[160px] truncate">
                                {currentUser.displayName || currentUser.email?.split('@')[0] || t('menu_utama.auth.commander')}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={async () => {
                                if (window.confirm(t('menu_utama.auth.sign_out_confirm'))) {
                                    await signOutFromFirebase();
                                }
                            }}
                            title={t('menu_utama.auth.sign_out')}
                            aria-label={t('menu_utama.auth.sign_out')}
                            className="p-1.5 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                        </button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsAuthModalOpen(true)}
                        className="text-xs text-slate-400 hover:text-white tracking-wide transition-colors cursor-pointer"
                    >
                        {t('menu_utama.auth.login_google') || 'Login Google'}
                    </button>
                )}
            </div>

            {/* Center-left classic game title + menu */}
            <main className="relative z-10 max-w-md">
                <h1 className="text-5xl sm:text-6xl font-bold tracking-[0.06em] text-[#f1f5f9] leading-none">
                    NEOSANTARA
                </h1>
                <p className="mt-3 text-sm text-slate-400 tracking-wide">
                    {t('menu_utama.subtitle')}
                </p>

                <nav aria-label="Main Menu" className="mt-12 flex flex-col items-start gap-4">
                    {menuItems.map((item) => {
                        const isExit = item.id === 'exit';
                        const cls = `text-left text-lg sm:text-xl tracking-wide transition-all duration-150 cursor-pointer select-none ${
                            item.primary
                                ? 'font-semibold text-white hover:text-amber-300 hover:translate-x-1.5'
                                : isExit
                                    ? 'font-normal text-slate-500 hover:text-red-400 hover:translate-x-1.5'
                                    : 'font-normal text-slate-300 hover:text-white hover:translate-x-1.5'
                        }`;

                        if (item.id === 'continue') {
                            return (
                                <button key={item.id} type="button" onClick={openContinueScreen} className={cls}>
                                    {item.label}
                                </button>
                            );
                        }

                        if (item.path === '#') {
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => {
                                        if (item.id === 'exit') {
                                            setIsExitModalOpen(true);
                                        } else if (item.id === 'settings') {
                                            setMainMenuScreen('settings');
                                        } else if (item.id === 'credits') {
                                            setMainMenuScreen('credits');
                                        }
                                    }}
                                    className={cls}
                                >
                                    {item.label}
                                </button>
                            );
                        }

                        return (
                            <Link key={item.id} href={item.path} className={cls}>
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
            </main>

            {/* Quiet bottom version */}
            <div className="relative z-10 text-[11px] text-slate-600 tracking-wider">
                v2026.1.0
            </div>

            <ExitConfirmModal
                isOpen={isExitModalOpen}
                onClose={() => setIsExitModalOpen(false)}
                onConfirm={() => {
                    if (soundManager) {
                        soundManager.stopMusic();
                    }
                    if (typeof window !== 'undefined') {
                        window.close();
                    }
                }}
            />

            <SaveAuthRequiredModal
                isOpen={isAuthModalOpen}
                actionContext="load"
                onClose={() => setIsAuthModalOpen(false)}
                onLoginSuccess={() => {
                    setIsAuthModalOpen(false);
                    fetchSaveFiles();
                    setMainMenuScreen('continue');
                }}
            />
        </div>
    );
}
