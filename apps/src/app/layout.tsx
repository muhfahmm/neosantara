import React from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import HmrShield from './HmrShield';
import ClientErrorCatcher from './ClientErrorCatcher';
import RelationsDataLoader from './RelationsDataLoader';
import SecurityProtector from './SecurityProtector';
import SoundProvider from './SoundProvider';
import { ThemeInitializer } from './page/paused_menu/4_settings/ThemeSettingsSection';
import { LanguageProvider } from './page/paused_menu/terjemahan_paused_menu/languageLogic';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Neosantara",
  description: "Neosantara Strategy Game",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <HmrShield />
        <ThemeInitializer />
        <RelationsDataLoader>
          <LanguageProvider>
            {children}
          </LanguageProvider>
        </RelationsDataLoader>
        <ClientErrorCatcher />
        <SecurityProtector />
        <SoundProvider />
      </body>
    </html>
  );
}
