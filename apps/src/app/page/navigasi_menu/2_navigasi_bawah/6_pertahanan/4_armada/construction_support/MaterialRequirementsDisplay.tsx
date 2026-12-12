"use client";
import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

export interface MaterialRequirement {
  resourceKey: string;
  label: string;
  group: string;
  amount?: number;
}

interface MaterialRequirementsDisplayProps {
  requirements: MaterialRequirement[];
  materialStocks: Record<string, number>;
  onMaterialClick?: (resourceKey: string, label: string) => void;
  showToggleButton?: boolean;
  defaultShowMaterials?: boolean;
  compactView?: boolean; // Untuk tampilan compact tanpa toggle/border
}

export default function MaterialRequirementsDisplay({
  requirements,
  materialStocks,
  onMaterialClick,
  showToggleButton = true,
  defaultShowMaterials = true,
  compactView = false,
}: MaterialRequirementsDisplayProps) {
  const { t, language } = useLanguage();
  const [showMaterialGrid, setShowMaterialGrid] = useState(defaultShowMaterials);
  const getMaterialLabel = (resourceKey: string, fallback: string) => {
    const key = `navigation_military_menu.materials.${resourceKey}`;
    const translated = t(key);
    return translated === key ? fallback : translated;
  };

  if (!requirements || requirements.length === 0) {
    return (
      <div className="text-xs text-root-muted">
        {t("navigation_military_menu.constructionSupport.noMaterialsRequired")}
      </div>
    );
  }

  // 🔥 COMPACT VIEW - Untuk tampilan singkat di card preview
  if (compactView) {
    return (
      <div className="bg-root-canvas/60 border border-root-border rounded-xl p-3 space-y-2">
        <div className="text-xs font-bold text-root-accent uppercase tracking-wider">{t("navigation_military_menu.constructionSupport.materialsRequired")}</div>
        <div className="grid grid-cols-3 gap-2">
          {requirements.slice(0, 3).map((material) => {
            const stock = materialStocks[material.resourceKey] ?? 0;
            const isStockZero = stock <= 0;

            return (
              <div
                key={`${material.resourceKey}-${material.group}`}
                onClick={() => onMaterialClick?.(material.resourceKey, material.label)}
                className={`flex flex-col items-center justify-center bg-root-surface border rounded-lg p-2 cursor-pointer hover:border-root-accent/60 transition-all min-h-[60px] ${
                  isStockZero ? 'border-root-danger/60 bg-root-danger/10' : 'border-root-border'
                }`}
              >
                <div className="font-bold text-[9px] text-center text-root-text">
                  {getMaterialLabel(material.resourceKey, material.label)}
                </div>
                {material.amount !== undefined && (
                  <div className="text-[8px] uppercase tracking-[0.1em] text-root-muted mt-0.5">
                    x{material.amount}
                  </div>
                )}
                <div className={`text-[9px] font-black mt-0.5 ${isStockZero ? 'text-root-danger' : 'text-root-accent'}`}>
                  {stock.toLocaleString(language, { maximumFractionDigits: 2 })}
                </div>
              </div>
            );
          })}
        </div>
        {requirements.length > 3 && (
          <div className="text-[9px] text-root-muted text-center pt-1 border-t border-root-border">
            {t("navigation_military_menu.constructionSupport.moreMaterials", { count: requirements.length - 3 })}
          </div>
        )}
      </div>
    );
  }

  // 🔥 FULL VIEW - Untuk tampilan lengkap di modal
  return (
    <div className="space-y-3 text-xs">
      {showToggleButton && (
        <div className="flex items-center justify-between">
          <div className="font-black uppercase tracking-[0.2em] text-root-accent">{t("navigation_military_menu.constructionSupport.materialsRequired")}</div>
          <button
            onClick={() => setShowMaterialGrid(!showMaterialGrid)}
            className="flex items-center gap-1.5 px-2 py-1 bg-root-surface border border-root-border rounded-lg text-root-text hover:bg-root-surface-hover transition-all cursor-pointer"
          >
            {showMaterialGrid ? (
              <>
                <EyeOff className="h-3 w-3" />
                <span className="text-[8px] font-bold uppercase">{t("navigation_military_menu.constructionSupport.hide")}</span>
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                <span className="text-[8px] font-bold uppercase">{t("navigation_military_menu.constructionSupport.show")}</span>
              </>
            )}
          </button>
        </div>
      )}

      <div
        className={`grid grid-cols-4 gap-2 overflow-hidden transition-all duration-500 ease-in-out ${
          showMaterialGrid ? 'max-h-[1500px] opacity-100 mt-2' : 'max-h-0 opacity-0 mt-0'
        }`}
      >
        {requirements.map((material) => {
          const stock = materialStocks[material.resourceKey] ?? 0;
          const isStockZero = stock <= 0;

          return (
            <button
              key={`${material.resourceKey}-${material.group}`}
              type="button"
              onClick={() => onMaterialClick?.(material.resourceKey, material.label)}
              className={`flex flex-col items-center justify-center bg-root-surface border rounded-xl p-2.5 min-h-[50px] cursor-pointer hover:border-root-accent/60 transition-all ${
                isStockZero ? 'border-root-danger/60 bg-root-danger/10 text-root-danger' : 'border-root-border text-root-text'
              }`}
            >
              <div className="font-bold text-[10px] text-center">
                {getMaterialLabel(material.resourceKey, material.label)}
              </div>
              {material.amount !== undefined && (
                <div className="text-[9px] uppercase tracking-[0.15em] text-root-muted mt-1">
                  x{material.amount}
                </div>
              )}
              <div className={`text-[10px] font-black mt-0.5 ${isStockZero ? 'text-root-danger' : 'text-root-accent'}`}>
                {stock.toLocaleString(language, { maximumFractionDigits: 2 })}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
