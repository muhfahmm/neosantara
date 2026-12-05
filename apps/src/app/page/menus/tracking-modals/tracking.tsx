'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ComponentType } from 'react';
import Image from 'next/image';
import { Route } from 'lucide-react';
import NotebookModalWrapper from '@/app/page/navigasi_menu/2_navigasi_bawah/NotebookModalWrapper';
import RootInfoModalHeader from '@/app/page/root_modals_design_menu/RootInfoModalHeader';
import { useLanguage } from '@/app/page/paused_menu/terjemahan_paused_menu/languageLogic';
import { useViewportMode } from '@/app/hooks/useViewportMode';
import { estimateTravelTime } from '../../path_logic/time_logic';
import {
  type DiplomacyPathKind,
  type DiplomacyPathMetadata,
  type DiplomacyPathProps,
} from '../../path_logic/diplomasi/diplomacy-path-animation';
import NonAggressionPactPath, { PATH_METADATA as nonAggressionPactMetadata } from '../../path_logic/diplomasi/path-non-aggression-pact';
import DefenseAlliancePath, { PATH_METADATA as defenseAllianceMetadata } from '../../path_logic/diplomasi/path-defense-alliance';
import TradeAgreementPath, { PATH_METADATA as tradeAgreementMetadata } from '../../path_logic/diplomasi/path-trade-agreement';
import ResearchContractPath, { PATH_METADATA as researchContractMetadata } from '../../path_logic/diplomasi/path-research-contract';
import AidDeliveryPath, { PATH_METADATA as aidDeliveryMetadata } from '../../path_logic/path-aid-delivery';
import SpionasePath, { PATH_METADATA as spionaseMetadata } from '../../path_logic/path-spionase';
import SabotasePath, { PATH_METADATA as sabotaseMetadata } from '../../path_logic/path-sabotase';
import IcbmPath, { PATH_METADATA as icbmMetadata } from '../../path_logic/path-icbm';
import SerangNegaraPath, { PATH_METADATA as serangNegaraMetadata } from '../../path_logic/path-serang-negara';

const KudetaPath: ComponentType<DiplomacyPathProps> = props => (
  <SerangNegaraPath {...props} animationKind="kudeta" />
);

const PATH_REGISTRY: Record<DiplomacyPathKind, {
  Component: ComponentType<DiplomacyPathProps>;
  metadata: DiplomacyPathMetadata;
}> = {
  'non-aggression-pact': { Component: NonAggressionPactPath, metadata: nonAggressionPactMetadata },
  'defense-alliance': { Component: DefenseAlliancePath, metadata: defenseAllianceMetadata },
  'trade-agreement': { Component: TradeAgreementPath, metadata: tradeAgreementMetadata },
  'research-contract': { Component: ResearchContractPath, metadata: researchContractMetadata },
  'aid-delivery': { Component: AidDeliveryPath, metadata: aidDeliveryMetadata },
  spionase: { Component: SpionasePath, metadata: spionaseMetadata },
  sabotase: { Component: SabotasePath, metadata: sabotaseMetadata },
  icbm: { Component: IcbmPath, metadata: icbmMetadata },
  'serang-negara': { Component: SerangNegaraPath, metadata: serangNegaraMetadata },
  kudeta: {
    Component: KudetaPath,
    metadata: { ...serangNegaraMetadata, kind: 'kudeta', document: 'Operasi Kudeta' },
  },
};

interface ActiveDiplomacyPath {
  id: string;
  kind: DiplomacyPathKind;
  senderCountry: string;
  targetCountry: string;
  progress: number;
  resourceKey?: string;
  amount?: number;
  aidType?: string;
  aidReason?: string;
  automaticAid?: boolean;
  attackerCountry?: string;
  trackOnly?: boolean;
  isPlayerAttacker?: boolean;
  operationTarget?: string;
  operationSucceeded?: boolean;
  targetCountrySlug?: string;
  targetCountryDetail?: Record<string, unknown> | null;
  relationValue?: number;
}

interface DiplomacyTrackingProps {
  onOpen?: () => void;
  isUiHidden?: boolean;
  isMenuButtonHidden?: boolean;
}

const normalizeCountryName = (name: unknown) => String(name || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]/g, '');

export default function DiplomacyTracking({
  onOpen,
  isUiHidden = false,
  isMenuButtonHidden = false,
}: DiplomacyTrackingProps) {
  const { t } = useLanguage();
  const [activePaths, setActivePaths] = useState<ActiveDiplomacyPath[]>([]);
  const [isTrackingOpen, setIsTrackingOpen] = useState(false);
  const viewportMode = useViewportMode();
  const isLandscapePhone = viewportMode === 'landscapePhone';
  const isPortraitPhone = viewportMode === 'portraitPhone';
  const isMobile = isLandscapePhone || isPortraitPhone;

  useEffect(() => {
    const handleClose = () => setIsTrackingOpen(false);
    window.addEventListener('neosantara:close-tracking-menu', handleClose);
    return () => {
      window.removeEventListener('neosantara:close-tracking-menu', handleClose);
    };
  }, []);

  useEffect(() => {
    const allowedKinds = Object.keys(PATH_REGISTRY) as DiplomacyPathKind[];

    const addPath = (
      kindValue: unknown,
      pathIdValue: unknown,
      senderValue: unknown,
      targetValue: unknown,
      resourceKey?: unknown,
      amount?: unknown,
      isPlayerAttacker?: boolean,
      operationTarget?: unknown,
      operationSucceeded?: unknown,
      targetCountrySlug?: unknown,
      targetCountryDetail?: unknown,
      relationValue?: unknown,
      aidType?: unknown,
      attackerCountry?: unknown,
      trackOnly?: unknown,
      aidReason?: unknown,
      automaticAid?: unknown,
    ) => {
      const kind = String(kindValue || '') as DiplomacyPathKind;
      const senderCountry = String(senderValue || '').trim();
      const targetCountry = String(targetValue || '').trim();
      if (!allowedKinds.includes(kind) || !senderCountry || !targetCountry) return;

      const id = String(pathIdValue || '').trim() ||
        `diplomacy-path-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      setActivePaths(current => current.some(path => path.id === id)
        ? current
        : [...current, {
            id,
            kind,
            senderCountry,
            targetCountry,
            progress: 0,
            resourceKey: typeof resourceKey === 'string' ? resourceKey : undefined,
            amount: Number(amount) || undefined,
            isPlayerAttacker: isPlayerAttacker === true,
            operationTarget: typeof operationTarget === 'string' ? operationTarget : undefined,
            operationSucceeded: typeof operationSucceeded === 'boolean' ? operationSucceeded : undefined,
            targetCountrySlug: typeof targetCountrySlug === 'string' ? targetCountrySlug : undefined,
            targetCountryDetail: targetCountryDetail && typeof targetCountryDetail === 'object' && !Array.isArray(targetCountryDetail)
              ? targetCountryDetail as Record<string, unknown>
              : undefined,
            relationValue: typeof relationValue === 'number' && Number.isFinite(relationValue) ? relationValue : undefined,
            aidType: typeof aidType === 'string' ? aidType : undefined,
            attackerCountry: typeof attackerCountry === 'string' ? attackerCountry : undefined,
            trackOnly: trackOnly === true,
            aidReason: typeof aidReason === 'string' ? aidReason : undefined,
            automaticAid: automaticAid === true,
          }]);
    };

    const handleDiplomacyPath = (event: Event) => {
      const detail = (event as CustomEvent<{
        kind?: unknown;
        pathId?: unknown;
        senderCountry?: unknown;
        targetCountry?: unknown;
        resourceKey?: unknown;
        amount?: unknown;
        isPlayerAttacker?: boolean;
        operationTarget?: unknown;
        operationSucceeded?: unknown;
        targetCountrySlug?: unknown;
        targetCountryDetail?: unknown;
        relationValue?: unknown;
        aidType?: unknown;
        attackerCountry?: unknown;
        trackOnly?: unknown;
        aidReason?: unknown;
        automaticAid?: unknown;
      }>).detail;
      addPath(
        detail?.kind,
        detail?.pathId,
        detail?.senderCountry,
        detail?.targetCountry,
        detail?.resourceKey,
        detail?.amount,
        detail?.isPlayerAttacker,
        detail?.operationTarget,
        detail?.operationSucceeded,
        detail?.targetCountrySlug,
        detail?.targetCountryDetail,
        detail?.relationValue,
        detail?.aidType,
        detail?.attackerCountry,
        detail?.trackOnly,
        detail?.aidReason,
        detail?.automaticAid,
      );
    };

    const handlePactPath = (event: Event) => {
      const detail = (event as CustomEvent<{
        pathId?: unknown;
        senderCountry?: unknown;
        targetCountry?: unknown;
      }>).detail;
      addPath('non-aggression-pact', detail?.pathId, detail?.senderCountry, detail?.targetCountry);
    };

    const handleCancelPath = (event: Event) => {
      const detail = (event as CustomEvent<{ targetCountry?: unknown }>).detail;
      const targetCountry = normalizeCountryName(detail?.targetCountry);
      if (!targetCountry) return;
      setActivePaths(current =>
        current.filter(path => normalizeCountryName(path.targetCountry) !== targetCountry)
      );
    };

    const handleResetDiplomacyPaths = () => {
      setActivePaths([]);
    };

    const handleSerangNegaraPath = (event: Event) => {
      const detail = (event as CustomEvent<{
        pathId?: unknown;
        senderCountry?: unknown;
        targetCountry?: unknown;
        isPlayerAttacker?: boolean;
        trackOnly?: boolean;
      }>).detail;
      addPath(
        'serang-negara',
        detail?.pathId,
        detail?.senderCountry,
        detail?.targetCountry,
        undefined,
        undefined,
        detail?.isPlayerAttacker,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        detail?.trackOnly,
      );
    };

    window.addEventListener('neosantara_diplomacy_path', handleDiplomacyPath);
    window.addEventListener('neosantara_non_aggression_pact_path', handlePactPath);
    window.addEventListener('neosantara_cancel_diplomacy_path', handleCancelPath);
    window.addEventListener('neosantara_serang_negara_path', handleSerangNegaraPath);
    window.addEventListener('neosantara_cancel_non_aggression_pact_path', handleCancelPath);
    window.addEventListener('neosantara_reset_diplomacy_paths', handleResetDiplomacyPaths);
    return () => {
      window.removeEventListener('neosantara_diplomacy_path', handleDiplomacyPath);
      window.removeEventListener('neosantara_non_aggression_pact_path', handlePactPath);
      window.removeEventListener('neosantara_cancel_diplomacy_path', handleCancelPath);
      window.removeEventListener('neosantara_cancel_non_aggression_pact_path', handleCancelPath);
      window.removeEventListener('neosantara_serang_negara_path', handleSerangNegaraPath);
      window.removeEventListener('neosantara_reset_diplomacy_paths', handleResetDiplomacyPaths);
    };
  }, []);

  return (
    <>
      {activePaths.map(path => {
        const sameRoute = activePaths.filter(candidate =>
          normalizeCountryName(candidate.senderCountry) === normalizeCountryName(path.senderCountry) &&
          normalizeCountryName(candidate.targetCountry) === normalizeCountryName(path.targetCountry)
        );
        const laneIndex = sameRoute.findIndex(candidate => candidate.id === path.id);
        const { Component: Path } = PATH_REGISTRY[path.kind];

        return (
          <Path
            key={path.id}
            senderCountry={path.senderCountry}
            targetCountry={path.targetCountry}
            isMapHidden={path.trackOnly || path.kind === 'serang-negara'}
            laneIndex={laneIndex}
            laneCount={sameRoute.length}
            isPlayerAttacker={path.isPlayerAttacker}
            onProgress={progress => {
              if (isTrackingOpen) {
                setActivePaths(current => current.map(item =>
                  item.id === path.id ? { ...item, progress } : item
                ));
              }
            }}
            onArrive={() => {
              if (path.kind === 'aid-delivery') {
                window.dispatchEvent(new CustomEvent('neosantara_aid_arrived', { detail: path }));
              }
              if (path.kind === 'spionase' || path.kind === 'sabotase') {
                window.dispatchEvent(new CustomEvent('neosantara_covert_operation_arrived', {
                  detail: { ...path, pathId: path.id },
                }));
              }
              if (path.kind === 'icbm') {
                window.dispatchEvent(new CustomEvent('neosantara_icbm_strike_arrived', {
                  detail: { ...path, pathId: path.id },
                }));
              }
              if (path.kind === 'serang-negara') {
                window.dispatchEvent(new CustomEvent('neosantara_serang_negara_arrived', {
                  detail: { ...path, pathId: path.id },
                }));
              }
              if (path.kind === 'kudeta') {
                window.dispatchEvent(new CustomEvent('neosantara_kudeta_arrived', {
                  detail: { ...path, pathId: path.id },
                }));
              }
              setActivePaths(current => current.filter(item => item.id !== path.id));
            }}
          />
        );
      })}

      {typeof document !== 'undefined' && createPortal(
        <>
          {!isUiHidden && (
            <>
          {!isMenuButtonHidden && (
            <button
              type="button"
              onClick={() => {
                if (!isTrackingOpen) {
                  onOpen?.();
                }
                setIsTrackingOpen(open => !open);
              }}
              aria-label={isTrackingOpen ? 'Tutup pelacakan aktivitas' : 'Buka pelacakan aktivitas'}
              aria-expanded={isTrackingOpen}
              className="side-floating-btn side-btn-tracking"
            >
              <Image loading="eager" decoding="sync" unoptimized
                src="/images/game/interface/menu/diplomacy-activity.svg"
                alt=""
                aria-hidden="true"
                width={72}
                height={72}
              />
              {activePaths.length > 0 && (
                <span className="side-floating-badge">
                  {activePaths.length}
                </span>
              )}
            </button>
          )}

      {isTrackingOpen && (
        <NotebookModalWrapper onClose={() => setIsTrackingOpen(false)} zIndexClass="z-[99999]">
          <div className="root-modal-util-52b6b298fe tracking-modal-typography font-sans">

            <RootInfoModalHeader
              title={t('side_pelacakan_aktivitas.title')}
              titleId="diplomacy-tracking-title"
              onClose={() => setIsTrackingOpen(false)}
              icon={<Route />}
              size="standard"
              actions={
                <p className="text-[10px] font-bold uppercase tracking-widest text-root-subtle">
                  {t('side_pelacakan_aktivitas.ongoingCount', { count: activePaths.length })}
                </p>
              }
            />

            {/* BODY */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-root-canvas relative z-10 custom-scrollbar flex flex-col gap-3">
              {activePaths.length === 0 && (
                <div className="rounded-xl border border-root-accent/20 bg-root-surface/70 px-5 py-8 text-center text-sm font-bold text-root-body">
                  {t('side_pelacakan_aktivitas.empty')}
                </div>
              )}

              {activePaths.map(path => {
                const details = PATH_REGISTRY[path.kind].metadata;
                const documentLabel = path.kind === 'icbm'
                  ? t('navigation_icbm_menu.tracking.document')
                  : details.document;
                const estimate = estimateTravelTime(path.senderCountry, path.targetCountry, {
                  diplomacyKind: path.kind,
                  durationByDistance: path.kind === 'defense-alliance' || path.kind === 'spionase' || path.kind === 'sabotase',
                });
                if (!estimate) {
                  console.error('[DiplomacyTracking] No travel estimate for active route', {
                    senderCountry: path.senderCountry,
                    targetCountry: path.targetCountry,
                  });
                  return null;
                }

                return (
                  <div
                    key={path.id}
                    className="w-full shrink-0 rounded-xl border bg-root-surface/80 px-4 py-4 shadow-lg sm:px-5"
                    style={{ borderColor: `${details.accent}66` }}
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 text-[10px] font-black uppercase tracking-wider sm:text-xs">
                      <span className="min-w-0 truncate" style={{ color: details.accent }}>{path.senderCountry}</span>
                      <span className="flex min-w-0 items-center justify-center gap-1.5 truncate text-center text-root-body">
                        <svg viewBox="-8 -8 16 16" aria-hidden="true" className="h-4 w-4 shrink-0">
                          <details.Icon accent={details.accent} />
                        </svg>
                        {documentLabel} · {t('navigation_icbm_menu.tracking.duration', { days: estimate.days })}
                      </span>
                      <span className="min-w-0 truncate text-right" style={{ color: details.accent }}>{path.targetCountry}</span>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-root-canvas"
                      role="progressbar"
                      aria-label={`${documentLabel}: ${path.senderCountry} → ${path.targetCountry}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(path.progress * 100)}
                    >
                      <div
                        className="h-full origin-left rounded-full transition-transform duration-100"
                        style={{
                          transform: `scaleX(${path.progress})`,
                          background: `linear-gradient(to right, ${details.accent}, #9AFF7B, ${details.accent})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </NotebookModalWrapper>
      )}
        </>
      )}
        </>,
        document.body
      )}
    </>
  );
}
