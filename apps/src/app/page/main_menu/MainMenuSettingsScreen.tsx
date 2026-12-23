'use client';

import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
          {t('paused_menu.settings.title')}
        </h1>
      </header>

      <section className="w-full max-w-5xl py-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
        <div className="space-y-8">
          <div className="space-y-6">
            <div className="space-y-2.5">
              <label className="block text-sm text-slate-200">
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
                className="w-full cursor-pointer accent-amber-400"
              />
            </div>

            <div className="space-y-2.5">
              <label className="block text-sm text-slate-200">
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
                className="w-full cursor-pointer accent-amber-400"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-6 border-t border-slate-800/80">
            <label className="block text-sm text-slate-200">
              {t('paused_menu.settings.resolution')}
            </label>
            <select
              value={resolution}
              onChange={(event) => setResolution(event.target.value)}
              className="w-full cursor-pointer rounded-md border border-slate-700/80 bg-[#111827] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-amber-400/70 transition-colors"
            >
              <option value="1920x1080">1920 x 1080 (16:9)</option>
              <option value="1600x900">1600 x 900 (16:9)</option>
              <option value="1280x720">1280 x 720 (16:9)</option>
            </select>
          </div>
        </div>

        <div className="space-y-8">
          <ThemeSettingsSection />
          <LanguageSettingsSection />
          <MapSettingsSection />
        </div>
      </section>
    </main>
  );
}
