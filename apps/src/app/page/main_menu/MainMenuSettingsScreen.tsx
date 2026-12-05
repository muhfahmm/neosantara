'use client';

import { useState } from 'react';
import { ArrowLeft, Monitor, Music, Volume2 } from 'lucide-react';
import { useLanguage } from '../paused_menu/terjemahan_paused_menu/languageLogic';
import { MapSettingsSection } from '../paused_menu/4_settings/MapSettingsSection';
import { ThemeSettingsSection } from '../paused_menu/4_settings/ThemeSettingsSection';
import { LanguageSettingsSection } from '../paused_menu/terjemahan_paused_menu/LanguageSettingsSection';
import { soundManager } from '@/lib/soundManager';

interface MainMenuSettingsScreenProps {
  onBack: () => void;
}

export function MainMenuSettingsScreen({ onBack }: MainMenuSettingsScreenProps) {
  const { t } = useLanguage();
  const [musicVol, setMusicVol] = useState(() => soundManager?.getMusicVolume() ?? 80);
  const [sfxVol, setSfxVol] = useState(() => soundManager?.getSfxVolume() ?? 70);
  const [resolution, setResolution] = useState('1920x1080');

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
            NEOSANTARA • SYSTEM CONFIGURATION
          </p>
          <h1 className="truncate text-base font-black uppercase tracking-[0.16em] sm:text-xl text-root-text">
            {t('paused_menu.settings.title')}
          </h1>
        </div>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-5xl flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-8">
        <div className="space-y-6 rounded-xl border border-root-border bg-root-surface p-4 sm:p-7">
          <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            <div className="space-y-6">
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-root-text">
                    <Music className="h-4 w-4 text-root-accent" />
                    {t('paused_menu.settings.musicVolume', { value: musicVol })}
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={musicVol}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setMusicVol(value);
                      soundManager?.setMusicVolume(value);
                    }}
                    className="w-full cursor-pointer accent-root-accent"
                  />
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-root-text">
                    <Volume2 className="h-4 w-4 text-root-accent" />
                    {t('paused_menu.settings.sfxVolume', { value: sfxVol })}
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sfxVol}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setSfxVol(value);
                      soundManager?.setSfxVolume(value);
                    }}
                    className="w-full cursor-pointer accent-root-accent"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-root-border pt-5">
                <label className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-root-text">
                  <Monitor className="h-4 w-4 text-root-accent" />
                  {t('paused_menu.settings.resolution')}
                </label>
                <select
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value)}
                  className="w-full cursor-pointer rounded border border-root-border bg-root-canvas px-3 py-2.5 text-sm font-bold text-root-text outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] transition focus:border-root-accent"
                >
                  <option value="1920x1080">1920 x 1080 (16:9)</option>
                  <option value="1600x900">1600 x 900 (16:9)</option>
                  <option value="1280x720">1280 x 720 (16:9)</option>
                </select>
              </div>
            </div>

            <div className="space-y-5">
              <ThemeSettingsSection />
              <LanguageSettingsSection />
              <MapSettingsSection />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
