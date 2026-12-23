'use client';

import { useEffect, useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLanguage } from '../paused_menu/terjemahan_paused_menu/languageLogic';
import styles from './credits-menu.module.css';

interface CreditsMenuProps {
  onBack: () => void;
}

export function CreditsMenu({ onBack }: CreditsMenuProps) {
  const { t } = useLanguage();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onBack();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onBack]);

  const sections = useMemo(() => [
    {
      title: t('menu_utama.credits.teamTitle'),
      intro: t('menu_utama.credits.teamIntro'),
      entries: [
        ['menu_utama.credits.founderRole', 'menu_utama.credits.founderName'],
        ['menu_utama.credits.developmentRole', 'menu_utama.credits.teamName'],
        ['menu_utama.credits.designRole', 'menu_utama.credits.teamName'],
        ['menu_utama.credits.uiRole', 'menu_utama.credits.teamName'],
        ['menu_utama.credits.storyRole', 'menu_utama.credits.teamName'],
      ],
    },
    {
      title: t('menu_utama.credits.techTitle'),
      intro: t('menu_utama.credits.techIntro'),
      entries: [
        ['menu_utama.credits.webRole', 'menu_utama.credits.webValue'],
        ['menu_utama.credits.appRole', 'menu_utama.credits.appValue'],
        ['menu_utama.credits.mapRole', 'menu_utama.credits.mapValue'],
        ['menu_utama.credits.styleRole', 'menu_utama.credits.styleValue'],
        ['menu_utama.credits.iconsRole', 'menu_utama.credits.iconsValue'],
        ['menu_utama.credits.databaseRole', 'menu_utama.credits.databaseValue'],
      ],
      note: t('menu_utama.credits.techNote'),
    },
    {
      title: t('menu_utama.credits.assetsTitle'),
      entries: [
        ['menu_utama.credits.mapDataRole', 'menu_utama.credits.mapDataValue'],
        ['menu_utama.credits.flagRole', 'menu_utama.credits.flagValue'],
        ['menu_utama.credits.audioRole', 'menu_utama.credits.audioValue'],
        ['menu_utama.credits.visualRole', 'menu_utama.credits.visualValue'],
      ],
    },
    {
      title: t('menu_utama.credits.thanksTitle'),
      paragraphs: [
        t('menu_utama.credits.communityThanks'),
        t('menu_utama.credits.familyThanks'),
      ],
    },
    {
      title: t('menu_utama.credits.loreTitle'),
      paragraphs: [
        t('menu_utama.credits.publishedBy'),
        t('menu_utama.credits.producedBy'),
        t('menu_utama.credits.supportedBy'),
      ],
    },
    {
      title: t('menu_utama.credits.disclaimerTitle'),
      paragraphs: [t('menu_utama.credits.disclaimer')],
    },
  ], [t]);

  return (
    <main
      className="flex h-screen h-[100dvh] flex-col overflow-hidden bg-[#0b1018] text-slate-100 font-sans px-8 sm:px-14 lg:px-24 pt-10"
      aria-labelledby="credits-title"
    >
      <header className="flex shrink-0 items-center gap-6 pb-8 border-b border-slate-800/80">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t('menu_utama.credits.back')}</span>
        </button>
        <h1 id="credits-title" className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
          {t('menu_utama.credits.title')}
        </h1>
      </header>

      <div className={`relative min-h-0 flex-1 overflow-hidden ${styles.viewport}`}>
        <div className={`${styles.roll} max-w-2xl`}>
          <p className="mb-10 text-xs tracking-wider text-slate-500">
            {t('menu_utama.credits.subtitle')}
          </p>
          {sections.map((section) => (
            <section key={section.title} className="mb-10">
              <h2 className="mb-3 text-sm font-semibold tracking-wide text-amber-300/90">
                {section.title}
              </h2>
              {section.intro && (
                <p className="mb-3 text-sm leading-relaxed text-slate-300">
                  {section.intro}
                </p>
              )}
              {section.entries && (
                <dl className="space-y-2">
                  {section.entries.map(([role, value]) => (
                    <div key={role} className="grid gap-0.5 text-sm sm:grid-cols-[minmax(12rem,0.8fr)_1.2fr] sm:gap-4">
                      <dt className="text-slate-400">{t(role)}</dt>
                      <dd className="text-slate-100">{t(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {section.note && (
                <p className="mt-4 text-xs leading-relaxed text-slate-500">{section.note}</p>
              )}
              {section.paragraphs && (
                <div className="space-y-3 text-sm leading-relaxed text-slate-300">
                  {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
