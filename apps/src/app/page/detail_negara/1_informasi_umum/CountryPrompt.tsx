"use client";

import React from "react";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface CountryPromptProps {
  template: string;
  countryName?: string | null;
  countryClassName?: string;
}

export default function CountryPrompt({
  template,
  countryName,
  countryClassName = "text-white",
}: CountryPromptProps) {
  const { language } = useLanguage();
  const localizedCountryName = getLocalizedCountryName(countryName, language);
  const marker = "{country}";
  const markerIndex = template.indexOf(marker);

  if (markerIndex === -1) {
    return (
      <>
        {template} <strong className={countryClassName}>{localizedCountryName}</strong>?
      </>
    );
  }

  return (
    <>
      {template.slice(0, markerIndex)}
      <strong className={countryClassName}>{localizedCountryName}</strong>
      {template.slice(markerIndex + marker.length)}
    </>
  );
}
