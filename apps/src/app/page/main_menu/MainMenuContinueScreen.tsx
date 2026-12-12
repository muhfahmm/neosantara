'use client';

import { useState, type MouseEvent } from 'react';
import { ArrowLeft, CalendarDays, Globe, Landmark, Trash2, LogIn, AlertTriangle, Loader2 } from 'lucide-react';
import { useLanguage } from '../paused_menu/terjemahan_paused_menu/languageLogic';
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';
import { signInWithGoogle, isGooglePopupCancellation } from '@/lib/firebaseClient';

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
      console.error('Google Sign-in failed in MainMenuContinueScreen:', error);
      setAuthError(t('menu_utama.continue_auth.login_error'));
      setIsLoggingIn(false);
    }
  };

  return (
    <main className="relative isolate flex min-h-screen min-h-[100dvh] flex-col overflow-hidden bg-root-canvas font-sans text-root-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage: 'linear-gradient(var(--root-color-accent, #00FFAA) 1px, transparent 1px), linear-gradient(90deg, var(--root-color-accent, #00FFAA) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />
      <header className="relative z-10 flex shrink-0 items-center gap-4 border-b border-root-border bg-root-surface/80 px-4 py-4 sm:px-8 lg:px-12">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-root-border bg-root-surface px-3 text-xs font-bold uppercase tracking-wider text-root-muted transition hover:border-root-accent/40 hover:text-root-accent cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('menu_utama.credits.back')}
        </button>
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-root-accent">
            NEOSANTARA • SAVE ARCHIVE
          </p>
          <h1 className="truncate text-base font-black uppercase tracking-[0.16em] sm:text-xl text-root-text">
            {t('menu_utama.continue_modal_title')}
          </h1>
        </div>
      </header>

      <section className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-8 sm:py-10">
        {!isAuthenticated ? (
          /* Card Akses Cloud Save ketika belum login Google (Tampilan Halaman Penuh Konsisten) */
          <div className="flex flex-1 flex-col items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-2xl border border-root-border bg-root-surface p-6 sm:p-10 shadow-2xl flex flex-col items-center text-center space-y-6">
              <div className="relative">
                <div className="w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg bg-root-warning/15 border-2 border-root-warning/40 text-root-warning shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                  <LogIn className="w-10 h-10 stroke-[2.2]" />
                </div>
                <div className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-root-canvas border border-root-warning/60 flex items-center justify-center text-root-warning shadow">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>

              <div className="space-y-2 max-w-md">
                <div className="text-[11px] font-black uppercase tracking-[0.25em] text-root-warning">
                  {t('menu_utama.continue_auth.load_error')}
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-root-text tracking-tight uppercase">
                  {t('menu_utama.continue_auth.cloud_save_title')}
                </h2>
                <p className="text-xs sm:text-sm font-semibold text-root-muted leading-relaxed">
                  {t('menu_utama.continue_auth.cloud_save_description')}
                </p>
              </div>

              {authError && (
                <div className="w-full rounded-lg border border-root-danger/30 bg-root-danger/10 p-3 text-xs font-semibold text-root-danger">
                  {authError}
                </div>
              )}

              <div className="w-full space-y-3 pt-2">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isLoggingIn}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-white text-slate-900 hover:bg-slate-100 active:scale-[0.98] transition-all duration-150 cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {isLoggingIn ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-slate-800" />
                      <span>{t('menu_utama.continue_auth.connecting')}</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" viewBox="0 0 24 24">
                        <path
                          fill="#4285F4"
                          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                        />
                      </svg>
                      <span>{t('menu_utama.continue_auth.login_google')}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onBack}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-xs uppercase tracking-wider bg-root-canvas border border-root-border text-root-muted hover:text-root-text hover:bg-root-surface transition-all cursor-pointer"
                >
                  {t('menu_utama.continue_auth.back_to_menu')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Tampilan Daftar Save Game jika sudah terautentikasi */
          <>
            <div className="mb-5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-root-accent/80">
              <span className="h-px flex-1 bg-root-accent/20" />
              <span>{t('menu_utama.continue_sub')}</span>
              <span className="h-px flex-1 bg-root-accent/20" />
            </div>

            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-4 text-root-muted">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-root-accent/20 border-t-root-accent" />
                  <p className="text-sm font-bold">{t('menu_utama.loading_saves')}</p>
                </div>
              ) : saves.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-root-border bg-root-surface px-5 text-center">
                  <Globe className="mb-4 h-10 w-10 text-root-muted" aria-hidden="true" />
                  <h2 className="text-sm font-black uppercase tracking-wider text-root-text">
                    {t('menu_utama.no_saves_title')}
                  </h2>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-root-muted">
                    {t('menu_utama.no_saves_desc')}
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 lg:grid-cols-2">
                  {saves.map((save) => (
                    <article
                      key={save.id}
                      className="group flex min-w-0 items-center gap-4 rounded-xl border border-root-border bg-root-surface p-4 transition hover:border-root-accent/40 hover:bg-root-surface-hover"
                    >
                      <button
                        type="button"
                        onClick={() => onLoad(save)}
                        className="flex min-w-0 flex-1 items-start gap-4 text-left cursor-pointer"
                      >
                        <img
                          src={`/images/flags/${save.country_iso?.toLowerCase() || 'un'}.png`}
                          className="mt-0.5 h-8 w-12 shrink-0 rounded border border-root-border object-cover"
                          alt=""
                          aria-hidden="true"
                          onError={(event) => {
                            event.currentTarget.src = '/images/flags/un.png';
                          }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-black uppercase text-root-text transition group-hover:text-root-accent">
                            {save.save_name}
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] font-bold text-root-muted">
                            <span className="inline-flex items-center gap-1.5">
                              <Globe className="h-3.5 w-3.5 text-root-accent" />
                              {getLocalizedCountryName(save.country_name, language)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="h-3.5 w-3.5 text-blue-400" />
                              {new Date(save.game_date).toLocaleDateString(language, {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                            {save.anggaran !== undefined && (
                              <span className="inline-flex items-center gap-1.5">
                                <Landmark className="h-3.5 w-3.5 text-root-warning" />
                                {save.anggaran.toLocaleString(language, { maximumFractionDigits: 2 })} NEO
                              </span>
                            )}
                            {save.ideology && (
                              <span className="rounded border border-root-accent/30 bg-root-accent/10 px-2 py-0.5 uppercase tracking-wider text-root-accent">
                                {save.ideology}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(event) => onDelete(save.id, event)}
                        title={t('menu_utama.delete_save_title')}
                        aria-label={`${t('menu_utama.delete_save_title')}: ${save.save_name}`}
                        className="shrink-0 rounded-lg border border-root-danger/30 bg-root-danger/10 p-2.5 text-root-danger transition hover:bg-root-danger/20 hover:brightness-110 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
