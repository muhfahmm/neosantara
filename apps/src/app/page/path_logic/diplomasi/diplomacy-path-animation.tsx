'use client';

import React, { type ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  computeDiplomacyRouteFrameRust,
  initializeRouteMathRust,
  quadraticMotionFastRust,
} from '../routeMathRust';
import {
  buildCapitalPoint,
  getMapCanvasTransform,
  getMapRouteGeometry,
  getQuadraticMotion,
} from '../path-war';
import {
  estimateTravelTime,
  getSimulationDayPosition,
  getSimulationMillisecondsPerDay,
  isSimulationTimePaused,
  subscribeRouteAnimation,
} from '../time_logic';

export type DiplomacyPathKind =
  | 'non-aggression-pact'
  | 'defense-alliance'
  | 'trade-agreement'
  | 'research-contract'
  | 'aid-delivery'
  | 'spionase'
  | 'sabotase'
  | 'icbm'
  | 'serang-negara'
  | 'kudeta';

export interface DiplomacyPathProps {
  senderCountry: string;
  targetCountry: string;
  laneIndex?: number;
  laneCount?: number;
  onArrive: () => void;
  onProgress?: (progress: number) => void;
  isPlayerAttacker?: boolean;
  isMapHidden?: boolean;
}

export interface DiplomacyPathMetadata {
  kind: DiplomacyPathKind;
  document: string;
  accent: string;
  Icon: DiplomacyPathIcon;
  Vehicle: DiplomacyPathVehicle;
}

export type DiplomacyPathIcon = ComponentType<{ accent: string }>;
export type DiplomacyPathVehicle = ComponentType<{ accent: string }>;

interface DiplomacyPathAnimationProps extends DiplomacyPathProps {
  kind: DiplomacyPathKind;
  accent: string;
  Vehicle: DiplomacyPathVehicle;
}

/* ============================================================
 * PRE-BAKED GPU VEHICLE SPRITE CACHE (0 LIVE SVG, 0 PER-FRAME DRAW)
 * ============================================================ */
const SPRITE_SIZE = 96;
const SPRITE_HALF = SPRITE_SIZE / 2;
const VEHICLE_SPRITE_CACHE = new Map<string, HTMLCanvasElement>();
const PENDING_SPRITE_LISTENERS = new Map<string, Set<() => void>>();

/**
 * Pure synchronous Canvas2D pre-bake for `aid-delivery` so aid convoys NEVER mount an <svg>
 * or decode an Image on spawn (0.00ms spawn latency, cached permanently).
 */
function getOrCreateNativeAidSprite(accent: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const cacheKey = `aid-delivery:${accent}`;
  const hit = VEHICLE_SPRITE_CACHE.get(cacheKey);
  if (hit) return hit;

  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SPRITE_SIZE * dpr);
  canvas.height = Math.round(SPRITE_SIZE * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.setTransform(dpr, 0, 0, dpr, SPRITE_HALF * dpr, SPRITE_HALF * dpr);

  // Subtle ambient halo (baked into static GPU sprite so 0 per-frame redraws needed)
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.16;
  ctx.fill();

  // Drop shadow ellipse
  ctx.beginPath();
  ctx.ellipse(0, 4, 26, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#000';
  ctx.globalAlpha = 0.45;
  ctx.fill();

  // 4 tires
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#111';
  for (const [tx, ty] of [
    [-16, -9.5],
    [-16, 6],
    [10, -9.5],
    [10, 6],
  ]) {
    ctx.beginPath();
    ctx.roundRect(tx, ty, 7.5, 3.5, 1.5);
    ctx.fill();
  }

  // Main body
  const body = new Path2D(
    'M-22,-6 L16,-6 C22,-6 25,-3 25,0 C25,3 22,6 16,6 L-22,6 C-25,6 -26,3 -26,0 C-26,-3 -25,-6 -22,-6 Z',
  );
  ctx.fillStyle = accent;
  ctx.fill(body);

  // Top highlight & bottom shade
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = 0.22;
  ctx.fill(new Path2D('M-22,-6 L16,-6 C22,-6 25,-3 25,0 L-26,0 Z'));
  ctx.fillStyle = '#000';
  ctx.globalAlpha = 0.25;
  ctx.fill(new Path2D('M-22,6 L16,6 C22,6 25,3 25,0 L-26,0 Z'));

  // Cabin roof
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.fill(
    new Path2D('M-10,-5 L9,-5 C12,-5 14,-2 14,0 C14,2 12,5 9,5 L-10,5 C-13,5 -14,2 -14,0 C-14,-2 -13,-5 -10,-5 Z'),
  );
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = 0.35;
  ctx.fill(new Path2D('M-10,-5 L9,-5 C12,-5 14,-2 14,0 L-14,0 Z'));

  // Windshields
  ctx.fillStyle = '#0A1A1A';
  ctx.globalAlpha = 0.85;
  ctx.fill(new Path2D('M10,-4 L12.5,-1 L12.5,1 L10,4 Z M-11,-4 L-13.5,-1 L-13.5,1 L-11,4 Z'));

  // Star emblem
  ctx.save();
  ctx.scale(0.55, 0.55);
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = 0.85;
  ctx.fill(new Path2D('M0,-6 L2,-2 L6,-2 L3,1 L4,6 L0,3 L-4,6 L-3,1 L-6,-2 L-2,-2 Z'));
  ctx.restore();

  // Headlights & taillights
  ctx.fillStyle = '#fff';
  ctx.globalAlpha = 0.95;
  ctx.fill(new Path2D('M23,-4 L25.5,-2 L25.5,-1 L23,0 Z M23,4 L25.5,2 L25.5,1 L23,0 Z'));
  ctx.fillStyle = '#FF2D55';
  ctx.globalAlpha = 0.9;
  ctx.fill(new Path2D('M-26,-4 L-24,-2 L-24,-1 L-26,0 Z M-26,4 L-24,2 L-24,1 L-26,0 Z'));

  VEHICLE_SPRITE_CACHE.set(cacheKey, canvas);
  return canvas;
}

function copySpriteOntoVehicleCanvas(target: HTMLCanvasElement, source: HTMLCanvasElement) {
  if (target.width !== source.width || target.height !== source.height) {
    target.width = source.width;
    target.height = source.height;
  }
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
}

function bakeSvgElementToSprite(cacheKey: string, accent: string, svgEl: SVGSVGElement) {
  if (VEHICLE_SPRITE_CACHE.has(cacheKey)) return;
  try {
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('.diplomacy-glyph-glow').forEach(node => node.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(SPRITE_SIZE));
    clone.setAttribute('height', String(SPRITE_SIZE));
    clone.setAttribute('viewBox', `${-SPRITE_HALF} ${-SPRITE_HALF} ${SPRITE_SIZE} ${SPRITE_SIZE}`);

    const xml = new XMLSerializer().serializeToString(clone);
    const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(SPRITE_SIZE * dpr);
      canvas.height = Math.round(SPRITE_SIZE * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(dpr, dpr);
        ctx.beginPath();
        ctx.arc(SPRITE_HALF, SPRITE_HALF, 28, 0, Math.PI * 2);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.16;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.drawImage(img, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
        VEHICLE_SPRITE_CACHE.set(cacheKey, canvas);
        const listeners = PENDING_SPRITE_LISTENERS.get(cacheKey);
        if (listeners) {
          PENDING_SPRITE_LISTENERS.delete(cacheKey);
          listeners.forEach(fn => fn());
        }
      }
    };
    img.src = encoded;
  } catch (err) {
    console.warn('[DiplomacyPath] Vehicle sprite bake failed:', err);
  }
}

const rustFrameBuf = new Float64Array(28);

/* ============================================================
 * KOMPONEN UTAMA ANIMASI
 * - Route Canvas: Tight-bounded [boxW x boxH] at 1.0x DPR (NOT inset:0!),
 *   drawn ONLY when camera moves (0 redraws/sec while vehicle travels, 0 backdrop-blur invalidations!).
 * - Vehicle Canvas: Fixed 96x96 GPU texture moved ONLY via compositor translate3d() rotate()
 *   computed in Rust (quadraticMotionFastRust) -> 0 pixel uploads/frame!
 * ============================================================ */
export default function DiplomacyPathAnimation({
  kind,
  accent,
  Vehicle,
  senderCountry,
  targetCountry,
  laneIndex = 0,
  laneCount = 1,
  onArrive,
  onProgress,
  isMapHidden = false,
}: DiplomacyPathAnimationProps) {
  const onArriveRef = useRef(onArrive);
  const onProgressRef = useRef(onProgress);
  const routeCanvasRef = useRef<HTMLCanvasElement>(null);
  const vehicleCanvasRef = useRef<HTMLCanvasElement>(null);
  const bakeSvgRef = useRef<SVGSVGElement>(null);

  const spriteKey = `${kind}:${accent}`;
  const [needsBake, setNeedsBake] = useState(() => {
    if (kind === 'aid-delivery') {
      getOrCreateNativeAidSprite(accent);
      return false;
    }
    return !VEHICLE_SPRITE_CACHE.has(spriteKey);
  });

  const sender = useMemo(() => buildCapitalPoint(senderCountry), [senderCountry]);
  const target = useMemo(() => buildCapitalPoint(targetCountry), [targetCountry]);
  const travelEstimate = useMemo(
    () =>
      estimateTravelTime(senderCountry, targetCountry, {
        diplomacyKind: kind,
        durationByDistance: kind === 'defense-alliance' || kind === 'spionase' || kind === 'sabotase',
      }),
    [kind, senderCountry, targetCountry],
  );

  const laneOffset = laneIndex - (laneCount - 1) / 2;
  const routeCurvature = -0.14 + laneOffset * 0.07;

  useEffect(() => {
    onArriveRef.current = onArrive;
  }, [onArrive]);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  // Paint cached GPU sprite onto this route's 96x96 vehicle canvas ONCE
  useEffect(() => {
    if (isMapHidden) return;
    const vehCanvas = vehicleCanvasRef.current;
    if (kind === 'aid-delivery') {
      const sprite = getOrCreateNativeAidSprite(accent);
      if (sprite && vehCanvas) {
        copySpriteOntoVehicleCanvas(vehCanvas, sprite);
      }
      if (needsBake) setNeedsBake(false);
      return;
    }

    const existing = VEHICLE_SPRITE_CACHE.get(spriteKey);
    if (existing) {
      if (vehCanvas) copySpriteOntoVehicleCanvas(vehCanvas, existing);
      if (needsBake) setNeedsBake(false);
      return;
    }

    if (bakeSvgRef.current) {
      bakeSvgElementToSprite(spriteKey, accent, bakeSvgRef.current);
    }

    const onReady = () => {
      const baked = VEHICLE_SPRITE_CACHE.get(spriteKey);
      if (baked && vehicleCanvasRef.current) {
        copySpriteOntoVehicleCanvas(vehicleCanvasRef.current, baked);
      }
      setNeedsBake(false);
    };
    let listeners = PENDING_SPRITE_LISTENERS.get(spriteKey);
    if (!listeners) {
      listeners = new Set();
      PENDING_SPRITE_LISTENERS.set(spriteKey, listeners);
    }
    listeners.add(onReady);
    return () => {
      listeners?.delete(onReady);
    };
  }, [kind, accent, spriteKey, needsBake, isMapHidden]);

  useEffect(() => {
    if (!sender || !target || !travelEstimate) {
      if (sender && target && !travelEstimate) {
        console.error('[DiplomacyPath] No country coordinates found for route', { senderCountry, targetCountry });
      }
      return;
    }
    void initializeRouteMathRust();

    // Ensure vehicle canvas already holds the static sprite pixels before frame 1
    if (!isMapHidden && vehicleCanvasRef.current) {
      const sprite =
        kind === 'aid-delivery'
          ? getOrCreateNativeAidSprite(accent)
          : VEHICLE_SPRITE_CACHE.get(spriteKey) || null;
      if (sprite) {
        copySpriteOntoVehicleCanvas(vehicleCanvasRef.current, sprite);
      }
    }

    let lastFrame = performance.now();
    let elapsedDays = 0;
    let completed = false;
    let lastReportedProgress = -1;
    const startingDayPosition = getSimulationDayPosition();

    // Cached projected unclipped curve endpoints (updated ONLY when camera moves!)
    let cachedStartX = 0;
    let cachedStartY = 0;
    let cachedControlX = 0;
    let cachedControlY = 0;
    let cachedEndX = 0;
    let cachedEndY = 0;
    let hasProjectedGeometry = false;
    let lastCameraScale = Number.NaN;
    let lastCameraOffsetX = Number.NaN;
    let lastCameraOffsetY = Number.NaN;
    let lastViewW = 0;
    let lastViewH = 0;

    const getCurrentProgress = (now: number): number => {
      const delta = Math.max(0, now - lastFrame);
      lastFrame = now;
      const isPaused = isSimulationTimePaused();
      const currentDayPosition = getSimulationDayPosition();
      if (startingDayPosition !== null && currentDayPosition !== null) {
        elapsedDays = Math.max(elapsedDays, currentDayPosition - startingDayPosition);
      } else if (!isPaused) {
        const msPerDay = getSimulationMillisecondsPerDay() ?? 2500;
        elapsedDays += delta / msPerDay;
      }
      return Math.min(1, elapsedDays / Math.max(0.0001, travelEstimate.days));
    };

    /**
     * Redraws the tight-bounded static route canvas ONLY when camera transform or window size actually changed!
     * Never runs on normal 60fps vehicle motion ticks -> 0 Canvas2D calls & 0 texture uploads per frame!
     */
    const syncCameraAndStaticRoute = (progress: number, force = false) => {
      if (isMapHidden) return;
      const transform = getMapCanvasTransform();
      if (!transform) return;

      const viewW = Math.max(1, window.innerWidth);
      const viewH = Math.max(1, window.innerHeight);

      if (
        !force &&
        hasProjectedGeometry &&
        transform.scale === lastCameraScale &&
        transform.offsetX === lastCameraOffsetX &&
        transform.offsetY === lastCameraOffsetY &&
        viewW === lastViewW &&
        viewH === lastViewH
      ) {
        return;
      }

      lastCameraScale = transform.scale;
      lastCameraOffsetX = transform.offsetX;
      lastCameraOffsetY = transform.offsetY;
      lastViewW = viewW;
      lastViewH = viewH;

      const routeCanvas = routeCanvasRef.current;
      const usedRust = computeDiplomacyRouteFrameRust(
        sender.lat,
        sender.lng,
        target.lat,
        target.lng,
        transform.rect.left,
        transform.rect.top,
        transform.rect.width,
        transform.rect.height,
        transform.canvasWidth,
        transform.canvasHeight,
        transform.scale,
        transform.offsetX,
        transform.offsetY,
        transform.worldCssWidth,
        viewW,
        viewH,
        routeCurvature,
        progress,
        0,
        true,
        rustFrameBuf,
      );

      if (usedRust) {
        cachedStartX = rustFrameBuf[8];
        cachedStartY = rustFrameBuf[9];
        cachedEndX = rustFrameBuf[11];
        cachedEndY = rustFrameBuf[12];
        cachedControlX = rustFrameBuf[26];
        cachedControlY = rustFrameBuf[27];
        hasProjectedGeometry = true;

        if (!routeCanvas) return;
        const boxX = rustFrameBuf[22];
        const boxY = rustFrameBuf[23];
        const boxW = Math.round(rustFrameBuf[24]);
        const boxH = Math.round(rustFrameBuf[25]);
        const curveVis = rustFrameBuf[1] > 0.5;
        const startVis = rustFrameBuf[10] > 0.5;
        const endVis = rustFrameBuf[13] > 0.5;

        if ((!curveVis && !startVis && !endVis) || boxW <= 0 || boxH <= 0) {
          routeCanvas.style.display = 'none';
          return;
        }

        // 1.0x DPR matching #map-canvas, tightly sized to [boxW x boxH] so it NEVER overlaps UI backdrop-blur panels!
        routeCanvas.style.display = 'block';
        routeCanvas.style.width = `${boxW}px`;
        routeCanvas.style.height = `${boxH}px`;
        routeCanvas.style.transform = `translate3d(${boxX}px, ${boxY}px, 0)`;
        if (routeCanvas.width !== boxW) routeCanvas.width = boxW;
        if (routeCanvas.height !== boxH) routeCanvas.height = boxH;

        const ctx = routeCanvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(1, 0, 0, 1, -boxX, -boxY);
        ctx.clearRect(boxX, boxY, boxW, boxH);

        if (curveVis) {
          ctx.beginPath();
          ctx.moveTo(rustFrameBuf[2], rustFrameBuf[3]);
          ctx.quadraticCurveTo(rustFrameBuf[4], rustFrameBuf[5], rustFrameBuf[6], rustFrameBuf[7]);
          ctx.lineCap = 'round';

          ctx.setLineDash([]);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 9;
          ctx.globalAlpha = 0.14;
          ctx.stroke();

          ctx.setLineDash([14, 10]);
          ctx.lineDashOffset = rustFrameBuf[19];
          ctx.lineWidth = 3.2;
          ctx.globalAlpha = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (startVis) {
          ctx.beginPath();
          ctx.arc(cachedStartX, cachedStartY, 8, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.globalAlpha = 1;
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = accent;
          ctx.globalAlpha = 0.28;
          ctx.stroke();
        }

        if (endVis) {
          ctx.beginPath();
          ctx.arc(cachedEndX, cachedEndY, 8, 0, Math.PI * 2);
          ctx.fillStyle = accent;
          ctx.globalAlpha = 1;
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = accent;
          ctx.globalAlpha = 0.28;
          ctx.stroke();
        }
        return;
      }

      // Fallback before Wasm finishes loading
      const geo = getMapRouteGeometry(sender.lat, sender.lng, target.lat, target.lng, routeCurvature);
      cachedStartX = geo.start.x;
      cachedStartY = geo.start.y;
      cachedControlX = geo.control.x;
      cachedControlY = geo.control.y;
      cachedEndX = geo.end.x;
      cachedEndY = geo.end.y;
      hasProjectedGeometry = true;

      if (!routeCanvas) return;
      const minX = Math.max(0, Math.floor(Math.min(cachedStartX, cachedControlX, cachedEndX) - 16));
      const minY = Math.max(0, Math.floor(Math.min(cachedStartY, cachedControlY, cachedEndY) - 16));
      const maxX = Math.min(viewW, Math.ceil(Math.max(cachedStartX, cachedControlX, cachedEndX) + 16));
      const maxY = Math.min(viewH, Math.ceil(Math.max(cachedStartY, cachedControlY, cachedEndY) + 16));
      const boxW = maxX - minX;
      const boxH = maxY - minY;
      if (boxW <= 0 || boxH <= 0) {
        routeCanvas.style.display = 'none';
        return;
      }
      routeCanvas.style.display = 'block';
      routeCanvas.style.width = `${boxW}px`;
      routeCanvas.style.height = `${boxH}px`;
      routeCanvas.style.transform = `translate3d(${minX}px, ${minY}px, 0)`;
      if (routeCanvas.width !== boxW) routeCanvas.width = boxW;
      if (routeCanvas.height !== boxH) routeCanvas.height = boxH;
      const ctx = routeCanvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, -minX, -minY);
      ctx.clearRect(minX, minY, boxW, boxH);
      ctx.beginPath();
      ctx.moveTo(cachedStartX, cachedStartY);
      ctx.quadraticCurveTo(cachedControlX, cachedControlY, cachedEndX, cachedEndY);
      ctx.lineCap = 'round';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 9;
      ctx.globalAlpha = 0.14;
      ctx.stroke();
      ctx.setLineDash([14, 10]);
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = 1;
      ctx.stroke();
    };

    /**
     * Per-frame vehicle update: 0 Canvas2D calls, 0 pixel uploads!
     * Pure Rust `quadratic_motion_fast` + hardware GPU compositor `translate3d() rotate()` on a 96x96 quad!
     */
    const updateVehicleTransform = (progress: number) => {
      if (isMapHidden) return;
      const vehCanvas = vehicleCanvasRef.current;
      if (!vehCanvas || !hasProjectedGeometry) return;

      let vx = 0;
      let vy = 0;
      let angleDeg = 0;

      const fast = quadraticMotionFastRust(
        cachedStartX,
        cachedStartY,
        cachedControlX,
        cachedControlY,
        cachedEndX,
        cachedEndY,
        progress,
      );
      if (fast) {
        vx = fast[0];
        vy = fast[1];
        angleDeg = fast[2];
      } else {
        const mot = getQuadraticMotion(
          { x: cachedStartX, y: cachedStartY },
          { x: cachedControlX, y: cachedControlY },
          { x: cachedEndX, y: cachedEndY },
          progress,
        );
        vx = mot.x;
        vy = mot.y;
        angleDeg = (mot.angle * 180) / Math.PI;
      }

      const viewW = lastViewW || window.innerWidth;
      const viewH = lastViewH || window.innerHeight;
      if (vx < -64 || vx > viewW + 64 || vy < -64 || vy > viewH + 64) {
        if (vehCanvas.style.visibility !== 'hidden') {
          vehCanvas.style.visibility = 'hidden';
        }
        return;
      }
      if (vehCanvas.style.visibility !== 'visible') {
        vehCanvas.style.visibility = 'visible';
      }
      vehCanvas.style.transform = `translate3d(${(vx - SPRITE_HALF).toFixed(2)}px, ${(vy - SPRITE_HALF).toFixed(2)}px, 0) rotate(${angleDeg.toFixed(2)}deg)`;
    };

    const tick = (now: number) => {
      const progress = getCurrentProgress(now);
      if (!hasProjectedGeometry) {
        syncCameraAndStaticRoute(progress, true);
      }
      const progressPercent = Math.floor(progress * 100);
      if (progressPercent !== lastReportedProgress) {
        lastReportedProgress = progressPercent;
        onProgressRef.current?.(progress);
      }

      updateVehicleTransform(progress);

      if (progress >= 1 && !completed) {
        completed = true;
        onArriveRef.current();
      }
    };

    const initialProgress = getCurrentProgress(performance.now());
    syncCameraAndStaticRoute(initialProgress, true);
    updateVehicleTransform(initialProgress);

    const unsubscribe = subscribeRouteAnimation(tick);
    const onCamera = () => {
      const progress = Math.min(1, elapsedDays / Math.max(0.0001, travelEstimate.days));
      syncCameraAndStaticRoute(progress, false);
      updateVehicleTransform(progress);
    };
    const onResize = () => {
      const progress = Math.min(1, elapsedDays / Math.max(0.0001, travelEstimate.days));
      syncCameraAndStaticRoute(progress, true);
      updateVehicleTransform(progress);
    };

    window.addEventListener('neosantara_map_camera', onCamera);
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener('neosantara_map_camera', onCamera);
      window.removeEventListener('resize', onResize);
    };
  }, [sender, target, senderCountry, targetCountry, travelEstimate, routeCurvature, accent, kind, spriteKey, isMapHidden]);

  if (!sender || !target || !travelEstimate) return null;

  const isAttackRoute = kind === 'serang-negara';
  const isCoupRoute = kind === 'kudeta';
  const zIndex = isAttackRoute ? 100000020 : isCoupRoute ? 20 : 10;

  const content = (
    <>
      {!isMapHidden && (
        <>
          <canvas
            ref={routeCanvasRef}
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              pointerEvents: 'none',
              zIndex,
            }}
          />
          <canvas
            ref={vehicleCanvasRef}
            width={SPRITE_SIZE}
            height={SPRITE_SIZE}
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: 0,
              top: 0,
              width: SPRITE_SIZE,
              height: SPRITE_SIZE,
              pointerEvents: 'none',
              willChange: 'transform',
              transformOrigin: '50% 50%',
              visibility: 'hidden',
              zIndex,
            }}
          />
        </>
      )}
      {needsBake && !isMapHidden && (
        <svg
          ref={bakeSvgRef}
          width={SPRITE_SIZE}
          height={SPRITE_SIZE}
          viewBox={`${-SPRITE_HALF} ${-SPRITE_HALF} ${SPRITE_SIZE} ${SPRITE_SIZE}`}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: -9999,
            top: -9999,
            width: SPRITE_SIZE,
            height: SPRITE_SIZE,
            pointerEvents: 'none',
            opacity: 0,
          }}
        >
          <Vehicle accent={accent} />
        </svg>
      )}
    </>
  );

  if (isAttackRoute && typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }

  return content;
}
