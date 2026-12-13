'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Copy } from 'lucide-react';
import { useViewportMode } from '@/app/hooks/useViewportMode';
import { useLanguage } from '../terjemahan_paused_menu/languageLogic';

export type FpsMonitorWasmModule = {
    get_perf_stats_on_map?: () => unknown;
};

type FpsMonitorStats = {
    fps: number;
    minFps: number;
    avgFps: number;
    frameTimeMs: number;
    labelsDrawn: number;
    polysDrawn: number;
    scale: number;
    canvasW: number;
    canvasH: number;
    dpr: number;
    camEventsPerSec: number;
    isPanning: boolean;
    longTaskMs: number | null;
};

const INITIAL_STATS: FpsMonitorStats = {
    fps: 60,
    minFps: 60,
    avgFps: 60,
    frameTimeMs: 0,
    labelsDrawn: 0,
    polysDrawn: 0,
    scale: 1,
    canvasW: 0,
    canvasH: 0,
    dpr: 1,
    camEventsPerSec: 0,
    isPanning: false,
    longTaskMs: null,
};

export function FpsMonitoring({
    wasmModuleRef,
}: {
    wasmModuleRef: React.RefObject<FpsMonitorWasmModule | null>;
}) {
    const { t } = useLanguage();
    const [stats, setStats] = useState(INITIAL_STATS);
    const [history, setHistory] = useState<string[]>([]);
    const [isExpanded, setIsExpanded] = useState(false);
    const isMobileDevice = useViewportMode() !== 'desktop';

    useEffect(() => {
        let frameCount = 0;
        let lastTime = performance.now();
        const fpsSamples: number[] = [];
        let cameraEventCount = 0;
        let lastCameraSecond = performance.now();
        let cameraEventsPerSecond = 0;
        let pendingLongTaskMs = 0;
        let longTaskObserver: PerformanceObserver | null = null;

        const onCameraMove = () => {
            cameraEventCount++;
        };
        window.addEventListener('neosantara_map_camera', onCameraMove);

        if (typeof PerformanceObserver !== 'undefined' &&
            PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
            longTaskObserver = new PerformanceObserver(list => {
                pendingLongTaskMs += list.getEntries().reduce((total, entry) => total + entry.duration, 0);
            });
            longTaskObserver.observe({ entryTypes: ['longtask'] });
        }

        const interval = window.setInterval(() => {
            const now = performance.now();
            const elapsed = now - lastTime;
            const currentFps = elapsed > 0 ? Math.round((frameCount * 1000) / elapsed) : 0;
            frameCount = 0;
            lastTime = now;

            fpsSamples.push(currentFps);
            if (fpsSamples.length > 20) fpsSamples.shift();
            const minFps = Math.min(...fpsSamples);
            const avgFps = Math.round(fpsSamples.reduce((total, sample) => total + sample, 0) / fpsSamples.length);

            const cameraElapsed = now - lastCameraSecond;
            if (cameraElapsed >= 1000) {
                cameraEventsPerSecond = Math.round((cameraEventCount * 1000) / cameraElapsed);
                cameraEventCount = 0;
                lastCameraSecond = now;
            }

            const canvas = document.getElementById('map-canvas') as HTMLCanvasElement | null;
            const wasmModule = wasmModuleRef.current ||
                (window as Window & { __neosantara_wasm?: { get_perf_stats_on_map?: () => unknown } }).__neosantara_wasm;
            let wasmStats: Partial<FpsMonitorStats> & { renderTimeMs?: number } = {};
            try {
                if (wasmModule?.get_perf_stats_on_map) {
                    const result = wasmModule.get_perf_stats_on_map();
                    if (result && typeof result === 'object') {
                        wasmStats = result as typeof wasmStats;
                    }
                }
            } catch (error) {
                console.warn('Failed to read statistik performa WASM:', error);
            }

            const longTaskMs = longTaskObserver ? pendingLongTaskMs : null;
            pendingLongTaskMs = 0;
            const nextStats: FpsMonitorStats = {
                fps: currentFps,
                minFps,
                avgFps,
                frameTimeMs: Math.round((wasmStats.renderTimeMs || 0) * 10) / 10,
                labelsDrawn: wasmStats.labelsDrawn || 0,
                polysDrawn: wasmStats.polysDrawn || 0,
                scale: Math.round((wasmStats.scale || 1) * 100) / 100,
                canvasW: canvas?.width || 0,
                canvasH: canvas?.height || 0,
                dpr: window.devicePixelRatio || 1,
                camEventsPerSec: cameraEventsPerSecond,
                isPanning: Boolean(wasmStats.isPanning),
                longTaskMs: longTaskMs === null ? null : Math.round(longTaskMs * 10) / 10,
            };

            setStats(nextStats);
            setHistory(previous => {
                const longTaskValue = nextStats.longTaskMs === null ? 'N/A' : `${nextStats.longTaskMs}ms`;
                const line = `[${new Date().toISOString().slice(14, 19)}] FPS:${nextStats.fps} (min:${nextStats.minFps}, avg:${nextStats.avgFps}) | Render:${nextStats.frameTimeMs}ms | JS long tasks:${longTaskValue} | Labels:${nextStats.labelsDrawn} | Polys:${nextStats.polysDrawn} | Scale:${nextStats.scale}x | CamEvents/s:${nextStats.camEventsPerSec}`;
                return [line, ...previous.slice(0, 14)];
            });
        }, 500);

        let animationFrameId = 0;
        const countFrame = () => {
            frameCount++;
            animationFrameId = requestAnimationFrame(countFrame);
        };
        animationFrameId = requestAnimationFrame(countFrame);

        return () => {
            window.clearInterval(interval);
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('neosantara_map_camera', onCameraMove);
            longTaskObserver?.disconnect();
        };
    }, [wasmModuleRef]);

    return (
        <div className="relative z-20 flex shrink-0 self-stretch font-mono pointer-events-auto">
            <button
                type="button"
                onClick={() => setIsExpanded(value => !value)}
                aria-expanded={isExpanded}
                aria-label={t('navbar.tooltips.fps')}
                className={`flex h-full ${
                    isMobileDevice
                        ? 'w-[60px] flex-row items-center justify-center gap-1 rounded-lg px-1'
                        : 'w-[96px] flex-col justify-center gap-0 rounded-xl px-1'
                } border border-root-accent/30 bg-root-surface/90 text-left shadow-2xl transition-colors hover:border-root-accent/70`}
            >
                {isMobileDevice ? (
                    <>
                        <Activity className="h-3 w-3 shrink-0 text-root-accent" />
                        <span className={`text-sm font-black leading-none tabular-nums ${stats.fps < 40 ? 'text-rose-400' : stats.fps < 55 ? 'text-amber-400' : 'text-emerald-300'}`}>
                            {stats.fps}
                        </span>
                        <span className="text-[7px] font-bold text-gray-300">FPS</span>
                    </>
                ) : (
                    <>
                        <span className="flex items-center gap-1 text-[7px] font-black tracking-wide text-root-accent lg:text-[8px]">
                            <Activity className="h-2.5 w-2.5" />
                            {t('navbar.statusBar.fpsMonitor')}
                        </span>
                        <span className={`text-base font-black leading-none tabular-nums lg:text-lg ${stats.fps < 40 ? 'text-rose-400' : stats.fps < 55 ? 'text-amber-400' : 'text-emerald-300'}`}>
                            {stats.fps} <span className="text-[9px] font-bold text-gray-300">FPS</span>
                        </span>
                        <span className="text-[7px] font-semibold text-gray-400 lg:text-[8px]">
                            MIN {stats.minFps} <span className="px-1 text-root-accent/50">/</span> AVG {stats.avgFps}
                        </span>
                    </>
                )}
            </button>

            {isExpanded && (
                <div className={`absolute top-full z-[240] mt-2 w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-root-accent/40 bg-root-canvas/[.97] p-3 text-white shadow-2xl ${isMobileDevice ? 'right-0' : 'left-0'}`}>
                    <div className="mb-2 flex items-center justify-between border-b border-root-accent/25 pb-1.5">
                        <span className="text-[10px] font-bold text-root-accent">{t('navbar.fpsDetails.title')}</span>
                        <button
                            type="button"
                            onClick={() => {
                                void navigator.clipboard.writeText(history.join('\n')).catch(error => {
                                    console.error('Failed to copy log monitor FPS:', error);
                                });
                            }}
                            className="flex cursor-pointer items-center gap-1 rounded bg-root-accent/15 px-1.5 py-1 text-[9px] text-root-accent hover:bg-root-accent/25"
                        >
                            <Copy className="h-3 w-3" />
                            {t('navbar.fpsDetails.copyLog')}
                        </button>
                    </div>
                    <div className="space-y-1 text-[10px]">
                        <Stat label={t('navbar.fpsDetails.renderTime')} value={`${stats.frameTimeMs} ms`} />
                        <Stat
                            label={t('navbar.fpsDetails.longTasks')}
                            value={stats.longTaskMs === null ? 'N/A' : `${stats.longTaskMs} ms`}
                        />
                        <Stat label={t('navbar.fpsDetails.cityLabels')} value={stats.labelsDrawn} />
                        <Stat label={t('navbar.fpsDetails.filledPolygons')} value={stats.polysDrawn} />
                        <Stat label={t('navbar.fpsDetails.zoomScale')} value={`${stats.scale}x`} />
                        <Stat label={t('navbar.fpsDetails.canvas')} value={`${stats.canvasW}x${stats.canvasH} @ ${stats.dpr}x`} />
                        <Stat label={t('navbar.fpsDetails.cameraEvents')} value={`${stats.camEventsPerSec} ${t('navbar.fpsDetails.perSecond')}`} />
                    </div>
                </div>
            )}
        </div>
    );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-3">
            <span>{label}:</span>
            <span className="text-right text-root-accent">{value}</span>
        </div>
    );
}