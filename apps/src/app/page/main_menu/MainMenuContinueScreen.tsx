'use client';

import { useState, type MouseEvent } from 'react';
import { ArrowLeft, Trash2, Loader2 } from 'lucide-react';
import { useLanguage } from '../paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';
import { signInWithGoogle, isGooglePopupCancellation, isAuthRequiredError } from '@/lib/firebaseClient';

export interface MainMenuSave {
  id: number;
  save_name: string;
  country_name: string;
  country_iso?: string;
  game_date: string;
  anggaran?: number;
  ideology?: string;
}

interface MainMenuContinueScreenProps {
  saves: MainMenuSave[];
  isLoading: boolean;
  isAuthenticated: boolean;
  onBack: () => void;
  onLoad: (save: MainMenuSave) => void;
  onDelete: (id: number, event: MouseEvent<HTMLButtonElement>) => void;
  onLoginSuccess: () => void;
}

export function MainMenuContinueScreen({
  saves,
  isLoading,
  isAuthenticated,
  onBack,
  onLoad,
  onDelete,
  onLoginSuccess,
}: MainMenuContinueScreenProps) {
  const { t, language } = useLanguage();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingDeleteSave, setPendingDeleteSave] = useState<MainMenuSave | null>(null);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
      setIsLoggingIn(false);
      onLoginSuccess();
    } catch (error) {
      if (isGooglePopupCancellation(error)) {
        setIsLoggingIn(false);
        return;
      }
      if (isAuthRequiredError(error)) {
        setAuthError('Konfigurasi Firebase belum lengkap di environment ini (.env.local).');
        setIsLoggingIn(false);
        return;
      }
      console.warn('Google Sign-in failed in MainMenuContinueScreen:', error);
      setAuthError(t('menu_utama.continue_auth.login_error'));
      setIsLoggingIn(false);
    }
  };

  return (
    <main className="min-h-screen min-h-[100dvh] bg-[#0b1018] text-slate-100 font-sans flex flex-col px-8 sm:px-14 lg:px-24 py-10">
      <header className="flex items-center gap-6 pb-8 border-b border-slate-800/80">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('menu_utama.credits.back')}</span>
        </button>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
          {t('menu_utama.continue_modal_title')}
        </h1>
      </header>

      <section className="flex-1 flex flex-col w-full max-w-4xl py-10">
        {!isAuthenticated ? (
          <div className="flex-1 flex flex-col justify-center max-w-md space-y-6">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-slate-100">
                {t('menu_utama.continue_auth.cloud_save_title')}
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                {t('menu_utama.continue_auth.cloud_save_description')}
              </p>
            </div>

            {authError && (
              <p className="text-sm text-red-400">{authError}</p>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoggingIn}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-md bg-white !text-slate-900 hover:bg-slate-200 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoggingIn ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('menu_utama.continue_auth.connecting')}</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>{t('menu_utama.continue_auth.login_google')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onBack}
                className="text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                {t('menu_utama.continue_auth.back_to_menu')}
              </button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="flex-1 flex items-center gap-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">{t('menu_utama.loading_saves')}</span>
          </div>
        ) : saves.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center max-w-md space-y-2">
            <h2 className="text-lg font-medium text-slate-200">
              {t('menu_utama.no_saves_title')}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {t('menu_utama.no_saves_desc')}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80 border-b border-slate-800/80">
            {saves.map((save) => (
              <div
                key={save.id}
                className="group flex items-center gap-4 py-4 transition-colors hover:bg-white/[0.02] px-2 -mx-2 rounded-md"
              >
                <button
                  type="button"
                  onClick={() => onLoad(save)}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left cursor-pointer"
                >
                  <img
                    src={`/images/flags/${save.country_iso?.toLowerCase() || 'un'}.png`}
                    className="h-7 w-10 shrink-0 rounded-sm object-cover opacity-90"
                    alt=""
                    aria-hidden="true"
                    onError={(event) => {
                      event.currentTarget.src = '/images/flags/un.png';
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-medium text-slate-100 group-hover:text-amber-300 transition-colors">
                      {save.save_name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                      <span>{getLocalizedCountryName(save.country_name, language)}</span>
                      <span className="text-slate-700">·</span>
                      <span>
                        {new Date(save.game_date).toLocaleDateString(language, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                      {save.anggaran !== undefined && (
                        <>
                          <span className="text-slate-700">·</span>
                          <span>{save.anggaran.toLocaleString(language, { maximumFractionDigits: 2 })} NEO</span>
                        </>
                      )}
                      {save.ideology && (
                        <>
                          <span className="text-slate-700">·</span>
                          <span>{save.ideology}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setPendingDeleteSave(save);
                  }}
                  title={t('menu_utama.delete_save_title')}
                  aria-label={`${t('menu_utama.delete_save_title')}: ${save.save_name}`}
                  className="shrink-0 p-2 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {pendingDeleteSave && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDeleteSave(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-800 bg-[#0f1622] p-6 sm:p-8 text-slate-100 shadow-2xl space-y-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="space-y-2">
              <h2 className="text-lg font-semibold text-slate-100">
                {t('menu_utama.delete_save_title')}
              </h2>
              <p className="text-sm leading-relaxed text-slate-400">
                {t('menu_utama.confirm_delete_save')}
              </p>
            </div>
            <div className="flex items-center justify-end gap-4 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteSave(null)}
                className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                {t('paused_menu.exitModal.backLabel')}
              </button>
              <button
                type="button"
                onClick={(event) => {
                  const target = pendingDeleteSave;
                  setPendingDeleteSave(null);
                  onDelete(target.id, event);
                }}
                className="px-5 py-2 rounded-md bg-red-600 hover:bg-red-500 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                {t('menu_utama.delete_save_title')}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
