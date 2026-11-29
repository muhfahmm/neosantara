"use client";
import React from "react";
import { Info } from "lucide-react";
import MaterialRequirementsDisplay, { MaterialRequirement } from "./MaterialRequirementsDisplay";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";

interface BuildingRequirementCardProps {
  buildingKey: string;
  buildingLabel: string;
  buildingDescription?: string;
  quantity?: number;
  requirements: MaterialRequirement[];
  materialStocks: Record<string, number>;
  onInfoClick?: (buildingKey: string) => void;
  onMaterialClick?: (resourceKey: string, label: string) => void;
  highlightBorder?: boolean;
  cost?: number;
}

export default function BuildingRequirementCard({
  buildingKey,
  buildingLabel,
  buildingDescription,
  quantity = 0,
  requirements,
  materialStocks,
  onInfoClick,
  onMaterialClick,
  highlightBorder = false,
  cost = 0,
}: BuildingRequirementCardProps) {
  const { t, language } = useLanguage();
  const hasMissingMaterials = requirements.some(
    (req) => (materialStocks[req.resourceKey] ?? 0) < (req.amount ?? 0)
  );

  return (
    <div
      className={`relative rounded-2xl overflow-hidden flex flex-col transition-all bg-root-surface border shadow-md hover:shadow-lg cursor-pointer p-5 min-h-[280px] ${
        highlightBorder ? 'border-root-accent shadow-[0_0_15px_rgba(0,255,170,0.2)]' : 'border-root-border hover:border-root-accent/40'
      }`}
    >
      {/* Header dengan Info Button */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 pr-2">
          <p className="text-[11px] font-black uppercase text-root-text tracking-wider">
            {buildingLabel}
          </p>
          {buildingDescription && (
            <p className="text-[9px] text-root-muted mt-1">{buildingDescription}</p>
          )}
        </div>
        {onInfoClick && (
          <button
            onClick={() => onInfoClick(buildingKey)}
            className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-root-accent/10 hover:bg-root-accent/20 text-root-accent transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quantity & Cost */}
      <div className="flex justify-between items-center mb-3 pb-3 border-b border-root-border">
        <div>
          <div className="text-2xl font-black text-root-text">{quantity}</div>
          <p className="text-[9px] font-bold text-root-muted">{t("navigation_military_menu.constructionSupport.unit")}</p>
        </div>
        {cost > 0 && (
          <div className="text-right">
            <div className="text-sm font-black text-root-text">{cost.toLocaleString(language, { maximumFractionDigits: 2 })}</div>
            <p className="text-[9px] font-bold text-root-muted">NEO</p>
          </div>
        )}
      </div>

      {/* Material Requirements */}
      <div className="flex-1 overflow-y-auto">
        <MaterialRequirementsDisplay
          requirements={requirements}
          materialStocks={materialStocks}
          onMaterialClick={onMaterialClick}
          showToggleButton={false}
          defaultShowMaterials={true}
          compactView={true}
        />
      </div>

      {/* Warning jika ada material yang kurang */}
      {hasMissingMaterials && (
        <div className="mt-3 pt-3 border-t border-root-danger/30 bg-root-danger/10 rounded-lg p-2">
          <p className="text-[9px] font-bold text-root-danger text-center">{t("navigation_military_menu.constructionSupport.missingMaterials")}</p>
        </div>
      )}
    </div>
  );
}
